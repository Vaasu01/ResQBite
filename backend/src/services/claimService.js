import {
  claimRepository,
  foodListingRepository,
  userRepository,
  auditLogRepository,
} from "../repositories/index.js";
import { notificationService } from "./notificationService.js";
import { emailService } from "./emailService.js";
import { uploadService } from "./uploadService.js";
import { walletService } from "./walletService.js";
import { AppError } from "../utils/AppError.js";
import { getPaginationParams, getSortParams } from "../utils/pagination.js";
import { logger } from "../utils/logger.js";
import { env } from "../config/env.js";
import { Report } from "../models/Report.js";

// Stipend formula constants — base ₹25 + ₹4 per km
const STIPEND_BASE   = 25;
const STIPEND_PER_KM = 4;

// Default beneficiary capacity fallback for old DB records without capacity stored
const DEFAULT_NGO_CAPACITY = 60;

// Generate a random 5-digit OTP (10000–99999)
const generateOtp = () => String(10000 + Math.floor(Math.random() * 90000));

// In-flight refund operations map to ensure application-level concurrency safety
const activeRefundPromises = new Map();

export const claimService = {
  // ─── Submit a claim (NGO) ─────────────────────────────────────────────────────

  submit: async (ngoId, { listingId, ngoNote, estimatedBeneficiaries }, { ipAddress } = {}) => {
    const listing = await foodListingRepository.findById(listingId, {
      populate: { path: "donorId", select: "name email _id" },
    });

    if (!listing) throw AppError.notFound("Food listing not found.");
    if (listing.status !== "available") {
      throw AppError.conflict(`This listing is no longer available (status: ${listing.status}).`);
    }
    if (listing.expiresAt < new Date()) {
      throw AppError.conflict("This listing has already expired.");
    }

    const existingClaim = await claimRepository.findActiveByListing(listingId);
    if (existingClaim) {
      throw AppError.conflict("This listing already has an active claim.");
    }

    // ─── Enforce Max 2 Active Claims Per NGO ──────────────────────────────────
    const activeNgoClaimsCount = await claimRepository.count({
      ngoId,
      status: { $in: ["pending", "confirmed", "claimed", "assigned", "picked_up"] },
    });

    if (activeNgoClaimsCount >= 2) {
      throw AppError.conflict("Maximum active claims limit reached. You can only have up to 2 active food claims at a time. Please wait until your current claims are completed or cancelled.");
    }

    const ngo = await userRepository.findById(ngoId, { select: "name email organizationName" });

    const claim = await claimRepository.create({
      listingId,
      ngoId,
      donorId: listing.donorId._id || listing.donorId,
      ngoNote,
      estimatedBeneficiaries,
      status: "confirmed",
      confirmedAt: new Date(),
      statusHistory: [
        { status: "pending", changedBy: ngoId, timestamp: new Date() },
        { status: "confirmed", changedBy: ngoId, timestamp: new Date() },
      ],
    });

    await foodListingRepository.updateStatus(listingId, "claimed");

    const donor = listing.donorId;
    notificationService.notifyClaimConfirmed(donor._id, listing, claim._id);

    // SMS to donor notifying claim was submitted
    try {
      const donorFull = await userRepository.findById(donor._id, { select: "email name organizationName" });
      const ngoDisplayName = ngo?.organizationName || ngo?.name || "A recipient";
      if (donorFull?.email) emailService.sendClaimSubmittedToDonor(donorFull, ngoDisplayName, listing);
    } catch (_) {}

    await auditLogRepository.log({
      action: "claim.submitted",
      actorId: ngoId,
      actorRole: "ngo",
      targetModel: "Claim",
      targetId: claim._id,
      after: { listingId, ngoId },
      ipAddress,
    });

    return claim;
  },

  // ─── Confirm claim (Donor) ────────────────────────────────────────────────────

  confirm: async (claimId, donorId, donorNote, { ipAddress } = {}) => {
    const claim = await claimRepository.findById(claimId, {
      populate: [
        { path: "listingId", select: "title pickupAddress expiresAt _id" },
        { path: "ngoId", select: "name email _id" },
      ],
    });

    if (!claim) throw AppError.notFound("Claim not found.");
    if (claim.donorId.toString() !== donorId.toString()) {
      throw AppError.forbidden("You can only confirm claims on your own listings.");
    }
    if (claim.status !== "pending") {
      throw AppError.badRequest(`Claim is already in "${claim.status}" status.`);
    }

    const updated = await claimRepository.updateStatus(claimId, "confirmed", donorId, donorNote);
    if (donorNote) await claimRepository.updateOne({ _id: claimId }, { donorNote });

    const listing = claim.listingId;
    const ngo = claim.ngoId;
    const pickupStr = [
      listing.pickupAddress?.street,
      listing.pickupAddress?.city,
      listing.pickupAddress?.pincode,
    ]
      .filter(Boolean)
      .join(", ");

    notificationService.notifyClaimConfirmed(ngo._id, listing, claimId);
    emailService.sendClaimConfirmed(ngo, listing, pickupStr);

    await auditLogRepository.log({
      action: "claim.confirmed",
      actorId: donorId,
      actorRole: "donor",
      targetModel: "Claim",
      targetId: claimId,
      ipAddress,
    });

    return updated;
  },

  // ─── Reject claim (Donor) ─────────────────────────────────────────────────────

  reject: async (claimId, donorId, donorNote, { ipAddress } = {}) => {
    const claim = await claimRepository.findById(claimId, {
      populate: [
        { path: "listingId", select: "title _id" },
        { path: "ngoId", select: "name email _id" },
      ],
    });

    if (!claim) throw AppError.notFound("Claim not found.");
    if (claim.donorId.toString() !== donorId.toString()) {
      throw AppError.forbidden("You can only reject claims on your own listings.");
    }
    if (claim.status !== "pending") {
      throw AppError.badRequest(`Claim is already in "${claim.status}" status.`);
    }

    const updated = await claimRepository.updateStatus(claimId, "rejected", donorId, donorNote);
    if (donorNote) await claimRepository.updateOne({ _id: claimId }, { donorNote });

    await foodListingRepository.updateStatus(claim.listingId._id, "available");

    // Refund NGO payment if claim was paid
    if (claim.paymentDetails?.paymentStatus === "paid") {
      await claimService.executeClaimRefund(claimId, "donor_rejected");
    }

    notificationService.notifyClaimRejected(claim.ngoId._id, claim.listingId, claimId);

    await auditLogRepository.log({
      action: "claim.rejected",
      actorId: donorId,
      actorRole: "donor",
      targetModel: "Claim",
      targetId: claimId,
      ipAddress,
    });

    return updated;
  },

  // ─── Assign volunteer ─────────────────────────────────────────────────────────

  assignVolunteer: async (claimId, volunteerId, assignedById, assignedByRole, { ipAddress, initialLocation, totalTripDistance, stipendAmount } = {}) => {
    const claim = await claimRepository.findById(claimId, {
      populate: [
        { path: "listingId", select: "title location pickupAddress _id" },
        { path: "ngoId", select: "location address _id" },
      ],
    });

    if (!claim) throw AppError.notFound("Claim not found.");
    if (!["pending", "confirmed"].includes(claim.status)) {
      throw AppError.badRequest(`Task cannot be accepted while in "${claim.status}" status.`);
    }

    const volunteer = await userRepository.findById(volunteerId);
    if (!volunteer || volunteer.role !== "volunteer") {
      throw AppError.badRequest("Invalid volunteer.");
    }
    if (volunteer.status !== "active") {
      throw AppError.badRequest("Volunteer account is not active.");
    }

    // Ensure volunteer does not already have an active uncompleted task in progress
    const activeVolunteerTask = await claimRepository.findOne({
      volunteerId,
      status: { $in: ["assigned", "picked_up"] },
    });

    if (activeVolunteerTask && activeVolunteerTask._id.toString() !== claimId.toString()) {
      throw AppError.conflict(
        "You already have an active food delivery task in progress. You cannot accept another task until your current task is delivered, rejected, or expired."
      );
    }

    const updated = await claimRepository.assignVolunteer(claimId, volunteerId, assignedById);

    // Capture acceptance location & timestamp
    const now = new Date();
    const updateData = { acceptedAt: now };

    if (initialLocation?.lat && initialLocation?.lng) {
      updateData.initialVolunteerLocation = { lat: initialLocation.lat, lng: initialLocation.lng };
      updateData.currentVolunteerLocation = { lat: initialLocation.lat, lng: initialLocation.lng, updatedAt: now };
      updateData.locationUpdatedAt = now;
    }

    // Atomic / Race-safe calculation of total trip & stipend if provided or initially calculated
    if (!claim.initialCalculationDone && totalTripDistance != null) {
      updateData.totalTripDistance = totalTripDistance;
      const calculatedStipend = stipendAmount != null ? stipendAmount : (STIPEND_BASE + Math.round(totalTripDistance * STIPEND_PER_KM));
      updateData.stipendAmount = calculatedStipend;
      updateData.distanceKm = totalTripDistance;
      updateData.initialCalculationDone = true;
    }

    await claimRepository.updateOne({ _id: claimId }, updateData);

    // Also set listing to "assigned"
    await foodListingRepository.updateStatus(claim.listingId._id, "assigned");

    notificationService.notifyVolunteerAssigned(
      claim.ngoId._id,
      volunteerId,
      claim.listingId,
      claimId
    );

    await auditLogRepository.log({
      action: "claim.volunteer_assigned",
      actorId: assignedById,
      actorRole: assignedByRole,
      targetModel: "Claim",
      targetId: claimId,
      after: { volunteerId },
      ipAddress,
    });

    return claimRepository.findById(claimId);
  },

  // ─── Live GPS Location & Fixed Trip Locking ────────────────────────────────

  saveFixedTripCalculation: async (claimId, { totalTripDistance, stipendAmount, initialLocation } = {}) => {
    const claim = await claimRepository.findById(claimId);
    if (!claim) throw AppError.notFound("Claim not found.");

    // If calculation is already completed and frozen, NEVER recalculate!
    if (claim.initialCalculationDone && claim.totalTripDistance != null && claim.stipendAmount != null) {
      return claim;
    }

    const dist = parseFloat(totalTripDistance);
    if (isNaN(dist) || dist <= 0) return claim;

    const stipend = stipendAmount != null ? stipendAmount : (STIPEND_BASE + Math.round(dist * STIPEND_PER_KM));

    const updateData = {
      totalTripDistance: dist,
      stipendAmount: stipend,
      distanceKm: dist,
      initialCalculationDone: true,
    };

    if (initialLocation?.lat && initialLocation?.lng) {
      if (!claim.initialVolunteerLocation?.lat) {
        updateData.initialVolunteerLocation = { lat: initialLocation.lat, lng: initialLocation.lng };
      }
      if (!claim.currentVolunteerLocation?.lat) {
        updateData.currentVolunteerLocation = { lat: initialLocation.lat, lng: initialLocation.lng, updatedAt: new Date() };
        updateData.locationUpdatedAt = new Date();
      }
    }

    return claimRepository.updateOne({ _id: claimId }, updateData);
  },

  updateVolunteerLocation: async (claimId, volunteerId, { lat, lng, heading } = {}) => {
    const claim = await claimRepository.findById(claimId);
    if (!claim) throw AppError.notFound("Claim not found.");
    if (claim.volunteerId?.toString() !== volunteerId.toString()) {
      throw AppError.forbidden("You are not the assigned volunteer for this task.");
    }
    if (!["assigned", "picked_up"].includes(claim.status)) {
      return claim;
    }

    const now = new Date();
    const updateData = {
      currentVolunteerLocation: { lat, lng, heading: heading || 0, updatedAt: now },
      locationUpdatedAt: now,
    };

    return claimRepository.updateOne({ _id: claimId }, updateData);
  },

  // ─── Mark picked up (Volunteer) ───────────────────────────────────────────────

  markPickedUp: async (claimId, volunteerId, { ipAddress } = {}) => {
    const claim = await claimRepository.findById(claimId, {
      populate: [
        { path: "listingId", select: "title _id" },
        { path: "ngoId",     select: "_id name organizationName email" },
        { path: "volunteerId", select: "_id name email" },
      ],
    });

    if (!claim) throw AppError.notFound("Claim not found.");
    if ((claim.volunteerId?._id || claim.volunteerId)?.toString() !== volunteerId.toString()) {
      throw AppError.forbidden("You are not the assigned volunteer for this claim.");
    }
    if (claim.status === "picked_up") {
      return claim;
    }
    if (claim.status !== "assigned") {
      throw AppError.badRequest(`Cannot mark picked up from status "${claim.status}".`);
    }

    const updated = await claimRepository.updateStatus(claimId, "picked_up", volunteerId);

    await foodListingRepository.updateStatus(claim.listingId._id, "picked_up");

    notificationService.notifyPickedUp(
      claim.donorId,
      claim.ngoId._id,
      claim.listingId,
      claimId
    );

    await auditLogRepository.log({
      action: "claim.picked_up",
      actorId: volunteerId,
      actorRole: "volunteer",
      targetModel: "Claim",
      targetId: claimId,
      ipAddress,
    });

    return updated;
  },

  // ─── Mark delivered (Volunteer) ───────────────────────────────────────────────

  markDelivered: async (
    claimId,
    volunteerId,
    { actualBeneficiaries, volunteerNote, proofFile } = {},
    { ipAddress } = {}
  ) => {
    const claim = await claimRepository.findById(claimId, {
      populate: [
        { path: "listingId", select: "title _id" },
        { path: "ngoId", select: "_id beneficiaryCapacity" },
      ],
    });

    if (!claim) throw AppError.notFound("Claim not found.");
    if (claim.volunteerId?.toString() !== volunteerId.toString()) {
      throw AppError.forbidden("You are not the assigned volunteer for this claim.");
    }
    if (claim.status === "delivered") {
      return claim;
    }
    if (claim.status !== "picked_up") {
      throw AppError.badRequest(`Cannot mark delivered from status "${claim.status}".`);
    }

    let benCount = parseInt(actualBeneficiaries, 10);
    if (isNaN(benCount) || benCount < 1) benCount = 1;
    // Use NGO's registered daily capacity — always stored at registration
    const maxBeneficiaries = claim.ngoId?.beneficiaryCapacity || DEFAULT_NGO_CAPACITY;
    if (benCount > maxBeneficiaries) {
      throw AppError.badRequest(`Estimated beneficiaries cannot exceed ${maxBeneficiaries} (recipient's registered daily capacity).`);
    }

    const updateData = { actualBeneficiaries: benCount, volunteerNote };

    if (proofFile) {
      const uploaded = await uploadService.uploadDeliveryProof(proofFile);
      updateData.deliveryProofImage = uploaded;
    }

    await claimRepository.updateOne({ _id: claimId }, updateData);
    const updated = await claimRepository.updateStatus(claimId, "delivered", volunteerId);

    await foodListingRepository.updateStatus(claim.listingId._id, "delivered");

    const donor = await userRepository.findById(claim.donorId, {
      select: "name email phone organizationName",
    });
    if (donor) {
      emailService.sendDeliveryCompleted(donor, claim.listingId);
    }

    // Email recipient (NGO) — food successfully delivered
    // Email delivery agent (volunteer) — delivery completed
    try {
      const ngoFull = await userRepository.findById(claim.ngoId._id, { select: "email name organizationName" });
      if (ngoFull?.email && donor) emailService.sendDeliverySuccessNgo(ngoFull, claim.listingId, donor);
      const volunteerFull = await userRepository.findById(volunteerId, { select: "email name" });
      if (volunteerFull?.email && ngoFull)
        emailService.sendDeliverySuccessVolunteer(volunteerFull, claim.listingId, ngoFull);
    } catch (_) {}

    notificationService.notifyDelivered(
      claim.donorId,
      claim.ngoId._id,
      claim.listingId,
      claimId
    );

    await auditLogRepository.log({
      action: "claim.delivered",
      actorId: volunteerId,
      actorRole: "volunteer",
      targetModel: "Claim",
      targetId: claimId,
      after: { actualBeneficiaries },
      ipAddress,
    });

    // Step 12: Automatically credit volunteer wallet for completed delivery
    try {
      await walletService.creditDeliveryStipend(claimId, volunteerId);
    } catch (_) {}

    // Step 13: Update internal ledger state to CREDITED for donor earnings
    if (claim.paymentDetails?.paymentStatus === "paid" && claim.paymentDetails?.donorAmountState !== "CREDITED") {
      await claimRepository.updateOne(
        { _id: claimId },
        {
          "paymentDetails.donorAmountState": "CREDITED",
          "paymentDetails.escrowReleased": true,
          "paymentDetails.releasedAt": new Date(),
        }
      );
    }

    return updated;
  },


  // ─── Cancel claim (NGO, Donor, or Admin) ──────────────────────────────────────

  cancel: async (claimId, actorId, actorRole, note, { ipAddress } = {}) => {
    const claim = await claimRepository.findById(claimId, {
      populate: [
        { path: "listingId", select: "status title _id" },
        { path: "ngoId", select: "_id name" },
      ],
    });

    if (!claim) throw AppError.notFound("Claim not found.");

    if (actorRole === "ngo" && (claim.volunteerId || claim.status === "assigned")) {
      throw AppError.badRequest("Cannot undo claim once a delivery agent has been assigned.");
    }

    const cancellableStatuses = ["pending", "confirmed"];
    if (!cancellableStatuses.includes(claim.status)) {
      throw AppError.badRequest(`Cannot cancel a claim with status "${claim.status}".`);
    }

    // Role-specific ownership checks
    if (actorRole === "ngo" && claim.ngoId._id.toString() !== actorId.toString()) {
      throw AppError.forbidden("You can only cancel your own claims.");
    }
    if (actorRole === "donor" && claim.donorId.toString() !== actorId.toString()) {
      throw AppError.forbidden("You can only cancel claims on your own listings.");
    }

    const updated = await claimRepository.updateStatus(claimId, "cancelled", actorId, note);

    await foodListingRepository.updateStatus(claim.listingId._id, "available");

    // Notify the other party
    if (actorRole === "donor" || actorRole === "admin") {
      notificationService.notifyClaimRejected(claim.ngoId._id, claim.listingId, claimId);
    }

    // Email donor when delivery cancelled
    try {
      const donorFull = await userRepository.findById(claim.donorId, { select: "email name organizationName" });
      if (donorFull?.email) emailService.sendDeliveryCancelled(donorFull, claim.listingId);
    } catch (_) {}

    // Issue 100% full refund if claim was paid
    if (claim.paymentDetails?.paymentStatus === "paid") {
      await claimService.executeClaimRefund(claimId, "claim_cancelled");
    }

    await auditLogRepository.log({

      action: "claim.cancelled",
      actorId,
      actorRole,
      targetModel: "Claim",
      targetId: claimId,
      note,
      ipAddress,
    });

    return updated;
  },

  // ─── Get single claim ─────────────────────────────────────────────────────────

  getById: async (claimId, requesterId, requesterRole) => {
    const claim = await claimRepository.findById(claimId, {
      populate: [
        {
          path: "listingId",
          select:
            "price title category quantity quantityUnit pickupAddress location expiresAt images donorId status priorityScore description servingTemperature isVegetarian isVegan isHalal allergens pickupInstructions",
          populate: { path: "donorId", select: "name organizationName phone avatar location address email" },
        },
        { path: "ngoId", select: "name organizationName phone email address location beneficiaryCapacity" },
        { path: "volunteerId", select: "name phone email averageRating totalRatingsCount avatar" },
      ],
    });

    if (!claim) throw AppError.notFound("Claim not found.");

    if (requesterRole !== "admin") {
      const isNgo       = claim.ngoId?._id?.toString() === requesterId.toString();
      const isDonor     = claim.donorId?.toString() === requesterId.toString();
      const isVolunteer =
        claim.volunteerId?._id?.toString() === requesterId.toString() ||
        (requesterRole === "volunteer" && (claim.status === "confirmed" || !claim.volunteerId));
      if (!isNgo && !isDonor && !isVolunteer) {
        throw AppError.forbidden("You do not have access to this claim.");
      }
    }

    let hasReported = false;
    if (requesterId) {
      const existingReport = await Report.exists({
        claimId,
        reporterId: requesterId,
      });
      hasReported = Boolean(existingReport);
    }

    const claimObj = claim.toObject ? claim.toObject() : claim;
    claimObj.hasReported = hasReported;

    return claimObj;
  },

  // ─── Process & Flag Expired Claims ──────────────────────────────────────────
  processExpiredClaims: async () => {
    try {
      const now = new Date();

      // 1. Fix any claims that were delivered but marked expired by mistake
      const deliveredClaims = await claimRepository.find(
        {
          deletedAt: null,
          $or: [
            { deliveredAt: { $ne: null } },
            { "statusHistory.status": "delivered" },
          ],
        }
      );
      for (const claim of deliveredClaims) {
        if (claim.status !== "delivered") {
          await claimRepository.updateOne({ _id: claim._id }, { status: "delivered" });
          if (claim.listingId) {
            await foodListingRepository.updateStatus(claim.listingId._id || claim.listingId, "delivered");
          }
        }
      }

      // 2. Process active uncompleted claims (pending, confirmed, assigned, picked_up) whose food has expired
      const activeClaims = await claimRepository.find(
        {
          status: { $in: ["pending", "confirmed", "assigned", "picked_up"] },
          deletedAt: null,
        },
        { populate: [{ path: "listingId" }] }
      );

      for (const claim of activeClaims) {
        const listing = claim.listingId;
        const isListingExpired = listing && listing.expiresAt && new Date(listing.expiresAt) <= now;

        if (isListingExpired) {
          await claimRepository.updateOne({ _id: claim._id }, { status: "expired" });
          if (listing.status !== "delivered") {
            await foodListingRepository.updateOne({ _id: listing._id }, { status: "expired", expiresAt: now });
          }

          // Issue 100% full refund if claim was paid
          if (claim.paymentDetails?.paymentStatus === "paid") {
            await claimService.executeClaimRefund(claim._id, "expired_claim");
          }

          // Email donor when delivery expired
          try {
            const donorFull = await userRepository.findById(listing.donorId || listing._id, { select: "email name organizationName" });
            if (donorFull?.email) emailService.sendDeliveryExpired(donorFull, listing);
            // Email recipient (NGO) — claimed food expired
            const ngoFull = await userRepository.findById(claim.ngoId, { select: "email name organizationName" });
            if (ngoFull?.email) emailService.sendFoodExpiredNgo(ngoFull, listing);
          } catch (_) {}

          // If a volunteer was assigned, add a red flag for expired delivery.
          // If flags reach 5, suspend for 7 days. Otherwise just warn at 3.
          if (claim.volunteerId) {
            const volId = claim.volunteerId._id || claim.volunteerId;
            const volunteer = await userRepository.findById(volId);
            if (volunteer && volunteer.role === "volunteer" && volunteer.status === "active") {
              volunteer.redFlagCount = (volunteer.redFlagCount || 0) + 1;
              volunteer.redFlagHistory = volunteer.redFlagHistory || [];
              volunteer.redFlagHistory.push({
                reason: "volunteer_expired_delivery",
                comments: "Assigned food delivery expired before the volunteer completed it.",
                claimId: claim._id,
                type: "volunteer_expired_delivery",
                timestamp: now,
              });

              const flagCount = volunteer.redFlagCount;

              if (flagCount === 3) {
                // Warning at 3 flags
                emailService.sendVolunteerWarningEmail?.(volunteer, 3);
                notificationService.notifyVolunteerWarning(volunteer._id, flagCount);
              } else if (flagCount >= 5) {
                // 5 flags → 7-day suspension
                const sevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
                volunteer.status = "suspended";
                volunteer.suspendedAt = now;
                volunteer.suspendedUntil = sevenDays;
                volunteer.suspensionReason = "Automated 7-Day Suspension: 5 red flags accumulated (expired delivery).";
                if (typeof volunteer.clearAllRefreshTokens === "function") {
                  volunteer.clearAllRefreshTokens();
                }
                emailService.sendAccountSuspended?.(volunteer);
                notificationService.notifyAccountSuspended(volunteer._id);
                await auditLogRepository.log({
                  action: "volunteer.suspended",
                  actorId: volunteer._id,
                  actorRole: "system",
                  targetModel: "User",
                  targetId: volunteer._id,
                  after: {
                    status: "suspended",
                    suspendedAt: now,
                    suspendedUntil: sevenDays,
                    suspensionReason: "Automated 7-Day Suspension: 5 red flags accumulated (expired delivery).",
                  },
                  note: "5 Volunteer Red Flags reached — 7-day account suspension applied (expired delivery)",
                });
              } else {
                // 1–2 or 4 flags — just notify
                notificationService.notifyVolunteerRedFlag(volunteer._id, flagCount, "an assigned delivery expired before completion");
              }

              await volunteer.save();
              // Email delivery agent (volunteer) — assigned food expired
              try {
                emailService.sendFoodExpiredVolunteer(volunteer, listing);
              } catch (_) {}
            }
          }
        }
      }

      // 3. AUTO-REACTIVATE USERS WHOSE SUSPENSION PERIOD HAS COMPLETED
      // Covers both volunteers (flag-based) and NGOs (admin report-based).
      const suspendedUsers = await userRepository.find({
        role: { $in: ["volunteer", "ngo"] },
        status: "suspended",
        suspendedUntil: { $ne: null, $lte: now },
      });

      for (const user of suspendedUsers) {
        user.status = "active";
        user.suspendedAt = null;
        user.suspendedUntil = null;
        user.suspensionReason = "";
        user.redFlagCount = 0; // Reset all red flags on reactivation for both types
        await user.save();
        // Notify user that their account has been reactivated
        try { emailService.sendAccountReactivated(user); } catch (_) {}
      }
    } catch (err) {
      logger.error("[processExpiredClaims] Error:", err);
    }
  },

  // ─── List claims (role-scoped) ────────────────────────────────────────────────

  getAll: async (requesterId, requesterRole, query) => {
    const { page, limit } = getPaginationParams(query);
    const sort = getSortParams(query, { createdAt: -1 });
    const { status } = query;

    if (requesterRole === "ngo") {
      return claimRepository.findByNgoPaginated(requesterId, { page, limit, sort, status });
    }
    if (requesterRole === "volunteer") {
      return claimRepository.findByVolunteerPaginated(requesterId, {
        page,
        limit,
        sort,
        status,
      });
    }
    if (requesterRole === "donor") {
      return claimRepository.findByDonorListingsPaginated(requesterId, {
        page,
        limit,
        sort,
        status,
      });
    }
    // Admin — all claims
    const filter = {};
    if (status) {
      if (status.includes(",")) {
        filter.status = { $in: status.split(",") };
      } else {
        filter.status = status;
      }
    }
    return claimRepository.paginate(filter, {
      page,
      limit,
      sort,
      populate: [
        {
          path: "listingId",
          populate: { path: "donorId", select: "name organizationName phone email avatar" },
        },
        { path: "ngoId", select: "name organizationName phone email" },
        { path: "volunteerId", select: "name phone email averageRating totalRatingsCount avatar" },
      ],
    });
  },

  // ─── Analytics ────────────────────────────────────────────────────────────────

  getAnalytics: async () => {
    const [byStatus, beneficiaries, perDay] = await Promise.all([
      claimRepository.countByStatus(),
      claimRepository.totalBeneficiariesServed(),
      claimRepository.deliveriesPerDay(30),
    ]);
    return { byStatus, beneficiaries, perDay };
  },

  getNgoImpact: async (ngoId) => {
    return claimRepository.ngoImpactStats(ngoId);
  },

  getVolunteerStats: async (volunteerId) => {
    const result = await claimRepository.volunteerStats(volunteerId);
    return result[0] || { totalAssigned: 0, totalDelivered: 0, totalBeneficiaries: 0 };
  },

  getOpenTasks: async (coordinates, radiusKm = 15) => {
    return claimRepository.findOpenTasksNearby(coordinates, radiusKm * 1000);
  },

  // ─── Reject Pickup (Volunteer Inspection at Donor Location) ─────────────────

  rejectPickup: async (
    claimId,
    volunteerId,
    { reason, comments, rejectionOtp, photoFile } = {},
    { ipAddress } = {}
  ) => {
    const claim = await claimRepository.findById(claimId, {
      populate: [
        { path: "listingId", select: "title _id" },
        { path: "ngoId", select: "_id name email" },
      ],
    });

    if (!claim) throw AppError.notFound("Claim not found.");
    if ((claim.volunteerId?._id || claim.volunteerId)?.toString() !== volunteerId.toString()) {
      throw AppError.forbidden("You are not the assigned volunteer for this claim.");
    }
    if (claim.status !== "assigned") {
      throw AppError.badRequest(`Cannot reject pickup for claim in "${claim.status}" status.`);
    }

    // Verify Rejection OTP from Donor — must match what was last sent and stored in DB
    const expectedOtp = claim.rejectionOtp;
    if (!expectedOtp) {
      throw AppError.badRequest("No rejection OTP has been sent yet. Please send the OTP to the donor first.");
    }
    if (!rejectionOtp || rejectionOtp.trim() !== expectedOtp.trim()) {
      throw AppError.badRequest("Invalid Rejection OTP. Please ask the donor to check their latest email.");
    }

    let photoData = null;
    if (photoFile) {
      photoData = await uploadService.uploadDeliveryProof(photoFile);
    }

    // Update claim status
    const updated = await claimRepository.updateOne(
      { _id: claimId },
      {
        status: "rejected_at_pickup",
        pickupRejectionReason: reason || "Unsuitable food quality at pickup",
        pickupRejectionComments: comments || "",
        pickupRejectionPhoto: photoData || { url: "", publicId: "" },
        pickupRejectionOtp: rejectionOtp,
        pickupRejectionVerifiedAt: new Date(),
      }
    );

    // Update food listing status & set expiresAt to current time when food is rejected
    await foodListingRepository.updateOne(
      { _id: claim.listingId._id },
      { status: "rejected_at_pickup", expiresAt: new Date() }
    );

    // Automatic 100% full refund to NGO if claim was paid
    if (claim.paymentDetails?.paymentStatus === "paid") {
      await claimService.executeClaimRefund(claimId, "rejected_at_pickup");
    }

    await auditLogRepository.log({
      action: "claim.pickup_rejected",
      actorId: volunteerId,
      actorRole: "volunteer",
      targetModel: "Claim",
      targetId: claimId,
      after: { reason, comments },
      ipAddress,
    });

    // Email donor notifying pickup was rejected by agent
    try {
      const donorUser = await userRepository.findById(claim.donorId, { select: "email name organizationName" });
      if (donorUser?.email) emailService.sendAgentRejectedPickup(donorUser, claim.listingId);
      // Email recipient (NGO) — pickup cancelled
      const ngo = claim.ngoId;
      if (ngo?.email) emailService.sendPickupRejectedNgo(ngo, claim.listingId);
      // Email delivery agent (volunteer) — pickup rejection recorded
      const volunteerUser = await userRepository.findById(volunteerId, { select: "email name" });
      if (volunteerUser?.email && donorUser)
        emailService.sendPickupRejectedVolunteer(volunteerUser, claim.listingId, donorUser);
    } catch (_) {}

    return updated;
  },

  // ─── NGO Final Inspection ───────────────────────────────────────────────────

  ngoInspect: async (
    claimId,
    ngoId,
    { decision, reason, comments, rejectionOtp } = {},
    { ipAddress } = {}
  ) => {
    const claim = await claimRepository.findById(claimId, {
      populate: [
        { path: "listingId", select: "title _id" },
        { path: "volunteerId", select: "_id name email redFlagCount status" },
      ],
    });

    if (!claim) throw AppError.notFound("Claim not found.");
    if (claim.ngoId?.toString() !== ngoId.toString()) {
      throw AppError.forbidden("You are not the claiming NGO for this donation.");
    }
    if (claim.status !== "picked_up") {
      throw AppError.badRequest(`Cannot perform final inspection on claim in "${claim.status}" status.`);
    }

    if (decision === "accepted") {
      await claimRepository.updateOne(
        { _id: claimId },
        {
          ngoInspectionStatus: "accepted",
          ngoInspectedAt: new Date(),
        }
      );
      return claimRepository.findById(claimId);
    }

    // NGO Rejected — Verify 5-Digit Delivery Rejection OTP stored in DB
    const expectedRejectionOtp = claim.deliveryRejectionOtp;
    if (!expectedRejectionOtp) {
      throw AppError.badRequest("No rejection OTP has been sent yet. Please send the OTP to the delivery agent first.");
    }
    if (!rejectionOtp || rejectionOtp.trim() !== expectedRejectionOtp.trim()) {
      throw AppError.badRequest("Invalid Delivery Rejection OTP. Please ask the delivery agent to check their latest email.");
    }

    // NGO Rejected
    const updated = await claimRepository.updateOne(
      { _id: claimId },
      {
        status: "ngo_rejected",
        ngoInspectionStatus: "rejected",
        ngoRejectionReason: reason || "food_spoiled",
        ngoRejectionComments: comments || "",
        ngoInspectedAt: new Date(),
      }
    );

    await foodListingRepository.updateOne(
      { _id: claim.listingId._id },
      { status: "ngo_rejected", expiresAt: new Date() }
    );

    // Automatic 100% full refund to NGO if claim was paid
    if (claim.paymentDetails?.paymentStatus === "paid") {
      await claimService.executeClaimRefund(claimId, "ngo_rejected");
    }

    // ─── VOLUNTEER RED FLAG PROCESSOR ─────────────────────────────────────────
    // Volunteer receives a red flag whenever the NGO rejects the delivery,
    // regardless of the specific rejection reason.
    if (claim.volunteerId) {
      const volunteer = await userRepository.findById(claim.volunteerId._id);
      if (volunteer) {
        volunteer.redFlagCount = (volunteer.redFlagCount || 0) + 1;
        volunteer.redFlagHistory = volunteer.redFlagHistory || [];
        volunteer.redFlagHistory.push({
          reason: reason || "ngo_final_rejection",
          comments: comments || "",
          reportedBy: ngoId,
          claimId,
          type: "ngo_final_rejection",
          timestamp: new Date(),
        });

        const currentCount = volunteer.redFlagCount;
        if (currentCount === 3) {
          emailService.sendVolunteerWarningEmail?.(volunteer, 3);
          notificationService.notifyVolunteerWarning(volunteer._id, currentCount);
          await auditLogRepository.log({
            action: "volunteer.warning_sent",
            actorId: ngoId,
            actorRole: "ngo",
            targetModel: "User",
            targetId: volunteer._id,
            note: "3 Volunteer Red Flags reached — warning email dispatched",
          });
        } else if (currentCount >= 5 && volunteer.status !== "suspended") {
          const sevenDays = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
          volunteer.status = "suspended";
          volunteer.suspendedAt = new Date();
          volunteer.suspendedUntil = sevenDays;
          volunteer.suspensionReason = "Automated 7-Day Suspension: Accumulated 5 delivery red flags.";
          if (typeof volunteer.clearAllRefreshTokens === "function") {
            volunteer.clearAllRefreshTokens();
          }
          emailService.sendAccountSuspended?.(volunteer);
          notificationService.notifyAccountSuspended(volunteer._id);
          await auditLogRepository.log({
            action: "volunteer.suspended",
            actorId: ngoId,
            actorRole: "ngo",
            targetModel: "User",
            targetId: volunteer._id,
            after: {
              status: "suspended",
              suspendedAt: new Date(),
              suspendedUntil: sevenDays,
              suspensionReason: "Automated 7-Day Suspension: Accumulated 5 delivery red flags.",
            },
            note: "5 Volunteer Red Flags reached — 7-day account suspension applied",
          });
        } else {
          notificationService.notifyVolunteerRedFlag(volunteer._id, currentCount, "the recipient rejected this delivery");
        }

        await volunteer.save();
      }
    }

    await auditLogRepository.log({
      action: "claim.ngo_rejected",
      actorId: ngoId,
      actorRole: "ngo",
      targetModel: "Claim",
      targetId: claimId,
      after: { reason, comments },
      ipAddress,
    });

    // Email donor notifying delivery was rejected by recipient
    try {
      const donorUser = await userRepository.findById(claim.donorId, { select: "email name organizationName" });
      if (donorUser?.email) emailService.sendRecipientRejectedDelivery(donorUser, claim.listingId);
      // Email recipient (NGO) — rejection recorded
      const ngoUser = await userRepository.findById(claim.ngoId, { select: "email name organizationName" });
      if (ngoUser?.email) emailService.sendDeliveryRejectedNgo(ngoUser, claim.listingId);
      // Email delivery agent (volunteer) — recipient rejected their delivery
      const vol = claim.volunteerId;
      if (vol?.email && ngoUser)
        emailService.sendDeliveryRejectedVolunteer(vol, claim.listingId, ngoUser);
    } catch (_) {}

    return updated;
  },

  // ─── Get Unrated Delivered Claim for NGO ─────────────────────────────────────
  getUnratedDelivered: async (ngoId) => {
    const claim = await claimRepository.findOne(
      {
        ngoId,
        status: "delivered",
        volunteerId: { $ne: null },
        "volunteerRating.rating": null,
      },
      {
        populate: [
          { path: "volunteerId", select: "name email avatar phone averageRating totalRatingsCount" },
          { path: "listingId", select: "title" },
        ],
        sort: { deliveredAt: -1 },
      }
    );
    return claim;
  },

  // ─── Rate Volunteer (NGO) ───────────────────────────────────────────────────
  rateVolunteer: async (claimId, ngoId, { rating, feedback }) => {
    const numRating = parseInt(rating, 10);
    if (isNaN(numRating) || numRating < 1 || numRating > 5) {
      throw AppError.badRequest("Rating must be an integer between 1 and 5.");
    }

    const claim = await claimRepository.findById(claimId);
    if (!claim) throw AppError.notFound("Claim not found.");
    if (claim.ngoId?.toString() !== ngoId.toString()) {
      throw AppError.forbidden("You can only rate deliveries completed for your NGO.");
    }
    if (claim.status !== "delivered") {
      throw AppError.badRequest("Can only rate completed deliveries.");
    }
    if (!claim.volunteerId) {
      throw AppError.badRequest("No volunteer assigned to this delivery.");
    }

    // Save rating on claim
    claim.volunteerRating = {
      rating: numRating,
      feedback: feedback ? String(feedback).trim() : "",
      ratedAt: new Date(),
    };
    await claim.save();

    // Recalculate Volunteer's average rating
    const volunteerId = claim.volunteerId;
    const ratedClaims = await claimRepository.find({
      volunteerId,
      "volunteerRating.rating": { $ne: null },
    });

    const totalRatings = ratedClaims.length;
    const sumRatings = ratedClaims.reduce((sum, c) => sum + (c.volunteerRating?.rating || 0), 0);
    const avgRating = totalRatings > 0 ? parseFloat((sumRatings / totalRatings).toFixed(1)) : 0;

    await userRepository.updateOne(
      { _id: volunteerId },
      { averageRating: avgRating, totalRatingsCount: totalRatings }
    );

    return claim;
  },

  // ─── Resend OTP Email ──────────────────────────────────────────────────────────
  resendOtpEmail: async (claimId, requesterId, requesterRole, type, { ipAddress } = {}) => {
    const claim = await claimRepository.findById(claimId, {
      populate: [
        { path: "listingId", select: "title _id" },
        { path: "ngoId",      select: "_id name organizationName email" },
        { path: "volunteerId", select: "_id name email" },
      ],
    });
    if (!claim) throw AppError.notFound("Claim not found.");

    if (type === "pickup") {
      // Generate fresh random Pickup OTP and save to DB — donor → agent
      const donor = await userRepository.findById(claim.donorId, { select: "name organizationName email" });
      if (!donor) throw AppError.badRequest("Donor not found.");
      const otp = generateOtp();
      await claimRepository.updateOne({ _id: claimId }, { pickupOtp: otp });
      if (donor.email) await emailService.sendPickupOtp(donor, otp, claim.listingId);

    } else if (type === "rejection") {
      // Generate fresh random Rejection OTP and save to DB — donor → agent (reject pickup)
      const donor = await userRepository.findById(claim.donorId, { select: "name organizationName email" });
      if (!donor) throw AppError.badRequest("Donor not found.");
      const otp = generateOtp();
      await claimRepository.updateOne({ _id: claimId }, { rejectionOtp: otp });
      if (donor.email) await emailService.sendRejectionOtp(donor, otp, claim.listingId);

    } else if (type === "delivery") {
      // Generate fresh random Delivery OTP and save to DB — recipient → agent (confirm delivery)
      const ngo = claim.ngoId;
      if (!ngo) throw AppError.badRequest("Recipient not found.");
      const otp = generateOtp();
      await claimRepository.updateOne({ _id: claimId }, { deliveryOtp: otp });
      if (ngo.email) await emailService.sendDeliveryOtp(ngo, otp, claim.listingId);

    } else if (type === "delivery_rejection") {
      // Generate fresh random Delivery Rejection OTP and save to DB — agent → recipient (reject delivery)
      const vol = claim.volunteerId;
      if (!vol) throw AppError.badRequest("Delivery agent not found.");
      const otp = generateOtp();
      await claimRepository.updateOne({ _id: claimId }, { deliveryRejectionOtp: otp });
      if (vol.email) await emailService.sendDeliveryRejectionOtp(vol, otp, claim.listingId);

    } else {
      throw AppError.badRequest("Invalid OTP type. Must be 'pickup', 'rejection', 'delivery', or 'delivery_rejection'.");
    }

    return { resent: true };
  },

  // ─── Initiate Claim Payment / Concurrency Lock ──────────────────────────────
  initiateClaimPayment: async (ngoId, { listingId }, { email } = {}) => {
    // 1. Enforce Max 2 Active Claims Per NGO
    const activeNgoClaimsCount = await claimRepository.count({
      ngoId,
      status: { $in: ["pending", "confirmed", "claimed", "assigned", "picked_up"] },
    });

    if (activeNgoClaimsCount >= 2) {
      throw AppError.conflict("Maximum active claims limit reached. You can only have up to 2 active food claims at a time.");
    }

    // 2. Atomic Lock on Listing (Prevents race condition between simultaneous claims)
    const { FoodListing } = await import("../models/FoodListing.js");
    const now = new Date();
    const tenMinsLater = new Date(now.getTime() + 10 * 60 * 1000);

    const listing = await FoodListing.findOneAndUpdate(
      { _id: listingId, status: "available" },
      {
        status: "reserved_for_payment",
        reservedBy: ngoId,
        reservedUntil: tenMinsLater,
      },
      { new: true }
    ).populate("donorId");

    if (!listing) {
      throw AppError.conflict("This food item is no longer available or is currently being claimed by another recipient.");
    }

    const price = listing.price || 0;
    if (price <= 0) {
      // Free item: release lock immediately and let client proceed to standard submit
      await FoodListing.updateOne(
        { _id: listingId, reservedBy: ngoId, status: "reserved_for_payment" },
        { status: "available", reservedBy: null, reservedUntil: null, reservedOrderId: null }
      );
      return { requiresPayment: false, price: 0 };
    }

    // Paid item: Check Razorpay credentials and Create Razorpay Standard Order
    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
      await FoodListing.updateOne(
        { _id: listingId, reservedBy: ngoId, status: "reserved_for_payment" },
        { status: "available", reservedBy: null, reservedUntil: null, reservedOrderId: null }
      );
      throw AppError.internalServerError("Razorpay API credentials are not configured on the server.");
    }

    try {
      const { razorpayService } = await import("./razorpayService.js");
      const orderPayload = {
        totalAmountINR: price,
        listingId: listing._id,
        recipientId: ngoId,
      };
      if (email) {
        orderPayload.recipientEmail = email;
      }
      const orderData = await razorpayService.createStandardOrder(orderPayload);

      // Save order ID on listing for reconciliation
      await FoodListing.updateOne(
        { _id: listing._id, reservedBy: ngoId, status: "reserved_for_payment" },
        { reservedOrderId: orderData.order.id }
      );

      return {
        requiresPayment: true,
        price,
        order: orderData.order,
        keyId: env.RAZORPAY_KEY_ID,
        platformFee: orderData.platformFeeINR,
        donorAmount: orderData.donorAmountINR,
        ...(email ? { email } : {}),
      };
    } catch (orderErr) {
      // Revert reservation lock if order creation failed
      await FoodListing.updateOne(
        { _id: listingId, reservedBy: ngoId, status: "reserved_for_payment" },
        { status: "available", reservedBy: null, reservedUntil: null, reservedOrderId: null }
      );
      throw orderErr;
    }
  },

  // ─── Verify Claim Payment & Finalize Claim ─────────────────────────────────
  verifyClaimPayment: async (ngoId, { listingId, ngoNote, estimatedBeneficiaries, razorpayOrderId, razorpayPaymentId, razorpaySignature }, { ipAddress } = {}) => {
    // 1. Idempotency Check — if claim already finalized for this order ID, return existing claim
    const existingClaim = await claimRepository.findOne({
      "paymentDetails.razorpayOrderId": razorpayOrderId,
    });
    if (existingClaim) {
      return existingClaim;
    }

    const { FoodListing } = await import("../models/FoodListing.js");
    const listing = await FoodListing.findById(listingId).populate("donorId");
    if (!listing) throw AppError.notFound("Food listing not found.");

    // 2. Verify reservation ownership
    if (listing.reservedBy && listing.reservedBy.toString() !== ngoId.toString()) {
      throw AppError.forbidden("This food listing reservation belongs to another user or has expired.");
    }

    const { razorpayService } = await import("./razorpayService.js");

    // 3. Cryptographic signature verification
    const isValidSignature = razorpayService.verifyPaymentSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature);
    if (!isValidSignature) {
      await FoodListing.updateOne(
        { _id: listingId, reservedBy: ngoId, reservedOrderId: razorpayOrderId, status: "reserved_for_payment" },
        { status: "available", reservedBy: null, reservedUntil: null, reservedOrderId: null }
      );
      throw AppError.badRequest("Invalid payment signature.");
    }

    // 4. Server-Side Verification against Razorpay API
    const payment = await razorpayService.fetchPayment(razorpayPaymentId);
    if (!payment) {
      throw AppError.badRequest("Payment record not found on Razorpay.");
    }
    if (payment.status !== "captured") {
      throw AppError.badRequest(`Payment status is "${payment.status}", expected captured.`);
    }
    if (payment.order_id !== razorpayOrderId) {
      throw AppError.badRequest("Razorpay Order ID mismatch.");
    }

    const price = listing.price || 0;
    const expectedPaise = Math.round(price * 100);
    if (payment.amount !== expectedPaise) {
      throw AppError.badRequest(`Payment amount mismatch. Expected ₹${price}, received ₹${payment.amount / 100}.`);
    }
    if (payment.currency !== "INR") {
      throw AppError.badRequest(`Payment currency mismatch. Expected INR, received ${payment.currency}.`);
    }

    const feePercent = env.PLATFORM_SERVICE_FEE_PERCENT !== undefined ? env.PLATFORM_SERVICE_FEE_PERCENT : 5;
    const platformFee = Math.round(price * (feePercent / 100) * 100) / 100;
    const donorAmount = Math.round((price - platformFee) * 100) / 100;

    // 5. Concurrency-safe atomic reservation transition BEFORE Claim creation
    const updateResult = await FoodListing.updateOne(
      { _id: listingId, reservedBy: ngoId, reservedOrderId: razorpayOrderId, status: "reserved_for_payment" },
      { status: "claimed", reservedBy: ngoId, reservedOrderId: razorpayOrderId, reservedUntil: null }
    );

    const isTransitioned = (updateResult?.matchedCount > 0) || (updateResult?.n > 0) || (updateResult?.modifiedCount > 0);
    if (!isTransitioned) {
      // Check if another concurrent request already finalized the claim for this order
      const concurrentClaim = await claimRepository.findOne({
        "paymentDetails.razorpayOrderId": razorpayOrderId,
      });
      if (concurrentClaim) {
        return concurrentClaim;
      }
      throw AppError.conflict("Food listing reservation could not be finalized. Reservation has expired or was modified.");
    }

    let claim;
    try {
      claim = await claimRepository.create({
        listingId,
        ngoId,
        donorId: listing.donorId._id || listing.donorId,
        ngoNote,
        estimatedBeneficiaries: estimatedBeneficiaries || 1,
        status: "confirmed",
        confirmedAt: new Date(),
        paymentDetails: {
          razorpayOrderId,
          razorpayPaymentId,
          razorpayTransferId: null,
          totalAmount: price,
          platformFee,
          donorAmount,
          donorAmountState: "PENDING",
          paymentStatus: "paid",
          escrowReleased: false,
        },
        statusHistory: [
          { status: "pending", changedBy: ngoId, timestamp: new Date() },
          { status: "confirmed", changedBy: ngoId, timestamp: new Date() },
        ],
      });
    } catch (claimErr) {
      if (claimErr.code === 11000) {
        const raceClaim = await claimRepository.findOne({
          $or: [
            { "paymentDetails.razorpayOrderId": razorpayOrderId },
            { "paymentDetails.razorpayPaymentId": razorpayPaymentId },
          ],
        });
        if (raceClaim) {
          return raceClaim;
        }
      }
      // Compensating rollback: Revert listing back to reserved_for_payment using exact ownership identity
      await FoodListing.updateOne(
        {
          _id: listingId,
          status: "claimed",
          reservedBy: ngoId,
          reservedOrderId: razorpayOrderId,
        },
        {
          status: "reserved_for_payment",
          reservedBy: ngoId,
          reservedOrderId: razorpayOrderId,
          reservedUntil: new Date(Date.now() + 5 * 60 * 1000),
        }
      );
      throw claimErr;
    }

    notificationService.notifyClaimConfirmed(listing.donorId._id || listing.donorId, listing, claim._id);

    await auditLogRepository.log({
      action: "claim.paid_and_confirmed",
      actorId: ngoId,
      actorRole: "ngo",
      targetModel: "Claim",
      targetId: claim._id,
      metadata: { totalAmount: price, razorpayPaymentId, razorpayTransferId: null },
      ipAddress,
    });

    return claim;
  },

  // ─── Authoritative Centralized Refund Processor ───────────────────────────
  executeClaimRefund: async (claimId, reason = "claim_failure") => {
    const claimIdStr = claimId?.toString();
    if (claimIdStr && activeRefundPromises.has(claimIdStr)) {
      logger.info(`[ClaimService Refund] Concurrent refund in progress for claim ${claimIdStr} — returning existing operation`);
      return activeRefundPromises.get(claimIdStr);
    }

    const refundOperation = (async () => {
      const claim = await claimRepository.findById(claimId);
      if (!claim) return null;

      if (claim.paymentDetails?.paymentStatus !== "paid") {
        return claim;
      }

      if (claim.paymentDetails?.paymentStatus === "refunded" || claim.paymentDetails?.donorAmountState === "REFUNDED") {
        return claim;
      }

      const paymentId = claim.paymentDetails.razorpayPaymentId;
      const totalAmount = claim.paymentDetails.totalAmount;

      if (!paymentId || !totalAmount) {
        logger.warn(`[ClaimService Refund] Missing paymentId or totalAmount for claim ${claimId}`);
        return claim;
      }

      try {
        const { razorpayService } = await import("./razorpayService.js");
        const refundRes = await razorpayService.refundPayment(paymentId, totalAmount);
        const refundId = refundRes?.id || null;
        const refundStatus = refundRes?.status;

        // ONLY an explicit "processed" status (or "already_refunded" idempotency) marks the refund as completed.
        // Any other status ("pending", "failed", "unknown", undefined, null, etc.) leaves it as "refund_pending".
        if (refundStatus === "processed" || refundStatus === "already_refunded") {
          const updatePayload = {
            "paymentDetails.paymentStatus": "refunded",
            "paymentDetails.refundedAt": new Date(),
            "paymentDetails.donorAmountState": "REFUNDED",
          };
          if (refundId) {
            updatePayload["paymentDetails.razorpayRefundId"] = refundId;
          }
          await claimRepository.updateOne({ _id: claimId }, updatePayload);
          logger.info(`[ClaimService Refund] Successfully refunded ₹${totalAmount} for claim ${claimId} (Razorpay Refund ID: ${refundId})`);
        } else {
          const updatePayload = {
            "paymentDetails.paymentStatus": "refund_pending",
          };
          if (refundId) {
            updatePayload["paymentDetails.razorpayRefundId"] = refundId;
          }
          await claimRepository.updateOne({ _id: claimId }, updatePayload);
          logger.info(`[ClaimService Refund] Refund status "${refundStatus}" for claim ${claimId} — marked refund_pending (Refund ID: ${refundId})`);
        }
      } catch (err) {
        logger.error(`[ClaimService Refund] Refund failed for claim ${claimId}:`, err);
        await claimRepository.updateOne(
          { _id: claimId },
          {
            "paymentDetails.paymentStatus": "refund_pending",
          }
        );
      }
      return claimRepository.findById(claimId);
    })();

    if (claimIdStr) {
      activeRefundPromises.set(claimIdStr, refundOperation);
    }

    try {
      return await refundOperation;
    } finally {
      if (claimIdStr) {
        activeRefundPromises.delete(claimIdStr);
      }
    }
  },

  // ─── Cancel payment reservation if checkout is closed ──────────────────────
  cancelPaymentReservation: async (ngoId, listingId, orderId = null) => {
    const { FoodListing } = await import("../models/FoodListing.js");
    const filter = {
      _id: listingId,
      reservedBy: ngoId,
      status: "reserved_for_payment",
    };
    if (orderId) {
      filter.reservedOrderId = orderId;
    }
    await FoodListing.updateOne(
      filter,
      { status: "available", reservedBy: null, reservedUntil: null, reservedOrderId: null }
    );
  },

  // ─── 10-Minute Fallback & Stale Reservation Reconciliation ─────────────────
  /**
   * Primary scheduled reconciler (called via expiryJob).
   * Instruction 1: Every reconciliation update is atomic and verifies the exact
   *                reservedOrderId + reservation owner before modifying the listing.
   * Instruction 2: A captured payment must match the exact listing, recipient, and order
   *                before finalizing.
   * Instruction 3: Kept as dedicated scheduled job; not called on every initiateClaimPayment().
   */
  reconcileStaleReservations: async () => {
    const { FoodListing } = await import("../models/FoodListing.js");
    const now = new Date();

    let staleListings = [];
    try {
      staleListings = await FoodListing.find({
        status: "reserved_for_payment",
        reservedUntil: { $lt: now },
      }).populate("donorId");
    } catch (findErr) {
      logger.warn("[reconcileStaleReservations] Querying stale reservations failed:", findErr);
      return 0;
    }

    if (!staleListings || staleListings.length === 0) {
      return 0;
    }

    let reconciledCount = 0;

    for (const listing of staleListings) {
      const orderId = listing.reservedOrderId;
      const ngoId = listing.reservedBy;
      const listingId = listing._id;

      // Case 1: Missing or null order ID — atomically release verifying owner and null order ID
      if (!orderId) {
        const res = await FoodListing.updateOne(
          {
            _id: listingId,
            reservedBy: ngoId,
            reservedOrderId: null,
            status: "reserved_for_payment",
            reservedUntil: { $lt: now },
          },
          { status: "available", reservedBy: null, reservedUntil: null, reservedOrderId: null }
        );
        const isReleased = (res?.matchedCount > 0) || (res?.n > 0) || (res?.modifiedCount > 0);
        if (isReleased) {
          reconciledCount++;
        }
        continue;
      }

      // Case 2: Exact match check: claim already created for this exact listing, recipient, and order
      const existingClaim = await claimRepository.findOne({
        listingId,
        ngoId,
        "paymentDetails.razorpayOrderId": orderId,
      });

      if (existingClaim) {
        // Claim already exists; atomically transition listing to claimed
        const claimUpdate = await FoodListing.updateOne(
          {
            _id: listingId,
            reservedBy: ngoId,
            reservedOrderId: orderId,
            status: "reserved_for_payment",
          },
          { status: "claimed", reservedBy: ngoId, reservedOrderId: orderId, reservedUntil: null }
        );
        const isClaimUpdated = (claimUpdate?.matchedCount > 0) || (claimUpdate?.n > 0) || (claimUpdate?.modifiedCount > 0);
        if (isClaimUpdated) {
          reconciledCount++;
        }
        continue;
      }

      // Case 3: Reconcile with Razorpay API
      try {
        const { razorpayService } = await import("./razorpayService.js");
        const paymentsData = await razorpayService.fetchOrderPayments(orderId);
        const payments = paymentsData?.items || [];

        // Exact match check: captured payment for this exact order
        const capturedPayment = payments.find(
          (p) => p.order_id === orderId && p.status === "captured"
        );

        if (capturedPayment) {
          // Verify notes match exact listing and recipient if present
          let notesMatch = true;
          if (capturedPayment.notes) {
            if (capturedPayment.notes.listingId && capturedPayment.notes.listingId.toString() !== listingId.toString()) {
              notesMatch = false;
            }
            if (capturedPayment.notes.recipientId && capturedPayment.notes.recipientId.toString() !== ngoId.toString()) {
              notesMatch = false;
            }
          }

          if (!notesMatch) {
            logger.error(`[reconcileStaleReservations] Mismatched payment notes for payment ${capturedPayment.id} on listing ${listingId}`);
            continue;
          }

          const price = listing.price || 0;
          const expectedPaise = Math.round(price * 100);
          if (capturedPayment.amount !== expectedPaise) {
            logger.error(`[reconcileStaleReservations] Payment amount mismatch for payment ${capturedPayment.id}. Expected ${expectedPaise}, got ${capturedPayment.amount}`);
            continue;
          }
          if (capturedPayment.currency !== "INR") {
            logger.error(`[reconcileStaleReservations] Payment currency mismatch for payment ${capturedPayment.id}. Expected INR, got ${capturedPayment.currency}`);
            continue;
          }

          // Check if claim already exists for this exact listing + NGO + Razorpay order before transitioning
          const concurrentClaim = await claimRepository.findOne({
            listingId,
            ngoId,
            "paymentDetails.razorpayOrderId": orderId,
          });
          if (concurrentClaim) {
            await FoodListing.updateOne(
              {
                _id: listingId,
                reservedBy: ngoId,
                reservedOrderId: orderId,
                status: "reserved_for_payment",
              },
              { status: "claimed", reservedBy: ngoId, reservedOrderId: orderId, reservedUntil: null }
            );
            reconciledCount++;
            continue;
          }

          // Atomically update listing to claimed verifying exact listing, owner, and orderId
          const listingUpdate = await FoodListing.updateOne(
            {
              _id: listingId,
              reservedBy: ngoId,
              reservedOrderId: orderId,
              status: "reserved_for_payment",
            },
            { status: "claimed", reservedBy: ngoId, reservedOrderId: orderId, reservedUntil: null }
          );

          const isMatched = (listingUpdate?.matchedCount > 0) || (listingUpdate?.n > 0) || (listingUpdate?.modifiedCount > 0);
          if (!isMatched) {
            continue;
          }

          logger.info(`[reconcileStaleReservations] Finalizing claim for verified captured payment ${capturedPayment.id}, order ${orderId}, listing ${listingId}`);

          const feePercent = env.PLATFORM_SERVICE_FEE_PERCENT !== undefined ? env.PLATFORM_SERVICE_FEE_PERCENT : 5;
          const platformFee = Math.round(price * (feePercent / 100) * 100) / 100;
          const donorAmount = Math.round((price - platformFee) * 100) / 100;

          let claim;
          try {
            claim = await claimRepository.create({
              listingId,
              ngoId,
              donorId: listing.donorId?._id || listing.donorId,
              estimatedBeneficiaries: listing.quantity || 1,
              status: "confirmed",
              confirmedAt: new Date(),
              paymentDetails: {
                razorpayOrderId: orderId,
                razorpayPaymentId: capturedPayment.id,
                razorpayTransferId: null,
                totalAmount: price,
                platformFee,
                donorAmount,
                donorAmountState: "PENDING",
                paymentStatus: "paid",
                escrowReleased: false,
              },
              statusHistory: [
                { status: "pending", changedBy: ngoId, timestamp: new Date() },
                { status: "confirmed", changedBy: ngoId, timestamp: new Date() },
              ],
            });
          } catch (claimCreateErr) {
            if (claimCreateErr.code === 11000) {
              const raceClaim = await claimRepository.findOne({
                $or: [
                  { "paymentDetails.razorpayOrderId": orderId },
                  { "paymentDetails.razorpayPaymentId": capturedPayment.id },
                ],
              });
              if (raceClaim) {
                reconciledCount++;
                continue;
              }
            }
            logger.error(`[reconcileStaleReservations] Claim creation failed after listing claim for listing ${listingId}, order ${orderId}. Reverting listing state.`, claimCreateErr);
            // Compensating rollback: Revert listing back to reserved_for_payment!
            // Conditioned on exact reservation owner and orderId
            await FoodListing.updateOne(
              {
                _id: listingId,
                status: "claimed",
                reservedBy: ngoId,
                reservedOrderId: orderId,
              },
              {
                status: "reserved_for_payment",
                reservedBy: ngoId,
                reservedOrderId: orderId,
                reservedUntil: new Date(now.getTime() + 5 * 60 * 1000),
              }
            );
            continue;
          }

          try {
            notificationService.notifyClaimConfirmed(listing.donorId?._id || listing.donorId, listing, claim._id);
          } catch (_) {}

          reconciledCount++;
        } else {
          // Definitely not paid -> atomically release verifying exact listing, owner, and orderId
          const releaseResult = await FoodListing.updateOne(
            {
              _id: listingId,
              reservedBy: ngoId,
              reservedOrderId: orderId,
              status: "reserved_for_payment",
            },
            { status: "available", reservedBy: null, reservedUntil: null, reservedOrderId: null }
          );
          const isReleased = (releaseResult?.matchedCount > 0) || (releaseResult?.n > 0) || (releaseResult?.modifiedCount > 0);
          if (isReleased) {
            reconciledCount++;
          }
        }
      } catch (rzpErr) {
        // Razorpay API unreachable or timeout:
        // PRESERVE RECOVERABLE STATE: do NOT release to available!
        // Atomically extend reservedUntil by 5 minutes to retry without releasing to another user
        logger.warn(`[reconcileStaleReservations] Preserving recoverable state for listing ${listingId}, order ${orderId}: ${rzpErr.message}`);
        await FoodListing.updateOne(
          {
            _id: listingId,
            reservedBy: ngoId,
            reservedOrderId: orderId,
            status: "reserved_for_payment",
          },
          { reservedUntil: new Date(now.getTime() + 5 * 60 * 1000) }
        );
      }
    }

    return reconciledCount;
  },
};


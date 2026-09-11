import { foodListingRepository, userRepository, auditLogRepository, claimRepository } from "../repositories/index.js";
import { notificationService } from "./notificationService.js";
import { uploadService } from "./uploadService.js";
import { computePriorityScore } from "../utils/priorityScore.js";
import { AppError } from "../utils/AppError.js";
import { getPaginationParams, getSortParams } from "../utils/pagination.js";

export const foodListingService = {
  // ─── Create listing ───────────────────────────────────────────────────────────

  create: async (donorId, data, files = [], { ipAddress } = {}) => {
    const donor = await userRepository.findById(donorId);
    if (!donor) throw AppError.notFound("Donor not found.");

    // Bank details required for ALL food listings (paid and free)
    const hasCompleteBankDetails =
      donor.bankDetails?.accountHolderName &&
      donor.bankDetails?.ifscCode &&
      donor.bankDetails?.verificationStatus === "SELF_DECLARED";

    if (!hasCompleteBankDetails) {
      throw AppError.badRequest(
        "BANK_DETAILS_REQUIRED: Complete your bank details before listing food."
      );
    }

    // ── Idempotency guard — prevent duplicate listings from request replays ──
    const thirtySecondsAgo = new Date(Date.now() - 30 * 1000);
    const recentDuplicate = await foodListingRepository.findOne({
      donorId,
      title: data.title?.trim(),
      expiresAt: data.expiresAt,
      createdAt: { $gte: thirtySecondsAgo },
      deletedAt: null,
    });
    if (recentDuplicate) {
      return recentDuplicate; // silently return the existing listing instead of creating a new one
    }

    // Upload images if provided
    const images = [];
    for (const file of files) {
      const uploaded = await uploadService.uploadListingImage(file);
      images.push(uploaded);
    }

    const numPrice = Math.max(0, Number(data.price) || 0);

    const listing = await foodListingRepository.create({
      ...data,
      price: numPrice,
      isPaid: numPrice > 0,
      donorId,
      images,
    });


    // Compute and save initial priority score (no volunteer distance yet)
    const score = computePriorityScore(listing, 0);
    await foodListingRepository.updatePriorityScore(listing._id, score);

    // Side effects — listing posted email removed per spec

    await auditLogRepository.log({
      action: "listing.created",
      actorId: donorId,
      actorRole: "donor",
      targetModel: "FoodListing",
      targetId: listing._id,
      after: { title: listing.title, quantity: listing.quantity },
      ipAddress,
    });

    return listing;
  },

  // ─── Get single listing ───────────────────────────────────────────────────────

  getById: async (id, requesterId) => {
    const listing = await foodListingRepository.findById(id, {
      populate: { path: "donorId", select: "name organizationName phone address avatar donorType isEmailVerified" },
    });
    if (!listing) throw AppError.notFound("Food listing not found.");

    // Increment view count (fire-and-forget)
    foodListingRepository.incrementViewCount(id);

    return listing;
  },

  // ─── List listings ────────────────────────────────────────────────────────────

  getAll: async (query, requesterRole, requesterId) => {
    const { page, limit, skip } = getPaginationParams(query);
    const sort = getSortParams(query, { priorityScore: -1, createdAt: -1 });

    const filter = buildListingFilter(query, requesterRole, requesterId);
    const { docs, total } = await foodListingRepository.findAvailablePaginated({
      page,
      limit,
      sort,
      filter,
    });

    return { docs, total, page, limit };
  },

  getByDonor: async (donorId, query) => {
    const { page, limit } = getPaginationParams(query);
    const sort = getSortParams(query, { createdAt: -1 });
    return foodListingRepository.findByDonorPaginated(donorId, {
      page,
      limit,
      sort,
      status: query.status,
    });
  },

  getNearby: async (coordinates, radiusKm = 10, additionalFilters = {}) => {
    const radiusMeters = radiusKm * 1000;
    return foodListingRepository.findNearby(coordinates, radiusMeters, additionalFilters);
  },

  // ─── Update listing ───────────────────────────────────────────────────────────

  update: async (id, donorId, data, newFiles = [], { ipAddress } = {}) => {
    const listing = await foodListingRepository.findById(id);
    if (!listing) throw AppError.notFound("Food listing not found.");
    if (listing.donorId.toString() !== donorId.toString()) {
      throw AppError.forbidden("You can only edit your own listings.");
    }
    if (["delivered", "expired", "cancelled"].includes(listing.status)) {
      throw AppError.badRequest(`Cannot edit a listing with status "${listing.status}".`);
    }

    const before = { title: listing.title, quantity: listing.quantity, status: listing.status };

    // Upload any new images
    const newImages = [];
    for (const file of newFiles) {
      const uploaded = await uploadService.uploadListingImage(file);
      newImages.push(uploaded);
    }

    const updates = { ...data };

    if (data.price !== undefined) {
      const numPrice = Math.max(0, Number(data.price) || 0);
      if (listing.status !== "available" && numPrice !== listing.price) {
        throw AppError.badRequest(
          `Cannot modify listing price while listing is in "${listing.status}" status.`
        );
      }
      if (numPrice > 0) {
        const donor = await userRepository.findById(donorId);
        if (!donor?.bankDetails?.isVerified && donor?.bankDetails?.verificationStatus !== "SELF_DECLARED") {
          throw AppError.badRequest(
            "To post a paid food listing, you must first provide your bank payout account details in your profile settings."
          );
        }
      }
      updates.price = numPrice;
      updates.isPaid = numPrice > 0;
    }

    // Handle image removal: if keepImages is provided, delete images not in the keep list
    if (data.keepImages !== undefined) {
      let keepPublicIds = [];
      try {
        keepPublicIds = JSON.parse(data.keepImages);
      } catch {
        keepPublicIds = [];
      }
      delete updates.keepImages;

      // Delete removed images from Cloudinary
      for (const img of listing.images || []) {
        if (img.publicId && !keepPublicIds.includes(img.publicId)) {
          uploadService.deleteImage(img.publicId); // fire-and-forget
        }
      }

      // Retained existing images + new uploads
      const retained = (listing.images || []).filter(
        (img) => !img.publicId || keepPublicIds.includes(img.publicId)
      );
      updates.images = [...retained, ...newImages];
    } else if (newImages.length > 0) {
      updates.images = [...(listing.images || []), ...newImages];
    }

    // Recompute priority score if expiry or quantity changed
    if (data.expiresAt || data.quantity) {
      const merged = { ...listing.toObject(), ...updates };
      const score = computePriorityScore(merged, 0);
      updates.priorityScore = score;
    }

    const updated = await foodListingRepository.updateById(id, updates);

    await auditLogRepository.log({
      action: "listing.updated",
      actorId: donorId,
      actorRole: "donor",
      targetModel: "FoodListing",
      targetId: id,
      before,
      after: { title: updated.title, quantity: updated.quantity },
      ipAddress,
    });

    return updated;
  },

  // ─── Update status ────────────────────────────────────────────────────────────

  updateStatus: async (id, actorId, actorRole, status, { ipAddress } = {}) => {
    const listing = await foodListingRepository.findById(id);
    if (!listing) throw AppError.notFound("Food listing not found.");

    // Only donor (owner) or admin can manually change status
    if (actorRole !== "admin" && listing.donorId.toString() !== actorId.toString()) {
      throw AppError.forbidden("You do not have permission to change this listing's status.");
    }

    // Validate allowed status transitions
    const allowedTransitions = {
      available: ["cancelled"],
      claimed: ["available", "cancelled"],
    };

    if (
      actorRole !== "admin" &&
      allowedTransitions[listing.status] &&
      !allowedTransitions[listing.status].includes(status)
    ) {
      throw AppError.badRequest(
        `Cannot transition status from "${listing.status}" to "${status}".`
      );
    }

    if (status === "cancelled") {
      const activeClaim = await claimRepository.findActiveByListing(id);
      if (activeClaim || listing.status !== "available") {
        throw AppError.badRequest("Cannot cancel a food listing once it has been claimed by a recipient.");
      }
      for (const img of listing.images || []) {
        if (img.publicId) await uploadService.deleteImage(img.publicId);
      }
      await foodListingRepository.deleteById(id);

      await auditLogRepository.log({
        action: "listing.cancelled_and_deleted",
        actorId,
        actorRole,
        targetModel: "FoodListing",
        targetId: id,
        before: { title: listing.title, status: listing.status },
        ipAddress,
      });

      return { _id: id, status: "cancelled", deleted: true };
    }

    const before = { status: listing.status };
    const updated = await foodListingRepository.updateStatus(id, status);

    await auditLogRepository.log({
      action: "listing.status_changed",
      actorId,
      actorRole,
      targetModel: "FoodListing",
      targetId: id,
      before,
      after: { status },
      ipAddress,
    });

    return updated;
  },

  // ─── Delete listing ───────────────────────────────────────────────────────────

  delete: async (id, actorId, actorRole, { ipAddress } = {}) => {
    const listing = await foodListingRepository.findById(id);
    if (!listing) throw AppError.notFound("Food listing not found.");

    if (actorRole !== "admin" && listing.donorId.toString() !== actorId.toString()) {
      throw AppError.forbidden("You can only delete your own listings.");
    }
    if (["claimed", "assigned", "picked_up", "delivered"].includes(listing.status)) {
      throw AppError.badRequest(
        "Cannot delete a food listing once it has been claimed or delivered."
      );
    }

    // Delete images from Cloudinary
    for (const img of listing.images || []) {
      if (img.publicId) await uploadService.deleteImage(img.publicId);
    }

    await foodListingRepository.softDeleteById(id);

    await auditLogRepository.log({
      action: "listing.deleted",
      actorId,
      actorRole,
      targetModel: "FoodListing",
      targetId: id,
      before: { title: listing.title },
      ipAddress,
    });
  },

  // ─── Analytics ────────────────────────────────────────────────────────────────

  getAnalytics: async () => {
    const [byStatus, byCategory, foodSaved, perDay] = await Promise.all([
      foodListingRepository.countByStatus(),
      foodListingRepository.countByCategory(),
      foodListingRepository.totalFoodSaved(),
      foodListingRepository.listingsPerDay(30),
    ]);
    return { byStatus, byCategory, foodSaved, perDay };
  },
};

// ─── Internal helpers ─────────────────────────────────────────────────────────

function buildListingFilter(query, requesterRole, requesterId) {
  const filter = {};
  if (query.category) filter.category = query.category;
  if (query.isVegetarian === "true") filter.isVegetarian = true;
  if (query.isVegan === "true") filter.isVegan = true;
  if (query.isHalal === "true") filter.isHalal = true;
  if (query.city) filter["pickupAddress.city"] = new RegExp(query.city, "i");
  return filter;
}

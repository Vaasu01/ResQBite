import { User, Claim, WalletTransaction } from "../models/index.js";
import { notificationService } from "./notificationService.js";
import { AppError } from "../utils/AppError.js";

// Stipend formula constants — base ₹25 + ₹4 per km
const STIPEND_BASE   = 25;
const STIPEND_PER_KM = 4;

export const walletService = {
  /**
   * Automatically credit volunteer wallet upon successful food delivery (Step 12).
   */
  creditDeliveryStipend: async (claimId, volunteerId) => {
    const claim = await Claim.findById(claimId).populate("listingId");
    if (!claim) return null;

    // Check if already credited
    if (claim.payoutStatus === "credited") {
      return null;
    }

    // Always use the frozen totalTripDistance and stipendAmount set at acceptance.
    // Never recalculate — these values are locked at the moment the volunteer accepted.
    const distanceKm  = claim.totalTripDistance || claim.distanceKm || null;
    const totalStipend = claim.stipendAmount
      ? Math.round(claim.stipendAmount)
      : distanceKm
      ? (STIPEND_BASE + Math.round(distanceKm * STIPEND_PER_KM))
      : STIPEND_BASE; // absolute last resort for very old records with no data

    // Update User Wallet
    const user = await User.findByIdAndUpdate(
      volunteerId,
      {
        $inc: { walletBalance: totalStipend, totalEarned: totalStipend },
      },
      { new: true }
    );

    // Create Wallet Transaction Entry
    const tx = await WalletTransaction.create({
      volunteerId,
      claimId,
      amount: totalStipend,
      type: "delivery_credit",
      status: "completed",
      description: `${claim.listingId?.title || "Food Delivery"}${distanceKm ? ` (${distanceKm} km)` : ""}`,
      payoutMethod: "system_credit",
    });

    // Mark Claim as Credited — keep existing stipendAmount/distanceKm, just update payoutStatus
    claim.payoutStatus = "credited";
    if (!claim.stipendAmount) claim.stipendAmount = totalStipend;
    if (!claim.distanceKm && distanceKm) claim.distanceKm = distanceKm;
    await claim.save();

    // Send Notification to Volunteer
    try {
      await notificationService.notifyUser(
        volunteerId,
        "💳 Payout Credited!",
        `₹${totalStipend} has been credited to your RescueBite Wallet for delivering ${claim.listingId?.title || "food"}.`,
        "wallet",
        claimId
      );
    } catch (_) {}

    return { user, tx, stipendAmount: totalStipend };
  },

  /**
   * Get wallet summary for volunteer.
   */
  getSummary: async (volunteerId) => {
    const user = await User.findById(volunteerId).select("walletBalance totalEarned payoutDetails");
    if (!user) throw AppError.notFound("User not found.");

    const completedDeliveries = await WalletTransaction.countDocuments({
      volunteerId,
      type: "delivery_credit",
      status: "completed",
    });

    return {
      walletBalance: user.walletBalance || 0,
      totalEarned: user.totalEarned || 0,
      completedDeliveries,
      payoutDetails: user.payoutDetails || {},
    };
  },

  /**
   * Get paginated wallet transactions.
   */
  getTransactions: async (volunteerId, { page = 1, limit = 20 } = {}) => {
    const skip = (page - 1) * limit;
    const [docs, total] = await Promise.all([
      WalletTransaction.find({ volunteerId })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate({
          path: "claimId",
          select: "status actualBeneficiaries deliveredAt listingId ngoId totalTripDistance distanceKm stipendAmount",
          populate: [
            { path: "listingId", select: "title donorId", populate: { path: "donorId", select: "organizationName name" } },
            { path: "ngoId", select: "organizationName name" },
          ],
        }),
      WalletTransaction.countDocuments({ volunteerId }),
    ]);

    return { docs, total, page, limit };
  },

  /**
   * Update payout details (UPI / Bank Account).
   */
  updatePayoutDetails: async (volunteerId, details) => {
    const user = await User.findByIdAndUpdate(
      volunteerId,
      { payoutDetails: details },
      { new: true }
    ).select("payoutDetails");
    return user.payoutDetails;
  },

  /**
   * Request payout withdrawal.
   */
  requestPayout: async (volunteerId, { amount, payoutMethod = "upi", paymentDetails = {} }) => {
    const user = await User.findById(volunteerId);
    if (!user) throw AppError.notFound("User not found.");

    if (amount <= 0 || amount > user.walletBalance) {
      throw AppError.badRequest("Invalid withdrawal amount or insufficient balance.");
    }

    // Deduct balance and create withdrawal transaction
    user.walletBalance -= amount;
    await user.save();

    const tx = await WalletTransaction.create({
      volunteerId,
      amount,
      type: "payout_withdrawal",
      status: "completed",
      description: `Withdrawal request to ${paymentDetails.upiId || paymentDetails.bankAccount || "Bank/UPI"}`,
      payoutMethod,
      paymentDetails,
    });

    return tx;
  },
};

import { notificationRepository } from "../repositories/index.js";
import { logger } from "../utils/logger.js";

/**
 * Creates an in-app notification and returns it.
 * Failures are logged but never thrown — notifications must not crash requests.
 */
const create = async (data) => {
  try {
    return await notificationRepository.create(data);
  } catch (err) {
    logger.error("Failed to create notification:", err);
  }
};

export const notificationService = {
  // ─── Auth / Account ─────────────────────────────────────────────────────────

  notifyAccountApproved: (userId) =>
    create({
      recipientId: userId,
      type: "account_approved",
      title: "Account Approved",
      message: "Your RescueBite account has been approved. You can now start using the platform.",
      actionUrl: "/dashboard",
    }),

  notifyAccountSuspended: (userId) =>
    create({
      recipientId: userId,
      type: "account_suspended",
      title: "Account Suspended",
      message: "Your account has been suspended. Please contact support for details.",
    }),

  notifyVolunteerWarning: (userId, flagCount) =>
    create({
      recipientId: userId,
      type: "account_warning",
      title: "⚠️ Delivery Warning — 3 Red Flags",
      message: `Your account has ${flagCount} red flags. Reaching 5 will result in a 7-day suspension.`,
      actionUrl: "/volunteer/dashboard",
    }),

  notifyVolunteerRedFlag: (userId, flagCount, reason = "delivery") =>
    create({
      recipientId: userId,
      type: "account_warning",
      title: `⚠️ Red Flag Added (${flagCount}/5)`,
      message: `You received a red flag because ${reason}. Total: ${flagCount}/5.`,
      actionUrl: "/volunteer/dashboard",
    }),

  // ─── Listing events ──────────────────────────────────────────────────────────

  notifyListingExpiringSoon: (userId, listing) =>
    create({
      recipientId: userId,
      type: "listing_expiring_soon",
      title: "Listing Expiring Soon",
      message: `Your listing "${listing.title}" is expiring within 2 hours. Update it or it will auto-expire.`,
      relatedListing: listing._id,
      actionUrl: `/donor/listings/${listing._id}`,
    }),

  notifyListingExpired: (userId, listing) =>
    create({
      recipientId: userId,
      type: "listing_expired",
      title: "Listing Expired",
      message: `Your listing "${listing.title}" has expired and is no longer visible to NGOs.`,
      relatedListing: listing._id,
      actionUrl: `/donor/history`,
    }),

  // ─── Claim events ────────────────────────────────────────────────────────────

  notifyClaimSubmitted: (donorId, listing, claimId) =>
    create({
      recipientId: donorId,
      type: "claim_submitted",
      title: "New Claim Received",
      message: `An NGO has claimed your listing "${listing.title}". Please review and confirm.`,
      relatedListing: listing._id,
      relatedClaim: claimId,
      actionUrl: `/donor/listings/${listing._id}`,
    }),

  notifyClaimConfirmed: (ngoId, listing, claimId) =>
    create({
      recipientId: ngoId,
      type: "claim_confirmed",
      title: "Claim Confirmed",
      message: `Your claim for "${listing.title}" has been confirmed. Please arrange pickup.`,
      relatedListing: listing._id,
      relatedClaim: claimId,
      actionUrl: `/ngo/claims/${claimId}`,
    }),

  notifyClaimRejected: (ngoId, listing, claimId) =>
    create({
      recipientId: ngoId,
      type: "claim_rejected",
      title: "Claim Not Confirmed",
      message: `The donor was unable to confirm your claim for "${listing.title}".`,
      relatedListing: listing._id,
      relatedClaim: claimId,
      actionUrl: `/ngo/listings`,
    }),

  notifyVolunteerAssigned: (ngoId, volunteerId, listing, claimId) => {
    const p1 = create({
      recipientId: ngoId,
      type: "claim_assigned",
      title: "Volunteer Assigned",
      message: `A volunteer has been assigned for pickup of "${listing.title}".`,
      relatedListing: listing._id,
      relatedClaim: claimId,
      actionUrl: `/ngo/claims/${claimId}`,
    });
    const p2 = create({
      recipientId: volunteerId,
      type: "task_assigned",
      title: "New Delivery Task",
      message: `You have been assigned a pickup/delivery task for "${listing.title}".`,
      relatedListing: listing._id,
      relatedClaim: claimId,
      actionUrl: `/volunteer/tasks/${claimId}`,
    });
    return Promise.all([p1, p2]);
  },

  notifyPickedUp: (donorId, ngoId, listing, claimId) => {
    const p1 = create({
      recipientId: donorId,
      type: "claim_picked_up",
      title: "Food Picked Up",
      message: `The food from "${listing.title}" has been picked up by a volunteer.`,
      relatedListing: listing._id,
      relatedClaim: claimId,
    });
    const p2 = create({
      recipientId: ngoId,
      type: "claim_picked_up",
      title: "Food Picked Up",
      message: `The volunteer has picked up "${listing.title}" and is on the way.`,
      relatedListing: listing._id,
      relatedClaim: claimId,
      actionUrl: `/ngo/claims/${claimId}`,
    });
    return Promise.all([p1, p2]);
  },

  notifyDelivered: (donorId, ngoId, listing, claimId) => {
    const p1 = create({
      recipientId: donorId,
      type: "claim_delivered",
      title: "Delivery Complete 🎉",
      message: `The food from "${listing.title}" has been successfully delivered.`,
      relatedListing: listing._id,
      relatedClaim: claimId,
      actionUrl: `/donor/history`,
    });
    const p2 = create({
      recipientId: ngoId,
      type: "claim_delivered",
      title: "Delivery Complete 🎉",
      message: `"${listing.title}" has been delivered. Thank you for making a difference!`,
      relatedListing: listing._id,
      relatedClaim: claimId,
      actionUrl: `/ngo/claims/${claimId}`,
    });
    return Promise.all([p1, p2]);
  },

  // ─── Admin ───────────────────────────────────────────────────────────────────

  notifyAdminNewUser: (adminId, newUser) =>
    create({
      recipientId: adminId,
      type: "user_registered",
      title: "New User Registration",
      message: `${newUser.name} (${newUser.role}) has registered and is awaiting approval.`,
      relatedUser: newUser._id,
      actionUrl: `/admin/users/${newUser._id}`,
    }),

  // ─── Fetch helpers ───────────────────────────────────────────────────────────

  getForUser: (userId, { page, limit, sort, unreadOnly }) =>
    notificationRepository.findByRecipient(userId, { page, limit, sort, unreadOnly }),

  countUnread: (userId) => notificationRepository.countUnread(userId),

  markAsRead: (notificationId, userId) =>
    notificationRepository.markAsRead(notificationId, userId),

  markAllAsRead: (userId) => notificationRepository.markAllAsRead(userId),

  deleteNotification: (notificationId, userId) =>
    notificationRepository.deleteOneForRecipient(notificationId, userId),
};

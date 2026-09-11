/**
 * cleanupJob.js — Scheduled maintenance tasks.
 *
 * Schedules:
 *   - Every day at 02:00 AM: purge soft-deleted users older than 30 days.
 *   - Every day at 02:10 AM: purge orphaned notifications (user deleted).
 *   - Every Sunday at 03:00 AM: vacuum expired/cancelled listings older than 90 days.
 */

import cron from "node-cron";
import mongoose from "mongoose";
import { logger } from "../utils/logger.js";

/** Hard-delete soft-deleted users after retentionDays */
const purgeDeletedUsers = async (retentionDays = 30) => {
  try {
    const { User } = await import("../models/User.js");
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
    const result = await User.deleteMany(
      { deletedAt: { $lte: cutoff } },
      { setOptions: { includeDeleted: true } }
    );
    if (result.deletedCount > 0) {
      logger.info(`[CleanupJob] Hard-deleted ${result.deletedCount} soft-deleted users.`);
    }
  } catch (err) {
    logger.error("[CleanupJob] purgeDeletedUsers error:", err);
  }
};

/** Remove notifications whose recipient no longer exists */
const purgeOrphanNotifications = async () => {
  try {
    const { Notification } = await import("../models/Notification.js");
    const { User }         = await import("../models/User.js");

    const activeUserIds = await User.distinct("_id");
    const result = await Notification.deleteMany({
      recipientId: { $nin: activeUserIds },
    });
    if (result.deletedCount > 0) {
      logger.info(`[CleanupJob] Removed ${result.deletedCount} orphaned notifications.`);
    }
  } catch (err) {
    logger.error("[CleanupJob] purgeOrphanNotifications error:", err);
  }
};

/** Hard-delete old expired / cancelled listings that are no longer useful */
const vacuumOldListings = async (retentionDays = 90) => {
  try {
    const { FoodListing } = await import("../models/FoodListing.js");
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
    const result = await FoodListing.deleteMany(
      {
        status:    { $in: ["expired", "cancelled"] },
        updatedAt: { $lte: cutoff },
      },
      { setOptions: { includeDeleted: true } }
    );
    if (result.deletedCount > 0) {
      logger.info(`[CleanupJob] Vacuumed ${result.deletedCount} old expired/cancelled listings.`);
    }
  } catch (err) {
    logger.error("[CleanupJob] vacuumOldListings error:", err);
  }
};

/** Auto-reactivate suspended users (volunteers AND NGOs) whose suspension period has expired.
 *  Covers both automatic flag-based suspensions (volunteers) and admin report-based
 *  suspensions (volunteers or NGOs).
 *  Runs every hour so suspension ends promptly without waiting for a page load.
 *  On reactivation: status → active, suspendedUntil → null, redFlagCount → 0.
 */
const autoReactivateSuspendedVolunteers = async () => {
  try {
    const { User } = await import("../models/User.js");
    const now = new Date();
    // Include both volunteers (flag-based) and NGOs (report-based) 
    const expired = await User.find({
      role: { $in: ["volunteer", "ngo"] },
      status: "suspended",
      suspendedUntil: { $ne: null, $lte: now },
      deletedAt: null,
    });

    for (const user of expired) {
      user.status = "active";
      user.suspendedAt = null;
      user.suspendedUntil = null;
      user.suspensionReason = "";
      user.redFlagCount = 0; // Reset all flags on reactivation (both suspension types)
      await user.save();
      // Notify user that their account has been reactivated
      try {
        const { emailService } = await import("../services/emailService.js");
        emailService.sendAccountReactivated(user);
      } catch (_) {}
      logger.info(`[CleanupJob] Auto-reactivated ${user.role} ${user._id} (${user.email}), flags reset to 0.`);
    }

    if (expired.length > 0) {
      logger.info(`[CleanupJob] Auto-reactivated ${expired.length} suspended user(s).`);
    }
  } catch (err) {
    logger.error("[CleanupJob] autoReactivateSuspendedVolunteers error:", err);
  }
};


export const startCleanupJobs = () => {
  // 02:00 AM daily — purge deleted users
  cron.schedule("0 2 * * *", purgeDeletedUsers);

  // 02:10 AM daily — orphaned notification cleanup
  cron.schedule("10 2 * * *", purgeOrphanNotifications);

  // 03:00 AM every Sunday — vacuum old listings
  cron.schedule("0 3 * * 0", vacuumOldListings);

  // Every hour — auto-reactivate volunteers whose 7-day suspension has ended
  cron.schedule("0 * * * *", autoReactivateSuspendedVolunteers);

  // Also run once immediately on startup to catch any overdue reactivations
  autoReactivateSuspendedVolunteers();

  logger.info("[CleanupJob] Scheduled (user purge 02:00, notification purge 02:10, listing vacuum Sun 03:00, volunteer reactivation every hour).");
};

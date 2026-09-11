import cron from "node-cron";
import { foodListingRepository } from "../repositories/index.js";
import { notificationService } from "../services/notificationService.js";
import { claimService } from "../services/claimService.js";
import { computePriorityScore } from "../utils/priorityScore.js";
import { logger } from "../utils/logger.js";

/**
 * Runs every 15 minutes.
 * 1. Auto-expires listings whose expiresAt has passed.
 * 2. Sends "expiring soon" notifications for listings expiring within 2 hours.
 * 3. Refreshes priority scores for all available listings.
 */
export const startExpiryJob = () => {
  // Auto-expiry + claim expiry + flag processing: runs every 15 minutes
  cron.schedule("*/15 * * * *", async () => {
    try {
      const expired = await foodListingRepository.findExpiredActive();
      if (expired.length > 0) {
        const ids = expired.map((l) => l._id);
        await foodListingRepository.markManyExpired(ids);

        // Notify donors
        for (const listing of expired) {
          if (listing.donorId) {
            notificationService.notifyListingExpired(listing.donorId, listing);
          }
        }

        logger.info(`[ExpiryJob] Auto-expired ${expired.length} listings.`);
      }

      // Process expired claims and apply red flags to volunteers whose
      // assigned deliveries just expired. This is the authoritative trigger —
      // running here ensures flags fire on schedule rather than waiting for
      // an API call to hit getAll().
      await claimService.processExpiredClaims();

      // Reconcile stale payment reservations with Razorpay
      await claimService.reconcileStaleReservations();
    } catch (err) {
      logger.error("[ExpiryJob] Auto-expiry error:", err);
    }
  });

  // Expiring-soon warnings: runs every 30 minutes
  cron.schedule("*/30 * * * *", async () => {
    try {
      const expiringSoon = await foodListingRepository.findExpiringSoon(120); // within 2 hours
      for (const listing of expiringSoon) {
        if (listing.donorId) {
          notificationService.notifyListingExpiringSoon(listing.donorId, listing);
        }
      }
      if (expiringSoon.length > 0) {
        logger.info(`[ExpiryJob] Sent expiry warnings for ${expiringSoon.length} listings.`);
      }
    } catch (err) {
      logger.error("[ExpiryJob] Expiry warning error:", err);
    }
  });

  logger.info("[ExpiryJob] Scheduled (auto-expiry every 15 min, warnings every 30 min).");
};

/**
 * Refreshes priority scores for all currently available listings.
 * Runs every hour.
 */
export const startPriorityRefreshJob = () => {
  cron.schedule("0 * * * *", async () => {
    try {
      const available = await foodListingRepository.findAvailable();
      const updates = available.map((listing) => ({
        id: listing._id,
        score: computePriorityScore(listing, 0),
      }));

      if (updates.length > 0) {
        await foodListingRepository.bulkUpdatePriorityScores(updates);
        logger.info(`[PriorityJob] Refreshed scores for ${updates.length} listings.`);
      }
    } catch (err) {
      logger.error("[PriorityJob] Priority refresh error:", err);
    }
  });

  logger.info("[PriorityJob] Scheduled (priority refresh every hour).");
};

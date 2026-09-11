import mongoose from "mongoose";
import { logger } from "./logger.js";

/**
 * Wraps an async callback in a Mongoose session + transaction.
 *
 * Requirements:
 *   - MongoDB must be a replica set (Atlas or local replica set).
 *   - On standalone servers (dev/test without replica set), set
 *     MONGO_REPLICA_SET="" and the function will run WITHOUT a transaction
 *     (no-op session) so development still works.
 *
 * Usage:
 *   const result = await withTransaction(async (session) => {
 *     const listing = await FoodListing.findById(id).session(session);
 *     listing.status = "claimed";
 *     await listing.save({ session });
 *
 *     const claim = new Claim({ listingId: id, ... });
 *     await claim.save({ session });
 *
 *     return claim;
 *   });
 */
export const withTransaction = async (fn) => {
  const supportsTransactions = !!mongoose.connection.replicaSet
    || process.env.MONGO_REPLICA_SET;

  if (!supportsTransactions) {
    // No replica set — run without transaction (acceptable in dev/test)
    logger.debug("[Transaction] Replica set not detected — running without transaction.");
    return fn(null);
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (err) {
    logger.error("[Transaction] Aborted:", err.message);
    throw err;
  } finally {
    await session.endSession();
  }
};

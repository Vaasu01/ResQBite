import { FoodListing } from "../models/FoodListing.js";
import { BaseRepository } from "./BaseRepository.js";

class FoodListingRepository extends BaseRepository {
  constructor() {
    super(FoodListing);
  }

  // ─── Core listing queries ─────────────────────────────────────────────────────

  async findByDonor(donorId, options = {}) {
    return this.find({ donorId }, options);
  }

  async findByDonorPaginated(donorId, { page, limit, sort, status }) {
    const filter = { donorId };
    if (status) {
      if (status === "unclaimed") {
        filter.status = { $in: ["available", "open"] };
      } else if (status === "claimed") {
        filter.status = { $nin: ["available", "open"] };
      } else if (status === "in_progress") {
        filter.status = { $in: ["available", "claimed", "assigned", "picked_up", "in_transit"] };
      } else {
        filter.status = status;
      }
    }
    return this.paginate(filter, { page, limit, sort });
  }

  async findAvailable(options = {}) {
    return this.find({ status: "available", expiresAt: { $gt: new Date() } }, options);
  }

  async findAvailablePaginated({ page, limit, sort, filter = {} }) {
    const baseFilter = {
      status: "available",
      expiresAt: { $gt: new Date() },
      ...filter,
    };
    return this.paginate(baseFilter, { page, limit, sort });
  }

  async findByStatus(status, options = {}) {
    return this.find({ status }, options);
  }

  // ─── Geospatial queries ───────────────────────────────────────────────────────

  /**
   * Find available listings within a radius, sorted by distance then priority.
   * @param {[number, number]} coordinates - [longitude, latitude]
   * @param {number} radiusMeters
   * @param {Object} additionalFilters
   */
  async findNearby(coordinates, radiusMeters = 10000, additionalFilters = {}) {
    return this.aggregate([
      {
        $geoNear: {
          near: { type: "Point", coordinates },
          distanceField: "distanceMeters",
          maxDistance: radiusMeters,
          spherical: true,
          query: {
            status: "available",
            expiresAt: { $gt: new Date() },
            deletedAt: null,
            ...additionalFilters,
          },
        },
      },
      {
        $addFields: {
          distanceKm: { $divide: ["$distanceMeters", 1000] },
        },
      },
      {
        $sort: { priorityScore: -1, distanceMeters: 1 },
      },
    ]);
  }

  // ─── Expiry management ────────────────────────────────────────────────────────

  /**
   * Find listings expiring within the given number of minutes.
   * Used by cron job to send expiry warnings.
   */
  async findExpiringSoon(withinMinutes = 120) {
    const now = new Date();
    const cutoff = new Date(now.getTime() + withinMinutes * 60 * 1000);
    return this.find({
      status: "available",
      expiresAt: { $gt: now, $lte: cutoff },
    });
  }

  /**
   * Find listings that are past their expiry date but still marked "available".
   * Used by cron job to auto-expire.
   */
  async findExpiredActive() {
    return this.find({
      status: "available",
      expiresAt: { $lte: new Date() },
    });
  }

  /**
   * Bulk-mark listings as expired.
   */
  async markManyExpired(ids) {
    return this.model.updateMany(
      { _id: { $in: ids } },
      { $set: { status: "expired" } }
    );
  }

  // ─── Status transitions ───────────────────────────────────────────────────────

  async updateStatus(id, status) {
    return this.updateById(id, { status });
  }

  // ─── Priority scores ──────────────────────────────────────────────────────────

  async updatePriorityScore(id, score) {
    return this.updateById(id, { priorityScore: score });
  }

  async bulkUpdatePriorityScores(updates) {
    const ops = updates.map(({ id, score }) => ({
      updateOne: {
        filter: { _id: id },
        update: { $set: { priorityScore: score } },
      },
    }));
    return this.model.bulkWrite(ops);
  }

  // ─── Analytics ───────────────────────────────────────────────────────────────

  async countByStatus() {
    return this.aggregate([
      { $match: { deletedAt: null } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
      { $project: { status: "$_id", count: 1, _id: 0 } },
    ]);
  }

  async countByCategory() {
    return this.aggregate([
      { $match: { deletedAt: null } },
      { $group: { _id: "$category", count: { $sum: 1 } } },
      { $project: { category: "$_id", count: 1, _id: 0 } },
    ]);
  }

  async totalFoodSaved() {
    return this.aggregate([
      { $match: { status: "delivered", deletedAt: null } },
      {
        $group: {
          _id: "$quantityUnit",
          totalQuantity: { $sum: "$quantity" },
        },
      },
      { $project: { unit: "$_id", totalQuantity: 1, _id: 0 } },
    ]);
  }

  async listingsPerDay(days = 30) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    return this.aggregate([
      { $match: { createdAt: { $gte: since }, deletedAt: null } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { date: "$_id", count: 1, _id: 0 } },
    ]);
  }

  async incrementViewCount(id) {
    return this.model.findByIdAndUpdate(id, { $inc: { viewCount: 1 } });
  }
}

export const foodListingRepository = new FoodListingRepository();

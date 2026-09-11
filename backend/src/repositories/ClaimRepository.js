import { Claim } from "../models/Claim.js";
import { BaseRepository } from "./BaseRepository.js";

class ClaimRepository extends BaseRepository {
  constructor() {
    super(Claim);
  }

  // ─── Lookups ──────────────────────────────────────────────────────────────────

  async findByListing(listingId, options = {}) {
    return this.find({ listingId }, options);
  }

  async findActiveByListing(listingId) {
    return this.findOne({
      listingId,
      status: { $in: ["pending", "confirmed", "assigned", "picked_up"] },
    });
  }

  async findByNgo(ngoId, options = {}) {
    return this.find({ ngoId }, options);
  }

  async findByNgoPaginated(ngoId, { page, limit, sort, status }) {
    const filter = { ngoId };
    if (status) {
      if (status.includes(",")) {
        filter.status = { $in: status.split(",") };
      } else {
        filter.status = status;
      }
    }
    return this.paginate(filter, {
      page,
      limit,
      sort,
      populate: [
        {
          path: "listingId",
          populate: { path: "donorId", select: "name organizationName phone email avatar location address" },
        },
        { path: "ngoId", select: "name organizationName phone email address location" },
        { path: "volunteerId", select: "name phone email averageRating totalRatingsCount avatar" },
      ],
    });
  }

  async findByVolunteer(volunteerId, options = {}) {
    return this.find({ volunteerId }, options);
  }

  async findByVolunteerPaginated(volunteerId, { page, limit, sort, status }) {
    const filter = { volunteerId };
    if (status) {
      if (status.includes(",")) {
        filter.status = { $in: status.split(",") };
      } else if (status === "assigned") {
        filter.status = { $in: ["assigned", "picked_up"] };
      } else {
        filter.status = status;
      }
    }
    return this.paginate(filter, {
      page,
      limit,
      sort,
      populate: [
        {
          path: "listingId",
          populate: { path: "donorId", select: "name organizationName phone email avatar location address" },
        },
        { path: "ngoId", select: "name organizationName phone email address location" },
        { path: "volunteerId", select: "name phone email averageRating totalRatingsCount avatar" },
      ],
    });
  }

  /**
   * Returns claims scoped to a donor's own listings via aggregation.
   * Supports pagination + status filter.
   */
  async findByDonorListingsPaginated(donorId, { page = 1, limit = 20, sort = { createdAt: -1 }, status } = {}) {
    const mongoose = (await import("mongoose")).default;
    const donorObjId = typeof donorId === "string" ? new mongoose.Types.ObjectId(donorId) : donorId;

    const filter = { deletedAt: null, donorId: donorObjId };
    if (status) {
      if (status.includes(",")) {
        filter.status = { $in: status.split(",") };
      } else {
        filter.status = status;
      }
    }

    return this.paginate(filter, {
      page,
      limit,
      sort,
      populate: [
        {
          path: "listingId",
          populate: { path: "donorId", select: "name organizationName phone email avatar location address" },
        },
        { path: "ngoId", select: "name organizationName phone email address location" },
        { path: "volunteerId", select: "name phone email averageRating totalRatingsCount avatar" },
      ],
    });
  }

  async findPendingForDonor(donorId) {
    return this.find(
      { donorId, status: "pending", deletedAt: null },
      { sort: { createdAt: -1 } }
    );
  }

  // ─── Status transitions ───────────────────────────────────────────────────────

  async updateStatus(id, status, changedBy = null, note = null) {
    const update = {
      status,
      $push: {
        statusHistory: {
          status,
          changedBy,
          note,
          timestamp: new Date(),
        },
      },
    };
    // Set timestamp fields based on status
    if (status === "confirmed") update.confirmedAt = new Date();
    if (status === "rejected") update.rejectedAt = new Date();
    if (status === "assigned") update.assignedAt = new Date();
    if (status === "picked_up") update.pickedUpAt = new Date();
    if (status === "delivered") update.deliveredAt = new Date();

    return this.model.findByIdAndUpdate(id, update, {
      new: true,
      runValidators: true,
    });
  }

  async assignVolunteer(id, volunteerId, changedBy = null) {
    return this.model.findByIdAndUpdate(
      id,
      {
        volunteerId,
        status: "assigned",
        assignedAt: new Date(),
        $push: {
          statusHistory: {
            status: "assigned",
            changedBy,
            note: "Volunteer assigned",
            timestamp: new Date(),
          },
        },
      },
      { new: true, runValidators: true }
    );
  }

  // ─── Analytics ───────────────────────────────────────────────────────────────

  async countByStatus() {
    return this.aggregate([
      { $match: { deletedAt: null } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
      { $project: { status: "$_id", count: 1, _id: 0 } },
    ]);
  }

  async totalBeneficiariesServed() {
    const result = await this.aggregate([
      { $match: { status: "delivered", deletedAt: null } },
      {
        $group: {
          _id: null,
          total: { $sum: "$actualBeneficiaries" },
          estimated: { $sum: "$estimatedBeneficiaries" },
        },
      },
    ]);
    return result[0] || { total: 0, estimated: 0 };
  }

  async deliveriesPerDay(days = 30) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    return this.aggregate([
      {
        $match: {
          status: "delivered",
          deliveredAt: { $gte: since },
          deletedAt: null,
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$deliveredAt" } },
          count: { $sum: 1 },
          beneficiaries: { $sum: "$actualBeneficiaries" },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { date: "$_id", count: 1, beneficiaries: 1, _id: 0 } },
    ]);
  }

  async ngoImpactStats(ngoId) {
    const mongoose = (await import("mongoose")).default;
    const ngoObjId = typeof ngoId === "string" ? new mongoose.Types.ObjectId(ngoId) : ngoId;
    return this.aggregate([
      { $match: { ngoId: ngoObjId, deletedAt: null } },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          totalBeneficiaries: { $sum: "$actualBeneficiaries" },
        },
      },
      { $project: { status: "$_id", count: 1, totalBeneficiaries: 1, _id: 0 } },
    ]);
  }

  async volunteerStats(volunteerId) {
    const mongoose = (await import("mongoose")).default;
    const volObjId = typeof volunteerId === "string" ? new mongoose.Types.ObjectId(volunteerId) : volunteerId;
    return this.aggregate([
      { $match: { volunteerId: volObjId, deletedAt: null } },
      {
        $group: {
          _id: null,
          totalAssigned: { $sum: 1 },
          totalDelivered: {
            $sum: { $cond: [{ $eq: ["$status", "delivered"] }, 1, 0] },
          },
          totalBeneficiaries: { $sum: "$actualBeneficiaries" },
        },
      },
    ]);
  }

  // ─── Available volunteer tasks ────────────────────────────────────────────────

  /**
   * Find confirmed claims with no volunteer assigned yet.
   * Returns claims with joined listing and ngo data.
   */
  async findOpenTasksNearby(coordinates, radiusMeters = 35000) {
    const pipeline = [
      {
        $match: {
          status: "confirmed",
          volunteerId: null,
          deletedAt: null,
        },
      },
      {
        $lookup: {
          from: "foodlistings",
          localField: "listingId",
          foreignField: "_id",
          as: "listing",
        },
      },
      { $unwind: "$listing" },
    ];

    if (Array.isArray(coordinates) && coordinates.length === 2) {
      // Radius in radians = distance in meters / Earth radius (6,378,137 m)
      const radiusInRadians = radiusMeters / 6378137;
      pipeline.push({
        $match: {
          "listing.location": {
            $geoWithin: {
              $centerSphere: [coordinates, radiusInRadians],
            },
          },
        },
      });
    }

    pipeline.push(
      {
        $lookup: {
          from: "users",
          localField: "ngoId",
          foreignField: "_id",
          as: "ngo",
        },
      },
      { $unwind: "$ngo" },
      { $sort: { "listing.expiresAt": 1 } }
    );

    return this.aggregate(pipeline);
  }
}

export const claimRepository = new ClaimRepository();

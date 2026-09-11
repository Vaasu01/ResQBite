import { User } from "../models/User.js";
import { BaseRepository } from "./BaseRepository.js";

class UserRepository extends BaseRepository {
  constructor() {
    super(User);
  }

  // ─── Auth ────────────────────────────────────────────────────────────────────

  async findByEmail(email, includePassword = false) {
    const query = this.model.findOne({ email: email.toLowerCase().trim() });
    if (includePassword) query.select("+password");
    return query.exec();
  }

  /** Load user with password + hashed refresh token array for login / refresh flows */
  async findByEmailWithRefreshTokens(email) {
    return this.model
      .findOne({ email: email.toLowerCase().trim() })
      .select("+password +refreshTokenHashes")
      .exec();
  }

  /** Load user with hashed refresh token array for token-rotation flows */
  async findByIdWithRefreshTokens(id) {
    return this.model.findById(id).select("+refreshTokenHashes").exec();
  }

  async findByPasswordResetToken(hashedToken) {
    return this.model
      .findOne({
        passwordResetToken: hashedToken,
        passwordResetExpires: { $gt: Date.now() },
      })
      .select("+passwordResetToken +passwordResetExpires +password")
      .exec();
  }

  /** Find user by email-verification token (stored as sha256 hash) */
  async findByEmailVerificationToken(hashedToken) {
    return this.model
      .findOne({
        emailVerificationToken: hashedToken,
        emailVerificationExpires: { $gt: Date.now() },
      })
      .select("+emailVerificationToken +emailVerificationExpires")
      .exec();
  }

  // ─── Admin queries ───────────────────────────────────────────────────────────

  async findAllPaginated({ page, limit, sort, filter = {} }) {
    return this.paginate(filter, { page, limit, sort });
  }

  async findByRole(role, options = {}) {
    return this.find({ role }, options);
  }

  async findByStatus(status, options = {}) {
    return this.find({ status }, options);
  }

  async updateStatus(id, status) {
    return this.updateById(id, { status });
  }

  async updateLastLogin(id, ip) {
    return this.updateById(id, {
      lastLoginAt: new Date(),
      lastLoginIp: ip,
    });
  }

  // ─── Analytics ───────────────────────────────────────────────────────────────

  async countByRole() {
    return this.aggregate([
      { $match: { deletedAt: null } },
      { $group: { _id: "$role", count: { $sum: 1 } } },
      { $project: { role: "$_id", count: 1, _id: 0 } },
    ]);
  }

  async countByStatus() {
    return this.aggregate([
      { $match: { deletedAt: null } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
      { $project: { status: "$_id", count: 1, _id: 0 } },
    ]);
  }

  async countNewUsersPerDay(days = 30) {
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

  // ─── Geo queries ─────────────────────────────────────────────────────────────

  async findNearby(coordinates, radiusMeters, role) {
    const filter = {
      location: {
        $near: {
          $geometry: { type: "Point", coordinates },
          $maxDistance: radiusMeters,
        },
      },
      status: "active",
    };
    if (role) filter.role = role;
    return this.find(filter);
  }
}

export const userRepository = new UserRepository();

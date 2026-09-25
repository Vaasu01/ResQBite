import {
  userRepository,
  foodListingRepository,
  claimRepository,
  auditLogRepository,
} from "../repositories/index.js";
import { notificationService } from "./notificationService.js";
import { emailService } from "./emailService.js";
import { AppError } from "../utils/AppError.js";
import { getPaginationParams, getSortParams } from "../utils/pagination.js";

const bankEditPermissions = new Map();

export const adminService = {
  // ─── User management ─────────────────────────────────────────────────────────

  getUsers: async (query) => {
    const { page, limit } = getPaginationParams(query);
    const sort = getSortParams(query, { createdAt: -1 });
    const filter = {};
    if (query.role) filter.role = query.role;
    if (query.status) filter.status = query.status;
    if (query.search) {
      filter.$or = [
        { name: new RegExp(query.search, "i") },
        { email: new RegExp(query.search, "i") },
        { organizationName: new RegExp(query.search, "i") },
      ];
    }
    return userRepository.findAllPaginated({ page, limit, sort, filter });
  },

  getUserById: async (id) => {
    const user = await userRepository.findById(id, { includeDeleted: true });
    if (!user) throw AppError.notFound("User not found.");
    return user;
  },

  approveUser: async (adminId, userId, { ipAddress } = {}) => {
    const user = await userRepository.findById(userId, { includeDeleted: true });
    if (!user) throw AppError.notFound("User not found.");
    if (user.status === "active") throw AppError.badRequest("User is already active.");

    const before = { status: user.status };
    const updated = await userRepository.updateStatus(userId, "active");
    await userRepository.updateById(userId, { isEmailVerified: true });

    emailService.sendAccountActivated(user);
    notificationService.notifyAccountApproved(userId);

    await auditLogRepository.log({
      action: "admin.user_approved",
      actorId: adminId,
      actorRole: "admin",
      targetModel: "User",
      targetId: userId,
      before,
      after: { status: "active" },
      ipAddress,
    });

    return updated;
  },

  suspendUser: async (adminId, userId, { suspendedUntil, reason } = {}, { ipAddress } = {}) => {
    const user = await userRepository.findById(userId, { includeDeleted: true });
    if (!user) throw AppError.notFound("User not found.");
    if (user.role === "admin") throw AppError.forbidden("Cannot suspend another admin.");
    if (!["volunteer", "ngo"].includes(user.role)) throw AppError.forbidden("Donor and Admin accounts cannot be suspended.");

    let untilDate;
    if (suspendedUntil) {
      untilDate = new Date(suspendedUntil);
    } else {
      untilDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    }

    const now = Date.now();
    const minAllowedTime = now + (7 * 24 * 60 * 60 * 1000) - (60 * 1000);
    const maxAllowedTime = now + (14 * 24 * 60 * 60 * 1000) + (60 * 1000);

    if (untilDate.getTime() < minAllowedTime) {
      throw AppError.badRequest("Suspension period must be set to at least 7 days from now.");
    }
    if (untilDate.getTime() > maxAllowedTime) {
      throw AppError.badRequest("Suspension period cannot exceed 14 days from now.");
    }

    const before = { status: user.status };
    user.status = "suspended";
    user.suspendedAt = new Date();
    user.suspendedUntil = untilDate;
    user.suspensionReason = (reason || "").trim();
    await user.save();

    notificationService.notifyAccountSuspended(userId);
    emailService.sendAccountSuspended(user);

    await auditLogRepository.log({
      action: "admin.user_suspended",
      actorId: adminId,
      actorRole: "admin",
      targetModel: "User",
      targetId: userId,
      before,
      after: { status: "suspended", suspendedUntil: untilDate },
      ipAddress,
    });

    return user;
  },

  rejectUser: async (adminId, userId, { ipAddress } = {}) => {
    const user = await userRepository.findById(userId, { includeDeleted: true });
    if (!user) throw AppError.notFound("User not found.");

    const before = { status: user.status };
    const updated = await userRepository.updateStatus(userId, "rejected");

    // Notify the user they were rejected
    emailService.sendAccountRejected(user);

    await auditLogRepository.log({
      action: "admin.user_rejected",
      actorId: adminId,
      actorRole: "admin",
      targetModel: "User",
      targetId: userId,
      before,
      after: { status: "rejected" },
      ipAddress,
    });

    return updated;
  },

  reactivateUser: async () => {
    throw AppError.badRequest("Manual reactivation is disabled. Accounts reactivate automatically when the suspension period ends.");
  },

  softDeleteUser: async (adminId, userId, { ipAddress } = {}) => {
    const user = await userRepository.findById(userId, { includeDeleted: true });
    if (!user) throw AppError.notFound("User not found.");
    if (user.role === "admin") throw AppError.forbidden("Cannot delete another admin.");

    await userRepository.softDeleteById(userId);

    await auditLogRepository.log({
      action: "admin.user_deleted",
      actorId: adminId,
      actorRole: "admin",
      targetModel: "User",
      targetId: userId,
      note: "Soft deleted",
      ipAddress,
    });
  },

  // ─── Listing management ───────────────────────────────────────────────────────

  getAllListings: async (query) => {
    const { page, limit } = getPaginationParams(query);
    const sort = getSortParams(query, { createdAt: -1 });
    const filter = {};
    if (query.status) filter.status = query.status;
    if (query.category) filter.category = query.category;
    if (query.search) {
      filter.$or = [
        { title: new RegExp(query.search, "i") },
        { description: new RegExp(query.search, "i") },
      ];
    }
    return foodListingRepository.paginate(filter, { page, limit, sort });
  },

  // ─── Analytics / Overview ─────────────────────────────────────────────────────

  getOverview: async () => {
    const [
      usersByRole,
      usersByStatus,
      listingsByStatus,
      claimsByStatus,
      beneficiaries,
      newUsersPerDay,
      listingsPerDay,
      deliveriesPerDay,
    ] = await Promise.all([
      userRepository.countByRole(),
      userRepository.countByStatus(),
      foodListingRepository.countByStatus(),
      claimRepository.countByStatus(),
      claimRepository.totalBeneficiariesServed(),
      userRepository.countNewUsersPerDay(30),
      foodListingRepository.listingsPerDay(30),
      claimRepository.deliveriesPerDay(30),
    ]);

    return {
      users: { byRole: usersByRole, byStatus: usersByStatus },
      listings: { byStatus: listingsByStatus },
      claims: { byStatus: claimsByStatus },
      impact: beneficiaries,
      charts: { newUsersPerDay, listingsPerDay, deliveriesPerDay },
    };
  },

  getAuditLogs: async (query) => {
    const { page, limit } = getPaginationParams(query);
    const sort = getSortParams(query, { createdAt: -1 });
    const filter = {};
    if (query.action) filter.action = query.action;
    if (query.actorId) filter.actorId = query.actorId;
    return auditLogRepository.findAllPaginated({ page, limit, sort, filter });
  },

  getReportsData: async (query = {}) => {
    const [
      rejectedPickups,
      ngoRejectedDeliveries,
      donorRedFlags,
      volunteerRedFlags,
      suspendedUsers,
      auditLogs,
    ] = await Promise.all([
      claimRepository.paginate(
        { status: "rejected_at_pickup" },
        {
          limit: 100,
          sort: { createdAt: -1 },
          populate: [
            { path: "listingId", populate: { path: "donorId", select: "name organizationName email phone redFlagCount" } },
            { path: "ngoId", select: "name organizationName email" },
            { path: "volunteerId", select: "name email phone redFlagCount" },
          ],
        }
      ),
      claimRepository.paginate(
        { status: "ngo_rejected" },
        {
          limit: 100,
          sort: { createdAt: -1 },
          populate: [
            { path: "listingId", populate: { path: "donorId", select: "name organizationName email phone" } },
            { path: "ngoId", select: "name organizationName email" },
            { path: "volunteerId", select: "name email phone redFlagCount" },
          ],
        }
      ),
      userRepository.findAllPaginated({
        limit: 100,
        filter: { role: "donor", redFlagCount: { $gt: 0 } },
        sort: { redFlagCount: -1 },
      }),
      userRepository.findAllPaginated({
        limit: 100,
        filter: { role: "volunteer", redFlagCount: { $gt: 0 } },
        sort: { redFlagCount: -1 },
      }),
      userRepository.findAllPaginated({
        limit: 100,
        filter: { status: "suspended" },
        sort: { updatedAt: -1 },
      }),
      auditLogRepository.findAllPaginated({
        limit: 100,
        sort: { createdAt: -1 },
      }),
    ]);

    return {
      rejectedPickups: rejectedPickups.docs,
      ngoRejectedDeliveries: ngoRejectedDeliveries.docs,
      donorRedFlags: donorRedFlags.docs,
      volunteerRedFlags: volunteerRedFlags.docs,
      suspendedUsers: suspendedUsers.docs,
      auditLogs: auditLogs.docs,
      metrics: {
        totalRejectedPickups: rejectedPickups.total,
        totalNgoRejections: ngoRejectedDeliveries.total,
        donorsWithRedFlags: donorRedFlags.total,
        volunteersWithRedFlags: volunteerRedFlags.total,
        suspendedUsersCount: suspendedUsers.total,
      },
    };
  },

  getSuspendedUsers: async (query) => {
    const { page, limit } = getPaginationParams(query);
    const skip = (page - 1) * limit;

    const suspensionLogs = await auditLogRepository.findAllPaginated({
      limit: 1000,
      filter: { action: { $regex: /suspended/i }, targetModel: "User" },
    });
    const logUserIds = (suspensionLogs.docs || []).map((l) => l.targetId?.toString()).filter(Boolean);

    const filter = {
      $or: [
        { _id: { $in: logUserIds } },
        { status: "suspended" },
        { suspendedAt: { $ne: null } },
        { suspendedUntil: { $ne: null } },
        { suspensionReason: { $ne: null, $ne: "" } },
      ],
    };

    if (query.role) filter.role = query.role;
    if (query.status && query.status !== "all") filter.status = query.status;
    if (query.search) {
      const searchRegex = new RegExp(query.search, "i");
      filter.$and = [
        {
          $or: [
            { name: searchRegex },
            { email: searchRegex },
            { organizationName: searchRegex },
          ],
        },
      ];
    }

    const result = await userRepository.findAllPaginated({
      page,
      limit,
      sort: { updatedAt: -1 },
      filter,
    });

    const enrichedDocs = await Promise.all(
      (result.docs || []).map(async (u) => {
        const userObj = typeof u.toObject === "function" ? u.toObject() : { ...u };
        const logsCount = (logUserIds.filter((id) => id === u._id.toString())).length;
        userObj.totalSuspensions = Math.max(logsCount, u.status === "suspended" ? 1 : 0);
        return userObj;
      })
    );

    return {
      docs: enrichedDocs,
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
    };
  },

  getUserSuspensionHistory: async (userId) => {
    const user = await userRepository.findById(userId);
    if (!user) throw AppError.notFound("User not found.");

    const auditLogsResult = await auditLogRepository.findAllPaginated({
      limit: 500,
      filter: {
        targetModel: "User",
        targetId: userId,
        action: { $regex: /suspended/i },
      },
      sort: { createdAt: -1 },
    });

    const timeline = [];

    if (user.status === "suspended" || user.suspendedUntil) {
      const isAutoSystem =
        (user.suspensionReason && user.suspensionReason.toLowerCase().includes("accumulated 5")) ||
        (user.suspensionReason && user.suspensionReason.toLowerCase().includes("automated"));

      timeline.push({
        id: `current_${user._id}`,
        type: "suspension",
        title: user.status === "suspended" ? "ACCOUNT SUSPENDED" : "SUSPENSION RECORD",
        status: user.status,
        from: user.suspendedAt || user.updatedAt,
        to: user.suspendedUntil,
        reason: user.suspensionReason || "Account suspended",
        actor: isAutoSystem ? "System" : "Admin",
        createdAt: user.suspendedAt || user.updatedAt,
      });
    }

    (auditLogsResult.docs || []).forEach((log) => {
      // For report-based and auto suspension logs:
      // - Skip if user is currently suspended (User fields are live — avoid duplicate with ACCOUNT SUSPENDED card above)
      // - Show if user is reactivated (User fields cleared) — reconstruct ACCOUNT SUSPENDED card from log.after for permanent history
      const isReportBased = log.action.includes("_suspended_from_report");
      const isAutoSuspended = log.action === "volunteer.suspended";

      if ((isReportBased || isAutoSuspended) && (user.status === "suspended" || user.suspendedUntil)) return;

      if ((isReportBased || isAutoSuspended) && log.after?.suspendedUntil) {
        const isAutoSystem = isAutoSuspended;
        timeline.push({
          id: `log_${log._id}`,
          type: "suspension",
          title: "ACCOUNT SUSPENDED",
          status: "active",
          from: log.after.suspendedAt || log.createdAt,
          to: log.after.suspendedUntil,
          reason: log.after.suspensionReason || log.note || "Account suspended",
          actor: isAutoSystem ? "System" : "Admin",
          createdAt: log.after.suspendedAt || log.createdAt,
        });
        return;
      }

      // Skip if no useful after data to reconstruct from (old logs before the fix)
      if (isReportBased || isAutoSuspended) return;

      const isSystemLog =
        log.actorRole === "system" ||
        log.action.includes("auto_suspended") ||
        (log.note && log.note.toLowerCase().includes("5 red flags"));

      timeline.push({
        id: `log_${log._id}`,
        type: "suspension",
        title: log.action.replace(/^admin\./, "").replace(/_/g, " ").toUpperCase(),
        status: log.after?.status || log.action,
        from: log.createdAt,
        to: log.after?.suspendedUntil || null,
        reason: log.note || (log.after?.suspensionReason ? log.after.suspensionReason : "Action Logged"),
        actor: isSystemLog ? "System" : "Admin",
        createdAt: log.createdAt,
      });
    });

    const sorted = timeline.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return {
      user,
      history: sorted,
    };
  },

  // ─── Donor Bank Details & Temporary 10-Min Edit Permission ────────────────
  getUserBankDetails: async (adminId, targetUserId) => {
    const user = await userRepository.findById(targetUserId, { includeDeleted: true });
    if (!user) throw AppError.notFound("User not found.");

    const bankDetails = user.bankDetails || {};
    return {
      accountHolderName: bankDetails.accountHolderName || "",
      accountNumberMasked: bankDetails.accountNumberMasked || (bankDetails.accountNumber ? `XXXX XXXX ${bankDetails.accountNumber.slice(-4)}` : "XXXX XXXX"),
      ifscCode: bankDetails.ifscCode || "",
      upiId: bankDetails.upiId || "",
      verificationStatus: bankDetails.verificationStatus || "NOT_PROVIDED",
      isVerified: false,
      selfDeclaredAt: bankDetails.selfDeclaredAt || null,
    };
  },

  enableBankEditPermission: async (adminId, targetUserId, { ipAddress } = {}) => {
    const user = await userRepository.findById(targetUserId, { includeDeleted: true });
    if (!user) throw AppError.notFound("User not found.");

    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    const key = `${adminId.toString()}_${targetUserId.toString()}`;
    bankEditPermissions.set(key, expiresAt);

    await auditLogRepository.log({
      action: "admin.bank_edit_permission_enabled",
      actorId: adminId,
      actorRole: "admin",
      targetModel: "User",
      targetId: targetUserId,
      metadata: { expiresAt: expiresAt.toISOString() },
      ipAddress,
    });

    return { active: true, expiresAt, remainingSeconds: 600, targetUserId };
  },

  getBankEditPermission: (adminId, targetUserId) => {
    const key = `${adminId.toString()}_${targetUserId.toString()}`;
    const expiresAt = bankEditPermissions.get(key);
    if (!expiresAt) return { active: false, expiresAt: null, remainingSeconds: 0 };
    const now = new Date();
    if (now >= expiresAt) {
      bankEditPermissions.delete(key);
      return { active: false, expiresAt: null, remainingSeconds: 0 };
    }
    const remainingSeconds = Math.max(0, Math.floor((expiresAt.getTime() - now.getTime()) / 1000));
    return { active: true, expiresAt, remainingSeconds };
  },

  updateUserBankDetails: async (adminId, targetUserId, { accountHolderName, accountNumber, confirmAccountNumber, ifscCode, upiId }, { ipAddress } = {}) => {
    const perm = adminService.getBankEditPermission(adminId, targetUserId);
    if (!perm.active) {
      throw AppError.forbidden("BANK_EDIT_PERMISSION_EXPIRED: Temporary bank edit permission has expired or was not enabled.");
    }

    if (!accountHolderName || !accountNumber || !confirmAccountNumber || !ifscCode) {
      throw AppError.badRequest("Account holder name, account number, confirm account number, and IFSC code are required.");
    }

    if (accountNumber.trim() !== confirmAccountNumber.trim()) {
      throw AppError.badRequest("Account number confirmation does not match.");
    }

    const maskedNumber = accountNumber.length >= 4
      ? `XXXX XXXX ${accountNumber.trim().slice(-4)}`
      : `XXXX ${accountNumber.trim()}`;

    const updated = await userRepository.updateById(targetUserId, {
      bankDetails: {
        accountHolderName: accountHolderName.trim(),
        accountNumber: accountNumber.trim(),
        accountNumberMasked: maskedNumber,
        ifscCode: ifscCode.toUpperCase().trim(),
        upiId: upiId ? upiId.trim() : "",
        verificationStatus: "SELF_DECLARED",
        isVerified: false,
        selfDeclaredAt: new Date(),
      },
      onboardingStep: "bank_provided",
    });

    await auditLogRepository.log({
      action: "admin.bank_details_updated",
      actorId: adminId,
      actorRole: "admin",
      targetModel: "User",
      targetId: targetUserId,
      metadata: {
        accountHolderName: accountHolderName.trim(),
        maskedNumber,
        ifscCode: ifscCode.toUpperCase().trim(),
      },
      ipAddress,
    });

    return updated;
  },
};

import { Report } from "../models/Report.js";
import { Claim } from "../models/Claim.js";
import { User } from "../models/User.js";
import { AuditLog } from "../models/AuditLog.js";
import { AppError } from "../utils/AppError.js";
import { getPaginationParams } from "../utils/pagination.js";
import { emailService } from "./emailService.js";

export const reportService = {
  createReport: async (reporterUser, { claimId, reason }) => {
    if (!reason || !reason.trim()) {
      throw AppError.badRequest("Please provide a reason for the report.");
    }

    const claim = await Claim.findById(claimId);
    if (!claim) {
      throw AppError.notFound("Claim not found.");
    }

    const existingReport = await Report.findOne({ claimId, reporterId: reporterUser._id });
    if (existingReport) {
      throw AppError.conflict("You have already submitted a report for this claim.");
    }

    const reporterRole = reporterUser.role;
    let reportedUserId;
    let targetType;

    if (reporterRole === "volunteer") {
      const validStatuses = ["delivered", "ngo_rejected"];
      if (!validStatuses.includes(claim.status)) {
        throw AppError.badRequest("Reports can only be filed for completed or NGO-rejected deliveries.");
      }

      if (!claim.volunteerId || claim.volunteerId.toString() !== reporterUser._id.toString()) {
        throw AppError.forbidden("You can only report NGOs for deliveries assigned to you.");
      }

      if (!claim.ngoId) {
        throw AppError.badRequest("No NGO associated with this claim.");
      }

      reportedUserId = claim.ngoId;
      targetType = "ngo";
    } else if (reporterRole === "ngo") {
      if (claim.status !== "delivered") {
        throw AppError.badRequest("Reports can only be filed for completed deliveries.");
      }

      if (!claim.ngoId || claim.ngoId.toString() !== reporterUser._id.toString()) {
        throw AppError.forbidden("You can only report volunteers for deliveries received by your NGO.");
      }

      if (!claim.volunteerId) {
        throw AppError.badRequest("No volunteer associated with this claim.");
      }

      reportedUserId = claim.volunteerId;
      targetType = "volunteer";
    } else if (reporterRole === "donor") {
      if (claim.status === "delivered") {
        if (!claim.volunteerId) {
          throw AppError.badRequest("No volunteer associated with this claim.");
        }
        reportedUserId = claim.volunteerId;
        targetType = "volunteer";
      } else if (claim.status === "cancelled") {
        if (!claim.ngoId) {
          throw AppError.badRequest("No NGO associated with this claim.");
        }
        reportedUserId = claim.ngoId;
        targetType = "ngo";
      } else {
        throw AppError.badRequest("Donors can only file reports for delivered or cancelled claims.");
      }
    } else {
      throw AppError.forbidden("Only volunteers, NGOs, and donors can file reports.");
    }

    const report = await Report.create({
      claimId,
      reporterId: reporterUser._id,
      reportedUserId,
      targetType,
      reason: reason.trim(),
    });

    // Notify the reported user that a report has been filed against them
    try {
      const reportedUser = await User.findById(reportedUserId).select("name email");
      if (reportedUser?.email) emailService.sendReportedNotification(reportedUser);
    } catch (_) {}

    return report;
  },

  getAllReports: async (query = {}) => {
    const { page, limit } = getPaginationParams(query);
    const skip = (page - 1) * limit;
    const filter = {};

    if (query.targetType && ["ngo", "volunteer"].includes(query.targetType)) {
      const targetRoleUsers = await User.find({ role: query.targetType }).select("_id");
      const roleUserIds = targetRoleUsers.map((u) => u._id);

      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [
          { targetType: query.targetType },
          { reportedUserId: { $in: roleUserIds } },
        ],
      });
    }

    if (query.status && query.status !== "all") {
      filter.$and = filter.$and || [];
      if (query.status === "pending") {
        filter.$and.push({ status: "pending" });
      } else if (query.status === "suspended") {
        const suspendedUsers = await User.find({ status: "suspended" }).select("_id");
        const suspendedUserIds = suspendedUsers.map((u) => u._id);
        filter.$and.push({
          $or: [
            { status: "action_taken" },
            { reportedUserId: { $in: suspendedUserIds } },
          ],
        });
      } else if (query.status === "cancelled") {
        filter.$and.push({
          status: { $in: ["cancelled", "dismissed"] },
        });
      }
    }

    if (query.search && query.search.trim()) {
      const searchRegex = new RegExp(query.search.trim(), "i");
      const matchingUsers = await User.find({
        $or: [
          { name: searchRegex },
          { organizationName: searchRegex },
          { email: searchRegex },
        ],
      }).select("_id");
      const userIds = matchingUsers.map((u) => u._id);

      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [
          { reportedUserId: { $in: userIds } },
          { reason: searchRegex },
        ],
      });
    }

    const [reports, total] = await Promise.all([
      Report.find(filter)
        .populate({
          path: "claimId",
          select: "status deliveredAt createdAt ngoId volunteerId",
          populate: [
            { path: "listingId", select: "title category quantity quantityUnit" },
            { path: "ngoId", select: "name organizationName email phone" },
            { path: "volunteerId", select: "name organizationName email phone" },
          ],
        })
        .populate({
          path: "reporterId",
          select: "name organizationName email phone role",
        })
        .populate({
          path: "reportedUserId",
          select: "name organizationName email phone role status suspendedAt suspendedUntil",
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Report.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return {
      data: reports,
      meta: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  },

  suspendUserFromReport: async (adminId, reportId, { suspendedUntil, actionNote }, { ipAddress } = {}) => {
    if (!suspendedUntil) {
      throw AppError.badRequest("Suspension end date (To date) is required.");
    }

    const untilDate = new Date(suspendedUntil);
    if (isNaN(untilDate.getTime())) {
      throw AppError.badRequest("Invalid suspension end date.");
    }

    const now = Date.now();
    const minAllowedTime = now + (7 * 24 * 60 * 60 * 1000) - (60 * 1000); // 7 days minus 1 minute tolerance
    const maxAllowedTime = now + (14 * 24 * 60 * 60 * 1000) + (60 * 1000); // 14 days plus 1 minute tolerance

    if (untilDate.getTime() < minAllowedTime) {
      throw AppError.badRequest("Suspension period must be set to at least 7 days from now.");
    }
    if (untilDate.getTime() > maxAllowedTime) {
      throw AppError.badRequest("Suspension period cannot exceed 14 days from now.");
    }

    const report = await Report.findById(reportId);
    if (!report) {
      throw AppError.notFound("Report not found.");
    }

    const targetUser = await User.findById(report.reportedUserId);
    if (!targetUser) {
      throw AppError.notFound("Reported user not found.");
    }

    // ── Block suspension of NGO/recipient if they have active deliveries ──────
    // An active delivery means a volunteer is already en-route. Suspending the
    // NGO now would strand them. Admin must wait for those deliveries to finish.
    if (targetUser.role === "ngo") {
      const activeDelivery = await Claim.findOne({
        ngoId: targetUser._id,
        status: { $in: ["confirmed", "assigned", "picked_up"] },
        deletedAt: null,
      });
      if (activeDelivery) {
        throw AppError.badRequest(
          "This recipient has an active delivery in progress. " +
          "Please wait for it to complete before suspending their account."
        );
      }
    }

    // ── Apply suspension via updateOne to avoid Mongoose full-doc validation ──
    // Using targetUser.save() can trigger schema validators on fields that were
    // never modified (e.g. donorType enum quirks), causing spurious errors.
    // updateOne only writes the fields we specify.
    await User.updateOne(
      { _id: targetUser._id },
      {
        $set: {
          status:           "suspended",
          suspendedAt:      new Date(),
          suspendedUntil:   untilDate,
          suspensionReason: actionNote || `Suspended following report: "${report.reason}"`,
        },
      }
    );

    // Update Report record
    report.status = "action_taken";
    report.actionTaken = `${targetUser.role}_suspended`;
    report.suspendedUntil = untilDate;
    report.actionNote = actionNote || "";
    report.resolvedAt = new Date();
    report.resolvedBy = adminId;
    await report.save({ validateModifiedOnly: true });

    // Audit log
    await AuditLog.create({
      action: `admin.${targetUser.role}_suspended_from_report`,
      actorId: adminId,
      actorRole: "admin",
      targetModel: "User",
      targetId: targetUser._id,
      before: { status: targetUser.status },
      after: {
        status: "suspended",
        suspendedAt: new Date(),
        suspendedUntil: untilDate,
        suspensionReason: actionNote || `Suspended following report: "${report.reason}"`,
      },
      note: `${targetUser.role.toUpperCase()} suspended until ${untilDate.toISOString()} following report ${report._id}`,
      ipAddress,
    });

    // Email the suspended user to inform them
    targetUser.suspendedAt = new Date();
    targetUser.suspendedUntil = untilDate;
    try { emailService.sendAccountSuspended(targetUser); } catch (_) {}

    // Return fresh user document
    const updatedUser = await User.findById(targetUser._id);
    return { report, user: updatedUser };
  },

  cancelReport: async (adminId, reportId, { ipAddress } = {}) => {
    const report = await Report.findById(reportId);
    if (!report) {
      throw AppError.notFound("Report not found.");
    }
    if (report.status !== "pending") {
      throw AppError.badRequest(`Report is already in "${report.status}" status.`);
    }

    report.status = "cancelled";
    report.actionTaken = "cancelled_by_admin";
    report.resolvedAt = new Date();
    report.resolvedBy = adminId;
    await report.save({ validateModifiedOnly: true });

    try {
      await AuditLog.create({
        action: "admin.report_cancelled",
        actorId: adminId,
        actorRole: "admin",
        targetModel: "Report",
        targetId: report._id,
        note: `Report ${report._id} cancelled by admin`,
        ipAddress,
      });
    } catch (_) {}

    return report;
  },
};

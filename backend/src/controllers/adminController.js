import { adminService } from "../services/index.js";
import { successResponse, paginatedResponse } from "../utils/apiResponse.js";
import { catchAsync } from "../utils/catchAsync.js";

const getIpAddress = (req) => req.ip || req.socket?.remoteAddress;

export const adminController = {
  // ─── Users ────────────────────────────────────────────────────────────────────

  getUsers: catchAsync(async (req, res) => {
    const { docs, total } = await adminService.getUsers(req.query);
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    return paginatedResponse(res, { data: docs, total, page, limit });
  }),

  getUserById: catchAsync(async (req, res) => {
    const user = await adminService.getUserById(req.params.id);
    return successResponse(res, { data: user });
  }),

  approveUser: catchAsync(async (req, res) => {
    const user = await adminService.approveUser(req.user._id, req.params.id, {
      ipAddress: getIpAddress(req),
    });
    return successResponse(res, { message: "User approved.", data: user });
  }),

  suspendUser: catchAsync(async (req, res) => {
    const user = await adminService.suspendUser(req.user._id, req.params.id, {
      ipAddress: getIpAddress(req),
    });
    return successResponse(res, { message: "User suspended.", data: user });
  }),

  rejectUser: catchAsync(async (req, res) => {
    const user = await adminService.rejectUser(req.user._id, req.params.id, {
      ipAddress: getIpAddress(req),
    });
    return successResponse(res, { message: "User rejected.", data: user });
  }),

  reactivateUser: catchAsync(async (req, res) => {
    const user = await adminService.reactivateUser(req.user._id, req.params.id, {
      ipAddress: getIpAddress(req),
    });
    return successResponse(res, { message: "User reactivated.", data: user });
  }),

  deleteUser: catchAsync(async (req, res) => {
    await adminService.softDeleteUser(req.user._id, req.params.id, {
      ipAddress: getIpAddress(req),
    });
    return successResponse(res, { message: "User removed from platform." });
  }),

  // ─── Listings ─────────────────────────────────────────────────────────────────

  getAllListings: catchAsync(async (req, res) => {
    const { docs, total } = await adminService.getAllListings(req.query);
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    return paginatedResponse(res, { data: docs, total, page, limit });
  }),

  // ─── Analytics ────────────────────────────────────────────────────────────────

  getOverview: catchAsync(async (req, res) => {
    const data = await adminService.getOverview();
    return successResponse(res, { data });
  }),

  getAuditLogs: catchAsync(async (req, res) => {
    const { docs, total } = await adminService.getAuditLogs(req.query);
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    return paginatedResponse(res, { data: docs, total, page, limit });
  }),

  getReports: catchAsync(async (req, res) => {
    const reports = await adminService.getReportsData(req.query);
    return successResponse(res, { data: reports });
  }),

  getSuspendedUsers: catchAsync(async (req, res) => {
    const { docs, total, page, limit } = await adminService.getSuspendedUsers(req.query);
    return paginatedResponse(res, { data: docs, total, page, limit });
  }),

  getUserSuspensionHistory: catchAsync(async (req, res) => {
    const data = await adminService.getUserSuspensionHistory(req.params.userId);
    return successResponse(res, { data });
  }),

  // ─── Donor Bank Details & Edit Permission ─────────────────────────────────
  getUserBankDetails: catchAsync(async (req, res) => {
    const data = await adminService.getUserBankDetails(req.user._id, req.params.id);
    return successResponse(res, { data });
  }),

  enableBankEditPermission: catchAsync(async (req, res) => {
    const data = await adminService.enableBankEditPermission(req.user._id, req.params.id, {
      ipAddress: getIpAddress(req),
    });
    return successResponse(res, { message: "Bank edit permission enabled for 10 minutes.", data });
  }),

  getBankEditPermission: catchAsync(async (req, res) => {
    const data = adminService.getBankEditPermission(req.user._id, req.params.id);
    return successResponse(res, { data });
  }),

  updateUserBankDetails: catchAsync(async (req, res) => {
    const updated = await adminService.updateUserBankDetails(req.user._id, req.params.id, req.body, {
      ipAddress: getIpAddress(req),
    });
    return successResponse(res, { message: "Donor bank details updated by admin.", data: updated });
  }),
};

import { notificationService } from "../services/index.js";
import { successResponse, paginatedResponse } from "../utils/apiResponse.js";
import { catchAsync } from "../utils/catchAsync.js";

export const notificationController = {
  getMyNotifications: catchAsync(async (req, res) => {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    const unreadOnly = req.query.unreadOnly === "true";
    const sort = { createdAt: -1 };

    const { docs, total } = await notificationService.getForUser(req.user._id, {
      page,
      limit,
      sort,
      unreadOnly,
    });
    return paginatedResponse(res, { data: docs, total, page, limit });
  }),

  getUnreadCount: catchAsync(async (req, res) => {
    const count = await notificationService.countUnread(req.user._id);
    return successResponse(res, { data: { count } });
  }),

  markAsRead: catchAsync(async (req, res) => {
    await notificationService.markAsRead(req.params.id, req.user._id);
    return successResponse(res, { message: "Notification marked as read." });
  }),

  markAllAsRead: catchAsync(async (req, res) => {
    await notificationService.markAllAsRead(req.user._id);
    return successResponse(res, { message: "All notifications marked as read." });
  }),

  deleteNotification: catchAsync(async (req, res) => {
    await notificationService.deleteNotification(req.params.id, req.user._id);
    return successResponse(res, { message: "Notification deleted." });
  }),
};

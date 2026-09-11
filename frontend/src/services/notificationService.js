import apiClient from "./apiClient.js";

export const notificationService = {
  getAll: (params) => apiClient.get("/notifications", { params }),
  getUnreadCount: () => apiClient.get("/notifications/unread-count"),
  markAsRead: (id) => apiClient.patch(`/notifications/${id}/read`),
  markAllAsRead: () => apiClient.patch("/notifications/read-all"),
  delete: (id) => apiClient.delete(`/notifications/${id}`),
};

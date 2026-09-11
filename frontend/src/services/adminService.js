import apiClient from "./apiClient.js";

export const adminService = {
  getOverview: () => apiClient.get("/admin/overview"),

  getAuditLogs: (params) => apiClient.get("/admin/audit-logs", { params }),

  // Users
  getUsers: (params) => apiClient.get("/admin/users", { params }),
  getUserById: (id) => apiClient.get(`/admin/users/${id}`),
  getUserBankDetails: (id) => apiClient.get(`/admin/users/${id}/bank-details`),
  enableBankEditPermission: (id) => apiClient.post(`/admin/users/${id}/bank-details/permission`),
  getBankEditPermission: (id) => apiClient.get(`/admin/users/${id}/bank-details/permission`),
  updateUserBankDetails: (id, data) => apiClient.put(`/admin/users/${id}/bank-details`, data),
  approveUser: (id) => apiClient.patch(`/admin/users/${id}/approve`),
  suspendUser: (id) => apiClient.patch(`/admin/users/${id}/suspend`),
  rejectUser: (id) => apiClient.patch(`/admin/users/${id}/reject`),
  reactivateUser: (id) => apiClient.patch(`/admin/users/${id}/reactivate`),
  deleteUser: (id) => apiClient.delete(`/admin/users/${id}`),

  // Listings
  getAllListings: (params) => apiClient.get("/admin/listings", { params }),

  // Reports
  getReports: (params) => apiClient.get("/admin/reports", { params }),
  cancelReport: (id) => apiClient.post(`/reports/${id}/cancel`).catch(() => apiClient.post(`/admin/reports/${id}/cancel`)),

  // Suspensions
  getSuspendedUsers: (params) => apiClient.get("/admin/suspensions", { params }),
  getUserSuspensionHistory: (userId) => apiClient.get(`/admin/suspensions/${userId}/history`),
};

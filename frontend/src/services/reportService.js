import apiClient from "./apiClient.js";

export const reportService = {
  createReport: (data) => apiClient.post("/reports", data),
  getAllReports: (params) => apiClient.get("/reports", { params }),
  suspendNgoFromReport: (reportId, data) =>
    apiClient.post(`/reports/${reportId}/suspend-ngo`, data),
  cancelReport: (reportId) =>
    apiClient.post(`/reports/${reportId}/cancel`).catch(() => apiClient.post(`/admin/reports/${reportId}/cancel`)),
};

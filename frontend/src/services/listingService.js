import apiClient from "./apiClient.js";

export const listingService = {
  getAll: (params) => apiClient.get("/listings", { params }),

  getById: (id) => apiClient.get(`/listings/${id}`),

  getNearby: (params) => apiClient.get("/listings/nearby", { params }),

  getMyListings: (params) => apiClient.get("/listings/mine", { params }),

  getAnalytics: () => apiClient.get("/listings/analytics"),

  create: (formData) =>
    apiClient.post("/listings", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),

  update: (id, formData) =>
    apiClient.put(`/listings/${id}`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),

  updateStatus: (id, status) => apiClient.patch(`/listings/${id}/status`, { status }),

  delete: (id) => apiClient.delete(`/listings/${id}`),
};

import apiClient from "./apiClient.js";

export const claimService = {
  getAll: (params) => apiClient.get("/claims", { params }),

  getById: (id) => apiClient.get(`/claims/${id}`),

  getOpenTasks: (params) => apiClient.get("/claims/open-tasks", { params }),

  getVolunteerStats: () => apiClient.get("/claims/volunteer/stats"),

  getNgoImpact: () => apiClient.get("/claims/ngo/impact"),

  getAnalytics: () => apiClient.get("/claims/analytics"),

  submit: (data) => apiClient.post("/claims", data),

  confirm: (id, donorNote) => apiClient.patch(`/claims/${id}/confirm`, { donorNote }),

  reject: (id, donorNote) => apiClient.patch(`/claims/${id}/reject`, { donorNote }),

  assignVolunteer: (id, volunteerId, data = {}) =>
    apiClient.patch(`/claims/${id}/assign`, { volunteerId, ...data }),

  selfAssign: (id, data = {}) => apiClient.patch(`/claims/${id}/self-assign`, data),

  updateLocation: (id, locationData) => apiClient.patch(`/claims/${id}/location`, locationData),

  lockTrip: (id, tripData) => apiClient.post(`/claims/${id}/lock-trip`, tripData),

  markPickedUp: (id) => apiClient.patch(`/claims/${id}/pickup`),

  rejectPickup: (id, formData) =>
    apiClient.post(`/claims/${id}/reject-pickup`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),

  markDelivered: (id, formData) =>
    apiClient.patch(`/claims/${id}/deliver`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),

  ngoInspect: (id, data) => apiClient.post(`/claims/${id}/ngo-inspect`, data),

  getUnratedDelivered: () => apiClient.get("/claims/unrated-delivered"),

  rateVolunteer: (id, { rating, feedback }) =>
    apiClient.post(`/claims/${id}/rate-volunteer`, { rating, feedback }),

  cancel: (id, note) => apiClient.patch(`/claims/${id}/cancel`, { note }),

  resendOtp: (id, type) => apiClient.post(`/claims/${id}/resend-otp`, { type }),

  initiatePayment: (listingId) => apiClient.post("/claims/initiate-payment", { listingId }),

  verifyPayment: (data) => apiClient.post("/claims/verify-payment", data),

  cancelReservation: (listingId, orderId = null) =>
    apiClient.post("/claims/cancel-reservation", { listingId, orderId }),
};


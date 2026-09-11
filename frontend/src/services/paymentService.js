import apiClient from "./apiClient.js";

export const paymentService = {
  /** Get Donor Earnings summary and credit history */
  getDonorEarnings: () => apiClient.get("/payments/donor-earnings"),

  /** Admin: Get settlement queue */
  getAdminSettlementQueue: () => apiClient.get("/payments/admin/settlement-queue"),

  /** Admin: Settle donor claim payout */
  settleDonorClaim: (claimId, data) => apiClient.post(`/payments/admin/settlements/${claimId}/settle`, data),
};

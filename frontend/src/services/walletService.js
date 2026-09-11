import apiClient from "./apiClient.js";

export const walletService = {
  getSummary: () => apiClient.get("/wallet/summary"),
  getTransactions: (params) => apiClient.get("/wallet/transactions", { params }),
  updatePayoutDetails: (data) => apiClient.put("/wallet/payout-details", data),
  withdraw: (data) => apiClient.post("/wallet/withdraw", data),
};

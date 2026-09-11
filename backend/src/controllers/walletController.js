import { walletService } from "../services/walletService.js";
import { successResponse, paginatedResponse } from "../utils/apiResponse.js";
import { catchAsync } from "../utils/catchAsync.js";

export const walletController = {
  getSummary: catchAsync(async (req, res) => {
    const summary = await walletService.getSummary(req.user._id);
    return successResponse(res, { data: summary });
  }),

  getTransactions: catchAsync(async (req, res) => {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    const { docs, total } = await walletService.getTransactions(req.user._id, { page, limit });
    return paginatedResponse(res, { data: docs, total, page, limit });
  }),

  updatePayoutDetails: catchAsync(async (req, res) => {
    const updated = await walletService.updatePayoutDetails(req.user._id, req.body);
    return successResponse(res, {
      message: "Payout details updated successfully.",
      data: updated,
    });
  }),

  requestPayout: catchAsync(async (req, res) => {
    const { amount, payoutMethod, paymentDetails } = req.body;
    const tx = await walletService.requestPayout(req.user._id, {
      amount: parseFloat(amount),
      payoutMethod,
      paymentDetails,
    });
    return successResponse(res, {
      message: "Withdrawal request submitted successfully.",
      data: tx,
    });
  }),
};

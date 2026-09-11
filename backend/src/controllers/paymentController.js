import crypto from "crypto";
import { Claim } from "../models/Claim.js";
import { User } from "../models/User.js";
import { successResponse } from "../utils/apiResponse.js";
import { catchAsync } from "../utils/catchAsync.js";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import { AppError } from "../utils/AppError.js";
import { auditLogRepository, claimRepository } from "../repositories/index.js";

export const paymentController = {
  // ─── Donor My Earnings ───────────────────────────────────────────────────────
  getDonorEarnings: catchAsync(async (req, res) => {
    const donorId = req.user._id;

    // Fetch all claims for this donor where listing price was > 0 or payment details exist
    const claims = await Claim.find({ donorId })
      .populate({ path: "listingId", select: "title price currency images" })
      .populate({ path: "ngoId", select: "name organizationName email" })
      .sort({ createdAt: -1 });

    // Exclude ₹0 free listings completely from financial earnings
    const paidClaims = claims.filter((c) => {
      const price = c.paymentDetails?.totalAmount || c.listingId?.price || 0;
      return price > 0;
    });

    let pendingEarnings = 0;
    let creditedEarnings = 0;
    let settledEarnings = 0;
    let refundedEarnings = 0;

    const formattedClaims = paidClaims.map((c) => {
      const state = c.paymentDetails?.donorAmountState || (
        c.status === "delivered"
          ? "CREDITED"
          : c.paymentDetails?.paymentStatus === "refunded"
          ? "REFUNDED"
          : "PENDING"
      );

      const donorAmt = c.paymentDetails?.donorAmount || 0;

      if (state === "PENDING") pendingEarnings += donorAmt;
      else if (state === "CREDITED") creditedEarnings += donorAmt;
      else if (state === "SETTLED") settledEarnings += donorAmt;
      else if (state === "REFUNDED") refundedEarnings += donorAmt;

      return {
        _id: c._id,
        foodTitle: c.listingId?.title || "Food Item",
        recipientName: c.ngoId?.organizationName || c.ngoId?.name || "Recipient",
        price: c.paymentDetails?.totalAmount || c.listingId?.price || 0,
        platformFee: c.paymentDetails?.platformFee || 0,
        donorAmount: donorAmt,
        donorAmountState: state,
        paymentStatus: c.paymentDetails?.paymentStatus || null,
        status: state.toLowerCase(),
        claimStatus: c.status,
        createdAt: c.createdAt,
        deliveredAt: c.deliveredAt,
        settledAt: c.paymentDetails?.settledAt || null,
        settlementReference: c.paymentDetails?.settlementReference || null,
      };
    });

    return successResponse(res, {
      data: {
        summary: {
          totalEarned: creditedEarnings + settledEarnings,
          pendingEarnings,
          creditedEarnings,
          settledEarnings,
          refundedEarnings,
          totalPaidClaims: formattedClaims.filter((fc) => ["CREDITED", "SETTLED"].includes(fc.donorAmountState)).length,
        },
        earningsHistory: formattedClaims,
      },
    });
  }),

  // ─── Admin Settlement Queue ─────────────────────────────────────────────────
  getAdminSettlementQueue: catchAsync(async (req, res) => {
    const claims = await Claim.find({
      "paymentDetails.paymentStatus": "paid",
    })
      .populate({ path: "donorId", select: "name email organizationName bankDetails" })
      .populate({ path: "listingId", select: "title price" })
      .populate({ path: "ngoId", select: "name organizationName" })
      .sort({ createdAt: -1 });

    const queue = claims.map((c) => {
      const donor = c.donorId || {};
      const state = c.paymentDetails?.donorAmountState || (c.status === "delivered" ? "CREDITED" : "PENDING");
      return {
        claimId: c._id,
        foodTitle: c.listingId?.title || "Food Item",
        ngoName: c.ngoId?.organizationName || c.ngoId?.name || "NGO",
        donorName: donor.organizationName || donor.name || "Donor",
        donorEmail: donor.email,
        accountHolderName: donor.bankDetails?.accountHolderName || "Not Provided",
        accountNumberMasked: donor.bankDetails?.accountNumberMasked || "XXXX XXXX",
        ifscCode: donor.bankDetails?.ifscCode || "Not Provided",
        totalAmount: c.paymentDetails?.totalAmount || 0,
        platformFee: c.paymentDetails?.platformFee || 0,
        donorAmount: c.paymentDetails?.donorAmount || 0,
        donorAmountState: state,
        claimStatus: c.status,
        deliveredAt: c.deliveredAt,
        settledAt: c.paymentDetails?.settledAt || null,
        settlementReference: c.paymentDetails?.settlementReference || null,
        settlementMethod: c.paymentDetails?.settlementMethod || null,
      };
    });

    return successResponse(res, { data: queue });
  }),

  // ─── Admin Settle Claim Payout ─────────────────────────────────────────────
  settleDonorClaim: catchAsync(async (req, res) => {
    const { claimId } = req.params;
    const { settlementReference, settlementMethod, settlementNotes } = req.body;

    if (!settlementReference) {
      throw AppError.badRequest("Settlement reference is required.");
    }

    const claim = await claimRepository.findById(claimId);
    if (!claim) throw AppError.notFound("Claim not found.");

    if (claim.paymentDetails?.paymentStatus !== "paid") {
      throw AppError.badRequest("Cannot settle a claim that has not been paid by NGO.");
    }

    if (claim.paymentDetails?.donorAmountState === "PENDING") {
      throw AppError.badRequest("Cannot settle claim while donor earnings state is PENDING. Food delivery must be completed first.");
    }

    if (claim.paymentDetails?.donorAmountState === "SETTLED") {
      throw AppError.badRequest("This claim payout has already been marked as SETTLED.");
    }

    if (claim.paymentDetails?.donorAmountState !== "CREDITED") {
      throw AppError.badRequest(`Cannot settle claim with donor amount state "${claim.paymentDetails?.donorAmountState}". Expected CREDITED.`);
    }

    await claimRepository.updateOne(
      { _id: claimId },
      {
        "paymentDetails.donorAmountState": "SETTLED",
        "paymentDetails.settledAt": new Date(),
        "paymentDetails.settlementReference": settlementReference.trim(),
        "paymentDetails.settlementMethod": settlementMethod ? settlementMethod.trim() : "Bank Transfer",
        "paymentDetails.settlementNotes": settlementNotes ? settlementNotes.trim() : "",
      }
    );

    const updated = await claimRepository.findById(claimId);

    await auditLogRepository.log({
      action: "admin.donor_settlement_processed",
      actorId: req.user._id,
      actorRole: "admin",
      targetModel: "Claim",
      targetId: claimId,
      after: { settlementReference, settlementMethod, donorAmount: claim.paymentDetails?.donorAmount },
      ipAddress: req.ip,
    });

    return successResponse(res, { message: "Donor payout marked as SETTLED.", data: updated });
  }),

  // ─── Razorpay Webhook Handler ────────────────────────────────────────────────
  handleWebhook: catchAsync(async (req, res) => {
    const secret = env.RAZORPAY_WEBHOOK_SECRET;
    const signature = req.headers["x-razorpay-signature"];

    if (secret) {
      if (!signature) {
        logger.warn("[Razorpay Webhook] Missing x-razorpay-signature header.");
        return res.status(400).json({ success: false, message: "Missing webhook signature" });
      }

      if (!req.rawBody || !Buffer.isBuffer(req.rawBody)) {
        logger.warn("[Razorpay Webhook] Raw request body buffer is missing.");
        return res.status(400).json({ success: false, message: "Raw request body unavailable for signature verification" });
      }

      const rawBodyStr = req.rawBody.toString("utf8");
      const expectedSignature = crypto
        .createHmac("sha256", secret)
        .update(rawBodyStr)
        .digest("hex");

      if (expectedSignature !== signature) {
        logger.warn("[Razorpay Webhook] Invalid signature received.");
        return res.status(400).json({ success: false, message: "Invalid webhook signature" });
      }
    }

    const { event, payload } = req.body || {};
    logger.info(`[Razorpay Webhook] Received event: ${event}`);

    if (event === "payment.captured") {
      const payment = payload?.payment?.entity;
      if (payment?.order_id) {
        await Claim.updateOne(
          { "paymentDetails.razorpayOrderId": payment.order_id, "paymentDetails.paymentStatus": { $ne: "paid" } },
          {
            "paymentDetails.razorpayPaymentId": payment.id,
            "paymentDetails.paymentStatus": "paid",
            "paymentDetails.donorAmountState": "PENDING",
          }
        );
      }
    } else if (event === "refund.processed") {
      const refund = payload?.refund?.entity;
      const paymentId = refund?.payment_id;
      const refundId = refund?.id;

      if (paymentId || refundId) {
        const filter = {
          $or: [
            ...(paymentId ? [{ "paymentDetails.razorpayPaymentId": paymentId }] : []),
            ...(refundId ? [{ "paymentDetails.razorpayRefundId": refundId }] : []),
          ],
          "paymentDetails.paymentStatus": { $ne: "refunded" },
        };
        const updateData = {
          "paymentDetails.paymentStatus": "refunded",
          "paymentDetails.refundedAt": new Date(),
          "paymentDetails.donorAmountState": "REFUNDED",
        };
        if (refundId) {
          updateData["paymentDetails.razorpayRefundId"] = refundId;
        }
        await Claim.updateOne(filter, updateData);
        logger.info(`[Razorpay Webhook] Marked claim as refunded for refund ${refundId || paymentId}`);
      }
    } else if (event === "refund.failed") {
      const refund = payload?.refund?.entity;
      const paymentId = refund?.payment_id;
      const refundId = refund?.id;

      if (paymentId || refundId) {
        const filter = {
          $or: [
            ...(paymentId ? [{ "paymentDetails.razorpayPaymentId": paymentId }] : []),
            ...(refundId ? [{ "paymentDetails.razorpayRefundId": refundId }] : []),
          ],
          "paymentDetails.paymentStatus": { $ne: "refunded" },
        };
        const updateData = {
          "paymentDetails.paymentStatus": "refund_pending",
        };
        if (refundId) {
          updateData["paymentDetails.razorpayRefundId"] = refundId;
        }
        await Claim.updateOne(filter, updateData);
        logger.info(`[Razorpay Webhook] Marked claim as refund_pending for failed refund ${refundId || paymentId}`);
      }
    }

    return res.status(200).json({ status: "ok" });
  }),
};

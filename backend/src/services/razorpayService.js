import Razorpay from "razorpay";
import crypto from "crypto";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import { AppError } from "../utils/AppError.js";

// Initialize Razorpay SDK instance lazily
let razorpayInstance = null;

const getRazorpayClient = () => {
  if (!razorpayInstance) {
    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
      logger.error("[Razorpay] Missing RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET in environment configuration.");
      throw AppError.internalServerError("Razorpay API credentials are not configured on the server.");
    }
    razorpayInstance = new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET,
    });
  }
  return razorpayInstance;
};

const extractErrorMessage = (error) => {
  if (!error) return "Unknown error";
  if (typeof error === "string") return error;
  return (
    error.error?.description ||
    error.description ||
    error.message ||
    JSON.stringify(error)
  );
};

export const razorpayService = {
  /**
   * Create a Standard Razorpay Order for NGO payment (No Route / No Transfers)
   */
  createStandardOrder: async ({ totalAmountINR, listingId, recipientId, recipientEmail }) => {
    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
      logger.error("[Razorpay Standard] Cannot create order: RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET missing.");
      throw AppError.internalServerError("Razorpay API credentials are not configured on the server.");
    }

    const razorpay = getRazorpayClient();

    const totalAmountPaise = Math.round(totalAmountINR * 100);
    const feePercent = env.PLATFORM_SERVICE_FEE_PERCENT !== undefined ? env.PLATFORM_SERVICE_FEE_PERCENT : 5;
    const platformFeePaise = Math.round(totalAmountPaise * (feePercent / 100));
    const donorAmountPaise = totalAmountPaise - platformFeePaise;

    const orderPayload = {
      amount: totalAmountPaise,
      currency: "INR",
      receipt: `rcpt_${Date.now()}_${listingId.toString().slice(-6)}`,
      notes: {
        listingId: listingId.toString(),
        recipientId: recipientId.toString(),
        ...(recipientEmail ? { recipientEmail: recipientEmail.toString() } : {}),
      },
    };

    try {
      const order = await razorpay.orders.create(orderPayload);
      logger.info(`[Razorpay Standard] Created REAL Razorpay order ${order.id} for listing ${listingId}, amount ₹${totalAmountINR}`);

      return {
        order,
        totalAmountINR,
        platformFeeINR: platformFeePaise / 100,
        donorAmountINR: donorAmountPaise / 100,
      };
    } catch (err) {
      const errStatusCode = err?.statusCode || err?.status || 500;
      const errCode = err?.error?.code || err?.code || "RAZORPAY_ORDER_ERROR";
      const errDesc = extractErrorMessage(err);

      // Safe diagnostic logging — Operation, error code, status, listing/recipient IDs (NO SECRETS)
      logger.error("[Razorpay Standard] Razorpay order creation failed", {
        operation: "razorpay.orders.create",
        statusCode: errStatusCode,
        errorCode: errCode,
        errorDescription: errDesc,
        listingId: listingId?.toString(),
        recipientId: recipientId?.toString(),
      });

      throw AppError.internalServerError(`Failed to create Razorpay order [${errCode}]: ${errDesc}`);
    }
  },

  /**
   * Fetch a payment from Razorpay to verify server-side
   */
  fetchPayment: async (paymentId) => {
    if (!paymentId) {
      throw AppError.badRequest("Payment ID is required.");
    }

    try {
      const razorpay = getRazorpayClient();
      return await razorpay.payments.fetch(paymentId);
    } catch (error) {
      const msg = extractErrorMessage(error);
      logger.error(`[Razorpay Standard] Error fetching payment ${paymentId} from Razorpay:`, error);
      throw AppError.badRequest(`Failed to verify payment with Razorpay: ${msg}`);
    }
  },

  /**
   * Fetch payments for an order from Razorpay
   */
  fetchOrderPayments: async (orderId) => {
    if (!orderId) {
      throw AppError.badRequest("Order ID is required.");
    }

    try {
      const razorpay = getRazorpayClient();
      return await razorpay.orders.fetchPayments(orderId);
    } catch (error) {
      const msg = extractErrorMessage(error);
      logger.error(`[Razorpay Standard] Error fetching payments for order ${orderId} from Razorpay:`, error);
      throw AppError.badRequest(`Failed to fetch order payments from Razorpay: ${msg}`);
    }
  },

  /**
   * Verify HMAC SHA256 payment signature from client
   */
  verifyPaymentSignature: (orderId, paymentId, signature) => {
    if (!orderId || !paymentId || !signature) return false;
    if (!env.RAZORPAY_KEY_SECRET) {
      logger.error("[Razorpay Standard] Cannot verify signature: RAZORPAY_KEY_SECRET is missing.");
      return false;
    }
    const body = orderId + "|" + paymentId;
    const expectedSignature = crypto
      .createHmac("sha256", env.RAZORPAY_KEY_SECRET)
      .update(body.toString())
      .digest("hex");
    return expectedSignature === signature;
  },

  /**
   * Standard Razorpay Refund for NGO payment (No Route transfer reversal)
   */
  refundPayment: async (paymentId, totalAmountINR) => {
    if (!paymentId) return null;
    const razorpay = getRazorpayClient();
    try {
      const totalAmountPaise = Math.round(totalAmountINR * 100);
      const refundResult = await razorpay.payments.refund(paymentId, {
        amount: totalAmountPaise,
      });
      logger.info(`[Razorpay Standard] Refunded payment ${paymentId} for ₹${totalAmountINR}`);
      return refundResult;
    } catch (err) {
      const msg = extractErrorMessage(err);
      if (msg.toLowerCase().includes("already refunded") || msg.toLowerCase().includes("processed")) {
        logger.info(`[Razorpay Standard] Payment ${paymentId} already refunded.`);
        return { id: paymentId, status: "already_refunded" };
      }
      logger.error(`[Razorpay Standard] Refund creation error for payment ${paymentId}:`, err);
      throw AppError.internalServerError(`Failed to process Razorpay refund: ${msg}`);
    }
  },
};

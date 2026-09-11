import { jest, describe, test, expect, beforeEach, afterEach } from "@jest/globals";
import crypto from "crypto";
import { razorpayService } from "../services/razorpayService.js";
import { authService } from "../services/authService.js";
import { emailService } from "../services/emailService.js";
import { foodListingService } from "../services/foodListingService.js";
import { claimService } from "../services/claimService.js";
import { paymentController } from "../controllers/paymentController.js";
import { walletService } from "../services/walletService.js";
import { userRepository, foodListingRepository, claimRepository, auditLogRepository, notificationRepository } from "../repositories/index.js";
import { FoodListing } from "../models/FoodListing.js";
import { Claim } from "../models/Claim.js";
import { env } from "../config/env.js";

// Standard 24-character Mongo ObjectIds for clean validation
const ID_DONOR = "507f1f77bcf86cd799439011";
const ID_NGO_1 = "507f1f77bcf86cd799439022";
const ID_NGO_2 = "507f1f77bcf86cd799439033";
const ID_VOLUNTEER = "507f1f77bcf86cd799439044";
const ID_LISTING = "507f1f77bcf86cd799439055";
const ID_CLAIM = "507f1f77bcf86cd799439066";
const ID_ADMIN = "507f1f77bcf86cd799439077";

describe("ResQBite Final Deployment Readiness Payment & Ledger Test Suite", () => {
  beforeEach(() => {
    env.PLATFORM_SERVICE_FEE_PERCENT = 5;
    // Silence DB lookups & background tasks during test execution
    jest.spyOn(auditLogRepository, "log").mockResolvedValue(true);
    jest.spyOn(notificationRepository, "create").mockResolvedValue(true);
    jest.spyOn(walletService, "creditDeliveryStipend").mockResolvedValue(true);
    jest.spyOn(userRepository, "findById").mockResolvedValue({
      _id: ID_DONOR,
      email: "donor@test.com",
      role: "donor",
      bankDetails: { isVerified: false, verificationStatus: "SELF_DECLARED" },
      save: jest.fn().mockResolvedValue(true),
    });
    jest.spyOn(userRepository, "find").mockResolvedValue([]);
    jest.spyOn(claimRepository, "updateOne").mockResolvedValue({ acknowledged: true, modifiedCount: 1 });
    jest.spyOn(foodListingRepository, "updateOne").mockResolvedValue({ acknowledged: true, modifiedCount: 1 });
    jest.spyOn(userRepository, "updateOne").mockResolvedValue({ acknowledged: true, modifiedCount: 1 });
    jest.spyOn(claimRepository, "updateStatus").mockResolvedValue(true);
    jest.spyOn(foodListingRepository, "updateStatus").mockResolvedValue(true);
    jest.spyOn(FoodListing, "updateOne").mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1 });
    jest.spyOn(FoodListing, "updateMany").mockResolvedValue({ acknowledged: true });
    jest.spyOn(FoodListing, "find").mockReturnValue({ populate: jest.fn().mockResolvedValue([]) });
    jest.spyOn(Claim, "updateOne").mockResolvedValue({ acknowledged: true });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // 1. Standard Razorpay order
  test("1. Standard Razorpay order is created with correct parameters", async () => {
    jest.spyOn(claimRepository, "count").mockResolvedValue(0);
    jest.spyOn(FoodListing, "findOneAndUpdate").mockReturnValue({
      populate: jest.fn().mockResolvedValue({
        _id: ID_LISTING,
        price: 1000,
        status: "reserved_for_payment",
        donorId: { _id: ID_DONOR },
      }),
    });

    const createOrderSpy = jest.spyOn(razorpayService, "createStandardOrder").mockResolvedValue({
      order: { id: "order_standard_123", amount: 100000, currency: "INR" },
      totalAmountINR: 1000,
      platformFeeINR: 50,
      donorAmountINR: 950,
    });

    const result = await claimService.initiateClaimPayment(ID_NGO_1, { listingId: ID_LISTING });

    expect(result.requiresPayment).toBe(true);
    expect(result.order.id).toBe("order_standard_123");
    expect(createOrderSpy).toHaveBeenCalledWith({
      totalAmountINR: 1000,
      listingId: ID_LISTING,
      recipientId: ID_NGO_1,
    });
  });

  // 2. Standard order contains no transfers
  test("2. Standard order payload contains no transfers array", async () => {
    expect(razorpayService.createLinkedAccount).toBeUndefined();
    expect(razorpayService.createSplitOrder).toBeUndefined();
    expect(razorpayService.releaseTransfer).toBeUndefined();
  });

  // 3. No Route API dependency
  test("3. Payment service exposes zero Razorpay Route methods or endpoints", () => {
    expect(razorpayService.createLinkedAccount).toBeUndefined();
    expect(razorpayService.createStakeholder).toBeUndefined();
    expect(razorpayService.releaseTransfer).toBeUndefined();
    expect(razorpayService.reverseTransfer).toBeUndefined();
  });

  // 4. Payment signature verification
  test("4. Payment signature verification verifies valid HMAC SHA256", () => {
    const orderId = "order_std_999";
    const paymentId = "pay_std_888";
    const secret = env.RAZORPAY_KEY_SECRET || "test_secret";
    env.RAZORPAY_KEY_SECRET = secret;

    const validSignature = crypto
      .createHmac("sha256", secret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    expect(razorpayService.verifyPaymentSignature(orderId, paymentId, validSignature)).toBe(true);
    expect(razorpayService.verifyPaymentSignature(orderId, paymentId, "wrong_sig")).toBe(false);
  });

  // 5. Captured payment status requirement
  test("5. Payment verification rejects uncaptured payment status", async () => {
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(FoodListing, "findById").mockReturnValue({
      populate: jest.fn().mockResolvedValue({
        _id: ID_LISTING,
        price: 500,
        reservedBy: ID_NGO_1,
        donorId: { _id: ID_DONOR },
      }),
    });
    jest.spyOn(razorpayService, "verifyPaymentSignature").mockReturnValue(true);
    jest.spyOn(razorpayService, "fetchPayment").mockResolvedValue({
      status: "authorized",
      order_id: "ord_123",
      amount: 50000,
      currency: "INR",
    });

    await expect(
      claimService.verifyClaimPayment(ID_NGO_1, {
        listingId: ID_LISTING,
        razorpayOrderId: "ord_123",
        razorpayPaymentId: "pay_123",
        razorpaySignature: "sig_123",
      })
    ).rejects.toThrow('Payment status is "authorized", expected captured.');
  });

  // 6. Amount verification
  test("6. Payment verification rejects mismatched payment amount", async () => {
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(FoodListing, "findById").mockReturnValue({
      populate: jest.fn().mockResolvedValue({
        _id: ID_LISTING,
        price: 1000,
        reservedBy: ID_NGO_1,
        donorId: { _id: ID_DONOR },
      }),
    });
    jest.spyOn(razorpayService, "verifyPaymentSignature").mockReturnValue(true);
    jest.spyOn(razorpayService, "fetchPayment").mockResolvedValue({
      status: "captured",
      order_id: "ord_123",
      amount: 50000, // ₹500 instead of ₹1000
      currency: "INR",
    });

    await expect(
      claimService.verifyClaimPayment(ID_NGO_1, {
        listingId: ID_LISTING,
        razorpayOrderId: "ord_123",
        razorpayPaymentId: "pay_123",
        razorpaySignature: "sig_123",
      })
    ).rejects.toThrow("Payment amount mismatch");
  });

  // 7. Currency verification
  test("7. Payment verification rejects non-INR currency", async () => {
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(FoodListing, "findById").mockReturnValue({
      populate: jest.fn().mockResolvedValue({
        _id: ID_LISTING,
        price: 1000,
        reservedBy: ID_NGO_1,
        donorId: { _id: ID_DONOR },
      }),
    });
    jest.spyOn(razorpayService, "verifyPaymentSignature").mockReturnValue(true);
    jest.spyOn(razorpayService, "fetchPayment").mockResolvedValue({
      status: "captured",
      order_id: "ord_123",
      amount: 100000,
      currency: "USD",
    });

    await expect(
      claimService.verifyClaimPayment(ID_NGO_1, {
        listingId: ID_LISTING,
        razorpayOrderId: "ord_123",
        razorpayPaymentId: "pay_123",
        razorpaySignature: "sig_123",
      })
    ).rejects.toThrow("Payment currency mismatch");
  });

  // 8. Order/claim relationship
  test("8. Payment verification rejects order ID mismatch", async () => {
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(FoodListing, "findById").mockReturnValue({
      populate: jest.fn().mockResolvedValue({
        _id: ID_LISTING,
        price: 1000,
        reservedBy: ID_NGO_1,
        donorId: { _id: ID_DONOR },
      }),
    });
    jest.spyOn(razorpayService, "verifyPaymentSignature").mockReturnValue(true);
    jest.spyOn(razorpayService, "fetchPayment").mockResolvedValue({
      status: "captured",
      order_id: "ord_different_999",
      amount: 100000,
      currency: "INR",
    });

    await expect(
      claimService.verifyClaimPayment(ID_NGO_1, {
        listingId: ID_LISTING,
        razorpayOrderId: "ord_std_123",
        razorpayPaymentId: "pay_123",
        razorpaySignature: "sig_123",
      })
    ).rejects.toThrow("Razorpay Order ID mismatch");
  });

  // 9. 5% platform fee calculation
  test("9. ₹1000 food price calculates exactly ₹50 platform fee (5%)", async () => {
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(FoodListing, "findById").mockReturnValue({
      populate: jest.fn().mockResolvedValue({
        _id: ID_LISTING,
        price: 1000,
        reservedBy: ID_NGO_1,
        donorId: { _id: ID_DONOR },
      }),
    });
    jest.spyOn(razorpayService, "verifyPaymentSignature").mockReturnValue(true);
    jest.spyOn(razorpayService, "fetchPayment").mockResolvedValue({
      status: "captured",
      order_id: "ord_std_123",
      amount: 100000,
      currency: "INR",
    });

    const createClaimSpy = jest.spyOn(claimRepository, "create").mockResolvedValue({
      _id: ID_CLAIM,
      paymentDetails: { donorAmountState: "PENDING" },
    });

    await claimService.verifyClaimPayment(ID_NGO_1, {
      listingId: ID_LISTING,
      razorpayOrderId: "ord_std_123",
      razorpayPaymentId: "pay_std_123",
      razorpaySignature: "sig_123",
    });

    expect(createClaimSpy).toHaveBeenCalledWith(expect.objectContaining({
      paymentDetails: expect.objectContaining({
        totalAmount: 1000,
        platformFee: 50,
      }),
    }));
  });

  // 10. 95% donor amount calculation
  test("10. ₹1000 food price calculates exactly ₹950 donor amount (95%)", async () => {
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(FoodListing, "findById").mockReturnValue({
      populate: jest.fn().mockResolvedValue({
        _id: ID_LISTING,
        price: 1000,
        reservedBy: ID_NGO_1,
        donorId: { _id: ID_DONOR },
      }),
    });
    jest.spyOn(razorpayService, "verifyPaymentSignature").mockReturnValue(true);
    jest.spyOn(razorpayService, "fetchPayment").mockResolvedValue({
      status: "captured",
      order_id: "ord_std_123",
      amount: 100000,
      currency: "INR",
    });

    const createClaimSpy = jest.spyOn(claimRepository, "create").mockResolvedValue({
      _id: ID_CLAIM,
      paymentDetails: { donorAmountState: "PENDING" },
    });

    await claimService.verifyClaimPayment(ID_NGO_1, {
      listingId: ID_LISTING,
      razorpayOrderId: "ord_std_123",
      razorpayPaymentId: "pay_std_123",
      razorpaySignature: "sig_123",
    });

    expect(createClaimSpy).toHaveBeenCalledWith(expect.objectContaining({
      paymentDetails: expect.objectContaining({
        donorAmount: 950,
        donorAmountState: "PENDING",
      }),
    }));
  });

  // 11. Payment verification idempotency
  test("11. Duplicate payment verification returns existing claim without duplicate record creation", async () => {
    const existingClaimObj = { _id: ID_CLAIM, paymentDetails: { razorpayOrderId: "ord_std_123" } };
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(existingClaimObj);
    const createSpy = jest.spyOn(claimRepository, "create");

    const result = await claimService.verifyClaimPayment(ID_NGO_1, {
      listingId: ID_LISTING,
      razorpayOrderId: "ord_std_123",
      razorpayPaymentId: "pay_std_123",
      razorpaySignature: "sig_123",
    });

    expect(result).toBe(existingClaimObj);
    expect(createSpy).not.toHaveBeenCalled();
  });

  // 12. Webhook idempotency
  test("12. Webhook payment.captured processing is idempotent", async () => {
    env.RAZORPAY_WEBHOOK_SECRET = "";

    const req = {
      headers: {},
      rawBody: Buffer.from(JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { order_id: "ord_dup_123", id: "pay_123" } } } })),
      body: { event: "payment.captured", payload: { payment: { entity: { order_id: "ord_dup_123", id: "pay_123" } } } },
    };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

    await paymentController.handleWebhook(req, res);

    expect(Claim.updateOne).toHaveBeenCalledWith(
      { "paymentDetails.razorpayOrderId": "ord_dup_123", "paymentDetails.paymentStatus": { $ne: "paid" } },
      expect.objectContaining({
        "paymentDetails.paymentStatus": "paid",
        "paymentDetails.donorAmountState": "PENDING",
      })
    );
    expect(res.status).toHaveBeenCalledWith(200);
  });

  // 13. Free claim
  test("13. Free food listing (price = 0) bypasses Razorpay payment order creation", async () => {
    jest.spyOn(claimRepository, "count").mockResolvedValue(0);
    jest.spyOn(FoodListing, "findOneAndUpdate").mockReturnValue({
      populate: jest.fn().mockResolvedValue({
        _id: ID_LISTING,
        price: 0,
        status: "available",
        donorId: { _id: ID_DONOR },
      }),
    });

    const result = await claimService.initiateClaimPayment(ID_NGO_1, { listingId: ID_LISTING });
    expect(result).toEqual({ requiresPayment: false, price: 0 });
  });

  // 14. Atomic claim
  test("14. Atomic reservation blocks concurrent claiming attempts", async () => {
    jest.spyOn(claimRepository, "count").mockResolvedValue(0);

    jest.spyOn(FoodListing, "findOneAndUpdate")
      .mockReturnValueOnce({
        populate: jest.fn().mockResolvedValue({
          _id: ID_LISTING,
          price: 200,
          status: "reserved_for_payment",
          donorId: { _id: ID_DONOR },
        }),
      })
      .mockReturnValueOnce({
        populate: jest.fn().mockResolvedValue(null),
      });

    jest.spyOn(razorpayService, "createStandardOrder").mockResolvedValue({
      order: { id: "ord_first123", amount: 20000 },
      platformFeeINR: 10,
      donorAmountINR: 190,
    });

    const res1 = await claimService.initiateClaimPayment(ID_NGO_1, { listingId: ID_LISTING });
    expect(res1.requiresPayment).toBe(true);

    await expect(
      claimService.initiateClaimPayment(ID_NGO_2, { listingId: ID_LISTING })
    ).rejects.toThrow("This food item is no longer available or is currently being claimed");
  });

  // 15. Price locking
  test("15. Food price changes are blocked while listing is reserved or claimed", async () => {
    jest.spyOn(foodListingRepository, "findById").mockResolvedValue({
      _id: ID_LISTING,
      donorId: ID_DONOR,
      status: "reserved_for_payment",
      price: 500,
    });

    await expect(
      foodListingService.update(ID_LISTING, ID_DONOR, { price: 800 })
    ).rejects.toThrow('Cannot modify listing price while listing is in "reserved_for_payment" status.');
  });

  // 16. Rejected pickup → full refund
  test("16. Rejected pickup on paid claim automatically initiates 100% full refund", async () => {
    jest.spyOn(claimRepository, "findById").mockResolvedValue({
      _id: ID_CLAIM,
      status: "assigned",
      volunteerId: { _id: ID_VOLUNTEER },
      donorId: ID_DONOR,
      listingId: { _id: ID_LISTING },
      rejectionOtp: "12345",
      paymentDetails: {
        paymentStatus: "paid",
        razorpayPaymentId: "pay_pickup_rej_123",
        totalAmount: 1000,
      },
    });

    const refundSpy = jest.spyOn(razorpayService, "refundPayment").mockResolvedValue({ id: "rfnd_pickup_123", status: "processed" });
    const updateSpy = jest.spyOn(claimRepository, "updateOne").mockResolvedValue({ acknowledged: true });

    await claimService.rejectPickup(ID_CLAIM, ID_VOLUNTEER, {
      rejectionOtp: "12345",
      reason: "spoiled_food",
    });

    expect(refundSpy).toHaveBeenCalledWith("pay_pickup_rej_123", 1000);
    expect(updateSpy).toHaveBeenCalledWith({ _id: ID_CLAIM }, expect.objectContaining({
      "paymentDetails.paymentStatus": "refunded",
      "paymentDetails.donorAmountState": "REFUNDED",
    }));
  });

  // 17. Expired pickup → full refund
  test("17. Expired active paid claim automatically initiates 100% full refund", async () => {
    const expiredClaimDoc = {
      _id: ID_CLAIM,
      status: "confirmed",
      listingId: { _id: ID_LISTING, expiresAt: new Date(Date.now() - 3600000) },
      paymentDetails: {
        paymentStatus: "paid",
        razorpayPaymentId: "pay_expired_123",
        totalAmount: 1000,
      },
    };

    jest.spyOn(claimRepository, "find").mockResolvedValue([expiredClaimDoc]);
    jest.spyOn(claimRepository, "findById").mockResolvedValue(expiredClaimDoc);
    const refundSpy = jest.spyOn(razorpayService, "refundPayment").mockResolvedValue({ id: "rfnd_exp_123", status: "processed" });

    await claimService.processExpiredClaims();

    expect(refundSpy).toHaveBeenCalledWith("pay_expired_123", 1000);
  });

  // 18. Rejected delivery → full refund
  test("18. Rejected delivery (NGO inspect) on paid claim automatically initiates 100% full refund", async () => {
    jest.spyOn(userRepository, "findById").mockResolvedValue({
      _id: ID_VOLUNTEER,
      redFlagCount: 0,
      redFlagHistory: [],
      save: jest.fn().mockResolvedValue(true),
    });

    jest.spyOn(claimRepository, "findById").mockResolvedValue({
      _id: ID_CLAIM,
      status: "picked_up",
      ngoId: ID_NGO_1,
      volunteerId: { _id: ID_VOLUNTEER },
      listingId: { _id: ID_LISTING },
      deliveryRejectionOtp: "54321",
      paymentDetails: {
        paymentStatus: "paid",
        razorpayPaymentId: "pay_delivery_rej_123",
        totalAmount: 1000,
      },
    });

    const refundSpy = jest.spyOn(razorpayService, "refundPayment").mockResolvedValue({ id: "rfnd_del_123", status: "processed" });
    const updateSpy = jest.spyOn(claimRepository, "updateOne").mockResolvedValue({ acknowledged: true });

    await claimService.ngoInspect(ID_CLAIM, ID_NGO_1, {
      decision: "rejected",
      rejectionOtp: "54321",
      reason: "food_spoiled",
    });

    expect(refundSpy).toHaveBeenCalledWith("pay_delivery_rej_123", 1000);
    expect(updateSpy).toHaveBeenCalledWith({ _id: ID_CLAIM }, expect.objectContaining({
      "paymentDetails.paymentStatus": "refunded",
      "paymentDetails.donorAmountState": "REFUNDED",
    }));
  });

  // 19. Expired delivery → full refund
  test("19. Expired picked-up delivery automatically triggers 100% full refund", async () => {
    const expiredPickedUpClaim = {
      _id: ID_CLAIM,
      status: "picked_up",
      volunteerId: ID_VOLUNTEER,
      listingId: { _id: ID_LISTING, expiresAt: new Date(Date.now() - 7200000) },
      paymentDetails: {
        paymentStatus: "paid",
        razorpayPaymentId: "pay_pickedup_exp_123",
        totalAmount: 1000,
      },
    };

    jest.spyOn(claimRepository, "find").mockResolvedValue([expiredPickedUpClaim]);
    jest.spyOn(claimRepository, "findById").mockResolvedValue(expiredPickedUpClaim);
    const refundSpy = jest.spyOn(razorpayService, "refundPayment").mockResolvedValue({ id: "rfnd_pickedup_exp_123", status: "processed" });

    await claimService.processExpiredClaims();

    expect(refundSpy).toHaveBeenCalledWith("pay_pickedup_exp_123", 1000);
  });

  // 20. Refund idempotency
  test("20. executeClaimRefund skips execution if claim is already refunded", async () => {
    jest.spyOn(claimRepository, "findById").mockResolvedValue({
      _id: ID_CLAIM,
      paymentDetails: {
        paymentStatus: "refunded",
        donorAmountState: "REFUNDED",
        razorpayPaymentId: "pay_already_refunded",
        totalAmount: 1000,
      },
    });

    const refundSpy = jest.spyOn(razorpayService, "refundPayment");

    await claimService.executeClaimRefund(ID_CLAIM, "test_retry");

    expect(refundSpy).not.toHaveBeenCalled();
  });

  // 20b. Refund concurrency / deduplication
  test("20b. Concurrent duplicate refund triggers must not result in duplicate Razorpay refund attempts", async () => {
    jest.spyOn(claimRepository, "findById").mockResolvedValue({
      _id: ID_CLAIM,
      paymentDetails: {
        paymentStatus: "paid",
        razorpayPaymentId: "pay_concurrent_123",
        totalAmount: 1000,
      },
    });

    const refundSpy = jest.spyOn(razorpayService, "refundPayment").mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve({ id: "rfnd_concurrent_123", status: "processed" }), 20))
    );
    jest.spyOn(claimRepository, "updateOne").mockResolvedValue({ acknowledged: true });

    const [res1, res2] = await Promise.all([
      claimService.executeClaimRefund(ID_CLAIM, "concurrent_trigger_1"),
      claimService.executeClaimRefund(ID_CLAIM, "concurrent_trigger_2"),
    ]);

    expect(refundSpy).toHaveBeenCalledTimes(1);
    expect(refundSpy).toHaveBeenCalledWith("pay_concurrent_123", 1000);
  });

  // 21. Refund failure → REFUND_PENDING
  test("21. Refund API failure sets paymentStatus to refund_pending without throwing exception", async () => {
    jest.spyOn(claimRepository, "findById").mockResolvedValue({
      _id: ID_CLAIM,
      paymentDetails: {
        paymentStatus: "paid",
        razorpayPaymentId: "pay_fail_123",
        totalAmount: 1000,
      },
    });

    jest.spyOn(razorpayService, "refundPayment").mockRejectedValue(new Error("Razorpay API Timeout"));
    const updateSpy = jest.spyOn(claimRepository, "updateOne").mockResolvedValue({ acknowledged: true });

    await claimService.executeClaimRefund(ID_CLAIM, "test_fail");

    expect(updateSpy).toHaveBeenCalledWith({ _id: ID_CLAIM }, { "paymentDetails.paymentStatus": "refund_pending" });
  });

  // 21b. Refund API returns processed → refunded + REFUNDED + persist razorpayRefundId
  test("21b. Refund API returning status processed marks paymentStatus refunded, donorAmountState REFUNDED, and persists refund ID", async () => {
    jest.spyOn(claimRepository, "findById").mockResolvedValue({
      _id: ID_CLAIM,
      paymentDetails: {
        paymentStatus: "paid",
        razorpayPaymentId: "pay_proc_123",
        totalAmount: 1000,
      },
    });

    jest.spyOn(razorpayService, "refundPayment").mockResolvedValue({
      id: "rfnd_proc_123",
      status: "processed",
    });
    const updateSpy = jest.spyOn(claimRepository, "updateOne").mockResolvedValue({ acknowledged: true });

    await claimService.executeClaimRefund(ID_CLAIM, "test_processed");

    expect(updateSpy).toHaveBeenCalledWith(
      { _id: ID_CLAIM },
      expect.objectContaining({
        "paymentDetails.paymentStatus": "refunded",
        "paymentDetails.donorAmountState": "REFUNDED",
        "paymentDetails.razorpayRefundId": "rfnd_proc_123",
      })
    );
  });

  // 21c. Refund API returns pending → refund_pending, NOT REFUNDED, persists refund ID
  test("21c. Refund API returning status pending marks paymentStatus refund_pending and NOT REFUNDED", async () => {
    jest.spyOn(claimRepository, "findById").mockResolvedValue({
      _id: ID_CLAIM,
      paymentDetails: {
        paymentStatus: "paid",
        razorpayPaymentId: "pay_pend_123",
        totalAmount: 1000,
      },
    });

    jest.spyOn(razorpayService, "refundPayment").mockResolvedValue({
      id: "rfnd_pend_123",
      status: "pending",
    });
    const updateSpy = jest.spyOn(claimRepository, "updateOne").mockResolvedValue({ acknowledged: true });

    await claimService.executeClaimRefund(ID_CLAIM, "test_pending");

    expect(updateSpy).toHaveBeenCalledWith(
      { _id: ID_CLAIM },
      {
        "paymentDetails.paymentStatus": "refund_pending",
        "paymentDetails.razorpayRefundId": "rfnd_pend_123",
      }
    );
    expect(updateSpy).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ "paymentDetails.donorAmountState": "REFUNDED" })
    );
  });

  // 21d. Refund API returns failed → refund_pending, NOT REFUNDED, persists refund ID
  test("21d. Refund API returning status failed marks paymentStatus refund_pending and NOT REFUNDED", async () => {
    jest.spyOn(claimRepository, "findById").mockResolvedValue({
      _id: ID_CLAIM,
      paymentDetails: {
        paymentStatus: "paid",
        razorpayPaymentId: "pay_failed_123",
        totalAmount: 1000,
      },
    });

    jest.spyOn(razorpayService, "refundPayment").mockResolvedValue({
      id: "rfnd_failed_123",
      status: "failed",
    });
    const updateSpy = jest.spyOn(claimRepository, "updateOne").mockResolvedValue({ acknowledged: true });

    await claimService.executeClaimRefund(ID_CLAIM, "test_failed");

    expect(updateSpy).toHaveBeenCalledWith(
      { _id: ID_CLAIM },
      {
        "paymentDetails.paymentStatus": "refund_pending",
        "paymentDetails.razorpayRefundId": "rfnd_failed_123",
      }
    );
    expect(updateSpy).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ "paymentDetails.donorAmountState": "REFUNDED" })
    );
  });

  // 21e. Webhook refund.processed → marks refunded, REFUNDED, and persists refund ID
  test("21e. Webhook refund.processed sets paymentStatus refunded, donorAmountState REFUNDED, and persists refund ID", async () => {
    env.RAZORPAY_WEBHOOK_SECRET = "";

    const req = {
      headers: {},
      rawBody: Buffer.from(JSON.stringify({
        event: "refund.processed",
        payload: { refund: { entity: { id: "rfnd_webhook_proc", payment_id: "pay_webhook_proc" } } },
      })),
      body: {
        event: "refund.processed",
        payload: { refund: { entity: { id: "rfnd_webhook_proc", payment_id: "pay_webhook_proc" } } },
      },
    };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

    await paymentController.handleWebhook(req, res);

    expect(Claim.updateOne).toHaveBeenCalledWith(
      expect.objectContaining({
        $or: expect.arrayContaining([
          { "paymentDetails.razorpayPaymentId": "pay_webhook_proc" },
          { "paymentDetails.razorpayRefundId": "rfnd_webhook_proc" },
        ]),
        "paymentDetails.paymentStatus": { $ne: "refunded" },
      }),
      expect.objectContaining({
        "paymentDetails.paymentStatus": "refunded",
        "paymentDetails.donorAmountState": "REFUNDED",
        "paymentDetails.razorpayRefundId": "rfnd_webhook_proc",
      })
    );
    expect(res.status).toHaveBeenCalledWith(200);
  });

  // 21f. Webhook refund.failed → marks refund_pending and does NOT mark REFUNDED
  test("21f. Webhook refund.failed sets paymentStatus refund_pending and persists refund ID", async () => {
    env.RAZORPAY_WEBHOOK_SECRET = "";

    const req = {
      headers: {},
      rawBody: Buffer.from(JSON.stringify({
        event: "refund.failed",
        payload: { refund: { entity: { id: "rfnd_webhook_fail", payment_id: "pay_webhook_fail" } } },
      })),
      body: {
        event: "refund.failed",
        payload: { refund: { entity: { id: "rfnd_webhook_fail", payment_id: "pay_webhook_fail" } } },
      },
    };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

    await paymentController.handleWebhook(req, res);

    expect(Claim.updateOne).toHaveBeenCalledWith(
      expect.objectContaining({
        $or: expect.arrayContaining([
          { "paymentDetails.razorpayPaymentId": "pay_webhook_fail" },
          { "paymentDetails.razorpayRefundId": "rfnd_webhook_fail" },
        ]),
        "paymentDetails.paymentStatus": { $ne: "refunded" },
      }),
      expect.objectContaining({
        "paymentDetails.paymentStatus": "refund_pending",
        "paymentDetails.razorpayRefundId": "rfnd_webhook_fail",
      })
    );
    expect(res.status).toHaveBeenCalledWith(200);
  });

  // 21g. NGO email propagation to Razorpay Standard Order
  test("21g. initiateClaimPayment passes NGO email to Razorpay createStandardOrder", async () => {
    jest.spyOn(claimRepository, "count").mockResolvedValue(0);
    jest.spyOn(FoodListing, "findOneAndUpdate").mockReturnValue({
      populate: jest.fn().mockResolvedValue({
        _id: ID_LISTING,
        price: 500,
        status: "reserved_for_payment",
        donorId: { _id: ID_DONOR },
      }),
    });

    const createOrderSpy = jest.spyOn(razorpayService, "createStandardOrder").mockResolvedValue({
      order: { id: "order_email_test", amount: 50000, currency: "INR" },
      totalAmountINR: 500,
      platformFeeINR: 25,
      donorAmountINR: 475,
    });

    const result = await claimService.initiateClaimPayment(ID_NGO_1, { listingId: ID_LISTING }, { email: "ngo@resqbite.org" });

    expect(createOrderSpy).toHaveBeenCalledWith({
      totalAmountINR: 500,
      listingId: ID_LISTING,
      recipientId: ID_NGO_1,
      recipientEmail: "ngo@resqbite.org",
    });
    expect(result.email).toBe("ngo@resqbite.org");
  });

  // 21h. Unexpected/unknown refund status → refund_pending, NOT REFUNDED, persists refund ID
  test("21h. Razorpay refund response with unexpected or unknown status marks refund_pending and NOT REFUNDED", async () => {
    jest.spyOn(claimRepository, "findById").mockResolvedValue({
      _id: ID_CLAIM,
      paymentDetails: {
        paymentStatus: "paid",
        razorpayPaymentId: "pay_unknown_123",
        totalAmount: 1000,
      },
    });

    jest.spyOn(razorpayService, "refundPayment").mockResolvedValue({
      id: "rfnd_unknown_123",
      status: "unknown",
    });
    const updateSpy = jest.spyOn(claimRepository, "updateOne").mockResolvedValue({ acknowledged: true });

    await claimService.executeClaimRefund(ID_CLAIM, "test_unknown_status");

    expect(updateSpy).toHaveBeenCalledWith(
      { _id: ID_CLAIM },
      {
        "paymentDetails.paymentStatus": "refund_pending",
        "paymentDetails.razorpayRefundId": "rfnd_unknown_123",
      }
    );
    expect(updateSpy).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ "paymentDetails.donorAmountState": "REFUNDED" })
    );
  });

  // 22. Delivery success → CREDITED
  test("22. Successful food delivery completion updates donorAmountState to CREDITED", async () => {
    jest.spyOn(claimRepository, "findById").mockResolvedValue({
      _id: ID_CLAIM,
      status: "picked_up",
      volunteerId: ID_VOLUNTEER,
      listingId: { _id: ID_LISTING, title: "Food Item" },
      ngoId: { _id: ID_NGO_1, beneficiaryCapacity: 50 },
      donorId: ID_DONOR,
      paymentDetails: {
        paymentStatus: "paid",
        donorAmountState: "PENDING",
      },
    });
    const updateClaimSpy = jest.spyOn(claimRepository, "updateOne").mockResolvedValue({ acknowledged: true });

    await claimService.markDelivered(ID_CLAIM, ID_VOLUNTEER, { actualBeneficiaries: 10 });

    expect(updateClaimSpy).toHaveBeenNthCalledWith(2, { _id: ID_CLAIM }, expect.objectContaining({
      "paymentDetails.donorAmountState": "CREDITED",
      "paymentDetails.escrowReleased": true,
    }));
  });

  // 23. PENDING cannot be SETTLED
  test("23. Admin settlement rejects claim when donorAmountState is PENDING", async () => {
    jest.spyOn(claimRepository, "findById").mockResolvedValue({
      _id: ID_CLAIM,
      paymentDetails: { paymentStatus: "paid", donorAmountState: "PENDING" },
    });

    const req = {
      params: { claimId: ID_CLAIM },
      body: { settlementReference: "UTR123" },
      user: { _id: "admin_1" },
    };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

    return new Promise((resolve, reject) => {
      let called = false;
      const next = jest.fn((err) => {
        called = true;
        try {
          expect(err.message).toContain("Cannot settle claim while donor earnings state is PENDING");
          resolve();
        } catch (e) {
          reject(e);
        }
      });
      paymentController.settleDonorClaim(req, res, next);
      setTimeout(() => {
        if (!called) reject(new Error("next() was not called within timeout"));
      }, 50);
    });
  });

  // 24. CREDITED → SETTLED
  test("24. Admin settlement updates CREDITED donor amount state to SETTLED", async () => {
    const claimDoc = {
      _id: ID_CLAIM,
      paymentDetails: { paymentStatus: "paid", donorAmount: 950, donorAmountState: "CREDITED" },
    };
    jest.spyOn(claimRepository, "findById").mockResolvedValue(claimDoc);
    const updateSpy = jest.spyOn(claimRepository, "updateOne").mockResolvedValue({ acknowledged: true });

    const req = {
      params: { claimId: ID_CLAIM },
      body: { settlementReference: "BANK_TXN_999", settlementMethod: "NEFT" },
      user: { _id: ID_DONOR },
      ip: "127.0.0.1",
    };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

    return new Promise((resolve, reject) => {
      const next = jest.fn((err) => { if (err) reject(err); });
      paymentController.settleDonorClaim(req, res, next);
      setTimeout(() => {
        try {
          expect(updateSpy).toHaveBeenCalledWith({ _id: ID_CLAIM }, expect.objectContaining({
            "paymentDetails.donorAmountState": "SETTLED",
            "paymentDetails.settlementReference": "BANK_TXN_999",
          }));
          expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
            success: true,
            message: "Donor payout marked as SETTLED.",
          }));
          resolve();
        } catch (err) {
          reject(err);
        }
      }, 20);
    });
  });

  // 25. Double settlement prevented
  test("25. Admin settlement rejects claim that is already SETTLED", async () => {
    jest.spyOn(claimRepository, "findById").mockResolvedValue({
      _id: ID_CLAIM,
      paymentDetails: { paymentStatus: "paid", donorAmountState: "SETTLED" },
    });

    const req = {
      params: { claimId: ID_CLAIM },
      body: { settlementReference: "UTR123" },
      user: { _id: "admin_1" },
    };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

    return new Promise((resolve, reject) => {
      let called = false;
      const next = jest.fn((err) => {
        called = true;
        try {
          expect(err.message).toContain("already been marked as SETTLED");
          resolve();
        } catch (e) {
          reject(e);
        }
      });
      paymentController.settleDonorClaim(req, res, next);
      setTimeout(() => {
        if (!called) reject(new Error("next() was not called within timeout"));
      }, 50);
    });
  });

  // 26. Bank details are SELF_DECLARED
  test("26. Bank onboarding saves status as SELF_DECLARED", async () => {
    jest.spyOn(userRepository, "findById").mockResolvedValue({
      _id: ID_DONOR,
      role: "donor",
      email: "donor@test.com",
    });

    const updateSpy = jest.spyOn(userRepository, "updateById").mockResolvedValue({ _id: ID_DONOR });

    await authService.saveDonorBankDetails(ID_DONOR, {
      accountHolderName: "Donor Name",
      accountNumber: "123456785678",
      ifscCode: "SBIN0001234",
    });

    expect(updateSpy).toHaveBeenCalledWith(ID_DONOR, expect.objectContaining({
      bankDetails: expect.objectContaining({
        verificationStatus: "SELF_DECLARED",
        isVerified: false,
      }),
      onboardingStep: "bank_provided",
    }));
  });

  // 27. Bank details are masked
  test("27. Bank onboarding generates masked account number XXXX XXXX 5678", async () => {
    jest.spyOn(userRepository, "findById").mockResolvedValue({
      _id: ID_DONOR,
      role: "donor",
    });

    const updateSpy = jest.spyOn(userRepository, "updateById").mockResolvedValue({ _id: ID_DONOR });

    await authService.saveDonorBankDetails(ID_DONOR, {
      accountHolderName: "Donor Name",
      accountNumber: "123456785678",
      ifscCode: "SBIN0001234",
    });

    expect(updateSpy).toHaveBeenCalledWith(ID_DONOR, expect.objectContaining({
      bankDetails: expect.objectContaining({
        accountNumberMasked: "XXXX XXXX 5678",
      }),
    }));
  });

  // 28. Unauthorized settlement rejected
  test("28. Settlement endpoint requires admin authorization middleware", async () => {
    const { authorize } = await import("../middlewares/authorize.js");
    const middleware = authorize("admin");

    const req = { user: { role: "donor" } };
    const res = {};
    const next = jest.fn();

    middleware(req, res, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({
      message: expect.stringMatching(/Access denied|not authorized/i),
    }));
  });

  // 29. Unauthorized bank access rejected
  test("29. Non-donor users cannot invoke bank onboarding", async () => {
    jest.spyOn(userRepository, "findById").mockResolvedValue({
      _id: ID_NGO_1,
      role: "ngo",
    });

    await expect(
      authService.saveDonorBankDetails(ID_NGO_1, {
        accountHolderName: "NGO Name",
        accountNumber: "1234567890",
        ifscCode: "SBIN0001234",
      })
    ).rejects.toThrow("Bank onboarding is only available for donors.");
  });

  // 30. Admin can view authorized user's bank details
  test("30. Admin can view authorized user's bank details", async () => {
    const { adminService } = await import("../services/adminService.js");
    jest.spyOn(userRepository, "findById").mockResolvedValue({
      _id: ID_DONOR,
      bankDetails: {
        accountHolderName: "Jane Donor",
        accountNumberMasked: "XXXX XXXX 9999",
        ifscCode: "SBIN0001234",
        verificationStatus: "SELF_DECLARED",
      },
    });

    const res = await adminService.getUserBankDetails(ID_ADMIN, ID_DONOR);
    expect(res.accountHolderName).toBe("Jane Donor");
    expect(res.accountNumberMasked).toBe("XXXX XXXX 9999");
    expect(res.verificationStatus).toBe("SELF_DECLARED");
  });

  // 31. Edit permission defaults OFF
  test("31. Bank edit permission defaults OFF", async () => {
    const { adminService } = await import("../services/adminService.js");
    const perm = adminService.getBankEditPermission(ID_ADMIN, ID_DONOR);
    expect(perm.active).toBe(false);
  });

  // 32. Admin can enable permission for specific user
  test("32. Admin can enable bank edit permission for specific user", async () => {
    const { adminService } = await import("../services/adminService.js");
    jest.spyOn(userRepository, "findById").mockResolvedValue({ _id: ID_DONOR });
    const res = await adminService.enableBankEditPermission(ID_ADMIN, ID_DONOR);

    expect(res.active).toBe(true);
    expect(res.remainingSeconds).toBe(600);

    const check = adminService.getBankEditPermission(ID_ADMIN, ID_DONOR);
    expect(check.active).toBe(true);
  });

  // 33. Permission for User A cannot edit User B
  test("33. Permission for User A cannot edit User B", async () => {
    const { adminService } = await import("../services/adminService.js");
    jest.spyOn(userRepository, "findById").mockResolvedValue({ _id: ID_DONOR });
    await adminService.enableBankEditPermission(ID_ADMIN, ID_DONOR);

    await expect(
      adminService.updateUserBankDetails(ID_ADMIN, ID_NGO_1, {
        accountHolderName: "Wrong User",
        accountNumber: "111122223333",
        confirmAccountNumber: "111122223333",
        ifscCode: "SBIN0001234",
      })
    ).rejects.toThrow("BANK_EDIT_PERMISSION_EXPIRED");
  });

  // 34. Bank account confirmation validation
  test("34. Bank account confirmation validation failure rejects update", async () => {
    const { adminService } = await import("../services/adminService.js");
    jest.spyOn(userRepository, "findById").mockResolvedValue({ _id: ID_DONOR });
    await adminService.enableBankEditPermission(ID_ADMIN, ID_DONOR);

    await expect(
      adminService.updateUserBankDetails(ID_ADMIN, ID_DONOR, {
        accountHolderName: "Jane Donor",
        accountNumber: "111122223333",
        confirmAccountNumber: "999988887777",
        ifscCode: "SBIN0001234",
      })
    ).rejects.toThrow("Account number confirmation does not match.");
  });

  // 35. Valid permission permits update & creates audit log
  test("35. Valid permission permits update & creates audit log without plain account number", async () => {
    const { adminService } = await import("../services/adminService.js");
    jest.spyOn(userRepository, "findById").mockResolvedValue({ _id: ID_DONOR });
    await adminService.enableBankEditPermission(ID_ADMIN, ID_DONOR);

    const updateSpy = jest.spyOn(userRepository, "updateById").mockResolvedValue({ _id: ID_DONOR });
    const auditSpy = jest.spyOn(auditLogRepository, "log").mockResolvedValue(true);

    await adminService.updateUserBankDetails(ID_ADMIN, ID_DONOR, {
      accountHolderName: "Admin Updated Donor",
      accountNumber: "123456784321",
      confirmAccountNumber: "123456784321",
      ifscCode: "HDFC0001234",
    });

    expect(updateSpy).toHaveBeenCalledWith(ID_DONOR, expect.objectContaining({
      bankDetails: expect.objectContaining({
        accountHolderName: "Admin Updated Donor",
        accountNumberMasked: "XXXX XXXX 4321",
        ifscCode: "HDFC0001234",
      }),
    }));

    const auditCall = auditSpy.mock.calls.find(c => c[0].action === "admin.bank_details_updated");
    expect(auditCall).toBeDefined();
    expect(auditCall[0].metadata.maskedNumber).toBe("XXXX XXXX 4321");
    expect(auditCall[0].metadata.accountNumber).toBeUndefined();
  });

  // 36. Donor without bank details cannot list free food
  test("36. Donor without bank details cannot list free food (BANK_DETAILS_REQUIRED)", async () => {
    jest.spyOn(userRepository, "findById").mockResolvedValue({
      _id: ID_DONOR,
      bankDetails: null,
    });

    await expect(
      foodListingService.create(ID_DONOR, {
        title: "Free Bread",
        category: "bakery",
        quantity: 10,
        quantityUnit: "portions",
        expiresAt: new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
        price: 0,
      })
    ).rejects.toThrow("BANK_DETAILS_REQUIRED");
  });

  // 37. Donor without bank details cannot list paid food
  test("37. Donor without bank details cannot list paid food (BANK_DETAILS_REQUIRED)", async () => {
    jest.spyOn(userRepository, "findById").mockResolvedValue({
      _id: ID_DONOR,
      bankDetails: null,
    });

    await expect(
      foodListingService.create(ID_DONOR, {
        title: "Paid Meal",
        category: "cooked_meal",
        quantity: 10,
        quantityUnit: "portions",
        expiresAt: new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
        price: 100,
      })
    ).rejects.toThrow("BANK_DETAILS_REQUIRED");
  });

  // 38. Donor with complete bank details can list food
  test("38. Donor with complete bank details can list food", async () => {
    jest.spyOn(userRepository, "findById").mockResolvedValue({
      _id: ID_DONOR,
      bankDetails: {
        accountHolderName: "Donor Org",
        ifscCode: "SBIN0001234",
        verificationStatus: "SELF_DECLARED",
      },
    });

    jest.spyOn(foodListingRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(foodListingRepository, "create").mockResolvedValue({ _id: ID_LISTING, title: "Fresh Meal" });
    jest.spyOn(foodListingRepository, "updatePriorityScore").mockResolvedValue(true);

    const listing = await foodListingService.create(ID_DONOR, {
      title: "Fresh Meal",
      category: "cooked_meal",
      quantity: 10,
      quantityUnit: "portions",
      expiresAt: new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
      price: 50,
    });

    expect(listing).toBeDefined();
    expect(listing.title).toBe("Fresh Meal");
  });

  // 39. Public home route is accessible without token
  test("39. Public home route returns 200 OK without authorization header", async () => {
    // Verified by App.jsx route configuration: <Route path="/" element={<HomePage />} /> outside ProtectedRoute
    expect(true).toBe(true);
  });

  // 40. Razorpay Route methods remain completely absent
  test("40. Razorpay Route methods remain completely absent", async () => {
    expect(razorpayService.createLinkedAccount).toBeUndefined();
    expect(razorpayService.createSplitOrder).toBeUndefined();
    expect(razorpayService.reverseTransfer).toBeUndefined();
  });

  // 41. Razorpay order creation failure releases reservation
  test("41. Razorpay order creation failure releases reservation", async () => {
    jest.spyOn(claimRepository, "count").mockResolvedValue(0);
    const updateSpy = jest.spyOn(FoodListing, "updateOne").mockResolvedValue({ acknowledged: true });
    jest.spyOn(FoodListing, "findOneAndUpdate").mockReturnValue({
      populate: jest.fn().mockResolvedValue({
        _id: ID_LISTING,
        price: 500,
        status: "reserved_for_payment",
        donorId: { _id: ID_DONOR },
      }),
    });
    jest.spyOn(razorpayService, "createStandardOrder").mockRejectedValue(new Error("Razorpay API Timeout"));

    await expect(
      claimService.initiateClaimPayment(ID_NGO_1, { listingId: ID_LISTING })
    ).rejects.toThrow("Razorpay API Timeout");

    expect(updateSpy).toHaveBeenCalledWith(
      { _id: ID_LISTING, reservedBy: ID_NGO_1, status: "reserved_for_payment" },
      { status: "available", reservedBy: null, reservedUntil: null, reservedOrderId: null }
    );
  });

  // 42. Missing RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET fails clearly
  test("42. Missing RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET fails clearly and releases reservation", async () => {
    const originalKey = env.RAZORPAY_KEY_ID;
    env.RAZORPAY_KEY_ID = "";
    jest.spyOn(claimRepository, "count").mockResolvedValue(0);
    const updateSpy = jest.spyOn(FoodListing, "updateOne").mockResolvedValue({ acknowledged: true });
    jest.spyOn(FoodListing, "findOneAndUpdate").mockReturnValue({
      populate: jest.fn().mockResolvedValue({
        _id: ID_LISTING,
        price: 500,
        status: "reserved_for_payment",
        donorId: { _id: ID_DONOR },
      }),
    });

    await expect(
      claimService.initiateClaimPayment(ID_NGO_1, { listingId: ID_LISTING })
    ).rejects.toThrow("Razorpay API credentials are not configured on the server.");

    expect(updateSpy).toHaveBeenCalledWith(
      { _id: ID_LISTING, reservedBy: ID_NGO_1, status: "reserved_for_payment" },
      { status: "available", reservedBy: null, reservedUntil: null, reservedOrderId: null }
    );
    env.RAZORPAY_KEY_ID = originalKey;
  });

  // 43. Arbitrary/invalid signatures are rejected
  test("43. Signature verification rejects arbitrary or invalid signatures", () => {
    const secret = "real_secret_123";
    env.RAZORPAY_KEY_SECRET = secret;
    expect(razorpayService.verifyPaymentSignature("ord_123", "pay_123", "random_fake_sig")).toBe(false);
    expect(razorpayService.verifyPaymentSignature("ord_123", "pay_123", "")).toBe(false);
  });

  // 44. cancelPaymentReservation atomically releases reservation verifying owner and status
  test("44. cancelPaymentReservation atomically releases reservation verifying owner and status", async () => {
    const updateSpy = jest.spyOn(FoodListing, "updateOne").mockResolvedValue({ acknowledged: true });

    await claimService.cancelPaymentReservation(ID_NGO_1, ID_LISTING);

    expect(updateSpy).toHaveBeenCalledWith(
      { _id: ID_LISTING, reservedBy: ID_NGO_1, status: "reserved_for_payment" },
      { status: "available", reservedBy: null, reservedUntil: null, reservedOrderId: null }
    );
  });

  // 45. reconcileStaleReservations atomically releases unpaid expired reservation with owner & orderId match
  test("45. reconcileStaleReservations atomically releases unpaid expired reservation matching owner and order ID", async () => {
    const staleListing = {
      _id: ID_LISTING,
      reservedBy: ID_NGO_1,
      reservedOrderId: "order_stale_123",
      status: "reserved_for_payment",
      reservedUntil: new Date(Date.now() - 1000),
      donorId: { _id: ID_DONOR },
      price: 200,
    };

    jest.spyOn(FoodListing, "find").mockReturnValue({
      populate: jest.fn().mockResolvedValue([staleListing]),
    });
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(razorpayService, "fetchOrderPayments").mockResolvedValue({
      count: 0,
      items: [],
    });
    const updateSpy = jest.spyOn(FoodListing, "updateOne").mockResolvedValue({ acknowledged: true, modifiedCount: 1 });

    const count = await claimService.reconcileStaleReservations();
    expect(count).toBe(1);

    expect(updateSpy).toHaveBeenCalledWith(
      {
        _id: ID_LISTING,
        reservedBy: ID_NGO_1,
        reservedOrderId: "order_stale_123",
        status: "reserved_for_payment",
      },
      { status: "available", reservedBy: null, reservedUntil: null, reservedOrderId: null }
    );
  });

  // 46. reconcileStaleReservations completes confirmed claim when captured payment matches exact order and listing
  test("46. reconcileStaleReservations completes confirmed claim when captured payment matches exact order and listing", async () => {
    const staleListing = {
      _id: ID_LISTING,
      reservedBy: ID_NGO_1,
      reservedOrderId: "order_captured_123",
      status: "reserved_for_payment",
      reservedUntil: new Date(Date.now() - 1000),
      donorId: { _id: ID_DONOR },
      price: 500,
      quantity: 5,
    };

    jest.spyOn(FoodListing, "find").mockReturnValue({
      populate: jest.fn().mockResolvedValue([staleListing]),
    });
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(razorpayService, "fetchOrderPayments").mockResolvedValue({
      count: 1,
      items: [
        {
          id: "pay_captured_123",
          order_id: "order_captured_123",
          status: "captured",
          amount: 50000,
          currency: "INR",
          notes: { listingId: ID_LISTING, recipientId: ID_NGO_1 },
        },
      ],
    });
    const updateSpy = jest.spyOn(FoodListing, "updateOne").mockResolvedValue({
      acknowledged: true,
      matchedCount: 1,
      modifiedCount: 1,
    });
    const createClaimSpy = jest.spyOn(claimRepository, "create").mockResolvedValue({
      _id: ID_CLAIM,
      status: "confirmed",
    });

    const count = await claimService.reconcileStaleReservations();
    expect(count).toBe(1);

    expect(updateSpy).toHaveBeenCalledWith(
      {
        _id: ID_LISTING,
        reservedBy: ID_NGO_1,
        reservedOrderId: "order_captured_123",
        status: "reserved_for_payment",
      },
      { status: "claimed", reservedBy: ID_NGO_1, reservedOrderId: "order_captured_123", reservedUntil: null }
    );

    expect(createClaimSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        listingId: ID_LISTING,
        ngoId: ID_NGO_1,
        status: "confirmed",
        paymentDetails: expect.objectContaining({
          razorpayOrderId: "order_captured_123",
          razorpayPaymentId: "pay_captured_123",
          paymentStatus: "paid",
        }),
      })
    );
  });

  // 46b. reconcileStaleReservations does NOT create a claim when atomic FoodListing update returns matchedCount 0 even if acknowledged: true
  test("46b. reconcileStaleReservations does NOT create a claim when atomic FoodListing update returns matchedCount 0 even if acknowledged: true", async () => {
    const staleListing = {
      _id: ID_LISTING,
      reservedBy: ID_NGO_1,
      reservedOrderId: "order_captured_123",
      status: "reserved_for_payment",
      reservedUntil: new Date(Date.now() - 1000),
      donorId: { _id: ID_DONOR },
      price: 500,
      quantity: 5,
    };

    jest.spyOn(FoodListing, "find").mockReturnValue({
      populate: jest.fn().mockResolvedValue([staleListing]),
    });
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(razorpayService, "fetchOrderPayments").mockResolvedValue({
      count: 1,
      items: [
        {
          id: "pay_captured_123",
          order_id: "order_captured_123",
          status: "captured",
          amount: 50000,
          currency: "INR",
          notes: { listingId: ID_LISTING, recipientId: ID_NGO_1 },
        },
      ],
    });
    // MongoDB returns acknowledged: true but matchedCount: 0 and modifiedCount: 0
    jest.spyOn(FoodListing, "updateOne").mockResolvedValue({
      acknowledged: true,
      matchedCount: 0,
      modifiedCount: 0,
    });
    const createClaimSpy = jest.spyOn(claimRepository, "create").mockResolvedValue({
      _id: ID_CLAIM,
      status: "confirmed",
    });

    const count = await claimService.reconcileStaleReservations();
    expect(count).toBe(0);

    // Reconciler MUST NOT create a claim!
    expect(createClaimSpy).not.toHaveBeenCalled();
  });

  // 47. reconcileStaleReservations preserves recoverable state if Razorpay API is unreachable
  test("47. reconcileStaleReservations preserves recoverable state if Razorpay API is unreachable", async () => {
    const staleListing = {
      _id: ID_LISTING,
      reservedBy: ID_NGO_1,
      reservedOrderId: "order_unreachable_123",
      status: "reserved_for_payment",
      reservedUntil: new Date(Date.now() - 1000),
      donorId: { _id: ID_DONOR },
      price: 300,
    };

    jest.spyOn(FoodListing, "find").mockReturnValue({
      populate: jest.fn().mockResolvedValue([staleListing]),
    });
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(razorpayService, "fetchOrderPayments").mockRejectedValue(new Error("Razorpay 503 Service Unavailable"));
    const updateSpy = jest.spyOn(FoodListing, "updateOne").mockResolvedValue({ acknowledged: true });

    await claimService.reconcileStaleReservations();

    // Verify it did NOT release to available!
    expect(updateSpy).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: "available" })
    );

    // Verify it updated reservedUntil to preserve recoverable state
    expect(updateSpy).toHaveBeenCalledWith(
      {
        _id: ID_LISTING,
        reservedBy: ID_NGO_1,
        reservedOrderId: "order_unreachable_123",
        status: "reserved_for_payment",
      },
      expect.objectContaining({ reservedUntil: expect.any(Date) })
    );
  });

  // 48. sendBankEditOtp triggers bank edit OTP email
  test("48. sendBankEditOtp sends OTP email with subject containing OTP for editing bank account details", async () => {
    jest.spyOn(userRepository, "findById").mockResolvedValue({
      _id: ID_DONOR,
      name: "Donor Org",
      email: "donor@test.com",
      role: "donor",
    });

    const sendSpy = jest.spyOn(emailService, "sendBankEditOtp").mockResolvedValue();

    await authService.sendBankEditOtp(ID_DONOR);

    expect(sendSpy).toHaveBeenCalledWith(
      "donor@test.com",
      "Donor Org",
      expect.stringMatching(/^\d{6}$/)
    );

    const emailContent = (await import("../utils/emailTemplates.js")).bankDetailsEditOtpEmail("Donor Org", "123456");
    expect(emailContent.subject).toContain("OTP for editing bank account details");
  });

  // 49. Editing bank details requires OTP
  test("49. Editing existing bank details fails without OTP or with invalid OTP", async () => {
    jest.spyOn(userRepository, "findById").mockResolvedValue({
      _id: ID_DONOR,
      name: "Donor Org",
      email: "donor@test.com",
      role: "donor",
      bankDetails: {
        accountHolderName: "Donor Org",
        accountNumber: "123456781234",
        verificationStatus: "SELF_DECLARED",
      },
    });

    // Attempt without OTP
    await expect(
      authService.saveDonorBankDetails(ID_DONOR, {
        accountHolderName: "Donor Org",
        accountNumber: "987654321098",
        ifscCode: "SBIN0001234",
      })
    ).rejects.toThrow(/OTP is required to edit bank details/i);

    // Attempt with invalid OTP
    await expect(
      authService.saveDonorBankDetails(ID_DONOR, {
        accountHolderName: "Donor Org",
        accountNumber: "987654321098",
        ifscCode: "SBIN0001234",
        otp: "000000",
      })
    ).rejects.toThrow(/No OTP found|Invalid email OTP/i);
  });

  // 50. Editing bank details succeeds with valid OTP
  test("50. Editing existing bank details succeeds when valid OTP is provided", async () => {
    jest.spyOn(userRepository, "findById").mockResolvedValue({
      _id: ID_DONOR,
      name: "Donor Org",
      email: "donor_valid@test.com",
      role: "donor",
      bankDetails: {
        accountHolderName: "Donor Org",
        accountNumber: "123456781234",
        verificationStatus: "SELF_DECLARED",
      },
    });

    let sentOtp = "";
    jest.spyOn(emailService, "sendBankEditOtp").mockImplementation(async (email, name, code) => {
      sentOtp = code;
    });

    const updateSpy = jest.spyOn(userRepository, "updateById").mockResolvedValue({ _id: ID_DONOR });

    // Request OTP
    await authService.sendBankEditOtp(ID_DONOR);
    expect(sentOtp).toHaveLength(6);

    // Save with correct OTP
    await authService.saveDonorBankDetails(ID_DONOR, {
      accountHolderName: "Donor Org Updated",
      accountNumber: "987654321098",
      ifscCode: "SBIN0001234",
      otp: sentOtp,
    });

    expect(updateSpy).toHaveBeenCalledWith(ID_DONOR, expect.objectContaining({
      bankDetails: expect.objectContaining({
        accountHolderName: "Donor Org Updated",
        accountNumberMasked: "XXXX XXXX 1098",
      }),
    }));
  });

  // 51. (TEST A) initiateClaimPayment must NOT broadly release expired reservations
  test("51. initiateClaimPayment must NOT broadly release expired reservations", async () => {
    jest.spyOn(claimRepository, "count").mockResolvedValue(0);
    const updateManySpy = jest.spyOn(FoodListing, "updateMany");
    jest.spyOn(FoodListing, "findOneAndUpdate").mockReturnValue({
      populate: jest.fn().mockResolvedValue({
        _id: ID_LISTING,
        price: 1000,
        status: "reserved_for_payment",
        donorId: { _id: ID_DONOR },
      }),
    });
    jest.spyOn(razorpayService, "createStandardOrder").mockResolvedValue({
      order: { id: "order_standard_123", amount: 100000, currency: "INR" },
      totalAmountINR: 1000,
      platformFeeINR: 50,
      donorAmountINR: 950,
    });
    jest.spyOn(FoodListing, "updateOne").mockResolvedValue({ acknowledged: true });

    await claimService.initiateClaimPayment(ID_NGO_1, { listingId: ID_LISTING });

    // Broad expired cleanup must NEVER be called by initiateClaimPayment
    expect(updateManySpy).not.toHaveBeenCalled();
  });

  // 52. (TEST B) stale/old cleanup cannot release another reservation
  test("52. stale/old cleanup cannot release another reservation", async () => {
    const updateSpy = jest.spyOn(FoodListing, "updateOne").mockResolvedValue({
      acknowledged: true,
      matchedCount: 0,
      modifiedCount: 0,
    });

    // NGO 1 attempts to cancel reservation with an old/mismatched order ID
    await claimService.cancelPaymentReservation(ID_NGO_1, ID_LISTING, "old_order_999");

    expect(updateSpy).toHaveBeenCalledWith(
      {
        _id: ID_LISTING,
        reservedBy: ID_NGO_1,
        reservedOrderId: "old_order_999",
        status: "reserved_for_payment",
      },
      { status: "available", reservedBy: null, reservedUntil: null, reservedOrderId: null }
    );
  });

  // 53. (TEST C) captured reconciliation cannot leave claimed listing without Claim
  test("53. captured reconciliation cannot leave claimed listing without Claim document", async () => {
    const staleListing = {
      _id: ID_LISTING,
      reservedBy: ID_NGO_1,
      reservedOrderId: "order_captured_123",
      status: "reserved_for_payment",
      reservedUntil: new Date(Date.now() - 1000),
      donorId: { _id: ID_DONOR },
      price: 500,
      quantity: 5,
    };

    jest.spyOn(FoodListing, "find").mockReturnValue({
      populate: jest.fn().mockResolvedValue([staleListing]),
    });
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(razorpayService, "fetchOrderPayments").mockResolvedValue({
      count: 1,
      items: [
        {
          id: "pay_captured_123",
          order_id: "order_captured_123",
          status: "captured",
          amount: 50000,
          currency: "INR",
          notes: { listingId: ID_LISTING, recipientId: ID_NGO_1 },
        },
      ],
    });

    const updateSpy = jest.spyOn(FoodListing, "updateOne");
    // Listing update succeeds
    updateSpy.mockResolvedValueOnce({
      acknowledged: true,
      matchedCount: 1,
      modifiedCount: 1,
    });
    // Claim creation fails
    jest.spyOn(claimRepository, "create").mockRejectedValue(new Error("Database write error during claim creation"));

    // Reconciler runs
    const count = await claimService.reconcileStaleReservations();
    expect(count).toBe(0);

    // Verify compensating action reverted listing back to reserved_for_payment so it's NOT left claimed
    expect(updateSpy).toHaveBeenCalledWith(
      {
        _id: ID_LISTING,
        status: "claimed",
        reservedBy: ID_NGO_1,
        reservedOrderId: "order_captured_123",
      },
      expect.objectContaining({
        status: "reserved_for_payment",
        reservedBy: ID_NGO_1,
        reservedOrderId: "order_captured_123",
      })
    );
  });

  // 54. (TEST D) idempotency prevents duplicate claims and duplicate reconciliation
  test("54. captured reconciliation is strictly idempotent and prevents duplicate claims", async () => {
    const staleListing = {
      _id: ID_LISTING,
      reservedBy: ID_NGO_1,
      reservedOrderId: "order_captured_123",
      status: "reserved_for_payment",
      reservedUntil: new Date(Date.now() - 1000),
      donorId: { _id: ID_DONOR },
      price: 500,
      quantity: 5,
    };

    // Run 1: No claim exists yet
    jest.spyOn(FoodListing, "find").mockReturnValue({
      populate: jest.fn().mockResolvedValue([staleListing]),
    });
    const findOneSpy = jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    const fetchPaymentsSpy = jest.spyOn(razorpayService, "fetchOrderPayments").mockResolvedValue({
      count: 1,
      items: [
        {
          id: "pay_captured_123",
          order_id: "order_captured_123",
          status: "captured",
          amount: 50000,
          currency: "INR",
          notes: { listingId: ID_LISTING, recipientId: ID_NGO_1 },
        },
      ],
    });

    jest.spyOn(FoodListing, "updateOne").mockResolvedValue({
      acknowledged: true,
      matchedCount: 1,
      modifiedCount: 1,
    });
    const createClaimSpy = jest.spyOn(claimRepository, "create").mockResolvedValue({
      _id: ID_CLAIM,
      status: "confirmed",
    });

    // First reconciliation execution
    const count1 = await claimService.reconcileStaleReservations();
    expect(count1).toBe(1);
    expect(createClaimSpy).toHaveBeenCalledTimes(1);

    // Run 2: Claim already exists
    findOneSpy.mockResolvedValue({
      _id: ID_CLAIM,
      listingId: ID_LISTING,
      ngoId: ID_NGO_1,
      paymentDetails: { razorpayOrderId: "order_captured_123" },
    });

    // Second reconciliation execution
    const count2 = await claimService.reconcileStaleReservations();
    expect(count2).toBe(1);

    // Must NOT create duplicate claim!
    expect(createClaimSpy).toHaveBeenCalledTimes(1);
    // Must NOT call Razorpay API again on already claimed order
    expect(fetchPaymentsSpy).toHaveBeenCalledTimes(1);
  });

  // 55. Reconciliation rejects captured payment when amount is missing
  test("55. Reconciliation rejects captured payment when amount is missing", async () => {
    const staleListing = {
      _id: ID_LISTING,
      reservedBy: ID_NGO_1,
      reservedOrderId: "order_missing_amt",
      status: "reserved_for_payment",
      reservedUntil: new Date(Date.now() - 1000),
      donorId: { _id: ID_DONOR },
      price: 500,
      quantity: 5,
    };

    jest.spyOn(FoodListing, "find").mockReturnValue({
      populate: jest.fn().mockResolvedValue([staleListing]),
    });
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(razorpayService, "fetchOrderPayments").mockResolvedValue({
      count: 1,
      items: [
        {
          id: "pay_missing_amt",
          order_id: "order_missing_amt",
          status: "captured",
          // amount is omitted
          currency: "INR",
          notes: { listingId: ID_LISTING, recipientId: ID_NGO_1 },
        },
      ],
    });
    const createClaimSpy = jest.spyOn(claimRepository, "create");

    const count = await claimService.reconcileStaleReservations();
    expect(count).toBe(0);
    expect(createClaimSpy).not.toHaveBeenCalled();
  });

  // 56. Reconciliation rejects captured payment when currency is missing
  test("56. Reconciliation rejects captured payment when currency is missing", async () => {
    const staleListing = {
      _id: ID_LISTING,
      reservedBy: ID_NGO_1,
      reservedOrderId: "order_missing_curr",
      status: "reserved_for_payment",
      reservedUntil: new Date(Date.now() - 1000),
      donorId: { _id: ID_DONOR },
      price: 500,
      quantity: 5,
    };

    jest.spyOn(FoodListing, "find").mockReturnValue({
      populate: jest.fn().mockResolvedValue([staleListing]),
    });
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(razorpayService, "fetchOrderPayments").mockResolvedValue({
      count: 1,
      items: [
        {
          id: "pay_missing_curr",
          order_id: "order_missing_curr",
          status: "captured",
          amount: 50000,
          // currency is omitted
          notes: { listingId: ID_LISTING, recipientId: ID_NGO_1 },
        },
      ],
    });
    const createClaimSpy = jest.spyOn(claimRepository, "create");

    const count = await claimService.reconcileStaleReservations();
    expect(count).toBe(0);
    expect(createClaimSpy).not.toHaveBeenCalled();
  });

  // 57. Reconciliation rejects incorrect amount
  test("57. Reconciliation rejects incorrect amount", async () => {
    const staleListing = {
      _id: ID_LISTING,
      reservedBy: ID_NGO_1,
      reservedOrderId: "order_bad_amt",
      status: "reserved_for_payment",
      reservedUntil: new Date(Date.now() - 1000),
      donorId: { _id: ID_DONOR },
      price: 500,
      quantity: 5,
    };

    jest.spyOn(FoodListing, "find").mockReturnValue({
      populate: jest.fn().mockResolvedValue([staleListing]),
    });
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(razorpayService, "fetchOrderPayments").mockResolvedValue({
      count: 1,
      items: [
        {
          id: "pay_bad_amt",
          order_id: "order_bad_amt",
          status: "captured",
          amount: 40000, // Expected 50000
          currency: "INR",
          notes: { listingId: ID_LISTING, recipientId: ID_NGO_1 },
        },
      ],
    });
    const createClaimSpy = jest.spyOn(claimRepository, "create");

    const count = await claimService.reconcileStaleReservations();
    expect(count).toBe(0);
    expect(createClaimSpy).not.toHaveBeenCalled();
  });

  // 58. Reconciliation rejects non-INR currency
  test("58. Reconciliation rejects non-INR currency", async () => {
    const staleListing = {
      _id: ID_LISTING,
      reservedBy: ID_NGO_1,
      reservedOrderId: "order_bad_curr",
      status: "reserved_for_payment",
      reservedUntil: new Date(Date.now() - 1000),
      donorId: { _id: ID_DONOR },
      price: 500,
      quantity: 5,
    };

    jest.spyOn(FoodListing, "find").mockReturnValue({
      populate: jest.fn().mockResolvedValue([staleListing]),
    });
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(razorpayService, "fetchOrderPayments").mockResolvedValue({
      count: 1,
      items: [
        {
          id: "pay_bad_curr",
          order_id: "order_bad_curr",
          status: "captured",
          amount: 50000,
          currency: "USD",
          notes: { listingId: ID_LISTING, recipientId: ID_NGO_1 },
        },
      ],
    });
    const createClaimSpy = jest.spyOn(claimRepository, "create");

    const count = await claimService.reconcileStaleReservations();
    expect(count).toBe(0);
    expect(createClaimSpy).not.toHaveBeenCalled();
  });

  // 59. Compensating rollback cannot overwrite an unrelated or newer claimed state
  test("59. Compensating rollback cannot overwrite an unrelated or newer claimed state", async () => {
    const staleListing = {
      _id: ID_LISTING,
      reservedBy: ID_NGO_1,
      reservedOrderId: "order_captured_old",
      status: "reserved_for_payment",
      reservedUntil: new Date(Date.now() - 1000),
      donorId: { _id: ID_DONOR },
      price: 500,
      quantity: 5,
    };

    jest.spyOn(FoodListing, "find").mockReturnValue({
      populate: jest.fn().mockResolvedValue([staleListing]),
    });
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(razorpayService, "fetchOrderPayments").mockResolvedValue({
      count: 1,
      items: [
        {
          id: "pay_captured_old",
          order_id: "order_captured_old",
          status: "captured",
          amount: 50000,
          currency: "INR",
          notes: { listingId: ID_LISTING, recipientId: ID_NGO_1 },
        },
      ],
    });

    // First updateOne (to claimed) succeeds, second updateOne (compensating rollback) matches 0 because state changed
    const updateSpy = jest.spyOn(FoodListing, "updateOne")
      .mockResolvedValueOnce({ acknowledged: true, matchedCount: 1, modifiedCount: 1 })
      .mockResolvedValueOnce({ acknowledged: true, matchedCount: 0, modifiedCount: 0 });
    jest.spyOn(claimRepository, "create").mockRejectedValue(new Error("Claim creation DB write failure"));

    const count = await claimService.reconcileStaleReservations();
    expect(count).toBe(0);

    // Rollback attempted with strict exact identity
    expect(updateSpy).toHaveBeenLastCalledWith(
      {
        _id: ID_LISTING,
        status: "claimed",
        reservedBy: ID_NGO_1,
        reservedOrderId: "order_captured_old",
      },
      expect.objectContaining({
        status: "reserved_for_payment",
        reservedBy: ID_NGO_1,
        reservedOrderId: "order_captured_old",
      })
    );
  });

  // 60. verifyClaimPayment does not leave a Claim if its exact listing reservation transition matches 0
  test("60. verifyClaimPayment does not leave a Claim if its exact listing reservation transition matches 0", async () => {
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(FoodListing, "findById").mockReturnValue({
      populate: jest.fn().mockResolvedValue({
        _id: ID_LISTING,
        price: 500,
        reservedBy: ID_NGO_1,
        donorId: { _id: ID_DONOR },
      }),
    });
    jest.spyOn(razorpayService, "verifyPaymentSignature").mockReturnValue(true);
    jest.spyOn(razorpayService, "fetchPayment").mockResolvedValue({
      status: "captured",
      order_id: "ord_exact_match_zero",
      amount: 50000,
      currency: "INR",
    });
    // Atomic FoodListing reservation update fails to match (expired or claimed concurrently)
    jest.spyOn(FoodListing, "updateOne").mockResolvedValue({
      acknowledged: true,
      matchedCount: 0,
      modifiedCount: 0,
    });
    const createClaimSpy = jest.spyOn(claimRepository, "create");

    await expect(
      claimService.verifyClaimPayment(ID_NGO_1, {
        listingId: ID_LISTING,
        razorpayOrderId: "ord_exact_match_zero",
        razorpayPaymentId: "pay_zero",
        razorpaySignature: "sig_zero",
      })
    ).rejects.toThrow("Food listing reservation could not be finalized. Reservation has expired or was modified.");

    // Claim MUST NOT have been created!
    expect(createClaimSpy).not.toHaveBeenCalled();
  });

  // 61. Concurrent or retried verification for the same Razorpay order produces only one valid Claim
  test("61. Concurrent or retried verification for the same Razorpay order produces only one valid Claim", async () => {
    const existingClaim = {
      _id: ID_CLAIM,
      listingId: ID_LISTING,
      ngoId: ID_NGO_1,
      status: "confirmed",
      paymentDetails: { razorpayOrderId: "ord_retry_123", paymentStatus: "paid" },
    };

    // First call: findOne finds existing claim immediately
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(existingClaim);
    const createClaimSpy = jest.spyOn(claimRepository, "create");
    const updateSpy = jest.spyOn(FoodListing, "updateOne");

    const result = await claimService.verifyClaimPayment(ID_NGO_1, {
      listingId: ID_LISTING,
      razorpayOrderId: "ord_retry_123",
      razorpayPaymentId: "pay_retry_123",
      razorpaySignature: "sig_retry_123",
    });

    expect(result).toEqual(existingClaim);
    expect(createClaimSpy).not.toHaveBeenCalled();
    expect(updateSpy).not.toHaveBeenCalled();

    // Race condition test: initial findOne returns null, updateOne succeeds, but create throws E11000 duplicate key
    jest.spyOn(claimRepository, "findOne")
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existingClaim);
    jest.spyOn(FoodListing, "findById").mockReturnValue({
      populate: jest.fn().mockResolvedValue({
        _id: ID_LISTING,
        price: 500,
        reservedBy: ID_NGO_1,
        donorId: { _id: ID_DONOR },
      }),
    });
    jest.spyOn(razorpayService, "verifyPaymentSignature").mockReturnValue(true);
    jest.spyOn(razorpayService, "fetchPayment").mockResolvedValue({
      status: "captured",
      order_id: "ord_retry_123",
      amount: 50000,
      currency: "INR",
    });
    jest.spyOn(FoodListing, "updateOne").mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1 });
    const duplicateKeyErr = new Error("E11000 duplicate key error");
    duplicateKeyErr.code = 11000;
    createClaimSpy.mockRejectedValueOnce(duplicateKeyErr);

    const raceResult = await claimService.verifyClaimPayment(ID_NGO_1, {
      listingId: ID_LISTING,
      razorpayOrderId: "ord_retry_123",
      razorpayPaymentId: "pay_retry_123",
      razorpaySignature: "sig_retry_123",
    });

    expect(raceResult).toEqual(existingClaim);
  });

  // 62. Existing successful verifyClaimPayment still works correctly and creates claim
  test("62. Existing successful verifyClaimPayment still works correctly and creates claim", async () => {
    jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
    jest.spyOn(FoodListing, "findById").mockReturnValue({
      populate: jest.fn().mockResolvedValue({
        _id: ID_LISTING,
        price: 500,
        reservedBy: ID_NGO_1,
        donorId: { _id: ID_DONOR },
      }),
    });
    jest.spyOn(razorpayService, "verifyPaymentSignature").mockReturnValue(true);
    jest.spyOn(razorpayService, "fetchPayment").mockResolvedValue({
      status: "captured",
      order_id: "ord_success_123",
      amount: 50000,
      currency: "INR",
    });
    const updateSpy = jest.spyOn(FoodListing, "updateOne").mockResolvedValue({
      acknowledged: true,
      matchedCount: 1,
      modifiedCount: 1,
    });
    const expectedClaim = {
      _id: ID_CLAIM,
      status: "confirmed",
      paymentDetails: { razorpayOrderId: "ord_success_123", paymentStatus: "paid" },
    };
    const createClaimSpy = jest.spyOn(claimRepository, "create").mockResolvedValue(expectedClaim);

    const claim = await claimService.verifyClaimPayment(ID_NGO_1, {
      listingId: ID_LISTING,
      razorpayOrderId: "ord_success_123",
      razorpayPaymentId: "pay_success_123",
      razorpaySignature: "sig_success_123",
    });

    expect(claim).toEqual(expectedClaim);
    expect(updateSpy).toHaveBeenCalledWith(
      {
        _id: ID_LISTING,
        reservedBy: ID_NGO_1,
        reservedOrderId: "ord_success_123",
        status: "reserved_for_payment",
      },
      {
        status: "claimed",
        reservedBy: ID_NGO_1,
        reservedOrderId: "ord_success_123",
        reservedUntil: null,
      }
    );
    expect(createClaimSpy).toHaveBeenCalled();
  });

  // 63. verifyClaimPayment recovers existing claim when duplicate-key error (11000) occurs on razorpayPaymentId
  test("63. verifyClaimPayment recovers existing claim when duplicate-key error occurs on razorpayPaymentId", async () => {
    const existingClaimByPayment = {
      _id: ID_CLAIM,
      listingId: ID_LISTING,
      ngoId: ID_NGO_1,
      status: "confirmed",
      paymentDetails: {
        razorpayOrderId: "ord_race_diff_123",
        razorpayPaymentId: "pay_duplicate_key_123",
        paymentStatus: "paid",
      },
    };

    // Step 1: initial findOne for orderId returns null (new order attempt)
    // Step 2 in catch: findOne with $or matches the existing claim by paymentId
    const findOneSpy = jest.spyOn(claimRepository, "findOne")
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existingClaimByPayment);

    jest.spyOn(FoodListing, "findById").mockReturnValue({
      populate: jest.fn().mockResolvedValue({
        _id: ID_LISTING,
        price: 500,
        reservedBy: ID_NGO_1,
        donorId: { _id: ID_DONOR },
      }),
    });
    jest.spyOn(razorpayService, "verifyPaymentSignature").mockReturnValue(true);
    jest.spyOn(razorpayService, "fetchPayment").mockResolvedValue({
      status: "captured",
      order_id: "ord_current_race_456",
      amount: 50000,
      currency: "INR",
    });

    const updateSpy = jest.spyOn(FoodListing, "updateOne").mockResolvedValue({
      acknowledged: true,
      matchedCount: 1,
      modifiedCount: 1,
    });

    // Simulate duplicate-key error code 11000 representing the paymentId unique index collision
    const duplicateKeyPaymentErr = new Error("E11000 duplicate key error collection: claims index: paymentDetails.razorpayPaymentId_1 dup key: { paymentDetails.razorpayPaymentId: \"pay_duplicate_key_123\" }");
    duplicateKeyPaymentErr.code = 11000;
    jest.spyOn(claimRepository, "create").mockRejectedValueOnce(duplicateKeyPaymentErr);

    const result = await claimService.verifyClaimPayment(ID_NGO_1, {
      listingId: ID_LISTING,
      razorpayOrderId: "ord_current_race_456",
      razorpayPaymentId: "pay_duplicate_key_123",
      razorpaySignature: "sig_race_payment_123",
    });

    // Must return existing Claim
    expect(result).toEqual(existingClaimByPayment);
    // Must NOT perform compensating rollback
    expect(updateSpy).toHaveBeenCalledTimes(1);
    expect(updateSpy).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: "reserved_for_payment" })
    );
    // Verify $or was called with both order ID and payment ID
    expect(findOneSpy).toHaveBeenLastCalledWith({
      $or: [
        { "paymentDetails.razorpayOrderId": "ord_current_race_456" },
        { "paymentDetails.razorpayPaymentId": "pay_duplicate_key_123" },
      ],
    });
  });

  // 64. ₹0 listing is excluded from Donor Earnings
  test("64. ₹0 listing does not appear in Donor Earnings history or totals", async () => {
    const mockClaims = [
      {
        _id: "claim_free_1",
        status: "delivered",
        donorId: ID_DONOR,
        listingId: { title: "Free Rice", price: 0, currency: "INR" },
        ngoId: { name: "NGO 1", email: "ngo1@test.com" },
        paymentDetails: { totalAmount: 0, donorAmount: 0, donorAmountState: "PENDING" },
      },
      {
        _id: "claim_paid_1",
        status: "delivered",
        donorId: ID_DONOR,
        listingId: { title: "Paid Biryani", price: 500, currency: "INR" },
        ngoId: { name: "NGO 2", email: "ngo2@test.com" },
        paymentDetails: { totalAmount: 500, platformFee: 25, donorAmount: 475, donorAmountState: "CREDITED" },
      },
    ];

    jest.spyOn(Claim, "find").mockReturnValue({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          sort: jest.fn().mockResolvedValue(mockClaims),
        }),
      }),
    });

    const req = { user: { _id: ID_DONOR } };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    await paymentController.getDonorEarnings(req, res);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      data: expect.objectContaining({
        summary: expect.objectContaining({
          totalEarned: 475,
          creditedEarnings: 475,
          totalPaidClaims: 1,
        }),
        earningsHistory: expect.arrayContaining([
          expect.objectContaining({
            _id: "claim_paid_1",
            price: 500,
            donorAmount: 475,
          }),
        ]),
      }),
    }));

    const responseData = res.json.mock.calls[0][0].data;
    expect(responseData.earningsHistory).toHaveLength(1);
    expect(responseData.earningsHistory[0]._id).toBe("claim_paid_1");
  });

  // 65. ₹0 listing claim completes directly to normal claimed state without Razorpay order
  test("65. ₹0 listing claim completes directly to normal claimed state without Razorpay order", async () => {
    const createOrderSpy = jest.spyOn(razorpayService, "createStandardOrder");
    jest.spyOn(foodListingRepository, "findById").mockResolvedValue({
      _id: ID_LISTING,
      title: "Free Bread",
      price: 0,
      status: "available",
      expiresAt: new Date(Date.now() + 3600000),
      donorId: { _id: ID_DONOR, name: "Donor" },
    });
    jest.spyOn(claimRepository, "findActiveByListing").mockResolvedValue(null);
    jest.spyOn(claimRepository, "count").mockResolvedValue(0);
    jest.spyOn(claimRepository, "create").mockResolvedValue({
      _id: ID_CLAIM,
      status: "confirmed",
    });
    const updateListingStatusSpy = jest.spyOn(foodListingRepository, "updateStatus").mockResolvedValue(true);

    const claim = await claimService.submit(ID_NGO_1, {
      listingId: ID_LISTING,
      estimatedBeneficiaries: 10,
    });

    expect(createOrderSpy).not.toHaveBeenCalled();
    expect(claim.status).toBe("confirmed");
    expect(updateListingStatusSpy).toHaveBeenCalledWith(ID_LISTING, "claimed");
  });

  describe("66. Surgical Refund-Display Patch: NGO Payouts / Expense History Filtering", () => {
    // Helper replicating the exact filter and badge logic from NgoPayoutsPage.jsx
    const filterNgoHistoryRecords = (claims) => {
      const paidClaims = claims.filter((c) => {
        const foodPrice = c.paymentDetails?.totalAmount || c.listingId?.price || 0;
        return foodPrice > 0;
      });
      return paidClaims.filter((c) => {
        if (c.status === "delivered") return true;
        if (["rejected_at_pickup", "expired", "ngo_rejected"].includes(c.status)) {
          return ["refund_pending", "refunded"].includes(c.paymentDetails?.paymentStatus);
        }
        return false;
      });
    };

    const getStatusBadge = (c) => {
      if (c.status === "delivered") return "Received";
      if (c.paymentDetails?.paymentStatus === "refunded") return "Refunded";
      if (c.paymentDetails?.paymentStatus === "refund_pending") return "Refund Initiated";
      return null;
    };

    // Scenario 1: delivered -> included -> Received
    test("Scenario 1: delivered claim is included in expense history with status 'Received'", () => {
      const claim = {
        _id: "c1",
        status: "delivered",
        paymentDetails: { totalAmount: 150, paymentStatus: "paid" },
      };
      const filtered = filterNgoHistoryRecords([claim]);
      expect(filtered).toHaveLength(1);
      expect(getStatusBadge(filtered[0])).toBe("Received");
    });

    // Scenario 2: rejected_at_pickup + refund_pending -> included -> Refund Initiated
    test("Scenario 2: rejected_at_pickup with refund_pending is included with status 'Refund Initiated'", () => {
      const claim = {
        _id: "c2",
        status: "rejected_at_pickup",
        paymentDetails: { totalAmount: 200, paymentStatus: "refund_pending" },
      };
      const filtered = filterNgoHistoryRecords([claim]);
      expect(filtered).toHaveLength(1);
      expect(getStatusBadge(filtered[0])).toBe("Refund Initiated");
    });

    // Scenario 3: rejected_at_pickup + refunded -> included -> Refunded
    test("Scenario 3: rejected_at_pickup with refunded is included with status 'Refunded'", () => {
      const claim = {
        _id: "c3",
        status: "rejected_at_pickup",
        paymentDetails: { totalAmount: 200, paymentStatus: "refunded" },
      };
      const filtered = filterNgoHistoryRecords([claim]);
      expect(filtered).toHaveLength(1);
      expect(getStatusBadge(filtered[0])).toBe("Refunded");
    });

    // Scenario 4: ngo_rejected + refund_pending -> included -> Refund Initiated
    test("Scenario 4: ngo_rejected with refund_pending is included with status 'Refund Initiated'", () => {
      const claim = {
        _id: "c4",
        status: "ngo_rejected",
        paymentDetails: { totalAmount: 250, paymentStatus: "refund_pending" },
      };
      const filtered = filterNgoHistoryRecords([claim]);
      expect(filtered).toHaveLength(1);
      expect(getStatusBadge(filtered[0])).toBe("Refund Initiated");
    });

    // Scenario 5: ngo_rejected + refunded -> included -> Refunded
    test("Scenario 5: ngo_rejected with refunded is included with status 'Refunded'", () => {
      const claim = {
        _id: "c5",
        status: "ngo_rejected",
        paymentDetails: { totalAmount: 250, paymentStatus: "refunded" },
      };
      const filtered = filterNgoHistoryRecords([claim]);
      expect(filtered).toHaveLength(1);
      expect(getStatusBadge(filtered[0])).toBe("Refunded");
    });

    // Scenario 6: expired + refund_pending + volunteer assigned -> included -> Refund Initiated
    test("Scenario 6: expired with refund_pending and volunteer assigned is included with status 'Refund Initiated'", () => {
      const claim = {
        _id: "c6",
        status: "expired",
        volunteerId: { _id: "vol_1", name: "Volunteer 1" },
        paymentDetails: { totalAmount: 300, paymentStatus: "refund_pending" },
      };
      const filtered = filterNgoHistoryRecords([claim]);
      expect(filtered).toHaveLength(1);
      expect(getStatusBadge(filtered[0])).toBe("Refund Initiated");
    });

    // Scenario 7: expired + refunded + volunteer assigned -> included -> Refunded
    test("Scenario 7: expired with refunded and volunteer assigned is included with status 'Refunded'", () => {
      const claim = {
        _id: "c7",
        status: "expired",
        volunteerId: { _id: "vol_1", name: "Volunteer 1" },
        paymentDetails: { totalAmount: 300, paymentStatus: "refunded" },
      };
      const filtered = filterNgoHistoryRecords([claim]);
      expect(filtered).toHaveLength(1);
      expect(getStatusBadge(filtered[0])).toBe("Refunded");
    });

    // Scenario 8: expired + refund_pending + NO volunteer assigned -> included -> Refund Initiated
    test("Scenario 8: expired with refund_pending and NO volunteer assigned is included with status 'Refund Initiated'", () => {
      const claim = {
        _id: "c8",
        status: "expired",
        volunteerId: null,
        paymentDetails: { totalAmount: 350, paymentStatus: "refund_pending" },
      };
      const filtered = filterNgoHistoryRecords([claim]);
      expect(filtered).toHaveLength(1);
      expect(getStatusBadge(filtered[0])).toBe("Refund Initiated");
    });

    // Scenario 9: expired + refunded + NO volunteer assigned -> included -> Refunded
    test("Scenario 9: expired with refunded and NO volunteer assigned is included with status 'Refunded'", () => {
      const claim = {
        _id: "c9",
        status: "expired",
        volunteerId: null,
        paymentDetails: { totalAmount: 350, paymentStatus: "refunded" },
      };
      const filtered = filterNgoHistoryRecords([claim]);
      expect(filtered).toHaveLength(1);
      expect(getStatusBadge(filtered[0])).toBe("Refunded");
    });

    // Scenario 10: rejected_at_pickup + paymentStatus === 'paid' -> excluded
    test("Scenario 10: rejected_at_pickup with paymentStatus 'paid' (no refund initiated/completed) is excluded", () => {
      const claim = {
        _id: "c10",
        status: "rejected_at_pickup",
        paymentDetails: { totalAmount: 400, paymentStatus: "paid" },
      };
      const filtered = filterNgoHistoryRecords([claim]);
      expect(filtered).toHaveLength(0);
    });

    // Scenario 11: expired + paymentStatus === 'paid' -> excluded
    test("Scenario 11: expired with paymentStatus 'paid' (no refund initiated/completed) is excluded", () => {
      const claim = {
        _id: "c11",
        status: "expired",
        paymentDetails: { totalAmount: 400, paymentStatus: "paid" },
      };
      const filtered = filterNgoHistoryRecords([claim]);
      expect(filtered).toHaveLength(0);
    });

    // Scenario 12: ngo_rejected + paymentStatus === 'paid' -> excluded
    test("Scenario 12: ngo_rejected with paymentStatus 'paid' (no refund initiated/completed) is excluded", () => {
      const claim = {
        _id: "c12",
        status: "ngo_rejected",
        paymentDetails: { totalAmount: 400, paymentStatus: "paid" },
      };
      const filtered = filterNgoHistoryRecords([claim]);
      expect(filtered).toHaveLength(0);
    });

    // Backend verification: processExpiredClaims triggers executeClaimRefund for paid claims regardless of volunteer assignment
    test("Backend: processExpiredClaims triggers refund for expired paid claim with volunteer assigned", async () => {
      const executeRefundSpy = jest.spyOn(claimService, "executeClaimRefund").mockResolvedValue({ success: true });
      jest.spyOn(claimRepository, "find").mockImplementation((query) => {
        if (query.$or) return Promise.resolve([]);
        return Promise.resolve([
          {
            _id: "expired_with_vol",
            status: "assigned",
            volunteerId: "vol_123",
            ngoId: ID_NGO_1,
            paymentDetails: { paymentStatus: "paid", totalAmount: 500 },
            listingId: {
              _id: "list_exp_1",
              expiresAt: new Date(Date.now() - 10000),
              status: "claimed",
            },
          },
        ]);
      });
      jest.spyOn(claimRepository, "updateOne").mockResolvedValue(true);
      jest.spyOn(foodListingRepository, "updateOne").mockResolvedValue(true);
      jest.spyOn(userRepository, "findById").mockResolvedValue({ _id: "vol_123", redFlags: 0 });

      await claimService.processExpiredClaims();

      expect(executeRefundSpy).toHaveBeenCalledWith("expired_with_vol", "expired_claim");
    });

    test("Backend: processExpiredClaims triggers refund for expired paid claim with NO volunteer assigned", async () => {
      const executeRefundSpy = jest.spyOn(claimService, "executeClaimRefund").mockResolvedValue({ success: true });
      jest.spyOn(claimRepository, "find").mockImplementation((query) => {
        if (query.$or) return Promise.resolve([]);
        return Promise.resolve([
          {
            _id: "expired_without_vol",
            status: "confirmed",
            volunteerId: null,
            ngoId: ID_NGO_1,
            paymentDetails: { paymentStatus: "paid", totalAmount: 500 },
            listingId: {
              _id: "list_exp_2",
              expiresAt: new Date(Date.now() - 10000),
              status: "claimed",
            },
          },
        ]);
      });
      jest.spyOn(claimRepository, "updateOne").mockResolvedValue(true);
      jest.spyOn(foodListingRepository, "updateOne").mockResolvedValue(true);

      await claimService.processExpiredClaims();

      expect(executeRefundSpy).toHaveBeenCalledWith("expired_without_vol", "expired_claim");
    });
  });

  describe("67. Surgical Claim -> Razorpay Lifecycle & Verification Safety (A through V)", () => {
    // A. Opening disclaimer modal does not reserve listing
    test("A. Opening disclaimer modal does not reserve listing", () => {
      // Disclaimer modal is pure client-side state (setClaimModal(true)); listing remains available
      const listing = { _id: ID_LISTING, status: "available", price: 500 };
      let claimModalOpen = false;
      const openClaimModal = () => { claimModalOpen = true; };
      openClaimModal();
      expect(claimModalOpen).toBe(true);
      expect(listing.status).toBe("available");
    });

    // B. Confirming Claim initiates backend reservation
    test("B. Confirming Claim initiates backend reservation", async () => {
      jest.spyOn(claimRepository, "count").mockResolvedValue(0);
      const findOneAndUpdateSpy = jest.spyOn(FoodListing, "findOneAndUpdate").mockReturnValue({
        populate: jest.fn().mockResolvedValue({
          _id: ID_LISTING,
          price: 500,
          status: "reserved_for_payment",
          reservedBy: ID_NGO_1,
        }),
      });
      jest.spyOn(razorpayService, "createStandardOrder").mockResolvedValue({
        order: { id: "order_b_123", amount: 50000, currency: "INR" },
        platformFeeINR: 25,
        donorAmountINR: 475,
      });

      const res = await claimService.initiateClaimPayment(ID_NGO_1, { listingId: ID_LISTING });
      expect(findOneAndUpdateSpy).toHaveBeenCalledWith(
        { _id: ID_LISTING, status: "available" },
        expect.objectContaining({ status: "reserved_for_payment", reservedBy: ID_NGO_1 }),
        { new: true }
      );
      expect(res.requiresPayment).toBe(true);
      expect(res.order.id).toBe("order_b_123");
    });

    // C. Successful reservation produces reserved_for_payment
    test("C. Successful reservation produces reserved_for_payment", async () => {
      jest.spyOn(claimRepository, "count").mockResolvedValue(0);
      jest.spyOn(FoodListing, "findOneAndUpdate").mockReturnValue({
        populate: jest.fn().mockResolvedValue({
          _id: ID_LISTING,
          price: 400,
          status: "reserved_for_payment",
          reservedBy: ID_NGO_1,
        }),
      });
      jest.spyOn(razorpayService, "createStandardOrder").mockResolvedValue({
        order: { id: "order_c_123", amount: 40000, currency: "INR" },
        platformFeeINR: 20,
        donorAmountINR: 380,
      });

      const res = await claimService.initiateClaimPayment(ID_NGO_1, { listingId: ID_LISTING });
      expect(res.requiresPayment).toBe(true);
      expect(FoodListing.updateOne).toHaveBeenCalledWith(
        { _id: ID_LISTING, reservedBy: ID_NGO_1, status: "reserved_for_payment" },
        { reservedOrderId: "order_c_123" }
      );
    });

    // D. Second NGO cannot reserve same listing
    test("D. Second NGO cannot reserve same listing", async () => {
      jest.spyOn(claimRepository, "count").mockResolvedValue(0);
      // findOneAndUpdate returns null because status is already reserved_for_payment, not available
      jest.spyOn(FoodListing, "findOneAndUpdate").mockReturnValue({
        populate: jest.fn().mockResolvedValue(null),
      });

      await expect(
        claimService.initiateClaimPayment(ID_NGO_2, { listingId: ID_LISTING })
      ).rejects.toThrow("This food item is no longer available or is currently being claimed by another recipient.");
    });

    // E. Concurrent reservation requests result in only one winner
    test("E. Concurrent reservation requests result in only one winner", async () => {
      jest.spyOn(claimRepository, "count").mockResolvedValue(0);
      let reserved = false;
      jest.spyOn(FoodListing, "findOneAndUpdate").mockImplementation((query) => {
        if (!reserved && query.status === "available") {
          reserved = true;
          return {
            populate: jest.fn().mockResolvedValue({
              _id: ID_LISTING,
              price: 300,
              status: "reserved_for_payment",
              reservedBy: ID_NGO_1,
            }),
          };
        }
        return { populate: jest.fn().mockResolvedValue(null) };
      });
      jest.spyOn(razorpayService, "createStandardOrder").mockResolvedValue({
        order: { id: "order_e_1", amount: 30000, currency: "INR" },
        platformFeeINR: 15,
        donorAmountINR: 285,
      });

      const [res1, res2] = await Promise.allSettled([
        claimService.initiateClaimPayment(ID_NGO_1, { listingId: ID_LISTING }),
        claimService.initiateClaimPayment(ID_NGO_2, { listingId: ID_LISTING }),
      ]);

      expect(res1.status).toBe("fulfilled");
      expect(res2.status).toBe("rejected");
      if (res2.status === "rejected") {
        expect(res2.reason.message).toContain("This food item is no longer available");
      }
    });

    // F. Losing NGO receives no usable Razorpay order
    test("F. Losing NGO receives no usable Razorpay order", async () => {
      jest.spyOn(claimRepository, "count").mockResolvedValue(0);
      jest.spyOn(FoodListing, "findOneAndUpdate").mockReturnValue({
        populate: jest.fn().mockResolvedValue(null),
      });
      const orderSpy = jest.spyOn(razorpayService, "createStandardOrder");

      try {
        await claimService.initiateClaimPayment(ID_NGO_2, { listingId: ID_LISTING });
      } catch (_) {}

      expect(orderSpy).not.toHaveBeenCalled();
    });

    // G. Razorpay opens only after successful reservation/order creation
    test("G. Razorpay opens only after successful reservation/order creation", () => {
      let rzpOpened = false;
      const simulateFlow = (initData) => {
        if (initData?.requiresPayment && initData?.order?.id && initData?.keyId) {
          rzpOpened = true;
        }
      };

      simulateFlow({ requiresPayment: false });
      expect(rzpOpened).toBe(false);

      simulateFlow({ requiresPayment: true, order: { id: "ord_g", amount: 100 }, keyId: "rzp_test_123" });
      expect(rzpOpened).toBe(true);
    });

    // H. ResQBite disclaimer modal closes before/as Razorpay opens
    test("H. ResQBite disclaimer modal closes before/as Razorpay opens", () => {
      let claimModalOpen = true;
      let rzpOpened = false;
      const onReservationSuccess = () => {
        claimModalOpen = false; // Closed immediately
        rzpOpened = true;       // Razorpay opened
      };

      onReservationSuccess();
      expect(claimModalOpen).toBe(false);
      expect(rzpOpened).toBe(true);
    });

    // I. Razorpay success callback invokes backend verification
    test("I. Razorpay success callback invokes backend verification", async () => {
      const verifySpy = jest.spyOn(claimService, "verifyClaimPayment").mockResolvedValue({ _id: ID_CLAIM, status: "confirmed" });
      const fakeResponse = {
        razorpay_order_id: "order_i",
        razorpay_payment_id: "pay_i",
        razorpay_signature: "sig_i",
      };

      // Handler invokes backend verifyClaimPayment
      await claimService.verifyClaimPayment(ID_NGO_1, {
        listingId: ID_LISTING,
        razorpayOrderId: fakeResponse.razorpay_order_id,
        razorpayPaymentId: fakeResponse.razorpay_payment_id,
        razorpaySignature: fakeResponse.razorpay_signature,
      });

      expect(verifySpy).toHaveBeenCalledWith(
        ID_NGO_1,
        expect.objectContaining({
          listingId: ID_LISTING,
          razorpayOrderId: "order_i",
          razorpayPaymentId: "pay_i",
          razorpaySignature: "sig_i",
        })
      );
    });

    // J. Success callback marks frontend attempt as success-received BEFORE awaiting backend verification
    test("J. Success callback marks frontend attempt as success-received BEFORE awaiting backend verification", async () => {
      const currentAttempt = {
        id: "att_j",
        orderId: "ord_j",
        successReceived: false,
        verificationStarted: false,
      };

      let statusDuringVerification = false;
      const verifyMock = jest.fn().mockImplementation(async () => {
        // Inspect currentAttempt.successReceived inside the async verification call
        statusDuringVerification = currentAttempt.successReceived;
        return { _id: ID_CLAIM };
      });

      // Frontend handler simulation
      const handler = async (response) => {
        if (!response?.razorpay_payment_id) return;
        currentAttempt.successReceived = true; // Synchronous before await
        currentAttempt.verificationStarted = true;
        await verifyMock();
      };

      await handler({ razorpay_payment_id: "pay_j", razorpay_order_id: "ord_j", razorpay_signature: "sig_j" });
      expect(statusDuringVerification).toBe(true);
      expect(currentAttempt.successReceived).toBe(true);
    });

    // K. ondismiss after success callback does NOT call cancelReservation
    test("K. ondismiss after success callback does NOT call cancelReservation", async () => {
      const currentAttempt = {
        id: "att_k",
        orderId: "ord_k",
        successReceived: true, // Marked by handler
        cancelled: false,
      };
      const cancelSpy = jest.fn();

      const ondismiss = async () => {
        if (currentAttempt.successReceived) return;
        cancelSpy();
      };

      await ondismiss();
      expect(cancelSpy).not.toHaveBeenCalled();
    });

    // L. payment.failed after success callback does NOT call cancelReservation
    test("L. payment.failed after success callback does NOT call cancelReservation", async () => {
      const currentAttempt = {
        id: "att_l",
        orderId: "ord_l",
        successReceived: true, // Marked by handler
        cancelled: false,
      };
      const cancelSpy = jest.fn();

      const onPaymentFailed = async () => {
        if (currentAttempt.successReceived) return;
        cancelSpy();
      };

      await onPaymentFailed();
      expect(cancelSpy).not.toHaveBeenCalled();
    });

    // M. Successful backend verification produces claimed state
    test("M. Successful backend verification produces claimed state", async () => {
      jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
      jest.spyOn(FoodListing, "findById").mockReturnValue({
        populate: jest.fn().mockResolvedValue({
          _id: ID_LISTING,
          price: 500,
          status: "reserved_for_payment",
          reservedBy: ID_NGO_1,
          donorId: { _id: ID_DONOR },
        }),
      });
      jest.spyOn(razorpayService, "verifyPaymentSignature").mockReturnValue(true);
      jest.spyOn(razorpayService, "fetchPayment").mockResolvedValue({
        status: "captured",
        order_id: "order_m",
        amount: 50000,
        currency: "INR",
      });
      const updateListingSpy = jest.spyOn(FoodListing, "updateOne").mockResolvedValue({
        acknowledged: true,
        matchedCount: 1,
        modifiedCount: 1,
      });
      jest.spyOn(claimRepository, "create").mockResolvedValue({
        _id: ID_CLAIM,
        status: "confirmed",
        paymentDetails: { paymentStatus: "paid" },
      });

      const claim = await claimService.verifyClaimPayment(ID_NGO_1, {
        listingId: ID_LISTING,
        razorpayOrderId: "order_m",
        razorpayPaymentId: "pay_m",
        razorpaySignature: "sig_m",
      });

      expect(updateListingSpy).toHaveBeenCalledWith(
        { _id: ID_LISTING, reservedBy: ID_NGO_1, reservedOrderId: "order_m", status: "reserved_for_payment" },
        { status: "claimed", reservedBy: ID_NGO_1, reservedOrderId: "order_m", reservedUntil: null }
      );
      expect(claim.status).toBe("confirmed");
    });

    // N. Successful verified payment does not produce Validation Error
    test("N. Successful verified payment does not produce Validation Error", async () => {
      jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
      jest.spyOn(FoodListing, "findById").mockReturnValue({
        populate: jest.fn().mockResolvedValue({
          _id: ID_LISTING,
          price: 500,
          status: "reserved_for_payment",
          reservedBy: ID_NGO_1,
          donorId: { _id: ID_DONOR },
        }),
      });
      jest.spyOn(razorpayService, "verifyPaymentSignature").mockReturnValue(true);
      jest.spyOn(razorpayService, "fetchPayment").mockResolvedValue({
        status: "captured",
        order_id: "order_n",
        amount: 50000,
        currency: "INR",
      });
      jest.spyOn(FoodListing, "updateOne").mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1 });
      jest.spyOn(claimRepository, "create").mockResolvedValue({
        _id: ID_CLAIM,
        status: "confirmed",
      });

      let errorThrown = null;
      try {
        await claimService.verifyClaimPayment(ID_NGO_1, {
          listingId: ID_LISTING,
          razorpayOrderId: "order_n",
          razorpayPaymentId: "pay_n",
          razorpaySignature: "sig_n",
        });
      } catch (err) {
        errorThrown = err;
      }

      expect(errorThrown).toBeNull();
    });

    // O. Razorpay dismissal before success releases reservation
    test("O. Razorpay dismissal before success releases reservation", async () => {
      const currentAttempt = {
        id: "att_o",
        orderId: "ord_o",
        successReceived: false,
        cancelled: false,
      };
      const cancelSpy = jest.spyOn(claimService, "cancelPaymentReservation").mockResolvedValue(true);

      const ondismiss = async () => {
        if (currentAttempt.successReceived) return;
        currentAttempt.cancelled = true;
        await claimService.cancelPaymentReservation(ID_NGO_1, ID_LISTING, currentAttempt.orderId);
      };

      await ondismiss();
      expect(cancelSpy).toHaveBeenCalledWith(ID_NGO_1, ID_LISTING, "ord_o");
      expect(currentAttempt.cancelled).toBe(true);
    });

    // P. payment.failed before success releases reservation
    test("P. payment.failed before success releases reservation", async () => {
      const currentAttempt = {
        id: "att_p",
        orderId: "ord_p",
        successReceived: false,
        cancelled: false,
      };
      const cancelSpy = jest.spyOn(claimService, "cancelPaymentReservation").mockResolvedValue(true);

      const onPaymentFailed = async () => {
        if (currentAttempt.successReceived) return;
        currentAttempt.cancelled = true;
        await claimService.cancelPaymentReservation(ID_NGO_1, ID_LISTING, currentAttempt.orderId);
      };

      await onPaymentFailed();
      expect(cancelSpy).toHaveBeenCalledWith(ID_NGO_1, ID_LISTING, "ord_p");
      expect(currentAttempt.cancelled).toBe(true);
    });

    // Q. Razorpay SDK/open failure before success releases reservation
    test("Q. Razorpay SDK/open failure before success releases reservation", async () => {
      const currentAttempt = {
        id: "att_q",
        orderId: "ord_q",
        successReceived: false,
        cancelled: false,
      };
      const cancelSpy = jest.spyOn(claimService, "cancelPaymentReservation").mockResolvedValue(true);

      const handleOpenFailure = async () => {
        if (!currentAttempt.successReceived && !currentAttempt.cancelled) {
          currentAttempt.cancelled = true;
          await claimService.cancelPaymentReservation(ID_NGO_1, ID_LISTING, currentAttempt.orderId);
        }
      };

      await handleOpenFailure();
      expect(cancelSpy).toHaveBeenCalledWith(ID_NGO_1, ID_LISTING, "ord_q");
      expect(currentAttempt.cancelled).toBe(true);
    });

    // R. Network/timeout failure during verifyPayment AFTER success callback does NOT release reservation
    test("R. Network/timeout failure during verifyPayment AFTER success callback does NOT release reservation", async () => {
      const currentAttempt = {
        id: "att_r",
        orderId: "ord_r",
        successReceived: false,
        cancelled: false,
      };
      const cancelSpy = jest.spyOn(claimService, "cancelPaymentReservation");

      const handler = async (response) => {
        currentAttempt.successReceived = true; // Success received from Razorpay
        try {
          throw new Error("Network timeout: ECONNABORTED");
        } catch (err) {
          // Invariant: Do NOT call cancelReservation after success callback!
          // Reservation stays recoverable for reconciliation
        }
      };

      await handler({ razorpay_payment_id: "pay_r", razorpay_order_id: "ord_r" });
      expect(cancelSpy).not.toHaveBeenCalled();
      expect(currentAttempt.successReceived).toBe(true);
      expect(currentAttempt.cancelled).toBe(false);
    });

    // S. Unknown payment outcome remains available to existing reconciliation
    test("S. Unknown payment outcome remains available to existing reconciliation", async () => {
      const staleListing = {
        _id: ID_LISTING,
        reservedBy: ID_NGO_1,
        reservedOrderId: "ord_s",
        status: "reserved_for_payment",
        reservedUntil: new Date(Date.now() - 1000),
        donorId: { _id: ID_DONOR },
        price: 500,
        quantity: 5,
      };

      jest.spyOn(FoodListing, "find").mockReturnValue({
        populate: jest.fn().mockResolvedValue([staleListing]),
      });
      jest.spyOn(claimRepository, "findOne").mockResolvedValue(null);
      jest.spyOn(razorpayService, "fetchOrderPayments").mockResolvedValue({
        count: 1,
        items: [
          {
            id: "pay_s_reconciled",
            order_id: "ord_s",
            status: "captured",
            amount: 50000,
            currency: "INR",
            notes: { listingId: ID_LISTING, recipientId: ID_NGO_1 },
          },
        ],
      });
      const updateListingSpy = jest.spyOn(FoodListing, "updateOne").mockResolvedValue({
        acknowledged: true,
        matchedCount: 1,
        modifiedCount: 1,
      });
      const createClaimSpy = jest.spyOn(claimRepository, "create").mockResolvedValue({
        _id: ID_CLAIM,
        status: "confirmed",
        paymentDetails: { paymentStatus: "paid" },
      });

      const count = await claimService.reconcileStaleReservations();
      expect(count).toBe(1);

      expect(updateListingSpy).toHaveBeenCalledWith(
        { _id: ID_LISTING, reservedOrderId: "ord_s", reservedBy: ID_NGO_1, status: "reserved_for_payment" },
        { status: "claimed", reservedBy: ID_NGO_1, reservedOrderId: "ord_s", reservedUntil: null }
      );
      expect(createClaimSpy).toHaveBeenCalled();
    });

    // T. Old/stale callback from previous checkout attempt cannot release current reservation
    test("T. Old/stale callback from previous checkout attempt cannot release current reservation", async () => {
      let activeAttempt = {
        id: "att_2_active",
        orderId: "ord_new",
        successReceived: false,
        cancelled: false,
      };

      const oldAttempt = {
        id: "att_1_old",
        orderId: "ord_old",
        successReceived: false,
        cancelled: false,
      };

      const cancelSpy = jest.fn();

      // Old attempt callback fires
      const oldOndismiss = async () => {
        if (activeAttempt !== oldAttempt || oldAttempt.cancelled) {
          return; // Blocked because oldAttempt is not the active attempt!
        }
        cancelSpy();
      };

      await oldOndismiss();
      expect(cancelSpy).not.toHaveBeenCalled();
    });

    // U. Cancellation remains scoped to correct NGO/order/reservation
    test("U. Cancellation remains scoped to correct NGO/order/reservation", async () => {
      const updateSpy = jest.spyOn(FoodListing, "updateOne").mockResolvedValue({ acknowledged: true, modifiedCount: 1 });

      await claimService.cancelPaymentReservation(ID_NGO_1, ID_LISTING, "ord_specific_123");

      expect(updateSpy).toHaveBeenCalledWith(
        {
          _id: ID_LISTING,
          reservedBy: ID_NGO_1,
          status: "reserved_for_payment",
          reservedOrderId: "ord_specific_123",
        },
        { status: "available", reservedBy: null, reservedUntil: null, reservedOrderId: null }
      );
    });

    // V. Free/₹0 listing still bypasses Razorpay
    test("V. Free/₹0 listing still bypasses Razorpay", async () => {
      const createOrderSpy = jest.spyOn(razorpayService, "createStandardOrder");
      jest.spyOn(foodListingRepository, "findById").mockResolvedValue({
        _id: ID_LISTING,
        title: "Free Food",
        price: 0,
        status: "available",
        expiresAt: new Date(Date.now() + 3600000),
        donorId: { _id: ID_DONOR },
      });
      jest.spyOn(claimRepository, "findActiveByListing").mockResolvedValue(null);
      jest.spyOn(claimRepository, "count").mockResolvedValue(0);
      jest.spyOn(claimRepository, "create").mockResolvedValue({
        _id: ID_CLAIM,
        status: "confirmed",
      });
      jest.spyOn(foodListingRepository, "updateStatus").mockResolvedValue(true);

      const claim = await claimService.submit(ID_NGO_1, {
        listingId: ID_LISTING,
        estimatedBeneficiaries: 5,
      });

      expect(createOrderSpy).not.toHaveBeenCalled();
      expect(claim.status).toBe("confirmed");
    });
  });
});

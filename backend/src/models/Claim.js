import mongoose from "mongoose";

const { Schema } = mongoose;

const statusHistorySchema = new Schema(
  {
    status: { type: String, required: true },
    changedBy: { type: Schema.Types.ObjectId, ref: "User" },
    note: { type: String, trim: true },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const claimSchema = new Schema(
  {
    listingId: {
      type: Schema.Types.ObjectId,
      ref: "FoodListing",
      required: [true, "Listing reference is required"],
    },
    ngoId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "NGO reference is required"],
    },
    volunteerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    donorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    /**
     * Claim lifecycle:
     *   pending      → NGO submitted claim, awaiting donor confirmation
     *   confirmed    → Donor confirmed the claim
     *   rejected     → Donor rejected the claim
     *   assigned     → Volunteer has been assigned for pickup/delivery
     *   picked_up    → Volunteer marked food as picked up
     *   delivered    → Volunteer marked delivery complete
     *   cancelled    → NGO or admin cancelled the claim
     */
    status: {
      type: String,
      enum: [
        "pending",
        "confirmed",
        "rejected",
        "assigned",
        "picked_up",
        "delivered",
        "cancelled",
        "rejected_at_pickup",
        "ngo_rejected",
        "expired",
      ],
      default: "pending",
    },

    // ─── Payment & Internal Donor Settlement Ledger Details ───────────────────
    paymentDetails: {
      razorpayOrderId: { type: String, default: null },
      razorpayPaymentId: { type: String, default: null },
      razorpayRefundId: { type: String, default: null },
      // Retained for historical claims compatibility; new claims leave null
      razorpayTransferId: { type: String, default: null },
      totalAmount: { type: Number, default: 0 },
      platformFee: { type: Number, default: 0 },
      donorAmount: { type: Number, default: 0 },
      paymentStatus: {
        type: String,
        enum: ["unpaid", "pending", "paid", "failed", "refund_pending", "refunded"],
        default: "unpaid",
      },
      /**
       * Internal Ledger Donor Payout State:
       *   PENDING  → NGO payment captured, claim in progress
       *   CREDITED → Food delivery complete, earnings credited to ResQBite internal ledger
       *   SETTLED  → Admin recorded manual external bank settlement
       *   REFUNDED → Claim cancelled/rejected/expired, NGO refunded
       */
      donorAmountState: {
        type: String,
        enum: ["PENDING", "CREDITED", "REFUNDED", "SETTLED"],
        default: "PENDING",
      },
      // Represents internal ledger credit status (no real Razorpay transfer/escrow)
      escrowReleased: { type: Boolean, default: false },
      releasedAt: { type: Date, default: null },
      refundedAt: { type: Date, default: null },
      settledAt: { type: Date, default: null },
      settlementReference: { type: String, default: null },
      settlementMethod: { type: String, default: null },
      settlementNotes: { type: String, default: null },
    },

    // Status transition history for audit trail

    statusHistory: [statusHistorySchema],

    // NGO notes on why they're claiming
    ngoNote: {
      type: String,
      trim: true,
      maxlength: [500, "Note must be at most 500 characters"],
    },

    // Estimated beneficiaries count provided by NGO
    estimatedBeneficiaries: {
      type: Number,
      min: [1, "Beneficiaries count must be at least 1"],
    },

    // Donor response
    donorNote: {
      type: String,
      trim: true,
      maxlength: [500, "Donor note must be at most 500 characters"],
    },
    confirmedAt: { type: Date },
    rejectedAt: { type: Date },

    // Volunteer tracking
    assignedAt: { type: Date },
    pickedUpAt: { type: Date },
    deliveredAt: { type: Date },
    deliveryProofImage: {
      url: { type: String },
      publicId: { type: String },
    },
    volunteerNote: {
      type: String,
      trim: true,
      maxlength: [300, "Volunteer note must be at most 300 characters"],
    },

    // ─── Pickup Rejection Details (Volunteer Inspection) ─────────────────────
    pickupRejectionReason: { type: String, trim: true },
    pickupRejectionPhoto: {
      url: { type: String },
      publicId: { type: String },
    },
    pickupRejectionComments: { type: String, trim: true },
    pickupRejectionOtp: { type: String, trim: true },
    pickupRejectionVerifiedAt: { type: Date },

    // ─── OTP Fields (random, generated on demand, stored for validation) ─────
    pickupOtp:             { type: String, trim: true, default: null }, // donor → agent (accept pickup)
    rejectionOtp:          { type: String, trim: true, default: null }, // donor → agent (reject pickup)
    deliveryOtp:           { type: String, trim: true, default: null }, // recipient → agent (confirm delivery)
    deliveryRejectionOtp:  { type: String, trim: true, default: null }, // agent → recipient (reject delivery)

    // ─── NGO Final Inspection Details ─────────────────────────────────────────
    ngoInspectionStatus: {
      type: String,
      enum: ["accepted", "rejected", null],
      default: null,
    },
    ngoRejectionReason: {
      type: String,
      enum: [
        "food_spoiled",
        "damaged_during_transport",
        "arrived_after_expiry",
        "wrong_quantity",
        "packaging_damaged",
        "other",
        null,
      ],
      default: null,
    },
    ngoRejectionComments: { type: String, trim: true },
    ngoInspectedAt: { type: Date },

    // Volunteer payout & trip tracking
    stipendAmount: {
      type: Number,
      default: null,
      min: 0,
    },
    distanceKm: {
      type: Number,
      default: 0,
    },
    totalTripDistance: {
      type: Number,
      default: null,
    },
    acceptedAt: { type: Date, default: null },
    initialVolunteerLocation: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    currentVolunteerLocation: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      heading: { type: Number, default: null },
      updatedAt: { type: Date, default: null },
    },
    locationUpdatedAt: { type: Date, default: null },
    initialCalculationDone: { type: Boolean, default: false },
    payoutStatus: {
      type: String,
      enum: ["pending", "credited", "failed"],
      default: "pending",
    },

    // NGO Rating for Volunteer
    volunteerRating: {
      rating: { type: Number, min: 1, max: 5, default: null },
      feedback: { type: String, trim: true, default: "" },
      ratedAt: { type: Date, default: null },
    },

    // Soft delete
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes
claimSchema.index({ listingId: 1, status: 1 });
claimSchema.index({ ngoId: 1, status: 1 });
claimSchema.index({ volunteerId: 1, status: 1 });
claimSchema.index({ donorId: 1, status: 1 });
claimSchema.index({ createdAt: -1 });
claimSchema.index(
  { "paymentDetails.razorpayOrderId": 1 },
  {
    unique: true,
    partialFilterExpression: {
      "paymentDetails.razorpayOrderId": { $type: "string" },
    },
  }
);
claimSchema.index(
  { "paymentDetails.razorpayPaymentId": 1 },
  {
    unique: true,
    partialFilterExpression: {
      "paymentDetails.razorpayPaymentId": { $type: "string" },
    },
  }
);
claimSchema.index({ "paymentDetails.paymentStatus": 1 });
claimSchema.index({ "paymentDetails.donorAmountState": 1 });

// Only one active (non-rejected/cancelled) claim per listing at a time
claimSchema.index(
  { listingId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ["pending", "confirmed", "assigned", "picked_up"] },
      deletedAt: null,
    },
    name: "unique_active_claim_per_listing",
  }
);

// Pre-save: record status change to history
claimSchema.pre("save", function (next) {
  if (this.isModified("status")) {
    this.statusHistory.push({
      status: this.status,
      timestamp: new Date(),
    });
  }
  next();
});

// Exclude deleted claims from regular queries
claimSchema.pre(/^find/, function (next) {
  if (this.getOptions().includeDeleted) return next();
  this.where({ deletedAt: null });
  next();
});

export const Claim = mongoose.model("Claim", claimSchema);

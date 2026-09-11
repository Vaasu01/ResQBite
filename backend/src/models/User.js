import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import crypto from "crypto";

const { Schema } = mongoose;

const addressSchema = new Schema(
  {
    street: { type: String, trim: true },
    landmark: { type: String, trim: true, default: "" },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    pincode: { type: String, trim: true },
    country: { type: String, trim: true, default: "India" },
  },
  { _id: false }
);

const userSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: [100, "Name must be at most 100 characters"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Please provide a valid email address"],
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [8, "Password must be at least 8 characters"],
      select: false,
    },
    role: {
      type: String,
      enum: ["admin", "donor", "ngo", "volunteer"],
      required: [true, "Role is required"],
    },
    status: {
      type: String,
      enum: ["pending", "active", "suspended", "rejected"],
      default: "pending",
    },

    // ─── Donor Self-Declared Bank Details ──────────────────────────────────
    razorpayAccountId: { type: String, default: null }, // Legacy field from obsolete Route architecture — unused in Standard Checkout
    bankDetails: {
      accountHolderName: { type: String, trim: true },
      accountNumber: { type: String, trim: true, select: false },
      accountNumberMasked: { type: String, trim: true },
      ifscCode: { type: String, trim: true },
      upiId: { type: String, trim: true },
      verificationStatus: {
        type: String,
        enum: ["NOT_PROVIDED", "SELF_DECLARED"],
        default: "NOT_PROVIDED",
      },
      isVerified: { type: Boolean, default: false },
      selfDeclaredAt: { type: Date, default: null },
    },
    onboardingStep: {
      type: String,
      enum: ["registered", "bank_pending", "bank_provided", "bank_verified"],
      default: "registered",
    },

    // ─── Email verification ───────────────────────────────────────────────────

    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    emailVerificationToken: { type: String, select: false },
    emailVerificationExpires: { type: Date, select: false },

    phone: {
      type: String,
      trim: true,
      match: [/^\+?[\d\s\-().]{7,20}$/, "Please provide a valid phone number"],
    },

    // Organization details (donor / ngo)
    organizationName: {
      type: String,
      trim: true,
      maxlength: [200, "Organization name must be at most 200 characters"],
    },
    beneficiaryCapacity: {
      type: Number,
      min: [1, "Beneficiary capacity must be at least 1"],
    },
    donorType: {
      type: String,
      enum: ["restaurant", "hotel", "bakery", "event_organizer", "caterer", "household", "other", null, ""],
      default: undefined,
    },
    registrationNumber: { type: String, trim: true },
    website: { type: String, trim: true },
    bio: {
      type: String,
      trim: true,
      maxlength: [500, "Bio must be at most 500 characters"],
    },

    // Address and geolocation
    address: addressSchema,
    location: {
      type: { type: String, enum: ["Point"], default: "Point" },
      coordinates: { type: [Number], default: [0, 0] }, // [longitude, latitude]
    },

    // Profile image
    avatar: {
      url: { type: String, default: null },
      publicId: { type: String, default: null },
    },

    // Volunteer Wallet & Earnings (Step 12)
    walletBalance: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalEarned: {
      type: Number,
      default: 0,
      min: 0,
    },
    payoutDetails: {
      upiId: { type: String, default: "" },
      bankAccount: { type: String, default: "" },
      ifscCode: { type: String, default: "" },
      accountHolderName: { type: String, default: "" },
    },

    // Volunteer Rating stats
    averageRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    totalRatingsCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Password reset
    passwordResetToken: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },

    // ─── Refresh tokens — stored as SHA-256 hashes ────────────────────────────
    // We never store the raw refresh token; only its sha256 hex digest.
    // On lookup we hash the incoming token and compare against stored hashes.
    refreshTokenHashes: {
      type: [String],
      select: false,
      default: [],
    },

    // Last login tracking
    lastLoginAt: { type: Date },
    lastLoginIp: { type: String },

    // Red Flag System
    redFlagCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    redFlagHistory: [
      {
        reason: { type: String, required: true },
        comments: { type: String, default: "" },
        photoUrl: { type: String, default: "" },
        reportedBy: { type: Schema.Types.ObjectId, ref: "User" },
        claimId: { type: Schema.Types.ObjectId, ref: "Claim" },
        type: {
          type: String,
          enum: [
            "donor_pickup_rejection",
            "volunteer_transport_rejection",
            "ngo_final_rejection",
            "volunteer_expired_delivery",
            "volunteer_expired_task",
          ],
        },
        timestamp: { type: Date, default: Date.now },
      },
    ],
    suspendedAt: { type: Date, default: null },
    suspendedUntil: { type: Date, default: null },
    suspensionReason: { type: String, default: "" },

    // Soft delete
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ─── Indexes ──────────────────────────────────────────────────────────────────
userSchema.index({ location: "2dsphere" });
userSchema.index({ email: 1 });
userSchema.index({ role: 1, status: 1 });
userSchema.index({ createdAt: -1 });

// ─── Virtual: full address string ─────────────────────────────────────────────
userSchema.virtual("fullAddress").get(function () {
  if (!this.address) return "";
  const { street, city, state, pincode, country } = this.address;
  return [street, city, state, pincode, country].filter(Boolean).join(", ");
});

// ─── Pre-save: hash password ──────────────────────────────────────────────────
userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// ─── Instance: compare plain password ────────────────────────────────────────
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// ─── Instance: hash a refresh token for storage ───────────────────────────────
userSchema.methods._hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

// ─── Instance: add a refresh token (stored as hash) ──────────────────────────
userSchema.methods.addRefreshToken = function (rawToken) {
  if (!Array.isArray(this.refreshTokenHashes)) {
    this.refreshTokenHashes = [];
  }
  const hash = this._hashToken(rawToken);
  // Keep at most 5 concurrent sessions
  if (this.refreshTokenHashes.length >= 5) {
    this.refreshTokenHashes.shift();
  }
  this.refreshTokenHashes.push(hash);
};

// ─── Instance: check if raw token is valid ───────────────────────────────────
userSchema.methods.hasRefreshToken = function (rawToken) {
  if (!Array.isArray(this.refreshTokenHashes)) return false;
  const hash = this._hashToken(rawToken);
  return this.refreshTokenHashes.includes(hash);
};

// ─── Instance: remove a specific refresh token by raw value ──────────────────
userSchema.methods.removeRefreshToken = function (rawToken) {
  if (!Array.isArray(this.refreshTokenHashes)) return;
  const hash = this._hashToken(rawToken);
  this.refreshTokenHashes = this.refreshTokenHashes.filter((h) => h !== hash);
};

// ─── Instance: invalidate all sessions ───────────────────────────────────────
userSchema.methods.clearAllRefreshTokens = function () {
  this.refreshTokenHashes = [];
};

// ─── Instance: create a hashed password reset token ──────────────────────────
userSchema.methods.createPasswordResetToken = function () {
  const resetToken = crypto.randomBytes(32).toString("hex");
  this.passwordResetToken = crypto
    .createHash("sha256")
    .update(resetToken)
    .digest("hex");
  this.passwordResetExpires = new Date(
    Date.now() +
      parseInt(process.env.PASSWORD_RESET_EXPIRES_MINUTES || "30", 10) * 60 * 1000
  );
  return resetToken; // Return unhashed — send in email
};

// ─── Instance: create an email verification token ────────────────────────────
userSchema.methods.createEmailVerificationToken = function () {
  const verifyToken = crypto.randomBytes(32).toString("hex");
  this.emailVerificationToken = crypto
    .createHash("sha256")
    .update(verifyToken)
    .digest("hex");
  this.emailVerificationExpires = new Date(
    Date.now() +
      parseInt(process.env.EMAIL_VERIFY_EXPIRES_MINUTES || "1440", 10) * 60 * 1000
  ); // Default 24 hours
  return verifyToken; // Return unhashed — send in email
};

// ─── Soft-delete filter ───────────────────────────────────────────────────────
userSchema.pre(/^find/, function (next) {
  if (this.getOptions().includeDeleted) return next();
  this.where({ deletedAt: null });
  next();
});

export const User = mongoose.model("User", userSchema);

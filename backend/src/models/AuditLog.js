import mongoose from "mongoose";

const { Schema } = mongoose;

/**
 * AuditLog — immutable, append-only record of all critical platform actions.
 * Never update or delete these records.
 */
const auditLogSchema = new Schema(
  {
    action: {
      type: String,
      required: true,
      enum: [
        // Auth
        "user.register",
        "user.login",
        "user.logout",
        "user.password_reset_request",
        "user.password_reset",
        "user.password_reset_via_otp",
        "user.password_changed",
        "user.token_refresh",
        "user.email_verification_sent",
        "user.email_verified",
        "user.contact_info_updated",
        // Admin — user management
        "admin.user_approved",
        "admin.user_suspended",
        "admin.user_rejected",
        "admin.user_deleted",
        "admin.role_changed",
        "admin.ngo_suspended_from_report",
        "admin.volunteer_suspended_from_report",
        "admin.report_cancelled",
        "admin.donor_settlement_processed",
        // Food listings
        "listing.created",
        "listing.updated",
        "listing.deleted",
        "listing.cancelled_and_deleted",
        "listing.status_changed",
        // Claims
        "claim.submitted",
        "claim.confirmed",
        "claim.paid_and_confirmed",
        "claim.rejected",
        "claim.volunteer_assigned",
        "claim.picked_up",
        "claim.delivered",
        "claim.cancelled",
        "claim.pickup_rejected",
        "claim.ngo_rejected",
        "donor.warning_sent",
        "donor.suspended",
        "volunteer.warning_sent",
        "volunteer.suspended",
        // Donor & Admin Bank Details
        "donor.bank_details_saved",
        "admin.bank_edit_permission_enabled",
        "admin.bank_details_updated",
        // Uploads
        "upload.image",
        "upload.deleted",
      ],
    },

    actorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    actorRole: {
      type: String,
      enum: ["admin", "donor", "ngo", "volunteer", "system"],
      default: "system",
    },

    targetModel: {
      type: String,
      enum: ["User", "FoodListing", "Claim", null],
      default: null,
    },
    targetId: {
      type: Schema.Types.ObjectId,
      default: null,
    },

    before: { type: Schema.Types.Mixed, default: null },
    after:  { type: Schema.Types.Mixed, default: null },

    ipAddress:    { type: String, default: null },
    userAgent:    { type: String, default: null },
    note:         { type: String, trim: true, maxlength: 500, default: null },
    success:      { type: Boolean, default: true },
    errorMessage: { type: String, default: null },
  },
  { timestamps: true }
);

// ─── Indexes ──────────────────────────────────────────────────────────────────
auditLogSchema.index({ actorId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1,  createdAt: -1 });
auditLogSchema.index({ targetModel: 1, targetId: 1 });
// TTL — auto-delete after 1 year
auditLogSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 365 * 24 * 60 * 60 }
);

// ─── Immutability guard ───────────────────────────────────────────────────────
auditLogSchema.pre(
  ["updateOne", "findOneAndUpdate", "updateMany"],
  function (next) {
    next(new Error("AuditLog records are immutable and cannot be updated."));
  }
);

export const AuditLog = mongoose.model("AuditLog", auditLogSchema);

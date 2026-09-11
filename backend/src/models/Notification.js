import mongoose from "mongoose";

const { Schema } = mongoose;

const notificationSchema = new Schema(
  {
    recipientId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    type: {
      type: String,
      required: true,
      enum: [
        // Auth events
        "account_approved",
        "account_suspended",
        // Listing events
        "listing_created",
        "listing_expiring_soon",
        "listing_expired",
        "listing_cancelled",
        // Claim events
        "claim_submitted",
        "claim_confirmed",
        "claim_rejected",
        "claim_assigned",
        "claim_picked_up",
        "claim_delivered",
        "claim_cancelled",
        // Volunteer events
        "task_available",
        "task_assigned",
        // Admin events
        "user_registered",
        "report_generated",
        // Generic
        "info",
      ],
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },

    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },

    // Optional references
    relatedListing: {
      type: Schema.Types.ObjectId,
      ref: "FoodListing",
      default: null,
    },
    relatedClaim: {
      type: Schema.Types.ObjectId,
      ref: "Claim",
      default: null,
    },
    relatedUser: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // Deep link for frontend navigation
    actionUrl: { type: String, default: null },

    isRead: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
  },
  {
    timestamps: true,
  }
);

// Indexes
notificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 }); // TTL: 30 days

// Mark as read
notificationSchema.methods.markAsRead = function () {
  this.isRead = true;
  this.readAt = new Date();
  return this.save();
};

export const Notification = mongoose.model("Notification", notificationSchema);

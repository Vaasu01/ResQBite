import mongoose from "mongoose";

const { Schema } = mongoose;

const reportSchema = new Schema(
  {
    claimId: {
      type: Schema.Types.ObjectId,
      ref: "Claim",
      required: [true, "Claim reference is required"],
    },
    reporterId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Reporter reference is required"],
    },
    reportedUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    targetType: {
      type: String,
      enum: ["ngo", "volunteer"],
      required: true,
      default: "ngo",
    },
    reason: {
      type: String,
      required: [true, "Report reason is required"],
      trim: true,
      maxlength: [1000, "Reason must be at most 1000 characters"],
    },
    status: {
      type: String,
      enum: ["pending", "action_taken", "dismissed", "cancelled"],
      default: "pending",
    },
    actionTaken: {
      type: String,
      default: null,
    },
    suspendedUntil: {
      type: Date,
      default: null,
    },
    actionNote: {
      type: String,
      default: "",
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolvedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

reportSchema.index({ reporterId: 1 });
reportSchema.index({ reportedUserId: 1 });
reportSchema.index({ claimId: 1 });
reportSchema.index({ status: 1 });
reportSchema.index({ targetType: 1 });

export const Report = mongoose.model("Report", reportSchema);

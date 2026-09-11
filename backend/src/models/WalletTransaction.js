import mongoose from "mongoose";

const walletTransactionSchema = new mongoose.Schema(
  {
    volunteerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    claimId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Claim",
      default: null,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    type: {
      type: String,
      enum: ["delivery_credit", "payout_withdrawal", "bonus_credit"],
      required: true,
    },
    status: {
      type: String,
      enum: ["completed", "pending", "rejected"],
      default: "completed",
    },
    description: {
      type: String,
      default: "",
    },
    payoutMethod: {
      type: String,
      enum: ["upi", "bank_transfer", "system_credit"],
      default: "system_credit",
    },
    paymentDetails: {
      upiId: { type: String, default: "" },
      bankAccount: { type: String, default: "" },
      referenceId: { type: String, default: "" },
    },
  },
  {
    timestamps: true,
  }
);

walletTransactionSchema.index({ volunteerId: 1, createdAt: -1 });
walletTransactionSchema.index({ claimId: 1 });

export const WalletTransaction = mongoose.model(
  "WalletTransaction",
  walletTransactionSchema
);
export default WalletTransaction;

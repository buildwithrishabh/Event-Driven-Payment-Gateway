import mongoose, { mongo } from "mongoose";

const settlementSchema = new mongoose.Schema(
  {
    merchantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Merchant",
      required: true,
      index: true,
    },
    amount: { type: Number, required: true, min: 100 },
    currency: { type: String, default: "INR", uppercase: true },
    status: {
      type: String,
      enum: ["PENDING", "PROCESSING", "SUCCEEDED", "FAILED", "REVERSED"],
      default: "PENDING",
      index: true,
    },
    processorPayoutId: { type: String, default: null, index: true },
    failureReason: { type: String, default: null },
  },
  { timestamps: true },
);

export const Settlement = mongoose.model("Settlement", settlementSchema);

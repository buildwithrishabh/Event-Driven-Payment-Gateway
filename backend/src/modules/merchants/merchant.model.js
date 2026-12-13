import mongoose from "mongoose";

const merchantSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    apiKeyHash: {
      type: String,
      default: null,
      select: false,
    },
    apiKeyPrefix: {
      type: String,
      default: null,
    },
    apiKeyLast4: {
      type: String,
      default: null, // Last 4 chars for ui identification
    },
    apiKeyCreatedAt: {
      type: Date,
      default: null,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
      index: true,
    },
    emailVerificationTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    emailVerificationExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
    webhookUrl: {
      type: String,
      default: null,
    },
    webhookSecret: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ["ACTIVE", "SUSPENDED"],
      default: "ACTIVE",
    },
    role: {
      type: String,
      enum: ["MERCHANT", "ADMIN"],
      default: "MERCHANT",
      index: true,
    },
    kycStatus: {
      type: String,
      enum: ["PENDING", "VERIFIED", "REJECTED"],
      default: "PENDING",
      index: true,
    },
    commissionRateBps: {
      type: Number,
      default: 200, // 200 bps = 2.00% platform fee
      min: 0,
      max: 5000,
    },
    settlementLockVersion: {
      type: Number,
      default: 0,
    },
    bankAccount: {
      beneficiaryName: { type: String, default: null },
      accountNumber: { type: String, default: null },
      ifsc: { type: String, default: null },
      razorpayContactId: { type: String, default: null },
      razorpayFundAccountId: { type: String, default: null },
    },
  },
  {
    timestamps: true,
  },
);

merchantSchema.index(
  { apiKeyHash: 1 },
  {
    unique: true,
    partialFilterExpression: { apiKeyHash: { $type: "string" } },
  },
);

export const Merchant = mongoose.model("Merchant", merchantSchema);

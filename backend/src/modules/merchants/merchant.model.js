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

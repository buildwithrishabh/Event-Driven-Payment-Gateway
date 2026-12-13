import mongoose from "mongoose";

const adminAuditSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Merchant",
      default: null, // null when authenticated via x-admin-key
    },
    actorEmail: { type: String, default: "system-admin-key" },
    action: { type: String, required: true, index: true },
    targetType: {
      type: String,
      enum: ["MERCHANT", "SETTLEMENT", "OUTBOX"],
      required: true,
    },
    targetId: { type: String, required: true, index: true },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
    reason: { type: String, default: null },
  },
  { timestamps: true },
);

adminAuditSchema.pre(
  ["updateOne", "findOneAndUpdate", "deleteOne", "findOneAndDelete"],
  function () {
    throw new Error("AdminAuditLog entries are immutable.");
  },
);

export const AdminAuditLog = mongoose.model("AdminAuditLog", adminAuditSchema);
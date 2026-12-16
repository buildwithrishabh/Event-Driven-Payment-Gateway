import mongoose from "mongoose";
import { LedgerEntry } from "./ledger.model.js";
import { Payment } from "../payments/payment.model.js";

export async function recordCredit(
  { merchantId, paymentId, amount, currency },
  { session } = {},
) {
  // check if entry already exists to ensure idempotency
  let query = LedgerEntry.findOne({
    paymentId,
    type: "CREDIT",
  });

  if (session && typeof query?.session === "function") {
    query = query.session(session);
  }

  const existingentry = await query;
  if (existingentry) {
    return existingentry;
  }

  const payload = {
    merchantId,
    paymentId,
    type: "CREDIT",
    amount,
    currency,
    description: `Payment collected for ${paymentId}`,
  };

  try {
    if (session) {
      const [entry] = await LedgerEntry.create([payload], { session });
      return entry;
    }

    return await LedgerEntry.create(payload);
  } catch (error) {
    // Concurrent call ne abhi insert kar diya ho toh eexising return karo
    if (error.code === 11000 && !session) {
      const duplicate = await LedgerEntry.findOne({
        paymentId,
        type: "CREDIT",
      });
      if (duplicate) return duplicate;
    }
    throw error;
  }
}

export async function recordDebit(
  { merchantId, paymentId, refundId, amount, currency, description },
  { session } = {},
) {
  let query = LedgerEntry.findOne({
    refundId,
    type: "DEBIT",
  });
  if (session && typeof query?.session === "function") {
    query = query.session(session);
  }
  const existing = await query;

  if (existing) {
    return existing;
  }

  const payload = {
    merchantId,
    paymentId,
    refundId,
    type: "DEBIT",
    category: "REFUND_DEBIT",
    amount,
    currency,
    description: description || `Refund debit for ${paymentId}`,
  };

  try {
    if (session) {
      const [entry] = await LedgerEntry.create([payload], { session });
      return entry;
    }

    return await LedgerEntry.create(payload);
  } catch (error) {
    if (error.code === 11000 && !session) {
      const duplicate = await LedgerEntry.findOne({ refundId, type: "DEBIT" });
      if (duplicate) return duplicate;
    }
    throw error;
  }
}

// Calculate current available balance using MongoDB Aggregation Pipeline
export async function getBalance(
  merchantId,
  currency = "INR",
  { session } = {},
) {
  const pipeline = [
    {
      $match: {
        merchantId: new mongoose.Types.ObjectId(merchantId),
        currency,
      },
    },
    {
      $group: {
        _id: "$currency",
        totalCredits: {
          $sum: {
            $cond: [{ $eq: ["$type", "CREDIT"] }, "$amount", 0],
          },
        },
        totalDebits: {
          $sum: {
            $cond: [{ $eq: ["$type", "DEBIT"] }, "$amount", 0],
          },
        },
      },
    },
    {
      $project: {
        currency: "$_id",
        availableBalance: { $subtract: ["$totalCredits", "$totalDebits"] },
        totalCredits: 1,
        totalDebits: 1,
        _id: 0,
      },
    },
  ];

  const agg = LedgerEntry.aggregate(pipeline);
  if (session) agg.session(session);
  const results = await agg;
  return results.length > 0
    ? results[0]
    : { currency, availableBalance: 0, totalCredits: 0, totalDebits: 0 };
}

export async function getLedgerEntries(
  merchantId,
  {
    page = 1,
    limit = 20,
    paymentId,
    type,
    category,
    startDate,
    endDate,
    search,
  } = {},
) {
  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10)));
  const skip = (pageNum - 1) * limitNum;

  const filter = { merchantId };
  if (paymentId) filter.paymentId = paymentId;
  if (type) filter.type = type;
  if (category) filter.category = category;

  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(startDate);
    if (endDate) filter.createdAt.$lte = new Date(endDate);
  }

  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    const orConditions = [{ description: regex }];
    if (mongoose.Types.ObjectId.isValid(search)) {
      orConditions.push(
        { _id: search },
        { paymentId: search },
        { settlementId: search },
      );
    }

    filter.$or = orConditions;
  }

  const [entries, total] = await Promise.all([
    LedgerEntry.find(filter)
      .populate("paymentId", "customerEmail status")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    LedgerEntry.countDocuments(filter),
  ]);
  return {
    data: entries,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    },
  };
}

export async function getAnalytics(merchantId, range = "30d") {
  const days = range === "7d" ? 7 : range === "90d" ? 90 : 30;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const mId = new mongoose.Types.ObjectId(merchantId);

  const [paymentStats, dailyLedger] = await Promise.all([
    // 1. Payment status breakdown + ticket metrics
    Payment.aggregate([
      { $match: { merchantId: mId, createdAt: { $gte: since } } },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          volume: { $sum: "$amount" },
          refunded: { $sum: { $ifNull: ["$refundedAmount", 0] } },
        },
      },
    ]),
    // 2. Daily CREDIT vs DEBIT time series grouped by category
    LedgerEntry.aggregate([
      { $match: { merchantId: mId, createdAt: { $gte: since } } },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            type: "$type",
            category: {
              $ifNull: [
                "$category",
                { $cond: [{ $eq: ["$type", "CREDIT"] }, "PAYMENT_CREDIT", "REFUND_DEBIT"] },
              ],
            },
          },
          total: { $sum: "$amount" },
          count: { $sum: 1 },
        },
      },
      { $sort: { "_id.date": 1 } },
    ]),
  ]);

  return { range, days, paymentStats, dailyLedger };
}

export async function recordPlatformFee(
  { merchantId, paymentId, amount, currency },
  { session } = {},
) {
  if (amount <= 0) return null;
  const existing = await LedgerEntry.findOne({
    paymentId,
    type: "DEBIT",
    category: "PLATFORM_FEE",
  }).session(session || null);

  if (existing) return existing;

  const payload = {
    merchantId,
    paymentId,
    type: "DEBIT",
    category: "PLATFORM_FEE",
    amount,
    currency,
    description: `Platform fee for payment ${paymentId}`,
  };

  const [entry] = await LedgerEntry.create([payload], { session });
  return entry;
}

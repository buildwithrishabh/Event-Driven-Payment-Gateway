import mongoose from "mongoose";
import { Merchant } from "../merchants/merchant.model.js";
import { LedgerEntry } from "../ledger/ledger.model.js";
import { Payment } from "../payments/payment.model.js";
import { OutboxEvent } from "../payments/outbox.model.js";
import { Settlement } from "../../settlement/settlement.model.js";
import { AdminAuditLog } from "./adminAudit.model.js";
import { redisClient } from "../../config/redis.js";
import { logger } from "../../config/logger.js";
import { settlementCounter } from "../../config/metrics.js";
import { decryptText } from "../../utils/crypto.js";
import { paymentQueue } from "../../queues/payment.queue.js";
import { refundQueue } from "../../queues/refund.queue.js";
import { webhookQueue } from "../../queues/webhook.queue.js";
import { emailQueue } from "../../queues/email.queue.js";
import { settlementQueue } from "../../queues/settlement.queue.js";

export async function listMerchants(req, res, next) {
  try {
    const { kycStatus, status, q, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (kycStatus) filter.kycStatus = kycStatus;
    if (status) filter.status = status;
    if (q && String(q).trim()) {
      const escaped = String(q)
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "i");
      filter.$or = [{ name: regex }, { email: regex }];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [merchants, total] = await Promise.all([
      Merchant.find(filter)
        .select("-passwordHash -apiKeyHash -webhookSecret")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Merchant.countDocuments(filter),
    ]);

    const data = merchants.map((m) => ({
      ...m,
      bankAccount: m.bankAccount?.accountNumber
        ? {
            beneficiaryName: m.bankAccount.beneficiaryName,
            ifsc: m.bankAccount.ifsc,
            accountNumberLast4: decryptText(m.bankAccount.accountNumber).slice(-4),
          }
        : null,
    }));

    return res.json({
      data,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateMerchantKyc(req, res, next) {
  try {
    const { kycStatus, reason } = req.body || {};
    if (!["PENDING", "VERIFIED", "REJECTED"].includes(kycStatus)) {
      return res.status(400).json({ error: "Invalid kycStatus" });
    }

    const existing = await Merchant.findById(req.params.id).select(
      "_id name email kycStatus status",
    );
    if (!existing) {
      return res.status(404).json({ error: "Merchant not found" });
    }

    const before = { kycStatus: existing.kycStatus };
    existing.kycStatus = kycStatus;
    await existing.save();

    await AdminAuditLog.create({
      actorId: req.admin?._id || null,
      actorEmail: req.admin?.email || "system-admin-key",
      action: "MERCHANT_KYC_UPDATED",
      targetType: "MERCHANT",
      targetId: existing._id.toString(),
      before,
      after: { kycStatus },
      reason: reason || null,
    });

    return res.json({
      message: "Merchant KYC updated",
      merchant: {
        _id: existing._id,
        name: existing.name,
        email: existing.email,
        kycStatus: existing.kycStatus,
        status: existing.status,
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateMerchantStatus(req, res, next) {
  try {
    const { status, reason } = req.body || {};
    if (!["ACTIVE", "SUSPENDED"].includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }

    const existing = await Merchant.findById(req.params.id).select(
      "+apiKeyHash _id name email status kycStatus",
    );
    if (!existing) {
      return res.status(404).json({ error: "Merchant not found" });
    }

    const before = { status: existing.status };
    existing.status = status;
    await existing.save();

    if (existing.apiKeyHash) {
      await redisClient.del(`auth:merchant:${existing.apiKeyHash}`);
    }

    await AdminAuditLog.create({
      actorId: req.admin?._id || null,
      actorEmail: req.admin?.email || "system-admin-key",
      action: "MERCHANT_STATUS_UPDATED",
      targetType: "MERCHANT",
      targetId: existing._id.toString(),
      before,
      after: { status },
      reason: reason || null,
    });

    return res.json({
      message: "Merchant status updated",
      merchant: {
        _id: existing._id,
        name: existing.name,
        email: existing.email,
        status: existing.status,
        kycStatus: existing.kycStatus,
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateMerchantCommission(req, res, next) {
  try {
    const { commissionRateBps, reason } = req.body || {};
    if (
      typeof commissionRateBps !== "number" ||
      commissionRateBps < 0 ||
      commissionRateBps > 5000
    ) {
      return res
        .status(400)
        .json({ error: "commissionRateBps must be between 0 and 5000" });
    }

    const merchant = await Merchant.findById(req.params.id);
    if (!merchant) return res.status(404).json({ error: "Merchant not found" });

    const before = { commissionRateBps: merchant.commissionRateBps };
    merchant.commissionRateBps = commissionRateBps;
    await merchant.save();

    await AdminAuditLog.create({
      actorId: req.admin?._id || null,
      actorEmail: req.admin?.email || "system-admin-key",
      action: "MERCHANT_COMMISSION_UPDATED",
      targetType: "MERCHANT",
      targetId: merchant._id.toString(),
      before,
      after: { commissionRateBps },
      reason: reason || null,
    });

    return res.json({ _id: merchant._id, commissionRateBps });
  } catch (error) {
    return next(error);
  }
}

export async function getPlatformRevenue(req, res, next) {
  try {
    const [stats] = await LedgerEntry.aggregate([
      { $match: { category: "PLATFORM_FEE" } },
      {
        $group: {
          _id: "$currency",
          totalRevenue: { $sum: "$amount" },
          feeCount: { $sum: 1 },
        },
      },
    ]);

    return res.json({
      currency: stats?._id || "INR",
      totalRevenue: stats?.totalRevenue || 0,
      feeCount: stats?.feeCount || 0,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listSettlements(req, res, next) {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const filter = status ? { status } : {};
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));

    const [rows, total] = await Promise.all([
      Settlement.find(filter)
        .populate("merchantId", "name email bankAccount")
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      Settlement.countDocuments(filter),
    ]);

    const data = rows.map((s) => ({
      ...s,
      merchant: s.merchantId
        ? {
            _id: s.merchantId._id,
            name: s.merchantId.name,
            email: s.merchantId.email,
            bankAccount: s.merchantId.bankAccount?.accountNumber
              ? {
                  beneficiaryName: s.merchantId.bankAccount.beneficiaryName,
                  ifsc: s.merchantId.bankAccount.ifsc,
                  accountNumberLast4: decryptText(
                    s.merchantId.bankAccount.accountNumber,
                  ).slice(-4),
                }
              : null,
          }
        : null,
      merchantId: s.merchantId?._id || s.merchantId,
    }));

    return res.json({
      data,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function approveSettlement(req, res, next) {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const { processorPayoutId, reason } = req.body || {};

    const settlement = await Settlement.findById(req.params.id).session(session);
    if (!settlement) {
      await session.abortTransaction();
      return res.status(404).json({ error: "Settlement not found" });
    }
    if (settlement.status !== "PENDING") {
      await session.abortTransaction();
      return res
        .status(409)
        .json({ error: `Cannot approve settlement in status ${settlement.status}` });
    }

    const before = { status: settlement.status };
    settlement.status = "SUCCEEDED";
    if (processorPayoutId) settlement.processorPayoutId = processorPayoutId;
    await settlement.save({ session });

    await AdminAuditLog.create(
      [
        {
          actorId: req.admin?._id || null,
          actorEmail: req.admin?.email || "system-admin-key",
          action: "SETTLEMENT_APPROVED",
          targetType: "SETTLEMENT",
          targetId: settlement._id.toString(),
          before,
          after: {
            status: settlement.status,
            processorPayoutId: settlement.processorPayoutId,
          },
          reason: reason || null,
        },
      ],
      { session },
    );

    await session.commitTransaction();
    settlementCounter.inc({ status: "SUCCEEDED" });
    logger.info("Admin approved settlement", {
      requestId: req.id,
      settlementId: settlement._id.toString(),
      actorEmail: req.admin?.email || "system-admin-key",
    });
    return res.json({ settlement });
  } catch (error) {
    await session.abortTransaction();
    return next(error);
  } finally {
    session.endSession();
  }
}

export async function failSettlement(req, res, next) {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const { reason } = req.body || {};

    const settlement = await Settlement.findById(req.params.id).session(session);
    if (!settlement) {
      await session.abortTransaction();
      return res.status(404).json({ error: "Settlement not found" });
    }
    if (!["PENDING", "PROCESSING"].includes(settlement.status)) {
      await session.abortTransaction();
      return res
        .status(409)
        .json({ error: `Cannot fail settlement in status ${settlement.status}` });
    }

    const before = { status: settlement.status };
    settlement.status = "FAILED";
    settlement.failureReason = reason || "Failed by admin";
    await settlement.save({ session });

    await LedgerEntry.create(
      [
        {
          merchantId: settlement.merchantId,
          paymentId: null,
          settlementId: settlement._id,
          type: "CREDIT",
          category: "SETTLEMENT_REVERSAL",
          amount: settlement.amount,
          currency: settlement.currency,
          description: `Settlement reversal: ${settlement.failureReason}`,
        },
      ],
      { session },
    );

    await AdminAuditLog.create(
      [
        {
          actorId: req.admin?._id || null,
          actorEmail: req.admin?.email || "system-admin-key",
          action: "SETTLEMENT_FAILED",
          targetType: "SETTLEMENT",
          targetId: settlement._id.toString(),
          before,
          after: {
            status: "FAILED",
            failureReason: settlement.failureReason,
          },
          reason: reason || null,
        },
      ],
      { session },
    );

    await session.commitTransaction();
    settlementCounter.inc({ status: "FAILED" });
    logger.info("Admin failed settlement", {
      requestId: req.id,
      settlementId: settlement._id.toString(),
      actorEmail: req.admin?.email || "system-admin-key",
      reason: settlement.failureReason,
    });
    return res.json({ settlement });
  } catch (error) {
    await session.abortTransaction();
    return next(error);
  } finally {
    session.endSession();
  }
}

export async function getPlatformOverview(req, res, next) {
  try {
    const [gmv, fees, merchantsByKyc, merchantsByStatus, settlementsByStatus] =
      await Promise.all([
        Payment.aggregate([
          { $match: { status: "SUCCEEDED" } },
          {
            $group: {
              _id: null,
              totalGmv: { $sum: "$amount" },
              paymentCount: { $sum: 1 },
            },
          },
        ]),
        LedgerEntry.aggregate([
          { $match: { category: "PLATFORM_FEE" } },
          {
            $group: {
              _id: null,
              totalFees: { $sum: "$amount" },
              feeCount: { $sum: 1 },
            },
          },
        ]),
        Merchant.aggregate([{ $group: { _id: "$kycStatus", count: { $sum: 1 } } }]),
        Merchant.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
        Settlement.aggregate([
          {
            $group: {
              _id: "$status",
              count: { $sum: 1 },
              amount: { $sum: "$amount" },
            },
          },
        ]),
      ]);

    return res.json({
      gmv: gmv[0]?.totalGmv || 0,
      paymentCount: gmv[0]?.paymentCount || 0,
      platformFees: fees[0]?.totalFees || 0,
      feeCount: fees[0]?.feeCount || 0,
      merchantsByKyc,
      merchantsByStatus,
      settlementsByStatus,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listOutboxEvents(req, res, next) {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const filter = status ? { status } : {};
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));

    const [data, total] = await Promise.all([
      OutboxEvent.find(filter)
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      OutboxEvent.countDocuments(filter),
    ]);

    return res.json({
      data,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function retryOutboxEvent(req, res, next) {
  try {
    const event = await OutboxEvent.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ error: "Outbox event not found" });
    }

    const before = { status: event.status, attempts: event.attempts };
    event.status = "PENDING";
    event.nextRetryAt = new Date();
    event.lastError = null;
    await event.save();

    await AdminAuditLog.create({
      actorId: req.admin?._id || null,
      actorEmail: req.admin?.email || "system-admin-key",
      action: "OUTBOX_RETRIED",
      targetType: "OUTBOX",
      targetId: event._id.toString(),
      before,
      after: { status: "PENDING" },
    });

    return res.json({ event });
  } catch (error) {
    return next(error);
  }
}

export async function getQueueHealth(req, res, next) {
  try {
    const [payment, refund, webhook, email, settlement] = await Promise.all([
      paymentQueue.getJobCounts("waiting", "active", "failed", "delayed"),
      refundQueue.getJobCounts("waiting", "active", "failed", "delayed"),
      webhookQueue.getJobCounts("waiting", "active", "failed", "delayed"),
      emailQueue.getJobCounts("waiting", "active", "failed", "delayed"),
      settlementQueue.getJobCounts("waiting", "active", "failed", "delayed"),
    ]);

    return res.json({ payment, refund, webhook, email, settlement });
  } catch (error) {
    return next(error);
  }
}

export async function listAuditLogs(req, res, next) {
  try {
    const { page = 1, limit = 20 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));

    const [data, total] = await Promise.all([
      AdminAuditLog.find()
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      AdminAuditLog.countDocuments(),
    ]);

    return res.json({
      data,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    return next(error);
  }
}

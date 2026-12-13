import { Merchant } from "../merchants/merchant.model.js";
import { LedgerEntry } from "../ledger/ledger.model.js";
import { redisClient } from "../../config/redis.js";
import { decryptText } from "../../utils/crypto.js";

export async function listMerchants(req, res, next) {
  try {
    const { kycStatus, status, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (kycStatus) filter.kycStatus = kycStatus;
    if (status) filter.status = status;

    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10)));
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
    const { kycStatus } = req.body || {};
    if (!["PENDING", "VERIFIED", "REJECTED"].includes(kycStatus)) {
      return res.status(400).json({ error: "Invalid kycStatus" });
    }

    const merchant = await Merchant.findByIdAndUpdate(
      req.params.id,
      { kycStatus },
      { new: true },
    ).select("_id name email kycStatus status");

    if (!merchant) {
      return res.status(404).json({ error: "Merchant not found" });
    }

    return res.json({ message: "Merchant KYC updated", merchant });
  } catch (error) {
    return next(error);
  }
}

export async function updateMerchantStatus(req, res, next) {
  try {
    const { status } = req.body || {};
    if (!["ACTIVE", "SUSPENDED"].includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }

    const merchant = await Merchant.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true },
    ).select("+apiKeyHash _id name email status kycStatus");

    if (!merchant) {
      return res.status(404).json({ error: "Merchant not found" });
    }

    if (merchant.apiKeyHash) {
      await redisClient.del(`auth:merchant:${merchant.apiKeyHash}`);
    }

    return res.json({
      message: "Merchant status updated",
      merchant: {
        _id: merchant._id,
        name: merchant.name,
        email: merchant.email,
        status: merchant.status,
        kycStatus: merchant.kycStatus,
      },
    });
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

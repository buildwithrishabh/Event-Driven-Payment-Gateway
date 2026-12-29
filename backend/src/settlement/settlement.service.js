import mongoose from "mongoose";
import { Settlement } from "./settlement.model.js";
import { Merchant } from "../modules/merchants/merchant.model.js";
import { OutboxEvent } from "../modules/payments/outbox.model.js";
import { LedgerEntry } from "../modules/ledger/ledger.model.js";
import { getBalance } from "../modules/ledger/ledger.service.js";

export async function requestSettlement({ merchantId, amount }) {
  const merchant = await Merchant.findById(merchantId);
  if (!merchant || merchant.kycStatus !== "VERIFIED") {
    throw {
      statusCode: 403,
      message: "Merchant KYC must be VERIFIED for settlements.",
    };
  }

  if (!merchant.bankAccount?.accountNumber || !merchant.bankAccount?.ifsc) {
    throw {
      statusCode: 400,
      message: "Merchant bank account is not configured.",
    };
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // 1. Atomic per-merchant lock inside transaction (serializes concurrent payouts)
    await Merchant.findOneAndUpdate(
      { _id: merchantId },
      { $inc: { settlementLockVersion: 1 } },
      { session },
    );

    // 2. Check balance inside the same transaction session
    const { availableBalance } = await getBalance(merchantId, "INR", { session });
    const payoutAmount = amount ? Number(amount) : availableBalance;

    if (payoutAmount < 100 || payoutAmount > availableBalance) {
      throw {
        statusCode: 400,
        message: "Insufficient available balance for settlement.",
      };
    }

    const [settlement] = await Settlement.create(
      [
        {
          merchantId,
          amount: payoutAmount,
          currency: "INR",
          status: "PENDING",
        },
      ],
      { session },
    );

    // Reserving fund immediately in ledger to prevent concurrent double-payouts
    await LedgerEntry.create(
      [
        {
          merchantId,
          paymentId: settlement._id,
          settlementId: settlement._id,
          type: "DEBIT",
          category: "SETTLEMENT_PAYOUT",
          amount: payoutAmount,
          currency: "INR",
          description: `Settlement payout ${settlement._id}`,
        },
      ],
      { session },
    );

    await OutboxEvent.create(
      [
        {
          aggregateType: "SETTLEMENT",
          aggregateId: settlement._id.toString(),
          eventType: "SETTLEMENT_CREATED",
          payload: {
            settlementId: settlement._id.toString(),
            merchantId: merchant._id.toString(),
            status: "PENDING",
          },
        },
      ],
      { session },
    );
    await session.commitTransaction();
    return settlement;
  } catch (error) {
    await session.abortTransaction();
    if (error.code === 112 || error.hasErrorLabel?.("TransientTransactionError")) {
      throw {
        statusCode: 409,
        message: "Another settlement request is in progress. Please retry.",
      };
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function listMerchantSettlements(
  merchantId,
  { page = 1, limit = 20 } = {},
) {
  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10)));
  const skip = (pageNum - 1) * limitNum;

  const [data, total] = await Promise.all([
    Settlement.find({ merchantId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Settlement.countDocuments({ merchantId }),
  ]);

  return {
    data,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
    },
  };
}

export async function reverseSettlementFunds({
  settlementId,
  status = "FAILED",
  reason = "Payout failed",
}) {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const settlement = await Settlement.findOneAndUpdate(
      {
        _id: settlementId,
        status: { $in: ["PENDING", "PROCESSING", "SUCCEEDED"] },
      },
      { $set: { status, failureReason: reason } },
      { new: true, session },
    );

    if (!settlement) {
      await session.abortTransaction();
      return null;
    }

    // Compensating CREDIT entry so reserved funds are returned to merchant's available balance
    await LedgerEntry.create(
      [
        {
          merchantId: settlement.merchantId,
          paymentId: settlement._id,
          settlementId: settlement._id,
          type: "CREDIT",
          category: "SETTLEMENT_REVERSAL",
          amount: settlement.amount,
          currency: settlement.currency,
          description: `Settlement ${status.toLowerCase()} reversal ${settlement._id}: ${reason}`,
        },
      ],
      { session },
    );

    await session.commitTransaction();
    return settlement;
  } catch (error) {
    await session.abortTransaction();
    if (error.code === 112 || error.hasErrorLabel?.("TransientTransactionError")) {
      throw {
        statusCode: 409,
        message: "Another settlement request is in progress. Please retry.",
      };
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

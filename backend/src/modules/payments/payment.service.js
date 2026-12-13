import mongoose from "mongoose";
import { Payment } from "./payment.model.js";
import { Merchant } from "../merchants/merchant.model.js";
import { recordCredit, recordPlatformFee } from "../ledger/ledger.service.js";
import { webhookQueue } from "../../queues/webhook.queue.js";
import { logger } from "../../config/logger.js";

export async function finalizePayment({
  paymentId,
  razorpayPaymentId,
  razorpaySignature,
}) {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // 1. Payment document fetch karna hai is session ke andar
    const payment = await Payment.findById(paymentId).session(session);
    if (!payment) {
      throw new Error("Payment not found");
    }

    // 2. Idempotency check: Agar already SUCCEEDED ho chuka hai, kuch mat karo
    if (payment.status === "SUCCEEDED") {
      await session.abortTransaction();
      return payment;
    }

    // 2b. Terminal state guard: FAILED / CANCELLED payments cannot become SUCCEEDED
    if (payment.status === "FAILED" || payment.status === "CANCELLED") {
      await session.abortTransaction();
      const err = new Error(
        `Cannot finalize payment in terminal status: ${payment.status}`,
      );
      err.statusCode = 400;
      throw err;
    }

    // 3. Merchant commission rate fetch karke fee & netAmount calculate karo
    const merchant = await Merchant.findById(payment.merchantId).session(
      session,
    );
    const rateBps = merchant?.commissionRateBps ?? 200; // default 200 bps = 2.00%
    const feeAmount = Math.round((payment.amount * rateBps) / 10000);
    const netAmount = payment.amount - feeAmount;

    // 4. Payment Status & fee breakdown update karo (In-transaction)
    payment.status = "SUCCEEDED";
    payment.feeAmount = feeAmount;
    payment.netAmount = netAmount;
    if (razorpayPaymentId) payment.razorpayPaymentId = razorpayPaymentId;
    if (razorpaySignature) payment.razorpaySignature = razorpaySignature;
    payment.failureReason = null;
    payment.processingLock = null;
    await payment.save({ session });

    // 5. Gross Credit Ledger Entry insert karo (In-Transaction with same session)
    await recordCredit(
      {
        merchantId: payment.merchantId,
        paymentId: payment._id,
        amount: payment.amount,
        currency: payment.currency,
      },
      { session },
    );

    // 6. Platform Fee Debit Ledger Entry insert karo (In-Transaction with same session)
    if (feeAmount > 0) {
      await recordPlatformFee(
        {
          merchantId: payment.merchantId,
          paymentId: payment._id,
          amount: feeAmount,
          currency: payment.currency,
        },
        { session },
      );
    }

    // 7. Atomic commit: payment update + ledger entries ek sath DB mein commit honge
    await session.commitTransaction();

    // 8. Webhook Notification Enqueue (CRITICAL: Commit ke BAAD hi call karna)
    if (webhookQueue) {
      await webhookQueue.add("send-webhook", {
        merchantId: payment.merchantId.toString(),
        paymentId: payment._id,
        eventType: "payment.succeeded",
        payload: {
          event: "payment.succeeded",
          data: {
            paymentId: payment._id,
            razorpayOrderId: payment.razorpayOrderId,
            razorpayPaymentId: payment.razorpayPaymentId,
            amount: payment.amount,
            feeAmount: payment.feeAmount,
            netAmount: payment.netAmount,
            currency: payment.currency,
            status: "SUCCEEDED",
            createdAt: payment.createdAt,
          },
        },
      });
    }

    return payment;
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    logger.error("Failed to atomically finalize payment", {
      paymentId,
      error: error.message,
    });
    throw error;
  } finally {
    await session.endSession();
  }
}

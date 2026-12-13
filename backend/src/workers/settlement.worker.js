import { Worker } from "bullmq";
import { redisClient } from "../config/redis.js";
import { SETTLEMENT_QUEUE_NAME } from "../queues/settlement.queue.js";
import { Settlement } from "../settlement/settlement.model.js";
import { Merchant } from "../modules/merchants/merchant.model.js";
import { createPayout } from "../modules/processors/razorpay.processor.js";
import { reverseSettlementFunds } from "../settlement/settlement.service.js";
import { decryptText } from "../utils/crypto.js";
import { logger } from "../config/logger.js";
import { settlementCounter } from "../config/metrics.js";

export const settlementWorker = new Worker(
  SETTLEMENT_QUEUE_NAME,
  async (job) => {
    const { settlementId } = job.data;
    logger.info(`🏦 Processing settlement job: ${settlementId}`);

    const settlement = await Settlement.findOneAndUpdate(
      { _id: settlementId, status: "PENDING" },
      { $set: { status: "PROCESSING" } },
      { new: true },
    );

    if (!settlement) {
      logger.warn(`Settlement ${settlementId} already claimed or not found`);
      return;
    }

    try {
      const merchant = await Merchant.findById(settlement.merchantId);
      if (!merchant || !merchant.bankAccount?.accountNumber) {
        throw new Error("Merchant bank account missing for settlement");
      }

      const payout = await createPayout({
        settlementId: settlement._id,
        amount: settlement.amount,
        currency: settlement.currency,
        bankAccount: {
          ...merchant.bankAccount,
          accountNumber: decryptText(merchant.bankAccount.accountNumber),
        },
        merchantName: merchant.name,
        merchantEmail: merchant.email,
      });

      settlement.processorPayoutId = payout.id;
      if (payout.simulated || payout.status === "processed") {
        settlement.status = "SUCCEEDED";
        settlementCounter.inc({ status: "SUCCEEDED" });
      }
      await settlement.save();

      logger.info(`✅ Settlement ${settlement._id} dispatched (${payout.id})`);
    } catch (error) {
      logger.error(`❌ Settlement ${settlement._id} failed: ${error.message}`);
      if (job.attemptsMade + 1 >= (job.opts?.attempts || 3)) {
        await reverseSettlementFunds({
          settlementId: settlement._id,
          status: "FAILED",
          reason: error.message,
        });
        settlementCounter.inc({ status: "FAILED" });
      }
      throw error;
    }
  },
  {
    connection: redisClient,
    concurrency: 5,
  },
);

settlementWorker.on("failed", (job, err) => {
  logger.error(`Settlement job ${job?.id} failed`, { error: err.message });
});

import "dotenv/config";
import dns from "dns";

if (process.env.NODE_ENV !== "production") {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
}

import mongoose from "mongoose";
import { connectDB } from "./config/db.js";
import { redisClient } from "./config/redis.js";
import { logger } from "./config/logger.js";
import { startOutboxRelay } from "./workers/outbox.relay.js";
import { startReconciliationWorker } from "./workers/reconciliation.worker.js";
import { paymentWorker } from "./workers/payment.worker.js";
import { webhookWorker } from "./workers/webhook.worker.js";
import { refundWorker } from "./workers/refund.worker.js";
import { settlementWorker } from "./workers/settlement.worker.js";
import { emailWorker } from "./workers/email.worker.js";

async function startWorker() {
  await connectDB();
  const outBoxTimer = startOutboxRelay(1500);
  const reconciliationTimer = startReconciliationWorker(60000);
  logger.info("⚙️ Background worker process started");

  const shutdown = async (signal) => {
    logger.info(`Worker received ${signal}, shutting down...`);
    const forceTimer = setTimeout(() => {
      logger.error("Worker shutdown timed out, forcefully exiting");
      process.exit(1);
    }, 15000);
    forceTimer.unref?.();

    try {
      clearInterval(outBoxTimer);
      clearInterval(reconciliationTimer);
      await Promise.allSettled([
        paymentWorker.close(),
        webhookWorker.close(),
        refundWorker.close(),
        settlementWorker.close(),
        emailWorker.close(),
      ]);
      await mongoose.connection.close(false);
      await redisClient.quit();
      clearTimeout(forceTimer);
      logger.info("Worker graceful shutdown completed.");
      process.exit(0);
    } catch (err) {
      logger.error("Error during worker shutdown:", err);
      process.exit(1);
    }
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

process.on("unhandledRejection", (reason, promise) => {
  logger.error("Worker Unhandled Rejection:", { reason, promise });
});

process.on("uncaughtException", (error) => {
  logger.error("Worker Uncaught Exception:", {
    error: error.message,
    stack: error.stack,
  });
});

startWorker();

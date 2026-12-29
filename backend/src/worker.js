import "dotenv/config";
import dns from "dns";

if (process.env.NODE_ENV !== "production") {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
}

import http from "node:http";
import mongoose from "mongoose";
import { connectDB } from "./config/db.js";
import { redisClient } from "./config/redis.js";
import { logger } from "./config/logger.js";
import { register, updateQueueMetrics } from "./config/metrics.js";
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

  // Internal metrics & health server for the decoupled worker process
  const workerPort = Number(
    process.env.WORKER_METRICS_PORT || process.env.PORT || 9100,
  );
  const opsServer = http.createServer(async (req, res) => {
    if (req.url === "/health") {
      const redisStatus = redisClient.status === "ready" ? "OK" : "DEGRADED";
      const mongoStatus =
        mongoose.connection.readyState === 1 ? "OK" : "DEGRADED";
      const isHealthy = redisStatus === "OK" && mongoStatus === "OK";
      res.writeHead(isHealthy ? 200 : 503, {
        "Content-Type": "application/json",
      });
      res.end(
        JSON.stringify({
          status: isHealthy ? "OK" : "DEGRADED",
          timeStamp: new Date().toISOString(),
          service: {
            worker: "UP",
            redis: redisStatus,
            mongodb: mongoStatus,
          },
        }),
      );
      return;
    }

    if (req.url === "/metrics") {
      const authHeader = req.headers.authorization || "";
      const token = authHeader.replace("Bearer ", "");
      if (process.env.METRICS_TOKEN && token !== process.env.METRICS_TOKEN) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Unauthorized" }));
        return;
      }

      try {
        await updateQueueMetrics();
        res.writeHead(200, { "Content-Type": register.contentType });
        res.end(await register.metrics());
      } catch (err) {
        res.writeHead(500);
        res.end(err.message);
      }
      return;
    }

    res.writeHead(404);
    res.end("Not Found");
  });

  opsServer.listen(workerPort, () => {
    logger.info(
      `📊 Worker metrics/health server listening on port ${workerPort}`,
    );
  });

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
      await new Promise((resolve) => opsServer.close(() => resolve()));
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

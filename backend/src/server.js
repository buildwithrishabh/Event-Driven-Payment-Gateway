import "dotenv/config";
import dns from "dns";

// Restrict custom DNS override to non-production environments
if (process.env.NODE_ENV !== "production") {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
}

import mongoose from "mongoose";
import { app } from "./app.js";
import { connectDB } from "./config/db.js";
import { redisClient } from "./config/redis.js";
import { logger } from "./config/logger.js";

const PORT = process.env.PORT || 3000;

async function startApi() {
  await connectDB();
  const server = app.listen(PORT, () => {
    logger.info(`🚀 Gateway API listening on port ${PORT}`);
  });

  const shutdown = async (signal) => {
    logger.info(`API received ${signal}, shutting down...`);
    const forceTimer = setTimeout(() => {
      logger.error("API shutdown timed out, forcefully exiting");
      process.exit(1);
    }, 15000);
    forceTimer.unref?.();

    server.close(async () => {
      try {
        await mongoose.connection.close(false);
        await redisClient.quit();
        clearTimeout(forceTimer);
        logger.info("API graceful shutdown completed.");
        process.exit(0);
      } catch (err) {
        logger.error("Error during API shutdown:", err);
        process.exit(1);
      }
    });
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

process.on("unhandledRejection", (reason, promise) => {
  logger.error("API Unhandled Rejection:", { reason, promise });
});

process.on("uncaughtException", (error) => {
  logger.error("API Uncaught Exception:", {
    error: error.message,
    stack: error.stack,
  });
});

startApi();

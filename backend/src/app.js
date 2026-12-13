import "dotenv/config";
import dns from "dns";

// Restrict custom DNS override to non-production environments
if (process.env.NODE_ENV !== "production") {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
}

import express from "express";
import mongoose from "mongoose";
import helmet from "helmet";
import cors from "cors";
import {
  register,
  httpRequestDuration,
  updateQueueMetrics,
} from "./config/metrics.js";
import { redisClient } from "./config/redis.js";
import morganMiddleware from "./middleware/morgan.middleware.js";
import { requestIdMiddleware } from "./middleware/requestId.middleware.js";
import {
  notFoundHandler,
  errorHandler,
} from "./middleware/error.middleware.js";
import cookieParser from "cookie-parser";
import authRoutes from "./modules/auth/auth.routes.js";
import merchantsRoutes from "./modules/merchants/merchant.routes.js";
import paymentRoutes from "./modules/payments/payment.routes.js";
import ledgerRoutes from "./modules/ledger/ledger.routes.js";
import webhookRoutes from "./modules/webhooks/webhook.routes.js";
import checkoutRoutes from "./modules/checkout/checkout.routes.js";
import refundRoutes from "./modules/refunds/refund.routes.js";
import settlementRoutes from "./settlement/settlement.routes.js";
import adminRoutes from "./modules/admin/admin.routes.js";
import {
  authLimiter,
  checkoutLimiter,
  apiLimiter,
} from "./middleware/rateLimit.js";

const app = express();
app.set("trust proxy", 1);

// security and parsing middleware
app.use(helmet());

// For Cookie-parser
app.use(cookieParser());

const allowedOrigins = [
  ...(process.env.NODE_ENV !== "production"
    ? ["http://localhost:5173", "http://localhost:3000"]
    : []),
  process.env.FRONTEND_URL,
].filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true, // Required for HttpOnly cookies
  }),
);

app.use(
  express.json({
    verify: (req, res, buf) => {
      req.rawBody = buf.toString("utf8");
    },
  }),
);

// Request correlation ID & HTTP request logging
app.use(requestIdMiddleware);
app.use(morganMiddleware);

// Health Check Endpoints
app.get("/health", async (req, res) => {
  const redisStatus = redisClient.status === "ready" ? "OK" : "DEGRADED";
  const mongoStatus = mongoose.connection.readyState === 1 ? "OK" : "DEGRADED";
  const isHealthy = redisStatus === "OK" && mongoStatus === "OK";

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? "OK" : "DEGRADED",
    timeStamp: new Date().toISOString(),
    service: {
      api: "UP",
      redis: redisStatus,
      mongodb: mongoStatus,
    },
  });
});

app.use((req, res, next) => {
  if (req.path === "/metrics" || req.path === "/health") {
    return next();
  }

  const end = httpRequestDuration.startTimer();
  res.on("finish", () => {
    const route = req.route ? req.baseUrl + req.route.path : req.path;
    end({ method: req.method, route, status_code: res.statusCode });
  });
  next();
});

app.get("/metrics", async (req, res) => {
  const token = req.header("authorization")?.replace("Bearer ", "");
  if (process.env.METRICS_TOKEN && token !== process.env.METRICS_TOKEN) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    await updateQueueMetrics();
    res.set("Content-Type", register.contentType);
    res.end(await register.metrics());
  } catch (err) {
    res.status(500).end(err.message);
  }
});

app.use("/v1/auth", authLimiter, authRoutes);
app.use("/v1/merchants", apiLimiter, merchantsRoutes);
app.use("/v1/payments", apiLimiter, paymentRoutes);
app.use("/v1/ledger", apiLimiter, ledgerRoutes);
app.use("/v1/webhooks", webhookRoutes);
app.use("/v1/checkout", checkoutLimiter, checkoutRoutes);
app.use("/v1/refunds", apiLimiter, refundRoutes);
app.use("/v1/settlements", apiLimiter, settlementRoutes);
app.use("/v1/admin", apiLimiter, adminRoutes);

// Catch-all 404 handler for undefined routes
app.use(notFoundHandler);

// Global Error Handler for unhandled exceptions
app.use(errorHandler);

export { app };

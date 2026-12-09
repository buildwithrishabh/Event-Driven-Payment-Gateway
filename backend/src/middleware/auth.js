import jwt from "jsonwebtoken";
import { Merchant } from "../modules/merchants/merchant.model.js";
import { hashKey } from "../modules/merchants/merchant.controller.js";
import { redisClient } from "../config/redis.js";
import { logger } from "../config/logger.js";

export async function authenticateApiKey(req, res, next) {
  const apiKey = req.header("x-api-key");

  if (!apiKey) {
    return res
      .status(401)
      .json({ error: "Unauthorized: Missing x-api-key header" });
  }

  const keyHash = hashKey(apiKey);
  const cacheKey = `auth:merchant:${keyHash}`;

  try {
    // 1. Check Redis Cache first
    const cachedMerchant = await redisClient.get(cacheKey);

    if (cachedMerchant) {
      req.merchant = JSON.parse(cachedMerchant);
      return next();
    }

    // 2. Query MongoDB if cache misses
    const merchant = await Merchant.findOne({
      apiKeyHash: keyHash,
      status: "ACTIVE",
      isEmailVerified: true,
    });

    if (!merchant) {
      return res
        .status(401)
        .json({ error: "Unauthorized: Invalid or inactive API key" });
    }

    // 3. Cache merchant profile in Redis for 5 minutes (300 seconds)
    const merchantData = {
      _id: merchant._id.toString(),
      name: merchant.name,
      email: merchant.email,
      webhookUrl: merchant.webhookUrl,
      webhookSecret: merchant.webhookSecret,
      status: merchant.status,
    };

    await redisClient.set(cacheKey, JSON.stringify(merchantData), "EX", 300);

    req.merchant = merchantData;
    return next();
  } catch (error) {
    logger.error("Authentication internal failure", {
      error: error.message,
      stack: error.stack,
      url: req.originalUrl,
      method: req.method,
    });
    return res.status(500).json({ error: "Authentication internal failure" });
  }
}

export async function authenticateJwt(req, res, next) {
  const authHeader = req.header("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    return res
      .status(401)
      .json({ error: "Unauthorized: Missing Bearer token" });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    const merchant = await Merchant.findOne({
      _id: payload.sub,
      status: "ACTIVE",
      isEmailVerified: true,
    });

    if (!merchant) {
      return res
        .status(401)
        .json({ error: "Unauthorized: Account inactive or unverified" });
    }

    req.merchant = {
      _id: merchant._id.toString(),
      name: merchant.name,
      email: merchant.email,
      webhookUrl: merchant.webhookUrl,
      webhookSecret: merchant.webhookSecret,
      status: merchant.status,
    };
    return next();
  } catch {
    return res
      .status(401)
      .json({ error: "Unauthorized: Invalid or expired token" });
  }
}

// Use this on routes shared by both the Dashboard (JWT) and Merchant Servers (x-api-key)
export async function authenticate(req, res, next) {
  if (req.header("x-api-key")) {
    return authenticateApiKey(req, res, next);
  }
  return authenticateJwt(req, res, next);
}

import crypto from "node:crypto";
import { redisClient } from "../config/redis.js";
import { logger } from "../config/logger.js";

function stableStringify(val) {
  if (val === null || typeof val !== "object") {
    return JSON.stringify(val);
  }
  if (Array.isArray(val)) {
    return `[${val.map(stableStringify).join(",")}]`;
  }
  const keys = Object.keys(val).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${stableStringify(val[k])}`)
    .join(",")}}`;
}

function hashRequest(req) {
  return crypto
    .createHash("sha256")
    .update(
      `${req.method}:${req.baseUrl}${req.path}:${stableStringify(req.body ?? {})}`,
    )
    .digest("hex");
}

export function idempotency(options = {}) {
  const { ttlSeconds = 86400, required = true } = options;
  // default cache 24 hours
  return async (req, res, next) => {
    // only apply idempotency to mutating requests
    if (req.method !== "POST" && req.method !== "PATCH") {
      return next();
    }

    const idempotencyKey =
      req.header("idempotency-key") || req.header("x-idempotency-key");
    if (!idempotencyKey) {
      if (!required) {
        return next();
      }
      return res
        .status(400)
        .json({ error: "Missing required Idempotency-Key header" });
    }

    if (!req.merchant || !req.merchant._id) {
      return res.status(500).json({
        error: "Idempotency middleware must run AFTER authenticateApiKey",
      });
    }

    const redisKey = `idempotency:${req.merchant._id}:${idempotencyKey}`;
    const requestHash = hashRequest(req);

    try {
      // 1. Attempts to acquire an atomic lock using Redis SET NX
      // Value is "PROCESSING", lock expires in 120s to avoid deadlocks on crashes
      const lockAcquired = await redisClient.set(
        redisKey,
        JSON.stringify({ state: "PROCESSING", requestHash }),
        "EX",
        120,
        "NX",
      );

      if (!lockAcquired) {
        // Key already exists! Check whether it is still PROCESSING or already COMPLETED
        const rawCached = await redisClient.get(redisKey);
        if (!rawCached) {
          return res.status(500).json({ error: "Idempotency lookup error" });
        }

        let cached;
        try {
          cached = JSON.parse(rawCached);
        } catch {
          return res
            .status(500)
            .json({ error: "Corrupted idempotency record" });
        }

        if (cached.requestHash && cached.requestHash !== requestHash) {
          return res.status(422).json({
            error: "Idempotency-Key reused with a different request payload",
          });
        }

        if (cached.state === "PROCESSING") {
          return res.status(409).json({
            error:
              "Conflict: A request with this Idempotency-Key is currently in-flight",
          });
        }

        if (cached.state === "COMPLETED") {
          // Replay original cached response!
          res.setHeader("x-idempotent-replay", "true");
          return res.status(cached.statusCode).json(cached.body);
        }

        return res.status(500).json({ error: "Invalid idempotency state" });
      }

      // 2. Intercept response to store result upon completion
      const originalJson = res.json.bind(res);

      res.json = (body) => {
        res.json = originalJson;

        // Do NOT cache internal server errors (5xx) as completed.
        // Delete the lock key so clients can safely retry once the server recovers.
        if (res.statusCode >= 500) {
          redisClient.del(redisKey).catch((error) => {
            logger.warn("Failed to delete idempotency key after 5xx error", {
              redisKey,
              error: error.message,
            });
          });
          return originalJson(body);
        }

        // Cache the successful/client response payload
        const record = {
          state: "COMPLETED",
          statusCode: res.statusCode,
          requestHash,
          body,
        };

        redisClient
          .set(redisKey, JSON.stringify(record), "EX", ttlSeconds)
          .catch((error) => {
            logger.warn("Failed to save idempotency response to Redis", {
              redisKey,
              error: error.message,
            });
          });

        return originalJson(body);
      };

      return next();
    } catch (error) {
      return next(error);
    }
  };
}

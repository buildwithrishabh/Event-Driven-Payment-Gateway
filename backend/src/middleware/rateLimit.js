import crypto from "node:crypto";
import { redisClient } from "../config/redis.js";
import { logger } from "../config/logger.js";

// Atomic Token Bucket script that runs inside Redis
// KEYS[1] = bucket key
// ARGV[1] = capacity (max burst requests)
// ARGV[2] = refillRate (tokens added per second)
// ARGV[3] = tokens needed (1 per request)
// Returns: { allowed (1 or 0), tokensLeft, retryAfterSeconds }
export const TOKEN_BUCKET_LUA = `
local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local refillRate = tonumber(ARGV[2])
local cost = tonumber(ARGV[3])

-- 1. Use Redis server time so all servers stay in sync
local t = redis.call("TIME")
local now = tonumber(t[1]) + tonumber(t[2]) / 1000000

-- 2. Read current bucket state
local bucket = redis.call("HMGET", key, "tokens", "lastRefill")
local tokens = tonumber(bucket[1]) or capacity
local lastRefill = tonumber(bucket[2]) or now

-- 3. Refill tokens based on time passed
local elapsed = math.max(0, now - lastRefill)
tokens = math.min(capacity, tokens + elapsed * refillRate)

-- 4. Allow request if enough tokens are available
local allowed = 0
local retryAfter = 0

if tokens >= cost then
  tokens = tokens - cost
  allowed = 1
else
  retryAfter = math.ceil((cost - tokens) / refillRate)
end

-- 5. Save updated bucket and auto-expire when idle
redis.call("HMSET", key, "tokens", tokens, "lastRefill", now)
redis.call("EXPIRE", key, math.max(1, math.ceil((capacity / refillRate) * 2)))

return { allowed, math.floor(tokens), retryAfter }
`;

function getClientIp(req) {
  return req.ip || req.socket?.remoteAddress || "unknown";
}

export function createTokenBucketLimiter({
  capacity = 120,
  refillRate = 2,
  prefix = "rl:tb:",
  keyGenerator = getClientIp,
  failOpen = true,
  message = "Too many requests, please try again later.",
} = {}) {
  return async (req, res, next) => {
    const bucketKey = `${prefix}${keyGenerator(req)}`;

    try {
      // Run the rate limit script in Redis and get back: [allowed?, tokens left, wait seconds]
      const [allowed, remaining, retryAfter] = await redisClient.eval(
        TOKEN_BUCKET_LUA, // the Lua script above
        1, // total Redis keys passed
        bucketKey, // user's bucket key
        capacity, // max burst limit
        refillRate, // tokens added per second
        1, // cost of this request
      );

      // Send current limit status in response headers
      res.setHeader("X-RateLimit-Limit", String(capacity)); // max allowed requests
      res.setHeader("X-RateLimit-Remaining", String(Math.max(0, remaining))); // requests left (never negative)

      // Block request if bucket is empty (allowed = 0)
      if (Number(allowed) !== 1) {
        const waitSec = Math.max(1, Number(retryAfter)); // seconds until next token (min 1)
        res.setHeader("Retry-After", String(waitSec)); // tell client when to retry
        return res.status(429).json({
          error: message, // reason for blocking
          retryAfterSeconds: waitSec, // wait time in JSON body
        });
      }

      return next(); // allowed -> continue to route handler
    } catch (err) {
      logger.warn("Rate limiter error", { bucketKey, error: err.message });

      if (failOpen) return next(); // Redis down -> allow traffic if failOpen is true
      return res
        .status(503)
        .json({ error: "Rate limiting service unavailable." }); // otherwise block safely
    }
  };
}

// Auth routes: 10 requests per 15 minutes per IP
export const authLimiter = createTokenBucketLimiter({
  capacity: 10,
  refillRate: 10 / 900,
  prefix: "rl:tb:auth:",
  message: "Too many authentication attempts. Please try again later.",
});

// Checkout routes: 30 requests per minute per IP
export const checkoutLimiter = createTokenBucketLimiter({
  capacity: 30,
  refillRate: 0.5,
  prefix: "rl:tb:checkout:",
});

// API routes: 120 requests per minute (by API key suffix or IP)
export const apiLimiter = createTokenBucketLimiter({
  capacity: 120,
  refillRate: 2,
  prefix: "rl:tb:api:",
  keyGenerator: (req) => {
    const apiKey = req.header("x-api-key");
    if (apiKey) {
      const hash = crypto
        .createHash("sha256")
        .update(apiKey)
        .digest("hex")
        .slice(0, 16);
      return `key:${hash}`;
    }
    return getClientIp(req);
  },
});

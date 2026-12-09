# Phase 2: Security & Auth Hardening

Before accepting real traffic, harden authentication, secret storage, rate limits, and webhook verification across the backend.

---

## Step 2.1: Rate Limiting on Public & Auth Routes

### Why?
Currently `POST /v1/merchants` and `/v1/checkout/*` have no rate limits, leaving them open to spam registrations and brute-force scraping.

### 1. Install dependencies
```bash
cd backend
npm install express-rate-limit rate-limit-redis
```

### 2. Create `backend/src/middleware/rateLimit.js`

```js
import rateLimit from "express-rate-limit";
import RedisStore from "rate-limit-redis";
import { redisClient } from "../config/redis.js";

export const createRateLimiter = ({ windowMs = 15 * 60 * 1000, max = 100, prefix = "rl:" } = {}) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    store: new RedisStore({
      sendCommand: (...args) => redisClient.call(...args),
      prefix,
    }),
    message: { error: "Too many requests, please try again later." },
  });

export const registrationLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10,
  prefix: "rl:register:",
});

export const apiLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 minute
  max: 120,
  prefix: "rl:api:",
});
```

### 3. Apply in `backend/src/app.js`
```js
import { registrationLimiter, apiLimiter } from "./middleware/rateLimit.js";

app.use("/v1/merchants", (req, res, next) => {
  if (req.method === "POST") return registrationLimiter(req, res, next);
  return apiLimiter(req, res, next);
}, merchantsRoutes);

app.use("/v1/payments", apiLimiter, paymentRoutes);
app.use("/v1/refunds", apiLimiter, refundRoutes);
```

---

## Step 2.2: Protect `/metrics` Endpoint

### Why?
`GET /metrics` in `backend/src/app.js` currently exposes queue depths, payment counts, and latency histograms publicly.

### Update `backend/src/app.js`
```js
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
```

---

## Step 2.3: Timing-Safe Signature Verification

### Why?
Standard string comparison (`===`) in `razorpay.processor.js` and `razorpay.webhook.js` can leak signature bytes via timing side-channels.

### Update `backend/src/modules/processors/razorpay.processor.js` & `razorpay.webhook.js`
```js
function safeCompare(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
```
Replace `expectedSignature === signature` with `safeCompare(expectedSignature, signature)`.

---

## Step 2.4: Encrypt Secrets at Rest (`webhookSecret` & `bankAccount`)

### Why?
Currently `merchant.webhookSecret` is stored as plaintext in MongoDB and cached in Redis (`backend/src/middleware/auth.js`).

### Create `backend/src/utils/crypto.js`

```js
import crypto from "crypto";

const ALGO = "aes-256-gcm";

function getKey() {
  const hex = process.env.ENCRYPTION_KEY;
  if (!hex || hex.length !== 64) {
    throw new Error("ENCRYPTION_KEY must be a 64-char hex string (32 bytes)");
  }
  return Buffer.from(hex, "hex");
}

export function encryptText(plainText) {
  if (!plainText) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptText(cipherPayload) {
  if (!cipherPayload) return null;
  const [ivHex, tagHex, dataHex] = cipherPayload.split(":");
  const decipher = crypto.createDecipheriv(ALGO, getKey(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return decipher.update(Buffer.from(dataHex, "hex"), undefined, "utf8") + decipher.final("utf8");
}
```
Use `encryptText()` before saving `webhookSecret` / `bankAccount.accountNumber`, and `decryptText()` inside `webhook.worker.js` / `settlement.worker.js`.

---

## Step 2.5: Strict Production CORS

In `backend/src/app.js`, only allow `localhost` origins in non-production:

```js
const allowedOrigins = [
  ...(process.env.NODE_ENV !== "production"
    ? ["http://localhost:5173", "http://localhost:3000"]
    : []),
  process.env.FRONTEND_URL,
].filter(Boolean);
```

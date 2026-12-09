# Phase 0: Production Auth Upgrade (Email + Password + Verified Email)

Currently, your app uses `x-api-key` for both **Merchant Backend APIs** and the **Frontend Dashboard** (storing the raw API key in `localStorage`). In production, human users should log in with **Email + Password + Verified Email** using **JWT + `HttpOnly` Cookies**, while merchant backend servers continue using **`x-api-key`**.

This guide shows how to implement **Dual Authentication** without breaking your existing `x-api-key` flow.

---

## Architecture Overview

| Client                                  | Auth Method                      | How It Works                                                                                                                                                  |
| :-------------------------------------- | :------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Merchant Dashboard (Browser)**        | **JWT + `HttpOnly` Cookie**      | User registers with Email + Password, verifies email via link, logs in to receive a short-lived `accessToken` (in memory) + `HttpOnly` `refreshToken` cookie. |
| **API Key Management (Dashboard)**      | **JWT Only (`authenticateJwt`)** | Logged-in, email-verified merchants explicitly click **“Generate API Key”**, **Rotate**, or **Revoke** in Settings. Raw key is shown once and never stored.   |
| **Merchant Backend (Server-to-Server)** | **`x-api-key` Header**           | Existing `authenticateApiKey` continues to work for server-side `/v1/payments`, `/v1/refunds`, `/v1/ledger`, etc.                                             |

---

## Step 1: Install Required Packages

```bash
cd backend
npm install bcryptjs jsonwebtoken cookie-parser nodemailer
```

Add these to `backend/.env`:

```env
JWT_ACCESS_SECRET=<64-char-random-hex>
JWT_REFRESH_SECRET=<64-char-random-hex>
APP_BASE_URL=http://localhost:5173
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
EMAIL_FROM="Gateway Support <no-reply@yourdomain.com>"
```

Enable `cookie-parser` and `credentials: true` in `backend/src/app.js`:

```js
import cookieParser from "cookie-parser";

app.use(cookieParser());
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true, // Required for HttpOnly cookies
  }),
);
```

---

## Step 2: Update `Merchant` Schema (`backend/src/modules/merchants/merchant.model.js`)

Add password, email verification, and optional API key fields to `merchantSchema`.

> [!IMPORTANT]
> Do **not** make `apiKeyHash` `required: true`, and do **not** use a plain `unique: true` index on a nullable field (multiple merchants without an API key would trigger MongoDB `E11000` duplicate key errors on `null`). Use a partial unique index instead.

```js
    apiKeyHash: {
      type: String,
      default: null,
      select: false, // Never return apiKeyHash in normal queries
    },
    apiKeyPrefix: {
      type: String,
      default: null, // e.g. "key_a1b2" for masked UI display
    },
    apiKeyLast4: {
      type: String,
      default: null, // Last 4 chars for UI identification
    },
    apiKeyCreatedAt: {
      type: Date,
      default: null,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false, // Never return passwordHash in normal queries
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
      index: true,
    },
    emailVerificationTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    emailVerificationExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
```

Add the partial unique index right after `new mongoose.Schema(...)`:

```js
merchantSchema.index(
  { apiKeyHash: 1 },
  {
    unique: true,
    partialFilterExpression: { apiKeyHash: { $type: "string" } },
  },
);
```

---

## Step 3: Create Email Sender & Queue (`mailer.js` + BullMQ)

Using your existing BullMQ + Redis setup keeps `/v1/auth/register` fast and non-blocking, with automatic retries if SMTP is temporarily unavailable.

### 1. `backend/src/utils/mailer.js`

```js
import nodemailer from "nodemailer";
import { logger } from "../config/logger.js";

const transporter =
  process.env.SMTP_HOST && process.env.SMTP_USER
    ? nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      })
    : null;

export async function sendVerificationEmail({ to, name, verifyUrl }) {
  if (!transporter) {
    // Dev fallback: log link so you can test without SMTP
    logger.info("📧 [DEV EMAIL] Verify email link", { to, verifyUrl });
    return;
  }

  await transporter.sendMail({
    from: process.env.EMAIL_FROM || process.env.SMTP_USER,
    to,
    subject: "Verify your Merchant Account Email",
    html: `
      <h2>Welcome, ${name}!</h2>
      <p>Please verify your email address to activate your merchant dashboard:</p>
      <p><a href="${verifyUrl}">Verify Email Address</a></p>
      <p>This link expires in 24 hours.</p>
    `,
  });
}
```

### 2. `backend/src/queues/email.queue.js`

```js
import { Queue } from "bullmq";
import { redisClient } from "../config/redis.js";

export const emailQueue = new Queue("email-delivery", {
  connection: redisClient,
  defaultJobOptions: {
    attempts: 5,
    backoff: {
      type: "exponential",
      delay: 3000,
    },
    removeOnComplete: 1000,
    removeOnFail: 5000,
  },
});
```

### 3. `backend/src/workers/email.worker.js`

```js
import { Worker } from "bullmq";
import { redisClient } from "../config/redis.js";
import { sendVerificationEmail } from "../utils/mailer.js";
import { logger } from "../config/logger.js";

export const emailWorker = new Worker(
  "email-delivery",
  async (job) => {
    if (job.name === "send-verification-email") {
      const { to, name, verifyUrl } = job.data;
      await sendVerificationEmail({ to, name, verifyUrl });
      logger.info("Verification email job completed", { to, jobId: job.id });
    }
  },
  {
    connection: redisClient,
    concurrency: 5,
  },
);

emailWorker.on("failed", (job, err) => {
  logger.error("Email worker job failed", {
    jobId: job?.id,
    name: job?.name,
    error: err.message,
  });
});
```

Register and close `emailWorker` in `backend/src/app.js` alongside your other BullMQ workers:

```js
import { emailWorker } from "./workers/email.worker.js";

// Inside gracefulShutdown:
await Promise.allSettled([
  paymentWorker.close(),
  webhookWorker.close(),
  refundWorker.close(),
  emailWorker.close(),
]);
```

---

## Step 4: Create Auth Module (`backend/src/modules/auth/`)

### 1. `backend/src/modules/auth/auth.controller.js`

```js
import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Merchant } from "../merchants/merchant.model.js";
import { hashKey } from "../merchants/merchant.controller.js";
import { redisClient } from "../../config/redis.js";
import { emailQueue } from "../../queues/email.queue.js";
import { validateWebhookUrl } from "../../utils/ssrfValidator.js";
import { logger } from "../../config/logger.js";

const ACCESS_TTL = "15m";
const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

function signAccessToken(merchantId) {
  return jwt.sign(
    { sub: merchantId.toString() },
    process.env.JWT_ACCESS_SECRET,
    {
      expiresIn: ACCESS_TTL,
    },
  );
}

function signRefreshToken(merchantId, jti) {
  return jwt.sign(
    { sub: merchantId.toString(), jti },
    process.env.JWT_REFRESH_SECRET,
    {
      expiresIn: REFRESH_TTL_SECONDS,
    },
  );
}

function setRefreshCookie(res, token) {
  res.cookie("refreshToken", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "strict" : "lax",
    maxAge: REFRESH_TTL_SECONDS * 1000,
    path: "/v1/auth",
  });
}

// POST /v1/auth/register
export async function register(req, res) {
  try {
    const { name, email, password, webhookUrl } = req.body;
    if (!name || !email || !password || password.length < 8) {
      return res.status(400).json({
        error: "name, valid email, and password (min 8 chars) are required",
      });
    }

    if (webhookUrl) {
      await validateWebhookUrl(webhookUrl);
    }

    const existing = await Merchant.findOne({
      email: email.toLowerCase().trim(),
    });
    if (existing) {
      return res
        .status(409)
        .json({ error: "Merchant with this email already exists" });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const rawVerifyToken = crypto.randomBytes(32).toString("hex");
    const emailVerificationTokenHash = hashKey(rawVerifyToken);

    const rawWebhookSecret = `whsec_${crypto.randomBytes(24).toString("hex")}`;

    // Do NOT generate an API key during signup.
    // Merchants generate one from the dashboard after verifying their email.
    const merchant = await Merchant.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      passwordHash,
      isEmailVerified: false,
      emailVerificationTokenHash,
      emailVerificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      apiKeyHash: null,
      webhookUrl: webhookUrl || null,
      webhookSecret: rawWebhookSecret,
      status: "ACTIVE",
    });

    const verifyUrl = `${process.env.APP_BASE_URL}/verify-email?token=${rawVerifyToken}`;
    await emailQueue.add("send-verification-email", {
      to: merchant.email,
      name: merchant.name,
      verifyUrl,
    });

    return res.status(201).json({
      message:
        "Account created. Please check your email to verify your account before logging in.",
      merchantId: merchant._id,
      webhookSecret: rawWebhookSecret,
    });
  } catch (error) {
    logger.error("Auth registration failed", { error: error.message });
    return res.status(500).json({ error: "Registration failed" });
  }
}

// GET /v1/auth/verify-email?token=...
export async function verifyEmail(req, res) {
  try {
    const { token } = req.query;
    if (!token) {
      return res.status(400).json({ error: "Verification token is required" });
    }

    const tokenHash = hashKey(String(token));
    const merchant = await Merchant.findOne({
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpiresAt: { $gt: new Date() },
    });

    if (!merchant) {
      return res
        .status(400)
        .json({ error: "Invalid or expired verification token" });
    }

    merchant.isEmailVerified = true;
    merchant.emailVerificationTokenHash = null;
    merchant.emailVerificationExpiresAt = null;
    await merchant.save();

    return res.json({
      message: "Email verified successfully. You can now log in.",
    });
  } catch (error) {
    logger.error("Email verification failed", { error: error.message });
    return res.status(500).json({ error: "Email verification failed" });
  }
}

// POST /v1/auth/login
export async function login(req, res) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    const merchant = await Merchant.findOne({
      email: email.toLowerCase().trim(),
    }).select("+passwordHash");

    if (!merchant || !(await bcrypt.compare(password, merchant.passwordHash))) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    if (!merchant.isEmailVerified) {
      return res.status(403).json({
        error:
          "Email not verified. Please verify your email before logging in.",
        code: "EMAIL_NOT_VERIFIED",
      });
    }

    if (merchant.status !== "ACTIVE") {
      return res.status(403).json({ error: "Merchant account is suspended" });
    }

    const jti = crypto.randomUUID();
    const accessToken = signAccessToken(merchant._id);
    const refreshToken = signRefreshToken(merchant._id, jti);

    // Store active refresh token ID in Redis for revocation support
    await redisClient.set(
      `auth:refresh:${merchant._id}:${jti}`,
      "1",
      "EX",
      REFRESH_TTL_SECONDS,
    );
    setRefreshCookie(res, refreshToken);

    return res.json({
      accessToken,
      merchant: {
        merchantId: merchant._id,
        name: merchant.name,
        email: merchant.email,
        webhookUrl: merchant.webhookUrl,
        status: merchant.status,
      },
    });
  } catch (error) {
    logger.error("Login failed", { error: error.message });
    return res.status(500).json({ error: "Login failed" });
  }
}

// POST /v1/auth/refresh
export async function refresh(req, res) {
  const token = req.cookies?.refreshToken;
  if (!token) {
    return res.status(401).json({ error: "Missing refresh token" });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
    const redisKey = `auth:refresh:${payload.sub}:${payload.jti}`;
    const exists = await redisClient.get(redisKey);

    if (!exists) {
      return res
        .status(401)
        .json({ error: "Refresh token revoked or expired" });
    }

    // Rotate refresh token
    await redisClient.del(redisKey);
    const newJti = crypto.randomUUID();
    const newAccessToken = signAccessToken(payload.sub);
    const newRefreshToken = signRefreshToken(payload.sub, newJti);

    await redisClient.set(
      `auth:refresh:${payload.sub}:${newJti}`,
      "1",
      "EX",
      REFRESH_TTL_SECONDS,
    );
    setRefreshCookie(res, newRefreshToken);

    return res.json({ accessToken: newAccessToken });
  } catch {
    return res.status(401).json({ error: "Invalid refresh token" });
  }
}

// POST /v1/auth/logout
export async function logout(req, res) {
  const token = req.cookies?.refreshToken;
  if (token) {
    try {
      const payload = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
      await redisClient.del(`auth:refresh:${payload.sub}:${payload.jti}`);
    } catch {
      // Ignore invalid token on logout
    }
  }
  res.clearCookie("refreshToken", { path: "/v1/auth" });
  return res.json({ message: "Logged out" });
}
```

### 2. `backend/src/modules/auth/auth.routes.js`

```js
import { Router } from "express";
import {
  register,
  verifyEmail,
  login,
  refresh,
  logout,
} from "./auth.controller.js";

const router = Router();

router.post("/register", register);
router.get("/verify-email", verifyEmail);
router.post("/login", login);
router.post("/refresh", refresh);
router.post("/logout", logout);

export default router;
```

Mount in `backend/src/app.js`:

```js
import authRoutes from "./modules/auth/auth.routes.js";
app.use("/v1/auth", authRoutes);
```

---

## Step 5: Dual Auth Middleware (`backend/src/middleware/auth.js`)

Keep your existing `authenticateApiKey` for server-to-server calls, and add `authenticateJwt` + `authenticate` (which supports **both** JWT and `x-api-key`):

```js
import jwt from "jsonwebtoken";
// ...keep existing imports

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
```

> Also, inside `authenticateApiKey`, update the MongoDB query to `Merchant.findOne({ apiKeyHash: keyHash, status: "ACTIVE", isEmailVerified: true })` so unverified accounts cannot make API calls either.

Update shared routes (`/v1/merchants/me`, `/v1/payments/*`, `/v1/refunds/*`, `/v1/ledger/*`) to use `authenticate` instead of `authenticateApiKey`.

---

## Step 6: Secure API Key Management (Generate / Rotate / Revoke)

API key management must **only** be accessible via `authenticateJwt` (never `x-api-key`), so a leaked API key cannot rotate or revoke itself.

### 1. `backend/src/modules/merchants/merchant.controller.js`

Add key generation/rotation and revocation handlers, and update `getMerchantProfile`:

```js
import { redisClient } from "../../config/redis.js";

// POST /v1/merchants/api-key (Generate or Rotate — JWT only)
export async function generateApiKey(req, res) {
  try {
    const merchant = await Merchant.findById(req.merchant._id).select(
      "+apiKeyHash",
    );
    if (
      !merchant ||
      merchant.status !== "ACTIVE" ||
      !merchant.isEmailVerified
    ) {
      return res.status(403).json({
        error:
          "Email verification and an active account are required to generate an API key",
      });
    }

    const oldKeyHash = merchant.apiKeyHash;
    const rawApiKey = `key_${crypto.randomBytes(24).toString("hex")}`;
    const newKeyHash = hashKey(rawApiKey);

    merchant.apiKeyHash = newKeyHash;
    merchant.apiKeyPrefix = rawApiKey.slice(0, 8);
    merchant.apiKeyLast4 = rawApiKey.slice(-4);
    merchant.apiKeyCreatedAt = new Date();
    await merchant.save();

    // Immediately invalidate previous key in Redis cache if rotating
    if (oldKeyHash) {
      await redisClient.del(`auth:merchant:${oldKeyHash}`);
    }

    // Never log rawApiKey; return it once in the response
    return res.status(201).json({
      message: "API key generated. Save it now; it will not be shown again.",
      apiKey: rawApiKey,
      apiKeyPrefix: merchant.apiKeyPrefix,
      apiKeyLast4: merchant.apiKeyLast4,
      apiKeyCreatedAt: merchant.apiKeyCreatedAt,
    });
  } catch (error) {
    logger.error("Failed to generate API key", {
      merchantId: req.merchant?._id,
      error: error.message,
    });
    return res.status(500).json({ error: "Failed to generate API key" });
  }
}

// DELETE /v1/merchants/api-key (Revoke — JWT only)
export async function revokeApiKey(req, res) {
  try {
    const merchant = await Merchant.findById(req.merchant._id).select(
      "+apiKeyHash",
    );
    if (!merchant) {
      return res.status(404).json({ error: "Merchant not found" });
    }

    const oldKeyHash = merchant.apiKeyHash;
    merchant.apiKeyHash = null;
    merchant.apiKeyPrefix = null;
    merchant.apiKeyLast4 = null;
    merchant.apiKeyCreatedAt = null;
    await merchant.save();

    // Immediately invalidate Redis auth cache so revoked key fails right away
    if (oldKeyHash) {
      await redisClient.del(`auth:merchant:${oldKeyHash}`);
    }

    return res.json({ message: "API key revoked successfully" });
  } catch (error) {
    logger.error("Failed to revoke API key", {
      merchantId: req.merchant?._id,
      error: error.message,
    });
    return res.status(500).json({ error: "Failed to revoke API key" });
  }
}

// GET /v1/merchants/me (Dual auth: JWT or x-api-key)
export async function getMerchantProfile(req, res) {
  const merchant = await Merchant.findById(req.merchant._id);
  if (!merchant) {
    return res.status(404).json({ error: "Merchant not found" });
  }
  return res.json({
    merchantId: merchant._id,
    name: merchant.name,
    email: merchant.email,
    isEmailVerified: merchant.isEmailVerified,
    webhookUrl: merchant.webhookUrl,
    status: merchant.status,
    hasApiKey: Boolean(merchant.apiKeyPrefix && merchant.apiKeyLast4),
    apiKeyPrefix: merchant.apiKeyPrefix,
    apiKeyLast4: merchant.apiKeyLast4,
    apiKeyCreatedAt: merchant.apiKeyCreatedAt,
  });
}
```

### 2. `backend/src/modules/merchants/merchant.routes.js`

```js
import { Router } from "express";
import {
  getMerchantProfile,
  generateApiKey,
  revokeApiKey,
} from "./merchant.controller.js";
import { authenticate, authenticateJwt } from "../../middleware/auth.js";

const router = Router();

// Remove/deprecate unauthenticated POST /v1/merchants so signup goes through /v1/auth/register
router.get("/me", authenticate, getMerchantProfile);
router.post("/api-key", authenticateJwt, generateApiKey);
router.delete("/api-key", authenticateJwt, revokeApiKey);

export default router;
```

---

## Step 7: Frontend Update (`frontend/src/lib/api.js`, `AuthContext.jsx`, `SettingsPage.jsx`)

1. **In `frontend/src/lib/api.js`:**
   - Replace `apiKey` header injection with `Authorization: Bearer ${accessToken}` when `accessToken` is provided.
   - Pass `credentials: "include"` in `fetch()` so the browser automatically sends the `HttpOnly` `refreshToken` cookie to `/v1/auth/refresh` and `/v1/auth/logout`.
   - Add API helpers: `register(payload)`, `verifyEmail(token)`, `login(payload)`, `refreshSession()`, `logoutSession()`, `generateApiKey(accessToken)`, and `revokeApiKey(accessToken)`.
2. **In `frontend/src/context/AuthContext.jsx`:**
   - Remove `localStorage.getItem("gateway.console.apiKey")` completely.
   - Store `accessToken` in React state (in memory only).
   - On app boot (`useEffect`), call `POST /v1/auth/refresh` -> if valid, set `accessToken` and fetch `GET /v1/merchants/me`.
   - Update `ConnectPage.jsx` to show **Login (Email + Password)** and **Register + Verify Email** forms instead of pasting an API key, and add a `/verify-email` route in `App.jsx`.
3. **In `frontend/src/pages/SettingsPage.jsx`:**
   - Replace the `localStorage` raw-key display with server-backed key status (`merchant.hasApiKey`, masked `key_xxxx••••••••1234`, `apiKeyCreatedAt`).
   - Show a **“Generate API Key”** button (only enabled when logged in and `merchant.isEmailVerified` is `true`).
   - When a key already exists, show **Rotate API Key** and **Revoke API Key** actions (with confirmation).
   - After generating/rotating, display the returned `apiKey` **once** in memory with `CopyButton` and a clear warning to store it securely—clearing it when dismissed or navigating away.

---

## Step 8: Tests Checklist

1. **Update Test Fixtures (`backend/tests/helpers/fixtures.js`):**
   - Update `createTestMerchant` to include `passwordHash` and `isEmailVerified: true` by default so existing integration tests pass with the updated `Merchant` schema.
2. **Add API Key & Auth Tests:**
   - **Signup**: `POST /v1/auth/register` creates a merchant with `apiKeyHash: null` and does not return an API key.
   - **Key Generation & One-Time Display**: Verified, JWT-authenticated merchant can call `POST /v1/merchants/api-key` -> returns raw `apiKey` once, stores only SHA-256 `apiKeyHash` in MongoDB, and `GET /v1/merchants/me` never returns raw key or hash.
   - **Verification**: `x-api-key` header authenticates server-to-server requests (e.g., `/v1/payments`, `/v1/ledger/balance`).
   - **Revocation & Rotation**: `DELETE /v1/merchants/api-key` and rotating via `POST /v1/merchants/api-key` immediately invalidate the Redis cache (`auth:merchant:${oldKeyHash}`) so the old `x-api-key` returns `401` right away.
   - **Unauthorized Access**:
     - Unauthenticated requests to `POST`/`DELETE /v1/merchants/api-key` return `401`.
     - Unverified email accounts cannot log in, generate an API key (`403`), or authenticate with `x-api-key` (`401`).
     - Requests using `x-api-key` (without JWT) to `POST`/`DELETE /v1/merchants/api-key` are rejected with `401`.

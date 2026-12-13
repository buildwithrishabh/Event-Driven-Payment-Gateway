import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Merchant } from "../merchants/merchant.model.js";
import { hashKey } from "../merchants/merchant.controller.js";
import { encryptText } from "../../utils/crypto.js";
import { redisClient } from "../../config/redis.js";
import { validateWebhookUrl } from "../../utils/ssrfValidator.js";
import { logger } from "../../config/logger.js";
import { emailQueue } from "../../queues/email.queue.js";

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

function getRefreshCookieOptions() {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    path: "/v1/auth",
  };
}

function setRefreshCookie(res, token) {
  res.cookie("refreshToken", token, {
    ...getRefreshCookieOptions(),
    maxAge: REFRESH_TTL_SECONDS * 1000,
  });
}

// Register
export async function register(req, res) {
  try {
    const { name, email, password, webhookUrl } = req.body;
    if (!name || !email || !password || password.length < 8) {
      return res.status(400).json({
        error: "name, valid email, and password (min 8 chars) are required",
      });
    }

    if (webhookUrl) {
      try {
        await validateWebhookUrl(webhookUrl);
      } catch (err) {
        return res.status(400).json({ error: err.message });
      }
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

    // Merchants generate one from the dashboard after verifying their email
    const merchant = await Merchant.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      passwordHash,
      isEmailVerified: false,
      emailVerificationTokenHash,
      emailVerificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      apiKeyHash: null,
      webhookUrl: webhookUrl || null,
      webhookSecret: encryptText(rawWebhookSecret),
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

// verifyEmail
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

// Login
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

    // Store active refresh token Id in Redis for revocation support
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

// Refresh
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
  res.clearCookie("refreshToken", getRefreshCookieOptions());
  return res.json({ message: "Logged out" });
}

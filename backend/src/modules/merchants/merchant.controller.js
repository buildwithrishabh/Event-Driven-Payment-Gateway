import crypto from "crypto";
import { Merchant } from "./merchant.model.js";
import { redisClient } from "../../config/redis.js";
import { decryptText, encryptText } from "../../utils/crypto.js";
import { logger } from "../../config/logger.js";
import bcrypt from "bcryptjs";
import { validateWebhookUrl } from "../../utils/ssrfValidator.js";

// Helper function to hash raw string using sha-256
export function hashKey(rawKey) {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

// POST /v1/merchants/api-key (Generate or Rotate — JWT only)
export async function generateApiKey(req, res) {
  try {
    const merchant = await Merchant.findById(req.merchant._id).select(
      "+apiKeyHash +passwordHash",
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

    // If Already have key Means we are rotating then we have to verify the password
    if (merchant.apiKeyHash) {
      const { password } = req.body || {};
      if (
        !password ||
        !(await bcrypt.compare(String(password), merchant.passwordHash))
      ) {
        return res.status(401).json({
          error:
            "invalid password. Please confirm your password to rotate you API Key",
        });
      }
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
      "+apiKeyHash +passwordHash",
    );
    if (!merchant) {
      return res.status(404).json({ error: "Merchant not found" });
    }

    const { password } = req.body || {};
    if (
      !password ||
      !(await bcrypt.compare(String(password), merchant.passwordHash))
    ) {
      return res.status(401).json({
        error:
          "Invalid password. Please confirm your password to revoke your API key.",
      });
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
  try {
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
      hasWebhookSecret: Boolean(merchant.webhookSecret),
      status: merchant.status,
      role: merchant.role || "MERCHANT",
      kycStatus: merchant.kycStatus || "PENDING",
      commissionRateBps: merchant.commissionRateBps ?? 200,
      bankAccount: merchant.bankAccount?.accountNumber
        ? {
            beneficiaryName: merchant.bankAccount.beneficiaryName,
            ifsc: merchant.bankAccount.ifsc,
            accountNumberLast4: decryptText(
              merchant.bankAccount.accountNumber,
            ).slice(-4),
          }
        : null,
      hasApiKey: Boolean(merchant.apiKeyPrefix && merchant.apiKeyLast4),
      apiKeyPrefix: merchant.apiKeyPrefix,
      apiKeyLast4: merchant.apiKeyLast4,
      apiKeyCreatedAt: merchant.apiKeyCreatedAt,
    });
  } catch (error) {
    logger.error("Failed to fetch merchant profile", {
      merchantId: req.merchant?._id,
      error: error.message,
    });
    return res.status(500).json({ error: "Failed to fetch merchant profile" });
  }
}

export async function updateWebhookUrl(req, res) {
  try {
    const { webhookUrl } = req.body || {};
    if (
      webhookUrl !== undefined &&
      webhookUrl !== null &&
      typeof webhookUrl !== "string"
    ) {
      return res.status(400).json({ error: "webhookUrl must be a string" });
    }

    const trimmedUrl = typeof webhookUrl === "string" ? webhookUrl.trim() : "";
    if (trimmedUrl) {
      try {
        await validateWebhookUrl(trimmedUrl);
      } catch (err) {
        return res.status(400).json({ error: err.message });
      }
    }

    const merchant = await Merchant.findById(req.merchant._id).select(
      "+apiKeyHash",
    );
    if (!merchant) {
      return res.status(404).json({ error: "Merchant not found" });
    }

    merchant.webhookUrl = trimmedUrl || null;
    await merchant.save();

    // Invalidate Redis auth cachec so x-api-key request see the updated URL immediately
    if (merchant.apiKeyHash) {
      await redisClient.del(`auth:merchant:${merchant.apiKeyHash}`);
    }

    return res.json({
      message: merchant.webhookUrl
        ? "Webhook URL updated successfully"
        : "Webhook URL removed",
      webhookUrl: merchant.webhookUrl,
    });
  } catch (error) {
    logger.error("Failed to update webhook URL", {
      merchantId: req.merchant?._id,
      error: error.message,
    });
    return res.status(500).json({ error: "Failed to update webhook URL" });
  }
}

export async function updateBankAccount(req, res) {
  try {
    const { beneficiaryName, accountNumber, ifsc } = req.body;
    if (!beneficiaryName || !accountNumber || !ifsc) {
      return res.status(400).json({
        error: "beneficiaryName, accountNumber, and ifsc are required",
      });
    }

    const rawAccountNumber = accountNumber.trim();
    const merchant = await Merchant.findByIdAndUpdate(
      req.merchant._id,
      {
        bankAccount: {
          beneficiaryName: beneficiaryName.trim(),
          accountNumber: encryptText(rawAccountNumber),
          ifsc: ifsc.trim().toUpperCase(),
        },
      },
      { new: true },
    );

    return res.json({
      message: "Bank account updated",
      bankAccount: {
        beneficiaryName: merchant.bankAccount.beneficiaryName,
        ifsc: merchant.bankAccount.ifsc,
        accountNumberLast4: rawAccountNumber.slice(-4),
      },
    });
  } catch (error) {
    logger.error("Failed to update bank account", {
      merchantId: req.merchant?._id,
      error: error.message,
    });
    return res.status(500).json({ error: "Failed to update bank account" });
  }
}

// POST /v1/merchants/webhook/secret/rotate (JWT + password confirmation)
export async function rotateWebhookSecret(req, res) {
  try {
    const merchant = await Merchant.findById(req.merchant._id).select(
      "+apiKeyHash +passwordHash",
    );
    if (!merchant || merchant.status !== "ACTIVE") {
      return res.status(403).json({
        error: "An active account is required to rotate webhook secrets",
      });
    }

    const { password } = req.body || {};
    if (
      !password ||
      !(await bcrypt.compare(String(password), merchant.passwordHash))
    ) {
      return res.status(401).json({
        error:
          "Invalid password. Please confirm your password to rotate your webhook signing secret.",
      });
    }

    const rawWebhookSecret = `whsec_${crypto.randomBytes(24).toString("hex")}`;
    merchant.webhookSecret = encryptText(rawWebhookSecret);
    await merchant.save();

    if (merchant.apiKeyHash) {
      await redisClient.del(`auth:merchant:${merchant.apiKeyHash}`);
    }

    return res.status(200).json({
      message:
        "Webhook signing secret rotated. Save it now; it will not be shown again.",
      webhookSecret: rawWebhookSecret,
    });
  } catch (error) {
    logger.error("Failed to rotate webhook secret", {
      merchantId: req.merchant?._id,
      error: error.message,
    });
    return res.status(500).json({ error: "Failed to rotate webhook secret" });
  }
}

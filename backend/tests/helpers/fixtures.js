import crypto from "node:crypto";
import { Merchant } from "../../src/modules/merchants/merchant.model.js";
import { Payment } from "../../src/modules/payments/payment.model.js";
import { hashKey } from "../../src/modules/merchants/merchant.controller.js";

export const TEST_RAZORPAY_KEY_ID = "rzp_test_isolated_123";
export const TEST_RAZORPAY_KEY_SECRET = "test_rzp_key_secret_isolated";
export const TEST_RAZORPAY_WEBHOOK_SECRET = "test_rzp_webhook_secret_isolated";

export async function createTestMerchant(overrides = {}) {
  const rawApiKey =
    overrides.rawApiKey || `key_test_${crypto.randomBytes(12).toString("hex")}`;
  const webhookSecret =
    overrides.webhookSecret ||
    `whsec_test_${crypto.randomBytes(12).toString("hex")}`;

  const merchant = await Merchant.create({
    name: overrides.name || "Test Merchant",
    email:
      overrides.email ||
      `merchant_${crypto.randomBytes(6).toString("hex")}@example.com`,
    passwordHash:
      overrides.passwordHash ||
      "$2b$10$testHashedPasswordPlaceholder0000000000000000000000",
    isEmailVerified: overrides.isEmailVerified ?? true,
    apiKeyHash:
      overrides.apiKeyHash !== undefined
        ? overrides.apiKeyHash
        : hashKey(rawApiKey),
    webhookUrl: overrides.webhookUrl ?? null,
    webhookSecret,
    status: overrides.status || "ACTIVE",
  });

  return { merchant, apiKey: rawApiKey };
}

export async function createTestPayment(merchantId, overrides = {}) {
  return Payment.create({
    merchantId,
    amount: overrides.amount ?? 5000,
    currency: overrides.currency || "INR",
    customerName: overrides.customerName || "Test Customer",
    customerEmail: overrides.customerEmail || "customer@example.com",
    customerPhone: overrides.customerPhone ?? null,
    status: overrides.status || "CREATED",
    razorpayOrderId: overrides.razorpayOrderId ?? null,
    razorpayPaymentId: overrides.razorpayPaymentId ?? null,
    razorpaySignature: overrides.razorpaySignature ?? null,
    refundedAmount: overrides.refundedAmount ?? 0,
    refundStatus: overrides.refundStatus || "NONE",
  });
}

export function signRazorpayPayment({
  orderId,
  paymentId,
  secret = TEST_RAZORPAY_KEY_SECRET,
}) {
  return crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
}

export function signRazorpayWebhook(
  rawBody,
  secret = TEST_RAZORPAY_WEBHOOK_SECRET,
) {
  return crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
}

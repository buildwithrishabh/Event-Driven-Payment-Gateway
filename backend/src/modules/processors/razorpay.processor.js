import crypto from "crypto";
import { razorpayClient } from "../../config/razorpay.js";
import { logger } from "../../config/logger.js";

export async function createOrder({ amount, currency, receipt, notes = {} }) {
  try {
    const order = await razorpayClient.orders.create({
      amount: Math.round(amount),
      currency: currency.toUpperCase(),
      receipt: String(receipt),
      notes,
    });

    return {
      success: true,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      status: order.status,
    };
  } catch (error) {
    logger.error("Razorpay order creation failed", {
      receipt: String(receipt),
      currency,
      error: error.error?.description || error.message,
      code: error.error?.code,
    });
    throw new Error(
      `Razorpay Error: ${error.error?.description || error.message}`
    );
  }
}

// Fetch payment details from razorpay
export async function fetchPayment(paymentId) {
  return razorpayClient.payments.fetch(paymentId);
}

//  Fetch all payments for an order
export async function fetchOrderPayments(orderId) {
  return razorpayClient.orders.fetchPayments(orderId);
}

function safeCompare(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a), "utf8");
  const bufB = Buffer.from(String(b), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// Verify Razorpay Payment Signature
export function verifyPaymentSignature({ orderId, paymentId, signature }) {
  const text = `${orderId}|${paymentId}`;
  const expectedSignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(text)
    .digest("hex");

  return safeCompare(expectedSignature, signature);
}

// Execute RazorpayX Payout (falls back to simulated payout in non-configured dev/test)
export async function createPayout({
  settlementId,
  amount,
  currency = "INR",
  bankAccount,
  merchantName,
  merchantEmail,
}) {
  const accountNumber = process.env.RAZORPAYX_ACCOUNT_NUMBER;
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!accountNumber || !keyId || !keySecret) {
    logger.warn("RAZORPAYX_ACCOUNT_NUMBER not set; simulating payout", {
      settlementId: String(settlementId),
    });
    return {
      id: `pout_sim_${crypto.randomBytes(8).toString("hex")}`,
      status: "processing",
      simulated: true,
    };
  }

  const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
  const response = await fetch("https://api.razorpay.com/v1/payouts", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: authHeader,
    },
    body: JSON.stringify({
      account_number: accountNumber,
      amount: Math.round(amount),
      currency: currency.toUpperCase(),
      mode: "IMPS",
      purpose: "payout",
      queue_if_low_balance: true,
      reference_id: String(settlementId),
      narration: "ClearLedger Settlement",
      fund_account: {
        account_type: "bank_account",
        bank_account: {
          name: bankAccount.beneficiaryName,
          ifsc: bankAccount.ifsc,
          account_number: bankAccount.accountNumber,
        },
        contact: {
          name: merchantName,
          email: merchantEmail,
          type: "vendor",
        },
      },
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      `RazorpayX Payout Error: ${data?.error?.description || response.statusText}`,
    );
  }

  return data;
}

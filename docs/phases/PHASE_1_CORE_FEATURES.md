# Phase 1: Core Business & Money-Movement Features

This guide provides step-by-step instructions and production-ready code snippets to add **Merchant KYC & Bank Accounts**, **API Key Rotation**, **Platform Commission/Fees**, **Settlements/Payouts**, and **Admin Controls** on top of your existing codebase.

---

## Step 1.1: Merchant KYC, Bank Details & Key Rotation

### Why?
- You need verified bank details and KYC status before settling funds to a merchant.
- Each merchant can have a custom commission rate (stored in basis points: `200` = `2.00%`).
- Merchants need a self-serve way to rotate compromised API keys, and suspended merchants must be evicted from Redis immediately.

### 1. Update `backend/src/modules/merchants/merchant.model.js`
Add `kycStatus`, `commissionRateBps`, and `bankAccount` fields to `merchantSchema`:

```js
    kycStatus: {
      type: String,
      enum: ["PENDING", "VERIFIED", "REJECTED"],
      default: "PENDING",
      index: true,
    },
    commissionRateBps: {
      type: Number,
      default: 200, // 200 bps = 2.00% platform fee
      min: 0,
      max: 5000,
    },
    bankAccount: {
      beneficiaryName: { type: String, default: null },
      accountNumber: { type: String, default: null }, // Encrypt at rest in Phase 2
      ifsc: { type: String, default: null },
      razorpayContactId: { type: String, default: null },
      razorpayFundAccountId: { type: String, default: null },
    },
```

### 2. Add Key Rotation & Bank Update in `backend/src/modules/merchants/merchant.controller.js`
Import `redisClient` at the top of `merchant.controller.js`:

```js
import { redisClient } from "../../config/redis.js";
```

Add these two controller functions:

```js
// POST /v1/merchants/me/rotate-key
export async function rotateApiKey(req, res) {
  try {
    const oldApiKey = req.header("x-api-key");
    const oldKeyHash = hashKey(oldApiKey);

    const newRawApiKey = `key_${crypto.randomBytes(24).toString("hex")}`;
    const newKeyHash = hashKey(newRawApiKey);

    await Merchant.findByIdAndUpdate(req.merchant._id, {
      apiKeyHash: newKeyHash,
    });

    // Immediately invalidate old key from Redis auth cache
    await redisClient.del(`auth:merchant:${oldKeyHash}`);

    return res.json({
      message: "API key rotated successfully. Save your new key now.",
      apiKey: newRawApiKey,
    });
  } catch (error) {
    logger.error("API key rotation failed", {
      merchantId: req.merchant?._id,
      error: error.message,
    });
    return res.status(500).json({ error: "Failed to rotate API key" });
  }
}

// PATCH /v1/merchants/me/bank-account
export async function updateBankAccount(req, res) {
  try {
    const { beneficiaryName, accountNumber, ifsc } = req.body;
    if (!beneficiaryName || !accountNumber || !ifsc) {
      return res.status(400).json({
        error: "beneficiaryName, accountNumber, and ifsc are required",
      });
    }

    const merchant = await Merchant.findByIdAndUpdate(
      req.merchant._id,
      {
        bankAccount: {
          beneficiaryName: beneficiaryName.trim(),
          accountNumber: accountNumber.trim(),
          ifsc: ifsc.trim().toUpperCase(),
        },
      },
      { new: true }
    );

    return res.json({
      message: "Bank account updated",
      bankAccount: {
        beneficiaryName: merchant.bankAccount.beneficiaryName,
        ifsc: merchant.bankAccount.ifsc,
        accountNumberLast4: merchant.bankAccount.accountNumber.slice(-4),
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
```

Register them in `backend/src/modules/merchants/merchant.routes.js`:

```js
router.post("/me/rotate-key", authenticateApiKey, rotateApiKey);
router.patch("/me/bank-account", authenticateApiKey, updateBankAccount);
```

---

## Step 1.2: Platform Commission & Fee Engine

### Why?
Every successful payment should record the platform commission fee atomically inside the same MongoDB transaction as the payment credit so merchant balances and platform revenue never drift.

### 1. Update `backend/src/modules/ledger/ledger.model.js`
Add a `category` field and optional `settlementId` reference:

```js
    settlementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Settlement",
      default: null,
      index: true,
    },
    category: {
      type: String,
      enum: ["PAYMENT_CREDIT", "PLATFORM_FEE", "REFUND_DEBIT", "SETTLEMENT_PAYOUT"],
      default: "PAYMENT_CREDIT",
      index: true,
    },
```

Update the unique partial index on `paymentId` so a single `paymentId` can have both `PAYMENT_CREDIT` (CREDIT) and `PLATFORM_FEE` (DEBIT) without colliding:

```js
ledgerEntrySchema.index(
  { paymentId: 1, type: 1, category: 1 },
  { unique: true, partialFilterExpression: { paymentId: { $type: "objectId" }, refundId: null } }
);
```

### 2. Update `backend/src/modules/payments/payment.model.js`
Track fee breakdown directly on each payment:

```js
  feeAmount: {
    type: Number,
    default: 0,
    min: 0,
  },
  netAmount: {
    type: Number,
    default: 0,
    min: 0,
  },
```

### 3. Add Fee Helper in `backend/src/modules/ledger/ledger.service.js`
Add `recordPlatformFee`:

```js
export async function recordPlatformFee(
  { merchantId, paymentId, amount, currency },
  { session } = {}
) {
  if (amount <= 0) return null;

  const existing = await LedgerEntry.findOne({
    paymentId,
    type: "DEBIT",
    category: "PLATFORM_FEE",
  }).session(session || null);

  if (existing) return existing;

  const payload = {
    merchantId,
    paymentId,
    type: "DEBIT",
    category: "PLATFORM_FEE",
    amount,
    currency,
    description: `Platform fee for payment ${paymentId}`,
  };

  const [entry] = await LedgerEntry.create([payload], { session });
  return entry;
}
```

### 4. Deduct Commission in `backend/src/modules/payments/payment.service.js`
Inside `finalizePayment()` (within the existing `session.startTransaction()`):

```js
import { Merchant } from "../merchants/merchant.model.js";
import { recordCredit, recordPlatformFee } from "../ledger/ledger.service.js";

// Inside finalizePayment() after confirming payment is not SUCCEEDED:
const merchant = await Merchant.findById(payment.merchantId).session(session);
const rateBps = merchant?.commissionRateBps ?? 200; // default 2%
const feeAmount = Math.round((payment.amount * rateBps) / 10000);
const netAmount = payment.amount - feeAmount;

payment.status = "SUCCEEDED";
payment.feeAmount = feeAmount;
payment.netAmount = netAmount;
if (razorpayPaymentId) payment.razorpayPaymentId = razorpayPaymentId;
if (razorpaySignature) payment.razorpaySignature = razorpaySignature;
payment.failureReason = null;
payment.processingLock = null;
await payment.save({ session });

// 1. Gross Credit
await recordCredit(
  { merchantId: payment.merchantId, paymentId: payment._id, amount: payment.amount, currency: payment.currency },
  { session }
);

// 2. Platform Fee Debit
await recordPlatformFee(
  { merchantId: payment.merchantId, paymentId: payment._id, amount: feeAmount, currency: payment.currency },
  { session }
);
```

---

## Step 1.3: Settlement & Payout Engine

### Why?
Merchants need to withdraw their `availableBalance` to their bank account via RazorpayX Payouts, with strict atomic balance checks so double-withdrawals are impossible.

### 1. Create `backend/src/modules/settlements/settlement.model.js`

```js
import mongoose from "mongoose";

const settlementSchema = new mongoose.Schema(
  {
    merchantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Merchant",
      required: true,
      index: true,
    },
    amount: { type: Number, required: true, min: 100 }, // in paise
    currency: { type: String, default: "INR", uppercase: true },
    status: {
      type: String,
      enum: ["PENDING", "PROCESSING", "SUCCEEDED", "FAILED", "REVERSED"],
      default: "PENDING",
      index: true,
    },
    processorPayoutId: { type: String, default: null, index: true },
    failureReason: { type: String, default: null },
  },
  { timestamps: true }
);

export const Settlement = mongoose.model("Settlement", settlementSchema);
```

### 2. Create `backend/src/modules/settlements/settlement.service.js`

```js
import mongoose from "mongoose";
import { Settlement } from "./settlement.model.js";
import { Merchant } from "../merchants/merchant.model.js";
import { OutboxEvent } from "../payments/outbox.model.js";
import { LedgerEntry } from "../ledger/ledger.model.js";
import { getBalance } from "../ledger/ledger.service.js";

export async function requestSettlement({ merchantId, amount }) {
  const merchant = await Merchant.findById(merchantId);
  if (!merchant || merchant.kycStatus !== "VERIFIED") {
    throw { statusCode: 403, message: "Merchant KYC must be VERIFIED for settlements." };
  }
  if (!merchant.bankAccount?.accountNumber || !merchant.bankAccount?.ifsc) {
    throw { statusCode: 400, message: "Merchant bank account is not configured." };
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // Check balance inside transaction
    const { availableBalance } = await getBalance(merchantId, "INR");
    const payoutAmount = amount ? Number(amount) : availableBalance;

    if (payoutAmount < 100 || payoutAmount > availableBalance) {
      throw { statusCode: 400, message: "Insufficient available balance for settlement." };
    }

    const [settlement] = await Settlement.create(
      [{ merchantId, amount: payoutAmount, currency: "INR", status: "PENDING" }],
      { session }
    );

    // Reserve funds immediately in Ledger to prevent concurrent double-payouts
    await LedgerEntry.create(
      [
        {
          merchantId,
          paymentId: settlement._id, // Or make paymentId optional in LedgerEntry for settlements
          settlementId: settlement._id,
          type: "DEBIT",
          category: "SETTLEMENT_PAYOUT",
          amount: payoutAmount,
          currency: "INR",
          description: `Settlement payout ${settlement._id}`,
        },
      ],
      { session }
    );

    await OutboxEvent.create(
      [
        {
          aggregateType: "SETTLEMENT",
          aggregateId: settlement._id.toString(),
          eventType: "SETTLEMENT_CREATED",
          payload: { settlementId: settlement._id.toString(), merchantId: merchantId.toString() },
          status: "PENDING",
        },
      ],
      { session }
    );

    await session.commitTransaction();
    return settlement;
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    await session.endSession();
  }
}
```

> **Note:** In `backend/src/modules/ledger/ledger.model.js`, make `paymentId` `required: false, default: null` so `SETTLEMENT_PAYOUT` entries only need `settlementId`.

### 3. Add `SETTLEMENT` Support to Outbox & Workers
- Add `SETTLEMENT` to `aggregateType` and `SETTLEMENT_CREATED` to `eventType` in `backend/src/modules/payments/outbox.model.js`.
- Create `backend/src/queues/settlement.queue.js` and `backend/src/workers/settlement.worker.js` (mirroring `refund.queue.js` and `refund.worker.js`) to call RazorpayX Payouts API and update `Settlement.status` to `SUCCEEDED` or `FAILED`.
- If a payout fails permanently, record a compensating `CREDIT` entry in `LedgerEntry` so the merchant's balance is restored.

---

## Step 1.4: Platform Admin Controls

### 1. Create `backend/src/middleware/adminAuth.js`

```js
import crypto from "crypto";

export function authenticateAdmin(req, res, next) {
  const providedKey = req.header("x-admin-key");
  const expectedKey = process.env.ADMIN_API_KEY;

  if (!expectedKey) {
    return res.status(500).json({ error: "ADMIN_API_KEY is not configured" });
  }
  if (!providedKey) {
    return res.status(401).json({ error: "Unauthorized: Missing x-admin-key" });
  }

  const a = Buffer.from(providedKey);
  const b = Buffer.from(expectedKey);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({ error: "Forbidden: Invalid admin key" });
  }

  return next();
}
```

### 2. Create `backend/src/modules/admin/admin.routes.js`
Add endpoints for:
- `PATCH /v1/admin/merchants/:id/kyc` (Approve/Reject merchant KYC)
- `PATCH /v1/admin/merchants/:id/status` (Suspend/Activate merchant + clear Redis `auth:merchant:<apiKeyHash>` cache)
- `GET /v1/admin/revenue` (Aggregate all `LedgerEntry` where `category: "PLATFORM_FEE"`)

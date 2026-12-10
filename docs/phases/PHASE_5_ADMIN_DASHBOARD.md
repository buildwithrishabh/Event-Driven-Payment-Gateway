# Phase 5: Admin Dashboard & Platform Operations Console

This guide provides step-by-step instructions and production-ready code patterns to build a **Platform Admin Dashboard & Operations Console** on top of the existing Event-Driven Payment Gateway & Ledger Engine.

It complements the merchant-facing ClearLedger console (`frontend/`) with operator controls for **Merchant KYC**, **Account Suspension**, **Commission Rate Management**, **Settlement Approvals**, **Platform Revenue & GMV Oversight**, **Outbox/Queue Monitoring**, and **Audit Logging**.

---

## Step 5.1: Admin Authentication, RBAC & Audit Log

### Why?
- Admin endpoints must be strictly isolated from merchant API keys and merchant JWT sessions.
- Every sensitive operator action (KYC approval/rejection, merchant suspension, commission update, settlement approval/failure) should be recorded in an immutable audit log.

### 1. Add `role` to `backend/src/modules/merchants/merchant.model.js`
Add a `role` field to `merchantSchema` (defaulting all signups to `"MERCHANT"`):

```js
    role: {
      type: String,
      enum: ["MERCHANT", "ADMIN"],
      default: "MERCHANT",
      index: true,
    },
```

> **Note:** Promote an initial operator account to `"ADMIN"` via a one-off seed script or MongoDB shell, or support an `ADMIN_API_KEY` header for headless ops scripts.

### 2. Create `backend/src/modules/admin/adminAudit.model.js`
Append-only audit trail for all admin mutations:

```js
import mongoose from "mongoose";

const adminAuditSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Merchant",
      default: null, // null when authenticated via static ADMIN_API_KEY
    },
    actorEmail: {
      type: String,
      default: "system-admin-key",
    },
    action: {
      type: String,
      required: true,
      index: true,
      // e.g. "MERCHANT_KYC_UPDATED", "MERCHANT_STATUS_UPDATED",
      // "MERCHANT_COMMISSION_UPDATED", "SETTLEMENT_APPROVED", "SETTLEMENT_FAILED", "OUTBOX_RETRIED"
    },
    targetType: {
      type: String,
      enum: ["MERCHANT", "SETTLEMENT", "OUTBOX"],
      required: true,
    },
    targetId: {
      type: String,
      required: true,
      index: true,
    },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
    reason: { type: String, default: null },
  },
  { timestamps: true },
);

// Prevent updates or deletes to preserve audit integrity
adminAuditSchema.pre(["updateOne", "findOneAndUpdate", "deleteOne", "findOneAndDelete"], function () {
  throw new Error("AdminAuditLog entries are immutable.");
});

export const AdminAuditLog = mongoose.model("AdminAuditLog", adminAuditSchema);
```

### 3. Create `backend/src/middleware/adminAuth.js`
Support both cookie/bearer JWT sessions (where `role === "ADMIN"`) and timing-safe `x-admin-key` verification:

```js
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { Merchant } from "../modules/merchants/merchant.model.js";

function timingSafeEqualStr(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function requireAdmin(req, res, next) {
  try {
    // Option A: Static x-admin-key for ops/CLI tooling
    const adminKey = req.header("x-admin-key");
    if (adminKey && process.env.ADMIN_API_KEY) {
      if (timingSafeEqualStr(adminKey, process.env.ADMIN_API_KEY)) {
        req.admin = { _id: null, email: "system-admin-key", role: "ADMIN" };
        return next();
      }
      return res.status(403).json({ error: "Forbidden: Invalid admin key" });
    }

    // Option B: HttpOnly JWT cookie or Authorization Bearer token
    const token =
      req.cookies?.token ||
      (req.header("authorization")?.startsWith("Bearer ")
        ? req.header("authorization").slice(7)
        : null);

    if (!token) {
      return res.status(401).json({ error: "Unauthorized: Admin authentication required" });
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const admin = await Merchant.findById(payload.merchantId || payload.id).select(
      "_id name email role status",
    );

    if (!admin || admin.status !== "ACTIVE" || admin.role !== "ADMIN") {
      return res.status(403).json({ error: "Forbidden: Admin privileges required" });
    }

    req.admin = admin;
    return next();
  } catch (err) {
    return res.status(401).json({ error: "Unauthorized: Invalid or expired admin session" });
  }
}
```

---

## Step 5.2: Admin Backend APIs (`/v1/admin/*`)

### 1. Create `backend/src/modules/admin/admin.controller.js`
Group the handlers cleanly by domain (or split into `admin.merchants.controller.js`, `admin.settlements.controller.js`, `admin.ops.controller.js`):

#### A. Merchants, KYC & Commission
- `GET /v1/admin/merchants`: Paginated list with `?kycStatus=PENDING&status=ACTIVE&q=search&page=1&limit=20`. Mask `bankAccount.accountNumber` to last 4 digits in responses.
- `PATCH /v1/admin/merchants/:id/kyc`: Validate `{ kycStatus: "VERIFIED" | "REJECTED", reason? }`, update merchant, and write an `AdminAuditLog` entry.
- `PATCH /v1/admin/merchants/:id/status`: Validate `{ status: "ACTIVE" | "SUSPENDED", reason? }`, update merchant, **delete `auth:merchant:${merchant.apiKeyHash}` from Redis** so suspended keys fail immediately, and log to `AdminAuditLog`.
- `PATCH /v1/admin/merchants/:id/commission`: Validate `{ commissionRateBps }` (`0 <= bps <= 5000`), update merchant, and log to `AdminAuditLog`.

```js
// Example: Suspend/Activate merchant with Redis cache invalidation
export async function updateMerchantStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { status, reason } = req.body;
    if (!["ACTIVE", "SUSPENDED"].includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }

    const merchant = await Merchant.findById(id).select("+apiKeyHash");
    if (!merchant) return res.status(404).json({ error: "Merchant not found" });

    const before = { status: merchant.status };
    merchant.status = status;
    await merchant.save();

    if (merchant.apiKeyHash) {
      await redisClient.del(`auth:merchant:${merchant.apiKeyHash}`);
    }

    await AdminAuditLog.create({
      actorId: req.admin._id,
      actorEmail: req.admin.email,
      action: "MERCHANT_STATUS_UPDATED",
      targetType: "MERCHANT",
      targetId: merchant._id.toString(),
      before,
      after: { status },
      reason: reason || null,
    });

    return res.json({ id: merchant._id, status: merchant.status });
  } catch (err) {
    next(err);
  }
}
```

#### B. Settlements & Payouts
- `GET /v1/admin/settlements`: Paginated cross-merchant list (`?status=PENDING&page=1&limit=20`), populated with merchant `name`, `email`, and masked `bankAccount`.
- `POST /v1/admin/settlements/:id/approve`: Transition `PENDING` -> `PROCESSING` / `PROCESSED` (storing `utr` / payout reference) inside a MongoDB transaction and write `AdminAuditLog`.
- `POST /v1/admin/settlements/:id/fail`: Inside a MongoDB transaction, mark settlement `FAILED` with failure reason and insert a **compensating `CREDIT` `LedgerEntry`** (`SETTLEMENT_REVERSAL` / refunding the `SETTLEMENT_PAYOUT` debit created in `backend/src/settlement/settlement.service.js`), then write `AdminAuditLog`.

#### C. Platform Overview, Outbox & Queue Health
- `GET /v1/admin/overview`:
  - Aggregate `Payment` (`SUCCEEDED`) for total GMV and payment count.
  - Aggregate `LedgerEntry` (`category: "PLATFORM_FEE"`) for platform fee revenue.
  - Count `Merchant` grouped by `kycStatus` and `status`.
  - Count `Settlement` grouped by `status` and total payout amount.
- `GET /v1/admin/outbox`: List `OutboxEvent` records filtered by `?status=PENDING|FAILED` so operators can spot stuck relays.
- `POST /v1/admin/outbox/:id/retry`: Reset a `FAILED` `OutboxEvent` back to `PENDING` (clearing `nextRetryAt` / error state) and record `OUTBOX_RETRIED` in `AdminAuditLog`.
- `GET /v1/admin/queues`: Call `getJobCounts("waiting", "active", "failed", "delayed")` on `paymentQueue`, `refundQueue`, `webhookQueue`, and `emailQueue`.
- `GET /v1/admin/audit-logs`: Paginated `AdminAuditLog` feed.

### 2. Create `backend/src/modules/admin/admin.routes.js` and mount in `backend/src/app.js`
```js
import { Router } from "express";
import { requireAdmin } from "../../middleware/adminAuth.js";
// import controllers...

const router = Router();
router.use(requireAdmin);

// Merchants & KYC
router.get("/merchants", listMerchants);
router.patch("/merchants/:id/kyc", updateMerchantKyc);
router.patch("/merchants/:id/status", updateMerchantStatus);
router.patch("/merchants/:id/commission", updateMerchantCommission);

// Settlements
router.get("/settlements", listSettlements);
router.post("/settlements/:id/approve", approveSettlement);
router.post("/settlements/:id/fail", failSettlement);

// Platform Ops & Audit
router.get("/overview", getPlatformOverview);
router.get("/outbox", listOutboxEvents);
router.post("/outbox/:id/retry", retryOutboxEvent);
router.get("/queues", getQueueHealth);
router.get("/audit-logs", listAuditLogs);

export default router;
```

In `backend/src/app.js`, mount alongside the existing `/v1/*` routes:

```js
import adminRoutes from "./modules/admin/admin.routes.js";
// ...
app.use("/v1/admin", adminRoutes);
```

---

## Step 5.3: Admin Frontend Console (`frontend/src/pages/admin/`)

### 1. API Client & Auth Guard
- **`frontend/src/lib/adminApi.js`**: Thin wrapper around the existing `api.js` client for `/v1/admin/*` endpoints.
- **`frontend/src/context/AuthContext.jsx`**: Expose `user.role` (or `isAdmin`) from the `/v1/auth/me` response.
- **`frontend/src/components/layout/AdminRoute.jsx`**: Redirect non-admin users to `/` and unauthenticated users to `/connect`.

### 2. Add `/admin/*` Routes in `frontend/src/App.jsx`
Lazy-load the admin pages and nest them under `AdminRoute` (with an admin sidebar section in `Sidebar.jsx` shown only when `isAdmin` is true):
- `/admin` -> `AdminOverviewPage.jsx`
- `/admin/merchants` -> `AdminMerchantsPage.jsx`
- `/admin/settlements` -> `AdminSettlementsPage.jsx`
- `/admin/ops` -> `AdminOpsPage.jsx` (Outbox, BullMQ Queues, Audit Logs)

### 3. UI Views (Reusing `frontend/src/components/ui/`)
1. **`AdminOverviewPage.jsx`**:
   - Top KPI row using `StatCard`: Platform GMV, Platform Fee Revenue, Pending KYC Count, Pending Settlements.
   - Quick links to pending KYC and pending settlement queues.
2. **`AdminMerchantsPage.jsx`**:
   - Filter tabs (`ALL`, `PENDING` KYC, `VERIFIED`, `REJECTED`, `SUSPENDED`).
   - Table with merchant name, email, `kycStatus` `Badge`, `status` `Badge`, `commissionRateBps` (inline edit), masked bank details (`ifsc` + last 4 digits), and Verify / Reject / Suspend actions.
3. **`AdminSettlementsPage.jsx`**:
   - Filter tabs (`PENDING`, `PROCESSING`, `PROCESSED`, `FAILED`).
   - Approve (with UTR input modal) and Fail (with reason modal) actions.
4. **`AdminOpsPage.jsx`**:
   - BullMQ queue depth cards (`payment`, `refund`, `webhook`, `email`).
   - `OutboxEvent` table with status filter and one-click **Retry** button for failed events.
   - Recent `AdminAuditLog` timeline.

---

## Verification Checklist
- [ ] Non-admin merchant session receives `403 Forbidden` on all `/v1/admin/*` routes.
- [ ] Suspending a merchant immediately invalidates `auth:merchant:<apiKeyHash>` in Redis and blocks subsequent `x-api-key` requests.
- [ ] Approving KYC enables `requestSettlement()` in `backend/src/settlement/settlement.service.js`.
- [ ] Failing a settlement atomically creates a compensating `CREDIT` ledger entry so the merchant's available balance is restored.
- [ ] Every admin mutation creates an immutable `AdminAuditLog` record.
- [ ] Frontend `/admin/*` routes are hidden from standard merchants and guarded by `AdminRoute`.

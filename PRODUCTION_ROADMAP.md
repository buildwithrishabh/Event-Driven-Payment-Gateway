# Production Roadmap: Event-Driven Payment Gateway & Ledger Engine

This guide outlines everything required to take this project from its current **MVP / Portfolio** state to a **real-world, production-ready Payment Gateway & Ledger Engine**. Every item below is mapped directly to the existing codebase.

---

## 1. Current State Audit

### What is Already Production-Grade
- **Transactional Outbox Pattern:** `backend/src/modules/payments/payment.controller.js` & `backend/src/workers/outbox.relay.js` ensure payment/refund intents and outbox events are committed atomically.
- **Idempotency:** `backend/src/middleware/idempotency.js` uses Redis `SET NX` atomic locks and 24-hour response caching to prevent duplicate payments and refunds.
- **Immutable Append-Only Ledger:** `backend/src/modules/ledger/ledger.model.js` blocks updates/deletes via Mongoose pre-hooks and enforces unique partial indexes per `paymentId` (`CREDIT`) and `refundId` (`DEBIT`).
- **Async Workers & Reconciliation:** BullMQ workers (`payment.worker.js`, `refund.worker.js`, `webhook.worker.js`) + `reconciliation.worker.js` (60s sweep) handle retries and stuck payments.
- **Security & Validation:** `helmet`, `cors`, `zod` request validation (`backend/src/validations/index.js`), SHA-256 hashed API keys (`backend/src/middleware/auth.js`), HMAC-SHA256 webhook signatures, and SSRF protection (`backend/src/utils/ssrfValidator.js`).
- **Observability & Testing:** Winston structured logging, Prometheus metrics (`/metrics`), and Vitest + Supertest + `mongodb-memory-server` test suite.

### What is Missing for Real-World Production
1. **No Platform Commission / Fee Engine:** Currently 100% of the payment amount is credited to the merchant (`backend/src/modules/payments/payment.service.js`).
2. **No Merchant Settlement / Payouts:** Funds stay as virtual ledger balances; there is no bank payout flow (e.g., RazorpayX Payouts) or merchant bank account / KYC model.
3. **No Admin / Platform Owner Controls:** No way to approve/suspend merchants, view platform-wide revenue, or trigger/monitor payouts.
4. **Security Gaps:** No rate limiting, `/metrics` is publicly exposed, `webhookSecret` is stored in plaintext, and no API key rotation/revocation endpoint exists.
5. **Single-Process Architecture:** API server and all BullMQ workers currently boot inside one Node process (`backend/src/app.js`).

---

## 2. Phase 1: Core Business & Money-Movement Features

### Step 1.1: Merchant KYC, Bank Details & Key Management
- **Why:** You cannot legally or technically settle money to a merchant without verified bank details and KYC status. Merchants also need a way to rotate compromised API keys.
- **Where to change:**
  - `backend/src/modules/merchants/merchant.model.js`: Add `kycStatus` (`PENDING | VERIFIED | REJECTED`), `commissionRateBps` (basis points, e.g., `200` = 2.00%), and `bankAccount` (`accountNumber`, `ifsc`, `beneficiaryName`, `razorpayFundAccountId`).
  - `backend/src/modules/merchants/merchant.controller.js` & `merchant.routes.js`: Add `POST /v1/merchants/me/rotate-key` (generates new `apiKey`, updates `apiKeyHash`, and **deletes** the old `auth:merchant:<oldHash>` key from Redis).
  - `backend/src/middleware/auth.js`: Ensure `SUSPENDED` merchants are immediately blocked by invalidating Redis cache on status change.

### Step 1.2: Platform Commission & Fee Engine
- **Why:** As the platform owner, you earn a fee (e.g., 2% + GST) on every successful transaction.
- **Where to change:**
  - `backend/src/modules/ledger/ledger.model.js`: Add a `category` enum field: `PAYMENT_CREDIT`, `PLATFORM_FEE`, `REFUND_DEBIT`, `SETTLEMENT_PAYOUT`.
  - `backend/src/modules/payments/payment.model.js`: Add `feeAmount` and `netAmount` fields.
  - `backend/src/modules/payments/payment.service.js` (`finalizePayment`): Inside the existing MongoDB transaction, calculate `feeAmount` using the merchant's `commissionRateBps`, record the gross `CREDIT` (`PAYMENT_CREDIT`), and record a `DEBIT` (`PLATFORM_FEE`) — or credit `netAmount` directly depending on your accounting model.
  - `backend/src/modules/ledger/ledger.service.js`: Update `getBalance()` to reflect net available balance accurately.

### Step 1.3: Settlement & Payout Engine
- **Why:** Move money from your Razorpay Master Account to the merchant's bank account and zero out their payable ledger balance.
- **Where to add/change:**
  - Create `backend/src/modules/settlements/` (`settlement.model.js`, `settlement.service.js`, `settlement.controller.js`, `settlement.routes.js`).
  - Create `backend/src/queues/settlement.queue.js` and `backend/src/workers/settlement.worker.js`.
  - `backend/src/modules/processors/razorpay.processor.js`: Add RazorpayX Payouts integration (`createContact`, `createFundAccount`, `createPayout`).
  - `backend/src/workers/outbox.relay.js`: Handle `SETTLEMENT_CREATED` events.
  - `backend/src/modules/webhooks/razorpay.webhook.js`: Handle `payout.processed`, `payout.failed`, and `payout.reversed` events.
  - **Rule:** Always debit `SETTLEMENT_PAYOUT` in the ledger atomically when initiating/confirming a payout (never allow `availableBalance` to go negative).

### Step 1.4: Platform Admin Module
- **Why:** Platform owners need operational control over merchants, KYC verification, and revenue visibility.
- **Where to add:**
  - Create `backend/src/middleware/adminAuth.js` (validating an `x-admin-key` or JWT/RBAC token).
  - Create `backend/src/modules/admin/` with endpoints to:
    - Approve/Reject merchant KYC (`PATCH /v1/admin/merchants/:id/kyc`)
    - Suspend/Activate merchants (`PATCH /v1/admin/merchants/:id/status` + Redis cache invalidation)
    - View platform-wide commission revenue (`GET /v1/admin/revenue`)

---

## 3. Phase 2: Security & Auth Hardening

1. **Rate Limiting (`express-rate-limit` + `rate-limit-redis`):**
   - Apply strict rate limits to `POST /v1/merchants` (prevent spam registrations), `/v1/checkout/*`, and `/v1/payments`.
2. **Protect `/metrics` Endpoint:**
   - In `backend/src/app.js`, restrict `GET /metrics` using bearer token auth or internal VPC/IP allowlisting so Prometheus can scrape it without exposing internal metrics publicly.
3. **Timing-Safe Signature Comparison:**
   - In `backend/src/modules/processors/razorpay.processor.js` and `backend/src/modules/webhooks/razorpay.webhook.js`, replace `expectedSignature === signature` with `crypto.timingSafeEqual()` (checking buffer lengths first) to prevent timing attacks.
4. **Encrypt Sensitive Secrets at Rest:**
   - Encrypt `webhookSecret` and `bankAccount.accountNumber` using AES-256-GCM before saving to MongoDB (`ENCRYPTION_KEY` in `.env`).
5. **Strict CORS & Helmet Configuration:**
   - Remove `http://localhost:*` origins when `NODE_ENV === "production"` in `backend/src/app.js`.

---

## 4. Phase 3: Reliability & Scaling

1. **Separate API Process from Worker Processes:**
   - Currently `backend/src/app.js` runs Express, `outboxRelay`, `reconciliationWorker`, and all 3 BullMQ workers in one process.
   - Split into two entrypoints:
     - `src/server.js` (HTTP API only)
     - `src/worker.js` (Outbox relay + Reconciliation + BullMQ workers)
   - This lets you scale API servers and background workers independently without duplicating polling timers (`outboxRelay` / `reconciliationWorker`).
2. **MongoDB Replica Set (Mandatory for Transactions):**
   - `finalizePayment()`, `createPayment()`, and `createRefund()` use `mongoose.startSession()` + transactions. In production, use **MongoDB Atlas** or a self-hosted **3-node Replica Set** (standalone MongoDB will fail on transactions).
3. **Redis Persistence:**
   - Enable Redis **AOF (`appendonly yes`)** so BullMQ jobs and idempotency keys are not lost on Redis restart.
4. **Dead Letter Queue (DLQ) & Alerting:**
   - Keep failed BullMQ jobs (`removeOnFail: false` or move to a DLQ after max retries) and add an alert/dashboard view for permanently failed payments, refunds, and webhooks.

---

## 5. Phase 4: Deployment, CI/CD & Observability

### Infrastructure Stack
- **Backend API & Workers:** Dockerized Node.js (`backend/Dockerfile`) deployed on **Railway / Render / AWS ECS / Fly.io** (run API and Worker as separate services).
- **Database:** MongoDB Atlas (M10+ for production).
- **Cache & Queues:** Upstash Redis / Redis Cloud / AWS ElastiCache (with TLS enabled).
- **Frontend Console:** `frontend/` deployed on **Vercel** (`frontend/vercel.json` is already configured), pointing `VITE_API_BASE_URL` to your production API domain.
- **DNS & SSL:** Custom domain with HTTPS/TLS termination (required by Razorpay webhooks).

### Required Production Environment Variables
Ensure all secrets are stored in your hosting provider's Secret Manager (never commit `.env`):
- `NODE_ENV=production`
- `PORT=3000`
- `MONGO_URI` (Replica Set URI)
- `REDIS_URL` (TLS `rediss://` if managed)
- `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET` (Live keys, not `rzp_test_`)
- `RAZORPAY_WEBHOOK_SECRET` (Configured in Razorpay Dashboard for `https://api.yourdomain.com/v1/webhooks/razorpay`)
- `FRONTEND_URL` (e.g. `https://app.yourdomain.com`)
- `ADMIN_API_KEY` & `ENCRYPTION_KEY` (once Phase 1 & 2 are added)

### CI/CD & Monitoring
- **CI Pipeline (GitHub Actions):** Run `npm test` (Vitest) and `npm run build` (frontend) on every PR before merging to `main`.
- **Monitoring:** Scrape `/metrics` with Prometheus + Grafana dashboards for:
  - `outboxLagGauge` (alert if > 50 for > 1 min)
  - `paymentCounter` / `refundCounter` / `webhookCounter` failure spikes
  - `httpRequestDuration` p95/p99 latency
- **Log Aggregation:** Ship Winston JSON logs (`backend/logs/`) to Datadog, Loki, or CloudWatch.

---

## 6. Phase 5: Admin Dashboard & Platform Operations Console

A dedicated operator console (separate from the merchant-facing ClearLedger dashboard) for KYC review, merchant lifecycle management, settlement approvals, platform revenue tracking, and worker/outbox observability.

### Step 5.1: Admin Authentication & RBAC
- **Backend (`backend/src/middleware/adminAuth.js`, `backend/src/modules/admin/`):**
  - Add `role` (`"MERCHANT" | "ADMIN"`) to `Merchant` (or a dedicated `Admin` collection) and issue admin-scoped JWT cookies / `x-admin-key` verification with `crypto.timingSafeEqual()`.
  - Add `requireAdmin` middleware that rejects non-admin sessions with `403 Forbidden`.
  - Log every admin mutation (KYC decision, status change, commission edit, settlement action) to an append-only `AdminAuditLog` collection (`actorId`, `action`, `targetType`, `targetId`, `before`, `after`, `timestamp`).

### Step 5.2: Admin Backend APIs (`/v1/admin/*`)
- **Merchants & KYC (`backend/src/modules/admin/admin.merchants.controller.js`):**
  - `GET /v1/admin/merchants`: Paginated, filterable by `kycStatus`, `status`, and search query.
  - `PATCH /v1/admin/merchants/:id/kyc`: Approve (`VERIFIED`) or reject (`REJECTED`) KYC with optional rejection reason.
  - `PATCH /v1/admin/merchants/:id/status`: Suspend (`SUSPENDED`) or activate (`ACTIVE`) a merchant and immediately invalidate `auth:merchant:<apiKeyHash>` in Redis.
  - `PATCH /v1/admin/merchants/:id/commission`: Update `commissionRateBps` (0–5000 bps).
- **Settlements & Payouts (`backend/src/modules/admin/admin.settlements.controller.js`):**
  - `GET /v1/admin/settlements`: List cross-merchant settlements (`PENDING`, `PROCESSING`, `PROCESSED`, `FAILED`).
  - `POST /v1/admin/settlements/:id/approve` & `.../fail`: Trigger payout processing or mark failed (with compensating `CREDIT` ledger entry if funds were reserved in `settlement.service.js`).
- **Platform Metrics & System Health (`backend/src/modules/admin/admin.ops.controller.js`):**
  - `GET /v1/admin/overview`: Cross-merchant GMV, total platform fee revenue (`PLATFORM_FEE` ledger entries), active/pending-KYC merchant counts, and refund rate.
  - `GET /v1/admin/outbox`: Inspect `PENDING` / `FAILED` `OutboxEvent` records with a `POST /v1/admin/outbox/:id/retry` endpoint.
  - `GET /v1/admin/queues`: Surface BullMQ queue counts (`waiting`, `active`, `failed`, `delayed`) for `payment`, `refund`, `webhook`, and `email` queues.

### Step 5.3: Admin Frontend Console (`frontend/src/pages/admin/`)
- **Routing & Auth (`frontend/src/App.jsx`, `frontend/src/context/AuthContext.jsx`):**
  - Add an `AdminRoute` guard and `/admin/*` routes (`Overview`, `Merchants & KYC`, `Settlements`, `Transactions & Ledger`, `System & Queues`, `Audit Log`).
  - Reuse existing UI primitives in `frontend/src/components/ui/` (`StatCard`, `Badge`, `PageHeader`, `Pagination`, `AlertBanner`, `Card`).
- **Core Admin Views:**
  - **Overview:** Platform GMV, net fee revenue, pending KYC queue, and pending settlements summary.
  - **Merchants & KYC:** Queue of `PENDING` KYC merchants with bank account details (`beneficiaryName`, `ifsc`, masked `accountNumber`), one-click Verify/Reject, Suspend/Activate toggle, and `commissionRateBps` editor.
  - **Settlements:** Filterable payout table with approve/fail actions and UTR/reference tracking.
  - **Ops & Outbox Monitor:** Live `/health` + BullMQ queue depths, failed webhook/outbox event inspector, and manual retry controls.

---

## 7. Pre-Launch Production Checklist

- [ ] Switch `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET` from Test mode to Live mode.
- [ ] Register production webhook URL (`https://api.yourdomain.com/v1/webhooks/razorpay`) in Razorpay Dashboard with `payment.captured`, `payment.failed`, `order.paid`, and payout events.
- [ ] Verify MongoDB is running as a Replica Set and indexes are built.
- [ ] Confirm Redis AOF persistence is enabled.
- [ ] Run `npm test` and test an end-to-end ₹1 live transaction (Payment → Webhook → Ledger → Refund).
- [ ] Verify rate limiting, `/metrics` auth, and CORS `FRONTEND_URL`.
- [ ] Set up automated daily backups for MongoDB.

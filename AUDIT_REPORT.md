# ClearLedger — Project Audit Report

**Date:** 2026-12-28  
**Scope:** Full-stack audit of `Event-Driven Payment Gateway & Ledger Engine` (backend API, workers, MongoDB/Redis layer, monitoring, Docker config, and React frontend).  
**Target load assumption:** ~100 concurrent users (not specified by user; no load test was executed).  
**Mode:** Audit only — no source code files were modified.

---

## 1. Overall Verdict & Top Blockers

**Overall Verdict: Ready with fixes (Not ready for live money until High/Critical items are closed).**

ClearLedger has strong architectural fundamentals: decoupled Express 5 API + BullMQ worker processes, MongoDB replica-set ACID transactions, transactional outbox pattern, immutable double-entry ledger with Mongoose guards, atomic refund reservations, optimistic settlement locks, timing-safe HMAC/admin key checks, SSRF protection, and a clean test suite (**17/17 files, 133/133 tests passed** locally). The frontend builds cleanly in `6.54s`.

**Top blockers before handling real money in production:**
1. **Production dependency vulnerabilities** (`npm audit --omit=dev`): Backend has **2 critical, 2 high, 2 moderate (6 total)** (`axios`, `body-parser`, `bullmq`, `mongodb`, `mongoose`, `semver`). Frontend has **1 high, 1 moderate (2 total)** (`react-router`, `react-router-dom`).
2. **Worker metrics & alerts broken in Docker Compose**: `backend/docker-compose.yml` sets `WORKER_METRICS_PORT=9100`, while `backend/monitoring/prometheus/prometheus.yaml` scrapes `worker:3001`, and `alerts.yml` is not mounted in Compose.
3. **Plaintext encryption fallback**: `backend/src/utils/crypto.js` silently stores `webhookSecret` and bank account numbers in plaintext when `ENCRYPTION_KEY` is unset, even in production.
4. **Inbound Razorpay payout webhook bugs**: Non-ObjectId `reference_id` can trigger a `CastError` 500, and `payout.processed` can overwrite a `FAILED`/`REVERSED` settlement to `SUCCEEDED`.
5. **Outbound webhook secret cannot be rotated or recovered**: Merchants receive `whsec_...` once during registration (`POST /v1/auth/register`) with no dashboard UI or API endpoint to rotate or regenerate it.

---

## 2. Feature Inventory & Readiness Table

| Feature | Key Files | Verdict | Evidence | Main Issue |
| :--- | :--- | :--- | :--- | :--- |
| Merchant Auth (Register, Verify Email, Login, Refresh, Logout) | `backend/src/modules/auth/auth.controller.js`, `frontend/src/pages/ConnectPage.jsx`, `VerifyEmailPage.jsx` | Ready with fixes | Verified (tests + build) / Read | No Zod `validate()` middleware on auth routes; auth card polished & single-column. |
| API Key Lifecycle (Generate, Rotate, Revoke) | `backend/src/modules/merchants/merchant.controller.js`, `ApiKeysSettingsSection.jsx` | Ready | Verified (tests) / Read | Password-confirmed rotation & Redis cache invalidation work cleanly. |
| Payment Creation & Hosted Checkout | `payment.routes.js`, `payment.service.js`, `payment.worker.js`, `checkout.routes.js`, `CheckoutPage.jsx` | Ready with fixes | Verified (tests + build) / Read | Idempotency key hashing is not canonicalized (`JSON.stringify`). |
| Double-Entry Ledger & Balance Aggregation | `ledger.model.js`, `ledger.service.js`, `ledger.routes.js`, `LedgerPage.jsx` | Ready with fixes | Verified (tests + build) / Read | `reverseSettlementFunds` writes `category: "SETTLEMENT_PAYOUT"` instead of `"SETTLEMENT_REVERSAL"`. |
| Refunds (Full/Partial + Atomic Guard + Rollback) | `refund.service.js`, `refund.worker.js`, `RefundsPage.jsx` | Ready | Verified (tests + build) / Read | Strong atomic conditional update + `WriteConflict` handling + rollback on exhausted retries. |
| Settlements & Payouts | `settlement.service.js`, `settlement.routes.js`, `settlement.worker.js`, `SettlementsPage.jsx` | Ready with fixes | Verified (tests + build) / Read | `reverseSettlementFunds` wrong category; `settlement.routes.js` lacks Zod `validate()`. |
| Inbound Razorpay Webhooks | `razorpay.webhook.js`, `webhook.routes.js` | Not ready | Verified (tests) / Read | Missing `ObjectId.isValid` on `payout.reference_id` and missing terminal-state guard on `payout.processed`. |
| Outbound Merchant Webhooks | `webhook.worker.js`, `webhook.queue.js`, `ssrfValidator.js`, `WebhooksSettingsSection.jsx`, `WebhooksPage.jsx` | Ready with fixes | Read | No endpoint or UI to rotate/regenerate `webhookSecret` after signup; SSRF check blocks local/private IPs properly. |
| Reconciliation & Outbox Relay | `outbox.relay.js`, `reconciliation.worker.js`, `outbox.model.js` | Ready with fixes | Verified (tests) / Read | `reconciliation.worker.js` lacks `isRunning` overlap guard, `.limit()`, and compound DB indexes. |
| Admin Console & RBAC (13 routes) | `admin.routes.js`, `admin.controller.js`, `adminAuth.js`, `frontend/src/pages/admin/*` | Ready with fixes | Verified (tests + build) / Read | No Zod `validate()` middleware on admin mutation routes. |
| Analytics Dashboard (`7d/30d/90d`) | `ledger.routes.js`, `ledger.service.js`, `AnalyticsPage.jsx` | Ready | Verified (tests + build) / Read | Platform fees separated from refunds; theme tokens clean. |
| Rate Limiting & Redis | `rateLimit.js`, `idempotency.js`, `config/redis.js` | Ready with fixes | Verified (tests) / Read | `apiLimiter` uses `apiKey.slice(-8)` allowing arbitrary header bypass. |
| Observability & Docker Deployment | `worker.js`, `app.js`, `docker-compose.yml`, `prometheus.yaml`, `alerts.yml` | Not ready | Read | Worker metrics port mismatch (`9100` vs `3001`), missing `alerts.yml` mount, no default port in `worker.js`. |
| Landing Page & Public Docs | `LandingPage.jsx`, `ApiReferencePage.jsx`, `vercel.json` | Ready | Verified (build) / Read | Clean static build; asymmetric split hero + Proof of Balance card; no unused preview code. |

---

## 3. Findings by Severity

### Critical

1. **Production Dependency Vulnerabilities (`backend`)**
   - **Evidence:** Verified (`npm audit --omit=dev`)
   - **Location:** `backend/package.json` / `backend/package-lock.json`
   - **What happens:** 6 vulnerabilities reported (`2 critical, 2 high, 2 moderate`) across `axios`, `body-parser`, `bullmq`, `mongodb`, `mongoose`, `semver`.
   - **How to reproduce:** `cd backend && npm audit --omit=dev`
   - **Fix:** Review advisories via `npm audit`, upgrade affected packages (especially `mongoose`/`mongodb`/`bullmq`/`axios`/`body-parser`), and re-run `npm test` after updating.

### High

2. **Plaintext Fallback for Field Encryption (`ENCRYPTION_KEY`)**
   - **Evidence:** Read
   - **Location:** `backend/src/utils/crypto.js:17-18`
   - **What happens:** `if (!key) return plainText;` silently skips AES-256-GCM encryption when `ENCRYPTION_KEY` is missing, storing `webhookSecret` and merchant bank `accountNumber` in plaintext without failing fast in production.
   - **How to reproduce:** Start backend with `NODE_ENV=production` and unset `ENCRYPTION_KEY`; register a merchant or save a bank account.
   - **Fix:** Throw a startup/runtime error in `crypto.js` (or `server.js` / `worker.js`) when `process.env.NODE_ENV === "production"` and `ENCRYPTION_KEY` is missing or not 64 hex chars.

3. **Worker Metrics Port Mismatch & Unmounted Alert Rules**
   - **Evidence:** Read
   - **Location:** `backend/docker-compose.yml:43`, `backend/monitoring/prometheus/prometheus.yaml:22`, `backend/src/worker.js:28`
   - **What happens:** Compose runs worker metrics on `9100`, Prometheus scrapes `worker:3001` (always down), `alerts.yml` is referenced in `prometheus.yaml` but never mounted in Compose, and `worker.js` has no default port when neither `WORKER_METRICS_PORT` nor `PORT` is set.
   - **How to reproduce:** Inspect `docker-compose.yml` vs `prometheus.yaml` and run `docker compose up` (Prometheus target `payment-worker` will fail).
   - **Fix:** Set Prometheus target to `worker:9100`, mount `./monitoring/prometheus/alerts.yml:/etc/prometheus/alerts.yml:ro`, and default `workerPort` in `worker.js` to `9100`.

4. **Inbound Razorpay Payout Webhook: Unvalidated `reference_id` & Terminal State Overwrite**
   - **Evidence:** Read
   - **Location:** `backend/src/modules/webhooks/razorpay.webhook.js:132-156`
   - **What happens:** Passing a non-ObjectId `payoutEntity.reference_id` into `{ _id: payoutEntity.reference_id }` triggers a Mongoose `CastError` (HTTP `500`, causing Razorpay retries). On `payout.processed`, `settlement.status = "SUCCEEDED"` overwrites any existing status without checking if the settlement was already `FAILED`/`REVERSED`.
   - **How to reproduce:** Send a signed `payout.processed` webhook with `reference_id: "custom_ref_123"`, or send `payout.processed` after `payout.failed`.
   - **Fix:** Guard `_id` lookup with `mongoose.Types.ObjectId.isValid(payoutEntity.reference_id)` and use an atomic conditional update `status: { $in: ["PENDING", "PROCESSING"] }` when marking `SUCCEEDED`.

5. **Wrong Ledger Category in Worker Settlement Reversals**
   - **Evidence:** Read
   - **Location:** `backend/src/settlement/settlement.service.js:161-169` (compare with `backend/src/modules/admin/admin.controller.js:363`)
   - **What happens:** `reverseSettlementFunds` writes `category: "SETTLEMENT_PAYOUT"` on reversal `CREDIT` entries instead of `"SETTLEMENT_REVERSAL"`. Any report, filter, or analytics querying `"SETTLEMENT_REVERSAL"` misses worker- and webhook-triggered reversals.
   - **Fix:** Change `category` to `"SETTLEMENT_REVERSAL"` in `settlement.service.js:165`.

6. **Frontend Production Dependency Vulnerabilities**
   - **Evidence:** Verified (`npm audit --omit=dev`)
   - **Location:** `frontend/package.json` / `frontend/package-lock.json`
   - **What happens:** 2 vulnerabilities (`1 high, 1 moderate`) in `react-router` and `react-router-dom` (including open redirect advisory `GHSA-wrjc-x8rr-h8h6` and SSR deserialization advisory `GHSA-337j-9hxr-rhxg`).
   - **How to reproduce:** `cd frontend && npm audit --omit=dev`
   - **Fix:** Upgrade `react-router-dom` to a patched release and re-run `npm run build`.

### Medium

7. **API Rate Limiter Bypass via Header Suffix**
   - **Evidence:** Read
   - **Location:** `backend/src/middleware/rateLimit.js:119-121`
   - **What happens:** `apiLimiter` generates bucket keys using `key:${apiKey.slice(-8)}` directly from the unvalidated `x-api-key` header. Attackers can rotate random 8-character suffixes to get unlimited fresh rate-limit buckets.
   - **Fix:** Hash the full key (`sha256`) or fall back to client IP when authentication hasn't validated the key yet (or run per-merchant limiter after `authenticate`).

8. **Reconciliation Worker Overlap & Unbounded Queries**
   - **Evidence:** Read
   - **Location:** `backend/src/workers/reconciliation.worker.js:7-180`, `backend/src/modules/payments/payment.model.js`
   - **What happens:** `runReconciliationSweep()` has no `isRunning` guard (unlike `outbox.relay.js`), so a slow sweep (>60s) overlaps with the next tick and can double-send `payment.failed` webhooks. Queries also lack `.limit()` and compound indexes (`{ status: 1, updatedAt: 1 }`, `{ status: 1, expiresAt: 1 }`).
   - **Fix:** Add an `isRunning` guard, batch `.limit(50)`, and add compound indexes on `Payment`.

9. **Outbound Webhook Signing Secret Cannot Be Rotated or Viewed**
   - **Evidence:** Read
   - **Location:** `backend/src/modules/merchants/merchant.routes.js`, `merchant.controller.js:121-158`, `frontend/src/components/settings/WebhooksSettingsSection.jsx`
   - **What happens:** `webhookSecret` is generated once on registration and never exposed again. If lost or leaked, merchants cannot rotate it from the API or dashboard.
   - **Fix:** Add password-confirmed `POST /v1/merchants/webhook/secret/rotate`, return `hasWebhookSecret` on `/v1/merchants/me`, and add a Rotate button + one-time copy UI in `WebhooksSettingsSection.jsx`.

10. **Non-Canonical Idempotency Request Hashing**
    - **Evidence:** Read
    - **Location:** `backend/src/middleware/idempotency.js:5-12`
    - **What happens:** `JSON.stringify(req.body)` is sensitive to JSON key order (`{a:1,b:2}` vs `{b:2,a:1}`), which can cause false `422` payload-mismatch errors across client retries.
    - **Fix:** Canonicalize object keys recursively before hashing.

11. **Missing Zod `validate()` Middleware on 4 Route Modules**
    - **Evidence:** Read
    - **Location:** `auth.routes.js`, `merchant.routes.js`, `settlement.routes.js`, `admin.routes.js`
    - **What happens:** Only `payments`, `refunds`, `checkout`, and `ledger` use Zod `validate()`; the remaining modules rely on manual checks, increasing the risk of inconsistent validation and type coercion bugs.
    - **Fix:** Add Zod schemas for `auth`, `merchants`, `settlements`, and `admin` mutation routes.

### Low

12. **Stale Documentation Claims**
    - **Evidence:** Verified
    - **Location:** `README.md`, `ARCHITECTURE.md`
    - **What happens:** Docs state `132 tests` (actual run: **133 passed**) and state `frontend/src/lib/api.js` does not send `Idempotency-Key` on `POST /v1/settlements` (actual: `SettlementsPage.jsx:106-110` and `api.js:427` do send it).
    - **Fix:** Update those two lines in `README.md` / `ARCHITECTURE.md`.

13. **Unused Dead File (`VerifyEmailPage.jsx`? No — `api` test noise)**
    - **Evidence:** Verified (`npm test` output)
    - **Location:** `backend/tests/integration/*.test.js`
    - **What happens:** Running `npm test` prints repeated `Error: connect ECONNREFUSED 127.0.0.1:6379` stderr logs when local Redis is not running (tests still pass via `inMemoryRedis.js`).
    - **Fix:** Mock or suppress the real `redisClient` connection initialization during Vitest unit/integration runs for cleaner CI logs.

---

## 4. Capacity & Scaling Notes

*Assumption: ~100 concurrent users. No local load test was run, so the following are code-based estimates, not measured benchmarks.*

- **Strengths for 100+ concurrent users:** Stateless Express API backed by Redis (rate limits, API key cache, idempotency) allows horizontal scaling; `maxPoolSize: 20` on MongoDB (`config/db.js:10`); BullMQ worker runs separately with `concurrency: 10` on webhooks; compound index `{ status: 1, createdAt: 1 }` exists on `OutboxEvent`.
- **Likely bottlenecks at higher scale:**
  - `getBalance()` aggregates all `LedgerEntry` rows per merchant on every balance/settlement request. At tens of thousands of entries per merchant, add periodic balance snapshots or materialized checkpoints.
  - `reconciliation.worker.js` does unbounded `.find()` scans without compound indexes on `Payment`.
  - Outbox relay polls every `1.5s` with `isRunning` in-memory per worker process; running multiple worker replicas without atomic claiming (`findOneAndUpdate`) will cause duplicate queue `.add()` calls (mitigated partially by deterministic BullMQ `jobId`s).
  - `apiLimiter` bypass via random `x-api-key` suffixes weakens DoS protection.

---

## 5. Suggestions

### 1. Improvements to Existing Features
| Suggestion | User Benefit | Effort | Risk | Priority |
| :--- | :--- | :---: | :---: | :---: |
| Add `isRunning` guard, `.limit(50)`, and compound indexes to `reconciliation.worker.js` | Prevents duplicate failure webhooks and sweep stalls during outages | S | Low | High |
| Fix `reverseSettlementFunds` category to `SETTLEMENT_REVERSAL` | Accurate ledger filtering and reconciliation reporting | S | Low | High |
| Fix `razorpay.webhook.js` `reference_id` guard + `payout.processed` state guard | Eliminates webhook 500s and prevents terminal state corruption | S | Low | High |
| Canonicalize JSON keys in `idempotency.js` | Prevents false `422` errors on valid client retries | S | Low | Medium |

### 2. Missing Essentials
| Suggestion | User Benefit | Effort | Risk | Priority |
| :--- | :--- | :---: | :---: | :---: |
| Outbound **Rotate Webhook Signing Secret** API + Settings UI (password-confirmed) | Merchants can recover/rotate lost or leaked `whsec_...` secrets | S | Low | High |
| Fail-fast `ENCRYPTION_KEY` check in production (`crypto.js`) | Guarantees bank numbers & webhook secrets are never stored in plaintext | S | Low | High |
| Fix `docker-compose.yml` + `prometheus.yaml` port (`9100`) and mount `alerts.yml` | Monitoring & alerting actually work out of the box | S | Low | High |
| Webhook delivery log viewer in Merchant Dashboard | Lets merchants inspect HTTP status, retries, and failures without admin access | M | Low | Medium |

### 3. New Feature Ideas
| Suggestion | User Benefit | Effort | Risk | Priority |
| :--- | :--- | :---: | :---: | :---: |
| Test Webhook ("Send ping event") button in Settings | Merchants can verify their receiving backend signature in 1 click | S | Low | Medium |
| CSV export for Payments, Refunds & Ledger Activity | Finance/accounting teams can reconcile offline in Excel/Tally | S | Low | Medium |
| Ledger balance checkpointing (hourly/daily snapshot) | Keeps balance queries fast even at 100k+ entries per merchant | M | Medium | Low |

---

## 6. What Was Not Checked

- **Live end-to-end payment/payout flow against Razorpay** (not run — ground rule prohibits hitting third-party/live payment services).
- **Interactive browser click-through** (Playwright/browser UI walkthrough was not performed in this pass; frontend verified via `npm run build` and code review).
- **Docker Compose runtime execution** (`docker compose up` was not started; analyzed statically).
- **Load/stress testing** (no benchmark executed; scaling notes are code-based estimates).
- **Direct test coverage percentage** (`npm run test:coverage` was not run).
- **Full line-by-line review of every frontend component** (focused on core auth, payments, settlements, webhooks, API client, and admin separation).

---

## 7. Ordered Action Plan

1. **Patch dependencies:** Address `backend` (2 critical, 2 high) and `frontend` (1 high) `npm audit` findings; re-run `npm test` and `npm run build`.
2. **Fail-fast encryption & monitoring fixes:** Enforce `ENCRYPTION_KEY` in production (`crypto.js`), fix `worker:9100` in `prometheus.yaml`, add default port in `worker.js`, and mount `alerts.yml` in `docker-compose.yml`.
3. **Fix webhook & settlement correctness:** Guard `reference_id` and `payout.processed` state transitions in `razorpay.webhook.js`; change reversal category to `SETTLEMENT_REVERSAL` in `settlement.service.js`.
4. **Harden rate limiting & reconciliation:** Fix `apiLimiter` key hashing (`rateLimit.js`); add `isRunning`, `.limit(50)`, and compound indexes to `reconciliation.worker.js`.
5. **Add missing webhook secret rotation:** Implement password-confirmed `POST /v1/merchants/webhook/secret/rotate` + UI in `WebhooksSettingsSection.jsx`.
6. **Add Zod validation & refresh docs:** Attach Zod schemas to `auth`/`merchants`/`settlements`/`admin` routes and update the two stale lines in `README.md` / `ARCHITECTURE.md`.

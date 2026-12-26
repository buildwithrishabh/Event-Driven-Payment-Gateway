# ClearLedger — System Architecture

This document explains how ClearLedger works internally across its API server, background worker process, MongoDB Replica Set, Redis, BullMQ queues, Razorpay integration, security controls, and observability stack. For setup instructions and quick reference, see [README.md](./README.md).

---

## 1. Architecture Overview

ClearLedger separates **fast synchronous API ingestion** from **slow or failure-prone external operations** (payment order creation, refunds, payouts, outbound merchant webhooks, and transactional emails).

Key architectural principles:
- **Process decoupling**: `src/server.js` serves HTTP traffic; `src/worker.js` runs BullMQ consumers, the outbox relay, and reconciliation.
- **Transactional Outbox**: Business writes and `OutboxEvent` records share a single MongoDB ACID transaction to prevent dual-write loss.
- **Append-only Double-Entry Ledger**: Account balances are derived from `LedgerEntry` aggregations rather than mutable balance columns.
- **Defense in Depth**: Redis-backed idempotency with payload hashing, optimistic concurrency locks, AES-256-GCM field encryption, SSRF filtering, RBAC, and audit logging.

---

## 2. High-Level System Design

```mermaid
flowchart TB
    subgraph Clients["1. Clients"]
        Merchant["Merchant API / Dashboard\n(x-api-key or JWT)"]
        Customer["Customer Browser\n(Hosted Checkout)"]
        Admin["Admin Console\n(ADMIN JWT or x-admin-key)"]
        RzpHook["Razorpay Webhooks\n(HMAC Signed)"]
    end

    subgraph API["2. API Process (src/server.js :3000)"]
        Middleware["helmet, cookieParser, cors, rawBody json\nrequestId, morgan, metrics timer"]
        Routes["Express 5 Routers (/v1/*)"]
        OpsAPI["/health & /metrics"]
    end

    subgraph Data["3. Data & Messaging Tier"]
        Mongo[("MongoDB 7 (rs0)\nmerchants, payments, outboxevents,\nrefunds, settlements, ledgerentries,\nwebhookdeliveries, adminauditlogs")]
        Redis[("Redis 7\nAPI Key Cache, Idempotency Locks,\nRate Limits, BullMQ Queues")]
    end

    subgraph Workers["4. Worker Process (src/worker.js)"]
        Relay["outbox.relay.js (1.5s)"]
        Recon["reconciliation.worker.js (60s)"]
        PayW["payment.worker.js"]
        RefW["refund.worker.js"]
        SetW["settlement.worker.js"]
        WebW["webhook.worker.js"]
        EmailW["email.worker.js"]
        OpsW["Internal /health & /metrics\n(WORKER_METRICS_PORT || PORT)"]
    end

    subgraph External["5. External Systems"]
        Razorpay["Razorpay API"]
        MerchantURL["Merchant Webhook Endpoints"]
        SMTP["SMTP / Mailer"]
    end

    subgraph Monitoring["6. Observability"]
        Prom["Prometheus (:9090)"]
        Graf["Grafana (:3001)"]
    end

    Merchant --> Middleware
    Customer --> Middleware
    Admin --> Middleware
    RzpHook --> Middleware
    Middleware --> Routes
    Routes --> Mongo
    Routes --> Redis
    Routes --> OpsAPI

    Relay --> Mongo
    Relay --> Redis
    Recon --> Mongo
    Recon --> Razorpay

    Redis --> PayW & RefW & SetW & WebW & EmailW
    PayW & RefW & SetW --> Razorpay
    PayW & RefW & SetW --> Mongo
    WebW --> MerchantURL
    EmailW --> SMTP

    Prom -.->|"scrape"| OpsAPI
    Prom -.->|"scrape"| OpsW
    Graf --> Prom
```

---

## 3. Application Startup Flow

### API Server (`backend/src/server.js`)
1. Loads environment variables (`dotenv/config`). In non-production, sets custom DNS servers in `app.js`.
2. Connects to MongoDB (`config/db.js`) with connection pooling.
3. Starts the Express 5 HTTP server (`src/app.js`) on `PORT` (default `3000`).
4. Registers `SIGTERM`/`SIGINT` handlers for graceful shutdown (closes HTTP server, MongoDB connection, and Redis client with timeout safety).

### Worker Process (`backend/src/worker.js`)
1. Connects to MongoDB and initializes all 5 BullMQ workers (`payment`, `refund`, `webhook`, `settlement`, `email`).
2. Starts `startOutboxRelay(1500)` and `startReconciliationWorker(60000)`.
3. Starts a lightweight `node:http` server on `Number(process.env.WORKER_METRICS_PORT || process.env.PORT)` (set to `9100` in `backend/docker-compose.yml`) exposing `/health` and `/metrics` (guarded by optional `METRICS_TOKEN`).
4. On `SIGTERM`/`SIGINT`, clears intervals, closes the ops HTTP server, awaits `Promise.allSettled` on all 5 workers, and closes MongoDB and Redis.

---

## 4. Request Lifecycle

```mermaid
flowchart LR
    Req["Incoming Request"] --> Sec["helmet, cookieParser, cors"]
    Sec --> Json["express.json\n(saves req.rawBody)"]
    Json --> ReqId["requestIdMiddleware\n(req.id + x-request-id)"]
    ReqId --> Log["morganMiddleware\n& httpRequestDuration timer"]
    Log --> Limiter["rateLimit\n(auth / api / checkout)"]
    Limiter --> Auth["authenticate / authenticateJwt\n/ requireAdmin"]
    Auth --> Val["validate(zodSchema)\n(where attached)"]
    Val --> Idemp["idempotency()\n(mutating routes)"]
    Idemp --> Ctrl["Controller / Service"]
    Ctrl --> Err["notFoundHandler /\nerrorHandler"]
```

- `req.rawBody` is captured during JSON parsing so Razorpay webhook HMAC signatures can be verified against exact raw bytes.
- `/metrics` and `/health` bypass the HTTP duration histogram timer.
- `validate.middleware.js` validates `{ body, query, params }` using Zod (`^4.6.7`) and uses `Object.defineProperty` on `req.query` for Express 5 compatibility.

---

## 5. Authentication and Authorization

| Mechanism | Middleware | Used By | Notes |
| :--- | :--- | :--- | :--- |
| API Key (`x-api-key`) | `authenticate` (`middleware/auth.js`) | Server-to-server merchant API calls | Keys are SHA-256 hashed (`apiKeyHash`) and cached in Redis; suspended merchants have cached keys invalidated immediately |
| Merchant JWT (`Bearer`) | `authenticate` / `authenticateJwt` | Merchant dashboard & sensitive mutations | Paired with HttpOnly rotating refresh token cookies |
| Password confirmation | Inside merchant controller | `POST`/`DELETE /v1/merchants/api-key` | Prevents API key rotation/revocation via stolen session token alone |
| Admin RBAC | `requireAdmin` (`middleware/adminAuth.js`) | All 13 `/v1/admin/*` routes | Accepts `ADMIN` role JWT or timing-safe `x-admin-key` (`crypto.timingSafeEqual`) |
| Razorpay HMAC | `razorpay.webhook.js` / `razorpay.processor.js` | Incoming webhooks & verify endpoints | Verified with `crypto.timingSafeEqual` |

---

## 6. Core Business Logic & Event-Driven Workflows

### 6.1 Payment Creation & Finalization

```mermaid
sequenceDiagram
    autonumber
    participant M as Merchant
    participant API as API Server
    participant R as Redis
    participant DB as MongoDB (rs0)
    participant Relay as Outbox Relay
    participant PW as Payment Worker
    participant Rzp as Razorpay

    M->>API: POST /v1/payments (x-api-key, Idempotency-Key)
    API->>R: SET NX idempotency lock (PROCESSING + requestHash)
    API->>DB: ACID Tx: Insert Payment(CREATED) + OutboxEvent(PENDING)
    API-->>M: 201 Created (paymentId)
    Relay->>DB: Poll PENDING OutboxEvents (every 1.5s)
    Relay->>R: Enqueue payment-process job
    PW->>DB: Atomic claim CREATED -> PROCESSING
    PW->>Rzp: orders.create()
    PW->>DB: Save razorpayOrderId (or terminal FAILED on exhaustion)
```

- **Finalization (`payment.service.js` → `finalizePayment`)**:
  - Runs inside a MongoDB transaction.
  - Idempotent if payment is already `SUCCEEDED`.
  - **Terminal state guard**: rejects `FAILED` or `CANCELLED` payments with `400` to prevent payment resurrection.
  - Uses `if (session.inTransaction())` before `abortTransaction()` to avoid masking errors.
  - Calculates platform fee from `merchant.commissionRateBps` (default `200` bps = 2%).
  - Atomically appends both a `PAYMENT_CREDIT` (gross) and a `PLATFORM_FEE` (debit) entry to `LedgerEntry`.
  - Enqueues the outbound `payment.succeeded` merchant webhook **after** transaction commit.

### 6.2 Refund Lifecycle (Saga & Compensating Rollback)

- `POST /v1/refunds` validates the payment belongs to the merchant and is `SUCCEEDED`.
- Inside a MongoDB transaction, an atomic conditional `findOneAndUpdate` ensures `refundedAmount + requested <= amount` and increments `refundedAmount`.
- Concurrent Mongo `WriteConflict` / `TransientTransactionError` (`code === 112`) aborts safely and returns `400`.
- `Refund` and `OutboxEvent` (`REFUND_CREATED`) are committed together, then pushed to `refund-processing-queue`.
- On exhausted retries, `refund.worker.js` marks the refund `FAILED` and decrements `refundedAmount` to restore refundable balance.

### 6.3 Settlement Lifecycle & Optimistic Concurrency

- Requires `kycStatus === "VERIFIED"`, configured encrypted bank account, and `amount >= 100`.
- `settlement.routes.js` applies `idempotency({ required: false })`: if `Idempotency-Key` is sent, full Redis replay protection is enforced; if omitted, existing callers still work.
- Inside a MongoDB transaction, `settlement.service.js` atomically increments `merchant.settlementLockVersion` and computes `getBalance(merchantId, { session })` inside the same session so two simultaneous requests cannot double-reserve the same balance. `WriteConflict` maps to `409`.
- `settlement.worker.js` processes queued payouts and triggers `reverseSettlementFunds` on terminal failure.
- Admin routes (`/v1/admin/settlements/:id/approve` and `/fail`) enforce status transitions, write `SETTLEMENT_REVERSAL` ledger credits on failure, record `AdminAuditLog`, increment `settlementCounter`, and emit structured logs with `requestId`.

### 6.4 Outbound Merchant Webhooks

- `webhook.worker.js` validates `merchant.webhookUrl` using `ssrfValidator.js` before dispatch.
- Decrypts `merchant.webhookSecret` via `decryptText` (AES-256-GCM) to compute HMAC-SHA256 signatures.
- Records delivery results and increments `webhookCounter`.

---

## 7. Database Design & Relationships

```mermaid
erDiagram
    MERCHANT ||--o{ PAYMENT : owns
    MERCHANT ||--o{ REFUND : owns
    MERCHANT ||--o{ SETTLEMENT : requests
    MERCHANT ||--o{ LEDGER_ENTRY : tracks
    PAYMENT ||--o{ REFUND : "refunded by"
    PAYMENT ||--o{ LEDGER_ENTRY : records
    SETTLEMENT ||--o{ LEDGER_ENTRY : reserves_or_reverses
    ADMIN_AUDIT_LOG }o--|| MERCHANT : "optional actor/target"

    MERCHANT {
        ObjectId _id
        string email
        string status "ACTIVE | SUSPENDED"
        string role "MERCHANT | ADMIN"
        string kycStatus "PENDING | VERIFIED | REJECTED"
        number commissionRateBps "default 200"
        number settlementLockVersion
        string apiKeyHash "SHA-256"
        string webhookSecret "AES-256-GCM encrypted"
        object bankAccount "accountNumber encrypted"
    }
    PAYMENT {
        ObjectId _id
        ObjectId merchantId
        number amount "minor units (paise)"
        number feeAmount
        number netAmount
        number refundedAmount
        string status "CREATED | PROCESSING | SUCCEEDED | FAILED | CANCELLED"
        string razorpayOrderId
        string razorpayPaymentId
    }
    LEDGER_ENTRY {
        ObjectId _id
        ObjectId merchantId
        ObjectId paymentId "nullable for settlements"
        ObjectId settlementId
        string type "CREDIT | DEBIT"
        string category "PAYMENT_CREDIT | PLATFORM_FEE | REFUND | SETTLEMENT | SETTLEMENT_REVERSAL"
        number amount
    }
    OUTBOX_EVENT {
        ObjectId _id
        string aggregateType
        string aggregateId
        string eventType
        string status "PENDING | PROCESSED | FAILED"
    }
```

- `LedgerEntry` blocks `updateOne`/`deleteOne` at the Mongoose hook level to preserve immutability.
- Balance is always derived from aggregation (`SUM(CREDIT) - SUM(DEBIT)`), never stored as a mutable column.

---

## 8. Redis Strategy

Redis serves four roles:
1. **API key auth cache**: Avoids hitting MongoDB on every authenticated request; invalidated on key rotation, revocation, or admin suspension.
2. **Idempotency store** (`idempotency:<merchantId>:<key>`):
   - Stores `{ state: "PROCESSING", requestHash }` with `SET NX EX 120`.
   - Reused key with a different SHA-256 `requestHash` returns `422`.
   - In-flight duplicate returns `409`.
   - Completed response is cached (`options.ttlSeconds`, default 24h) and replayed with `x-idempotent-replay: true`.
   - `5xx` responses delete the lock so clients can retry safely.
3. **Rate limiting**: Redis-backed limiters with configurable `failOpen` behavior when Redis is unavailable.
4. **BullMQ transport**: Backs all 5 queues (`payment-process`, `refund-processing-queue`, `webhook-delivery`, `settlement-process`, `email-delivery`).

---

## 9. Failure Recovery & Resilience

- **Transactional Outbox + Relay**: Guarantees events committed with DB writes are eventually queued even if Redis is temporarily unreachable.
- **Dual-Phase Reconciliation (`reconciliation.worker.js`)**:
  - Phase 1 checks stuck `PROCESSING` payments with a `razorpayOrderId` against Razorpay.
  - Phase 2 marks orphaned orders (no `razorpayOrderId`) as `FAILED`.
- **Idempotent Queue Jobs**: Deterministic BullMQ `jobId` values reduce duplicate job execution.
- **Terminal Failure Handling**: Workers finalize failed entities and release locks / roll back reservations on the final retry attempt.
- **Graceful Shutdown**: Both `server.js` and `worker.js` close listeners, workers, MongoDB, and Redis on `SIGTERM`/`SIGINT` with a forced-exit safety timer.

---

## 10. Security Architecture

- **Encryption at Rest (`utils/crypto.js`)**: AES-256-GCM (`ivHex:tagHex:ciphertextHex`) with random 12-byte IV and auth tag for `webhookSecret` and `bankAccount.accountNumber` (no-op fallback if `ENCRYPTION_KEY` is unset in dev/test).
- **Timing-Safe Comparisons**: `crypto.timingSafeEqual` for Razorpay webhook/payment signatures and `x-admin-key`.
- **SSRF Guard (`utils/ssrfValidator.js`)**: Blocks loopback, RFC 1918 private subnets, link-local/metadata IPs (`169.254.169.254`), and embedded URL credentials; resolves DNS before dispatch.
- **Regex Escaping**: Escapes user search strings before passing to `new RegExp` / MongoDB `$regex` in `admin.controller.js`, `payment.controller.js`, and `refund.service.js`.
- **HTTP Hardening**: `helmet`, restricted CORS origins with `credentials: true`, and password re-verification for API key rotation/revocation.

---

## 11. Logging, Metrics & Monitoring

- **Correlation IDs**: `requestId.middleware.js` generates or propagates `x-request-id` (`req.id`).
- **Logging**: Winston structured logger (`config/logger.js`) + Morgan HTTP access logging (`middleware/morgan.middleware.js`).
- **Prometheus Metrics (`config/metrics.js`)**:
  - `payment_gw_nodejs_*` (default runtime metrics)
  - `payment_gw_http_request_duration_seconds` (histogram: `method`, `route`, `status_code`)
  - `payment_gw_queue_jobs` (gauge across all 5 queues: `waiting`, `active`, `completed`, `failed`, `delayed`)
  - `payment_gw_outbox_pending_events` (gauge)
  - `payment_gw_payments_total` (`status`, `currency`)
  - `payment_gw_refunds_total` (`status`)
  - `payment_gw_settlements_total` (`status`)
  - `payment_gw_webhooks_total` (`status`)
- **Dual Scrape Targets (`monitoring/prometheus/prometheus.yaml`)**: Configured to scrape `backend:3000/metrics` and `worker:3001/metrics` every `5s`. *(Note: `docker-compose.yml` sets `WORKER_METRICS_PORT=9100`, creating a port mismatch documented in Section 15.)*
- **Alert Rules (`monitoring/prometheus/alerts.yml`)**: `HighOutboxLag`, `QueueJobsFailed`, `HighHttpErrorRate`, `HighEventLoopLag`, and `ServiceDown`.
- **Health Checks**: Both API (`:3000/health`) and worker (`WORKER_METRICS_PORT || PORT`) report Redis and MongoDB readiness (`200` when healthy, `503` when degraded).

---

## 12. Testing Architecture

- **Framework**: Vitest `^5.0.5`, Supertest `^7.3.2`, `mongodb-memory-server ^11.4.0` (single-node replica set for real ACID transaction tests), and `tests/helpers/inMemoryRedis.js`.
- **Test Suites (17 files, 132 tests)**:
  - Unit (7): `crypto`, `ledger`, `middleware`, `rateLimit`, `refund`, `security`, `validation`
  - Integration (10): `auth.flow`, `ledger.flow`, `payments.flow`, `refunds.flow`, `webhooks.flow`, `phase1.flow`, `p0.financial` (idempotency, state transitions, refund/settlement concurrency, admin settlements), `p1.security` (13 admin RBAC routes, cache invalidation, SSRF, regex safety, rate limit fail-open/closed), `p2.workers` (outbox, reconciliation, ops/health/metrics), `p3.analytics` (7d/30d/90d analytics, settlement validation/idempotency, pagination boundaries).

---

## 13. Deployment Architecture

`backend/docker-compose.yml` defines 6 services:
- `backend` (`3000:3000`) — API server
- `worker` (`npm run start:worker`, `WORKER_METRICS_PORT=9100`) — decoupled background worker process
- `mongo` (`27017:27017`, `mongo:7.0`, `--replSet rs0`) — persistent volume `mongo-data`
- `redis` (`6379:6379`, `redis:7-alpine`, `--appendonly yes`) — persistent volume `redis-data`
- `prometheus` (`9090:9090`, `prom/prometheus:v2.51.0`) — persistent volume `prometheus-data`
- `grafana` (`3001:3000`, `grafana/grafana:10.4.1`) — persistent volume `grafana-data`

The frontend (`frontend/`) is a static Vite build that communicates with the API over HTTPS using `VITE_API_BASE_URL` (no trailing slash or `/v1`). SPA fallback routing is configured via `frontend/vercel.json` and `frontend/public/_redirects`. The UI enforces strict Admin vs. Merchant route/navigation separation, uses the Swiss Institutional Treasury design system (light default + dark mode toggle), renders an asymmetric split hero with an interactive Proof-of-Balance card on `/landing`, and uses a single centered auth card on `/connect`.

---

## 14. Important Design Decisions

1. **Decoupled API & Worker Processes**: Keeps HTTP latency independent of worker load and allows independent scaling and restarts, at the cost of requiring a second `/metrics` scrape target (`:3001`).
2. **Optional Idempotency on Settlements**: `POST /v1/settlements` uses `idempotency({ required: false })` to support replay protection for API clients without breaking existing dashboard callers that omit the header.
3. **Optimistic Merchant Lock for Settlements**: `settlementLockVersion` + transactional `getBalance(..., { session })` prevents double-payout races cleanly without introducing a mutable balance column.
4. **In-Memory Redis for Integration Tests**: Enables full test-suite execution without requiring a running local Redis daemon while still testing locking, replay, and cache invalidation logic.

---

## 15. Known Limitations & Future Improvements

- **Worker metrics port mismatch**: `docker-compose.yml` sets `WORKER_METRICS_PORT=9100`, while `monitoring/prometheus/prometheus.yaml` scrapes `worker:3001`. In addition, `src/worker.js` does not define a fallback default port when neither `WORKER_METRICS_PORT` nor `PORT` is set.
- `docker-compose.yml` does not mount `monitoring/prometheus/alerts.yml` (referenced by `rule_files: ["alerts.yml"]` in `prometheus.yaml`) and relies on optional `env_file: .env` rather than explicitly forwarding `ENCRYPTION_KEY`, `JWT_*`, `ADMIN_API_KEY`, or `METRICS_TOKEN`.
- Grafana dashboard provisioning (`payment_engine.json`) does not yet include panels for `payment_gw_settlements_total` or the `settlement-process` and `email-delivery` queues.
- `validate()` Zod middleware is not yet applied to `auth`, `merchants`, `settlements`, and `admin` routes.
- Direct unit tests for individual BullMQ workers and live automated E2E tests against a running stack are not yet implemented.
- Frontend `requestSettlement` (`frontend/src/lib/api.js`) does not yet generate and send an `Idempotency-Key` header.

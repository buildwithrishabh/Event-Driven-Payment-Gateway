# ClearLedger — Event-Driven Payment Gateway & Ledger Engine

ClearLedger is an event-driven payment gateway, settlement system, and immutable double-entry ledger engine built with **Node.js (Express 5)**, **MongoDB Replica Sets**, **Redis**, **BullMQ**, **Razorpay**, **Prometheus/Grafana**, and a **React 18 + Vite** merchant and admin dashboard.

For deep internal design, request lifecycles, database schemas, and failure-recovery mechanics, see [ARCHITECTURE.md](./ARCHITECTURE.md).

---

## Purpose & Problems Solved

Naive payment implementations frequently suffer from double-charging, lost events, corrupted balances, and silent background failures. ClearLedger addresses these problems with concrete engineering patterns:

| Problem | Approach Used in This Repository |
| :--- | :--- |
| Duplicate payment or refund requests | Redis `SET NX` distributed lock + 24-hour response replay with SHA-256 request payload mismatch detection (`422`) |
| Dual-write inconsistency between DB and queue | Transactional Outbox pattern committed inside MongoDB ACID transactions; polled every `1.5s` by an outbox relay |
| Race conditions in balance updates | Append-only double-entry ledger (`CREDIT` / `DEBIT`); balances are computed dynamically via MongoDB aggregation |
| Concurrent over-refunds & double payouts | Atomic conditional updates on `refundedAmount` and `settlementLockVersion` optimistic concurrency locks inside MongoDB transactions |
| Terminal payment resurrection | Terminal state guard rejects `FAILED`/`CANCELLED` → `SUCCEEDED` transitions during verification |
| Dropped customer redirects / lost webhooks | Dual verification path (checkout verify + Razorpay webhook) plus a dual-phase reconciliation sweeper |
| SSRF via merchant webhook URLs | Private/loopback/metadata IP filtering and DNS validation in `ssrfValidator.js` |
| Secrets exposed in database dumps | AES-256-GCM encryption at rest for merchant `webhookSecret` and bank `accountNumber` |
| Unverified or abusive admin queries | Role-based admin auth (`ADMIN` JWT or timing-safe `x-admin-key`), `AdminAuditLog`, and escaped regex search queries |

---

## Key Features

- **Merchant Auth & API Key Lifecycle**: Email/password registration, email verification tokens, JWT access tokens with rotating refresh cookies, and SHA-256 hashed `x-api-key` generation, rotation, and revocation (password-confirmed).
- **Asynchronous Payment Processing**: Creates payments and outbox events atomically, delegates Razorpay order creation to BullMQ workers, and supports hosted checkout sessions.
- **Immutable Double-Entry Ledger**: Records `PAYMENT_CREDIT`, `PLATFORM_FEE`, refunds, settlements, and `SETTLEMENT_REVERSAL` entries. Updates and deletes are blocked via Mongoose hooks.
- **Refunds with Compensating Rollback**: Full and partial refunds with atomic remaining-balance pre-reservation and automatic rollback on terminal failure.
- **Settlements & Payouts**: KYC-gated settlement requests to encrypted merchant bank accounts, ledger reservation, worker dispatch, and failure reversal.
- **Admin Console & RBAC**: 13 protected `/v1/admin/*` endpoints for merchant KYC/status/commission management, settlement approval/failure, outbox event inspection/retry, queue health, revenue overview, and audit logs.
- **Merchant & Admin Web Dashboard (ClearLedger UI)**: React 18 dashboard using a Swiss Institutional Treasury theme (light default + dark toggle), featuring an asymmetric editorial landing page with an interactive Proof-of-Balance card, single centered `/connect` auth card, Payments (with `/payments/:id` detail view & link expiration countdown), Refunds, Settlements, Balance Activity (Ledger), Analytics, Settings, Hosted Checkout, API Reference, and role-separated Admin Console pages.
- **Observability & Alerting**: Decoupled worker metrics/health server (`WORKER_METRICS_PORT || PORT`), API `/health` (Redis + MongoDB) and `/metrics`, `x-request-id` correlation headers, Winston logging, Prometheus scrape configs and alert rules, and a pre-provisioned Grafana dashboard.

---

## Technology Stack

| Layer | Technology (from `package.json` / Docker) |
| :--- | :--- |
| Backend Runtime | Node.js (ESM), Express `^5.3.0` |
| Database | MongoDB 7 (Replica Set required for transactions), Mongoose `^9.11.1` |
| Cache & Locks | Redis 7 (`ioredis ^6.0.0`) |
| Queues & Workers | BullMQ `^6.3.12` |
| Validation & Security | Zod `^4.6.7`, Helmet `^8.3.0`, CORS `^2.8.6`, `bcryptjs ^3.0.3`, `jsonwebtoken ^9.0.3`, `node:crypto` |
| Payments & Email | Razorpay SDK `^2.9.8`, Nodemailer `^10.6.4` (plus optional Brevo API env vars) |
| Logging & Metrics | Winston `^3.19.0`, Morgan `^1.12.1`, `prom-client ^15.1.3` |
| Monitoring Stack | Prometheus `v2.51.0`, Grafana `10.4.1` |
| Testing | Vitest `^5.0.5`, Supertest `^7.3.2`, `mongodb-memory-server ^11.4.0` |
| Frontend | React `^18.3.1`, Vite `^5.4.8`, React Router `^6.26.2`, Tailwind CSS `^3.4.13`, `lucide-react`, `qrcode` |

---

## Architecture Overview

The backend runs as two decoupled Node.js processes backed by MongoDB Replica Set and Redis:

```mermaid
flowchart LR
    Client["Merchant / Customer / Admin"] --> API["API Server\n(src/server.js :3000)"]
    RazorpayHook["Razorpay Webhooks"] --> API
    API --> Mongo[("MongoDB 7\nReplica Set rs0")]
    API --> Redis[("Redis 7\nCache, Locks, Queues")]
    Worker["Background Worker Process\n(src/worker.js :9100 in Compose)"] --> Mongo
    Worker --> Redis
    Worker --> Razorpay["Razorpay API"]
    Worker --> MerchantHook["Merchant Webhook URLs\n(SSRF Guarded)"]
    Prometheus["Prometheus (:9090)"] -.->|"/metrics"| API
    Prometheus -.->|"/metrics"| Worker
    Grafana["Grafana (:3001)"] --> Prometheus
```

---

## Project Structure

```text
Event-Driven Payment Gateway & Ledger Engine/
├── backend/
│   ├── docker-compose.yml              # backend, worker, redis, mongo (rs0), prometheus, grafana
│   ├── .env.example                    # Base environment template
│   ├── package.json                    # Scripts: start, start:worker, dev, dev:worker, test*
│   ├── monitoring/
│   │   ├── prometheus/
│   │   │   ├── prometheus.yaml         # Scrape configs for backend:3000 & worker:3001
│   │   │   └── alerts.yml              # Alert rules (outbox lag, failed jobs, 5xx, lag, down)
│   │   └── grafana/provisioning/       # Pre-provisioned Prometheus datasource & dashboard
│   ├── src/
│   │   ├── app.js                      # Express app setup, middleware, /health, /metrics, routes
│   │   ├── server.js                   # HTTP API server entrypoint + graceful shutdown
│   │   ├── worker.js                   # Worker process entrypoint + internal :3001 ops server
│   │   ├── config/                     # db, redis, logger, metrics, razorpay
│   │   ├── middleware/                 # auth, adminAuth, idempotency, rateLimit, requestId, validate, morgan, error
│   │   ├── modules/
│   │   │   ├── admin/                  # Admin RBAC routes, controller, AdminAuditLog model
│   │   │   ├── auth/                   # Registration, email verification, login, refresh, logout
│   │   │   ├── checkout/               # Public hosted checkout session & verify
│   │   │   ├── ledger/                 # Immutable LedgerEntry model, service, balance & analytics routes
│   │   │   ├── merchants/              # Merchant model, profile, API keys, webhook URL, bank account
│   │   │   ├── payments/               # Payment & OutboxEvent models, routes, controller, service
│   │   │   ├── processors/             # Razorpay SDK wrapper & payout adapter
│   │   │   ├── refunds/                # Refund model, routes, controller, service
│   │   │   └── webhooks/               # Incoming Razorpay webhook handler & delivery model
│   │   ├── settlement/                 # Settlement model, routes, controller, service
│   │   ├── queues/                     # 5 BullMQ queues: payment, refund, webhook, settlement, email
│   │   ├── workers/                    # outbox.relay, reconciliation + 5 BullMQ workers
│   │   ├── utils/                      # crypto (AES-256-GCM), mailer, ssrfValidator
│   │   └── validations/                # Zod schemas
│   └── tests/
│       ├── helpers/                    # createTestApp, fixtures, inMemoryRedis, mongoTestEnv
│       ├── unit/                       # 7 unit test files
│       └── integration/                # 10 integration test files (auth, payments, refunds, ledger, P0-P3)
├── frontend/
│   ├── package.json                    # Scripts: dev, build, preview
│   └── src/
│       ├── components/                 # layout, ui, ledger, payments, refunds, settings
│       ├── context/                    # AuthContext, ThemeContext, ToastContext
│       ├── hooks/                      # useFetch, useHealth
│       ├── lib/                        # api, adminApi, constants, format, paymentStore
│       └── pages/                      # Merchant pages, Hosted Checkout, Admin Console pages
├── ARCHITECTURE.md                     # Detailed technical architecture documentation
└── README.md
```

---

## Application Workflow

1. **Merchant Onboarding**: Register via `POST /v1/auth/register` → verify email via `GET /v1/auth/verify-email?token=...` → log in (`POST /v1/auth/login`) → generate an API key (`POST /v1/merchants/api-key` with JWT + password).
2. **Payment Creation**: Send `POST /v1/payments` with `x-api-key` and `Idempotency-Key`. The API atomically creates a `Payment` (`CREATED`) and an `OutboxEvent` (`PENDING`).
3. **Async Order Creation**: `outbox.relay.js` polls pending events every `1.5s` and pushes jobs to `payment-process`. `payment.worker.js` creates the Razorpay order and sets `razorpayOrderId`.
4. **Checkout & Verification**: Customer completes checkout at `/checkout/:paymentId` (`POST /v1/checkout/verify`), or Razorpay sends `POST /v1/webhooks/razorpay`. Verification records `PAYMENT_CREDIT` and `PLATFORM_FEE` entries in the immutable ledger atomically.
5. **Refunds**: `POST /v1/refunds` atomically reserves refundable balance and enqueues a job on `refund-processing-queue`. If retries exhaust, `refund.worker.js` rolls back `refundedAmount`.
6. **Settlements**: Verified merchants with configured bank accounts request payouts via `POST /v1/settlements` (optional `Idempotency-Key`). Funds are reserved under an optimistic merchant lock (`settlementLockVersion`) and processed by `settlement.worker.js` or approved/failed by an admin.

---

## Installation and Setup

### Prerequisites

- **Node.js** `20+` recommended
- **MongoDB** `7.0` running as a **Replica Set** (`rs0`) — required for ACID multi-document transactions
- **Redis** `7.x`
- **Razorpay** test/live credentials (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`)

### Local Setup (Without Docker for App Processes)

```bash
# 1. Start MongoDB replica set & Redis (example using Docker)
docker run -d --name payment-redis -p 6379:6379 redis:7-alpine
docker run -d --name payment-mongo -p 27017:27017 mongo:7.0 --replSet rs0
docker exec -it payment-mongo mongosh --eval "rs.initiate()"

# 2. Install backend dependencies & configure env
cd backend
npm install
cp .env.example .env

# 3. Install frontend dependencies & configure env
cd ../frontend
npm install
cp .env.example .env
```

---

## Environment Variables

Only variable names are listed below (do not commit real secrets). `backend/.env.example` contains a starter subset; the full list referenced in `backend/src` is:

| Group | Variables |
| :--- | :--- |
| Server & Runtime | `PORT` (default `3000`), `NODE_ENV`, `WORKER_METRICS_PORT` (`worker.js` uses `WORKER_METRICS_PORT \|\| PORT`; set to `9100` in `docker-compose.yml`), `FRONTEND_URL`, `APP_BASE_URL` |
| MongoDB | `MONGODB_URI` |
| Redis | `REDIS_URL` (optional), `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` |
| Auth & Security | `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_SECRET` (fallback/legacy ref), `ADMIN_API_KEY`, `ENCRYPTION_KEY` (64-char hex / 32 bytes for AES-256-GCM) |
| Razorpay | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAYX_ACCOUNT_NUMBER` |
| Email | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` |
| Monitoring | `METRICS_TOKEN` (optional Bearer token guarding `/metrics` on both API and worker) |
| Frontend (`frontend/.env.example`) | `VITE_API_BASE_URL` (backend base URL without trailing slash or `/v1`) |

---

## Running the Application

Run the API server, background worker, and frontend dashboard in separate terminals:

```bash
# Terminal 1: Backend API server (http://localhost:3000)
cd backend
npm run dev          # or: npm start

# Terminal 2: Background worker + outbox relay + reconciliation (set WORKER_METRICS_PORT to avoid colliding with API :3000)
cd backend
npm run dev:worker   # or: npm run start:worker

# Terminal 3: Frontend dashboard (http://localhost:5173)
cd frontend
npm run dev
```

Frontend production build:

```bash
cd frontend
npm run build
npm run preview
```

---

## API Endpoints Overview

### Health & Metrics

| Method | Path | Auth | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Returns Redis + MongoDB readiness (`200 OK` or `503 DEGRADED`) |
| `GET` | `/metrics` | Optional `METRICS_TOKEN` Bearer | Prometheus scrape endpoint (API server `:3000`, worker `:3001`) |

### Auth (`/v1/auth`)

| Method | Path | Description |
| :--- | :--- | :--- |
| `POST` | `/v1/auth/register` | Register merchant account & queue verification email |
| `GET` | `/v1/auth/verify-email` | Verify email via query token |
| `POST` | `/v1/auth/login` | Issue JWT access token + HttpOnly refresh cookie |
| `POST` | `/v1/auth/refresh` | Rotate refresh token and return new access token |
| `POST` | `/v1/auth/logout` | Revoke session and clear refresh cookie |

### Merchants (`/v1/merchants`)

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/v1/merchants/me` | API key or JWT | Fetch merchant profile |
| `PATCH` | `/v1/merchants/webhook` | JWT | Configure SSRF-validated webhook URL |
| `PATCH` | `/v1/merchants/me/bank-account` | JWT | Save encrypted bank account details |
| `POST` | `/v1/merchants/api-key` | JWT + password | Generate or rotate API key |
| `DELETE` | `/v1/merchants/api-key` | JWT + password | Revoke active API key |

### Payments, Checkout, Refunds, Ledger, Settlements & Webhooks

| Method | Path | Auth / Headers | Validation |
| :--- | :--- | :--- | :--- |
| `GET` | `/v1/payments` | `x-api-key` or JWT | Zod |
| `POST` | `/v1/payments` | Auth + `Idempotency-Key` | Zod |
| `POST` | `/v1/payments/verify` | Auth | Zod |
| `GET` | `/v1/payments/:id` | Auth | Zod |
| `GET` | `/v1/checkout/:id` | Public | Zod |
| `POST` | `/v1/checkout/verify` | Public | Zod |
| `GET` | `/v1/refunds` | Auth | Zod |
| `POST` | `/v1/refunds` | Auth + `Idempotency-Key` | Zod |
| `GET` | `/v1/refunds/payment/:paymentId` | Auth | Zod |
| `GET` | `/v1/refunds/:id` | Auth | Zod |
| `GET` | `/v1/ledger/balance` | Auth | Manual |
| `GET` | `/v1/ledger/entries` | Auth | Zod |
| `GET` | `/v1/ledger/analytics?range=7d\|30d\|90d` | Auth | Manual |
| `POST` | `/v1/settlements` | Auth (optional `Idempotency-Key`) | Manual |
| `GET` | `/v1/settlements` | Auth | Manual |
| `POST` | `/v1/webhooks/razorpay` | `x-razorpay-signature` HMAC | Signature |

### Admin (`/v1/admin` — `ADMIN` JWT or `x-admin-key`)

- Merchants: `GET /merchants`, `PATCH /merchants/:id/kyc`, `PATCH /merchants/:id/status`, `PATCH /merchants/:id/commission`
- Settlements: `GET /settlements`, `POST /settlements/:id/approve`, `POST /settlements/:id/fail`
- Ops & Audit: `GET /revenue`, `GET /overview`, `GET /outbox`, `POST /outbox/:id/retry`, `GET /queues`, `GET /audit-logs`

---

## Background Workers & Queues

| Queue Name | Worker File | Purpose |
| :--- | :--- | :--- |
| `payment-process` | `payment.worker.js` | Create Razorpay order, handle terminal failures |
| `refund-processing-queue` | `refund.worker.js` | Process Razorpay refunds, rollback on exhausted retries |
| `webhook-delivery` | `webhook.worker.js` | SSRF-checked, HMAC-signed outbound merchant webhooks |
| `settlement-process` | `settlement.worker.js` | Dispatch payouts & reverse funds on final failure |
| `email-delivery` | `email.worker.js` | Send transactional emails (verification, notifications) |

In addition, `worker.js` runs two interval loops:
- **Outbox Relay** (`outbox.relay.js`, every `1.5s`): relays pending `OutboxEvent` records to BullMQ.
- **Reconciliation Sweeper** (`reconciliation.worker.js`, every `60s`): resolves stuck `PROCESSING` payments and cleans up orphaned orders.

---

## Testing Instructions

Backend tests use **Vitest**, **Supertest**, **`mongodb-memory-server`** (replica set), and an in-memory Redis helper (`tests/helpers/inMemoryRedis.js`):

```bash
cd backend
npm test                # Run all 17 test files (7 unit + 10 integration)
npm run test:watch      # Watch mode
npm run test:coverage   # Coverage report
```

Current suite layout (17 test files, 132 tests):
- **Unit (7)**: `crypto`, `ledger`, `middleware`, `rateLimit`, `refund`, `security`, `validation`
- **Integration (10)**: `auth.flow`, `ledger.flow`, `payments.flow`, `refunds.flow`, `webhooks.flow`, `phase1.flow`, `p0.financial`, `p1.security`, `p2.workers`, `p3.analytics`

---

## Monitoring and Observability

- **Health endpoints**: `GET /health` on API (`:3000`) and worker (`WORKER_METRICS_PORT || PORT`) verify both Redis and MongoDB connectivity.
- **Metrics endpoints**: `GET /metrics` exposes default Node.js runtime metrics (`payment_gw_nodejs_*`), HTTP duration histogram (`payment_gw_http_request_duration_seconds`), queue job gauges (`payment_gw_queue_jobs` across all 5 queues), `payment_gw_outbox_pending_events`, `payment_gw_payments_total`, `payment_gw_refunds_total`, `payment_gw_settlements_total`, and `payment_gw_webhooks_total`.
- **Correlation IDs**: `requestIdMiddleware` attaches `req.id` and `x-request-id` to every HTTP response.
- **Alert rules**: Defined in `backend/monitoring/prometheus/alerts.yml` (`HighOutboxLag`, `QueueJobsFailed`, `HighHttpErrorRate`, `HighEventLoopLag`, `ServiceDown`).

---

## Docker Setup

```bash
cd backend
cp .env.example .env
# Populate required Razorpay, JWT, encryption, and optional email/metrics env vars
docker compose up --build
```

Services defined in `backend/docker-compose.yml`:
- `backend` (`3000:3000`)
- `worker` (`npm run start:worker`, `WORKER_METRICS_PORT=9100`, internal network — no host port published by default)
- `redis` (`6379:6379`, AOF persistence enabled)
- `mongo` (`27017:27017`, replica set `rs0`)
- `prometheus` (`9090:9090`)
- `grafana` (`3001:3000`, default password `admin` — change before any non-local deployment)

---

## Security Considerations

- **Encryption at Rest**: AES-256-GCM encryption via `utils/crypto.js` (`ENCRYPTION_KEY`) for merchant `webhookSecret` and `bankAccount.accountNumber`.
- **Timing-Safe Comparisons**: Used for signature and `x-admin-key` checks (`crypto.timingSafeEqual`).
- **SSRF Protection**: `ssrfValidator.js` blocks private, loopback, link-local/metadata IPs, and embedded URL credentials.
- **Input Safety**: Zod validation on payment, refund, checkout, and ledger entry routes; regex escaping on admin, payment, and refund search queries.
- **Rate Limiting**: Redis-backed limiters on auth, checkout, and API routes.
- **Do not use default credentials**: Rotate `GF_SECURITY_ADMIN_PASSWORD`, JWT secrets, `ADMIN_API_KEY`, `ENCRYPTION_KEY`, and `METRICS_TOKEN` outside local development.

---

## Deployment

- **Backend**: Containerized via `backend/Dockerfile` and `backend/docker-compose.yml`.
- **Frontend**: Static Vite build (`frontend/dist`) configured for SPA routing on Vercel (`frontend/vercel.json`) and Netlify-style hosts (`frontend/public/_redirects`).

---

## Known Limitations & Future Improvements

- **Worker metrics port mismatch**: `backend/docker-compose.yml` sets `WORKER_METRICS_PORT=9100` for the worker container, whereas `backend/monitoring/prometheus/prometheus.yaml` currently targets `worker:3001`. Additionally, `src/worker.js` has no built-in default port (`Number(process.env.WORKER_METRICS_PORT || process.env.PORT)`), so one must be set explicitly when running locally alongside the API server.
- `backend/docker-compose.yml` mounts `prometheus.yaml` but does not yet mount `alerts.yml` (even though `prometheus.yaml` references `rule_files: ["alerts.yml"]`). It loads optional `.env` via `env_file`, though `ENCRYPTION_KEY`, `JWT_*`, `ADMIN_API_KEY`, and `METRICS_TOKEN` are not explicitly declared in the service `environment:` blocks.
- Grafana dashboard JSON (`payment_engine.json`) does not yet include panels for `payment_gw_settlements_total` or the `settlement-process` / `email-delivery` queues.
- Zod `validate()` middleware is currently attached to 4 of 9 route modules (`payments`, `refunds`, `checkout`, `ledger`); `auth`, `merchants`, `settlements`, and `admin` still rely on manual validation.
- Direct unit tests for individual BullMQ workers (`payment`, `refund`, `settlement`, `webhook`, `email`) and live automated E2E browser tests are not yet added.
- `frontend/src/lib/api.js` does not currently send an `Idempotency-Key` header on `POST /v1/settlements` (the backend supports it optionally).

---

## Contributing

1. Create a feature branch from `main`.
2. Keep backend and frontend changes focused and preserve existing API contracts.
3. Run `npm test` in `backend/` and `npm run build` in `frontend/` before opening a pull request.
4. Never commit `.env` files, real API keys, or production credentials.

---

## License

`backend/package.json` declares `"license": "ISC"`. No separate `LICENSE` file is currently present in the repository root.

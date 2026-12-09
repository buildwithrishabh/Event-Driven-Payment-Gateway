# Phase 4: Deployment, CI/CD & Observability

This phase covers deploying the **API**, **Workers**, **Frontend**, **Monitoring**, and **CI/CD pipeline** to production.

---

## Step 4.1: Production Environment Variables

Never commit `.env` files. Configure these in your cloud provider's Secret Manager:

### Backend (`API` & `Worker` services)
```env
NODE_ENV=production
PORT=3000
MONGO_URI=mongodb+srv://<user>:<pass>@cluster.mongodb.net/payment_gateway?retryWrites=true&w=majority
REDIS_URL=rediss://default:<pass>@your-redis-host:6379
RAZORPAY_KEY_ID=rzp_live_xxxxxxxxxxxx
RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxxxxxx
RAZORPAY_WEBHOOK_SECRET=whsec_live_xxxxxxxxxxxx
FRONTEND_URL=https://app.yourdomain.com
ADMIN_API_KEY=<64-char-random-hex>
ENCRYPTION_KEY=<64-char-random-hex>
METRICS_TOKEN=<32-char-random-hex>
```

### Frontend (`Vercel`)
```env
VITE_API_BASE_URL=https://api.yourdomain.com
```

---

## Step 4.2: CI/CD Pipeline (GitHub Actions)

Create `.github/workflows/ci.yml` to run backend Vitest tests and frontend production build on every push/PR:

```yaml
name: CI Pipeline

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  backend-tests:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: backend
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "20"
          cache: "npm"
          cache-dependency-path: backend/package-lock.json
      - run: npm ci
      - run: npm test

  frontend-build:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: frontend
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "20"
          cache: "npm"
          cache-dependency-path: frontend/package-lock.json
      - run: npm ci
      - run: npm run build
```

---

## Step 4.3: Cloud Deployment Topology

1. **Frontend (`frontend/`):**
   - Deploy on **Vercel** (`frontend/vercel.json` is already configured for SPA routing).
   - Set `VITE_API_BASE_URL` to your backend HTTPS URL.
2. **Backend API (`backend/`):**
   - Deploy `backend/Dockerfile` on **Render / Railway / AWS ECS / Fly.io** with start command: `npm run start` (`node src/server.js`).
   - Attach a custom domain with HTTPS (`https://api.yourdomain.com`).
3. **Backend Worker (`backend/`):**
   - Deploy a second service from the same `backend/Dockerfile` with start command: `npm run start:worker` (`node src/worker.js`).
   - Run **1 instance** of the worker initially (or use Redis distributed locks if scaling out `outboxRelay` / `reconciliationWorker`).
4. **Razorpay Dashboard Setup:**
   - Switch to **Live Mode**.
   - Add Webhook URL: `https://api.yourdomain.com/v1/webhooks/razorpay`
   - Select events: `payment.captured`, `payment.failed`, `order.paid` (plus `payout.processed`, `payout.failed`, `payout.reversed` once Phase 1 settlements are added).

---

## Step 4.4: Observability & Alerting

Your backend already exposes Prometheus metrics via `backend/src/config/metrics.js`. Configure alerts in **Grafana / Prometheus** for:

1. **Outbox Lag (`outbox_pending_events > 50` for > 1 min):** Indicates `outbox.relay.js` or Redis/BullMQ is down.
2. **Payment/Refund Failure Spike:** High rate of `status="FAILED"` in `payment_total` / `refund_total`.
3. **Webhook Delivery Failures:** High rate of `status="FAILED"` in `webhook_delivery_total`.
4. **API Latency:** `http_request_duration_seconds` p95 > `2s`.

---

## Step 4.5: Pre-Launch Verification Checklist

- [ ] `npm test` passes 100% in `backend/`.
- [ ] `npm run build` succeeds in `frontend/`.
- [ ] `GET /health` returns `{ status: "OK", service: { api: "UP", redis: "OK" } }`.
- [ ] `GET /metrics` rejects unauthenticated requests (`401`).
- [ ] Test a real **₹1 live payment** end-to-end:
  1. Register merchant (`POST /v1/merchants`)
  2. Create payment (`POST /v1/payments` with `Idempotency-Key`)
  3. Complete checkout (`GET /v1/checkout/:id` -> Razorpay -> `POST /v1/checkout/verify`)
  4. Confirm webhook received + `LedgerEntry` created + `GET /v1/ledger/balance` updated
  5. Test refund (`POST /v1/refunds`) and confirm `DEBIT` entry in ledger.
- [ ] Automated daily backups enabled on MongoDB Atlas.

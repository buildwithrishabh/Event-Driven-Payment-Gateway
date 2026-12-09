# Phase 3: Reliability & Scaling

Right now, `backend/src/app.js` runs the Express API, Outbox Relay (`setInterval`), Reconciliation Worker (`setInterval`), and all BullMQ workers in a single Node.js process. In production, you should **decouple** them so API servers can scale horizontally without duplicating polling timers.

---

## Step 3.1: Split API Server (`server.js`) and Worker Process (`worker.js`)

### Why?
- If you run 3 API replicas with `app.js` as-is, 3 instances of `startOutboxRelay(1500)` and `startReconciliationWorker(60000)` will run simultaneously.
- Separating API and Worker processes lets you scale HTTP traffic and background queue processing independently.

### 1. Keep Express Setup in `backend/src/app.js`
Export `app` without starting workers or calling `app.listen()`:

```js
// At bottom of backend/src/app.js
export { app };
```

### 2. Create `backend/src/server.js` (HTTP API Entrypoint)

```js
import "dotenv/config";
import mongoose from "mongoose";
import { app } from "./app.js";
import { connectDB } from "./config/db.js";
import { redisClient } from "./config/redis.js";
import { logger } from "./config/logger.js";

const PORT = process.env.PORT || 3000;

async function startApi() {
  await connectDB();
  const server = app.listen(PORT, () => {
    logger.info(`🚀 Gateway API listening on port ${PORT}`);
  });

  const shutdown = async (signal) => {
    logger.info(`API received ${signal}, shutting down...`);
    server.close(async () => {
      await mongoose.connection.close(false);
      await redisClient.quit();
      process.exit(0);
    });
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

startApi();
```

### 3. Create `backend/src/worker.js` (Background Workers Entrypoint)

```js
import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "./config/db.js";
import { redisClient } from "./config/redis.js";
import { logger } from "./config/logger.js";
import { startOutboxRelay } from "./workers/outbox.relay.js";
import { startReconciliationWorker } from "./workers/reconciliation.worker.js";
import { paymentWorker } from "./workers/payment.worker.js";
import { webhookWorker } from "./workers/webhook.worker.js";
import { refundWorker } from "./workers/refund.worker.js";

async function startWorkers() {
  await connectDB();
  const outboxTimer = startOutboxRelay(1500);
  const reconciliationTimer = startReconciliationWorker(60000);
  logger.info("⚙️ Background worker process started");

  const shutdown = async (signal) => {
    logger.info(`Worker received ${signal}, shutting down...`);
    clearInterval(outboxTimer);
    clearInterval(reconciliationTimer);
    await Promise.allSettled([
      paymentWorker.close(),
      webhookWorker.close(),
      refundWorker.close(),
    ]);
    await mongoose.connection.close(false);
    await redisClient.quit();
    process.exit(0);
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

startWorkers();
```

### 4. Update `backend/package.json` scripts
```json
  "scripts": {
    "start": "node src/server.js",
    "start:worker": "node src/worker.js",
    "dev": "node --watch src/app.js",
    "test": "node ./node_modules/vitest/vitest.mjs run"
  }
```

---

## Step 3.2: MongoDB Replica Set (Mandatory for Transactions)

### Why?
`createPayment()`, `finalizePayment()`, and `createRefund()` rely on `mongoose.startSession()` + `session.startTransaction()`. Standalone MongoDB **throws an error** on transactions.

- **Managed Production:** Use **MongoDB Atlas** (M10+ Replica Set) — transactions work out of the box.
- **Connection Tuning in `backend/src/config/db.js`:**
  ```js
  await mongoose.connect(process.env.MONGO_URI, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  });
  ```

---

## Step 3.3: Redis Persistence & BullMQ Dead Letter Handling

### 1. Enable Redis AOF Persistence
If self-hosting Redis via `backend/docker-compose.yml`, ensure Redis runs with `--appendonly yes`:
```yaml
  redis:
    image: redis:7-alpine
    command: redis-server --appendonly yes
    volumes:
      - redis_data:/data
```

### 2. Retain Failed Jobs for Inspection
In `backend/src/queues/payment.queue.js`, `refund.queue.js`, and `webhook.queue.js`, configure `defaultJobOptions`:
```js
defaultJobOptions: {
  attempts: 3,
  backoff: { type: "exponential", delay: 2000 },
  removeOnComplete: { count: 1000 },
  removeOnFail: false, // Keep failed jobs for debugging / manual replay
}
```

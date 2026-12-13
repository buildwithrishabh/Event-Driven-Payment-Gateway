import { vi, describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import express from "express";
import request from "supertest";
import { createInMemoryRedis } from "../helpers/inMemoryRedis.js";

const mockRedis = createInMemoryRedis();
const mockPaymentQueue = { add: vi.fn().mockResolvedValue({ id: "job_p1" }) };
const mockRefundQueue = { add: vi.fn().mockResolvedValue({ id: "job_r1" }) };
const mockWebhookQueue = { add: vi.fn().mockResolvedValue({ id: "job_w1" }) };
const mockSettlementQueue = { add: vi.fn().mockResolvedValue({ id: "job_s1" }) };
const mockFetchOrderPayments = vi.fn();

vi.mock("../../src/config/redis.js", () => ({ redisClient: mockRedis }));
vi.mock("../../src/queues/payment.queue.js", () => ({ paymentQueue: mockPaymentQueue }));
vi.mock("../../src/queues/refund.queue.js", () => ({
  REFUND_QUEUE_NAME: "refund-processing-queue",
  refundQueue: mockRefundQueue,
}));
vi.mock("../../src/queues/webhook.queue.js", () => ({ webhookQueue: mockWebhookQueue }));
vi.mock("../../src/queues/settlement.queue.js", () => ({ settlementQueue: mockSettlementQueue }));
vi.mock("../../src/modules/processors/razorpay.processor.js", () => ({
  fetchOrderPayments: mockFetchOrderPayments,
}));
vi.mock("../../src/config/metrics.js", () => ({
  outboxLagGauge: { set: vi.fn() },
  register: { contentType: "text/plain", metrics: vi.fn().mockResolvedValue("# metrics ok\n") },
  updateQueueMetrics: vi.fn().mockResolvedValue(undefined),
  httpRequestDuration: { startTimer: () => vi.fn() },
}));
vi.mock("../../src/config/logger.js", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

const { startTestMongo, clearTestMongo, stopTestMongo } = await import(
  "../helpers/mongoTestEnv.js"
);
const { createTestMerchant, createTestPayment } = await import("../helpers/fixtures.js");
const { OutboxEvent } = await import("../../src/modules/payments/outbox.model.js");
const { Payment } = await import("../../src/modules/payments/payment.model.js");
const { LedgerEntry } = await import("../../src/modules/ledger/ledger.model.js");
const { processOutboxBatch } = await import("../../src/workers/outbox.relay.js");
const { runReconciliationSweep } = await import("../../src/workers/reconciliation.worker.js");
const { register, updateQueueMetrics } = await import("../../src/config/metrics.js");

function createOpsApp() {
  const app = express();
  app.get("/health", async (req, res) => {
    const redisStatus = mockRedis.status === "ready" ? "OK" : "DEGRADED";
    res.json({
      status: "OK",
      timeStamp: new Date().toISOString(),
      service: { api: "UP", redis: redisStatus },
    });
  });
  app.get("/metrics", async (req, res) => {
    const token = req.header("authorization")?.replace("Bearer ", "");
    if (process.env.METRICS_TOKEN && token !== process.env.METRICS_TOKEN) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    await updateQueueMetrics();
    res.set("Content-Type", register.contentType);
    return res.end(await register.metrics());
  });
  return app;
}

describe("P2 Workers, Outbox, Reconciliation & Ops Tests", () => {
  beforeAll(async () => {
    await startTestMongo();
  });

  beforeEach(async () => {
    await clearTestMongo();
    mockRedis.clear();
    mockRedis.status = "ready";
    vi.clearAllMocks();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  describe("Outbox Relay — processOutboxBatch", () => {
    it("relays PAYMENT_CREATED, REFUND_CREATED, and SETTLEMENT_CREATED with dedup jobIds", async () => {
      const fakeId = "507f1f77bcf86cd799439011";
      await OutboxEvent.create([
        {
          aggregateType: "PAYMENT",
          aggregateId: fakeId,
          eventType: "PAYMENT_CREATED",
          payload: {
            paymentId: "pay_1",
            merchantId: fakeId,
            amount: 1000,
            currency: "INR",
            customerEmail: "a@b.com",
          },
          status: "PENDING",
        },
        {
          aggregateType: "REFUND",
          aggregateId: fakeId,
          eventType: "REFUND_CREATED",
          payload: { refundId: "ref_1" },
          status: "PENDING",
        },
        {
          aggregateType: "SETTLEMENT",
          aggregateId: fakeId,
          eventType: "SETTLEMENT_CREATED",
          payload: { settlementId: "set_1" },
          status: "PENDING",
        },
      ]);

      await processOutboxBatch();

      expect(mockPaymentQueue.add).toHaveBeenCalledWith(
        "process-payment",
        expect.objectContaining({ paymentId: "pay_1" }),
        { jobId: "pay_pay_1" },
      );
      expect(mockRefundQueue.add).toHaveBeenCalledWith(
        "process-refund",
        { refundId: "ref_1" },
        { jobId: "refund_ref_1" },
      );
      expect(mockSettlementQueue.add).toHaveBeenCalledWith(
        "process-settlement",
        { settlementId: "set_1" },
        { jobId: "settlement_set_1" },
      );

      expect(await OutboxEvent.countDocuments({ status: "PROCESSED" })).toBe(3);
    });

    it("increments retryCount on failure and marks event FAILED after 3 attempts", async () => {
      const fakeId = "507f1f77bcf86cd799439012";
      const evt = await OutboxEvent.create({
        aggregateType: "PAYMENT",
        aggregateId: fakeId,
        eventType: "PAYMENT_CREATED",
        payload: { paymentId: "pay_fail_1", merchantId: fakeId, amount: 500, currency: "INR" },
        status: "PENDING",
        retryCount: 0,
      });

      mockPaymentQueue.add.mockRejectedValue(new Error("Queue offline"));

      await processOutboxBatch();
      let reloaded = await OutboxEvent.findById(evt._id);
      expect(reloaded.retryCount).toBe(1);
      expect(reloaded.status).toBe("PENDING");

      await processOutboxBatch();
      reloaded = await OutboxEvent.findById(evt._id);
      expect(reloaded.retryCount).toBe(2);
      expect(reloaded.status).toBe("PENDING");

      await processOutboxBatch();
      reloaded = await OutboxEvent.findById(evt._id);
      expect(reloaded.retryCount).toBe(3);
      expect(reloaded.status).toBe("FAILED");
    });
  });

  describe("Reconciliation Worker — runReconciliationSweep", () => {
    it("reconciles stuck PROCESSING payment captured on Razorpay to SUCCEEDED and credits ledger", async () => {
      const { merchant } = await createTestMerchant();
      const payment = await createTestPayment(merchant._id, {
        status: "PROCESSING",
        amount: 3000,
        razorpayOrderId: "order_recon_cap_1",
      });
      await Payment.collection.updateOne(
        { _id: payment._id },
        { $set: { updatedAt: new Date(Date.now() - 5 * 60 * 1000) } },
      );

      mockFetchOrderPayments.mockResolvedValueOnce({
        items: [{ id: "pay_recon_cap_1", status: "captured" }],
      });

      await runReconciliationSweep();

      const reloaded = await Payment.findById(payment._id);
      expect(reloaded.status).toBe("SUCCEEDED");
      expect(reloaded.razorpayPaymentId).toBe("pay_recon_cap_1");
      expect(
        await LedgerEntry.countDocuments({
          paymentId: payment._id,
          category: "PAYMENT_CREDIT",
        }),
      ).toBe(1);
    });

    it("marks expired PROCESSING payment (>10m, no capture) as FAILED and enqueues webhook", async () => {
      const { merchant } = await createTestMerchant();
      const payment = await createTestPayment(merchant._id, {
        status: "PROCESSING",
        amount: 3000,
        razorpayOrderId: "order_recon_exp_1",
      });
      await Payment.collection.updateOne(
        { _id: payment._id },
        { $set: { updatedAt: new Date(Date.now() - 15 * 60 * 1000) } },
      );

      mockFetchOrderPayments.mockResolvedValueOnce({ items: [] });

      await runReconciliationSweep();

      const reloaded = await Payment.findById(payment._id);
      expect(reloaded.status).toBe("FAILED");
      expect(mockWebhookQueue.add).toHaveBeenCalledWith(
        "send-webhook",
        expect.objectContaining({ eventType: "payment.failed" }),
      );
    });

    it("marks orphaned payment without razorpayOrderId (>5m) as FAILED", async () => {
      const { merchant } = await createTestMerchant();
      const payment = await createTestPayment(merchant._id, {
        status: "CREATED",
        amount: 1500,
        razorpayOrderId: null,
      });
      await Payment.collection.updateOne(
        { _id: payment._id },
        { $set: { createdAt: new Date(Date.now() - 10 * 60 * 1000) } },
      );

      await runReconciliationSweep();

      const reloaded = await Payment.findById(payment._id);
      expect(reloaded.status).toBe("FAILED");
    });
  });

  describe("Health & Metrics Ops Endpoints", () => {
    it("reports redis OK when ready and DEGRADED when disconnected", async () => {
      const opsApp = createOpsApp();

      mockRedis.status = "ready";
      const okRes = await request(opsApp).get("/health");
      expect(okRes.status).toBe(200);
      expect(okRes.body.service.redis).toBe("OK");

      mockRedis.status = "reconnecting";
      const degRes = await request(opsApp).get("/health");
      expect(degRes.status).toBe(200);
      expect(degRes.body.service.redis).toBe("DEGRADED");
    });

    it("protects /metrics with METRICS_TOKEN Bearer auth", async () => {
      process.env.METRICS_TOKEN = "secret_metrics_token";
      const opsApp = createOpsApp();

      const unauth = await request(opsApp).get("/metrics");
      expect(unauth.status).toBe(401);

      const bad = await request(opsApp)
        .get("/metrics")
        .set("Authorization", "Bearer wrong");
      expect(bad.status).toBe(401);

      const good = await request(opsApp)
        .get("/metrics")
        .set("Authorization", "Bearer secret_metrics_token");
      expect(good.status).toBe(200);
      delete process.env.METRICS_TOKEN;
    });
  });
});

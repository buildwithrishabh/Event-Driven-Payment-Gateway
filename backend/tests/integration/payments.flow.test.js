import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  vi,
} from "vitest";
import request from "supertest";

const { mockRedis, mockPaymentQueue, mockRefundQueue, mockWebhookQueue } =
  vi.hoisted(() => ({
    mockRedis: {
      __impl: null,
    },
    mockPaymentQueue: { add: vi.fn().mockResolvedValue({ id: "pay_job_1" }) },
    mockRefundQueue: { add: vi.fn().mockResolvedValue({ id: "ref_job_1" }) },
    mockWebhookQueue: { add: vi.fn().mockResolvedValue({ id: "wh_job_1" }) },
  }));

vi.mock("../../src/config/redis.js", async () => {
  const { createInMemoryRedis } = await import("../helpers/inMemoryRedis.js");
  const instance = createInMemoryRedis();
  mockRedis.__impl = instance;
  return { redisClient: instance, default: instance };
});

vi.mock("../../src/queues/payment.queue.js", () => ({
  paymentQueue: mockPaymentQueue,
}));

vi.mock("../../src/queues/refund.queue.js", () => ({
  REFUND_QUEUE_NAME: "refund-processing-queue",
  refundQueue: mockRefundQueue,
}));

vi.mock("../../src/queues/webhook.queue.js", () => ({
  webhookQueue: mockWebhookQueue,
}));

vi.mock("../../src/config/logger.js", () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

import { createTestApp } from "../helpers/createTestApp.js";
import {
  startTestMongo,
  clearTestMongo,
  stopTestMongo,
} from "../helpers/mongoTestEnv.js";
import {
  createTestMerchant,
  createTestPayment,
  signRazorpayPayment,
  TEST_RAZORPAY_KEY_ID,
  TEST_RAZORPAY_KEY_SECRET,
} from "../helpers/fixtures.js";
import { Payment } from "../../src/modules/payments/payment.model.js";
import { OutboxEvent } from "../../src/modules/payments/outbox.model.js";
import { LedgerEntry } from "../../src/modules/ledger/ledger.model.js";

describe("P0 Integration — Payments & Checkout Flows", () => {
  const app = createTestApp();
  const originalEnv = process.env;

  beforeAll(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "test",
      RAZORPAY_KEY_ID: TEST_RAZORPAY_KEY_ID,
      RAZORPAY_KEY_SECRET: TEST_RAZORPAY_KEY_SECRET,
    };
    await startTestMongo();
  }, 30000);

  afterAll(async () => {
    process.env = originalEnv;
    await stopTestMongo();
  });

  beforeEach(async () => {
    await clearTestMongo();
    mockRedis.__impl.clear();
    vi.clearAllMocks();
  });

  describe("POST /v1/payments", () => {
    it("rejects missing, invalid, or suspended merchant API keys with 401", async () => {
      const { apiKey: suspendedKey } = await createTestMerchant({
        status: "SUSPENDED",
      });

      const noKeyRes = await request(app).post("/v1/payments").send({});
      expect(noKeyRes.status).toBe(401);

      const badKeyRes = await request(app)
        .post("/v1/payments")
        .set("x-api-key", "key_invalid_000")
        .set("Idempotency-Key", "idem_bad_key")
        .send({
          amount: 1000,
          customerName: "Alice",
          customerEmail: "alice@example.com",
        });
      expect(badKeyRes.status).toBe(401);

      const suspendedRes = await request(app)
        .post("/v1/payments")
        .set("x-api-key", suspendedKey)
        .set("Idempotency-Key", "idem_susp_key")
        .send({
          amount: 1000,
          customerName: "Alice",
          customerEmail: "alice@example.com",
        });
      expect(suspendedRes.status).toBe(401);
    });

    it("requires Idempotency-Key and validates payload schema", async () => {
      const { apiKey } = await createTestMerchant();

      const missingIdem = await request(app)
        .post("/v1/payments")
        .set("x-api-key", apiKey)
        .send({
          amount: 1500,
          customerName: "Alice",
          customerEmail: "alice@example.com",
        });
      expect(missingIdem.status).toBe(400);
      expect(missingIdem.body.error).toContain("Idempotency-Key");

      const lowAmount = await request(app)
        .post("/v1/payments")
        .set("x-api-key", apiKey)
        .set("Idempotency-Key", "idem_low_amt")
        .send({
          amount: 50,
          customerName: "Alice",
          customerEmail: "alice@example.com",
        });
      expect(lowAmount.status).toBe(400);

      const badCurrency = await request(app)
        .post("/v1/payments")
        .set("x-api-key", apiKey)
        .set("Idempotency-Key", "idem_bad_curr")
        .send({
          amount: 500,
          currency: "USD",
          customerName: "Alice",
          customerEmail: "alice@example.com",
        });
      expect(badCurrency.status).toBe(400);
    });

    it("creates Payment and OutboxEvent atomically in a transaction and replays idempotently", async () => {
      const { merchant, apiKey } = await createTestMerchant();

      const payload = {
        amount: 2500,
        currency: "inr",
        customerName: "Rishabh",
        customerEmail: "rishabh@example.com",
      };

      const res1 = await request(app)
        .post("/v1/payments")
        .set("x-api-key", apiKey)
        .set("Idempotency-Key", "idem_create_1")
        .send(payload);

      expect(res1.status).toBe(201);
      expect(res1.body.status).toBe("CREATED");
      expect(res1.body.currency).toBe("INR");
      expect(res1.body.amount).toBe(2500);
      expect(res1.body.merchantId).toBe(merchant._id.toString());

      // Verify both Payment and OutboxEvent exist in MongoDB
      const payments = await Payment.find({ merchantId: merchant._id });
      const outboxEvents = await OutboxEvent.find({
        aggregateId: res1.body.paymentId,
      });
      expect(payments).toHaveLength(1);
      expect(outboxEvents).toHaveLength(1);
      expect(outboxEvents[0].eventType).toBe("PAYMENT_CREATED");
      expect(outboxEvents[0].status).toBe("PENDING");

      // Wait briefly for fire-and-forget Redis idempotency cache write
      await new Promise((r) => setTimeout(r, 25));

      const res2 = await request(app)
        .post("/v1/payments")
        .set("x-api-key", apiKey)
        .set("Idempotency-Key", "idem_create_1")
        .send(payload);

      expect(res2.status).toBe(201);
      expect(res2.headers["x-idempotent-replay"]).toBe("true");
      expect(res2.body.paymentId).toBe(res1.body.paymentId);
      expect(await Payment.countDocuments({ merchantId: merchant._id })).toBe(
        1,
      );
      expect(
        await OutboxEvent.countDocuments({ aggregateId: res1.body.paymentId }),
      ).toBe(1);
    });

    it("returns 409 Conflict when an identical Idempotency-Key is currently in-flight", async () => {
      const { merchant, apiKey } = await createTestMerchant();
      await mockRedis.__impl.set(
        `idempotency:${merchant._id.toString()}:idem_inflight`,
        JSON.stringify({ state: "PROCESSING" }),
        "EX",
        120,
      );

      const res = await request(app)
        .post("/v1/payments")
        .set("x-api-key", apiKey)
        .set("Idempotency-Key", "idem_inflight")
        .send({
          amount: 1000,
          customerName: "Bob",
          customerEmail: "bob@example.com",
        });

      expect(res.status).toBe(409);
    });

    it("rolls back Payment if OutboxEvent creation fails and clears idempotency lock", async () => {
      const { merchant, apiKey } = await createTestMerchant();
      const outboxSpy = vi
        .spyOn(OutboxEvent, "create")
        .mockRejectedValueOnce(new Error("Simulated outbox write failure"));

      const res1 = await request(app)
        .post("/v1/payments")
        .set("x-api-key", apiKey)
        .set("Idempotency-Key", "idem_rollback_1")
        .send({
          amount: 3000,
          customerName: "Bob",
          customerEmail: "bob@example.com",
        });

      expect(res1.status).toBe(500);
      expect(await Payment.countDocuments({ merchantId: merchant._id })).toBe(
        0,
      );
      expect(await OutboxEvent.countDocuments({})).toBe(0);

      outboxSpy.mockRestore();
      await new Promise((r) => setTimeout(r, 25));

      // Retry with the same Idempotency-Key should now succeed
      const res2 = await request(app)
        .post("/v1/payments")
        .set("x-api-key", apiKey)
        .set("Idempotency-Key", "idem_rollback_1")
        .send({
          amount: 3000,
          customerName: "Bob",
          customerEmail: "bob@example.com",
        });

      expect(res2.status).toBe(201);
      expect(await Payment.countDocuments({ merchantId: merchant._id })).toBe(
        1,
      );
    });

    it("[REGRESSION] should not silently replay cached payment response when same Idempotency-Key is reused with a different payload", async () => {
      const { apiKey } = await createTestMerchant();

      const res1 = await request(app)
        .post("/v1/payments")
        .set("x-api-key", apiKey)
        .set("Idempotency-Key", "idem_reuse_diff_body")
        .send({
          amount: 1000,
          customerName: "Alice",
          customerEmail: "alice@example.com",
        });
      expect(res1.status).toBe(201);

      await new Promise((r) => setTimeout(r, 25));

      const res2 = await request(app)
        .post("/v1/payments")
        .set("x-api-key", apiKey)
        .set("Idempotency-Key", "idem_reuse_diff_body")
        .send({
          amount: 9999,
          customerName: "Alice",
          customerEmail: "alice@example.com",
        });

      // Safe idempotency behavior: reject mismatched payload (422/409/400) rather than replaying 201 with amount 1000
      expect(res2.status).toBeGreaterThanOrEqual(400);
    });
  });

  describe("GET /v1/payments & GET /v1/payments/:id (Merchant Isolation)", () => {
    it("isolates payments per merchant and supports filtering/pagination", async () => {
      const { merchant: m1, apiKey: key1 } = await createTestMerchant();
      const { merchant: m2, apiKey: key2 } = await createTestMerchant();

      const p1 = await createTestPayment(m1._id, {
        status: "SUCCEEDED",
        customerEmail: "findme@example.com",
      });
      await createTestPayment(m2._id, {
        status: "SUCCEEDED",
        customerEmail: "other@example.com",
      });

      const listRes = await request(app)
        .get("/v1/payments?status=SUCCEEDED&search=findme")
        .set("x-api-key", key1);

      expect(listRes.status).toBe(200);
      expect(listRes.body.data).toHaveLength(1);
      expect(listRes.body.data[0]._id).toBe(p1._id.toString());

      // Merchant 2 cannot fetch Merchant 1's payment
      const crossRes = await request(app)
        .get(`/v1/payments/${p1._id}`)
        .set("x-api-key", key2);
      expect(crossRes.status).toBe(404);
    });
  });

  describe("POST /v1/payments/verify & POST /v1/checkout/verify", () => {
    it("verifies signature, transitions PROCESSING -> SUCCEEDED, creates exactly 1 CREDIT ledger entry, and enqueues webhook", async () => {
      const { merchant, apiKey } = await createTestMerchant();
      const payment = await createTestPayment(merchant._id, {
        amount: 4500,
        status: "PROCESSING",
        razorpayOrderId: "order_rzp_001",
      });

      const rzpPayId = "pay_rzp_001";
      const sig = signRazorpayPayment({
        orderId: "order_rzp_001",
        paymentId: rzpPayId,
      });

      const res = await request(app)
        .post("/v1/payments/verify")
        .set("x-api-key", apiKey)
        .send({
          paymentId: payment._id.toString(),
          razorpayOrderId: "order_rzp_001",
          razorpayPaymentId: rzpPayId,
          razorpaySignature: sig,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.status).toBe("SUCCEEDED");

      const updated = await Payment.findById(payment._id);
      expect(updated.status).toBe("SUCCEEDED");
      expect(updated.razorpayPaymentId).toBe(rzpPayId);

      const entries = await LedgerEntry.find({ paymentId: payment._id });
      expect(entries).toHaveLength(2);
      const creditEntry = entries.find((e) => e.category === "PAYMENT_CREDIT");
      const feeEntry = entries.find((e) => e.category === "PLATFORM_FEE");
      expect(creditEntry).toBeDefined();
      expect(creditEntry.type).toBe("CREDIT");
      expect(creditEntry.amount).toBe(4500);
      expect(feeEntry).toBeDefined();
      expect(feeEntry.type).toBe("DEBIT");

      expect(mockWebhookQueue.add).toHaveBeenCalledTimes(1);
      expect(mockWebhookQueue.add).toHaveBeenCalledWith(
        "send-webhook",
        expect.objectContaining({
          merchantId: merchant._id.toString(),
          eventType: "payment.succeeded",
        }),
      );

      // Idempotent repeat verify must not create a second ledger entry or webhook
      const res2 = await request(app)
        .post("/v1/payments/verify")
        .set("x-api-key", apiKey)
        .send({
          paymentId: payment._id.toString(),
          razorpayOrderId: "order_rzp_001",
          razorpayPaymentId: rzpPayId,
          razorpaySignature: sig,
        });

      expect(res2.status).toBe(200);
      expect(await LedgerEntry.countDocuments({ paymentId: payment._id })).toBe(
        2,
      );
      expect(mockWebhookQueue.add).toHaveBeenCalledTimes(1);
    });

    it("rejects mismatched orderId, missing upstream orderId, invalid signature, and cross-merchant verify", async () => {
      const { merchant: m1, apiKey: key1 } = await createTestMerchant();
      const { apiKey: key2 } = await createTestMerchant();

      const noOrderPayment = await createTestPayment(m1._id, {
        status: "CREATED",
        razorpayOrderId: null,
      });

      const noOrderRes = await request(app)
        .post("/v1/payments/verify")
        .set("x-api-key", key1)
        .send({
          paymentId: noOrderPayment._id.toString(),
          razorpayOrderId: "order_any",
          razorpayPaymentId: "pay_any",
          razorpaySignature: "sig_any",
        });
      expect(noOrderRes.status).toBe(400);

      const payment = await createTestPayment(m1._id, {
        status: "PROCESSING",
        razorpayOrderId: "order_real_1",
      });

      const mismatchRes = await request(app)
        .post("/v1/payments/verify")
        .set("x-api-key", key1)
        .send({
          paymentId: payment._id.toString(),
          razorpayOrderId: "order_wrong_999",
          razorpayPaymentId: "pay_1",
          razorpaySignature: "sig_1",
        });
      expect(mismatchRes.status).toBe(400);

      const badSigRes = await request(app)
        .post("/v1/payments/verify")
        .set("x-api-key", key1)
        .send({
          paymentId: payment._id.toString(),
          razorpayOrderId: "order_real_1",
          razorpayPaymentId: "pay_1",
          razorpaySignature: "tampered_sig",
        });
      expect(badSigRes.status).toBe(400);

      const validSig = signRazorpayPayment({
        orderId: "order_real_1",
        paymentId: "pay_1",
      });
      const crossMerchantRes = await request(app)
        .post("/v1/payments/verify")
        .set("x-api-key", key2)
        .send({
          paymentId: payment._id.toString(),
          razorpayOrderId: "order_real_1",
          razorpayPaymentId: "pay_1",
          razorpaySignature: validSig,
        });
      expect(crossMerchantRes.status).toBe(404);
      expect(await LedgerEntry.countDocuments({ paymentId: payment._id })).toBe(
        0,
      );
    });

    it("verifies public checkout flow via POST /v1/checkout/verify", async () => {
      const { merchant } = await createTestMerchant();
      const payment = await createTestPayment(merchant._id, {
        amount: 1200,
        status: "PROCESSING",
        razorpayOrderId: "order_chk_1",
      });

      const sig = signRazorpayPayment({
        orderId: "order_chk_1",
        paymentId: "pay_chk_1",
      });

      const res = await request(app).post("/v1/checkout/verify").send({
        paymentId: payment._id.toString(),
        razorpayOrderId: "order_chk_1",
        razorpayPaymentId: "pay_chk_1",
        razorpaySignature: sig,
      });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("SUCCEEDED");
      expect(await LedgerEntry.countDocuments({ paymentId: payment._id })).toBe(
        2,
      );
    });

    it("[REGRESSION] should not allow resurrecting a FAILED payment to SUCCEEDED via /v1/payments/verify", async () => {
      const { merchant, apiKey } = await createTestMerchant();
      const failedPayment = await createTestPayment(merchant._id, {
        amount: 2000,
        status: "FAILED",
        razorpayOrderId: "order_failed_1",
      });

      const sig = signRazorpayPayment({
        orderId: "order_failed_1",
        paymentId: "pay_late_1",
      });

      const res = await request(app)
        .post("/v1/payments/verify")
        .set("x-api-key", apiKey)
        .send({
          paymentId: failedPayment._id.toString(),
          razorpayOrderId: "order_failed_1",
          razorpayPaymentId: "pay_late_1",
          razorpaySignature: sig,
        });

      expect(res.status).toBe(400);
      const reloaded = await Payment.findById(failedPayment._id);
      expect(reloaded.status).toBe("FAILED");
      expect(
        await LedgerEntry.countDocuments({ paymentId: failedPayment._id }),
      ).toBe(0);
    });
  });
});

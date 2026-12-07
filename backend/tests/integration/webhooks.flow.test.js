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

const { mockRedis, mockWebhookQueue } = vi.hoisted(() => ({
  mockRedis: { __impl: null },
  mockWebhookQueue: { add: vi.fn().mockResolvedValue({ id: "wh_job_1" }) },
}));

vi.mock("../../src/config/redis.js", async () => {
  const { createInMemoryRedis } = await import("../helpers/inMemoryRedis.js");
  const instance = createInMemoryRedis();
  mockRedis.__impl = instance;
  return { redisClient: instance, default: instance };
});

vi.mock("../../src/queues/payment.queue.js", () => ({
  paymentQueue: { add: vi.fn() },
}));

vi.mock("../../src/queues/refund.queue.js", () => ({
  REFUND_QUEUE_NAME: "refund-processing-queue",
  refundQueue: { add: vi.fn() },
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
  signRazorpayWebhook,
  TEST_RAZORPAY_WEBHOOK_SECRET,
} from "../helpers/fixtures.js";
import { Payment } from "../../src/modules/payments/payment.model.js";
import { LedgerEntry } from "../../src/modules/ledger/ledger.model.js";

describe("P0 Integration — Razorpay Incoming Webhooks", () => {
  const app = createTestApp();
  const originalEnv = process.env;

  beforeAll(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "test",
      RAZORPAY_WEBHOOK_SECRET: TEST_RAZORPAY_WEBHOOK_SECRET,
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
    process.env.RAZORPAY_WEBHOOK_SECRET = TEST_RAZORPAY_WEBHOOK_SECRET;
    vi.clearAllMocks();
  });

  it("rejects missing or invalid x-razorpay-signature with 400", async () => {
    const rawBody = JSON.stringify({ event: "payment.captured", payload: {} });

    const missingSig = await request(app)
      .post("/v1/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .send(rawBody);
    expect(missingSig.status).toBe(400);

    const badSig = await request(app)
      .post("/v1/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", "deadbeef_invalid")
      .send(rawBody);
    expect(badSig.status).toBe(400);
  });

  it("[REGRESSION] should fail closed when RAZORPAY_WEBHOOK_SECRET is not configured", async () => {
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    const rawBody = JSON.stringify({ event: "payment.captured", payload: {} });
    // Attacker signs with empty string ""
    const emptySecretSig = signRazorpayWebhook(rawBody, "");

    const res = await request(app)
      .post("/v1/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", emptySecretSig)
      .send(rawBody);

    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  it("processes payment.captured idempotently and credits ledger once", async () => {
    const { merchant } = await createTestMerchant();
    const payment = await createTestPayment(merchant._id, {
      amount: 3200,
      status: "PROCESSING",
      razorpayOrderId: "order_wh_cap_1",
    });

    const rawBody = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_wh_cap_1",
            order_id: "order_wh_cap_1",
          },
        },
      },
    });
    const sig = signRazorpayWebhook(rawBody);

    const res1 = await request(app)
      .post("/v1/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", sig)
      .send(rawBody);

    expect(res1.status).toBe(200);
    expect(res1.body.status).toBe("processed");

    const updated = await Payment.findById(payment._id);
    expect(updated.status).toBe("SUCCEEDED");
    expect(updated.razorpayPaymentId).toBe("pay_wh_cap_1");
    expect(await LedgerEntry.countDocuments({ paymentId: payment._id })).toBe(
      1,
    );
    expect(mockWebhookQueue.add).toHaveBeenCalledTimes(1);

    // Duplicate delivery
    const res2 = await request(app)
      .post("/v1/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", sig)
      .send(rawBody);

    expect(res2.status).toBe(200);
    expect(await LedgerEntry.countDocuments({ paymentId: payment._id })).toBe(
      1,
    );
    expect(mockWebhookQueue.add).toHaveBeenCalledTimes(1);
  });

  it("processes order.paid event and ignores unknown/missing orderId safely", async () => {
    const { merchant } = await createTestMerchant();
    const payment = await createTestPayment(merchant._id, {
      amount: 1800,
      status: "PROCESSING",
      razorpayOrderId: "order_paid_1",
    });

    const paidBody = JSON.stringify({
      event: "order.paid",
      payload: {
        order: { entity: { id: "order_paid_1" } },
        payment: { entity: { id: "pay_paid_1", order_id: "order_paid_1" } },
      },
    });
    const paidRes = await request(app)
      .post("/v1/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", signRazorpayWebhook(paidBody))
      .send(paidBody);

    expect(paidRes.status).toBe(200);
    expect(paidRes.body.status).toBe("processed");
    expect((await Payment.findById(payment._id)).status).toBe("SUCCEEDED");

    const missingOrderBody = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: {} } },
    });
    const missingOrderRes = await request(app)
      .post("/v1/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", signRazorpayWebhook(missingOrderBody))
      .send(missingOrderBody);
    expect(missingOrderRes.status).toBe(200);
    expect(missingOrderRes.body.status).toBe("ignored_no_order_id");

    const unknownOrderBody = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { order_id: "order_does_not_exist" } } },
    });
    const unknownOrderRes = await request(app)
      .post("/v1/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", signRazorpayWebhook(unknownOrderBody))
      .send(unknownOrderBody);
    expect(unknownOrderRes.status).toBe(200);
    expect(unknownOrderRes.body.status).toBe("ignored_payment_not_found");
  });

  it("marks PROCESSING payment as FAILED on payment.failed, but ignores payment.failed if already SUCCEEDED", async () => {
    const { merchant } = await createTestMerchant();
    const procPayment = await createTestPayment(merchant._id, {
      status: "PROCESSING",
      razorpayOrderId: "order_fail_1",
    });

    const failBody = JSON.stringify({
      event: "payment.failed",
      payload: {
        payment: {
          entity: {
            order_id: "order_fail_1",
            error_description: "Insufficient funds",
          },
        },
      },
    });

    const failRes = await request(app)
      .post("/v1/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", signRazorpayWebhook(failBody))
      .send(failBody);

    expect(failRes.status).toBe(200);
    const reloadedFail = await Payment.findById(procPayment._id);
    expect(reloadedFail.status).toBe("FAILED");
    expect(reloadedFail.failureReason).toBe("Insufficient funds");
    expect(mockWebhookQueue.add).toHaveBeenCalledWith(
      "send-webhook",
      expect.objectContaining({ eventType: "payment.failed" }),
    );

    // Now test SUCCEEDED payment receiving late payment.failed
    const succeededPayment = await createTestPayment(merchant._id, {
      status: "SUCCEEDED",
      razorpayOrderId: "order_already_ok",
    });

    const lateFailBody = JSON.stringify({
      event: "payment.failed",
      payload: {
        payment: {
          entity: {
            order_id: "order_already_ok",
            error_description: "Late failure event",
          },
        },
      },
    });

    const lateFailRes = await request(app)
      .post("/v1/webhooks/razorpay")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", signRazorpayWebhook(lateFailBody))
      .send(lateFailBody);

    expect(lateFailRes.status).toBe(200);
    expect(lateFailRes.body.status).toBe("ignored_already_succeeded");
    expect((await Payment.findById(succeededPayment._id)).status).toBe(
      "SUCCEEDED",
    );
  });
});

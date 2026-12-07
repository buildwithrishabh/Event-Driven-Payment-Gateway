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

const { mockRedis, mockRefundQueue } = vi.hoisted(() => ({
  mockRedis: { __impl: null },
  mockRefundQueue: { add: vi.fn().mockResolvedValue({ id: "ref_job_1" }) },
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
  refundQueue: mockRefundQueue,
}));

vi.mock("../../src/queues/webhook.queue.js", () => ({
  webhookQueue: { add: vi.fn() },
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
import { createTestMerchant, createTestPayment } from "../helpers/fixtures.js";
import { Payment } from "../../src/modules/payments/payment.model.js";
import { Refund } from "../../src/modules/refunds/refund.model.js";
import { OutboxEvent } from "../../src/modules/payments/outbox.model.js";

describe("P0 Integration — Refunds & Concurrency", () => {
  const app = createTestApp();

  beforeAll(async () => {
    await startTestMongo();
  }, 30000);

  afterAll(async () => {
    await stopTestMongo();
  });

  beforeEach(async () => {
    await clearTestMongo();
    mockRedis.__impl.clear();
    vi.clearAllMocks();
    mockRefundQueue.add.mockResolvedValue({ id: "ref_job_1" });
  });

  it("rejects unauthorized, un-idempotent, non-SUCCEEDED, and cross-merchant refund requests", async () => {
    const { merchant: m1, apiKey: key1 } = await createTestMerchant();
    const { apiKey: key2 } = await createTestMerchant();

    const pendingPay = await createTestPayment(m1._id, {
      status: "CREATED",
      amount: 2000,
    });

    const noAuth = await request(app).post("/v1/refunds").send({});
    expect(noAuth.status).toBe(401);

    const noIdem = await request(app)
      .post("/v1/refunds")
      .set("x-api-key", key1)
      .send({ paymentId: pendingPay._id.toString(), amount: 500 });
    expect(noIdem.status).toBe(400);

    const notSucceeded = await request(app)
      .post("/v1/refunds")
      .set("x-api-key", key1)
      .set("Idempotency-Key", "ref_idem_1")
      .send({ paymentId: pendingPay._id.toString(), amount: 500 });
    expect(notSucceeded.status).toBe(400);

    const succeededPay = await createTestPayment(m1._id, {
      status: "SUCCEEDED",
      amount: 2000,
      razorpayPaymentId: "pay_rzp_ok_1",
    });

    const crossMerchant = await request(app)
      .post("/v1/refunds")
      .set("x-api-key", key2)
      .set("Idempotency-Key", "ref_idem_cross")
      .send({ paymentId: succeededPay._id.toString(), amount: 500 });
    expect(crossMerchant.status).toBe(404);
  });

  it("supports partial refund followed by full refund (omitted amount) and blocks over-refund", async () => {
    const { merchant, apiKey } = await createTestMerchant();
    const payment = await createTestPayment(merchant._id, {
      status: "SUCCEEDED",
      amount: 2000,
      razorpayPaymentId: "pay_rzp_partial_1",
    });

    // 1. Partial refund of 700
    const res1 = await request(app)
      .post("/v1/refunds")
      .set("x-api-key", apiKey)
      .set("Idempotency-Key", "ref_partial_1")
      .send({
        paymentId: payment._id.toString(),
        amount: 700,
        reason: "Partial item return",
      });

    expect(res1.status).toBe(202);
    expect(res1.body.refund.amount).toBe(700);
    expect(res1.body.refund.status).toBe("PENDING");

    let reloaded = await Payment.findById(payment._id);
    expect(reloaded.refundedAmount).toBe(700);
    expect(reloaded.refundStatus).toBe("PARTIAL");

    // Verify OutboxEvent created
    const outbox = await OutboxEvent.findOne({
      aggregateId: res1.body.refund._id,
    });
    expect(outbox).not.toBeNull();
    expect(outbox.eventType).toBe("REFUND_CREATED");
    expect(mockRefundQueue.add).toHaveBeenCalledTimes(1);

    // 2. Over-refund of 1500 (only 1300 remaining)
    const overRes = await request(app)
      .post("/v1/refunds")
      .set("x-api-key", apiKey)
      .set("Idempotency-Key", "ref_over_1")
      .send({
        paymentId: payment._id.toString(),
        amount: 1500,
      });
    expect(overRes.status).toBe(400);

    // 3. Full remaining refund with amount omitted (should refund 1300)
    const res2 = await request(app)
      .post("/v1/refunds")
      .set("x-api-key", apiKey)
      .set("Idempotency-Key", "ref_full_rem")
      .send({
        paymentId: payment._id.toString(),
      });

    expect(res2.status).toBe(202);
    expect(res2.body.refund.amount).toBe(1300);

    reloaded = await Payment.findById(payment._id);
    expect(reloaded.refundedAmount).toBe(2000);
    expect(reloaded.refundStatus).toBe("FULL");
  });

  it("prevents over-refunding under concurrent parallel requests using atomic conditional update", async () => {
    const { merchant, apiKey } = await createTestMerchant();
    const payment = await createTestPayment(merchant._id, {
      status: "SUCCEEDED",
      amount: 1000,
      razorpayPaymentId: "pay_rzp_race_1",
    });

    // Fire 5 parallel refund requests of 600 each (total requested 3000 vs 1000 available)
    const responses = await Promise.all(
      [1, 2, 3, 4, 5].map((idx) =>
        request(app)
          .post("/v1/refunds")
          .set("x-api-key", apiKey)
          .set("Idempotency-Key", `race_idem_${idx}`)
          .send({
            paymentId: payment._id.toString(),
            amount: 600,
          }),
      ),
    );

    const successes = responses.filter((r) => r.status === 202);
    const rejections = responses.filter((r) => r.status === 400);

    expect(successes).toHaveLength(1);
    expect(rejections).toHaveLength(4);

    const reloaded = await Payment.findById(payment._id);
    expect(reloaded.refundedAmount).toBe(600);
    expect(reloaded.refundStatus).toBe("PARTIAL");
    expect(await Refund.countDocuments({ paymentId: payment._id })).toBe(1);
  });

  it("still commits Refund and OutboxEvent if direct refundQueue.add fails", async () => {
    const { merchant, apiKey } = await createTestMerchant();
    const payment = await createTestPayment(merchant._id, {
      status: "SUCCEEDED",
      amount: 1000,
      razorpayPaymentId: "pay_rzp_qfail_1",
    });

    mockRefundQueue.add.mockRejectedValueOnce(new Error("Redis unavailable"));

    const res = await request(app)
      .post("/v1/refunds")
      .set("x-api-key", apiKey)
      .set("Idempotency-Key", "ref_qfail_1")
      .send({ paymentId: payment._id.toString(), amount: 400 });

    expect(res.status).toBe(202);
    expect(await Refund.countDocuments({ paymentId: payment._id })).toBe(1);
    expect(
      await OutboxEvent.countDocuments({
        aggregateId: res.body.refund._id,
        status: "PENDING",
      }),
    ).toBe(1);
  });

  it("lists and fetches refunds by ObjectId and processorRefundId with merchant scoping", async () => {
    const { merchant: m1, apiKey: key1 } = await createTestMerchant();
    const { merchant: m2, apiKey: key2 } = await createTestMerchant();

    const p1 = await createTestPayment(m1._id, {
      status: "SUCCEEDED",
      amount: 2000,
      razorpayPaymentId: "pay_list_1",
    });

    const ref1 = await Refund.create({
      merchantId: m1._id,
      paymentId: p1._id,
      processorPaymentId: "pay_list_1",
      processorRefundId: "rfnd_rzp_lookup_1",
      amount: 500,
      currency: "INR",
      status: "SUCCEEDED",
    });

    await Refund.create({
      merchantId: m2._id,
      paymentId: p1._id,
      processorPaymentId: "pay_other",
      amount: 300,
      currency: "INR",
      status: "PENDING",
    });

    const listAll = await request(app)
      .get("/v1/refunds?status=SUCCEEDED")
      .set("x-api-key", key1);
    expect(listAll.status).toBe(200);
    expect(listAll.body.data).toHaveLength(1);
    expect(listAll.body.data[0]._id).toBe(ref1._id.toString());

    const byObjId = await request(app)
      .get(`/v1/refunds/${ref1._id}`)
      .set("x-api-key", key1);
    expect(byObjId.status).toBe(200);
    expect(byObjId.body.refund._id).toBe(ref1._id.toString());

    const byProcId = await request(app)
      .get("/v1/refunds/rfnd_rzp_lookup_1")
      .set("x-api-key", key1);
    expect(byProcId.status).toBe(200);
    expect(byProcId.body.refund._id).toBe(ref1._id.toString());

    const byPayment = await request(app)
      .get(`/v1/refunds/payment/${p1._id}`)
      .set("x-api-key", key1);
    expect(byPayment.status).toBe(200);
    expect(byPayment.body.refunds).toHaveLength(1);

    // Merchant 2 cannot read Merchant 1's refund
    const crossGet = await request(app)
      .get(`/v1/refunds/${ref1._id}`)
      .set("x-api-key", key2);
    expect(crossGet.status).toBe(404);
  });
});

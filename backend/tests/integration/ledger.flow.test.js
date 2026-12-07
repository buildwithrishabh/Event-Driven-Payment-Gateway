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
import mongoose from "mongoose";

const { mockRedis } = vi.hoisted(() => ({
  mockRedis: { __impl: null },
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
import {
  recordCredit,
  recordDebit,
  getBalance,
} from "../../src/modules/ledger/ledger.service.js";
import { LedgerEntry } from "../../src/modules/ledger/ledger.model.js";
import { Refund } from "../../src/modules/refunds/refund.model.js";

describe("P0 Integration — Ledger Integrity & Immutability", () => {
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
  });

  it("computes accurate merchant balance across multiple credits and debits and isolates per merchant", async () => {
    const { merchant: m1, apiKey: key1 } = await createTestMerchant();
    const { merchant: m2, apiKey: key2 } = await createTestMerchant();

    const p1 = await createTestPayment(m1._id, {
      amount: 5000,
      status: "SUCCEEDED",
    });
    const p2 = await createTestPayment(m1._id, {
      amount: 3000,
      status: "SUCCEEDED",
    });
    const pOther = await createTestPayment(m2._id, {
      amount: 9999,
      status: "SUCCEEDED",
    });

    const ref1 = await Refund.create({
      merchantId: m1._id,
      paymentId: p1._id,
      processorPaymentId: "pay_1",
      amount: 1200,
      currency: "INR",
      status: "SUCCEEDED",
    });

    await recordCredit({
      merchantId: m1._id,
      paymentId: p1._id,
      amount: 5000,
      currency: "INR",
    });
    await recordCredit({
      merchantId: m1._id,
      paymentId: p2._id,
      amount: 3000,
      currency: "INR",
    });
    await recordDebit({
      merchantId: m1._id,
      paymentId: p1._id,
      refundId: ref1._id,
      amount: 1200,
      currency: "INR",
    });
    await recordCredit({
      merchantId: m2._id,
      paymentId: pOther._id,
      amount: 9999,
      currency: "INR",
    });

    const balRes1 = await request(app)
      .get("/v1/ledger/balance")
      .set("x-api-key", key1);
    expect(balRes1.status).toBe(200);
    expect(balRes1.body.balance).toEqual({
      currency: "INR",
      totalCredits: 8000,
      totalDebits: 1200,
      availableBalance: 6800,
    });

    const entriesRes1 = await request(app)
      .get("/v1/ledger/entries?page=1&limit=2")
      .set("x-api-key", key1);
    expect(entriesRes1.status).toBe(200);
    expect(entriesRes1.body.data).toHaveLength(2);
    expect(entriesRes1.body.pagination).toEqual({
      total: 3,
      page: 1,
      limit: 2,
      totalPages: 2,
    });

    const balRes2 = await request(app)
      .get("/v1/ledger/balance")
      .set("x-api-key", key2);
    expect(balRes2.status).toBe(200);
    expect(balRes2.body.balance.availableBalance).toBe(9999);
  });

  it("enforces idempotency for sequential duplicate recordCredit and recordDebit calls", async () => {
    const { merchant } = await createTestMerchant();
    const payment = await createTestPayment(merchant._id, {
      amount: 2500,
      status: "SUCCEEDED",
    });
    const refund = await Refund.create({
      merchantId: merchant._id,
      paymentId: payment._id,
      processorPaymentId: "pay_dup_1",
      amount: 1000,
      currency: "INR",
      status: "SUCCEEDED",
    });

    const c1 = await recordCredit({
      merchantId: merchant._id,
      paymentId: payment._id,
      amount: 2500,
      currency: "INR",
    });
    const c2 = await recordCredit({
      merchantId: merchant._id,
      paymentId: payment._id,
      amount: 2500,
      currency: "INR",
    });
    expect(c1._id.toString()).toBe(c2._id.toString());

    const d1 = await recordDebit({
      merchantId: merchant._id,
      paymentId: payment._id,
      refundId: refund._id,
      amount: 1000,
      currency: "INR",
    });
    const d2 = await recordDebit({
      merchantId: merchant._id,
      paymentId: payment._id,
      refundId: refund._id,
      amount: 1000,
      currency: "INR",
    });
    expect(d1._id.toString()).toBe(d2._id.toString());

    expect(await LedgerEntry.countDocuments({ paymentId: payment._id })).toBe(
      2,
    );
  });

  it("[REGRESSION] handles concurrent recordCredit calls for the same paymentId idempotently without throwing E11000", async () => {
    const { merchant } = await createTestMerchant();
    const payment = await createTestPayment(merchant._id, {
      amount: 4000,
      status: "SUCCEEDED",
    });

    const results = await Promise.all([
      recordCredit({
        merchantId: merchant._id,
        paymentId: payment._id,
        amount: 4000,
        currency: "INR",
      }),
      recordCredit({
        merchantId: merchant._id,
        paymentId: payment._id,
        amount: 4000,
        currency: "INR",
      }),
    ]);

    expect(results[0]._id.toString()).toBe(results[1]._id.toString());
    expect(
      await LedgerEntry.countDocuments({
        paymentId: payment._id,
        type: "CREDIT",
      }),
    ).toBe(1);
  });

  it("blocks update and delete operations on LedgerEntry via immutability hooks", async () => {
    const { merchant } = await createTestMerchant();
    const payment = await createTestPayment(merchant._id, {
      amount: 1500,
      status: "SUCCEEDED",
    });

    const entry = await recordCredit({
      merchantId: merchant._id,
      paymentId: payment._id,
      amount: 1500,
      currency: "INR",
    });

    await expect(
      LedgerEntry.updateOne({ _id: entry._id }, { $set: { amount: 999999 } }),
    ).rejects.toThrow(/LEDGER_IMMUTABILITY_VIOLATION/);

    await expect(
      LedgerEntry.findOneAndUpdate(
        { _id: entry._id },
        { $set: { amount: 999999 } },
      ),
    ).rejects.toThrow(/LEDGER_IMMUTABILITY_VIOLATION/);

    await expect(LedgerEntry.deleteOne({ _id: entry._id })).rejects.toThrow(
      /LEDGER_IMMUTABILITY_VIOLATION/,
    );

    const bal = await getBalance(merchant._id.toString());
    expect(bal.availableBalance).toBe(1500);
  });

  it("[REGRESSION] should also block findOneAndDelete on LedgerEntry", async () => {
    const { merchant } = await createTestMerchant();
    const payment = await createTestPayment(merchant._id, {
      amount: 1500,
      status: "SUCCEEDED",
    });

    const entry = await recordCredit({
      merchantId: merchant._id,
      paymentId: payment._id,
      amount: 1500,
      currency: "INR",
    });

    await expect(
      LedgerEntry.findOneAndDelete({ _id: entry._id }),
    ).rejects.toThrow(/LEDGER_IMMUTABILITY_VIOLATION/);
  });

  it("requires authentication on GET /v1/ledger/balance and GET /v1/ledger/entries", async () => {
    const balNoAuth = await request(app).get("/v1/ledger/balance");
    expect(balNoAuth.status).toBe(401);

    const entriesNoAuth = await request(app).get("/v1/ledger/entries");
    expect(entriesNoAuth.status).toBe(401);

    // Ensure non-existent ObjectId balance returns 0 cleanly
    const zeroBal = await getBalance(new mongoose.Types.ObjectId().toString());
    expect(zeroBal.availableBalance).toBe(0);
  });
});

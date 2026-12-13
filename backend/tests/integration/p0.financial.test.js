import { vi, describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import request from "supertest";
import { createInMemoryRedis } from "../helpers/inMemoryRedis.js";

const mockRedis = createInMemoryRedis();
const mockPaymentQueue = { add: vi.fn().mockResolvedValue({ id: "job_pay_1" }) };
const mockRefundQueue = { add: vi.fn().mockResolvedValue({ id: "job_ref_1" }) };
const mockWebhookQueue = { add: vi.fn().mockResolvedValue({ id: "job_wh_1" }) };
const mockSettlementQueue = { add: vi.fn().mockResolvedValue({ id: "job_set_1" }) };
const mockEmailQueue = { add: vi.fn().mockResolvedValue({ id: "job_mail_1" }) };

vi.mock("../../src/config/redis.js", () => ({ redisClient: mockRedis }));
vi.mock("../../src/queues/payment.queue.js", () => ({ paymentQueue: mockPaymentQueue }));
vi.mock("../../src/queues/refund.queue.js", () => ({
  REFUND_QUEUE_NAME: "refund-processing-queue",
  refundQueue: mockRefundQueue,
}));
vi.mock("../../src/queues/webhook.queue.js", () => ({ webhookQueue: mockWebhookQueue }));
vi.mock("../../src/queues/settlement.queue.js", () => ({ settlementQueue: mockSettlementQueue }));
vi.mock("../../src/queues/email.queue.js", () => ({ emailQueue: mockEmailQueue }));
vi.mock("../../src/config/logger.js", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

const { startTestMongo, clearTestMongo, stopTestMongo } = await import(
  "../helpers/mongoTestEnv.js"
);
const { createTestApp } = await import("../helpers/createTestApp.js");
const {
  TEST_RAZORPAY_KEY_SECRET,
  createTestMerchant,
  createTestPayment,
  signRazorpayPayment,
} = await import("../helpers/fixtures.js");
const { Merchant } = await import("../../src/modules/merchants/merchant.model.js");
const { Payment } = await import("../../src/modules/payments/payment.model.js");
const { Refund } = await import("../../src/modules/refunds/refund.model.js");
const { LedgerEntry } = await import("../../src/modules/ledger/ledger.model.js");
const { Settlement } = await import("../../src/settlement/settlement.model.js");
const { AdminAuditLog } = await import("../../src/modules/admin/adminAudit.model.js");
const { getBalance } = await import("../../src/modules/ledger/ledger.service.js");

const TEST_ADMIN_KEY = "test_admin_key_p0_12345";

describe("P0 Financial Integrity Regression Suite", () => {
  let app;

  beforeAll(async () => {
    process.env.RAZORPAY_KEY_SECRET = TEST_RAZORPAY_KEY_SECRET;
    process.env.ADMIN_API_KEY = TEST_ADMIN_KEY;
    process.env.JWT_ACCESS_SECRET = "test_jwt_access_secret_p0";
    await startTestMongo();
    app = createTestApp();
  });

  beforeEach(async () => {
    await clearTestMongo();
    mockRedis.clear();
    vi.clearAllMocks();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  /* ------------------------------------------------------------------------ */
  /* 1. Idempotency (missing cases only)                                      */
  /* ------------------------------------------------------------------------ */
  describe("Idempotency — concurrency & Redis failure", () => {
    it("returns 409 Conflict when a concurrent request arrives with the same in-flight Idempotency-Key", async () => {
      const { merchant, apiKey } = await createTestMerchant();

      // Seed an in-flight PROCESSING lock as if Request A is currently running
      await mockRedis.set(
        `idempotency:${merchant._id}:idem_inflight_1`,
        JSON.stringify({ state: "PROCESSING" }),
        "EX",
        120,
      );

      const res = await request(app)
        .post("/v1/payments")
        .set("x-api-key", apiKey)
        .set("Idempotency-Key", "idem_inflight_1")
        .send({
          amount: 2500,
          customerName: "Alice",
          customerEmail: "alice@example.com",
        });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/in-flight/i);
      expect(await Payment.countDocuments({ merchantId: merchant._id })).toBe(0);
    });

    it("fails safely with 5xx when Redis fails during idempotency lock acquisition", async () => {
      const { merchant, apiKey } = await createTestMerchant();
      const spy = vi
        .spyOn(mockRedis, "set")
        .mockRejectedValueOnce(new Error("Redis connection reset"));

      const res = await request(app)
        .post("/v1/payments")
        .set("x-api-key", apiKey)
        .set("Idempotency-Key", "idem_redis_down_1")
        .send({
          amount: 2500,
          customerName: "Alice",
          customerEmail: "alice@example.com",
        });

      spy.mockRestore();

      expect(res.status).toBeGreaterThanOrEqual(500);
      expect(await Payment.countDocuments({ merchantId: merchant._id })).toBe(0);
    });
  });

  /* ------------------------------------------------------------------------ */
  /* 2. Payment State Transitions (missing cases only)                        */
  /* ------------------------------------------------------------------------ */
  describe("Payment state transitions", () => {
    it("transitions CREATED -> SUCCEEDED and records gross credit + platform fee debit atomically", async () => {
      const { merchant, apiKey } = await createTestMerchant();
      const payment = await createTestPayment(merchant._id, {
        status: "CREATED",
        amount: 5000,
        razorpayOrderId: "order_p0_create_1",
      });

      const sig = signRazorpayPayment({
        orderId: "order_p0_create_1",
        paymentId: "pay_p0_create_1",
      });

      const res = await request(app)
        .post("/v1/payments/verify")
        .set("x-api-key", apiKey)
        .send({
          paymentId: payment._id.toString(),
          razorpayOrderId: "order_p0_create_1",
          razorpayPaymentId: "pay_p0_create_1",
          razorpaySignature: sig,
        });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe("SUCCEEDED");

      const entries = await LedgerEntry.find({ paymentId: payment._id }).lean();
      const credit = entries.find((e) => e.category === "PAYMENT_CREDIT");
      const fee = entries.find((e) => e.category === "PLATFORM_FEE");
      expect(credit?.amount).toBe(5000);
      expect(fee?.amount).toBe(100); // default 200 bps = 2%
    });

    it("[REGRESSION] rejects CANCELLED -> SUCCEEDED transition via /v1/payments/verify", async () => {
      const { merchant, apiKey } = await createTestMerchant();
      const payment = await createTestPayment(merchant._id, {
        status: "CANCELLED",
        amount: 5000,
        razorpayOrderId: "order_p0_cancelled_1",
      });

      const sig = signRazorpayPayment({
        orderId: "order_p0_cancelled_1",
        paymentId: "pay_p0_cancelled_1",
      });

      const res = await request(app)
        .post("/v1/payments/verify")
        .set("x-api-key", apiKey)
        .send({
          paymentId: payment._id.toString(),
          razorpayOrderId: "order_p0_cancelled_1",
          razorpayPaymentId: "pay_p0_cancelled_1",
          razorpaySignature: sig,
        });

      expect(res.status).toBeGreaterThanOrEqual(400);
      const reloaded = await Payment.findById(payment._id);
      expect(reloaded.status).toBe("CANCELLED");
      expect(await LedgerEntry.countDocuments({ paymentId: payment._id })).toBe(0);
    });

    it("does not create duplicate ledger entries on duplicate /v1/payments/verify calls", async () => {
      const { merchant, apiKey } = await createTestMerchant();
      const payment = await createTestPayment(merchant._id, {
        status: "PROCESSING",
        amount: 5000,
        razorpayOrderId: "order_p0_dup_1",
      });

      const sig = signRazorpayPayment({
        orderId: "order_p0_dup_1",
        paymentId: "pay_p0_dup_1",
      });
      const body = {
        paymentId: payment._id.toString(),
        razorpayOrderId: "order_p0_dup_1",
        razorpayPaymentId: "pay_p0_dup_1",
        razorpaySignature: sig,
      };

      const res1 = await request(app)
        .post("/v1/payments/verify")
        .set("x-api-key", apiKey)
        .send(body);
      const res2 = await request(app)
        .post("/v1/payments/verify")
        .set("x-api-key", apiKey)
        .send(body);

      expect(res1.status).toBe(200);
      expect(res2.status).toBe(200);
      expect(
        await LedgerEntry.countDocuments({
          paymentId: payment._id,
          category: "PAYMENT_CREDIT",
        }),
      ).toBe(1);
      expect(
        await LedgerEntry.countDocuments({
          paymentId: payment._id,
          category: "PLATFORM_FEE",
        }),
      ).toBe(1);
    });
  });

  /* ------------------------------------------------------------------------ */
  /* 3. Refund Concurrency — Five Full Refunds                                */
  /* ------------------------------------------------------------------------ */
  describe("Refund concurrency — 5 parallel full-refund requests", () => {
    it("allows exactly 1 of 5 simultaneous full-refund requests and never exceeds captured amount", async () => {
      const { merchant, apiKey } = await createTestMerchant();
      const payment = await createTestPayment(merchant._id, {
        status: "SUCCEEDED",
        amount: 2000,
        razorpayPaymentId: "pay_rzp_full_race_1",
      });

      const responses = await Promise.all(
        [1, 2, 3, 4, 5].map((i) =>
          request(app)
            .post("/v1/refunds")
            .set("x-api-key", apiKey)
            .set("Idempotency-Key", `full_race_${i}`)
            .send({ paymentId: payment._id.toString(), amount: 2000 }),
        ),
      );

      const successes = responses.filter((r) => r.status === 202);
      const rejections = responses.filter((r) => r.status >= 400);

      expect(successes).toHaveLength(1);
      expect(rejections).toHaveLength(4);

      const reloaded = await Payment.findById(payment._id);
      expect(reloaded.refundedAmount).toBe(2000);
      expect(reloaded.refundStatus).toBe("FULL");
      expect(await Refund.countDocuments({ paymentId: payment._id })).toBe(1);
    });
  });

  /* ------------------------------------------------------------------------ */
  /* 4. Settlement Concurrency                                                */
  /* ------------------------------------------------------------------------ */
  describe("Settlement concurrency", () => {
    it("allows only 1 of 2 simultaneous settlement requests for the full available balance", async () => {
      const { merchant, apiKey } = await createTestMerchant();
      await Merchant.findByIdAndUpdate(merchant._id, {
        kycStatus: "VERIFIED",
        bankAccount: {
          beneficiaryName: "Test Merchant",
          accountNumber: "123456789012",
          ifsc: "HDFC0001234",
        },
      });

      const payment = await createTestPayment(merchant._id, {
        status: "SUCCEEDED",
        amount: 10000,
      });
      await LedgerEntry.create({
        merchantId: merchant._id,
        paymentId: payment._id,
        type: "CREDIT",
        category: "PAYMENT_CREDIT",
        amount: 10000,
        currency: "INR",
        description: "Captured payment credit",
      });

      const [res1, res2] = await Promise.all([
        request(app)
          .post("/v1/settlements")
          .set("x-api-key", apiKey)
          .send({ amount: 10000 }),
        request(app)
          .post("/v1/settlements")
          .set("x-api-key", apiKey)
          .send({ amount: 10000 }),
      ]);

      const successes = [res1, res2].filter((r) => r.status === 201 || r.status === 200);
      expect(successes).toHaveLength(1);
      expect(await Settlement.countDocuments({ merchantId: merchant._id })).toBe(1);

      const { availableBalance } = await getBalance(merchant._id, "INR");
      expect(availableBalance).toBe(0);
    });
  });

  /* ------------------------------------------------------------------------ */
  /* 5. Admin Settlement Lifecycle & Audit Log                                */
  /* ------------------------------------------------------------------------ */
  describe("Admin settlement approve / fail / reversal / audit log", () => {
    async function seedPendingSettlement(amount = 5000) {
      const { merchant, apiKey } = await createTestMerchant();
      await Merchant.findByIdAndUpdate(merchant._id, {
        kycStatus: "VERIFIED",
        bankAccount: {
          beneficiaryName: "Test Merchant",
          accountNumber: "123456789012",
          ifsc: "HDFC0001234",
        },
      });
      const payment = await createTestPayment(merchant._id, {
        status: "SUCCEEDED",
        amount,
      });
      await LedgerEntry.create({
        merchantId: merchant._id,
        paymentId: payment._id,
        type: "CREDIT",
        category: "PAYMENT_CREDIT",
        amount,
        currency: "INR",
        description: "Seeded payment credit",
      });

      const createRes = await request(app)
        .post("/v1/settlements")
        .set("x-api-key", apiKey)
        .send({ amount });
      expect(createRes.status).toBe(201);
      return { merchant, apiKey, settlement: createRes.body.settlement };
    }

    it("approves a pending settlement, writes AdminAuditLog, and rejects duplicate approve with 409", async () => {
      const { settlement } = await seedPendingSettlement(5000);

      const res1 = await request(app)
        .post(`/v1/admin/settlements/${settlement._id}/approve`)
        .set("x-admin-key", TEST_ADMIN_KEY)
        .send({ processorPayoutId: "UTR_P0_001", reason: "Verified IMPS" });

      expect(res1.status).toBe(200);
      expect(res1.body.settlement.status).toBe("SUCCEEDED");
      expect(res1.body.settlement.processorPayoutId).toBe("UTR_P0_001");

      const logs = await AdminAuditLog.find({ targetId: settlement._id }).lean();
      expect(logs).toHaveLength(1);
      expect(logs[0].action).toBe("SETTLEMENT_APPROVED");

      // Duplicate approve must return 409 and NOT create a second audit log
      const res2 = await request(app)
        .post(`/v1/admin/settlements/${settlement._id}/approve`)
        .set("x-admin-key", TEST_ADMIN_KEY)
        .send({ processorPayoutId: "UTR_P0_002" });

      expect(res2.status).toBe(409);
      expect(await AdminAuditLog.countDocuments({ targetId: settlement._id })).toBe(1);
    });

    it("fails a pending settlement, restores exact available balance via SETTLEMENT_REVERSAL credit, writes AdminAuditLog, and rejects duplicate fail", async () => {
      const { merchant, settlement } = await seedPendingSettlement(5000);

      const beforeFail = await getBalance(merchant._id, "INR");
      expect(beforeFail.availableBalance).toBe(0);

      const res1 = await request(app)
        .post(`/v1/admin/settlements/${settlement._id}/fail`)
        .set("x-admin-key", TEST_ADMIN_KEY)
        .send({ reason: "Beneficiary account closed" });

      expect(res1.status).toBe(200);
      expect(res1.body.settlement.status).toBe("FAILED");

      const afterFail = await getBalance(merchant._id, "INR");
      expect(afterFail.availableBalance).toBe(5000);

      const reversal = await LedgerEntry.findOne({
        settlementId: settlement._id,
        category: "SETTLEMENT_REVERSAL",
        type: "CREDIT",
      }).lean();
      expect(reversal?.amount).toBe(5000);

      const logs = await AdminAuditLog.find({ targetId: settlement._id }).lean();
      expect(logs).toHaveLength(1);
      expect(logs[0].action).toBe("SETTLEMENT_FAILED");

      // Duplicate fail must return 409 and NOT double-credit the merchant
      const res2 = await request(app)
        .post(`/v1/admin/settlements/${settlement._id}/fail`)
        .set("x-admin-key", TEST_ADMIN_KEY)
        .send({ reason: "Retry fail" });

      expect(res2.status).toBe(409);
      const afterDup = await getBalance(merchant._id, "INR");
      expect(afterDup.availableBalance).toBe(5000);
      expect(await AdminAuditLog.countDocuments({ targetId: settlement._id })).toBe(1);
    });
  });
});

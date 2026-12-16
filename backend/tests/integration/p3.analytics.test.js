import { vi, describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import request from "supertest";
import { createInMemoryRedis } from "../helpers/inMemoryRedis.js";

const mockRedis = createInMemoryRedis();
const mockPaymentQueue = { add: vi.fn().mockResolvedValue({ id: "job_p3" }) };
const mockRefundQueue = { add: vi.fn().mockResolvedValue({ id: "job_r3" }) };
const mockWebhookQueue = { add: vi.fn().mockResolvedValue({ id: "job_w3" }) };
const mockSettlementQueue = { add: vi.fn().mockResolvedValue({ id: "job_s3" }) };
const mockEmailQueue = { add: vi.fn().mockResolvedValue({ id: "job_e3" }) };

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
const { createTestMerchant, createTestPayment } = await import("../helpers/fixtures.js");
const { Merchant } = await import("../../src/modules/merchants/merchant.model.js");
const { LedgerEntry } = await import("../../src/modules/ledger/ledger.model.js");
const { Settlement } = await import("../../src/settlement/settlement.model.js");

const TEST_ADMIN_KEY = "test_admin_key_p3";

describe("P3 Analytics, Validation & Boundary Tests", () => {
  let app;

  beforeAll(async () => {
    process.env.ADMIN_API_KEY = TEST_ADMIN_KEY;
    process.env.JWT_ACCESS_SECRET = "test_jwt_access_secret_p3";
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

  describe("GET /v1/ledger/analytics", () => {
    it("returns empty analytics cleanly when merchant has no payments or ledger entries", async () => {
      const { apiKey } = await createTestMerchant();
      const res = await request(app)
        .get("/v1/ledger/analytics?range=30d")
        .set("x-api-key", apiKey);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.paymentStats)).toBe(true);
      expect(res.body.paymentStats).toHaveLength(0);
      expect(Array.isArray(res.body.dailyLedger)).toBe(true);
      expect(res.body.dailyLedger).toHaveLength(0);
    });

    it("supports 7d, 30d, and 90d ranges and falls back invalid range to 30d", async () => {
      const { merchant, apiKey } = await createTestMerchant();
      const payment = await createTestPayment(merchant._id, {
        status: "SUCCEEDED",
        amount: 4000,
      });
      await LedgerEntry.create({
        merchantId: merchant._id,
        paymentId: payment._id,
        type: "CREDIT",
        category: "PAYMENT_CREDIT",
        amount: 4000,
        currency: "INR",
        description: "Captured payment",
      });

      for (const range of ["7d", "30d", "90d"]) {
        const res = await request(app)
          .get(`/v1/ledger/analytics?range=${range}`)
          .set("x-api-key", apiKey);
        expect(res.status).toBe(200);
        expect(res.body.paymentStats.length).toBeGreaterThanOrEqual(1);
      }

      const fallbackRes = await request(app)
        .get("/v1/ledger/analytics?range=invalid_range")
        .set("x-api-key", apiKey);
      expect(fallbackRes.status).toBe(200);
      expect(fallbackRes.body.days === 30 || fallbackRes.body.range === "30d").toBe(true);
    });

    it("groups dailyLedger by category so PLATFORM_FEE is separate from REFUND_DEBIT", async () => {
      const { merchant, apiKey } = await createTestMerchant();
      const payment = await createTestPayment(merchant._id, {
        status: "SUCCEEDED",
        amount: 5500,
      });

      await LedgerEntry.create([
        {
          merchantId: merchant._id,
          paymentId: payment._id,
          type: "CREDIT",
          category: "PAYMENT_CREDIT",
          amount: 5500,
          currency: "INR",
          description: "Captured payment",
        },
        {
          merchantId: merchant._id,
          paymentId: payment._id,
          type: "DEBIT",
          category: "PLATFORM_FEE",
          amount: 10,
          currency: "INR",
          description: "Platform fee for payment",
        },
      ]);

      const res = await request(app)
        .get("/v1/ledger/analytics?range=30d")
        .set("x-api-key", apiKey);

      expect(res.status).toBe(200);
      const creditRow = res.body.dailyLedger.find(
        (r) => r._id.type === "CREDIT" && r._id.category === "PAYMENT_CREDIT",
      );
      const feeRow = res.body.dailyLedger.find(
        (r) => r._id.type === "DEBIT" && r._id.category === "PLATFORM_FEE",
      );
      const refundRow = res.body.dailyLedger.find(
        (r) => r._id.type === "DEBIT" && r._id.category === "REFUND_DEBIT",
      );

      expect(creditRow?.total).toBe(5500);
      expect(feeRow?.total).toBe(10);
      expect(refundRow).toBeUndefined();
    });
  });

  describe("POST /v1/settlements — validation & idempotency boundaries", () => {
    async function seedVerifiedMerchant(balanceAmount = 5000) {
      const { merchant, apiKey } = await createTestMerchant();
      await Merchant.findByIdAndUpdate(merchant._id, {
        kycStatus: "VERIFIED",
        bankAccount: {
          beneficiaryName: "Test Merchant",
          accountNumber: "123456789012",
          ifsc: "HDFC0001234",
        },
      });
      if (balanceAmount > 0) {
        const payment = await createTestPayment(merchant._id, {
          status: "SUCCEEDED",
          amount: balanceAmount,
        });
        await LedgerEntry.create({
          merchantId: merchant._id,
          paymentId: payment._id,
          type: "CREDIT",
          category: "PAYMENT_CREDIT",
          amount: balanceAmount,
          currency: "INR",
          description: "Balance seed",
        });
      }
      return { merchant, apiKey };
    }

    it("rejects unverified KYC merchant with 403", async () => {
      const { apiKey } = await createTestMerchant();
      const res = await request(app)
        .post("/v1/settlements")
        .set("x-api-key", apiKey)
        .send({ amount: 500 });
      expect(res.status).toBe(403);
    });

    it("rejects verified merchant without configured bank account with 400", async () => {
      const { merchant, apiKey } = await createTestMerchant();
      await Merchant.findByIdAndUpdate(merchant._id, { kycStatus: "VERIFIED" });

      const res = await request(app)
        .post("/v1/settlements")
        .set("x-api-key", apiKey)
        .send({ amount: 500 });
      expect(res.status).toBe(400);
    });

    it("rejects amount < 100, negative amount, and amount > availableBalance", async () => {
      const { apiKey } = await seedVerifiedMerchant(5000);

      for (const badAmount of [99, -500, 5001]) {
        const res = await request(app)
          .post("/v1/settlements")
          .set("x-api-key", apiKey)
          .send({ amount: badAmount });
        expect(res.status, `amount=${badAmount}`).toBe(400);
      }
    });

    it("[REGRESSION] prevents duplicate settlements when same Idempotency-Key is sent twice", async () => {
      const { merchant, apiKey } = await seedVerifiedMerchant(5000);

      const res1 = await request(app)
        .post("/v1/settlements")
        .set("x-api-key", apiKey)
        .set("Idempotency-Key", "settle_idem_1")
        .send({ amount: 1000 });
      const res2 = await request(app)
        .post("/v1/settlements")
        .set("x-api-key", apiKey)
        .set("Idempotency-Key", "settle_idem_1")
        .send({ amount: 1000 });

      expect(res1.status).toBe(201);
      expect(res2.headers["x-idempotent-replay"]).toBe("true");
      expect(await Settlement.countDocuments({ merchantId: merchant._id })).toBe(1);
    });
  });

  describe("Pagination boundaries", () => {
    it("clamps page=0 to 1 and limit=999 to 50 on GET /v1/settlements and /v1/admin/merchants", async () => {
      const { apiKey } = await createTestMerchant();

      const settleRes = await request(app)
        .get("/v1/settlements?page=0&limit=999")
        .set("x-api-key", apiKey);
      expect(settleRes.status).toBe(200);
      expect(settleRes.body.pagination.page).toBe(1);
      expect(settleRes.body.pagination.limit).toBeLessThanOrEqual(50);

      const adminRes = await request(app)
        .get("/v1/admin/merchants?page=0&limit=999")
        .set("x-admin-key", TEST_ADMIN_KEY);
      expect(adminRes.status).toBe(200);
      expect(adminRes.body.pagination.page).toBe(1);
      expect(adminRes.body.pagination.limit).toBeLessThanOrEqual(50);
    });
  });
});

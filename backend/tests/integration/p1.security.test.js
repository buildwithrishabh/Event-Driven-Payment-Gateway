import { vi, describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import jwt from "jsonwebtoken";
import request from "supertest";
import { createInMemoryRedis } from "../helpers/inMemoryRedis.js";

const mockRedis = createInMemoryRedis();
const mockPaymentQueue = {
  add: vi.fn().mockResolvedValue({ id: "job_p1" }),
  getJobCounts: vi.fn().mockResolvedValue({ waiting: 1, active: 0, failed: 0, delayed: 0 }),
};
const mockRefundQueue = {
  add: vi.fn().mockResolvedValue({ id: "job_r1" }),
  getJobCounts: vi.fn().mockResolvedValue({ waiting: 0, active: 0, failed: 0, delayed: 0 }),
};
const mockWebhookQueue = {
  add: vi.fn().mockResolvedValue({ id: "job_w1" }),
  getJobCounts: vi.fn().mockResolvedValue({ waiting: 0, active: 0, failed: 0, delayed: 0 }),
};
const mockSettlementQueue = {
  add: vi.fn().mockResolvedValue({ id: "job_s1" }),
  getJobCounts: vi.fn().mockResolvedValue({ waiting: 0, active: 0, failed: 0, delayed: 0 }),
};
const mockEmailQueue = {
  add: vi.fn().mockResolvedValue({ id: "job_e1" }),
  getJobCounts: vi.fn().mockResolvedValue({ waiting: 0, active: 0, failed: 0, delayed: 0 }),
};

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
const { createTestMerchant } = await import("../helpers/fixtures.js");
const { Merchant } = await import("../../src/modules/merchants/merchant.model.js");
const { hashKey } = await import("../../src/modules/merchants/merchant.controller.js");
const { createTokenBucketLimiter } = await import("../../src/middleware/rateLimit.js");

const TEST_ADMIN_KEY = "test_admin_key_p1_secure";
const TEST_JWT_SECRET = "test_jwt_access_secret_p1";

const FAKE_ID = "507f1f77bcf86cd799439011";

const ALL_ADMIN_ROUTES = [
  { method: "get", path: "/v1/admin/merchants" },
  { method: "patch", path: `/v1/admin/merchants/${FAKE_ID}/kyc`, body: { kycStatus: "VERIFIED" } },
  { method: "patch", path: `/v1/admin/merchants/${FAKE_ID}/status`, body: { status: "SUSPENDED" } },
  { method: "patch", path: `/v1/admin/merchants/${FAKE_ID}/commission`, body: { commissionRateBps: 250 } },
  { method: "get", path: "/v1/admin/settlements" },
  { method: "post", path: `/v1/admin/settlements/${FAKE_ID}/approve`, body: {} },
  { method: "post", path: `/v1/admin/settlements/${FAKE_ID}/fail`, body: { reason: "test" } },
  { method: "get", path: "/v1/admin/revenue" },
  { method: "get", path: "/v1/admin/overview" },
  { method: "get", path: "/v1/admin/outbox" },
  { method: "post", path: `/v1/admin/outbox/${FAKE_ID}/retry`, body: {} },
  { method: "get", path: "/v1/admin/queues" },
  { method: "get", path: "/v1/admin/audit-logs" },
];

describe("P1 Security & RBAC Tests", () => {
  let app;

  beforeAll(async () => {
    process.env.ADMIN_API_KEY = TEST_ADMIN_KEY;
    process.env.JWT_ACCESS_SECRET = TEST_JWT_SECRET;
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

  describe("Admin RBAC — all 13 routes", () => {
    it("rejects unauthenticated requests with 401 on all 13 admin routes", async () => {
      for (const route of ALL_ADMIN_ROUTES) {
        const req = request(app)[route.method](route.path);
        if (route.body) req.send(route.body);
        const res = await req;
        expect(res.status, `${route.method.toUpperCase()} ${route.path}`).toBe(401);
      }
    });

    it("rejects invalid x-admin-key with 403 on all 13 admin routes", async () => {
      for (const route of ALL_ADMIN_ROUTES) {
        const req = request(app)[route.method](route.path).set("x-admin-key", "wrong_key");
        if (route.body) req.send(route.body);
        const res = await req;
        expect(res.status, `${route.method.toUpperCase()} ${route.path}`).toBe(403);
      }
    });

    it("rejects standard MERCHANT JWT with 403 on all 13 admin routes", async () => {
      const { merchant } = await createTestMerchant();
      const merchantToken = jwt.sign({ sub: merchant._id.toString() }, TEST_JWT_SECRET, {
        expiresIn: "15m",
      });

      for (const route of ALL_ADMIN_ROUTES) {
        const req = request(app)
          [route.method](route.path)
          .set("Authorization", `Bearer ${merchantToken}`);
        if (route.body) req.send(route.body);
        const res = await req;
        expect(res.status, `${route.method.toUpperCase()} ${route.path}`).toBe(403);
      }
    });

    it("allows valid ADMIN JWT on GET /v1/admin/overview and /v1/admin/queues", async () => {
      const { merchant } = await createTestMerchant();
      await Merchant.findByIdAndUpdate(merchant._id, { role: "ADMIN" });
      const adminToken = jwt.sign({ sub: merchant._id.toString() }, TEST_JWT_SECRET, {
        expiresIn: "15m",
      });

      const overviewRes = await request(app)
        .get("/v1/admin/overview")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(overviewRes.status).toBe(200);

      const queuesRes = await request(app)
        .get("/v1/admin/queues")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(queuesRes.status).toBe(200);
      expect(queuesRes.body).toHaveProperty("payment");
      expect(queuesRes.body).toHaveProperty("settlement");
    });
  });

  describe("Merchant suspension & Redis API key cache invalidation", () => {
    it("immediately invalidates cached API key in Redis when admin suspends merchant", async () => {
      const { merchant, apiKey } = await createTestMerchant();
      const cacheKey = `auth:merchant:${hashKey(apiKey)}`;

      // Warm Redis cache via valid request
      const beforeRes = await request(app).get("/v1/merchants/me").set("x-api-key", apiKey);
      expect(beforeRes.status).toBe(200);
      expect(await mockRedis.get(cacheKey)).not.toBeNull();

      // Suspend via admin endpoint
      const suspendRes = await request(app)
        .patch(`/v1/admin/merchants/${merchant._id}/status`)
        .set("x-admin-key", TEST_ADMIN_KEY)
        .send({ status: "SUSPENDED", reason: "Compliance review" });
      expect(suspendRes.status).toBe(200);
      expect(await mockRedis.get(cacheKey)).toBeNull();

      // Subsequent API key call must be rejected with 401 immediately
      const afterRes = await request(app).get("/v1/merchants/me").set("x-api-key", apiKey);
      expect(afterRes.status).toBe(401);
    });
  });

  describe("Webhook URL SSRF protection", () => {
    it("blocks localhost, loopback, and metadata IP webhook URLs", async () => {
      const { merchant } = await createTestMerchant();
      const token = jwt.sign({ sub: merchant._id.toString() }, TEST_JWT_SECRET, {
        expiresIn: "15m",
      });

      const blockedUrls = [
        "http://localhost:3000/hook",
        "http://127.0.0.1/hook",
        "http://169.254.169.254/latest/meta-data/",
        "ftp://example.com/hook",
      ];

      for (const url of blockedUrls) {
        const res = await request(app)
          .patch("/v1/merchants/webhook")
          .set("Authorization", `Bearer ${token}`)
          .send({ webhookUrl: url });
        expect(res.status, `SSRF URL should be rejected: ${url}`).toBe(400);
      }
    });
  });

  describe("Admin search regex injection / ReDoS protection", () => {
    it("[REGRESSION] handles unescaped regex metacharacters safely on GET /v1/admin/merchants?q=", async () => {
      await createTestMerchant({ name: "Safe Store", email: "safe@example.com" });

      const res = await request(app)
        .get("/v1/admin/merchants")
        .query({ q: "([a-z+" })
        .set("x-admin-key", TEST_ADMIN_KEY);

      // Should treat q as literal string and return 200 with empty matches, not 500 SyntaxError
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
    });
  });

  describe("Rate limiter behavior when Redis is unavailable", () => {
    it("calls next() when failOpen is true and Redis throws", async () => {
      const limiter = createTokenBucketLimiter({ failOpen: true, prefix: "rl:test:" });
      mockRedis.eval = vi.fn().mockRejectedValueOnce(new Error("Redis down"));
      const next = vi.fn();
      const res = {
        setHeader: vi.fn(),
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      };

      await limiter({ ip: "1.2.3.4" }, res, next);
      expect(next).toHaveBeenCalledTimes(1);
    });

    it("returns 503 when failOpen is false and Redis throws", async () => {
      const limiter = createTokenBucketLimiter({ failOpen: false, prefix: "rl:test:" });
      mockRedis.eval = vi.fn().mockRejectedValueOnce(new Error("Redis down"));
      const next = vi.fn();
      const res = {
        setHeader: vi.fn(),
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      };

      await limiter({ ip: "1.2.3.4" }, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(503);
    });
  });
});

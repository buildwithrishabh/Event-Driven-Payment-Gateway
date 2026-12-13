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

const { mockRedis, mockEmailQueue } = vi.hoisted(() => ({
  mockRedis: { __impl: null },
  mockEmailQueue: { add: vi.fn().mockResolvedValue({ id: "email_job_1" }) },
}));

vi.mock("../../src/config/redis.js", async () => {
  const { createInMemoryRedis } = await import("../helpers/inMemoryRedis.js");
  const instance = createInMemoryRedis();
  mockRedis.__impl = instance;
  return { redisClient: instance, default: instance };
});

vi.mock("../../src/queues/email.queue.js", () => ({
  emailQueue: mockEmailQueue,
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
import { createTestMerchant } from "../helpers/fixtures.js";
import { Merchant } from "../../src/modules/merchants/merchant.model.js";
import { hashKey } from "../../src/modules/merchants/merchant.controller.js";

describe("Phase 0 Auth & API Key Lifecycle Integration Flow", () => {
  let app;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET = "test_jwt_access_secret_0123456789abcdef";
    process.env.JWT_REFRESH_SECRET = "test_jwt_refresh_secret_0123456789abcdef";
    process.env.APP_BASE_URL = "http://localhost:5173";
    await startTestMongo();
    app = createTestApp();
  });

  beforeEach(async () => {
    await clearTestMongo();
    mockRedis.__impl.clear();
    vi.clearAllMocks();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  async function registerAndVerifyUser({
    name = "Acme Store",
    email = "owner@acme.test",
    password = "Password123!",
  } = {}) {
    const registerRes = await request(app)
      .post("/v1/auth/register")
      .send({ name, email, password });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.apiKey).toBeUndefined();
    expect(mockEmailQueue.add).toHaveBeenCalledTimes(1);

    const [, jobData] = mockEmailQueue.add.mock.calls[0];
    const token = new URL(jobData.verifyUrl).searchParams.get("token");

    const verifyRes = await request(app)
      .get("/v1/auth/verify-email")
      .query({ token });
    expect(verifyRes.status).toBe(200);

    const loginRes = await request(app)
      .post("/v1/auth/login")
      .send({ email, password });
    expect(loginRes.status).toBe(200);

    return {
      registerRes,
      loginRes,
      accessToken: loginRes.body.accessToken,
      cookies: loginRes.headers["set-cookie"],
    };
  }

  it("Signup creates merchant with apiKeyHash: null and queues verification email", async () => {
    const res = await request(app).post("/v1/auth/register").send({
      name: "Test Merchant",
      email: "signup@example.com",
      password: "Password123!",
    });

    expect(res.status).toBe(201);
    expect(res.body.apiKey).toBeUndefined();
    expect(res.body.merchantId).toBeDefined();

    const merchant = await Merchant.findById(res.body.merchantId).select(
      "+apiKeyHash",
    );
    expect(merchant.apiKeyHash).toBeNull();
    expect(merchant.isEmailVerified).toBe(false);

    expect(mockEmailQueue.add).toHaveBeenCalledWith(
      "send-verification-email",
      expect.objectContaining({
        to: "signup@example.com",
        name: "Test Merchant",
        verifyUrl: expect.stringContaining("/verify-email?token="),
      }),
    );
  });

  it("Unverified accounts cannot log in or authenticate with x-api-key", async () => {
    await request(app).post("/v1/auth/register").send({
      name: "Unverified Co",
      email: "unverified@example.com",
      password: "Password123!",
    });

    const loginRes = await request(app).post("/v1/auth/login").send({
      email: "unverified@example.com",
      password: "Password123!",
    });
    expect(loginRes.status).toBe(403);
    expect(loginRes.body.code).toBe("EMAIL_NOT_VERIFIED");

    const { apiKey } = await createTestMerchant({ isEmailVerified: false });
    const apiRes = await request(app)
      .get("/v1/merchants/me")
      .set("x-api-key", apiKey);
    expect(apiRes.status).toBe(401);
  });

  it("Refresh rotates refresh token and rejects reuse of old cookie", async () => {
    const { cookies } = await registerAndVerifyUser();
    expect(cookies).toBeDefined();

    const refreshRes = await request(app)
      .post("/v1/auth/refresh")
      .set("Cookie", cookies);
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.accessToken).toBeTypeOf("string");

    // Reusing the old refresh cookie after rotation must fail
    const reuseRes = await request(app)
      .post("/v1/auth/refresh")
      .set("Cookie", cookies);
    expect(reuseRes.status).toBe(401);
  });

  it("Verified JWT merchant can generate, use, rotate, and revoke an API key", async () => {
    const { accessToken, loginRes } = await registerAndVerifyUser();
    const merchantId = loginRes.body.merchant.merchantId;

    // 1. Unauthenticated requests to API key endpoints fail
    const unauthGen = await request(app).post("/v1/merchants/api-key");
    expect(unauthGen.status).toBe(401);

    // 2. Generate API key via JWT
    const genRes = await request(app)
      .post("/v1/merchants/api-key")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(genRes.status).toBe(201);
    const firstKey = genRes.body.apiKey;
    expect(firstKey).toMatch(/^key_/);

    // DB stores only SHA-256 hash
    const dbMerchant =
      await Merchant.findById(merchantId).select("+apiKeyHash");
    expect(dbMerchant.apiKeyHash).toBe(hashKey(firstKey));

    // GET /v1/merchants/me never returns raw key or hash
    const meRes = await request(app)
      .get("/v1/merchants/me")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.hasApiKey).toBe(true);
    expect(meRes.body.apiKey).toBeUndefined();
    expect(meRes.body.apiKeyHash).toBeUndefined();

    // 3. Generated x-api-key authenticates server-to-server endpoints
    const balanceRes = await request(app)
      .get("/v1/ledger/balance")
      .set("x-api-key", firstKey);
    expect(balanceRes.status).toBe(200);

    // 4. x-api-key alone cannot rotate or revoke itself (JWT-only)
    const apiKeyRotate = await request(app)
      .post("/v1/merchants/api-key")
      .set("x-api-key", firstKey);
    expect(apiKeyRotate.status).toBe(401);

    // 5. Rotate via JWT immediately invalidates Redis cache for old key
    const rotateRes = await request(app)
      .post("/v1/merchants/api-key")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ password: "Password123!" });
    expect(rotateRes.status).toBe(201);
    const secondKey = rotateRes.body.apiKey;
    expect(secondKey).not.toBe(firstKey);

    const oldKeyRes = await request(app)
      .get("/v1/ledger/balance")
      .set("x-api-key", firstKey);
    expect(oldKeyRes.status).toBe(401);

    const newKeyRes = await request(app)
      .get("/v1/ledger/balance")
      .set("x-api-key", secondKey);
    expect(newKeyRes.status).toBe(200);

    // 6. Revoke via JWT immediately blocks the active key
    const revokeRes = await request(app)
      .delete("/v1/merchants/api-key")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ password: "Password123!" });
    expect(revokeRes.status).toBe(200);

    const revokedKeyRes = await request(app)
      .get("/v1/ledger/balance")
      .set("x-api-key", secondKey);
    expect(revokedKeyRes.status).toBe(401);
  });
});

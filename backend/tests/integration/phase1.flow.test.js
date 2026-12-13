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
import jwt from "jsonwebtoken";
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

vi.mock("../../src/queues/settlement.queue.js", () => ({
  SETTLEMENT_QUEUE_NAME: "settlement-process",
  settlementQueue: { add: vi.fn() },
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
import { recordCredit, getBalance } from "../../src/modules/ledger/ledger.service.js";
import { OutboxEvent } from "../../src/modules/payments/outbox.model.js";
import { reverseSettlementFunds } from "../../src/settlement/settlement.service.js";
import { LedgerEntry } from "../../src/modules/ledger/ledger.model.js";

describe("Phase 1: Bank Account, Settlements & Admin Controls", () => {
  let app;

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET =
      process.env.JWT_ACCESS_SECRET || "test-jwt-secret";
    process.env.ADMIN_API_KEY = "test-admin-secret-key";
    await startTestMongo();
    app = createTestApp();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  beforeEach(async () => {
    await clearTestMongo();
    if (mockRedis.__impl?.clear) {
      mockRedis.__impl.clear();
    }
  });

  function signJwtFor(merchant) {
    return jwt.sign(
      { sub: merchant._id.toString(), email: merchant.email },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: "1h" },
    );
  }

  it("allows a merchant to update bank account via PATCH /v1/merchants/me/bank-account", async () => {
    const { merchant } = await createTestMerchant();
    const token = signJwtFor(merchant);

    const res = await request(app)
      .patch("/v1/merchants/me/bank-account")
      .set("Authorization", `Bearer ${token}`)
      .send({
        beneficiaryName: "Acme Corp",
        accountNumber: "123456789012",
        ifsc: "hdfc0001234",
      });

    expect(res.status).toBe(200);
    expect(res.body.bankAccount).toEqual({
      beneficiaryName: "Acme Corp",
      ifsc: "HDFC0001234",
      accountNumberLast4: "9012",
    });

    // Verify GET /v1/merchants/me exposes kycStatus, commissionRateBps, and masked bankAccount
    const profileRes = await request(app)
      .get("/v1/merchants/me")
      .set("Authorization", `Bearer ${token}`);
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.kycStatus).toBe("PENDING");
    expect(profileRes.body.commissionRateBps).toBe(200);
    expect(profileRes.body.bankAccount).toEqual({
      beneficiaryName: "Acme Corp",
      ifsc: "HDFC0001234",
      accountNumberLast4: "9012",
    });
  });

  it("enforces admin auth and supports KYC approval, suspension (with Redis eviction), and revenue", async () => {
    const { merchant, apiKey } = await createTestMerchant();
    const apiKeyHash = merchant.apiKeyHash;

    // Unauthenticated request rejected
    const unauthRes = await request(app).get("/v1/admin/merchants");
    expect(unauthRes.status).toBe(401);

    // Invalid admin key rejected
    const badKeyRes = await request(app)
      .get("/v1/admin/merchants")
      .set("x-admin-key", "wrong-key");
    expect(badKeyRes.status).toBe(403);

    // Valid admin key lists merchants
    const listRes = await request(app)
      .get("/v1/admin/merchants")
      .set("x-admin-key", process.env.ADMIN_API_KEY);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);

    // Approve KYC
    const kycRes = await request(app)
      .patch(`/v1/admin/merchants/${merchant._id}/kyc`)
      .set("x-admin-key", process.env.ADMIN_API_KEY)
      .send({ kycStatus: "VERIFIED" });
    expect(kycRes.status).toBe(200);
    expect(kycRes.body.merchant.kycStatus).toBe("VERIFIED");

    // Populate Redis auth cache via /v1/merchants/me
    const meBefore = await request(app)
      .get("/v1/merchants/me")
      .set("x-api-key", apiKey);
    expect(meBefore.status).toBe(200);
    expect(await mockRedis.__impl.get(`auth:merchant:${apiKeyHash}`)).toBeTruthy();

    // Suspend merchant -> evicts Redis auth cache immediately
    const suspendRes = await request(app)
      .patch(`/v1/admin/merchants/${merchant._id}/status`)
      .set("x-admin-key", process.env.ADMIN_API_KEY)
      .send({ status: "SUSPENDED" });
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.merchant.status).toBe("SUSPENDED");
    expect(await mockRedis.__impl.get(`auth:merchant:${apiKeyHash}`)).toBeNull();

    // Suspended API key is rejected
    const meAfter = await request(app)
      .get("/v1/merchants/me")
      .set("x-api-key", apiKey);
    expect(meAfter.status).toBe(401);

    // Platform revenue endpoint aggregates PLATFORM_FEE entries
    await LedgerEntry.create({
      merchantId: merchant._id,
      paymentId: new mongoose.Types.ObjectId(),
      type: "DEBIT",
      category: "PLATFORM_FEE",
      amount: 250,
      currency: "INR",
      description: "Platform fee test",
    });

    const revRes = await request(app)
      .get("/v1/admin/revenue")
      .set("x-admin-key", process.env.ADMIN_API_KEY);
    expect(revRes.status).toBe(200);
    expect(revRes.body.totalRevenue).toBe(250);
    expect(revRes.body.feeCount).toBe(1);
  });

  it("handles settlement request, ledger reservation, outbox event, and failure reversal", async () => {
    const { merchant, apiKey } = await createTestMerchant();
    const token = signJwtFor(merchant);

    // Credit merchant ledger balance (50000 paise)
    const payment = await createTestPayment(merchant._id, {
      amount: 50000,
      status: "SUCCEEDED",
    });
    await recordCredit({
      merchantId: merchant._id,
      paymentId: payment._id,
      amount: 50000,
      currency: "INR",
      description: "Payment settled to ledger",
    });

    // Rejects settlement before KYC is VERIFIED
    const preKycRes = await request(app)
      .post("/v1/settlements")
      .set("x-api-key", apiKey)
      .send({ amount: 10000 });
    expect(preKycRes.status).toBe(403);

    // Approve KYC & add bank account
    await request(app)
      .patch(`/v1/admin/merchants/${merchant._id}/kyc`)
      .set("x-admin-key", process.env.ADMIN_API_KEY)
      .send({ kycStatus: "VERIFIED" });

    await request(app)
      .patch("/v1/merchants/me/bank-account")
      .set("Authorization", `Bearer ${token}`)
      .send({
        beneficiaryName: "Acme Corp",
        accountNumber: "123456789012",
        ifsc: "HDFC0001234",
      });

    // Create settlement
    const settleRes = await request(app)
      .post("/v1/settlements")
      .set("x-api-key", apiKey)
      .send({ amount: 10000 });
    expect(settleRes.status).toBe(201);
    expect(settleRes.body.settlement.status).toBe("PENDING");
    expect(settleRes.body.settlement.amount).toBe(10000);

    // Balance reserved immediately
    const balAfterRequest = await getBalance(merchant._id, "INR");
    expect(balAfterRequest.availableBalance).toBe(40000);

    // Outbox event created
    const outbox = await OutboxEvent.findOne({
      aggregateId: settleRes.body.settlement._id,
      eventType: "SETTLEMENT_CREATED",
    });
    expect(outbox).toBeTruthy();

    // List settlements
    const listRes = await request(app)
      .get("/v1/settlements")
      .set("x-api-key", apiKey);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);

    // Failure reversal restores balance
    await reverseSettlementFunds({
      settlementId: settleRes.body.settlement._id,
      status: "FAILED",
      reason: "Bank rejected",
    });
    const balAfterReversal = await getBalance(merchant._id, "INR");
    expect(balAfterReversal.availableBalance).toBe(50000);
  });
});

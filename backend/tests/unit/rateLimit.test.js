import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockEval } = vi.hoisted(() => ({
  mockEval: vi.fn(),
}));

vi.mock("../../src/config/redis.js", () => ({
  redisClient: {
    eval: mockEval,
  },
}));

vi.mock("../../src/config/logger.js", () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

import {
  createTokenBucketLimiter,
  TOKEN_BUCKET_LUA,
} from "../../src/middleware/rateLimit.js";

function createMockRes() {
  const headers = {};
  return {
    headers,
    statusCode: 200,
    body: null,
    setHeader(k, v) {
      headers[k] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

describe("Token Bucket Rate Limiter (Redis + Lua)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows request when bucket has tokens and sets X-RateLimit headers", async () => {
    mockEval.mockResolvedValueOnce([1, 9, 0]);
    const limiter = createTokenBucketLimiter({
      capacity: 10,
      refillRate: 1,
      prefix: "rl:test:",
    });

    const req = { ip: "1.2.3.4", header: () => undefined };
    const res = createMockRes();
    const next = vi.fn();

    await limiter(req, res, next);

    expect(mockEval).toHaveBeenCalledWith(
      TOKEN_BUCKET_LUA,
      1,
      "rl:test:1.2.3.4",
      10,
      1,
      1,
    );
    expect(res.headers["X-RateLimit-Limit"]).toBe("10");
    expect(res.headers["X-RateLimit-Remaining"]).toBe("9");
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("blocks request with 429 and Retry-After when bucket is empty", async () => {
    mockEval.mockResolvedValueOnce([0, 0, 12]);
    const limiter = createTokenBucketLimiter({
      capacity: 10,
      refillRate: 0.5,
      prefix: "rl:auth:",
    });

    const req = { ip: "5.6.7.8", header: () => undefined };
    const res = createMockRes();
    const next = vi.fn();

    await limiter(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(429);
    expect(res.headers["Retry-After"]).toBe("12");
    expect(res.body.retryAfterSeconds).toBe(12);
  });

  it("fails open when Redis errors and failOpen is true", async () => {
    mockEval.mockRejectedValueOnce(new Error("Redis down"));
    const limiter = createTokenBucketLimiter({
      capacity: 10,
      refillRate: 1,
      failOpen: true,
    });

    const req = { ip: "1.2.3.4", header: () => undefined };
    const res = createMockRes();
    const next = vi.fn();

    await limiter(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
  });

  it("fails closed with 503 when Redis errors and failOpen is false", async () => {
    mockEval.mockRejectedValueOnce(new Error("Redis down"));
    const limiter = createTokenBucketLimiter({
      capacity: 10,
      refillRate: 1,
      failOpen: false,
    });

    const req = { ip: "1.2.3.4", header: () => undefined };
    const res = createMockRes();
    const next = vi.fn();

    await limiter(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(503);
  });
});

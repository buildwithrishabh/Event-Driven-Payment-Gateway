/**
 * Thin, dependency-free client for the Event-Driven Payment Gateway API.
 *
 * IMPORTANT
 * ---------
 * Only endpoints that exist in the backend are implemented here. Every
 * function below maps to a real route; preview-only routes are listed in the
 * API reference and are never called by the merchant console.
 *
 * Implemented backend routes:
 *   GET  /health                        -> health()
 *   POST /v1/auth/register              -> register()
 *   GET  /v1/auth/verify-email          -> verifyEmail()
 *   POST /v1/auth/login                 -> login()
 *   POST /v1/auth/refresh               -> refreshSession()
 *   POST /v1/auth/logout                -> logoutSession()
 *   GET  /v1/merchants/me               -> getProfile()
 *   POST /v1/merchants/api-key          -> generateApiKey()
 *   DELETE /v1/merchants/api-key        -> revokeApiKey()
 *   POST /v1/payments                   -> createPayment()
 *   GET  /v1/payments                   -> getPayments()
 *   GET  /v1/payments/:id               -> getPayment()
 *   GET  /v1/ledger/balance             -> getBalance()
 *   GET  /v1/ledger/entries             -> getLedgerEntries()
 *   POST /v1/webhooks/razorpay          -> (server-to-server only, not called by the UI)
 */

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:3000"
).replace(/\/+$/, "");

let tokenRefreshHandler = null;
let pendingRefreshPromise = null;

/** Register a callback to keep AuthContext in sync when request() refreshes an expired JWT. */
export function setTokenRefreshHandler(handler) {
  tokenRefreshHandler = handler;
}

async function refreshAccessTokenSingleFlight() {
  if (!pendingRefreshPromise) {
    pendingRefreshPromise = request("/v1/auth/refresh", { method: "POST" })
      .then(({ data }) => {
        const nextToken = data?.accessToken || "";
        tokenRefreshHandler?.(nextToken || null);
        return nextToken;
      })
      .catch((err) => {
        tokenRefreshHandler?.(null);
        throw err;
      })
      .finally(() => {
        pendingRefreshPromise = null;
      });
  }
  return pendingRefreshPromise;
}

/** Error type that preserves the HTTP status and the backend `{ error }` message. */
export class ApiError extends Error {
  constructor(message, { status = 0, payload = null, isNetworkError = false } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
    this.isNetworkError = isNetworkError;
  }
}

/**
 * Core fetch wrapper.
 * @param {string} path - Path beginning with "/" (include the /v1 prefix where required).
 * @param {object} [options]
 * @param {string} [options.method] - HTTP method, defaults to GET.
 * @param {object} [options.body] - JSON-serializable request body.
 * @param {object} [options.headers] - Extra headers.
 * @param {string} [options.accessToken] - When provided, sent as Authorization: Bearer <token>.
 * @param {string} [options.apiKey] - When provided, sent as the x-api-key header.
 * @param {string} [options.idempotencyKey] - When provided, sent as Idempotency-Key.
 */
export async function request(path, options = {}) {
  const {
    method = "GET",
    body,
    headers = {},
    accessToken,
    apiKey,
    idempotencyKey,
    timeoutMs = 15000,
    signal: externalSignal,
  } = options;

  const finalHeaders = { Accept: "application/json", ...headers };
  if (body !== undefined) finalHeaders["Content-Type"] = "application/json";
  if (accessToken) finalHeaders.Authorization = `Bearer ${accessToken}`;
  if (apiKey) finalHeaders["x-api-key"] = apiKey;
  if (idempotencyKey) finalHeaders["Idempotency-Key"] = idempotencyKey;

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      if (timeoutId) clearTimeout(timeoutId);
      throw new ApiError("Request cancelled.", { isNetworkError: true });
    }
    externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: finalHeaders,
      credentials: "include",
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      throw new ApiError(
        "Request timed out while waiting for the gateway API.",
        { isNetworkError: true },
      );
    }
    if (err?.name === "AbortError") {
      throw new ApiError("Request cancelled.", { isNetworkError: true });
    }
    throw new ApiError(
      "Cannot reach the gateway API. Is the backend running and is VITE_API_BASE_URL correct?",
      { isNetworkError: true },
    );
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
    if (externalSignal) externalSignal.removeEventListener("abort", onExternalAbort);
  }

  // Some responses (rare) may be empty; parse defensively.
  let payload = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

    if (!response.ok) {
    let message =
      (payload && typeof payload === "object" && payload.error) ||
      (typeof payload === "string" && payload) ||
      `Request failed with status ${response.status}`;

    if (response.status === 429) {
      const retrySec =
        payload?.retryAfterSeconds ||
        Number(response.headers.get("Retry-After")) ||
        null;
      message = retrySec
        ? `Too many requests. Please wait ${retrySec}s and try again.`
        : "Too many requests. Please wait a moment and try again.";
    }

    const isExpiredToken =
      response.status === 401 &&
      Boolean(accessToken) &&
      !options._retried &&
      path !== "/v1/auth/refresh" &&
      path !== "/v1/auth/login" &&
      /token/i.test(message);

    if (isExpiredToken) {
      try {
        const nextToken = await refreshAccessTokenSingleFlight();
        if (nextToken) {
          return request(path, { ...options, accessToken: nextToken, _retried: true });
        }
      } catch {
        // Fall through and throw the original 401 ApiError
      }
    }

    throw new ApiError(message, { status: response.status, payload });
  }

  return {
    data: payload,
    idempotentReplay:
      response.headers.get("x-idempotent-replay") === "true" || false,
  };
}

/* -------------------------------------------------------------------------- */
/* Real endpoints (all currently implemented in the backend)                   */
/* -------------------------------------------------------------------------- */

/** GET /health — liveness probe (unprefixed). */
export function health() {
  return request("/health");
}

/* -------------------------------------------------------------------------- */
/* Auth & API Key Management                                                  */
/* -------------------------------------------------------------------------- */

/**
 * POST /v1/auth/register — create merchant account and send verification email.
 * @param {{ name: string, email: string, password: string, webhookUrl?: string }} payload
 */
export function register(payload) {
  return request("/v1/auth/register", { method: "POST", body: payload });
}

/** GET /v1/auth/verify-email?token=... — verify merchant email address. */
export function verifyEmail(token) {
  return request(`/v1/auth/verify-email?token=${encodeURIComponent(token)}`);
}

/**
 * POST /v1/auth/login — sign in with email + password; sets HttpOnly refresh cookie.
 * @param {{ email: string, password: string }} payload
 */
export function login(payload) {
  return request("/v1/auth/login", { method: "POST", body: payload });
}

/** POST /v1/auth/refresh — exchange HttpOnly refresh cookie for a fresh accessToken. */
export function refreshSession() {
  return request("/v1/auth/refresh", { method: "POST" });
}

/** POST /v1/auth/logout — revoke refresh token and clear cookie. */
export function logoutSession() {
  return request("/v1/auth/logout", { method: "POST" });
}

/** GET /v1/merchants/me — current merchant profile (JWT or x-api-key). */
export function getProfile(accessToken) {
  return request("/v1/merchants/me", { accessToken });
}

/** PATCH /v1/merchants/webhook — set, update, or clear merchant outbound webhook URL (JWT only). */
export function updateWebhookUrl(accessToken, webhookUrl) {
  return request("/v1/merchants/webhook", {
    method: "PATCH",
    accessToken,
    body: { webhookUrl: webhookUrl ?? "" },
  });
}

/** POST /v1/merchants/webhook/secret/rotate — rotate outbound webhook signing secret (JWT + password). */
export function rotateWebhookSecret(accessToken, password) {
  return request("/v1/merchants/webhook/secret/rotate", {
    method: "POST",
    accessToken,
    body: { password },
  });
}

/** POST /v1/merchants/api-key — generate or rotate server API key (JWT only). */
export function generateApiKey(accessToken, password) {
  return request("/v1/merchants/api-key", {
    method: "POST",
    accessToken,
    ...(password ? { body: { password } } : {}),
  });
}

/** DELETE /v1/merchants/api-key — revoke active server API key (JWT only). */
export function revokeApiKey(accessToken, password) {
  return request("/v1/merchants/api-key", {
    method: "DELETE",
    accessToken,
    body: { password },
  });
}

/**
 * POST /v1/payments — create a payment (requires auth + Idempotency-Key).
 * @param {{ amount: number, currency?: string, customerName: string, customerEmail: string, customerPhone?: string }} payload
 */
export function createPayment(payload, accessToken, idempotencyKey) {
  return request("/v1/payments", {
    method: "POST",
    body: payload,
    accessToken,
    idempotencyKey,
  });
}

/** GET /v1/payments/:id — fetch a single payment by its Mongo ObjectId. */
export function getPayment(id, accessToken) {
  return request(`/v1/payments/${encodeURIComponent(id)}`, { accessToken });
}

/**
 * GET /v1/payments — list payments for the authenticated merchant.
 * @param {string} accessToken
 * @param {{ status?: string, search?: string, page?: number, limit?: number }} [params]
 */
export function getPayments(accessToken, params = {}) {
  const queryParams = new URLSearchParams();
  if (params.status) queryParams.set("status", params.status);
  if (params.search) queryParams.set("search", params.search);
  if (params.page) queryParams.set("page", String(params.page));
  if (params.limit) queryParams.set("limit", String(params.limit));
  const query = queryParams.toString() ? `?${queryParams.toString()}` : "";
  return request(`/v1/payments${query}`, { accessToken });
}

/** GET /v1/ledger/balance — aggregated merchant balance for the first currency group. */
export function getBalance(accessToken) {
  return request("/v1/ledger/balance", { accessToken });
}

/**
 * GET /v1/ledger/entries — list double-entry journal records.
 * @param {string} accessToken
 * @param {{ page?: number, limit?: number, paymentId?: string, type?: string, category?: string, startDate?: string, endDate?: string, search?: string }} [params]
 */
export function getLedgerEntries(accessToken, params = {}) {
  const queryParams = new URLSearchParams();
  if (params.page) queryParams.set("page", String(params.page));
  if (params.limit) queryParams.set("limit", String(params.limit));
  if (params.paymentId) queryParams.set("paymentId", params.paymentId);
  if (params.type) queryParams.set("type", params.type);
  if (params.category) queryParams.set("category", params.category);
  if (params.startDate) queryParams.set("startDate", params.startDate);
  if (params.endDate) queryParams.set("endDate", params.endDate);
  if (params.search) queryParams.set("search", params.search);
  const query = queryParams.toString() ? `?${queryParams.toString()}` : "";
  return request(`/v1/ledger/entries${query}`, { accessToken });
}

/* -------------------------------------------------------------------------- */
/* Refund endpoints                                                           */
/* -------------------------------------------------------------------------- */

/**
 * POST /v1/refunds — initiate a refund (requires auth + Idempotency-Key).
 * @param {{ paymentId: string, amount?: number, reason?: string }} payload
 * @param {string} accessToken
 * @param {string} idempotencyKey
 */
export function createRefund(payload, accessToken, idempotencyKey) {
  return request("/v1/refunds", {
    method: "POST",
    body: payload,
    accessToken,
    idempotencyKey,
  });
}

/**
 * GET /v1/refunds/:id — fetch a single refund by ID for the authenticated merchant.
 * @param {string} id
 * @param {string} accessToken
 */
export function getRefund(id, accessToken) {
  return request(`/v1/refunds/${encodeURIComponent(id)}`, { accessToken });
}

/**
 * GET /v1/refunds/payment/:paymentId — fetch all refunds for a specific payment.
 * @param {string} paymentId
 * @param {string} accessToken
 */
export function getPaymentRefunds(paymentId, accessToken) {
  return request(`/v1/refunds/payment/${encodeURIComponent(paymentId)}`, { accessToken });
}

/**
 * GET /v1/refunds — list all refunds for the authenticated merchant.
 * @param {string} accessToken
 * @param {{ status?: string, search?: string, page?: number, limit?: number }} [params]
 */
export function getRefunds(accessToken, params = {}) {
  const queryParams = new URLSearchParams();
  if (params.status) queryParams.set("status", params.status);
  if (params.search) queryParams.set("search", params.search);
  if (params.page) queryParams.set("page", String(params.page));
  if (params.limit) queryParams.set("limit", String(params.limit));
  const query = queryParams.toString() ? `?${queryParams.toString()}` : "";
  return request(`/v1/refunds${query}`, { accessToken });
}

export function getAnalytics(accessToken, range = "30d") {
  return request(`/v1/ledger/analytics?range=${encodeURIComponent(range)}`, { accessToken });
}

/* -------------------------------------------------------------------------- */
/* Bank Account & Settlements                                                 */
/* -------------------------------------------------------------------------- */

/**
 * PATCH /v1/merchants/me/bank-account — update settlement bank details (JWT only).
 * @param {string} accessToken
 * @param {{ beneficiaryName: string, accountNumber: string, ifsc: string }} payload
 */
export function updateBankAccount(accessToken, payload) {
  return request("/v1/merchants/me/bank-account", {
    method: "PATCH",
    accessToken,
    body: payload,
  });
}

/**
 * GET /v1/settlements — list merchant settlements.
 * @param {string} accessToken
 * @param {{ page?: number, limit?: number }} [params]
 */
export function getSettlements(accessToken, params = {}) {
  const queryParams = new URLSearchParams();
  if (params.page) queryParams.set("page", String(params.page));
  if (params.limit) queryParams.set("limit", String(params.limit));
  const query = queryParams.toString() ? `?${queryParams.toString()}` : "";
  return request(`/v1/settlements${query}`, { accessToken });
}

/**
 * POST /v1/settlements — request a payout from available balance.
 * @param {string} accessToken
 * @param {{ amount?: number }} [payload]
 * @param {string} [idempotencyKey]
 */
export function requestSettlement(accessToken, payload = {}, idempotencyKey) {
  return request("/v1/settlements", {
    method: "POST",
    accessToken,
    body: payload,
    idempotencyKey,
  });
}

/* -------------------------------------------------------------------------- */
/* Public Checkout Session Endpoints (Customer-Facing / No API Key required)  */
/* -------------------------------------------------------------------------- */

/**
 * GET /v1/checkout/:id — fetch public checkout session data
 * @param {string} id
 */
export async function getCheckoutSession(id) {
  try {
    return await request(`/v1/checkout/${encodeURIComponent(id)}`);
  } catch (err) {
    // Fallback if mounted at /checkout/:id
    if (err.status === 404) {
      try {
        return await request(`/checkout/${encodeURIComponent(id)}`);
      } catch {
        throw err;
      }
    }
    throw err;
  }
}

/**
 * POST /v1/checkout/verify — verify Razorpay checkout signature
 * @param {{ paymentId: string, razorpayOrderId: string, razorpayPaymentId: string, razorpaySignature: string }} payload
 */
export async function verifyCheckoutPayment(payload) {
  try {
    return await request("/v1/checkout/verify", {
      method: "POST",
      body: payload,
    });
  } catch (err) {
    if (err.status === 404) {
      return await request("/checkout/verify", {
        method: "POST",
        body: payload,
      });
    }
    throw err;
  }
}


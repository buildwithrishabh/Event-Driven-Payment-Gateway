import { request } from "./api.js";

function buildQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      qs.set(key, String(value));
    }
  });
  const str = qs.toString();
  return str ? `?${str}` : "";
}

/* -------------------------------------------------------------------------- */
/* Platform Overview                                                           */
/* -------------------------------------------------------------------------- */
export function getAdminOverview(accessToken) {
  return request("/v1/admin/overview", { accessToken });
}

/* -------------------------------------------------------------------------- */
/* Merchants, KYC, Status & Commission                                         */
/* -------------------------------------------------------------------------- */
export function getAdminMerchants(accessToken, params = {}) {
  return request(`/v1/admin/merchants${buildQuery(params)}`, { accessToken });
}

export function updateAdminMerchantKyc(accessToken, merchantId, payload) {
  return request(`/v1/admin/merchants/${encodeURIComponent(merchantId)}/kyc`, {
    method: "PATCH",
    accessToken,
    body: payload,
  });
}

export function updateAdminMerchantStatus(accessToken, merchantId, payload) {
  return request(`/v1/admin/merchants/${encodeURIComponent(merchantId)}/status`, {
    method: "PATCH",
    accessToken,
    body: payload,
  });
}

export function updateAdminMerchantCommission(accessToken, merchantId, payload) {
  return request(`/v1/admin/merchants/${encodeURIComponent(merchantId)}/commission`, {
    method: "PATCH",
    accessToken,
    body: payload,
  });
}

/* -------------------------------------------------------------------------- */
/* Settlements & Payout Approvals                                              */
/* -------------------------------------------------------------------------- */
export function getAdminSettlements(accessToken, params = {}) {
  return request(`/v1/admin/settlements${buildQuery(params)}`, { accessToken });
}

export function approveAdminSettlement(accessToken, settlementId, payload = {}) {
  return request(`/v1/admin/settlements/${encodeURIComponent(settlementId)}/approve`, {
    method: "POST",
    accessToken,
    body: payload,
  });
}

export function failAdminSettlement(accessToken, settlementId, payload = {}) {
  return request(`/v1/admin/settlements/${encodeURIComponent(settlementId)}/fail`, {
    method: "POST",
    accessToken,
    body: payload,
  });
}

/* -------------------------------------------------------------------------- */
/* Platform Ops: Outbox, Queues & Audit Logs                                   */
/* -------------------------------------------------------------------------- */
export function getAdminOutbox(accessToken, params = {}) {
  return request(`/v1/admin/outbox${buildQuery(params)}`, { accessToken });
}

export function retryAdminOutboxEvent(accessToken, eventId) {
  return request(`/v1/admin/outbox/${encodeURIComponent(eventId)}/retry`, {
    method: "POST",
    accessToken,
  });
}

export function getAdminQueues(accessToken) {
  return request("/v1/admin/queues", { accessToken });
}

export function getAdminAuditLogs(accessToken, params = {}) {
  return request(`/v1/admin/audit-logs${buildQuery(params)}`, { accessToken });
}

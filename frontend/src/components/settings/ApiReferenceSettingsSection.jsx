import { useMemo, useState } from "react";
import { Lock, Search } from "lucide-react";
import { API_BASE_URL } from "../../lib/api.js";
import { IMPLEMENTED_ENDPOINTS, PLANNED_ENDPOINTS } from "../../lib/constants.js";
import CopyButton from "../ui/CopyButton.jsx";

const METHODS = {
  GET: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-[#38BDF8]",
  POST: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#34D399]",
  PATCH: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-[#FBBF24]",
  DELETE: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-[#FB7185]",
};

const RESPONSE_EXAMPLES = {
  "GET /health": `{
  "status": "OK",
  "service": { "api": "UP", "redis": "OK", "mongodb": "OK" }
}`,
  "POST /v1/auth/register": `{
  "message": "Registration successful. Please check your email to verify your account."
}`,
  "POST /v1/auth/login": `{
  "accessToken": "<JWT_ACCESS_TOKEN>",
  "merchant": { "merchantId": "67114a...", "email": "ops@kaveri.in", "role": "MERCHANT" }
}`,
  "GET /v1/merchants/me": `{
  "merchant": {
    "_id": "67114a...",
    "name": "Kaveri Specialty Coffee",
    "email": "ops@kaveri.in",
    "status": "ACTIVE"
  }
}`,
  "POST /v1/payments": `{
  "paymentId": "67114686...",
  "razorpayOrderId": "order_Q9mK4xLp29v",
  "status": "CREATED",
  "amount": 2500,
  "currency": "INR"
}`,
  "POST /v1/payments/verify": `{
  "success": true,
  "status": "SUCCEEDED"
}`,
  "GET /v1/payments": `{
  "data": [ ... ],
  "pagination": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 }
}`,
  "GET /v1/payments/:id": `{
  "_id": "67114686...",
  "amount": 2500,
  "currency": "INR",
  "status": "SUCCEEDED",
  "refundedAmount": 0
}`,
  "GET /v1/ledger/balance": `{
  "currency": "INR",
  "availableBalance": 344900,
  "totalCredits": 394900,
  "totalDebits": 50000
}`,
  "GET /v1/ledger/entries": `{
  "data": [
    { "_id": "6711...", "type": "CREDIT", "category": "PAYMENT_CREDIT", "amount": 249900, "currency": "INR" }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 12, "totalPages": 1 }
}`,
  "GET /v1/ledger/analytics": `{
  "days": 30,
  "paymentStats": [ ... ],
  "dailyLedger": [ ... ]
}`,
  "POST /v1/settlements": `{
  "settlement": {
    "_id": "67118c...",
    "amount": 10000,
    "currency": "INR",
    "status": "PENDING"
  }
}`,
  "GET /v1/settlements": `{
  "data": [ ... ],
  "pagination": { "page": 1, "limit": 20, "total": 3, "totalPages": 1 }
}`,
  "POST /v1/refunds": `{
  "refundId": "67115b...",
  "paymentId": "67114686...",
  "amount": 1000,
  "status": "PENDING"
}`,
  "GET /v1/refunds/:id": `{
  "_id": "67115b...",
  "paymentId": "67114686...",
  "amount": 1000,
  "status": "SUCCEEDED"
}`,
  "GET /v1/refunds/payment/:paymentId": `{
  "data": [
    { "_id": "67115b...", "amount": 1000, "status": "SUCCEEDED" }
  ]
}`,
  "GET /v1/refunds": `{
  "data": [ ... ],
  "pagination": { "page": 1, "limit": 20, "total": 4, "totalPages": 1 }
}`,
  "POST /v1/webhooks/razorpay": `{
  "received": true
}`,
};

function categorizeEndpoint(path) {
  if (path.includes("/auth")) return "Auth";
  if (path.includes("/payments")) return "Payments";
  if (path.includes("/refunds")) return "Refunds";
  if (path.includes("/settlements")) return "Settlements";
  if (path.includes("/ledger")) return "Ledger";
  if (path.includes("/webhooks")) return "Webhooks";
  return "System & Merchant";
}

function MethodBadge({ method }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide ${
        METHODS[method] || "border-fin-border bg-fin-inset text-fin-secondary"
      }`}
    >
      {method}
    </span>
  );
}

export default function ApiReferenceSettingsSection() {
  const [query, setQuery] = useState("");
  const [selectedKey, setSelectedKey] = useState(() => {
    const first = IMPLEMENTED_ENDPOINTS[3] || IMPLEMENTED_ENDPOINTS[0];
    return `${first.method} ${first.path}`;
  });

  const planned = Object.values(PLANNED_ENDPOINTS);

  const filteredEndpoints = useMemo(() => {
    const q = query.trim().toLowerCase();
    return IMPLEMENTED_ENDPOINTS.filter(
      (e) =>
        !q ||
        e.path.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.method.toLowerCase().includes(q) ||
        categorizeEndpoint(e.path).toLowerCase().includes(q),
    );
  }, [query]);

  const activeEndpoint = useMemo(() => {
    return (
      filteredEndpoints.find((e) => `${e.method} ${e.path}` === selectedKey) ||
      filteredEndpoints[0] ||
      null
    );
  }, [filteredEndpoints, selectedKey]);

  const activeKey = activeEndpoint ? `${activeEndpoint.method} ${activeEndpoint.path}` : "";
  const activeResponse = RESPONSE_EXAMPLES[activeKey];

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-[#A855F7]/20 bg-[#A855F7]/[0.05] px-4 py-3 text-xs text-fin-secondary">
        <span className="font-semibold text-fin-primary">For developers:</span> Use these endpoints
        and examples to connect your website or backend server to ClearLedger. If you only use the
        dashboard to create payment links and refunds, you can skip this section.
      </div>

      {/* Overview & Base URL */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-fin-border pb-4">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-fin-muted">
              Gateway Base URL (v1)
            </p>
          </div>
          <code className="block break-all font-mono text-sm font-semibold text-fin-primary">
            {API_BASE_URL}
          </code>
        </div>
        <CopyButton value={API_BASE_URL} label="Copy Base URL" />
      </div>

      {/* Authentication, Idempotency & Error Codes Strip */}
      <div className="grid gap-3 sm:grid-cols-3 text-xs">
        <div className="rounded-lg border border-fin-border bg-fin-inset p-3.5 space-y-1">
          <p className="font-semibold text-fin-primary">Authentication</p>
          <p className="text-fin-secondary leading-relaxed">
            Pass <code className="font-mono text-[#A855F7]">x-api-key</code> on server calls. All
            amounts are integer minor units (paise).
          </p>
        </div>
        <div className="rounded-lg border border-fin-border bg-fin-inset p-3.5 space-y-1">
          <p className="font-semibold text-fin-primary">Idempotency</p>
          <p className="text-fin-secondary leading-relaxed">
            Send <code className="font-mono text-[#A855F7]">Idempotency-Key</code> on{" "}
            <code className="font-mono text-fin-primary">POST /v1/payments</code> and{" "}
            <code className="font-mono text-fin-primary">POST /v1/refunds</code>.
          </p>
        </div>
        <div className="rounded-lg border border-fin-border bg-fin-inset p-3.5 space-y-1">
          <p className="font-semibold text-fin-primary">Error codes</p>
          <p className="text-fin-secondary leading-relaxed">
            <code className="font-mono text-fin-primary">400</code> validation,{" "}
            <code className="font-mono text-fin-primary">401</code> invalid key,{" "}
            <code className="font-mono text-fin-primary">409</code> idempotency conflict.
          </p>
        </div>
      </div>

      {/* Master-Detail Endpoint Explorer */}
      <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        {/* Left: Compact Endpoint Navigation */}
        <div className="space-y-2.5 min-w-0">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fin-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter endpoints..."
              aria-label="Filter API endpoints"
              className="input min-h-[38px] py-1.5 pl-8 text-xs"
            />
          </div>

          <div
            className="max-h-[420px] overflow-y-auto rounded-lg border border-fin-border bg-fin-inset divide-y divide-fin-border"
            role="listbox"
            aria-label="API endpoints"
          >
            {filteredEndpoints.length ? (
              filteredEndpoints.map((ep) => {
                const key = `${ep.method} ${ep.path}`;
                const isSelected = key === activeKey;
                return (
                  <button
                    key={key}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => setSelectedKey(key)}
                    className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors ${
                      isSelected
                        ? "bg-fin-navActive border-l-2 border-l-[#A855F7]"
                        : "border-l-2 border-l-transparent hover:bg-fin-navActive/40"
                    }`}
                  >
                    <MethodBadge method={ep.method} />
                    <div className="min-w-0 flex-1">
                      <code className="block truncate font-mono text-xs text-fin-primary">
                        {ep.path}
                      </code>
                      <span className="block text-[10px] text-fin-muted">
                        {categorizeEndpoint(ep.path)}
                      </span>
                    </div>
                  </button>
                );
              })
            ) : (
              <p className="p-4 text-center text-xs text-fin-muted">
                No endpoints match &ldquo;{query}&rdquo;
              </p>
            )}
          </div>
        </div>

        {/* Right: Selected Endpoint Documentation */}
        {activeEndpoint ? (
          <div className="min-w-0 space-y-4 rounded-lg border border-fin-border bg-fin-inset p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-fin-border pb-3">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <MethodBadge method={activeEndpoint.method} />
                <code className="break-all font-mono text-sm font-semibold text-fin-primary">
                  {activeEndpoint.path}
                </code>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded border border-fin-border bg-fin-card px-2 py-0.5 font-mono text-[11px] text-fin-secondary">
                <Lock className="h-3 w-3 text-fin-muted" />
                {activeEndpoint.auth}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-fin-secondary">{activeEndpoint.summary}</p>

            {/* Request Example */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-wider text-fin-muted">
                  Request Example
                </span>
                <CopyButton
                  value={activeEndpoint.sample}
                  showLabel={false}
                  label="Copy request sample"
                />
              </div>
              <pre className="overflow-x-auto rounded-lg border border-fin-border bg-fin-canvas p-3.5 font-mono text-xs leading-relaxed text-fin-secondary">
                <code>{activeEndpoint.sample}</code>
              </pre>
            </div>

            {/* Response Example */}
            {activeResponse && (
              <div className="space-y-1.5">
                <span className="block font-mono text-[11px] uppercase tracking-wider text-fin-muted">
                  Sample Response (200 / 201)
                </span>
                <pre className="overflow-x-auto rounded-lg border border-fin-border bg-fin-canvas p-3.5 font-mono text-xs leading-relaxed text-[#34D399]">
                  <code>{activeResponse}</code>
                </pre>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-fin-border bg-fin-inset p-8 text-center text-xs text-fin-muted">
            Select an endpoint to view its request and response documentation.
          </div>
        )}
      </div>

      {/* Planned Endpoints (Progressive Disclosure) */}
      <details className="group rounded-lg border border-fin-border bg-fin-inset p-3.5 transition-colors">
        <summary className="flex cursor-pointer items-center justify-between text-xs font-semibold text-fin-primary select-none">
          <span>Roadmap &amp; Planned Endpoints ({planned.length})</span>
          <span className="text-fin-muted transition group-open:rotate-180">▾</span>
        </summary>
        <ul className="mt-3 divide-y divide-fin-border text-xs">
          {planned.map((endpoint) => (
            <li
              key={`${endpoint.method}-${endpoint.path}`}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5"
            >
              <div className="flex items-center gap-2.5">
                <MethodBadge method={endpoint.method} />
                <code className="font-mono text-xs font-medium text-fin-primary">
                  {endpoint.path}
                </code>
              </div>
              <span className="text-xs text-fin-secondary">{endpoint.purpose}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

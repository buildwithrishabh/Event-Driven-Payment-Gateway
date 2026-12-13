/**
 * Shared UI constants + a single source of truth for status colouring and
 * the "not implemented yet" endpoints referenced across the app.
 */

/* -------------------------------------------------------------------------- */
/* Payment statuses (mirrors backend enum)                                     */
/* -------------------------------------------------------------------------- */
export const PAYMENT_STATUS = {
  CREATED: "CREATED",
  PROCESSING: "PROCESSING",
  SUCCEEDED: "SUCCEEDED",
  FAILED: "FAILED",
  CANCELLED: "CANCELLED",
};

export const PAYMENT_STATUS_STYLES = {
  CREATED: {
    label: "Created",
    className: "border-slate-200 bg-slate-100 text-slate-700 dark:border-fin-border dark:bg-fin-inset dark:text-fin-secondary",
  },
  PROCESSING: {
    label: "Processing",
    className: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-[#FBBF24]",
  },
  SUCCEEDED: {
    label: "Succeeded",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#34D399]",
  },
  FAILED: {
    label: "Failed",
    className: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-[#FB7185]",
  },
  CANCELLED: {
    label: "Cancelled",
    className: "border-slate-200 bg-slate-100 text-slate-500 dark:border-fin-border dark:bg-fin-inset dark:text-fin-muted",
  },
};

/* -------------------------------------------------------------------------- */
/* Refund statuses (mirrors backend Refund model enum)                        */
/* -------------------------------------------------------------------------- */
export const REFUND_STATUS = {
  PENDING: "PENDING",
  PROCESSING: "PROCESSING",
  SUCCEEDED: "SUCCEEDED",
  FAILED: "FAILED",
};

export const REFUND_STATUS_STYLES = {
  PENDING: {
    label: "Pending",
    className: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-[#FBBF24]",
  },
  PROCESSING: {
    label: "Processing",
    className: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-[#38BDF8]",
  },
  SUCCEEDED: {
    label: "Succeeded",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#34D399]",
  },
  FAILED: {
    label: "Failed",
    className: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-[#FB7185]",
  },
};

export const PAYMENT_REFUND_STATUS_STYLES = {
  NONE: {
    label: "Not Refunded",
    className: "border-slate-200 bg-slate-100 text-slate-700 dark:border-fin-border dark:bg-fin-inset dark:text-fin-secondary",
  },
  PARTIAL: {
    label: "Partially Refunded",
    className: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-[#FBBF24]",
  },
  FULL: {
    label: "Fully Refunded",
    className: "border-[#3B82F6]/35 bg-[#EFF6FF] text-[#2563EB] dark:border-[#3B82F6]/30 dark:bg-[#3B82F6]/15 dark:text-[#60A5FA]",
  },
};

export const MERCHANT_STATUS_STYLES = {
  ACTIVE: {
    label: "Active",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#34D399]",
  },
  SUSPENDED: {
    label: "Suspended",
    className: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-[#FB7185]",
  },
};

export const LEDGER_TYPE_STYLES = {
  CREDIT: {
    label: "Credit",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#34D399]",
  },
  DEBIT: {
    label: "Debit",
    className: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-[#FB7185]",
  },
};

export const LEDGER_CATEGORY_STYLES = {
  PAYMENT_CREDIT: {
    label: "Payment",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#34D399]",
  },
  PLATFORM_FEE: {
    label: "Platform Fee",
    className: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-[#FBBF24]",
  },
  REFUND_DEBIT: {
    label: "Refund",
    className: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-[#FB7185]",
  },
  SETTLEMENT_PAYOUT: {
    label: "Settlement",
    className: "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-[#38BDF8]",
  },
  SETTLEMENT_REVERSAL: {
    label: "Reversal",
    className: "border-[#3B82F6]/35 bg-[#EFF6FF] text-[#2563EB] dark:border-[#3B82F6]/30 dark:bg-[#3B82F6]/15 dark:text-[#60A5FA]",
  },
};

export const KYC_STATUS_STYLES = {
  PENDING: {
    label: "Pending Review",
    className: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-[#FBBF24]",
  },
  VERIFIED: {
    label: "Verified",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#34D399]",
  },
  REJECTED: {
    label: "Rejected",
    className: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-[#FB7185]",
  },
};

export const SETTLEMENT_STATUS_STYLES = {
  PENDING: {
    label: "Pending",
    className: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-[#FBBF24]",
  },
  PROCESSING: {
    label: "Processing",
    className: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-[#38BDF8]",
  },
  SUCCEEDED: {
    label: "Succeeded",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#34D399]",
  },
  FAILED: {
    label: "Failed",
    className: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-[#FB7185]",
  },
  REVERSED: {
    label: "Reversed",
    className: "border-slate-200 bg-slate-100 text-slate-700 dark:border-fin-border dark:bg-fin-inset dark:text-fin-secondary",
  },
};

export const WEBHOOK_STATUS_STYLES = {
  PENDING: {
    label: "Pending",
    className: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-[#FBBF24]",
  },
  SUCCESS: {
    label: "Success",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#34D399]",
  },
  FAILED: {
    label: "Failed",
    className: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-[#FB7185]",
  },
};

export function statusStyle(map, status) {
  return (
    map[status] || {
      label: status || "Unknown",
      className:
        "border-slate-200 bg-slate-100 text-slate-700 dark:border-fin-border dark:bg-fin-inset dark:text-fin-secondary",
    }
  );
}

/* -------------------------------------------------------------------------- */
/* Currencies offered in the create-payment form (Domestic INR only)           */
/* -------------------------------------------------------------------------- */
export const CURRENCIES = ["INR"];

/* -------------------------------------------------------------------------- */
/* Navigation (Grouped for clear fintech hierarchy)                            */
/* -------------------------------------------------------------------------- */
export const NAV_GROUPS = [
  {
    label: "Overview",
    items: [
      { to: "/", label: "Dashboard", icon: "LayoutDashboard", end: true },
      { to: "/analytics", label: "Analytics", icon: "BarChart3" },
    ],
  },
  {
    label: "Payments",
    items: [
      { to: "/payments", label: "Payments", icon: "CreditCard" },
      { to: "/refunds", label: "Refunds", icon: "RotateCcw" },
      { to: "/settlements", label: "Settlements", icon: "Landmark" },
      { to: "/ledger", label: "Balance Activity", icon: "BookText" },
    ],
  },
  {
    label: "Account",
    items: [{ to: "/settings", label: "Settings", icon: "Settings" }],
  },
];

export const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export const ADMIN_NAV_GROUP = {
  label: "Admin",
  items: [
    { to: "/admin", label: "Admin Overview", icon: "ShieldCheck", end: true },
    { to: "/admin/merchants", label: "Merchants & KYC", icon: "Users" },
    { to: "/admin/settlements", label: "Approvals", icon: "Landmark" },
    { to: "/admin/ops", label: "Operations", icon: "Activity" },
  ],
};

/* -------------------------------------------------------------------------- */
/* Every endpoint actually shipped by the backend, for the API reference page. */
/* -------------------------------------------------------------------------- */
export const IMPLEMENTED_ENDPOINTS = [
  {
    method: "GET",
    path: "/health",
    auth: "Public",
    summary: "Check API and payment-processing service status.",
    sample: "curl http://localhost:3000/health",
  },
  {
    method: "POST",
    path: "/v1/auth/register",
    auth: "Public",
    summary: "Register a merchant account and send an email verification link.",
    sample: `curl -X POST http://localhost:3000/v1/auth/register \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Nova Store","email":"dev@novastore.io","password":"StrongPassword123!"}'`,
  },
  {
    method: "GET",
    path: "/v1/merchants/me",
    auth: "x-api-key",
    summary: "Get the authenticated merchant profile.",
    sample: `curl http://localhost:3000/v1/merchants/me \\
  -H "x-api-key: <YOUR_API_KEY>"`,
  },
  {
    method: "POST",
    path: "/v1/payments",
    auth: "x-api-key + Idempotency-Key",
    summary: "Create a payment. Include an idempotency key to safely retry the same request.",
    sample: `curl -X POST http://localhost:3000/v1/payments \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: <YOUR_API_KEY>" \\
  -H "Idempotency-Key: order_checkout_101" \\
  -d '{"amount":2500,"currency":"INR","customerEmail":"buyer@example.com"}'`,
  },
  {
    method: "GET",
    path: "/v1/payments",
    auth: "x-api-key",
    summary: "List transactions for the authenticated merchant with optional filters and pagination.",
    sample: `curl "http://localhost:3000/v1/payments?limit=20&page=1" \\
  -H "x-api-key: <YOUR_API_KEY>"`,
  },
  {
    method: "GET",
    path: "/v1/payments/:id",
    auth: "x-api-key",
    summary: "Get a payment by ID for the authenticated merchant.",
    sample: `curl http://localhost:3000/v1/payments/<PAYMENT_ID> \\
  -H "x-api-key: <YOUR_API_KEY>"`,
  },
  {
    method: "GET",
    path: "/v1/ledger/balance",
    auth: "x-api-key",
    summary: "Get the available balance, credits, and debits.",
    sample: `curl http://localhost:3000/v1/ledger/balance \\
  -H "x-api-key: <YOUR_API_KEY>"`,
  },
  {
    method: "GET",
    path: "/v1/ledger/entries",
    auth: "x-api-key",
    summary: "List immutable double-entry journal records (credits and debits).",
    sample: `curl "http://localhost:3000/v1/ledger/entries?limit=20&page=1" \\
  -H "x-api-key: <YOUR_API_KEY>"`,
  },
  {
    method: "POST",
    path: "/v1/refunds",
    auth: "x-api-key + Idempotency-Key",
    summary: "Initiate a partial or full refund for a succeeded payment. Asynchronously processed via BullMQ.",
    sample: `curl -X POST http://localhost:3000/v1/refunds \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: <YOUR_API_KEY>" \\
  -H "Idempotency-Key: refund_req_101" \\
  -d '{"paymentId":"<PAYMENT_ID>","amount":1000,"reason":"requested_by_customer"}'`,
  },
  {
    method: "GET",
    path: "/v1/refunds/:id",
    auth: "x-api-key",
    summary: "Get single refund status and details by refund ID.",
    sample: `curl http://localhost:3000/v1/refunds/<REFUND_ID> \\
  -H "x-api-key: <YOUR_API_KEY>"`,
  },
  {
    method: "GET",
    path: "/v1/refunds/payment/:paymentId",
    auth: "x-api-key",
    summary: "Get all refund attempts and statuses for a specific payment ID.",
    sample: `curl http://localhost:3000/v1/refunds/payment/<PAYMENT_ID> \\
  -H "x-api-key: <YOUR_API_KEY>"`,
  },
  {
    method: "GET",
    path: "/v1/refunds",
    auth: "x-api-key",
    summary: "List all merchant refunds with pagination, status filtering, and search.",
    sample: `curl "http://localhost:3000/v1/refunds?limit=20&page=1" \\
  -H "x-api-key: <YOUR_API_KEY>"`,
  },
  {
    method: "POST",
    path: "/v1/auth/login",
    auth: "Public",
    summary: "Authenticate with email and password to receive a JWT access token and HttpOnly refresh cookie.",
    sample: `curl -X POST http://localhost:3000/v1/auth/login \\
  -H "Content-Type: application/json" \\
  -d '{"email":"dev@novastore.io","password":"StrongPassword123!"}'`,
  },
  {
    method: "POST",
    path: "/v1/payments/verify",
    auth: "x-api-key or JWT",
    summary: "Verify a Razorpay payment signature and atomically record ledger credit + platform fee.",
    sample: `curl -X POST http://localhost:3000/v1/payments/verify \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: <YOUR_API_KEY>" \\
  -d '{"paymentId":"<PAYMENT_ID>","razorpayOrderId":"order_xxx","razorpayPaymentId":"pay_xxx","razorpaySignature":"<SIG>"}'`,
  },
  {
    method: "GET",
    path: "/v1/ledger/analytics",
    auth: "x-api-key or JWT",
    summary: "Fetch payment status breakdown and daily ledger totals for 7d, 30d, or 90d.",
    sample: `curl "http://localhost:3000/v1/ledger/analytics?range=30d" \\
  -H "x-api-key: <YOUR_API_KEY>"`,
  },
  {
    method: "POST",
    path: "/v1/settlements",
    auth: "x-api-key or JWT (optional Idempotency-Key)",
    summary: "Request a payout to the verified merchant bank account and reserve funds in the ledger.",
    sample: `curl -X POST http://localhost:3000/v1/settlements \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: <YOUR_API_KEY>" \\
  -H "Idempotency-Key: settle_001" \\
  -d '{"amount":10000}'`,
  },
  {
    method: "GET",
    path: "/v1/settlements",
    auth: "x-api-key or JWT",
    summary: "List merchant settlement requests with pagination.",
    sample: `curl "http://localhost:3000/v1/settlements?page=1&limit=20" \\
  -H "x-api-key: <YOUR_API_KEY>"`,
  },
  {
    method: "POST",
    path: "/v1/webhooks/razorpay",
    auth: "Razorpay HMAC signature",
    summary: "Receive Razorpay payment events. This endpoint is called by Razorpay, not the browser.",
    sample: `# Configured in the Razorpay dashboard; not called from the browser.`,
  },
];

/* -------------------------------------------------------------------------- */
/* Endpoints the UI would LIKE to call but which do NOT exist yet.             */
/* Keep these in sync with the TODO comments added to the backend routes.       */
/* -------------------------------------------------------------------------- */
export const PLANNED_ENDPOINTS = {
  paymentCancel: {
    method: "POST",
    path: "/v1/payments/:id/cancel",
    purpose: "Cancel a payment still in CREATED.",
  },
  ledgerBalances: {
    method: "GET",
    path: "/v1/ledger/balances",
    purpose: "All currency balances instead of only the first currency group.",
  },
  dashboardStats: {
    method: "GET",
    path: "/v1/analytics/overview",
    purpose: "Volume, success/failure rates, counts and time-series for Overview charts.",
  },
  webhookDeliveries: {
    method: "GET",
    path: "/v1/webhooks/deliveries",
    purpose: "Webhook delivery attempts + response codes for the Webhooks log.",
  },
  webhookRetry: {
    method: "POST",
    path: "/v1/webhooks/deliveries/:id/retry",
    purpose: "Manually re-send a failed merchant webhook.",
  },
  merchantUpdate: {
    method: "PATCH",
    path: "/v1/merchants/me",
    purpose: "Update name / email / webhookUrl from the Settings screen.",
  },
  merchantRotateKeys: {
    method: "POST",
    path: "/v1/merchants/me/rotate-keys",
    purpose: "Regenerate the API key and/or webhook secret.",
  },
};

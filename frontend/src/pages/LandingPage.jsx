import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Code2,
  Menu,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import BrandMark from "../components/ui/BrandMark.jsx";
import { buttonClassName } from "../components/ui/Button.jsx";
import CopyButton from "../components/ui/CopyButton.jsx";

const CREATE_PAYMENT_CURL = `curl -X POST /v1/payments \\
  -H "x-api-key: sk_live_merchant_secret" \\
  -H "Idempotency-Key: pay_01J9X8K2M4N7P3Q5" \\
  -H "Content-Type: application/json" \\
  -d '{
    "amount": 25000,
    "currency": "INR",
    "customerName": "Aarav Mehta",
    "customerEmail": "aarav@example.com"
  }'`;

const CREATE_PAYMENT_RESPONSE = `{
  "paymentId": "671146869b8fa588ca752f92",
  "amount": 25000,
  "currency": "INR",
  "status": "CREATED",
  "createdAt": "2026-12-07T14:20:00.000Z"
}`;

const WEBHOOK_SAMPLE = `{
  "event": "payment.succeeded",
  "data": {
    "paymentId": "671146869b8fa588ca752f92",
    "razorpayOrderId": "order_P9xK2mN8qR1vT",
    "razorpayPaymentId": "pay_P9xLA4sW9zM2b",
    "amount": 25000,
    "currency": "INR",
    "status": "SUCCEEDED"
  }
}`;

const LIFECYCLE_STAGES = [
  {
    step: "01",
    id: "created",
    label: "Payment Created",
    status: "CREATED",
    endpoint: "POST /v1/payments",
    summary:
      "Redis SET NX acquires an idempotency lock while a MongoDB transaction writes the Payment and OutboxEvent atomically.",
    detail: "Duplicate retries with the same Idempotency-Key replay the original 201 response; mismatched payloads are rejected.",
  },
  {
    step: "02",
    id: "verified",
    label: "Checkout & Verification",
    status: "PROCESSING",
    endpoint: "POST /v1/checkout/verify",
    summary:
      "The customer completes payment via Razorpay. ClearLedger verifies the order match and HMAC-SHA256 signature before finalizing.",
    detail: "Terminal FAILED payments cannot be resurrected through verification endpoints.",
  },
  {
    step: "03",
    id: "ledger",
    label: "Ledger Updated",
    status: "SUCCEEDED",
    endpoint: "LedgerEntry (CREDIT)",
    summary:
      "Within a single MongoDB transaction, the payment transitions to SUCCEEDED and an append-only CREDIT record is inserted.",
    detail: "Unique partial indexes guarantee at most one CREDIT per payment and one DEBIT per refund.",
  },
  {
    step: "04",
    id: "webhook",
    label: "Webhook Delivered",
    status: "DELIVERED",
    endpoint: "BullMQ · x-signature",
    summary:
      "After commit, the webhook queue signs the event payload with HMAC-SHA256 and dispatches it to your merchant URL.",
    detail: "Private, loopback, and link-local destinations are blocked via SSRF validation before dispatch.",
  },
];

const SAFEGUARDS = [
  {
    label: "API Key Storage",
    detail:
      "Merchant keys are hashed with SHA-256 and cached in Redis for fast lookups; plain-text keys are never persisted.",
  },
  {
    label: "Transactional Outbox",
    detail:
      "Payments and refunds commit their domain record and OutboxEvent in one MongoDB transaction so background jobs are never lost.",
  },
  {
    label: "Atomic Over-Refund Guard",
    detail:
      "Conditional MongoDB updates verify refundedAmount + requestedAmount <= amount inside a retrying transaction.",
  },
  {
    label: "Background Reconciliation",
    detail:
      "A scheduled worker inspects stale PROCESSING payments and syncs their authoritative status from Razorpay.",
  },
];

export default function LandingPage() {
  const { isConnected } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroTab, setHeroTab] = useState("request"); // request | webhook
  const [activeStage, setActiveStage] = useState(0);

  const consolePath = isConnected ? "/" : "/connect";
  const consoleLabel = isConnected ? "Open Console" : "Connect Store";
  const currentStage = LIFECYCLE_STAGES[activeStage];

  return (
    <div className="min-h-screen bg-[#0B0C0E] text-[#D4D4D8] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#222429] bg-[#0B0C0E]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link to="/landing" className="flex items-center gap-2.5 shrink-0">
            <BrandMark size="sm" />
            <span className="text-sm font-semibold tracking-tight text-[#FAFAFA]">ClearLedger</span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-xs font-medium text-[#8E8E93]"
          >
            <a href="#lifecycle" className="hover:text-[#FAFAFA] transition-colors">
              Lifecycle
            </a>
            <a href="#capabilities" className="hover:text-[#FAFAFA] transition-colors">
              Capabilities
            </a>
            <a href="#safeguards" className="hover:text-[#FAFAFA] transition-colors">
              Safeguards
            </a>
            <Link to="/docs" className="hover:text-[#FAFAFA] transition-colors">
              API Reference
            </Link>
          </nav>

          <div className="hidden md:flex items-center gap-2">
            {!isConnected && (
              <Link to="/connect" className={buttonClassName({ variant: "ghost", size: "sm" })}>
                Sign in
              </Link>
            )}
            <Link to={consolePath} className={buttonClassName({ variant: "primary", size: "sm" })}>
              {consoleLabel}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="grid h-10 w-10 place-items-center rounded-lg border border-[#232529] bg-[#131417] text-[#D4D4D8] md:hidden hover:bg-[#1C1D21]"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-[#222429] bg-[#111215] px-4 py-4 md:hidden animate-fade-in">
            <nav className="flex flex-col space-y-1">
              <a
                href="#lifecycle"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[#D4D4D8] hover:bg-[#1A1C21]"
              >
                Lifecycle
              </a>
              <a
                href="#capabilities"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[#D4D4D8] hover:bg-[#1A1C21]"
              >
                Capabilities
              </a>
              <a
                href="#safeguards"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[#D4D4D8] hover:bg-[#1A1C21]"
              >
                Safeguards
              </a>
              <Link
                to="/docs"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[#D4D4D8] hover:bg-[#1A1C21]"
              >
                API Reference
              </Link>
            </nav>
            <div className="mt-3 pt-3 border-t border-[#222429] flex flex-col gap-2">
              <Link
                to={consolePath}
                onClick={() => setMobileMenuOpen(false)}
                className={buttonClassName({ variant: "primary", size: "lg", className: "w-full" })}
              >
                {consoleLabel}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* 1. Hero Section: Direct Infrastructure Positioning + Real API Workbench */}
        <section className="border-b border-[#222429]">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
            <div className="grid gap-10 lg:grid-cols-12 lg:items-start lg:gap-12">
              <div className="lg:col-span-6 space-y-6 lg:pt-2">
                <p className="font-mono text-xs uppercase tracking-widest text-indigo-400">
                  Payment Gateway &amp; Ledger Engine
                </p>

                <h1 className="text-3xl font-semibold tracking-tight text-[#FAFAFA] sm:text-4xl lg:text-[2.65rem] lg:leading-[1.12]">
                  Idempotent payments backed by an append-only ledger.
                </h1>

                <p className="max-w-lg text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
                  Create Razorpay-backed checkout sessions over REST, guard every write with
                  Redis idempotency locks and transactional outbox events, and track every rupee
                  across immutable credit and debit entries.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    to={consolePath}
                    className={buttonClassName({ variant: "primary", size: "lg" })}
                  >
                    {consoleLabel}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/docs"
                    className={buttonClassName({ variant: "secondary", size: "lg" })}
                  >
                    <Code2 className="h-4 w-4" />
                    API Reference
                  </Link>
                </div>

                {/* Grounded Architectural Summary Row */}
                <dl className="grid grid-cols-3 gap-4 border-t border-[#1E2024] pt-6 text-xs">
                  <div>
                    <dt className="text-[#71717A]">Currency</dt>
                    <dd className="mt-1 font-mono font-medium text-[#E4E4E7]">INR (paise)</dd>
                  </div>
                  <div>
                    <dt className="text-[#71717A]">Auth Header</dt>
                    <dd className="mt-1 font-mono font-medium text-[#E4E4E7]">x-api-key</dd>
                  </div>
                  <div>
                    <dt className="text-[#71717A]">Queue &amp; Store</dt>
                    <dd className="mt-1 font-mono font-medium text-[#E4E4E7]">BullMQ · Mongo</dd>
                  </div>
                </dl>
              </div>

              {/* Right: Real API Request / Webhook Inspector */}
              <div className="min-w-0 lg:col-span-6">
                <div className="overflow-hidden rounded-lg border border-[#232529] bg-[#101114]">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222429] bg-[#141519] px-3 py-2">
                    <div className="flex items-center gap-1" role="tablist" aria-label="API examples">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={heroTab === "request"}
                        onClick={() => setHeroTab("request")}
                        className={`rounded-md px-2.5 py-1 font-mono text-xs transition-colors ${
                          heroTab === "request"
                            ? "bg-[#22242C] text-[#FAFAFA]"
                            : "text-[#8E8E93] hover:text-[#D4D4D8]"
                        }`}
                      >
                        POST /v1/payments
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={heroTab === "webhook"}
                        onClick={() => setHeroTab("webhook")}
                        className={`rounded-md px-2.5 py-1 font-mono text-xs transition-colors ${
                          heroTab === "webhook"
                            ? "bg-[#22242C] text-[#FAFAFA]"
                            : "text-[#8E8E93] hover:text-[#D4D4D8]"
                        }`}
                      >
                        payment.succeeded
                      </button>
                    </div>
                    <CopyButton
                      value={heroTab === "request" ? CREATE_PAYMENT_CURL : WEBHOOK_SAMPLE}
                      showLabel={false}
                      label="Copy code sample"
                    />
                  </div>

                  {heroTab === "request" ? (
                    <div className="divide-y divide-[#1E2024]">
                      <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-[#D4D4D8]">
                        <code>{CREATE_PAYMENT_CURL}</code>
                      </pre>
                      <div className="bg-[#0C0D0F] p-4">
                        <div className="mb-2 flex items-center justify-between text-[11px] font-mono">
                          <span className="text-emerald-400">201 Created</span>
                          <span className="text-[#71717A]">Atomic Payment + OutboxEvent</span>
                        </div>
                        <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-[#A1A1AA]">
                          <code>{CREATE_PAYMENT_RESPONSE}</code>
                        </pre>
                      </div>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#1E2024]">
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#111215] px-4 py-2.5 font-mono text-[11px] text-[#8E8E93]">
                        <span>Header: <code className="text-indigo-400">x-signature</code> (HMAC-SHA256)</span>
                        <span>Delivered by BullMQ worker</span>
                      </div>
                      <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-[#D4D4D8]">
                        <code>{WEBHOOK_SAMPLE}</code>
                      </pre>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Payment Lifecycle: Connected Interactive Sequence */}
        <section id="lifecycle" className="border-b border-[#222429] bg-[#0D0E11] py-14 sm:py-18">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="font-mono text-xs uppercase tracking-widest text-indigo-400">
                Payment Lifecycle
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#FAFAFA] sm:text-3xl">
                One payment, four verifiable state transitions
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[#8E8E93]">
                Select any stage below to inspect how ClearLedger coordinates MongoDB transactions,
                Razorpay verification, ledger accounting, and webhook delivery.
              </p>
            </div>

            {/* Connected Stepper */}
            <div className="mt-8 grid gap-0 border border-[#222429] rounded-lg overflow-hidden md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#222429] bg-[#111215]">
              {LIFECYCLE_STAGES.map((stage, idx) => {
                const isSelected = idx === activeStage;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => setActiveStage(idx)}
                    className={`flex flex-col items-start p-4 text-left transition-colors ${
                      isSelected
                        ? "bg-[#181A20]"
                        : "hover:bg-[#15161A]"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span
                        className={`font-mono text-xs font-semibold ${
                          isSelected ? "text-indigo-400" : "text-[#71717A]"
                        }`}
                      >
                        {stage.step}
                      </span>
                      <span
                        className={`font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border ${
                          isSelected
                            ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-300"
                            : "border-[#26282E] bg-[#141519] text-[#8E8E93]"
                        }`}
                      >
                        {stage.status}
                      </span>
                    </div>
                    <span className="mt-3 text-sm font-semibold text-[#F4F4F5]">
                      {stage.label}
                    </span>
                    <span className="mt-1 font-mono text-[11px] text-[#71717A]">
                      {stage.endpoint}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Stage Detail Bar */}
            <div className="mt-3 rounded-lg border border-[#222429] bg-[#131417] p-5 sm:p-6">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div className="max-w-2xl space-y-1.5">
                  <div className="flex items-center gap-2 font-mono text-xs text-indigo-400">
                    <span>Step {currentStage.step}</span>
                    <span className="text-[#52525B]">/</span>
                    <span>{currentStage.endpoint}</span>
                  </div>
                  <p className="text-sm font-medium text-[#F4F4F5] leading-relaxed">
                    {currentStage.summary}
                  </p>
                  <p className="text-xs text-[#8E8E93] leading-relaxed">
                    {currentStage.detail}
                  </p>
                </div>
                <div className="shrink-0 font-mono text-xs text-[#71717A]">
                  Ref: <span className="text-[#D4D4D8]">pay_671146869b</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Product Capabilities: Substantial Alternating Sections */}
        <section id="capabilities" className="border-b border-[#222429] py-14 sm:py-20">
          <div className="mx-auto max-w-6xl space-y-16 px-4 sm:px-6 lg:px-8">
            {/* Capability A: Immutable Double-Entry Ledger */}
            <div className="grid gap-8 lg:grid-cols-12 lg:items-center lg:gap-12">
              <div className="lg:col-span-5 space-y-3">
                <p className="font-mono text-xs uppercase tracking-widest text-indigo-400">
                  01 · Append-Only Ledger
                </p>
                <h2 className="text-2xl font-semibold tracking-tight text-[#FAFAFA]">
                  Every rupee tracked as immutable credits and debits
                </h2>
                <p className="text-sm leading-relaxed text-[#8E8E93]">
                  Balances are derived directly via MongoDB aggregation from{" "}
                  <code className="font-mono text-xs text-[#D4D4D8]">LedgerEntry</code>{" "}
                  documents—never from mutable balance counters. Mongoose middleware blocks{" "}
                  <code className="font-mono text-xs text-[#D4D4D8]">updateOne</code>,{" "}
                  <code className="font-mono text-xs text-[#D4D4D8]">findOneAndUpdate</code>,
                  and delete operations at the model layer.
                </p>
                <div className="pt-1">
                  <Link
                    to="/docs"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-400 hover:text-indigo-300"
                  >
                    Inspect ledger endpoints <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              <div className="min-w-0 lg:col-span-7">
                <div className="overflow-x-auto rounded-lg border border-[#222429] bg-[#111215]">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr>
                        <th className="px-4 py-2.5">Entry</th>
                        <th className="px-4 py-2.5">Type</th>
                        <th className="px-4 py-2.5">Reference</th>
                        <th className="px-4 py-2.5 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2024] font-mono">
                      <tr>
                        <td className="px-4 py-3 text-[#D4D4D8]">Payment collected</td>
                        <td className="px-4 py-3 text-emerald-400">CREDIT</td>
                        <td className="px-4 py-3 text-[#8E8E93]">pay_67114686</td>
                        <td className="px-4 py-3 text-right font-semibold text-emerald-400">+₹250.00</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 text-[#D4D4D8]">Partial refund</td>
                        <td className="px-4 py-3 text-rose-400">DEBIT</td>
                        <td className="px-4 py-3 text-[#8E8E93]">rfn_9a2c4410</td>
                        <td className="px-4 py-3 text-right font-semibold text-rose-400">-₹100.00</td>
                      </tr>
                      <tr className="bg-[#0E0F12]">
                        <td colSpan={3} className="px-4 py-2.5 font-sans text-xs font-medium text-[#8E8E93]">
                          Derived Available Balance (<code className="font-mono">SUM(CREDIT) - SUM(DEBIT)</code>)
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-[#FAFAFA]">₹150.00</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Capability B: Atomic Partial & Full Refunds */}
            <div className="grid gap-8 border-t border-[#1E2024] pt-14 lg:grid-cols-12 lg:items-center lg:gap-12">
              <div className="min-w-0 order-2 lg:order-1 lg:col-span-7">
                <div className="divide-y divide-[#1E2024] rounded-lg border border-[#222429] bg-[#111215] font-mono text-xs">
                  <div className="flex items-center justify-between px-4 py-3 text-[#8E8E93]">
                    <span>POST /v1/refunds</span>
                    <span className="text-emerald-400">202 Accepted</span>
                  </div>
                  <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3">
                    <div>
                      <p className="font-sans text-[11px] text-[#71717A]">Original Payment</p>
                      <p className="mt-1 text-sm font-semibold text-[#FAFAFA]">₹250.00</p>
                    </div>
                    <div>
                      <p className="font-sans text-[11px] text-[#71717A]">Refunded</p>
                      <p className="mt-1 text-sm font-semibold text-rose-400">₹100.00</p>
                    </div>
                    <div>
                      <p className="font-sans text-[11px] text-[#71717A]">Remaining</p>
                      <p className="mt-1 text-sm font-semibold text-emerald-400">₹150.00</p>
                    </div>
                  </div>
                  <div className="bg-[#0C0D0F] px-4 py-3 text-[11px] text-[#8E8E93]">
                    Guard: <code className="text-[#D4D4D8]">$lte: [&#123; $add: ["$refundedAmount", refundAmount] &#125;, "$amount"]</code>
                  </div>
                </div>
              </div>

              <div className="order-1 lg:order-2 lg:col-span-5 space-y-3">
                <p className="font-mono text-xs uppercase tracking-widest text-indigo-400">
                  02 · Refunds &amp; Concurrency Safety
                </p>
                <h2 className="text-2xl font-semibold tracking-tight text-[#FAFAFA]">
                  Full and partial refunds without over-refund races
                </h2>
                <p className="text-sm leading-relaxed text-[#8E8E93]">
                  Concurrent refund requests execute inside retrying MongoDB transactions with an
                  atomic conditional balance check. If an upstream Razorpay refund fails, a
                  compensating rollback restores the refundable amount.
                </p>
              </div>
            </div>

            {/* Capability C: Signed Webhooks & Reconciliation */}
            <div className="grid gap-8 border-t border-[#1E2024] pt-14 lg:grid-cols-12 lg:items-center lg:gap-12">
              <div className="lg:col-span-5 space-y-3">
                <p className="font-mono text-xs uppercase tracking-widest text-indigo-400">
                  03 · Webhooks &amp; Reconciliation
                </p>
                <h2 className="text-2xl font-semibold tracking-tight text-[#FAFAFA]">
                  Verified delivery and automatic status recovery
                </h2>
                <p className="text-sm leading-relaxed text-[#8E8E93]">
                  Inbound Razorpay webhooks require a configured{" "}
                  <code className="font-mono text-xs text-[#D4D4D8]">x-razorpay-signature</code>,
                  and outbound merchant webhooks are signed with HMAC-SHA256. A background
                  reconciliation worker checks stalled{" "}
                  <code className="font-mono text-xs text-[#D4D4D8]">PROCESSING</code> payments so
                  confirmed charges never stay stuck.
                </p>
              </div>

              <div className="min-w-0 lg:col-span-7">
                <div className="divide-y divide-[#1E2024] rounded-lg border border-[#222429] bg-[#111215] text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <span className="font-mono text-[#D4D4D8]">Inbound · /v1/webhooks/razorpay</span>
                    <span className="font-mono text-emerald-400">x-razorpay-signature</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <span className="font-mono text-[#D4D4D8]">Outbound · Merchant webhookUrl</span>
                    <span className="font-mono text-indigo-400">SSRF-checked · x-signature</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <span className="font-mono text-[#D4D4D8]">Reconciliation Worker</span>
                    <span className="font-mono text-[#8E8E93]">Syncs stale PROCESSING intents</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Trust & Technical Safeguards: Clean Hairline Specification List */}
        <section id="safeguards" className="border-b border-[#222429] bg-[#0D0E11] py-14 sm:py-18">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-4 space-y-2">
                <p className="font-mono text-xs uppercase tracking-widest text-indigo-400">
                  Architecture &amp; Safeguards
                </p>
                <h2 className="text-2xl font-semibold tracking-tight text-[#FAFAFA]">
                  Built around verifiable invariants
                </h2>
                <p className="text-xs leading-relaxed text-[#8E8E93]">
                  Implemented directly in the Express API, Mongoose schemas, and BullMQ workers.
                </p>
              </div>

              <dl className="lg:col-span-8 divide-y divide-[#1E2024] border-y border-[#1E2024]">
                {SAFEGUARDS.map((item) => (
                  <div
                    key={item.label}
                    className="grid gap-2 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-6"
                  >
                    <dt className="sm:col-span-4 text-sm font-medium text-[#F4F4F5]">
                      {item.label}
                    </dt>
                    <dd className="sm:col-span-8 text-xs leading-relaxed text-[#8E8E93]">
                      {item.detail}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        {/* 5. Final CTA */}
        <section className="py-14 sm:py-18">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col items-start justify-between gap-6 border border-[#222429] rounded-lg bg-[#111215] p-6 sm:flex-row sm:items-center sm:p-8">
              <div className="max-w-xl space-y-1.5">
                <h2 className="text-xl font-semibold tracking-tight text-[#FAFAFA]">
                  Inspect the console or test the API
                </h2>
                <p className="text-xs sm:text-sm leading-relaxed text-[#8E8E93]">
                  Register a merchant account to generate your API key, create a checkout link,
                  and watch ledger entries and analytics update in real time.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Link to="/docs" className={buttonClassName({ variant: "secondary", size: "md" })}>
                  <Code2 className="h-4 w-4" />
                  API Docs
                </Link>
                <Link to={consolePath} className={buttonClassName({ variant: "primary", size: "md" })}>
                  {consoleLabel}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#222429] bg-[#0B0C0E] py-7 pb-[max(1.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-[#71717A] sm:flex-row sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-center gap-2 text-center">
            <BrandMark size="sm" />
            <span className="font-medium text-[#D4D4D8]">ClearLedger</span>
            <span>· Event-Driven Payment Gateway &amp; Ledger Engine</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/docs" className="hover:text-[#D4D4D8] transition-colors">
              API Reference
            </Link>
            <Link to={consolePath} className="hover:text-[#D4D4D8] transition-colors">
              {consoleLabel}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

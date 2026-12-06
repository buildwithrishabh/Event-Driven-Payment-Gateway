import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  BookText,
  CheckCircle2,
  Code2,
  Cpu,
  KeyRound,
  Layers,
  Lock,
  Menu,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Terminal,
  Webhook,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import BrandMark from "../components/ui/BrandMark.jsx";
import Button, { buttonClassName } from "../components/ui/Button.jsx";
import CopyButton from "../components/ui/CopyButton.jsx";

const SAMPLE_CURL = `curl -X POST https://api.clearledger.dev/v1/payments \\
  -H "x-api-key: key_your_merchant_secret" \\
  -H "Idempotency-Key: pay_01J9X8K2M4N7P3Q5" \\
  -H "Content-Type: application/json" \\
  -d '{
    "amount": 25000,
    "currency": "INR",
    "customerName": "Aarav Mehta",
    "customerEmail": "aarav@example.com"
  }'`;

const FEATURES = [
  {
    icon: KeyRound,
    title: "Idempotent Payment Intents",
    description:
      "Enforces per-merchant Idempotency-Key headers on mutations using atomic Redis SET NX locks and 24-hour response caching.",
    tag: "Redis SET NX",
  },
  {
    icon: BookText,
    title: "Atomic Double-Entry Ledger",
    description:
      "Records immutable CREDIT entries on capture and DEBIT entries on refunds inside MongoDB transactions with duplicate-entry guards.",
    tag: "MongoDB Tx",
  },
  {
    icon: Layers,
    title: "Transactional Outbox & Queues",
    description:
      "Persists OutboxEvent records and relays them into deduplicated BullMQ queues for payment, refund, and webhook workers.",
    tag: "BullMQ + Outbox",
  },
  {
    icon: RotateCcw,
    title: "Partial & Full Refunds",
    description:
      "Validates remaining refundable balances, enqueues asynchronous refund jobs, and writes corresponding ledger DEBIT records.",
    tag: "Async Refunds",
  },
  {
    icon: Webhook,
    title: "Signed Webhooks & SSRF Guard",
    description:
      "Signs outbound merchant events with HMAC-SHA256 (x-signature) and blocks private IPv4/IPv6 ranges and metadata endpoints.",
    tag: "HMAC-SHA256",
  },
  {
    icon: RefreshCw,
    title: "Automated Reconciliation",
    description:
      "Sweeps PROCESSING payments older than 3 minutes, queries the Razorpay API for captured attempts, and finalizes settled charges.",
    tag: "Sweep Worker",
  },
];

const PIPELINE_STEPS = [
  {
    step: "01",
    title: "Request & Idempotency Lock",
    description:
      "POST /v1/payments validates input with Zod, authenticates x-api-key, and acquires an atomic Redis SET NX lock on Idempotency-Key.",
  },
  {
    step: "02",
    title: "Outbox & Queue Relay",
    description:
      "The payment intent and OutboxEvent are saved; outbox.relay.js polls pending events and enqueues deduplicated BullMQ jobs.",
  },
  {
    step: "03",
    title: "Checkout & Ledger Commit",
    description:
      "Razorpay order and checkout HMAC-SHA256 signatures are verified, then finalizePayment writes an atomic CREDIT LedgerEntry.",
  },
  {
    step: "04",
    title: "Webhook & Reconciliation",
    description:
      "webhookWorker delivers signed merchant callbacks with SSRF checks while reconciliation.worker.js recovers stuck PROCESSING states.",
  },
];

const SAFEGUARDS = [
  {
    title: "Per-Merchant API Key Auth",
    detail: "Middleware authenticates x-api-key credentials and scopes payments, refunds, and ledger queries to the merchant.",
  },
  {
    title: "SSRF & DNS-Rebinding Protection",
    detail: "validateWebhookUrl blocks loopback, RFC1918 private networks, link-local 169.254.0.0/16 metadata, and non-HTTPS URLs in production.",
  },
  {
    title: "Cryptographic Signature Verification",
    detail: "Verifies Razorpay checkout and inbound webhook signatures, and signs outbound webhook payloads with HMAC-SHA256.",
  },
  {
    title: "Observability & Health Endpoints",
    detail: "Exposes Prometheus /metrics (including outboxLagGauge and webhookCounter), /health status, Helmet headers, and Winston logs.",
  },
];

export default function LandingPage() {
  const { isConnected } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const consolePath = isConnected ? "/" : "/connect";
  const consoleLabel = isConnected ? "Open Dashboard" : "Connect Console";

  return (
    <div className="min-h-screen bg-[#0B0C0E] text-[#D4D4D8] flex flex-col">
      {/* Sticky Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#222429] bg-[#0B0C0E]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link to="/landing" className="flex items-center gap-2.5 shrink-0">
            <BrandMark size="md" />
            <span className="text-sm font-semibold tracking-tight text-[#FAFAFA]">ClearLedger</span>
            <span className="hidden sm:inline-block rounded-md border border-[#282A30] bg-[#16171A] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#8E8E93]">
              v1.0
            </span>
          </Link>

          <nav aria-label="Landing navigation" className="hidden md:flex items-center gap-6 text-xs font-medium text-[#A1A1AA]">
            <a href="#features" className="hover:text-[#FAFAFA] transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[#FAFAFA] transition-colors">
              Architecture
            </a>
            <a href="#security" className="hover:text-[#FAFAFA] transition-colors">
              Safeguards
            </a>
            <Link to="/docs" className="hover:text-[#FAFAFA] transition-colors">
              API Reference
            </Link>
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            <Link to="/docs" className={buttonClassName({ variant: "ghost", size: "sm" })}>
              Docs
            </Link>
            <Link to={consolePath} className={buttonClassName({ variant: "primary", size: "sm" })}>
              {consoleLabel}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="grid h-11 w-11 place-items-center rounded-lg border border-[#232529] bg-[#131417] text-[#D4D4D8] md:hidden hover:bg-[#1C1D21]"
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
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[#D4D4D8] hover:bg-[#1A1C21]"
              >
                Features
              </a>
              <a
                href="#how-it-works"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[#D4D4D8] hover:bg-[#1A1C21]"
              >
                Architecture
              </a>
              <a
                href="#security"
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
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-[#222429]">
          <div
            className="pointer-events-none absolute inset-0 bg-grid-pattern bg-grid-32 opacity-60 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_80%)]"
            aria-hidden="true"
          />
          <div className="relative mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
            <div className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-12">
              <div className="lg:col-span-7 space-y-6">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#282A30] bg-[#131417] px-3 py-1 text-xs font-medium text-[#A1A1AA]">
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
                  Event-Driven Payment Gateway &amp; Ledger Engine
                </div>

                <h1 className="text-3xl font-semibold tracking-tight text-[#FAFAFA] sm:text-5xl lg:leading-[1.1]">
                  Payment processing backed by an atomic double-entry ledger.
                </h1>

                <p className="max-w-xl text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
                  Built on Node.js, Express, MongoDB transactions, and BullMQ. Process Razorpay
                  charges with Redis-backed idempotency, transactional outbox delivery, signed
                  webhooks, and automated reconciliation.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href="#features"
                    className={buttonClassName({ variant: "primary", size: "lg" })}
                  >
                    Explore Features
                    <ArrowRight className="h-4 w-4" />
                  </a>
                  <Link
                    to="/docs"
                    className={buttonClassName({ variant: "secondary", size: "lg" })}
                  >
                    <Code2 className="h-4 w-4" />
                    View API Reference
                  </Link>
                  <Link
                    to={consolePath}
                    className={buttonClassName({ variant: "ghost", size: "lg" })}
                  >
                    {consoleLabel}
                  </Link>
                </div>
              </div>

              {/* Architectural Pipeline Card */}
              <div className="min-w-0 lg:col-span-5">
                <div className="rounded-xl border border-[#232529] bg-[#131417] shadow-card overflow-hidden">
                  <div className="flex items-center justify-between border-b border-[#222429] bg-[#101114] px-4 py-3">
                    <div className="flex items-center gap-2 text-xs font-medium text-[#E4E4E7]">
                      <Terminal className="h-3.5 w-3.5 text-indigo-400" />
                      <span>Execution Trace</span>
                    </div>
                    <span className="font-mono text-[11px] text-[#71717A]">POST /v1/payments</span>
                  </div>

                  <div className="divide-y divide-[#1E2024] p-4 space-y-0 font-mono text-xs">
                    {[
                      {
                        label: "Idempotency Lock",
                        detail: "SET NX idempotency:merchant:key (120s)",
                        badge: "ACQUIRED",
                        color: "text-indigo-300 bg-indigo-500/10 border-indigo-500/20",
                      },
                      {
                        label: "Outbox Event",
                        detail: "PAYMENT_CREATED → BullMQ paymentQueue",
                        badge: "RELAYED",
                        color: "text-sky-300 bg-sky-500/10 border-sky-500/20",
                      },
                      {
                        label: "Ledger Commit",
                        detail: "MongoDB Tx → LedgerEntry (CREDIT)",
                        badge: "COMMITTED",
                        color: "text-emerald-300 bg-emerald-500/10 border-emerald-500/20",
                      },
                      {
                        label: "Webhook Dispatch",
                        detail: "SSRF Check + HMAC-SHA256 x-signature",
                        badge: "SIGNED",
                        color: "text-emerald-300 bg-emerald-500/10 border-emerald-500/20",
                      },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-1 last:pb-1"
                      >
                        <div className="min-w-0">
                          <p className="font-sans text-xs font-semibold text-[#F4F4F5]">{row.label}</p>
                          <p className="mt-0.5 truncate text-[11px] text-[#8E8E93]">{row.detail}</p>
                        </div>
                        <span
                          className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold ${row.color}`}
                        >
                          {row.badge}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feature Showcase */}
        <section id="features" className="border-b border-[#222429] py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="eyebrow text-indigo-400">Core Capabilities</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#FAFAFA] sm:text-3xl">
                Every primitive built into the engine
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#8E8E93]">
                Designed around strict state transitions, idempotent retries, and verifiable ledger
                entries rather than fire-and-forget database updates.
              </p>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={feature.title}
                    className="card card-hover flex flex-col justify-between p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="grid h-9 w-9 place-items-center rounded-lg border border-[#26282E] bg-[#1A1C21] text-indigo-400">
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="rounded border border-[#26282E] bg-[#101114] px-2 py-0.5 font-mono text-[10px] text-[#8E8E93]">
                          {feature.tag}
                        </span>
                      </div>
                      <h3 className="mt-4 text-sm font-semibold text-[#F4F4F5]">{feature.title}</h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#8E8E93]">
                        {feature.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="border-b border-[#222429] bg-[#0E0F12] py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="eyebrow text-indigo-400">How It Works</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#FAFAFA] sm:text-3xl">
                From API request to settled ledger entry
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#8E8E93]">
                Asynchronous BullMQ workers decouple request acceptance from processor settlement
                and merchant webhook delivery.
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PIPELINE_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-[0.625rem] border border-[#222429] bg-[#131417] p-5 flex flex-col"
                >
                  <span className="font-mono text-xs font-semibold text-indigo-400">
                    {item.step}
                  </span>
                  <h3 className="mt-3 text-sm font-semibold text-[#F4F4F5]">{item.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#8E8E93]">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Reliability & Security Safeguards */}
        <section id="security" className="border-b border-[#222429] py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-5">
                <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Implemented Safeguards
                </div>
                <h2 className="mt-4 text-2xl font-semibold tracking-tight text-[#FAFAFA] sm:text-3xl">
                  Defenses verified in the backend middleware and workers
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#8E8E93]">
                  Every safeguard listed here corresponds directly to active backend modules for
                  authentication, idempotency, SSRF prevention, and signature verification.
                </p>
              </div>

              <div className="lg:col-span-7 grid gap-4 sm:grid-cols-2">
                {SAFEGUARDS.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-[0.625rem] border border-[#222429] bg-[#131417] p-5"
                  >
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      <div>
                        <h3 className="text-sm font-semibold text-[#F4F4F5]">{item.title}</h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#8E8E93]">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Developer Experience */}
        <section id="developers" className="border-b border-[#222429] bg-[#0E0F12] py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-5 space-y-4">
                <p className="eyebrow text-indigo-400">Developer Experience</p>
                <h2 className="text-2xl font-semibold tracking-tight text-[#FAFAFA] sm:text-3xl">
                  Predictable REST endpoints and hosted checkout
                </h2>
                <p className="text-sm leading-relaxed text-[#8E8E93]">
                  Create payment intents with a single authenticated POST request, share the hosted
                  checkout link (<code className="font-mono text-[#D4D4D8]">/checkout/:id</code>),
                  and inspect every ledger entry and webhook delivery in the console.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link to="/docs" className={buttonClassName({ variant: "secondary", size: "md" })}>
                    <Code2 className="h-4 w-4" />
                    Browse API Reference
                  </Link>
                  <Link to={consolePath} className={buttonClassName({ variant: "primary", size: "md" })}>
                    {consoleLabel}
                  </Link>
                </div>
              </div>

              <div className="min-w-0 lg:col-span-7">
                <div className="relative overflow-hidden rounded-xl border border-[#232529] bg-[#0B0C0E] shadow-card">
                  <div className="flex items-center justify-between border-b border-[#222429] bg-[#131417] px-4 py-2.5">
                    <div className="flex items-center gap-2 text-xs text-[#A1A1AA]">
                      <Cpu className="h-3.5 w-3.5 text-indigo-400" />
                      <span className="font-mono">Create Payment Intent</span>
                    </div>
                    <CopyButton value={SAMPLE_CURL} showLabel={true} label="Copy" />
                  </div>
                  <pre className="overflow-x-auto p-4 text-xs leading-relaxed text-[#D4D4D8] font-mono">
                    <code>{SAMPLE_CURL}</code>
                  </pre>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="py-16 sm:py-20">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <div className="rounded-xl border border-[#232529] bg-[#131417] p-6 sm:p-10 text-center">
              <div className="mx-auto mb-4 grid h-10 w-10 place-items-center rounded-lg border border-indigo-500/25 bg-indigo-500/10 text-indigo-400">
                <Activity className="h-5 w-5" />
              </div>
              <h2 className="text-xl font-semibold tracking-tight text-[#FAFAFA] sm:text-2xl">
                Explore the console and API reference
              </h2>
              <p className="mx-auto mt-2 max-w-lg text-xs sm:text-sm leading-relaxed text-[#8E8E93]">
                Register a merchant account or sign in with your API key to create test payments,
                issue refunds, and audit the double-entry ledger.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Link to={consolePath} className={buttonClassName({ variant: "primary", size: "lg" })}>
                  <Lock className="h-4 w-4" />
                  {consoleLabel}
                </Link>
                <Link to="/docs" className={buttonClassName({ variant: "secondary", size: "lg" })}>
                  <Code2 className="h-4 w-4" />
                  View API Reference
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#222429] bg-[#0B0C0E] py-8 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-[#71717A] sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <BrandMark size="sm" />
            <span className="font-medium text-[#D4D4D8]">ClearLedger</span>
            <span>· Event-Driven Payment Gateway &amp; Ledger Engine</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/docs" className="hover:text-[#D4D4D8] transition-colors">
              API Reference
            </Link>
            <Link to="/connect" className="hover:text-[#D4D4D8] transition-colors">
              Merchant Console
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

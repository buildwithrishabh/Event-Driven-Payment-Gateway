import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Code2,
  Copy,
  CreditCard,
  Landmark,
  Lock,
  Menu,
  QrCode,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import BrandMark from "../components/ui/BrandMark.jsx";
import { buttonClassName } from "../components/ui/Button.jsx";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Connect store",
    summary: "Verify your work email and configure webhook endpoints inside Settings.",
    detail:
      "Sign up with your business email, verify via link, and generate scoped SHA-256 server API keys whenever your backend is ready.",
    meta: "merchant: Kaveri Specialty Coffee · status: ACTIVE",
  },
  {
    step: "02",
    title: "Create checkout link",
    summary: "Generate a hosted INR checkout page with an Idempotency-Key.",
    detail:
      "Create a payment from the dashboard or API. ClearLedger creates the Razorpay order and serves a mobile-ready checkout link.",
    meta: "POST /v1/payments · order_Q9mK4xLp29v",
  },
  {
    step: "03",
    title: "Track live UPI/Card payment",
    summary: "Verify signatures before any rupee is marked settled.",
    detail:
      "Customers pay via UPI, Cards, NetBanking, or Wallets. Webhook and verify handlers validate HMAC signatures before updating status.",
    meta: "arjun.mehta@okicici · UTR 431908271645",
  },
  {
    step: "04",
    title: "Settle or refund",
    summary: "Every credit and debit is appended to an immutable ledger.",
    detail:
      "Review net settled balance in real time and issue full or partial refunds with atomic over-refund protection.",
    meta: "LEDGER: +₹2,499.00 credit · -₹500.00 debit",
  },
];

const SAMPLE_PAYMENTS = [
  {
    id: "pay_67114686",
    orderId: "order_Q9mK4xLp29v",
    customerName: "Arjun Mehta",
    handle: "arjun.mehta@okicici",
    method: "UPI",
    utr: "UTR 431908271645",
    amount: 249900,
    status: "SUCCEEDED",
    time: "Today, 10:42 AM IST",
  },
  {
    id: "pay_67114592",
    orderId: "order_Q9mK1zRt84m",
    customerName: "Priya Nair",
    handle: "priya.nair@ybl",
    method: "UPI",
    utr: "Pending bank confirmation",
    amount: 89900,
    status: "PROCESSING",
    time: "Today, 10:35 AM IST",
  },
  {
    id: "pay_67114410",
    orderId: "order_Q9mJ7pNw02c",
    customerName: "Rohan Kapoor",
    handle: "rohan.kapoor@hdfcbank",
    method: "Card · •••• 4821",
    utr: "UTR 431907910382",
    amount: 145000,
    status: "SUCCEEDED",
    refundedAmount: 50000,
    time: "Today, 09:18 AM IST",
  },
];

const SAMPLE_LEDGER = [
  {
    id: "led_99184a",
    ref: "order_Q9mK4xLp29v",
    description: "Payment settled · arjun.mehta@okicici",
    type: "CREDIT",
    amount: 249900,
    time: "Today, 10:42 AM IST",
  },
  {
    id: "led_99173c",
    ref: "rfnd_P4nT8wQs11k",
    description: "Partial refund · UTR 431908112904",
    type: "DEBIT",
    amount: 50000,
    time: "Today, 09:45 AM IST",
  },
  {
    id: "led_99161b",
    ref: "order_Q9mJ7pNw02c",
    description: "Payment settled · rohan.kapoor@hdfcbank",
    type: "CREDIT",
    amount: 145000,
    time: "Today, 09:18 AM IST",
  },
];

const CHECKOUT_METHODS = [
  { id: "upi", label: "UPI", sub: "QR / VPA", icon: Smartphone },
  { id: "card", label: "Cards", sub: "Visa · RuPay", icon: CreditCard },
  { id: "netbanking", label: "NetBanking", sub: "HDFC · ICICI", icon: Landmark },
  { id: "wallet", label: "Wallets", sub: "PhonePe · PayZapp", icon: Wallet },
];

const SAFEGUARDS = [
  {
    title: "Idempotent payment & refund creation",
    detail:
      "Client retries with the same Idempotency-Key return the original order atomically without creating duplicate charges.",
  },
  {
    title: "Signature-verified settlement",
    detail:
      "Razorpay checkout signatures and webhook HMAC-SHA256 payloads are verified before any ledger credit is recorded.",
  },
  {
    title: "Scoped server API keys",
    detail:
      "Dashboard sessions use HttpOnly refresh cookies, while server keys are SHA-256 hashed and immediately revocable in Redis.",
  },
  {
    title: "Automated background reconciliation",
    detail:
      "Interrupted checkouts and delayed bank callbacks are reconciled in the background so your ledger matches Razorpay.",
  },
];

const CODE_SNIPPETS = {
  curl: `curl -X POST https://api.clearledger.in/v1/payments \\
  -H "x-api-key: key_live_9f8a2c4e1b7d..." \\
  -H "Idempotency-Key: ord_kaveri_2026_0942" \\
  -H "Content-Type: application/json" \\
  -d '{
    "amount": 249900,
    "currency": "INR",
    "customerName": "Arjun Mehta",
    "customerEmail": "arjun.mehta@okicici"
  }'`,
  node: `const res = await fetch("https://api.clearledger.in/v1/payments", {
  method: "POST",
  headers: {
    "x-api-key": process.env.CLEARLEDGER_API_KEY,
    "Idempotency-Key": "ord_kaveri_2026_0942",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    amount: 249900, // ₹2,499.00 in paise
    currency: "INR",
    customerName: "Arjun Mehta",
    customerEmail: "arjun.mehta@okicici",
  }),
});
const { checkoutUrl, razorpayOrderId } = await res.json();`,
};

/** Renders INR minor units with tabular-nums and .00 decimal cents at opacity-60. */
function MoneyDisplay({ minor, sign = "", className = "" }) {
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(minor) / 100);
  const [whole, cents] = formatted.split(".");

  return (
    <span className={`tabular-nums ${className}`}>
      {sign}₹{whole}
      <span className="opacity-60">.{cents}</span>
    </span>
  );
}

function StatusPill({ status }) {
  const styles = {
    SUCCEEDED: "border-emerald-500/20 bg-emerald-500/10 text-[#10B981]",
    PROCESSING: "border-amber-500/20 bg-amber-500/10 text-[#F59E0B]",
    FAILED: "border-rose-500/20 bg-rose-500/10 text-[#F43F5E]",
  };
  const labels = {
    SUCCEEDED: "Settled",
    PROCESSING: "Processing",
    FAILED: "Failed",
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${
        styles[status] || "border-white/[0.08] bg-white/[0.04] text-zinc-300"
      }`}
    >
      {labels[status] || status}
    </span>
  );
}

function Reveal({ children, delay = 0, className = "" }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(() => {
    if (typeof window === "undefined") return true;
    return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  });

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -32px 0px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div
      ref={ref}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
      className={`reveal ${visible ? "reveal-visible" : ""} ${className}`}
    >
      {children}
    </div>
  );
}

export default function LandingPage() {
  const { isConnected } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState("payments");
  const [selectedSampleId, setSelectedSampleId] = useState(SAMPLE_PAYMENTS[0].id);
  const [activeWorkflowIdx, setActiveWorkflowIdx] = useState(0);
  const [checkoutMethod, setCheckoutMethod] = useState("upi");
  const [refundDraftRupees, setRefundDraftRupees] = useState("1200");
  const [codeTab, setCodeTab] = useState("curl");
  const [copiedCode, setCopiedCode] = useState(false);

  const consolePath = isConnected ? "/" : "/connect";
  const consoleLabel = isConnected ? "Open Console" : "Connect Store";
  const selectedSample =
    SAMPLE_PAYMENTS.find((p) => p.id === selectedSampleId) || SAMPLE_PAYMENTS[0];
  const activeStep = WORKFLOW_STEPS[activeWorkflowIdx];

  const paidMinor = 145000;
  const refundedMinor = 50000;
  const remainingMinor = paidMinor - refundedMinor; // ₹950.00
  const draftMinor = Math.round((Number(refundDraftRupees) || 0) * 100);
  const exceedsRemaining = draftMinor > remainingMinor;

  async function handleCopySnippet() {
    try {
      await navigator.clipboard.writeText(CODE_SNIPPETS[codeTab]);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  }

  return (
    <div className="relative min-h-screen bg-[#09090B] text-zinc-300 flex flex-col overflow-x-clip">
      {/* Subtle architectural hairline grid masked radially at top */}
      <div
        className="pointer-events-none fixed inset-0 bg-grid-pattern bg-grid-32 [mask-image:radial-gradient(ellipse_80%_50%_at_50%_0%,black_20%,transparent_75%)]"
        aria-hidden="true"
      />

      {/* Sticky Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#09090B]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link to="/landing" className="flex items-center gap-2.5 shrink-0">
            <BrandMark size="sm" />
            <span className="text-sm font-semibold tracking-tight text-[#FAFAFA]">ClearLedger</span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-xs font-medium text-zinc-400"
          >
            <a
              href="#workflow"
              className="transition-colors duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:text-[#FAFAFA]"
            >
              How it works
            </a>
            <a
              href="#features"
              className="transition-colors duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:text-[#FAFAFA]"
            >
              Console
            </a>
            <a
              href="#trust"
              className="transition-colors duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:text-[#FAFAFA]"
            >
              Architecture
            </a>
            <Link
              to="/docs"
              className="transition-colors duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:text-[#FAFAFA]"
            >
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
            className="grid h-10 w-10 place-items-center rounded-lg border border-white/[0.08] bg-[#111114] text-zinc-200 md:hidden hover:bg-[#18181B] transition-colors duration-150"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-white/[0.07] bg-[#111114] px-4 py-4 md:hidden animate-fade-in">
            <nav className="flex flex-col space-y-1">
              <a
                href="#workflow"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-zinc-300 hover:bg-white/[0.05]"
              >
                How it works
              </a>
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-zinc-300 hover:bg-white/[0.05]"
              >
                Console
              </a>
              <a
                href="#trust"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-zinc-300 hover:bg-white/[0.05]"
              >
                Architecture
              </a>
              <Link
                to="/docs"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-zinc-300 hover:bg-white/[0.05]"
              >
                API Reference
              </Link>
            </nav>
            <div className="mt-3 pt-3 border-t border-white/[0.07] flex flex-col gap-2">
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

      <main className="relative z-10 flex-1">
        {/* 1. Hero: 12-Col Split + Interactive Ledger Console */}
        <section className="border-b border-white/[0.07]">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
            <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-6 space-y-6">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.07] bg-[#111114] px-3 py-1 text-xs font-medium text-zinc-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Indian B2B Payments &amp; Double-Entry Ledger
                </div>

                <h1 className="text-3xl font-semibold tracking-[-0.03em] leading-[1.08] text-[#FAFAFA] sm:text-4xl lg:text-[2.75rem]">
                  Accept payments, issue refunds, and reconcile every rupee.
                </h1>

                <p className="max-w-lg text-sm leading-relaxed text-zinc-400 sm:text-base">
                  Create hosted Razorpay checkout links in seconds, verify every UPI and card
                  settlement cryptographically, and track an immutable credit-debit ledger.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    to={consolePath}
                    className={buttonClassName({ variant: "primary", size: "lg", className: "group" })}
                  >
                    {consoleLabel}
                    <ArrowRight className="h-4 w-4 transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5" />
                  </Link>
                  <Link
                    to="/docs"
                    className={buttonClassName({ variant: "secondary", size: "lg" })}
                  >
                    <Code2 className="h-4 w-4" />
                    Read API Docs
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 font-mono text-[11px] text-zinc-500">
                  <span>UPI · Cards · NetBanking</span>
                  <span>HMAC-SHA256 Webhooks</span>
                  <span>INR Minor-Unit Precision</span>
                </div>
              </div>

              {/* Right: Interactive Hero Ledger Widget */}
              <div className="min-w-0 lg:col-span-6">
                <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#111114] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_24px_56px_-18px_rgba(0,0,0,0.85)]">
                  {/* Topbar with Interactive Tabs */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-[#0D0D10] px-4 py-2.5">
                    <div
                      className="flex items-center gap-1 rounded-lg border border-white/[0.06] bg-[#09090B] p-0.5"
                      role="tablist"
                      aria-label="Console preview"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={previewTab === "payments"}
                        onClick={() => setPreviewTab("payments")}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                          previewTab === "payments"
                            ? "bg-[#18181B] text-[#FAFAFA] ring-1 ring-inset ring-white/[0.08]"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        Payments
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={previewTab === "balance"}
                        onClick={() => setPreviewTab("balance")}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                          previewTab === "balance"
                            ? "bg-[#18181B] text-[#FAFAFA] ring-1 ring-inset ring-white/[0.08]"
                            : "text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        Balance History
                      </button>
                    </div>

                    <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-400">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      <span>Kaveri Specialty Coffee</span>
                    </div>
                  </div>

                  {/* KPI Summary Strip */}
                  <div className="grid grid-cols-3 divide-x divide-white/[0.06] border-b border-white/[0.06] bg-[#0D0D10]/50">
                    <div className="px-4 py-3">
                      <p className="text-[11px] text-zinc-500">Net Settled</p>
                      <p className="mt-1 font-mono text-sm font-semibold text-[#FAFAFA]">
                        <MoneyDisplay minor={344900} />
                      </p>
                    </div>
                    <div className="px-4 py-3">
                      <p className="text-[11px] text-zinc-500">Gross Credits</p>
                      <p className="mt-1 font-mono text-sm font-semibold text-[#10B981]">
                        <MoneyDisplay minor={394900} sign="+" />
                      </p>
                    </div>
                    <div className="px-4 py-3">
                      <p className="text-[11px] text-zinc-500">Refunds</p>
                      <p className="mt-1 font-mono text-sm font-semibold text-[#F43F5E]">
                        <MoneyDisplay minor={50000} sign="-" />
                      </p>
                    </div>
                  </div>

                  {/* Interactive Tab Body */}
                  {previewTab === "payments" ? (
                    <div>
                      <div className="divide-y divide-white/[0.05]">
                        {SAMPLE_PAYMENTS.map((row) => {
                          const isSelected = row.id === selectedSample.id;
                          return (
                            <button
                              key={row.id}
                              type="button"
                              onClick={() => setSelectedSampleId(row.id)}
                              className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                                isSelected ? "bg-white/[0.04]" : "hover:bg-white/[0.025]"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="truncate text-xs font-medium text-[#FAFAFA]">
                                    {row.customerName}
                                  </span>
                                  <StatusPill status={row.status} />
                                </div>
                                <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-500">
                                  {row.orderId} · {row.handle}
                                </p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="font-mono text-xs font-medium text-[#FAFAFA]">
                                  <MoneyDisplay minor={row.amount} />
                                </p>
                                <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
                                  {row.time}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Transaction Inspector Footer */}
                      <div className="border-t border-white/[0.06] bg-[#0D0D10] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                        <span className="text-zinc-400">
                          {selectedSample.method} ·{" "}
                          <span className="text-zinc-300">{selectedSample.utr}</span>
                        </span>
                        <span className="text-zinc-500">{selectedSample.id}</span>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="divide-y divide-white/[0.05]">
                        {SAMPLE_LEDGER.map((entry) => {
                          const isCredit = entry.type === "CREDIT";
                          return (
                            <div
                              key={entry.id}
                              className="flex items-center justify-between gap-3 px-4 py-3 transition-colors duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-white/[0.025]"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                                      isCredit
                                        ? "border-emerald-500/20 bg-emerald-500/10 text-[#10B981]"
                                        : "border-rose-500/20 bg-rose-500/10 text-[#F43F5E]"
                                    }`}
                                  >
                                    {entry.type}
                                  </span>
                                  <span className="truncate font-mono text-xs text-zinc-200">
                                    {entry.ref}
                                  </span>
                                </div>
                                <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                                  {entry.description}
                                </p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p
                                  className={`font-mono text-xs font-medium ${
                                    isCredit ? "text-[#10B981]" : "text-[#F43F5E]"
                                  }`}
                                >
                                  <MoneyDisplay
                                    minor={entry.amount}
                                    sign={isCredit ? "+" : "-"}
                                  />
                                </p>
                                <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
                                  {entry.time}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <div className="border-t border-white/[0.06] bg-[#0D0D10] px-4 py-2.5 flex items-center justify-between font-mono text-[11px] text-zinc-500">
                        <span>Append-only journal</span>
                        <span>Balance = Σ Credits − Σ Debits</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Interactive 4-Step Horizontal Stepper */}
        <section id="workflow" className="border-b border-white/[0.07]">
          <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6 lg:px-8">
            <Reveal>
              <div className="max-w-2xl space-y-3">
                <p className="font-mono text-xs font-medium uppercase tracking-wider text-zinc-400">
                  Workflow
                </p>
                <h2 className="text-2xl font-semibold tracking-[-0.03em] leading-[1.08] text-[#FAFAFA] sm:text-3xl">
                  From checkout link to settled ledger in four steps.
                </h2>
              </div>
            </Reveal>

            <div className="mt-12">
              {/* Horizontal Stepper Track */}
              <div className="relative grid gap-3 md:grid-cols-4 md:gap-0">
                {/* Connecting hairline rule on desktop */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none hidden md:block absolute top-5 left-[12.5%] right-[12.5%] h-px bg-white/[0.08]"
                />
                {WORKFLOW_STEPS.map((item, idx) => {
                  const isActive = idx === activeWorkflowIdx;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => setActiveWorkflowIdx(idx)}
                      onMouseEnter={() => setActiveWorkflowIdx(idx)}
                      className="group relative flex flex-col items-start md:items-center md:text-center px-3 py-2 text-left transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]"
                    >
                      <span
                        className={`relative z-10 grid h-10 w-10 place-items-center rounded-full border font-mono text-xs font-semibold transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                          isActive
                            ? "border-[#FAFAFA] bg-[#FAFAFA] text-[#09090B] shadow-[0_0_0_4px_rgba(255,255,255,0.06)]"
                            : "border-white/[0.1] bg-[#111114] text-zinc-400 group-hover:border-white/[0.2] group-hover:text-zinc-200"
                        }`}
                      >
                        {item.step}
                      </span>
                      <span
                        className={`mt-3 text-sm font-medium transition-colors duration-150 ${
                          isActive ? "text-[#FAFAFA]" : "text-zinc-400 group-hover:text-zinc-200"
                        }`}
                      >
                        {item.title}
                      </span>
                      <span className="mt-1 text-xs leading-relaxed text-zinc-500">
                        {item.summary}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Step Detail Strip */}
              <div className="mt-8 rounded-xl border border-white/[0.07] bg-[#111114] p-5 sm:p-6 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="space-y-1.5 max-w-2xl">
                    <p className="font-mono text-[11px] font-medium text-zinc-400">
                      STEP {activeStep.step} · {activeStep.title.toUpperCase()}
                    </p>
                    <p className="text-sm leading-relaxed text-zinc-200">{activeStep.detail}</p>
                  </div>
                  <div className="shrink-0 rounded-lg border border-white/[0.07] bg-[#09090B] px-3 py-2 font-mono text-[11px] text-zinc-300">
                    {activeStep.meta}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Interactive Feature Previews (Checkout Sheet & Refund Guardrail) */}
        <section id="features" className="border-b border-white/[0.07]">
          <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6 lg:px-8 space-y-24">
            {/* Feature A: Hosted Checkout Link Preview */}
            <Reveal>
              <div className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-12">
                <div className="lg:col-span-5 space-y-4">
                  <p className="font-mono text-xs font-medium uppercase tracking-wider text-zinc-400">
                    Hosted Checkout
                  </p>
                  <h2 className="text-2xl font-semibold tracking-[-0.03em] leading-[1.08] text-[#FAFAFA] sm:text-3xl">
                    Ready-to-pay checkout sheets for every order.
                  </h2>
                  <p className="text-sm leading-relaxed text-zinc-400">
                    Share a checkout URL over WhatsApp, email, or your storefront. Customers pay
                    via UPI QR, Cards, NetBanking, or Wallets with signature verification built in.
                  </p>
                </div>

                <div className="lg:col-span-7">
                  <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#111114] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
                    {/* Merchant Header */}
                    <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#0D0D10] px-5 py-3.5">
                      <div>
                        <p className="text-sm font-semibold text-[#FAFAFA]">
                          Kaveri Specialty Coffee
                        </p>
                        <p className="font-mono text-[11px] text-zinc-500">
                          order_Q9mK4xLp29v · Estate Roast Bundle (2 kg)
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-base font-semibold text-[#FAFAFA]">
                          <MoneyDisplay minor={249900} />
                        </p>
                        <p className="font-mono text-[10px] text-emerald-400">GST Included</p>
                      </div>
                    </div>

                    {/* Interactive Method Selector */}
                    <div className="p-5 space-y-4">
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {CHECKOUT_METHODS.map((m) => {
                          const Icon = m.icon;
                          const selected = checkoutMethod === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setCheckoutMethod(m.id)}
                              className={`flex flex-col items-start rounded-lg border p-3 text-left transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                                selected
                                  ? "border-blue-500/50 bg-blue-500/10 text-[#FAFAFA]"
                                  : "border-white/[0.07] bg-[#09090B] text-zinc-400 hover:border-white/[0.15] hover:text-zinc-200"
                              }`}
                            >
                              <Icon className="h-4 w-4 mb-2" />
                              <span className="text-xs font-medium">{m.label}</span>
                              <span className="text-[10px] text-zinc-500">{m.sub}</span>
                            </button>
                          );
                        })}
                      </div>

                      {checkoutMethod === "upi" ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.07] bg-[#09090B] px-4 py-3">
                          <div className="flex items-center gap-3">
                            <span className="grid h-9 w-9 place-items-center rounded-md border border-white/[0.08] bg-[#111114] text-zinc-200">
                              <QrCode className="h-4 w-4" />
                            </span>
                            <div>
                              <p className="text-xs font-medium text-zinc-200">
                                Instant UPI Collect / QR
                              </p>
                              <p className="font-mono text-[11px] text-zinc-500">
                                VPA: arjun.mehta@okicici
                              </p>
                            </div>
                          </div>
                          <span className="rounded border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-[#10B981]">
                            0% UPI MDR
                          </span>
                        </div>
                      ) : (
                        <div className="rounded-lg border border-white/[0.07] bg-[#09090B] px-4 py-3 font-mono text-xs text-zinc-400">
                          Selected rail: {checkoutMethod.toUpperCase()} · Razorpay Standard Checkout
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-3 pt-1">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-500">
                          <Lock className="h-3 w-3" />
                          256-bit TLS · Razorpay Verified
                        </span>
                        <span className={buttonClassName({ variant: "primary", size: "md" })}>
                          Pay <MoneyDisplay minor={249900} />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </Reveal>

            {/* Feature B: Refund Guardrail Card */}
            <Reveal>
              <div className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-12">
                <div className="lg:col-span-7 order-2 lg:order-1">
                  <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#111114] p-5 sm:p-6 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-mono text-xs font-medium text-[#FAFAFA]">
                          order_Q9mJ7pNw02c · Rohan Kapoor
                        </p>
                        <p className="font-mono text-[11px] text-zinc-500">
                          Atomic Refund Guardrail · UTR 431907910382
                        </p>
                      </div>
                      <span className="rounded-md border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-[#F59E0B]">
                        Partially Refunded
                      </span>
                    </div>

                    {/* Visual Progress Bar */}
                    <div className="space-y-2">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#09090B] border border-white/[0.06]">
                        <div
                          className="h-full bg-[#F43F5E]"
                          style={{ width: `${(refundedMinor / paidMinor) * 100}%` }}
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                        <div>
                          <p className="text-[10px] text-zinc-500 uppercase">Paid</p>
                          <p className="mt-0.5 font-medium text-[#FAFAFA]">
                            <MoneyDisplay minor={paidMinor} />
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-zinc-500 uppercase">Refunded</p>
                          <p className="mt-0.5 font-medium text-[#F43F5E]">
                            <MoneyDisplay minor={refundedMinor} />
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] text-zinc-500 uppercase">Remaining</p>
                          <p className="mt-0.5 font-medium text-[#10B981]">
                            <MoneyDisplay minor={remainingMinor} />
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Interactive Over-refund Clamp Demo */}
                    <div className="rounded-lg border border-white/[0.07] bg-[#09090B] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="refund-guardrail-demo"
                          className="text-xs font-medium text-zinc-300"
                        >
                          Test refund amount (INR)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setRefundDraftRupees("450")}
                            className="rounded border border-white/[0.08] bg-[#111114] px-2 py-0.5 font-mono text-[10px] text-zinc-300 hover:border-white/[0.2]"
                          >
                            ₹450
                          </button>
                          <button
                            type="button"
                            onClick={() => setRefundDraftRupees("1200")}
                            className="rounded border border-white/[0.08] bg-[#111114] px-2 py-0.5 font-mono text-[10px] text-zinc-300 hover:border-white/[0.2]"
                          >
                            ₹1,200
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          id="refund-guardrail-demo"
                          type="number"
                          min="1"
                          value={refundDraftRupees}
                          onChange={(e) => setRefundDraftRupees(e.target.value)}
                          className={`h-9 flex-1 rounded-lg border bg-[#111114] px-3 font-mono text-xs tabular-nums text-[#FAFAFA] focus:outline-none ${
                            exceedsRemaining ? "border-rose-500/60" : "border-white/[0.08]"
                          }`}
                        />
                        <button
                          type="button"
                          disabled={exceedsRemaining || draftMinor <= 0}
                          className={buttonClassName({ variant: "primary", size: "sm" })}
                        >
                          Issue Refund
                        </button>
                      </div>

                      {exceedsRemaining ? (
                        <p className="font-mono text-[11px] text-[#F43F5E]">
                          Blocked: exceeds remaining refundable balance of ₹950.00
                        </p>
                      ) : (
                        <p className="font-mono text-[11px] text-[#10B981]">
                          Valid: remaining balance after refund will be{" "}
                          <MoneyDisplay minor={remainingMinor - Math.max(0, draftMinor)} />
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 order-1 lg:order-2 space-y-4">
                  <p className="font-mono text-xs font-medium uppercase tracking-wider text-zinc-400">
                    Refund Protection
                  </p>
                  <h2 className="text-2xl font-semibold tracking-[-0.03em] leading-[1.08] text-[#FAFAFA] sm:text-3xl">
                    Over-refunding is mathematically blocked.
                  </h2>
                  <p className="text-sm leading-relaxed text-zinc-400">
                    Even under concurrent API calls, ClearLedger uses atomic conditional updates so
                    total refunded paise can never exceed the settled payment amount.
                  </p>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* 4. Architecture & Operational Safeguards */}
        <section id="trust" className="border-b border-white/[0.07]">
          <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6 lg:px-8">
            <Reveal>
              <div className="max-w-2xl space-y-3">
                <p className="font-mono text-xs font-medium uppercase tracking-wider text-zinc-400">
                  Architecture
                </p>
                <h2 className="text-2xl font-semibold tracking-[-0.03em] leading-[1.08] text-[#FAFAFA] sm:text-3xl">
                  Built for financial correctness, not best-effort webhooks.
                </h2>
              </div>
            </Reveal>

            <div className="mt-12 grid gap-4 sm:grid-cols-2">
              {SAFEGUARDS.map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-white/[0.07] bg-[#111114] p-6 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]"
                >
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <div>
                      <h3 className="text-sm font-semibold text-[#FAFAFA]">{item.title}</h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{item.detail}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. Single Split Developer + Merchant Closing Section */}
        <section>
          <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6 lg:px-8">
            <div className="grid gap-10 rounded-2xl border border-white/[0.07] bg-[#111114] p-6 sm:p-10 lg:grid-cols-12 lg:items-center shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]">
              <div className="lg:col-span-5 space-y-5">
                <p className="font-mono text-xs font-medium uppercase tracking-wider text-zinc-400">
                  Start Building
                </p>
                <h2 className="text-2xl font-semibold tracking-[-0.03em] leading-[1.08] text-[#FAFAFA] sm:text-3xl">
                  Launch merchant checkout in minutes.
                </h2>
                <p className="text-sm leading-relaxed text-zinc-400">
                  Onboard your store in the dashboard, generate a scoped server key, and create your
                  first Razorpay order with a single idempotent request.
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
                    API Reference
                  </Link>
                </div>
              </div>

              <div className="min-w-0 lg:col-span-7">
                <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#09090B]">
                  <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#0D0D10] px-4 py-2">
                    <div className="flex items-center gap-1">
                      {["curl", "node"].map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => setCodeTab(lang)}
                          className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition-all duration-150 ${
                            codeTab === lang
                              ? "bg-[#18181B] text-[#FAFAFA] ring-1 ring-inset ring-white/[0.08]"
                              : "text-zinc-500 hover:text-zinc-300"
                          }`}
                        >
                          {lang === "curl" ? "cURL" : "Node.js"}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleCopySnippet}
                      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-mono text-[11px] text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200 transition-colors duration-150"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-zinc-300">
                    <code>{CODE_SNIPPETS[codeTab]}</code>
                  </pre>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/[0.07] bg-[#09090B]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <span className="text-xs font-medium text-zinc-400">
              ClearLedger · Event-Driven Payment Gateway &amp; Ledger Engine
            </span>
          </div>
          <div className="flex items-center gap-5 font-mono text-xs text-zinc-500">
            <Link to="/docs" className="hover:text-zinc-300 transition-colors">
              Docs
            </Link>
            <Link to="/connect" className="hover:text-zinc-300 transition-colors">
              Console
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

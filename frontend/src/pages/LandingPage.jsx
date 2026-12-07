import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  CreditCard,
  Lock,
  Menu,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import BrandMark from "../components/ui/BrandMark.jsx";
import { buttonClassName } from "../components/ui/Button.jsx";
import { PAYMENT_STATUS_STYLES, statusStyle } from "../lib/constants.js";
import { formatMoney } from "../lib/format.js";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Connect your store",
    description:
      "Create your store account in seconds and receive your private access key to sign in.",
    outcome: "Store profile active · Ready to create checkout links",
  },
  {
    step: "02",
    title: "Accept a payment",
    description:
      "Generate a checkout link from your dashboard or website and let customers pay via Razorpay.",
    outcome: "Hosted checkout · UPI, Cards, NetBanking, Wallets",
  },
  {
    step: "03",
    title: "Track & refund",
    description:
      "Watch payments move from pending to paid, and issue full or partial refunds whenever needed.",
    outcome: "Real-time status · Full or partial refund tracking",
  },
  {
    step: "04",
    title: "Review your balance",
    description:
      "See every payment collected and every refund deducted in one clear, permanent balance history.",
    outcome: "Derived balance · Credits minus debits",
  },
];

const SAMPLE_PAYMENTS = [
  {
    id: "pay_67114686",
    customerName: "Aarav Mehta",
    customerEmail: "aarav@example.com",
    amount: 249900,
    currency: "INR",
    status: "SUCCEEDED",
    time: "2m ago",
  },
  {
    id: "pay_67114592",
    customerName: "Priya Nair",
    customerEmail: "priya@store.in",
    amount: 89900,
    currency: "INR",
    status: "PROCESSING",
    time: "9m ago",
  },
  {
    id: "pay_67114410",
    customerName: "Rohan Kapoor",
    customerEmail: "rohan@kapoor.co",
    amount: 145000,
    currency: "INR",
    status: "SUCCEEDED",
    time: "1h ago",
    refundedAmount: 50000,
  },
];

const MERCHANT_SAFEGUARDS = [
  {
    title: "No duplicate charges on retries",
    detail:
      "If a customer or app retries the same payment request during a slow connection, ClearLedger returns the original payment instead of charging twice.",
  },
  {
    title: "Confirmed before your balance updates",
    detail:
      "Every payment confirmation is verified before a transaction is marked paid and added to your store balance.",
  },
  {
    title: "Protected store access",
    detail:
      "Each store gets its own access key. ClearLedger stores only a one-way hash of your key, never the plain secret.",
  },
  {
    title: "Recovery for interrupted payments",
    detail:
      "If a customer closes checkout mid-way or a confirmation is delayed, background checks sync the latest status from Razorpay.",
  },
];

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
  const [previewTab, setPreviewTab] = useState("payments"); // payments | balance
  const [selectedSampleId, setSelectedSampleId] = useState(SAMPLE_PAYMENTS[0].id);
  const [activeWorkflowIdx, setActiveWorkflowIdx] = useState(0);
  const [tilt, setTilt] = useState({ x: 0, y: 0, px: 0, py: 0, active: false });

  const consolePath = isConnected ? "/" : "/connect";
  const consoleLabel = isConnected ? "Open Console" : "Connect Store";
  const selectedSample =
    SAMPLE_PAYMENTS.find((p) => p.id === selectedSampleId) || SAMPLE_PAYMENTS[0];

  function handlePreviewPointerMove(e) {
    if (typeof window === "undefined") return;
    const canHover = window.matchMedia?.("(hover: hover) and (pointer: fine)")?.matches;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (!canHover || reduced) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5; // -0.5 to 0.5
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      x: Number((-ny * 5).toFixed(2)), // max ±2.5deg
      y: Number((nx * 6).toFixed(2)),  // max ±3deg
      px: nx,
      py: ny,
      active: true,
    });
  }

  function handlePreviewPointerLeave() {
    setTilt({ x: 0, y: 0, px: 0, py: 0, active: false });
  }

  return (
    <div className="min-h-screen bg-[#0B0C0E] text-[#D4D4D8] flex flex-col">
      {/* Navigation */}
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
            <a href="#workflow" className="hover:text-[#FAFAFA] transition-colors">
              How it works
            </a>
            <a href="#features" className="hover:text-[#FAFAFA] transition-colors">
              Features
            </a>
            <a href="#trust" className="hover:text-[#FAFAFA] transition-colors">
              Trust
            </a>
            <Link to="/docs" className="hover:text-[#FAFAFA] transition-colors">
              For Developers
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
                href="#workflow"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[#D4D4D8] hover:bg-[#1A1C21]"
              >
                How it works
              </a>
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[#D4D4D8] hover:bg-[#1A1C21]"
              >
                Features
              </a>
              <a
                href="#trust"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[#D4D4D8] hover:bg-[#1A1C21]"
              >
                Trust
              </a>
              <Link
                to="/docs"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-[#D4D4D8] hover:bg-[#1A1C21]"
              >
                For Developers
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
        {/* 1. Hero: Merchant Benefit + Realistic Console Preview */}
        <section className="border-b border-[#222429]">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
            <div className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-12">
              <div className="lg:col-span-6 space-y-6">
                <p className="hero-enter text-xs font-medium text-indigo-400">
                  Merchant Payments &amp; Balance Console
                </p>

                <h1
                  className="hero-enter text-3xl font-semibold tracking-tight text-[#FAFAFA] sm:text-4xl lg:text-[2.65rem] lg:leading-[1.12]"
                  style={{ animationDelay: "60ms" }}
                >
                  Accept payments, issue refunds, and track your balance in one place.
                </h1>

                <p
                  className="hero-enter max-w-lg text-sm leading-relaxed text-[#A1A1AA] sm:text-base"
                  style={{ animationDelay: "120ms" }}
                >
                  Create hosted Razorpay checkout links in seconds, follow every customer payment
                  from pending to paid, and keep a clear record of every rupee received or refunded.
                </p>

                <div
                  className="hero-enter flex flex-wrap items-center gap-3 pt-1"
                  style={{ animationDelay: "170ms" }}
                >
                  <Link
                    to={consolePath}
                    className={buttonClassName({ variant: "primary", size: "lg", className: "group active:translate-y-px" })}
                  >
                    {consoleLabel}
                    <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </Link>
                  <a
                    href="#workflow"
                    className={buttonClassName({ variant: "secondary", size: "lg", className: "active:translate-y-px" })}
                  >
                    See how it works
                  </a>
                </div>
              </div>

              {/* Right: Layered 3D Merchant Console Preview */}
              <div
                className="hero-enter perspective-1200 min-w-0 lg:col-span-6"
                style={{ animationDelay: "140ms" }}
                onPointerMove={handlePreviewPointerMove}
                onPointerLeave={handlePreviewPointerLeave}
              >
                <div
                  className="preserve-3d relative overflow-hidden rounded-lg border border-[#282B33] bg-[#131417] shadow-[0_24px_56px_-18px_rgba(0,0,0,0.85),0_0_0_1px_rgba(255,255,255,0.05)]"
                  style={{
                    transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
                    transition: tilt.active
                      ? "transform 90ms ease-out, border-color 200ms ease"
                      : "transform 320ms cubic-bezier(0.22, 1, 0.36, 1), border-color 200ms ease",
                  }}
                >
                  {/* Subtle top hairline specular highlight */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/40 to-transparent"
                  />

                  {/* Preview Topbar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222429] bg-[#101114] px-4 py-2.5">
                    <div className="flex items-center gap-1" role="tablist" aria-label="Console preview">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={previewTab === "payments"}
                        onClick={() => setPreviewTab("payments")}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                          previewTab === "payments"
                            ? "bg-[#1E2026] text-[#FAFAFA]"
                            : "text-[#8E8E93] hover:text-[#D4D4D8]"
                        }`}
                      >
                        Payments
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={previewTab === "balance"}
                        onClick={() => setPreviewTab("balance")}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                          previewTab === "balance"
                            ? "bg-[#1E2026] text-[#FAFAFA]"
                            : "text-[#8E8E93] hover:text-[#D4D4D8]"
                        }`}
                      >
                        Balance History
                      </button>
                    </div>
                    <span className="text-[11px] text-[#71717A]">Sample console view</span>
                  </div>

                  {/* Summary Strip (gentle parallax layer) */}
                  <div
                    className="grid grid-cols-2 divide-x divide-[#1E2024] border-b border-[#222429] bg-[#111215]"
                    style={{
                      transform: `translate3d(${(tilt.px * 4).toFixed(1)}px, ${(tilt.py * 3).toFixed(1)}px, 8px)`,
                      transition: tilt.active
                        ? "transform 90ms ease-out"
                        : "transform 320ms cubic-bezier(0.22, 1, 0.36, 1)",
                    }}
                  >
                    <div className="p-4">
                      <p className="text-[11px] text-[#8E8E93]">Available balance</p>
                      <p className="mt-1 text-lg font-semibold text-[#FAFAFA] tabular-nums">
                        {formatMoney(344900, "INR")}
                      </p>
                    </div>
                    <div className="p-4">
                      <p className="text-[11px] text-[#8E8E93]">Total collected</p>
                      <p className="mt-1 text-lg font-semibold text-emerald-400 tabular-nums">
                        {formatMoney(394900, "INR")}
                      </p>
                    </div>
                  </div>

                  {previewTab === "payments" ? (
                    <div key="payments" className="animate-fade-in">
                      <div className="divide-y divide-[#1E2024]">
                        {SAMPLE_PAYMENTS.map((p) => {
                          const st = statusStyle(PAYMENT_STATUS_STYLES, p.status);
                          const isSelected = p.id === selectedSample.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setSelectedSampleId(p.id)}
                              aria-pressed={isSelected}
                              className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs transition-colors duration-150 ${
                                isSelected
                                  ? "bg-[#191B22]"
                                  : "hover:bg-[#17181C]"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-medium text-[#F4F4F5]">{p.customerName}</span>
                                  <span className={`chip text-[10px] ${st.className}`}>{st.label}</span>
                                </div>
                                <p className="mt-0.5 truncate text-[11px] text-[#71717A]">
                                  {p.customerEmail} · {p.time}
                                </p>
                              </div>
                              <div className="shrink-0 text-right tabular-nums">
                                <p className="font-semibold text-[#F4F4F5]">
                                  {formatMoney(p.amount, p.currency)}
                                </p>
                                {p.refundedAmount && (
                                  <p className="text-[10px] text-rose-400">
                                    -{formatMoney(p.refundedAmount, p.currency)} refunded
                                  </p>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#222429] bg-[#0F1013] px-4 py-2.5 text-[11px] text-[#8E8E93]">
                        <span>
                          Selected: <code className="font-mono text-indigo-400">{selectedSample.id}</code>
                        </span>
                        <span className="tabular-nums">
                          Net settled:{" "}
                          <strong className="font-medium text-[#E4E4E7]">
                            {formatMoney(
                              selectedSample.amount - (selectedSample.refundedAmount || 0),
                              selectedSample.currency,
                            )}
                          </strong>
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div key="balance" className="animate-fade-in divide-y divide-[#1E2024] text-xs">
                      <div className="flex items-center justify-between gap-3 px-4 py-3">
                        <div>
                          <p className="font-medium text-[#F4F4F5]">Payment collected · Aarav Mehta</p>
                          <p className="mt-0.5 text-[11px] text-[#71717A]">Credit · 2m ago</p>
                        </div>
                        <span className="font-semibold text-emerald-400 tabular-nums">
                          +{formatMoney(249900, "INR")}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 px-4 py-3">
                        <div>
                          <p className="font-medium text-[#F4F4F5]">Partial refund · Rohan Kapoor</p>
                          <p className="mt-0.5 text-[11px] text-[#71717A]">Debit · 35m ago</p>
                        </div>
                        <span className="font-semibold text-rose-400 tabular-nums">
                          -{formatMoney(50000, "INR")}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 px-4 py-3">
                        <div>
                          <p className="font-medium text-[#F4F4F5]">Payment collected · Rohan Kapoor</p>
                          <p className="mt-0.5 text-[11px] text-[#71717A]">Credit · 1h ago</p>
                        </div>
                        <span className="font-semibold text-emerald-400 tabular-nums">
                          +{formatMoney(145000, "INR")}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Merchant Workflow: Plain-Language 4-Step Journey */}
        <section id="workflow" className="border-b border-[#222429] bg-[#0D0E11] py-14 sm:py-16">
          <Reveal className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-indigo-400">How it works</p>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#FAFAFA] sm:text-3xl">
                From store setup to settled balance in four steps
              </h2>
            </div>

            <div className="mt-8 grid divide-y divide-[#222429] overflow-hidden rounded-lg border border-[#222429] bg-[#111215] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
              {WORKFLOW_STEPS.map((item, idx) => {
                const isActive = idx === activeWorkflowIdx;
                return (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => setActiveWorkflowIdx(idx)}
                    aria-pressed={isActive}
                    className={`flex flex-col items-start p-5 sm:p-6 text-left space-y-2 border-b border-[#222429] sm:border-b-0 transition-colors duration-150 ${
                      isActive
                        ? "bg-[#171922]"
                        : "hover:bg-[#15161B]"
                    }`}
                  >
                    <span
                      className={`font-mono text-xs font-semibold transition-colors ${
                        isActive ? "text-indigo-400" : "text-[#71717A]"
                      }`}
                    >
                      {item.step}
                    </span>
                    <h3 className="text-sm font-semibold text-[#F4F4F5]">{item.title}</h3>
                    <p className="text-xs leading-relaxed text-[#8E8E93]">{item.description}</p>
                  </button>
                );
              })}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#222429] bg-[#111215] px-4 py-2.5 text-xs">
              <span className="font-mono text-indigo-400">
                Step {WORKFLOW_STEPS[activeWorkflowIdx].step}
              </span>
              <span className="text-[#A1A1AA]">{WORKFLOW_STEPS[activeWorkflowIdx].outcome}</span>
            </div>
          </Reveal>
        </section>

        {/* 3. Product Features: Merchant-Visible Benefits with Real UI Previews */}
        <section id="features" className="border-b border-[#222429] py-14 sm:py-20">
          <div className="mx-auto max-w-6xl space-y-16 px-4 sm:px-6 lg:px-8">
            {/* Feature 1: Hosted Checkout & Payment Tracking */}
            <Reveal className="grid gap-8 lg:grid-cols-12 lg:items-center lg:gap-12">
              <div className="lg:col-span-5 space-y-3">
                <p className="text-xs font-medium text-indigo-400">Payment Tracking</p>
                <h2 className="text-2xl font-semibold tracking-tight text-[#FAFAFA]">
                  Share a checkout link and follow every payment live
                </h2>
                <p className="text-sm leading-relaxed text-[#8E8E93]">
                  Create a payment request with your customer&apos;s name, email, and amount.
                  ClearLedger hosts the checkout page with UPI, Cards, NetBanking, and Wallets via
                  Razorpay, and updates the payment status automatically.
                </p>
              </div>

              <div className="min-w-0 lg:col-span-7">
                <div className="hover-lift rounded-lg border border-[#222429] bg-[#131417] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2024] pb-3.5">
                    <div>
                      <p className="text-[11px] text-[#8E8E93]">Hosted checkout preview</p>
                      <p className="mt-0.5 text-xl font-semibold text-[#FAFAFA] tabular-nums">
                        {formatMoney(249900, "INR")}
                      </p>
                    </div>
                    <span className="chip border-amber-500/20 bg-amber-500/10 text-amber-400 text-[11px]">
                      Awaiting customer
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-center text-xs">
                    {[
                      { icon: Smartphone, label: "UPI" },
                      { icon: CreditCard, label: "Cards" },
                      { icon: ShieldCheck, label: "NetBanking" },
                      { icon: Wallet, label: "Wallets" },
                    ].map((m) => {
                      const Icon = m.icon;
                      return (
                        <div
                          key={m.label}
                          className="flex flex-col items-center gap-1.5 rounded-lg border border-[#222429] bg-[#101114] p-3"
                        >
                          <Icon className="h-4 w-4 text-indigo-400" />
                          <span className="font-medium text-[#E4E4E7]">{m.label}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-center gap-2 rounded-lg bg-indigo-600 py-2.5 text-xs font-medium text-white transition-colors duration-150 hover:bg-indigo-500">
                    <Lock className="h-3.5 w-3.5" />
                    Pay ₹2,499.00
                  </div>
                </div>
              </div>
            </Reveal>

            {/* Feature 2: Full & Partial Refunds */}
            <Reveal className="grid gap-8 border-t border-[#1E2024] pt-14 lg:grid-cols-12 lg:items-center lg:gap-12">
              <div className="min-w-0 order-2 lg:order-1 lg:col-span-7">
                <div className="hover-lift rounded-lg border border-[#222429] bg-[#131417] p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-[#1E2024] pb-3 text-xs">
                    <span className="font-medium text-[#F4F4F5]">Refund summary · Rohan Kapoor</span>
                    <span className="chip border-amber-500/20 bg-amber-500/10 text-amber-400 text-[10px]">
                      Partially Refunded
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
                    <div className="rounded-lg border border-[#222429] bg-[#101114] p-3">
                      <p className="text-[11px] text-[#71717A]">Paid</p>
                      <p className="mt-1 text-sm font-semibold text-[#FAFAFA]">₹1,450.00</p>
                    </div>
                    <div className="rounded-lg border border-[#222429] bg-[#101114] p-3">
                      <p className="text-[11px] text-[#71717A]">Refunded</p>
                      <p className="mt-1 text-sm font-semibold text-rose-400">₹500.00</p>
                    </div>
                    <div className="rounded-lg border border-[#222429] bg-[#101114] p-3">
                      <p className="text-[11px] text-[#71717A]">Remaining</p>
                      <p className="mt-1 text-sm font-semibold text-emerald-400">₹950.00</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="order-1 lg:order-2 lg:col-span-5 space-y-3">
                <p className="text-xs font-medium text-indigo-400">Refund Visibility</p>
                <h2 className="text-2xl font-semibold tracking-tight text-[#FAFAFA]">
                  Issue full or partial refunds without guesswork
                </h2>
                <p className="text-sm leading-relaxed text-[#8E8E93]">
                  Return the full amount or any partial balance directly from a payment&apos;s
                  detail page. ClearLedger tracks what has already been refunded so you never
                  accidentally refund more than the customer paid.
                </p>
              </div>
            </Reveal>

            {/* Feature 3: Balance History & Store Alerts */}
            <Reveal className="grid gap-8 border-t border-[#1E2024] pt-14 lg:grid-cols-12 lg:items-center lg:gap-12">
              <div className="lg:col-span-5 space-y-3">
                <p className="text-xs font-medium text-indigo-400">Ledger &amp; Alerts</p>
                <h2 className="text-2xl font-semibold tracking-tight text-[#FAFAFA]">
                  Every rupee accounted for, plus instant store alerts
                </h2>
                <p className="text-sm leading-relaxed text-[#8E8E93]">
                  Your store balance is always calculated from your complete credit and debit
                  history, and your analytics page breaks down gross volume, success rate, and
                  refund rate over 7, 30, or 90 days. Configure a store URL to get notified whenever
                  a payment succeeds or fails.
                </p>
              </div>

              <div className="min-w-0 lg:col-span-7">
                <div className="hover-lift divide-y divide-[#1E2024] rounded-lg border border-[#222429] bg-[#131417] text-xs">
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="font-medium text-[#F4F4F5]">Balance history</span>
                    <span className="text-[#71717A]">Credits &amp; debits</span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-3">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      <span className="text-[#D4D4D8]">Payment collected</span>
                    </div>
                    <span className="font-semibold text-emerald-400 tabular-nums">+₹2,499.00</span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-rose-400 ml-0.5 mr-1" />
                      <span className="text-[#D4D4D8]">Partial refund issued</span>
                    </div>
                    <span className="font-semibold text-rose-400 tabular-nums">-₹500.00</span>
                  </div>
                  <div className="flex items-center justify-between bg-[#101114] px-4 py-3">
                    <span className="font-medium text-[#A1A1AA]">Net store balance</span>
                    <span className="font-semibold text-[#FAFAFA] tabular-nums">₹1,999.00</span>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* 4. Trust Section: Plain-Language Merchant Safeguards */}
        <section id="trust" className="border-b border-[#222429] bg-[#0D0E11] py-14 sm:py-16">
          <Reveal className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-4 space-y-2">
                <p className="text-xs font-medium text-indigo-400">Built-in Safeguards</p>
                <h2 className="text-2xl font-semibold tracking-tight text-[#FAFAFA]">
                  Designed to keep your store records accurate
                </h2>
                <p className="text-xs leading-relaxed text-[#8E8E93]">
                  Practical protections built directly into the payment and ledger flow.
                </p>
              </div>

              <dl className="lg:col-span-8 divide-y divide-[#1E2024] border-y border-[#1E2024]">
                {MERCHANT_SAFEGUARDS.map((item) => (
                  <div
                    key={item.title}
                    className="grid gap-1.5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-6"
                  >
                    <dt className="sm:col-span-5 text-sm font-medium text-[#F4F4F5]">
                      {item.title}
                    </dt>
                    <dd className="sm:col-span-7 text-xs leading-relaxed text-[#8E8E93]">
                      {item.detail}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </Reveal>
        </section>

        {/* 5. Compact Secondary Section: For Developers */}
        <section className="border-b border-[#222429] py-10 sm:py-12">
          <Reveal className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-5 rounded-lg border border-[#222429] bg-[#111215] p-5 sm:flex-row sm:items-center sm:p-6">
              <div className="max-w-2xl space-y-1">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#8E8E93]">
                  For Developers
                </p>
                <h2 className="text-base font-semibold text-[#FAFAFA]">
                  Integrating ClearLedger into your own app or backend?
                </h2>
                <p className="text-xs leading-relaxed text-[#8E8E93]">
                  Use the REST API with <code className="font-mono text-[#D4D4D8]">x-api-key</code>{" "}
                  authentication, <code className="font-mono text-[#D4D4D8]">Idempotency-Key</code>{" "}
                  headers, and HMAC-signed webhooks.
                </p>
              </div>
              <Link
                to="/docs"
                className={buttonClassName({ variant: "secondary", size: "md", className: "shrink-0" })}
              >
                <Code2 className="h-4 w-4" />
                Read API Reference
              </Link>
            </div>
          </Reveal>
        </section>

        {/* 6. Final Merchant CTA */}
        <section className="py-14 sm:py-18">
          <Reveal className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
              <div className="max-w-xl space-y-1.5">
                <h2 className="text-2xl font-semibold tracking-tight text-[#FAFAFA]">
                  Start managing your store payments
                </h2>
                <p className="text-sm leading-relaxed text-[#8E8E93]">
                  Connect your store or create a new merchant account to start accepting payments
                  and tracking your balance.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Link to={consolePath} className={buttonClassName({ variant: "primary", size: "lg" })}>
                  {consoleLabel}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#222429] bg-[#0B0C0E] py-7 pb-[max(1.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-[#71717A] sm:flex-row sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-center gap-2 text-center">
            <BrandMark size="sm" />
            <span className="font-medium text-[#D4D4D8]">ClearLedger</span>
            <span>· Payments &amp; Balance Console</span>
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

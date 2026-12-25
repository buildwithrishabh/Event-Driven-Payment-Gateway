import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  CreditCard,
  KeyRound,
  Landmark,
  Layers,
  Lock,
  Menu,
  Moon,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sun,
  Terminal,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { useTheme } from "../context/ThemeContext.jsx";
import BrandMark from "../components/ui/BrandMark.jsx";
import { buttonClassName } from "../components/ui/Button.jsx";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Connect your store",
    summary: "Verify your business email, configure bank details, and generate scoped API keys.",
    detail:
      "Register in minutes, verify your email, and manage server API keys or webhook secrets directly from Settings with instant revocation.",
    event: "merchant.verified",
    meta: "Kaveri Specialty Coffee · KYC VERIFIED",
  },
  {
    step: "02",
    title: "Create a checkout",
    summary: "Generate a hosted INR checkout link with idempotent order creation.",
    detail:
      "Call POST /v1/payments or create a link from your dashboard. ClearLedger attaches an Idempotency-Key and initializes the Razorpay order.",
    event: "payment.created",
    meta: "Hosted URL · /checkout/6b22cdddb1ddad5eb4becbe6",
  },
  {
    step: "03",
    title: "Accept payments",
    summary: "Collect via UPI, Cards, NetBanking, or Wallets with HMAC verification.",
    detail:
      "Customers complete payment on a distraction-free checkout sheet. ClearLedger verifies the Razorpay signature before updating any balance.",
    event: "payment.succeeded",
    meta: "arjun.mehta@okicici · UTR 431908271645",
  },
  {
    step: "04",
    title: "Track ledger & refunds",
    summary: "Every rupee is recorded in an append-only double-entry journal.",
    detail:
      "Credits, platform fees, settlements, and partial or full refunds are posted atomically so your balance is always mathematically provable.",
    event: "ledger.reconciled",
    meta: "Σ Credits ₹3,949.00 − Σ Debits ₹500.00 = ₹3,449.00",
  },
];

const CHECKOUT_METHODS = [
  { id: "upi", label: "UPI & QR", sub: "GPay · PhonePe", icon: Smartphone },
  { id: "card", label: "Cards", sub: "Visa · RuPay", icon: CreditCard },
  { id: "netbanking", label: "NetBanking", sub: "HDFC · ICICI", icon: Landmark },
  { id: "wallet", label: "Wallets", sub: "PayZapp · Amazon", icon: Wallet },
];

const CORRECTNESS_PILLARS = [
  {
    id: "idempotency",
    tag: "Idempotency",
    icon: RefreshCw,
    title: "Safe retries without duplicate charges",
    detail:
      "Every payment and refund request accepts an Idempotency-Key. Network retries replay the original response instead of charging twice.",
  },
  {
    id: "refunds",
    tag: "Refund Protection",
    icon: RotateCcw,
    title: "Atomic over-refund guardrails",
    detail:
      "Conditional atomic updates verify remaining refundable paise at write time so concurrent refund calls can never exceed the settled amount.",
  },
  {
    id: "ledger",
    tag: "Double-Entry Ledger",
    icon: Layers,
    title: "Append-only credit & debit journal",
    detail:
      "Balances are derived from immutable CREDIT and DEBIT entries—never overwritten in place—giving you a complete audit trail.",
  },
  {
    id: "verification",
    tag: "Payment Verification",
    icon: ShieldCheck,
    title: "Cryptographic HMAC-SHA256 checks",
    detail:
      "Both Razorpay checkout callbacks and inbound webhooks are signature-verified before any payment or ledger state transitions.",
  },
  {
    id: "reconciliation",
    tag: "Reconciliation",
    icon: KeyRound,
    title: "Outbox pattern & BullMQ recovery",
    detail:
      "Transactional outbox events and background workers automatically recover interrupted checkouts so your ledger matches Razorpay.",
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
const { data } = await res.json();
// -> data.checkoutUrl: "/checkout/6b22cdddb1ddad5eb4becbe6"`,
  webhook: `{
  "event": "payment.succeeded",
  "signatureHeader": "x-signature: sha256=8f1e4c9a...",
  "data": {
    "paymentId": "6b22cdddb1ddad5eb4becbe6",
    "amount": 249900,
    "currency": "INR",
    "status": "SUCCEEDED",
    "ledgerEntryType": "CREDIT"
  }
}`,
};

function HighlightedCode({ code, lang }) {
  const lines = code.split("\n");
  return (
    <code className="block">
      {lines.map((line, i) => (
        <div key={i} className="table-row">
          <span className="table-cell select-none pr-4 text-right text-slate-600">
            {i + 1}
          </span>
          <span className="table-cell whitespace-pre">
            {renderHighlightedLine(line, lang)}
          </span>
        </div>
      ))}
    </code>
  );
}

function renderHighlightedLine(line, lang) {
  if (lang === "curl") {
    if (line.trim().startsWith("curl")) {
      return (
        <span>
          <span className="text-[#818CF8]">curl</span>
          <span className="text-slate-200">{line.slice(line.indexOf("curl") + 4)}</span>
        </span>
      );
    }
    const headerMatch = line.match(/^(\s*-H\s+)(".*?")(.*)$/);
    if (headerMatch) {
      return (
        <span>
          <span className="text-slate-400">{headerMatch[1]}</span>
          <span className="text-[#93C5FD]">{headerMatch[2]}</span>
          <span className="text-slate-400">{headerMatch[3]}</span>
        </span>
      );
    }
    const kvMatch = line.match(/^(\s*")([^"]+)("[:]\s*)(.+)$/);
    if (kvMatch) {
      const val = kvMatch[4];
      const isNum = /^\d+,?$/.test(val.trim());
      return (
        <span>
          <span className="text-[#93C5FD]">
            {kvMatch[1]}
            {kvMatch[2]}
            {kvMatch[3]}
          </span>
          <span className={isNum ? "text-[#FBBF24]" : "text-[#10B981]"}>{val}</span>
        </span>
      );
    }
    return <span className="text-slate-300">{line}</span>;
  }

  if (lang === "webhook") {
    const kvMatch = line.match(/^(\s*")([^"]+)("[:]\s*)(.+)$/);
    if (kvMatch) {
      const val = kvMatch[4];
      const isNum = /^\d+,?$/.test(val.trim());
      return (
        <span>
          <span className="text-[#93C5FD]">
            {kvMatch[1]}
            {kvMatch[2]}
            {kvMatch[3]}
          </span>
          <span className={isNum ? "text-[#FBBF24]" : "text-[#10B981]"}>{val}</span>
        </span>
      );
    }
    return <span className="text-slate-300">{line}</span>;
  }

  const commentIdx = line.indexOf("//");
  const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
  const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : "";
  const parts = codePart.split(
    /("[^"]*"|\b(?:const|await|fetch|JSON|stringify|process|env)\b|\b\d+\b)/g,
  );
  return (
    <span>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (part.startsWith('"') && part.endsWith('"')) {
          return (
            <span key={idx} className="text-[#10B981]">
              {part}
            </span>
          );
        }
        if (/^(const|await|fetch|JSON|stringify|process|env)$/.test(part)) {
          return (
            <span key={idx} className="text-[#818CF8]">
              {part}
            </span>
          );
        }
        if (/^\d+$/.test(part)) {
          return (
            <span key={idx} className="text-[#FBBF24]">
              {part}
            </span>
          );
        }
        return (
          <span key={idx} className="text-slate-200">
            {part}
          </span>
        );
      })}
      {commentPart && <span className="text-slate-400">{commentPart}</span>}
    </span>
  );
}

function MoneyDisplay({ minor, sign = "", className = "" }) {
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(minor) / 100);
  const [whole, cents] = formatted.split(".");

  return (
    <span className={`tabular-nums ${className}`}>
      {sign}₹{whole}
      <span className="opacity-70">.{cents}</span>
    </span>
  );
}

/** Lightweight, reduced-motion-safe animated currency counter (280ms ease-out). */
function AnimatedMoney({ minor, sign = "", className = "" }) {
  const [displayMinor, setDisplayMinor] = useState(minor);
  const prevRef = useRef(minor);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = minor;
    if (startVal === endVal) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      prevRef.current = endVal;
      setDisplayMinor(endVal);
      return;
    }

    let rafId = 0;
    const duration = 280;
    const startTime = performance.now();

    function tick(now) {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(startVal + (endVal - startVal) * eased);
      setDisplayMinor(next);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = endVal;
      }
    }

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [minor]);

  return <MoneyDisplay minor={displayMinor} sign={sign} className={className} />;
}

const HERO_SCENARIOS = [
  {
    id: "capture",
    label: "Capture",
    event: "payment.succeeded",
    idempotencyKey: "ord_kaveri_0942",
    netMinor: 244902,
    creditsMinor: 249900,
    debitsMinor: 4998,
    note: "Customer payment settled & fee recorded atomically.",
    entries: [
      { code: "DR", account: "Razorpay Clearing", amount: 249900, type: "CREDIT" },
      { code: "CR", account: "Merchant Receivable", amount: 249900, type: "CREDIT" },
      { code: "DR", account: "Platform Fee (2.0%)", amount: 4998, type: "DEBIT" },
    ],
  },
  {
    id: "refund",
    label: "Partial Refund",
    event: "refund.processed",
    idempotencyKey: "rfnd_kaveri_0942_a",
    netMinor: 194902,
    creditsMinor: 249900,
    debitsMinor: 54998,
    note: "Atomic guard checked remaining refundable paise.",
    entries: [
      { code: "DR", account: "Refund Payable", amount: 50000, type: "DEBIT" },
      { code: "CR", account: "Razorpay Clearing", amount: 50000, type: "DEBIT" },
      { code: "EQ", account: "Remaining Refundable", amount: 199900, type: "NEUTRAL" },
    ],
  },
  {
    id: "settle",
    label: "Settlement",
    event: "settlement.reconciled",
    idempotencyKey: "stl_batch_2026_12",
    netMinor: 0,
    creditsMinor: 194902,
    debitsMinor: 194902,
    note: "Outbox worker matched bank UTR with ledger balance.",
    entries: [
      { code: "CR", account: "Bank Payout · HDFC", amount: 194902, type: "CREDIT" },
      { code: "DR", account: "Merchant Receivable", amount: 194902, type: "DEBIT" },
      { code: "EQ", account: "Closing Drift", amount: 0, type: "NEUTRAL" },
    ],
  },
];

function useScrollReveal() {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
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
      { threshold: 0.12 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return [ref, visible];
}

export default function LandingPage() {
  const { isConnected } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeWorkflowIdx, setActiveWorkflowIdx] = useState(0);
  const [checkoutMethod, setCheckoutMethod] = useState("upi");
  const [activePillarId, setActivePillarId] = useState(CORRECTNESS_PILLARS[0].id);
  const [refundDraftRupees, setRefundDraftRupees] = useState("450");
  const [codeTab, setCodeTab] = useState("curl");
  const [copiedCode, setCopiedCode] = useState(false);
  const [heroScenarioId, setHeroScenarioId] = useState(HERO_SCENARIOS[0].id);

  const [workflowRef, workflowVisible] = useScrollReveal();
  const [checkoutRef, checkoutVisible] = useScrollReveal();
  const [correctnessRef, correctnessVisible] = useScrollReveal();
  const [devRef, devVisible] = useScrollReveal();

  const progressBarRef = useRef(null);
  const ambientMeshRef = useRef(null);
  const heroLeftRef = useRef(null);
  const heroCardRef = useRef(null);
  const checkoutFrameRef = useRef(null);
  const pillarRefs = useRef([]);

  // Lightweight, zero-rerender scroll progress, parallax & 3D perspective
  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    let rafId = 0;
    const updateScrollEffects = () => {
      rafId = 0;
      const scrollY = window.scrollY || 0;
      const docHeight = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const progress = Math.min(1, Math.max(0, scrollY / docHeight));

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${progress})`;
      }

      if (window.innerWidth < 768) return;

      // Continuous scroll-linked hero depth (desktop, zero React re-renders)
      const heroProgress = Math.min(1, Math.max(0, scrollY / 560));
      if (heroLeftRef.current) {
        const leftShift = heroProgress * 32;
        const leftOpacity = Math.max(0.45, 1 - heroProgress * 0.48);
        heroLeftRef.current.style.setProperty("--hero-left-y", `${leftShift.toFixed(1)}px`);
        heroLeftRef.current.style.setProperty("--hero-left-opacity", `${leftOpacity.toFixed(3)}`);
      }

      if (heroCardRef.current) {
        const cardShift = heroProgress * -26;
        const cardTilt = heroProgress * 4.5;
        const cardScale = 1 - heroProgress * 0.025;
        heroCardRef.current.style.setProperty("--hero-card-y", `${cardShift.toFixed(1)}px`);
        heroCardRef.current.style.setProperty("--hero-card-tilt", `${cardTilt.toFixed(2)}deg`);
        heroCardRef.current.style.setProperty("--hero-card-scale", `${cardScale.toFixed(3)}`);
      }

      if (ambientMeshRef.current) {
        const meshShift = Math.min(64, scrollY * 0.16);
        ambientMeshRef.current.style.setProperty("--layer-y", `${meshShift.toFixed(1)}px`);
      }

      if (checkoutFrameRef.current) {
        const rect = checkoutFrameRef.current.getBoundingClientRect();
        const vh = window.innerHeight || 800;
        const ratio = Math.min(1, Math.max(0, (vh - rect.top) / (vh * 0.65)));
        const tilt = (1 - ratio) * 1.8;
        checkoutFrameRef.current.style.setProperty("--tilt-x", `${tilt.toFixed(2)}deg`);
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(updateScrollEffects);
    };

    updateScrollEffects();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  // Sticky storytelling: highlight active Correctness pillar on scroll
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const id = entry.target.getAttribute("data-pillar-id");
            if (id) setActivePillarId(id);
          }
        }
      },
      { rootMargin: "-35% 0px -45% 0px", threshold: 0.1 },
    );

    for (const el of pillarRefs.current) {
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  const activePillar =
    CORRECTNESS_PILLARS.find((p) => p.id === activePillarId) || CORRECTNESS_PILLARS[0];

  const consolePath = isConnected ? "/" : "/connect";
  const consoleLabel = isConnected ? "Open Console" : "Connect Store";
  const activeStep = WORKFLOW_STEPS[activeWorkflowIdx];
  const heroScenario =
    HERO_SCENARIOS.find((s) => s.id === heroScenarioId) || HERO_SCENARIOS[0];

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
    <div className="relative flex min-h-screen flex-col bg-fin-canvas text-fin-secondary overflow-x-clip">
      {/* Layered Architectural Depth: Ambient Lighting + Dots + Subtle Film Grain */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div className="app-canvas-ambient absolute inset-0" />
        <div className="app-canvas-dots absolute inset-0 opacity-[0.42] dark:opacity-[0.28]" />
        <div className="bg-noise-subtle absolute inset-0 opacity-[0.02] dark:opacity-[0.03]" />
      </div>

      {/* Sticky Navigation */}
      <header className="sticky top-0 z-40 border-b border-fin-border bg-fin-chrome/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link to="/landing" className="flex shrink-0 items-center gap-2.5">
            <BrandMark size="sm" />
            <span className="text-sm font-semibold tracking-tight text-fin-primary">
              ClearLedger
            </span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-xs font-medium text-fin-secondary"
          >
            <a href="#control-room" className="nav-link-underline transition-colors hover:text-fin-primary">
              Control Room
            </a>
            <a href="#workflow" className="nav-link-underline transition-colors hover:text-fin-primary">
              Workflow
            </a>
            <a href="#correctness" className="nav-link-underline transition-colors hover:text-fin-primary">
              Correctness
            </a>
            <a href="#developers" className="nav-link-underline transition-colors hover:text-fin-primary">
              Developers
            </a>
            <Link to="/docs" className="nav-link-underline transition-colors hover:text-fin-primary">
              API Reference
            </Link>
          </nav>

          <div className="hidden md:flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              title={isDark ? "Switch to light theme" : "Switch to dark theme"}
              className="grid h-8 w-8 place-items-center rounded-lg border border-fin-border bg-fin-card text-fin-secondary transition-colors hover:border-fin-borderBtn hover:text-fin-primary"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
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

          {/* Mobile Controls */}
          <div className="flex items-center gap-2 md:hidden">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              className="grid h-10 w-10 place-items-center rounded-lg border border-fin-border bg-fin-card text-fin-secondary transition-colors hover:text-fin-primary"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="grid h-10 w-10 place-items-center rounded-lg border border-fin-border bg-fin-card text-fin-primary transition-colors hover:bg-fin-navActive"
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="animate-fade-in border-t border-fin-border bg-fin-chrome px-4 py-4 md:hidden">
            <nav aria-label="Mobile" className="flex flex-col space-y-1">
              {[
                { href: "#control-room", label: "Control Room" },
                { href: "#workflow", label: "Workflow" },
                { href: "#correctness", label: "Correctness" },
                { href: "#developers", label: "Developers" },
              ].map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-fin-primary hover:bg-fin-navActive"
                >
                  {item.label}
                </a>
              ))}
              <Link
                to="/docs"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-fin-primary hover:bg-fin-navActive"
              >
                API Reference
              </Link>
            </nav>
            <div className="mt-3 flex flex-col gap-2 border-t border-fin-border pt-3">
              {!isConnected && (
                <Link
                  to="/connect"
                  onClick={() => setMobileMenuOpen(false)}
                  className={buttonClassName({
                    variant: "secondary",
                    size: "lg",
                    className: "w-full",
                  })}
                >
                  Sign in
                </Link>
              )}
              <Link
                to={consolePath}
                onClick={() => setMobileMenuOpen(false)}
                className={buttonClassName({
                  variant: "primary",
                  size: "lg",
                  className: "w-full",
                })}
              >
                {consoleLabel}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        )}
        {/* Minimal Scroll Progress Indicator */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-transparent overflow-hidden"
        >
          <div
            ref={progressBarRef}
            className="h-full w-full origin-left bg-gradient-to-r from-[#4338CA] via-[#6366F1] to-[#10B981]"
            style={{ transform: "scaleX(0)" }}
          />
        </div>
      </header>

      <main className="relative z-10 flex-1">
        {/* SECTION 1: Swiss-Editorial Asymmetric Hero */}
        <section
          id="control-room"
          className="scroll-mt-14 relative border-b border-fin-border overflow-hidden"
        >
          <div
            ref={ambientMeshRef}
            aria-hidden="true"
            className="hero-ambient-mesh scroll-parallax-layer pointer-events-none absolute inset-x-0 top-0 h-[600px]"
          />

          <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            {/* Upper Asymmetric Split Grid */}
            <div className="grid gap-10 pt-10 pb-12 sm:pt-14 sm:pb-14 lg:grid-cols-12 lg:items-center lg:gap-10 lg:pt-16 lg:pb-16">
              {/* Left Column: Bold Editorial Statement */}
              <div ref={heroLeftRef} className="hero-scroll-left lg:col-span-7 flex flex-col justify-between">
                <div className="space-y-6">
                  <div className="hero-enter flex items-center gap-3 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-fin-muted">
                    <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_0_4px_rgba(16,185,129,0.16)]" />
                    <span>00 / Event-Driven Payment &amp; Ledger Engine</span>
                  </div>

                  <h1 className="text-[2.65rem] font-semibold tracking-[-0.045em] leading-[1.03] text-fin-primary sm:text-[3.75rem] lg:text-[4.45rem]">
                    <span className="hero-line-mask">
                      <span className="hero-line-inner hero-line-delay-1">
                        Move every rupee.
                      </span>
                    </span>
                    <span className="hero-line-mask">
                      <span className="hero-line-inner hero-line-delay-2">
                        Prove every entry.
                      </span>
                    </span>
                    <span className="hero-line-mask">
                      <span className="hero-line-inner hero-line-delay-3 hero-underline-wrap">
                        <span className="hero-heading-accent">Zero ledger drift.</span>
                      </span>
                    </span>
                  </h1>

                  <p className="hero-enter stagger-2 max-w-xl text-sm leading-relaxed text-fin-secondary sm:text-[15.5px]">
                    Payment infrastructure engineered for mathematical certainty. Collect INR via
                    hosted Razorpay checkout, enforce atomic refund limits, and reconcile every
                    credit and debit inside an append-only ledger.
                  </p>

                  <div className="hero-enter stagger-3 flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
                    <Link
                      to={consolePath}
                      className={buttonClassName({
                        variant: "primary",
                        size: "lg",
                        className: "group w-full sm:w-auto",
                      })}
                    >
                      {consoleLabel}
                      <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                    </Link>
                    <Link
                      to="/docs"
                      className={buttonClassName({
                        variant: "secondary",
                        size: "lg",
                        className: "w-full sm:w-auto",
                      })}
                    >
                      <Code2 className="h-4 w-4" />
                      API Reference
                    </Link>
                  </div>
                </div>

                {/* Architectural Guarantee Strip */}
                <div className="hero-enter stagger-4 mt-10 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-fin-border pt-6 sm:grid-cols-4">
                  {[
                    { code: "01", label: "Idempotent", sub: "Safe API retries" },
                    { code: "02", label: "HMAC-SHA256", sub: "Signed webhooks" },
                    { code: "03", label: "Append-Only", sub: "Zero overwrites" },
                    { code: "04", label: "Outbox Sync", sub: "Auto recovery" },
                  ].map((item) => (
                    <div key={item.code} className="space-y-1">
                      <p className="font-mono text-[10px] font-medium text-[#4338CA] dark:text-[#818CF8]">
                        {item.code}
                      </p>
                      <p className="text-xs font-semibold text-fin-primary">{item.label}</p>
                      <p className="text-[11px] text-fin-muted">{item.sub}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right Column: Interactive Double-Entry Proof Ticket */}
              <div ref={heroCardRef} className="hero-enter stagger-2 hero-scroll-card relative lg:col-span-5">
                {/* Architectural Corner Hairlines */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-2 -left-2 hidden h-4 w-4 border-t-2 border-l-2 border-[#4338CA]/60 dark:border-[#818CF8]/60 sm:block"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-2 -bottom-2 hidden h-4 w-4 border-r-2 border-b-2 border-[#4338CA]/60 dark:border-[#818CF8]/60 sm:block"
                />

                <div className="overflow-hidden rounded-2xl border border-fin-border bg-fin-card shadow-[0_24px_60px_-18px_rgba(15,23,42,0.16),0_0_0_1px_rgba(67,56,202,0.06)] dark:shadow-[0_28px_70px_-18px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.06)]">
                  {/* Deep Institutional Indigo Header */}
                  <div className="relative overflow-hidden bg-gradient-to-br from-[#11132A] via-[#1E1B4B] to-[#3730A3] px-5 pt-5 pb-4 text-white">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-indigo-400/20 blur-2xl"
                    />
                    <div className="relative flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-indigo-200">
                        Proof of Balance · Live Sim
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        Balanced
                      </span>
                    </div>

                    <div className="relative mt-4 flex items-baseline justify-between gap-3">
                      <div>
                        <p className="font-mono text-[10.5px] uppercase tracking-wider text-indigo-200/80">
                          Net Ledger Balance
                        </p>
                        <p className="mt-1 font-mono text-2xl font-semibold tracking-tight text-white sm:text-[1.7rem]">
                          <AnimatedMoney minor={heroScenario.netMinor} />
                        </p>
                      </div>
                      <div className="text-right font-mono text-[10.5px] text-indigo-200/90">
                        <p>
                          CR <AnimatedMoney minor={heroScenario.creditsMinor} sign="+" />
                        </p>
                        <p className="mt-0.5">
                          DR <AnimatedMoney minor={heroScenario.debitsMinor} sign="-" />
                        </p>
                      </div>
                    </div>

                    {/* Interactive Event Switcher */}
                    <div
                      role="tablist"
                      aria-label="Simulate ledger event"
                      className="relative mt-4 grid grid-cols-3 gap-1 rounded-lg border border-white/15 bg-black/20 p-1"
                    >
                      {HERO_SCENARIOS.map((s) => {
                        const active = s.id === heroScenario.id;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setHeroScenarioId(s.id)}
                            className={`min-h-[34px] rounded-md px-2 py-1 font-mono text-[11px] font-medium transition-all ${
                              active
                                ? "bg-white text-[#1E1B4B] shadow-sm"
                                : "text-indigo-100/80 hover:bg-white/10 hover:text-white"
                            }`}
                          >
                            {s.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Journal Lines */}
                  <div className="p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10.5px] text-fin-muted">
                      <span className="truncate font-medium text-[#4338CA] dark:text-[#818CF8]">
                        {heroScenario.event}
                      </span>
                      <span className="shrink-0">{heroScenario.idempotencyKey}</span>
                    </div>

                    <div className="divide-y divide-fin-border rounded-xl border border-fin-border bg-fin-inset/45">
                      {heroScenario.entries.map((entry, idx) => (
                        <div
                          key={`${heroScenario.id}-${idx}`}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`grid h-6 w-7 shrink-0 place-items-center rounded font-mono text-[10px] font-semibold ${
                                entry.type === "CREDIT"
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-[#10B981]"
                                  : entry.type === "DEBIT"
                                    ? "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-[#FB7185]"
                                    : "bg-indigo-50 text-[#4338CA] dark:bg-[#6366F1]/15 dark:text-[#818CF8]"
                              }`}
                            >
                              {entry.code}
                            </span>
                            <span className="truncate font-medium text-fin-primary">
                              {entry.account}
                            </span>
                          </div>
                          <span
                            className={`shrink-0 font-mono font-semibold ${
                              entry.type === "CREDIT"
                                ? "text-emerald-700 dark:text-[#10B981]"
                                : entry.type === "DEBIT"
                                  ? "text-rose-600 dark:text-[#FB7185]"
                                  : "text-fin-primary"
                            }`}
                          >
                            <MoneyDisplay
                              minor={entry.amount}
                              sign={
                                entry.type === "CREDIT"
                                  ? "+"
                                  : entry.type === "DEBIT"
                                    ? "-"
                                    : ""
                              }
                            />
                          </span>
                        </div>
                      ))}
                    </div>

                    <p className="text-[12px] leading-relaxed text-fin-secondary">
                      {heroScenario.note}
                    </p>

                    <div className="flex items-center justify-between gap-2 border-t border-fin-border pt-3 font-mono text-[10.5px] text-fin-muted">
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-[#10B981]">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        HMAC-SHA256 Verified
                      </span>
                      <span>Drift: ₹0.00</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: How ClearLedger Works (4-Step Workflow) */}
        <section
          id="workflow"
          ref={workflowRef}
          className={`scroll-mt-14 section-divider-glow border-b border-fin-border bg-fin-chrome/45 reveal ${
            workflowVisible ? "reveal-visible" : ""
          }`}
        >
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
            <div className="max-w-2xl space-y-2.5">
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#4338CA] dark:text-[#818CF8]">
                How ClearLedger Works
              </p>
              <h2 className="text-2xl font-semibold tracking-tight leading-[1.1] text-fin-primary sm:text-3xl">
                From checkout link to reconciled ledger in four deterministic steps.
              </h2>
            </div>

            <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {WORKFLOW_STEPS.map((item, idx) => {
                const isActive = idx === activeWorkflowIdx;
                return (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => setActiveWorkflowIdx(idx)}
                    onMouseEnter={() => setActiveWorkflowIdx(idx)}
                    className={`group hover-lift reveal-child reveal-child-${idx + 1} flex flex-col items-start rounded-xl border p-4 text-left transition-all duration-150 ${
                      isActive
                        ? "border-[#6366F1]/60 bg-fin-card shadow-fin-card"
                        : "border-fin-border bg-fin-card/50 hover:border-fin-borderBtn hover:bg-fin-card"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span
                        className={`grid h-8 w-8 place-items-center rounded-lg font-mono text-xs font-semibold ${
                          isActive
                            ? "bg-[#4338CA] text-white"
                            : "border border-fin-border bg-fin-inset text-fin-secondary"
                        }`}
                      >
                        {item.step}
                      </span>
                      <span className="font-mono text-[10.5px] text-fin-muted">{item.event}</span>
                    </div>
                    <h3 className="mt-3.5 text-sm font-semibold text-fin-primary">{item.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-fin-secondary">
                      {item.summary}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Active Step Detail Strip */}
            <div
              key={activeStep.step}
              className="animate-fade-in mt-5 rounded-xl border border-fin-border border-l-2 border-l-[#6366F1] bg-fin-card p-5 shadow-fin-card"
            >
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="max-w-2xl space-y-1">
                  <p className="font-mono text-[11px] font-medium text-[#4338CA] dark:text-[#818CF8]">
                    STEP {activeStep.step} · {activeStep.title.toUpperCase()}
                  </p>
                  <p className="text-sm leading-relaxed text-fin-secondary">{activeStep.detail}</p>
                </div>
                <div className="shrink-0 rounded-lg border border-fin-border bg-fin-inset px-3 py-2 font-mono text-[11px] text-fin-primary break-all sm:break-normal">
                  {activeStep.meta}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: Payment Experience (Hosted Checkout Mockup) */}
        <section
          ref={checkoutRef}
          className={`section-divider-glow border-b border-fin-border reveal ${checkoutVisible ? "reveal-visible" : ""}`}
        >
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
            <div className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-12">
              <div className="space-y-4 lg:col-span-5">
                <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#4338CA] dark:text-[#818CF8]">
                  Payment Experience
                </p>
                <h2 className="text-2xl font-semibold tracking-tight leading-[1.1] text-fin-primary sm:text-3xl">
                  Distraction-free hosted checkout built for conversion.
                </h2>
                <p className="text-sm leading-relaxed text-fin-secondary">
                  Share a hosted checkout URL via WhatsApp, email, or your storefront. Customers pay
                  with UPI QR, Cards, NetBanking, or Wallets with automatic expiry timers and
                  instant receipt printing.
                </p>
                <ul className="space-y-2 pt-2 text-xs text-fin-secondary">
                  {[
                    "Live countdown expiry & automatic status polling",
                    "Razorpay signature verification before ledger credit",
                    "Printable transaction receipt with UTR & order ref",
                  ].map((point) => (
                    <li key={point} className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="min-w-0 lg:col-span-7">
                <div
                  ref={checkoutFrameRef}
                  className="scroll-3d-frame overflow-hidden rounded-2xl border border-fin-border bg-fin-card shadow-fin-card"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-fin-border bg-fin-chrome px-5 py-4">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-fin-primary">
                        Kaveri Specialty Coffee
                      </p>
                      <p className="truncate font-mono text-[11px] text-fin-muted">
                        order_Q9mK4xLp29v · Estate Roast Bundle (2 kg)
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-base font-semibold text-fin-primary">
                        <MoneyDisplay minor={249900} />
                      </p>
                      <p className="font-mono text-[10px] text-[#10B981]">256-bit TLS</p>
                    </div>
                  </div>

                  <div className="space-y-4 p-5 sm:p-6">
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {CHECKOUT_METHODS.map((m) => {
                        const Icon = m.icon;
                        const selected = checkoutMethod === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setCheckoutMethod(m.id)}
                            className={`flex min-h-[76px] flex-col items-start rounded-xl border p-3 text-left transition-all ${
                              selected
                                ? "border-[#6366F1] bg-fin-navActive text-fin-primary"
                                : "border-fin-border bg-fin-inset text-fin-secondary hover:border-fin-borderBtn hover:text-fin-primary"
                            }`}
                          >
                            <Icon
                              className={`mb-2 h-4 w-4 ${
                                selected ? "text-[#4338CA] dark:text-[#818CF8]" : "text-fin-muted"
                              }`}
                            />
                            <span className="text-xs font-medium">{m.label}</span>
                            <span className="text-[10px] text-fin-muted">{m.sub}</span>
                          </button>
                        );
                      })}
                    </div>

                    {checkoutMethod === "upi" ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-fin-border bg-fin-inset px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-fin-border bg-fin-navActive text-[#4338CA] dark:text-[#818CF8]">
                            <QrCode className="h-4 w-4" />
                          </span>
                          <div>
                            <p className="text-xs font-medium text-fin-primary">
                              Instant UPI Collect / QR
                            </p>
                            <p className="font-mono text-[11px] text-fin-muted">
                              VPA: arjun.mehta@okicici
                            </p>
                          </div>
                        </div>
                        <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#10B981]">
                          0% UPI MDR
                        </span>
                      </div>
                    ) : checkoutMethod === "card" ? (
                      <div className="space-y-2 rounded-xl border border-fin-border bg-fin-inset px-4 py-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-fin-primary">Card Details (Sample)</span>
                          <span className="font-mono text-[10px] text-fin-muted">
                            Visa · Mastercard · RuPay
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2 font-mono text-[11px] text-fin-secondary sm:grid-cols-3">
                          <div className="rounded border border-fin-border bg-fin-card px-2.5 py-1.5 sm:col-span-2">
                            •••• •••• •••• 4821
                          </div>
                          <div className="rounded border border-fin-border bg-fin-card px-2.5 py-1.5 text-center">
                            08/29
                          </div>
                        </div>
                      </div>
                    ) : checkoutMethod === "netbanking" ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-fin-border bg-fin-inset px-4 py-3">
                        <span className="text-xs font-medium text-fin-primary">Select Bank</span>
                        <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                          {["HDFC", "ICICI", "SBI", "Axis"].map((bank) => (
                            <span
                              key={bank}
                              className="rounded border border-fin-border bg-fin-card px-2 py-1 text-fin-secondary"
                            >
                              {bank}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-fin-border bg-fin-inset px-4 py-3">
                        <span className="text-xs font-medium text-fin-primary">
                          Supported Wallets
                        </span>
                        <span className="font-mono text-[11px] text-fin-secondary">
                          PhonePe · PayZapp · Amazon Pay
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-fin-border pt-3.5">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-fin-muted">
                        <Lock className="h-3 w-3 text-[#4338CA] dark:text-[#818CF8]" />
                        Powered by ClearLedger &amp; Razorpay
                      </span>
                      <span className={buttonClassName({ variant: "primary", size: "md" })}>
                        Pay <MoneyDisplay minor={249900} />
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5: Financial Correctness (Sticky Storytelling + Interactive Guardrail) */}
        <section
          id="correctness"
          ref={correctnessRef}
          className={`scroll-mt-14 section-divider-glow border-b border-fin-border bg-fin-chrome/45 reveal ${
            correctnessVisible ? "reveal-visible" : ""
          }`}
        >
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
            <div className="max-w-2xl space-y-2.5">
              <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#4338CA] dark:text-[#818CF8]">
                Financial Correctness
              </p>
              <h2 className="text-2xl font-semibold tracking-tight leading-[1.1] text-fin-primary sm:text-3xl">
                Engineered for correctness, not best-effort webhooks.
              </h2>
            </div>

            <div className="mt-10 grid gap-8 lg:grid-cols-12 lg:items-start">
              {/* Interactive Correctness Pillars List (scroll-linked active highlight) */}
              <div className="divide-y divide-fin-border overflow-hidden rounded-2xl border border-fin-border bg-fin-card lg:col-span-6">
                {CORRECTNESS_PILLARS.map((pillar, idx) => {
                  const Icon = pillar.icon;
                  const active = activePillarId === pillar.id;
                  return (
                    <button
                      key={pillar.id}
                      ref={(el) => {
                        pillarRefs.current[idx] = el;
                      }}
                      data-pillar-id={pillar.id}
                      type="button"
                      onClick={() => setActivePillarId(pillar.id)}
                      className={`flex w-full items-start gap-3.5 p-5 text-left transition-all duration-200 sm:px-6 sm:py-6 ${
                        active
                          ? "bg-fin-navActive/70 border-l-2 border-l-[#6366F1]"
                          : "border-l-2 border-l-transparent hover:bg-fin-inset/60"
                      }`}
                    >
                      <span
                        className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border transition-colors ${
                          active
                            ? "border-[#6366F1]/40 bg-[#4338CA] text-white"
                            : "border-fin-border bg-fin-inset text-fin-muted"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#4338CA] dark:text-[#818CF8]">
                            {pillar.tag}
                          </span>
                        </div>
                        <p className="mt-0.5 text-sm font-semibold text-fin-primary">
                          {pillar.title}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-fin-secondary">
                          {pillar.detail}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Sticky Storytelling Simulator (stays pinned on lg+ while pillars scroll) */}
              <div className="min-w-0 lg:col-span-6 lg:sticky lg:top-24">
                <div className="space-y-5 rounded-2xl border border-fin-border bg-fin-card p-5 shadow-fin-card sm:p-6">
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#6366F1]/25 bg-fin-navActive/50 px-3 py-2 text-xs">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#4338CA] dark:text-[#818CF8]">
                      Active Guarantee: {activePillar.tag}
                    </span>
                    <span className="font-mono text-[10.5px] text-fin-muted">
                      Scroll or select to inspect
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-semibold text-fin-primary">
                        order_Q9mJ7pNw02c · Rohan Kapoor
                      </p>
                      <p className="font-mono text-[11px] text-fin-muted">
                        Atomic Refund Guardrail · UTR 431907910382
                      </p>
                    </div>
                    <span className="rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-[#FBBF24]">
                      Partially Refunded
                    </span>
                  </div>

                  {/* Progress Meter */}
                  <div className="space-y-2.5">
                    <div className="h-2.5 w-full overflow-hidden rounded-full border border-fin-border bg-fin-inset">
                      <div
                        className="h-full bg-[#FB7185] transition-[width] duration-300"
                        style={{ width: `${(refundedMinor / paidMinor) * 100}%` }}
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                      <div>
                        <p className="text-[10px] uppercase text-fin-muted">Paid</p>
                        <p className="mt-0.5 font-semibold text-fin-primary">
                          <MoneyDisplay minor={paidMinor} />
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase text-fin-muted">Refunded</p>
                        <p className="mt-0.5 font-semibold text-rose-600 dark:text-[#FB7185]">
                          <MoneyDisplay minor={refundedMinor} />
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] uppercase text-fin-muted">Remaining</p>
                        <p className="mt-0.5 font-semibold text-emerald-700 dark:text-[#10B981]">
                          <MoneyDisplay minor={remainingMinor} />
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 rounded-xl border border-fin-border bg-fin-inset p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="refund-guardrail-demo"
                        className="text-xs font-medium text-fin-primary"
                      >
                        Try refund amount (INR)
                      </label>
                      <div className="flex items-center gap-1.5">
                        {[
                          { val: "450", label: "₹450" },
                          { val: "950", label: "₹950 Max" },
                          { val: "1200", label: "₹1,200" },
                        ].map((preset) => (
                          <button
                            key={preset.val}
                            type="button"
                            onClick={() => setRefundDraftRupees(preset.val)}
                            className="min-h-[30px] rounded-md border border-fin-border bg-fin-card px-2 py-0.5 font-mono text-[10.5px] text-fin-secondary transition-colors hover:border-fin-borderBtn hover:text-fin-primary"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        id="refund-guardrail-demo"
                        type="number"
                        min="1"
                        value={refundDraftRupees}
                        onChange={(e) => setRefundDraftRupees(e.target.value)}
                        className={`input h-10 flex-1 font-mono text-xs tabular-nums ${
                          exceedsRemaining ? "input-error" : ""
                        }`}
                      />
                      <button
                        type="button"
                        disabled={exceedsRemaining || draftMinor <= 0}
                        className={buttonClassName({
                          variant: "primary",
                          size: "md",
                          className: "w-full sm:w-auto",
                        })}
                      >
                        Issue Refund
                      </button>
                    </div>

                    {exceedsRemaining ? (
                      <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 font-mono text-[11px] text-rose-700 dark:text-[#FB7185]">
                        Blocked: exceeds remaining refundable balance of ₹950.00
                      </div>
                    ) : (
                      <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 font-mono text-[11px] text-emerald-700 dark:text-[#10B981]">
                        Valid: remaining balance after refund will be{" "}
                        <MoneyDisplay minor={remainingMinor - Math.max(0, draftMinor)} />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 6: Developer Experience */}
        <section
          id="developers"
          ref={devRef}
          className={`scroll-mt-14 section-divider-glow border-b border-fin-border reveal ${devVisible ? "reveal-visible" : ""}`}
        >
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
            <div className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-12">
              <div className="space-y-4 lg:col-span-5">
                <p className="font-mono text-xs font-medium uppercase tracking-wider text-[#4338CA] dark:text-[#818CF8]">
                  Developer Experience
                </p>
                <h2 className="text-2xl font-semibold tracking-tight leading-[1.1] text-fin-primary sm:text-3xl">
                  Clean REST APIs. Predictable webhooks.
                </h2>
                <p className="text-sm leading-relaxed text-fin-secondary">
                  Integrate with a single <code className="font-mono text-fin-primary">x-api-key</code>{" "}
                  header. Create orders, query ledger balances, and verify webhook signatures with
                  zero SDK lock-in.
                </p>
                <div className="space-y-2 rounded-xl border border-fin-border bg-fin-card p-4 font-mono text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#10B981]">POST</span>
                    <span className="flex-1 truncate text-fin-primary">/v1/payments</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#10B981]">POST</span>
                    <span className="flex-1 truncate text-fin-primary">/v1/refunds</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#38BDF8]">GET</span>
                    <span className="flex-1 truncate text-fin-primary">/v1/ledger/balance</span>
                  </div>
                </div>
                <div className="pt-1">
                  <Link
                    to="/docs"
                    className={buttonClassName({ variant: "secondary", size: "md" })}
                  >
                    <Terminal className="h-4 w-4" />
                    Explore API Reference
                  </Link>
                </div>
              </div>

              <div className="min-w-0 lg:col-span-7">
                <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#0B1120] shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#080D19] px-4 py-2.5">
                    <div className="flex items-center gap-1">
                      {[
                        { id: "curl", label: "cURL" },
                        { id: "node", label: "Node.js" },
                        { id: "webhook", label: "Webhook" },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setCodeTab(tab.id)}
                          className={`min-h-[32px] rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                            codeTab === tab.id
                              ? "border-l-2 border-[#6366F1] bg-slate-800 text-white"
                              : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleCopySnippet}
                      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-[11px] text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#10B981]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                  <pre
                    key={codeTab}
                    className="animate-fade-in overflow-x-auto p-4 font-mono text-xs leading-relaxed text-slate-200 sm:p-5"
                  >
                    <HighlightedCode code={CODE_SNIPPETS[codeTab]} lang={codeTab} />
                  </pre>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 7: Final CTA */}
        <section>
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
            <div className="relative overflow-hidden rounded-2xl border border-[#4338CA]/40 bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#312E81] p-7 text-white shadow-xl sm:p-12">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-indigo-400/20 blur-3xl"
              />
              <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
                <div className="max-w-xl space-y-2.5">
                  <p className="font-mono text-xs font-medium uppercase tracking-wider text-indigo-200">
                    Ready to launch
                  </p>
                  <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                    Connect your store and start reconciling every rupee.
                  </h2>
                  <p className="text-sm leading-relaxed text-indigo-100/85">
                    Create your merchant account, generate a scoped API key, and test hosted INR
                    checkout in minutes.
                  </p>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:shrink-0">
                  <Link
                    to={consolePath}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-white px-5 text-sm font-semibold text-[#1E1B4B] shadow-sm transition-colors hover:bg-indigo-50"
                  >
                    {consoleLabel}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/docs"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/10 px-5 text-sm font-medium text-white transition-colors hover:bg-white/15"
                  >
                    API Reference
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* SECTION 8: Footer */}
      <footer className="relative z-10 border-t border-fin-border bg-fin-chrome pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-8 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <div>
              <p className="text-xs font-semibold text-fin-primary">ClearLedger</p>
              <p className="text-[11px] text-fin-muted">
                Event-Driven Payment Gateway &amp; Double-Entry Ledger Engine
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-mono text-xs text-fin-muted">
            <a href="#control-room" className="transition-colors hover:text-fin-primary">
              Control Room
            </a>
            <a href="#workflow" className="transition-colors hover:text-fin-primary">
              Workflow
            </a>
            <a href="#correctness" className="transition-colors hover:text-fin-primary">
              Correctness
            </a>
            <Link to="/docs" className="transition-colors hover:text-fin-primary">
              API Reference
            </Link>
            <Link to={consolePath} className="transition-colors hover:text-fin-primary">
              {consoleLabel}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

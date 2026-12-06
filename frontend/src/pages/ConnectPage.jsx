import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Code2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { registerMerchant } from "../lib/api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import AlertBanner from "../components/ui/AlertBanner.jsx";
import BrandMark from "../components/ui/BrandMark.jsx";
import Button, { buttonClassName } from "../components/ui/Button.jsx";
import Input from "../components/ui/Input.jsx";
import CopyButton from "../components/ui/CopyButton.jsx";
import { Card } from "../components/ui/Card.jsx";

function BrandPanel() {
  const capabilities = [
    {
      title: "Idempotent Payment Intents",
      description:
        "Per-merchant Idempotency-Key enforcement backed by atomic Redis SET NX locks and 24-hour response replay.",
    },
    {
      title: "Atomic Double-Entry Ledger",
      description:
        "Immutable CREDIT and DEBIT journal entries written inside MongoDB transactions for verifiable balances.",
    },
    {
      title: "Signed Webhooks & SSRF Guard",
      description:
        "HMAC-SHA256 authenticated event dispatch with private-IP / metadata SSRF protection and BullMQ retries.",
    },
  ];

  return (
    <div className="relative hidden overflow-hidden border-r border-[#222429] bg-[#0E0F12] p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
      <div
        className="pointer-events-none absolute inset-0 bg-grid-pattern bg-grid-32 opacity-40 [mask-image:radial-gradient(ellipse_at_top_left,black_25%,transparent_75%)]"
        aria-hidden="true"
      />

      {/* Brand Header */}
      <div className="relative flex items-center justify-between">
        <Link to="/landing" className="flex items-center gap-2.5 group">
          <BrandMark size="md" />
          <span className="text-sm font-semibold tracking-tight text-[#FAFAFA]">ClearLedger</span>
          <span className="rounded-md border border-[#282A30] bg-[#16171A] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#8E8E93]">
            v1.0
          </span>
        </Link>
        <Link
          to="/docs"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#26282E] bg-[#16171A] px-2.5 py-1 text-xs font-medium text-[#A1A1AA] hover:border-[#33363D] hover:text-[#FAFAFA] transition-colors"
        >
          <Code2 className="h-3.5 w-3.5 text-indigo-400" />
          API Reference
        </Link>
      </div>

      {/* Product Overview */}
      <div className="relative my-auto max-w-md space-y-7 py-8">
        <div>
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#282A30] bg-[#131417] px-2.5 py-1 text-[11px] font-medium text-[#A1A1AA]">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
            Merchant Console
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-[#FAFAFA] leading-[1.15]">
            Payment gateway and double-entry ledger, built for reliability.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#8E8E93]">
            Manage payment intents, process partial or full refunds, audit ledger entries, and
            inspect webhook deliveries from one console.
          </p>
        </div>

        <div className="divide-y divide-[#1E2025] rounded-xl border border-[#222429] bg-[#131417]">
          {capabilities.map((item) => (
            <div key={item.title} className="px-4 py-3.5">
              <p className="text-xs font-semibold text-[#F4F4F5]">{item.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-[#8E8E93]">{item.description}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <div className="relative flex items-center justify-between border-t border-[#1E2025] pt-4 text-xs text-[#71717A]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          <span>Authenticated via x-api-key header</span>
        </div>
        <Link
          to="/landing"
          className="inline-flex items-center gap-1 text-[#A1A1AA] hover:text-[#FAFAFA] transition-colors"
        >
          <ArrowLeft className="h-3 w-3" />
          Home
        </Link>
      </div>
    </div>
  );
}

function ConnectWithKeyForm({ onSuccess }) {
  const { connect } = useAuth();
  const toast = useToast();
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    if (!apiKey.trim()) {
      setError("Please enter your merchant API key.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const profile = await connect(apiKey);
      toast.success("Welcome back!", `Signed in to ${profile.name}`);
      onSuccess?.();
    } catch (err) {
      setError(err.message || "Invalid API key or gateway unavailable.");
      toast.error("Could not sign in", err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {error && <AlertBanner tone="error" title="Authentication failed" description={error} />}

      <Input
        label="Merchant API key"
        type={showKey ? "text" : "password"}
        autoComplete="off"
        spellCheck={false}
        placeholder="key_••••••••••••••••••••••••"
        value={apiKey}
        onChange={(e) => {
          setApiKey(e.target.value);
          if (error) setError("");
        }}
        hint="Validated against GET /v1/merchants/me and stored in your browser."
        required
        suffix={
          <button
            type="button"
            onClick={() => setShowKey((prev) => !prev)}
            className="grid h-8 w-8 place-items-center rounded-md text-zinc-400 hover:bg-white/5 hover:text-zinc-200 transition-colors"
            aria-label={showKey ? "Hide API key" : "Show API key"}
            title={showKey ? "Hide API key" : "Show API key"}
          >
            {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        }
      />

      <Button type="submit" loading={loading} className="w-full" size="lg">
        <Lock className="h-4 w-4" />
        Sign in to Console
      </Button>
    </form>
  );
}

function RegisterForm() {
  const { connect } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", webhookUrl: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState("");
  const [loading, setLoading] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [created, setCreated] = useState(null);

  const update = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    if (apiError) setApiError("");
  };

  function validate() {
    const next = {};
    if (!form.name.trim() || form.name.trim().length < 2) {
      next.name = "Enter a business name (at least 2 characters).";
    }
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = "Enter a valid contact email address.";
    }
    if (form.webhookUrl.trim()) {
      try {
        const parsed = new URL(form.webhookUrl.trim());
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
          next.webhookUrl = "Webhook URL must start with http:// or https://.";
        }
      } catch {
        next.webhookUrl = "Enter a valid URL (e.g. https://your-domain.com/webhooks).";
      }
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!validate() || loading) return;
    setLoading(true);
    setApiError("");
    try {
      const { data } = await registerMerchant({
        name: form.name.trim(),
        email: form.email.trim(),
        webhookUrl: form.webhookUrl.trim() || undefined,
      });
      setCreated(data);
      toast.success("Merchant account created", "Copy your secret API key below.");
    } catch (err) {
      setApiError(err.message || "Could not create merchant account.");
      toast.error("Registration failed", err.message);
    } finally {
      setLoading(false);
    }
  }

  async function useNewKey() {
    if (signingIn) return;
    setSigningIn(true);
    try {
      await connect(created.apiKey);
      toast.success("Welcome!", "You are signed in with your new merchant key.");
      navigate("/", { replace: true });
    } catch (err) {
      toast.error("Could not sign in", err.message);
      setSigningIn(false);
    }
  }

  if (created) {
    return (
      <div className="space-y-4">
        <AlertBanner
          tone="success"
          title="Merchant account created"
          description="Save your credentials below. The API key is displayed only once and cannot be recovered later."
        />

        <div className="space-y-3">
          <div className="rounded-xl border border-[#232529] bg-[#101114] p-3.5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8E8E93]">
                Secret API Key
              </p>
              <CopyButton value={created.apiKey} label="Copy key" showLabel />
            </div>
            <code className="block break-all font-mono text-xs text-indigo-300">
              {created.apiKey}
            </code>
          </div>

          <div className="rounded-xl border border-[#232529] bg-[#101114] p-3.5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8E8E93]">
                Webhook Signing Secret
              </p>
              <CopyButton value={created.webhookSecret} label="Copy secret" showLabel />
            </div>
            <code className="block break-all font-mono text-xs text-indigo-300">
              {created.webhookSecret}
            </code>
          </div>
        </div>

        <AlertBanner
          tone="warning"
          description="Store your API key safely. The backend only persists a one-way cryptographic hash."
        />

        <div className="flex flex-col gap-2 pt-1 sm:flex-row">
          <Button onClick={useNewKey} loading={signingIn} className="w-full sm:flex-1" size="lg">
            <ArrowRight className="h-4 w-4" />
            Sign in with this key
          </Button>
          <Button
            variant="secondary"
            size="lg"
            className="w-full sm:w-auto"
            disabled={signingIn}
            onClick={() => setCreated(null)}
          >
            Create another
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {apiError && <AlertBanner tone="error" title="Registration failed" description={apiError} />}

      <Input
        label="Store or business name"
        placeholder="e.g. Acme Coffee Roasters"
        value={form.name}
        onChange={update("name")}
        error={fieldErrors.name}
        required
        autoFocus
      />
      <Input
        label="Contact email"
        type="email"
        placeholder="e.g. owner@acmecoffee.com"
        value={form.email}
        onChange={update("email")}
        error={fieldErrors.email}
        required
      />
      <Input
        label="Webhook alert URL (Optional)"
        type="url"
        placeholder="https://your-domain.com/webhooks"
        value={form.webhookUrl}
        onChange={update("webhookUrl")}
        error={fieldErrors.webhookUrl}
        hint="Optional. HTTPS endpoint for signed payment event callbacks."
      />
      <Button type="submit" loading={loading} className="w-full" size="lg">
        <UserPlus className="h-4 w-4" />
        Create account
      </Button>
    </form>
  );
}

export default function ConnectPage() {
  const [tab, setTab] = useState("key");
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || "/";

  return (
    <div className="grid min-h-screen bg-[#0B0C0E] lg:grid-cols-2">
      <BrandPanel />

      <div className="flex flex-col justify-between bg-[#0B0C0E] p-4 sm:p-8 lg:p-10">
        {/* Mobile Top Navigation */}
        <div className="flex items-center justify-between gap-2 pb-6 lg:hidden">
          <Link to="/landing" className="flex items-center gap-2.5">
            <BrandMark size="md" />
            <span className="text-sm font-semibold tracking-tight text-[#FAFAFA]">ClearLedger</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link to="/docs" className={buttonClassName({ variant: "ghost", size: "sm" })}>
              API Docs
            </Link>
            <Link to="/landing" className={buttonClassName({ variant: "secondary", size: "sm" })}>
              Home
            </Link>
          </div>
        </div>

        <div className="mx-auto my-auto w-full max-w-md">
          <Card className="overflow-hidden rounded-xl border border-[#222429] bg-[#131417] shadow-card">
            <div className="border-b border-[#222429] bg-[#101114] p-2">
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="grid grid-cols-2 gap-1 rounded-lg border border-[#222429] bg-[#0B0C0E] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "key"}
                  onClick={() => setTab("key")}
                  className={`flex min-h-[40px] sm:min-h-[36px] items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                    tab === "key"
                      ? "bg-[#1B1D22] text-[#FAFAFA] ring-1 ring-inset ring-[#2D3039]"
                      : "text-[#8E8E93] hover:text-[#E4E4E7]"
                  }`}
                >
                  <KeyRound className="h-3.5 w-3.5 text-indigo-400" />
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "register"}
                  onClick={() => setTab("register")}
                  className={`flex min-h-[40px] sm:min-h-[36px] items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                    tab === "register"
                      ? "bg-[#1B1D22] text-[#FAFAFA] ring-1 ring-inset ring-[#2D3039]"
                      : "text-[#8E8E93] hover:text-[#E4E4E7]"
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5 text-indigo-400" />
                  Create account
                </button>
              </div>
            </div>

            <div className="p-5 sm:p-7">
              <h2 className="text-xl font-semibold tracking-tight text-[#FAFAFA]">
                {tab === "key" ? "Sign in to console" : "Create merchant account"}
              </h2>
              <p className="mt-1 text-xs text-[#8E8E93] leading-relaxed">
                {tab === "key"
                  ? "Enter your merchant secret key to access your dashboard and ledger."
                  : "Generate your API key and initialize your double-entry ledger."}
              </p>

              <div className="mt-5">
                {tab === "key" ? (
                  <ConnectWithKeyForm onSuccess={() => navigate(redirectTo, { replace: true })} />
                ) : (
                  <RegisterForm />
                )}
              </div>
            </div>
          </Card>

          <p className="mt-5 flex items-center justify-center gap-2 text-center text-[11px] text-[#71717A]">
            <Lock className="h-3 w-3 shrink-0" />
            <span>API key stored in browser localStorage · Server stores one-way hash</span>
          </p>
        </div>

        <div className="pt-6 lg:hidden" />
      </div>
    </div>
  );
}

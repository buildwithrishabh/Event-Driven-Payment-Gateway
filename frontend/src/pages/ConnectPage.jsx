import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Code2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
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
      setError("Please enter your store access key.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const profile = await connect(apiKey);
      toast.success("Welcome back!", `Signed in to ${profile.name}`);
      onSuccess?.();
    } catch (err) {
      setError(err.message || "Invalid access key or gateway unavailable.");
      toast.error("Could not sign in", err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {error && <AlertBanner tone="error" title="Could not sign in" description={error} />}

      <Input
        label="Store access key (API key)"
        type={showKey ? "text" : "password"}
        autoComplete="off"
        spellCheck={false}
        placeholder="key_••••••••••••••••••••••••"
        value={apiKey}
        onChange={(e) => {
          setApiKey(e.target.value);
          if (error) setError("");
        }}
        hint="Paste the secret key you received when creating your store."
        required
        autoFocus
        suffix={
          <button
            type="button"
            onClick={() => setShowKey((prev) => !prev)}
            className="grid h-8 w-8 place-items-center rounded-md text-zinc-400 hover:bg-white/5 hover:text-zinc-200 transition-colors"
            aria-label={showKey ? "Hide access key" : "Show access key"}
            title={showKey ? "Hide access key" : "Show access key"}
          >
            {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        }
      />

      <Button type="submit" loading={loading} className="w-full" size="lg">
        <Lock className="h-4 w-4" />
        Sign in to store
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
          next.webhookUrl = "URL must start with http:// or https://.";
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
      toast.success("Store created", "Copy your secret access key below.");
    } catch (err) {
      setApiError(err.message || "Could not create store account.");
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
      toast.success("Welcome!", "You are signed in to your new store.");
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
          title="Your store is ready!"
          description="Copy and save your keys below before continuing. For security, your secret access key is only shown once."
        />

        <div className="space-y-3">
          <div className="rounded-xl border border-[#232529] bg-[#101114] p-3.5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8E8E93]">
                Store Access Key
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
          description="Keep this key somewhere safe—we cannot show it again after you leave this screen."
        />

        <div className="flex flex-col gap-2 pt-1 sm:flex-row">
          <Button onClick={useNewKey} loading={signingIn} className="w-full sm:flex-1" size="lg">
            <ArrowRight className="h-4 w-4" />
            Continue to Dashboard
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
        label="Business or store name"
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
        label="Store alert URL (Optional)"
        type="url"
        placeholder="https://your-domain.com/webhooks"
        value={form.webhookUrl}
        onChange={update("webhookUrl")}
        error={fieldErrors.webhookUrl}
        hint="Optional. Receive automatic notifications when payments succeed or fail."
      />
      <Button type="submit" loading={loading} className="w-full" size="lg">
        <UserPlus className="h-4 w-4" />
        Create store account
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
    <div className="relative flex min-h-screen flex-col bg-[#0B0C0E] text-[#D4D4D8]">
      {/* Subtle architectural grid matching LandingPage */}
      <div
        className="pointer-events-none absolute inset-0 bg-grid-pattern bg-grid-32 opacity-45 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_75%)]"
        aria-hidden="true"
      />

      {/* Top Navigation matching LandingPage */}
      <header className="relative z-10 border-b border-[#222429] bg-[#0B0C0E]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link to="/landing" className="flex items-center gap-2.5">
            <BrandMark size="md" />
            <span className="text-sm font-semibold tracking-tight text-[#FAFAFA]">ClearLedger</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link to="/docs" className={buttonClassName({ variant: "ghost", size: "sm" })}>
              <Code2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">API Reference</span>
              <span className="sm:hidden">Docs</span>
            </Link>
            <Link to="/landing" className={buttonClassName({ variant: "secondary", size: "sm" })}>
              <ArrowLeft className="h-3.5 w-3.5" />
              Home
            </Link>
          </div>
        </div>
      </header>

      {/* Centered Auth Workspace */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6 sm:py-14">
        <div className="w-full max-w-[440px]">
          <div className="mb-6 text-center">
            <h1 className="text-2xl font-semibold tracking-tight text-[#FAFAFA] sm:text-[28px]">
              {tab === "key" ? "Sign in to your store" : "Create your store account"}
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-[#8E8E93]">
              {tab === "key"
                ? "Enter your store access key to manage payments, refunds, and your balance."
                : "Get your store access key in seconds and start accepting test payments."}
            </p>
          </div>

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

            <div className="p-5 sm:p-6">
              {tab === "key" ? (
                <ConnectWithKeyForm onSuccess={() => navigate(redirectTo, { replace: true })} />
              ) : (
                <RegisterForm />
              )}
            </div>

            <div className="border-t border-[#222429] bg-[#101114] px-5 py-3 text-center text-xs text-[#8E8E93]">
              {tab === "key" ? (
                <>
                  New to ClearLedger?{" "}
                  <button
                    type="button"
                    onClick={() => setTab("register")}
                    className="font-medium text-indigo-400 hover:text-indigo-300 hover:underline"
                  >
                    Create a store account
                  </button>
                </>
              ) : (
                <>
                  Already have an access key?{" "}
                  <button
                    type="button"
                    onClick={() => setTab("key")}
                    className="font-medium text-indigo-400 hover:text-indigo-300 hover:underline"
                  >
                    Sign in instead
                  </button>
                </>
              )}
            </div>
          </Card>

          {/* Concise Merchant Trust Strip */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11px] text-[#71717A]">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              Hosted checkout links
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              Automatic balance history
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              Full &amp; partial refunds
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}

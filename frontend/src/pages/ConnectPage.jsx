import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BookText,
  Code2,
  CreditCard,
  Eye,
  EyeOff,
  Lock,
  MailCheck,
  RotateCcw,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import AlertBanner from "../components/ui/AlertBanner.jsx";
import BrandMark from "../components/ui/BrandMark.jsx";
import Button, { buttonClassName } from "../components/ui/Button.jsx";
import Input from "../components/ui/Input.jsx";
import CopyButton from "../components/ui/CopyButton.jsx";

function SignInForm({ onSuccess }) {
  const { login } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const profile = await login({ email: email.trim(), password });
      toast.success("Welcome back!", `Signed in to ${profile.name}`);
      onSuccess?.();
    } catch (err) {
      setError(err.message || "Invalid email or password.");
      toast.error("Could not sign in", err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {error && <AlertBanner tone="error" title="Could not sign in" description={error} />}

      <Input
        label="Work email"
        type="email"
        autoComplete="email"
        placeholder="owner@acmecoffee.com"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          if (error) setError("");
        }}
        required
        autoFocus
      />

      <Input
        label="Password"
        type={showPassword ? "text" : "password"}
        autoComplete="current-password"
        placeholder="Enter your password"
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
          if (error) setError("");
        }}
        required
        suffix={
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            className="grid h-8 w-8 place-items-center rounded-md text-zinc-400 hover:bg-white/5 hover:text-zinc-200 transition-colors"
            aria-label={showPassword ? "Hide password" : "Show password"}
            title={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        }
      />

      <Button type="submit" loading={loading} className="w-full h-11 text-sm font-semibold" size="lg">
        <Lock className="h-4 w-4" />
        Sign in to Console
      </Button>
    </form>
  );
}

function RegisterForm({ onSwitchToLogin }) {
  const { register } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ name: "", email: "", password: "", webhookUrl: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState("");
  const [loading, setLoading] = useState(false);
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
      next.email = "Enter a valid email address.";
    }
    if (!form.password || form.password.length < 8) {
      next.password = "Password must be at least 8 characters.";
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
      const data = await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        webhookUrl: form.webhookUrl.trim() || undefined,
      });
      setCreated({ ...data, email: form.email.trim() });
      toast.success("Account created", "Check your inbox to verify your email.");
    } catch (err) {
      setApiError(err.message || "Could not create store account.");
      toast.error("Registration failed", err.message);
    } finally {
      setLoading(false);
    }
  }

  if (created) {
    return (
      <div className="space-y-4">
        <AlertBanner
          tone="success"
          title="Verify your email to continue"
          description={`We sent a verification link to ${created.email}. Click the link in your email before signing in.`}
        />

        {created.webhookSecret && (
          <div className="rounded-xl border border-[#26282E] bg-[#0E0F12] p-3.5">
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
        )}

        <AlertBanner
          tone="info"
          description="After verifying your email and signing in, you can generate your server API key from Settings."
        />

        <div className="flex flex-col gap-2 pt-1 sm:flex-row">
          <Button onClick={onSwitchToLogin} className="w-full sm:flex-1 h-11" size="lg">
            <MailCheck className="h-4 w-4" />
            Go to Sign in
            <ArrowRight className="h-4 w-4" />
          </Button>
          <Button
            variant="secondary"
            size="lg"
            className="w-full sm:w-auto h-11"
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
        label="Work email"
        type="email"
        autoComplete="email"
        placeholder="e.g. owner@acmecoffee.com"
        value={form.email}
        onChange={update("email")}
        error={fieldErrors.email}
        required
      />
      <Input
        label="Password"
        type={showPassword ? "text" : "password"}
        autoComplete="new-password"
        placeholder="Minimum 8 characters"
        value={form.password}
        onChange={update("password")}
        error={fieldErrors.password}
        required
        suffix={
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            className="grid h-8 w-8 place-items-center rounded-md text-zinc-400 hover:bg-white/5 hover:text-zinc-200 transition-colors"
            aria-label={showPassword ? "Hide password" : "Show password"}
            title={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        }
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
      <Button type="submit" loading={loading} className="w-full h-11 text-sm font-semibold" size="lg">
        <UserPlus className="h-4 w-4" />
        Create store account
      </Button>
    </form>
  );
}

const HIGHLIGHTS = [
  {
    icon: CreditCard,
    title: "Hosted checkout links",
    description: "Generate a payment page for any order in seconds.",
  },
  {
    icon: BookText,
    title: "Automatic balance history",
    description: "Every payment and refund is recorded in one clear ledger.",
  },
  {
    icon: RotateCcw,
    title: "Full & partial refunds",
    description: "Return funds anytime without risking over-refunds.",
  },
];

export default function ConnectPage() {
  const [tab, setTab] = useState("login");
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || "/";

  return (
    <div className="relative flex min-h-screen flex-col bg-[#0B0C0E] text-[#D4D4D8] overflow-x-clip">
      {/* Subtle architectural grid + ambient top spotlight */}
      <div
        className="pointer-events-none absolute inset-0 bg-grid-pattern bg-grid-32 opacity-70 [mask-image:radial-gradient(ellipse_at_top,black_25%,transparent_75%)]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(99,102,241,0.14),transparent)]"
        aria-hidden="true"
      />

      {/* Top Navigation matching LandingPage */}
      <header className="relative z-10 border-b border-[#222429] bg-[#0B0C0E]/85 backdrop-blur-md">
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

      {/* Balanced 2-column Workspace on Desktop, Focused Single Column on Mobile */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div className="grid w-full items-center gap-10 lg:grid-cols-12 lg:gap-16">
          {/* Left Column: Crisp Value Prop & Onboarding Context */}
          <div className="hidden lg:col-span-5 lg:block space-y-8">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#282A30] bg-[#131417] px-3 py-1 text-xs font-medium text-[#A1A1AA]">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
                Merchant Console
              </div>
              <h1 className="text-3xl font-semibold tracking-tight text-[#FAFAFA] xl:text-4xl xl:leading-[1.12]">
                Manage payments and your store balance in one place.
              </h1>
              <p className="text-sm leading-relaxed text-[#8E8E93]">
                Sign in with your verified merchant account, or create a new store to manage
                checkout links, refunds, and server API keys.
              </p>
            </div>

            <div className="space-y-3 border-t border-[#1F2127] pt-6">
              {HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="flex items-start gap-3.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#26282E] bg-[#141519] text-indigo-400">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-[#F4F4F5]">{item.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#8E8E93]">
                        {item.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Elevated Auth Card */}
          <div className="mx-auto w-full max-w-[460px] lg:col-span-7 lg:ml-auto lg:mr-0">
            <div className="mb-6 text-center lg:hidden">
              <h1 className="text-2xl font-semibold tracking-tight text-[#FAFAFA]">
                {tab === "login" ? "Sign in to your store" : "Create your store account"}
              </h1>
              <p className="mt-1.5 text-xs text-[#8E8E93]">
                {tab === "login"
                  ? "Enter your email and password to open your dashboard."
                  : "Register with your email and verify to get started."}
              </p>
            </div>

            <div className="overflow-hidden rounded-2xl border border-[#2A2D35] bg-[#141519] shadow-[0_0_0_1px_rgba(255,255,255,0.03),0_24px_48px_-12px_rgba(0,0,0,0.85)]">
              {/* Card Header & Segmented Switcher */}
              <div className="border-b border-[#222429] bg-[#111216] px-5 pt-5 pb-4 sm:px-7 sm:pt-6">
                <div className="hidden lg:block mb-4">
                  <h2 className="text-lg font-semibold tracking-tight text-[#FAFAFA]">
                    {tab === "login" ? "Sign in to your store" : "Create your store account"}
                  </h2>
                  <p className="mt-1 text-xs text-[#8E8E93]">
                    {tab === "login"
                      ? "Sign in with your verified email and password."
                      : "Create your merchant account and verify your email."}
                  </p>
                </div>

                <div
                  role="tablist"
                  aria-label="Authentication mode"
                  className="grid grid-cols-2 gap-1 rounded-xl border border-[#23252A] bg-[#0B0C0E] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "login"}
                    onClick={() => setTab("login")}
                    className={`flex min-h-[40px] sm:min-h-[38px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                      tab === "login"
                        ? "bg-[#1B1D23] text-[#FAFAFA] shadow-xs ring-1 ring-inset ring-[#2F333C]"
                        : "text-[#8E8E93] hover:text-[#E4E4E7]"
                    }`}
                  >
                    <Lock className="h-3.5 w-3.5 text-indigo-400" />
                    Sign in
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "register"}
                    onClick={() => setTab("register")}
                    className={`flex min-h-[40px] sm:min-h-[38px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                      tab === "register"
                        ? "bg-[#1B1D23] text-[#FAFAFA] shadow-xs ring-1 ring-inset ring-[#2F333C]"
                        : "text-[#8E8E93] hover:text-[#E4E4E7]"
                    }`}
                  >
                    <UserPlus className="h-3.5 w-3.5 text-indigo-400" />
                    Create account
                  </button>
                </div>
              </div>

              {/* Form Body */}
              <div className="p-5 sm:p-7">
                {tab === "login" ? (
                  <SignInForm onSuccess={() => navigate(redirectTo, { replace: true })} />
                ) : (
                  <RegisterForm onSwitchToLogin={() => setTab("login")} />
                )}
              </div>

              {/* Card Footer Switcher */}
              <div className="flex items-center justify-between gap-2 border-t border-[#222429] bg-[#101114] px-5 py-3.5 text-xs text-[#8E8E93] sm:px-7">
                <span>
                  {tab === "login" ? "New to ClearLedger?" : "Already have an account?"}
                </span>
                <button
                  type="button"
                  onClick={() => setTab(tab === "login" ? "register" : "login")}
                  className="font-semibold text-indigo-400 hover:text-indigo-300 transition-colors"
                >
                  {tab === "login" ? "Create a store account →" : "Sign in instead →"}
                </button>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-center gap-2 text-[11px] text-[#71717A]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>Protected by HttpOnly session cookies · Server API keys managed in Settings</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

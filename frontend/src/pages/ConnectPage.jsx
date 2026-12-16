import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Code2,
  Eye,
  EyeOff,
  Lock,
  MailCheck,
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
      setError("Please enter your work email and password.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const profile = await login({ email: email.trim(), password });
      toast.success("Signed in", `Connected to ${profile.name}`);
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
        placeholder="finance@kavericoffee.in"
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
            className="grid h-8 w-8 place-items-center rounded-md text-fin-muted transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-fin-inset hover:text-fin-primary"
            aria-label={showPassword ? "Hide password" : "Show password"}
            title={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        }
      />

      <div className="pt-1">
        <Button type="submit" loading={loading} className="w-full h-11 text-sm font-medium" size="lg">
          <Lock className="h-4 w-4" />
          Sign in to ClearLedger
        </Button>
      </div>
    </form>
  );
}

function RegisterForm({ onSwitchToLogin }) {
  const { register } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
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
      next.email = "Enter a valid work email address.";
    }
    if (!form.password || form.password.length < 8) {
      next.password = "Password must be at least 8 characters.";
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
      });
      setCreated({ ...data, email: form.email.trim() });
      toast.success("Account created", "Check your inbox to verify your email.");
    } catch (err) {
      setApiError(err.message || "Could not create merchant account.");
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
          description={`We sent a verification link to ${created.email}. Confirm your address before signing in.`}
        />

        {created.webhookSecret && (
          <div className="rounded-xl border border-white/[0.07] bg-[#09090B] p-3.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-fin-muted">
                Webhook Signing Secret
              </p>
              <CopyButton value={created.webhookSecret} label="Copy secret" showLabel />
            </div>
            <code className="block break-all font-mono text-xs text-[#6366F1]">
              {created.webhookSecret}
            </code>
          </div>
        )}

        <AlertBanner
          tone="info"
          description="You can set up payment notifications and developer API keys in Settings after signing in."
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
        placeholder="Kaveri Specialty Coffee"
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
        placeholder="finance@kavericoffee.in"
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
            className="grid h-8 w-8 place-items-center rounded-md text-fin-muted transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-fin-inset hover:text-fin-primary"
            aria-label={showPassword ? "Hide password" : "Show password"}
            title={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        }
      />

      <div className="pt-1">
        <Button type="submit" loading={loading} className="w-full h-11 text-sm font-medium" size="lg">
          <UserPlus className="h-4 w-4" />
          Create merchant account
        </Button>
      </div>
    </form>
  );
}

const GUARANTEES = [
  "Automatic payment notifications with tamper-proof verification",
  "Built-in protection against refunding more than the paid amount",
  "Private API keys you can replace or disable anytime",
];

export default function ConnectPage() {
  const [tab, setTab] = useState("login");
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || "/";

  return (
    <div className="relative flex min-h-screen flex-col bg-fin-canvas text-fin-secondary overflow-x-clip">
      {/* Subtle architectural hairline grid masked radially at top */}
      <div
        className="pointer-events-none absolute inset-0 bg-grid-pattern bg-grid-32 [mask-image:radial-gradient(ellipse_75%_55%_at_50%_0%,black_20%,transparent_80%)]"
        aria-hidden="true"
      />

      {/* Top Navigation */}
      <header className="relative z-10 border-b border-fin-border bg-fin-chrome/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link to="/landing" className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <span className="text-sm font-semibold tracking-tight text-fin-primary">ClearLedger</span>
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

      {/* Main 12-column Workspace */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-10 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid w-full items-center gap-10 lg:grid-cols-12 lg:gap-14">
          {/* Left Column: Operational Trust Panel */}
          <div className="hero-enter hidden lg:col-span-5 lg:block space-y-7">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-fin-border bg-fin-card px-3 py-1 text-xs font-medium text-fin-primary shadow-fin-card">
                <span className="h-1.5 w-1.5 rounded-full bg-[#34D399] animate-pulse" />
                Powered by Razorpay · Live &amp; Test Ready
              </div>
              <h1 className="text-3xl font-semibold tracking-[-0.03em] leading-[1.08] text-fin-primary xl:text-[2.25rem]">
                Simple checkout links and clear payment tracking.
              </h1>
            </div>

            {/* Compact Live Ledger Snippet Preview */}
            <div className="overflow-hidden rounded-xl border border-fin-border bg-fin-card shadow-fin-card">
              <div className="flex items-center justify-between border-b border-fin-border bg-fin-chrome px-4 py-2.5">
                <span className="font-mono text-[11px] font-medium text-fin-secondary">
                  Kaveri Specialty Coffee
                </span>
                <span className="font-mono text-[11px] text-[#34D399]">SETTLED · IST</span>
              </div>
              <div className="divide-y divide-fin-border">
                <div className="flex items-center justify-between px-4 py-3">
                  <div>
                    <p className="font-mono text-xs text-fin-primary">order_Q9mK4xLp29v</p>
                    <p className="mt-0.5 font-mono text-[11px] text-fin-muted">
                      arjun.mehta@okicici · Today, 10:42 AM IST
                    </p>
                  </div>
                  <span className="font-mono text-xs font-medium tabular-nums text-[#34D399]">
                    +₹2,499<span className="opacity-60">.00</span>
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <div>
                    <p className="font-mono text-xs text-fin-primary">rfnd_P4nT8wQs11k</p>
                    <p className="mt-0.5 font-mono text-[11px] text-fin-muted">
                      UTR 431908271645 · Partial refund
                    </p>
                  </div>
                  <span className="font-mono text-xs font-medium tabular-nums text-rose-600 dark:text-[#FB7185]">
                    -₹500<span className="opacity-60">.00</span>
                  </span>
                </div>
              </div>
            </div>

            {/* 3 Technical Guarantees */}
            <ul className="space-y-2.5 border-t border-fin-border pt-5">
              {GUARANTEES.map((item) => (
                <li key={item} className="flex items-center gap-2.5 text-xs text-fin-secondary">
                  <span className="h-1 w-1 shrink-0 rounded-full bg-fin-muted" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Right Column: Auth Card */}
          <div
            className="hero-enter mx-auto w-full max-w-[460px] lg:col-span-7 lg:ml-auto lg:mr-0"
            style={{ animationDelay: "80ms" }}
          >
            <div className="mb-6 lg:hidden">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-fin-border bg-fin-card px-2.5 py-1 text-[11px] font-medium text-fin-secondary">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                Razorpay Live &amp; Test Mode Ready
              </div>
              <h1 className="text-2xl font-semibold tracking-[-0.03em] leading-[1.08] text-fin-primary">
                Merchant ledger &amp; checkout control.
              </h1>
            </div>

            <div className="overflow-hidden rounded-2xl border border-fin-border bg-fin-card shadow-fin-card">
              {/* Card Header & Segmented Switcher */}
              <div className="border-b border-fin-border bg-fin-chrome px-5 pt-5 pb-4 sm:px-7 sm:pt-6">
                <div className="hidden lg:block mb-4">
                  <h2 className="text-lg font-semibold tracking-[-0.02em] text-fin-primary">
                    {tab === "login" ? "Sign in to your console" : "Create merchant account"}
                  </h2>
                  <p className="mt-1 text-xs text-fin-secondary">
                    {tab === "login"
                      ? "Authenticate with your verified work email and password."
                      : "Register your store in seconds to start accepting INR payments."}
                  </p>
                </div>

                <div
                  role="tablist"
                  aria-label="Authentication mode"
                  className="grid grid-cols-2 gap-1 rounded-xl border border-fin-border bg-fin-inset p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "login"}
                    onClick={() => setTab("login")}
                    className={`flex min-h-[40px] sm:min-h-[38px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                      tab === "login"
                        ? "bg-fin-card text-fin-primary border border-[#6366F1]/35 shadow-xs dark:bg-fin-navActive dark:border-transparent dark:border-l-2 dark:border-l-[#6366F1]"
                        : "text-fin-secondary hover:text-fin-primary"
                    }`}
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Sign in
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "register"}
                    onClick={() => setTab("register")}
                    className={`flex min-h-[40px] sm:min-h-[38px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                      tab === "register"
                        ? "bg-fin-card text-fin-primary border border-[#6366F1]/35 shadow-xs dark:bg-fin-navActive dark:border-transparent dark:border-l-2 dark:border-l-[#6366F1]"
                        : "text-fin-secondary hover:text-fin-primary"
                    }`}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Create account
                  </button>
                </div>
              </div>

              {/* Form Body */}
              <div key={tab} className="animate-fade-in p-5 sm:p-7">
                {tab === "login" ? (
                  <SignInForm onSuccess={() => navigate(redirectTo, { replace: true })} />
                ) : (
                  <RegisterForm onSwitchToLogin={() => setTab("login")} />
                )}
              </div>
            </div>

            {/* Monospaced Security Badge */}
            <div className="mt-4 flex items-center justify-center">
              <div className="inline-flex items-center gap-2 rounded-lg border border-fin-border bg-fin-card px-3 py-1.5 font-mono text-[11px] text-fin-secondary">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#34D399]" />
                <span>Protected by HttpOnly session cookies · Server API keys managed in Settings</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

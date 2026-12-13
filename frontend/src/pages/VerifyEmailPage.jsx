import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, CheckCircle2, MailCheck, XCircle } from "lucide-react";
import { verifyEmail } from "../lib/api.js";
import BrandMark from "../components/ui/BrandMark.jsx";
import { buttonClassName } from "../components/ui/Button.jsx";
import { LoadingBlock } from "../components/ui/Spinner.jsx";

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const [state, setState] = useState("loading"); // loading | success | error
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setState("error");
      setMessage("Verification token is missing from the link.");
      return;
    }

    let cancelled = false;
    setState("loading");
    verifyEmail(token)
      .then(({ data }) => {
        if (cancelled) return;
        setState("success");
        setMessage(data?.message || "Email verified successfully. You can now log in.");
      })
      .catch((err) => {
        if (cancelled) return;
        setState("error");
        setMessage(err.message || "Invalid or expired verification link.");
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="relative flex min-h-screen flex-col bg-fin-canvas text-fin-secondary overflow-x-clip">
      <div
        className="pointer-events-none absolute inset-0 bg-grid-pattern bg-grid-32 [mask-image:radial-gradient(ellipse_75%_55%_at_50%_0%,black_20%,transparent_80%)]"
        aria-hidden="true"
      />

      <header className="relative z-10 border-b border-fin-border bg-fin-chrome/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link to="/landing" className="flex items-center gap-2.5">
            <BrandMark size="md" />
            <span className="text-sm font-semibold tracking-tight text-fin-primary">ClearLedger</span>
          </Link>
          <Link to="/connect" className={buttonClassName({ variant: "secondary", size: "sm" })}>
            Sign in
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 items-center px-4 py-12">
        <div className="w-full overflow-hidden rounded-2xl border border-fin-border bg-fin-card p-6 sm:p-8 text-center shadow-fin-card">
          {state === "loading" && (
            <div className="py-6">
              <LoadingBlock label="Verifying your email address…" />
            </div>
          )}

          {state === "success" && (
            <div className="space-y-4">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-semibold tracking-tight text-fin-primary">
                  Email verified
                </h1>
                <p className="text-xs leading-relaxed text-fin-secondary">{message}</p>
              </div>
              <div className="pt-2">
                <Link
                  to="/connect"
                  className={buttonClassName({ variant: "primary", size: "lg", className: "w-full h-11" })}
                >
                  <MailCheck className="h-4 w-4" />
                  Sign in to ClearLedger
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          )}

          {state === "error" && (
            <div className="space-y-4">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-full border border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-400">
                <XCircle className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-semibold tracking-tight text-fin-primary">
                  Verification failed
                </h1>
                <p className="text-xs leading-relaxed text-fin-secondary">{message}</p>
              </div>
              <div className="pt-2">
                <Link
                  to="/connect"
                  className={buttonClassName({ variant: "secondary", size: "lg", className: "w-full h-11" })}
                >
                  Back to Sign in
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

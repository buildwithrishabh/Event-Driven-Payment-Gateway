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
    <div className="relative flex min-h-screen flex-col bg-[#0B0C0E] text-[#D4D4D8] overflow-x-clip">
      <div
        className="pointer-events-none absolute inset-0 bg-grid-pattern bg-grid-32 opacity-70 [mask-image:radial-gradient(ellipse_at_top,black_25%,transparent_75%)]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(99,102,241,0.14),transparent)]"
        aria-hidden="true"
      />

      <header className="relative z-10 border-b border-[#222429] bg-[#0B0C0E]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link to="/landing" className="flex items-center gap-2.5">
            <BrandMark size="md" />
            <span className="text-sm font-semibold tracking-tight text-[#FAFAFA]">ClearLedger</span>
          </Link>
          <Link to="/connect" className={buttonClassName({ variant: "secondary", size: "sm" })}>
            Sign in
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 items-center px-4 py-12">
        <div className="w-full overflow-hidden rounded-2xl border border-[#2A2D35] bg-[#141519] p-6 sm:p-8 text-center shadow-[0_0_0_1px_rgba(255,255,255,0.03),0_24px_48px_-12px_rgba(0,0,0,0.85)]">
          {state === "loading" && (
            <div className="py-6">
              <LoadingBlock label="Verifying your email address…" />
            </div>
          )}

          {state === "success" && (
            <div className="space-y-4">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-semibold tracking-tight text-[#FAFAFA]">
                  Email verified
                </h1>
                <p className="text-xs leading-relaxed text-[#A1A1AA]">{message}</p>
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
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-full border border-rose-500/30 bg-rose-500/10 text-rose-400">
                <XCircle className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-semibold tracking-tight text-[#FAFAFA]">
                  Verification failed
                </h1>
                <p className="text-xs leading-relaxed text-[#A1A1AA]">{message}</p>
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

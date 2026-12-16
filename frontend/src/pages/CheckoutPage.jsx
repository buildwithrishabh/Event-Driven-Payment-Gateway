import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Info,
  Lock,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Wallet,
  XCircle,
} from "lucide-react";
import {
  ApiError,
  getCheckoutSession,
  verifyCheckoutPayment,
} from "../lib/api.js";
import { formatDateTime, formatMoney, shortId } from "../lib/format.js";
import { saveSessionPayment } from "../lib/paymentStore.js";
import CheckoutLayout from "../components/layout/CheckoutLayout.jsx";
import AlertBanner from "../components/ui/AlertBanner.jsx";
import Badge from "../components/ui/Badge.jsx";
import Button from "../components/ui/Button.jsx";
import { Card } from "../components/ui/Card.jsx";
import { LoadingBlock } from "../components/ui/Spinner.jsx";

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (typeof window !== "undefined" && window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.getElementById("razorpay-checkout-script");
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.id = "razorpay-checkout-script";
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function formatCountdown(ms) {
  if (ms <= 0) return "00m 00s";
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s`;
  }
  return `${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s`;
}

const PAYMENT_METHODS = [
  { icon: QrCode, title: "UPI & QR", subtitle: "GPay, PhonePe, Paytm" },
  { icon: CreditCard, title: "Cards", subtitle: "Visa, Mastercard, RuPay" },
  { icon: Building2, title: "NetBanking", subtitle: "Major Indian banks" },
  { icon: Wallet, title: "Wallets", subtitle: "Supported mobile wallets" },
];

export default function CheckoutPage() {
  const { id } = useParams();

  const [payment, setPayment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorInfo, setErrorInfo] = useState(null); // { kind: "expired" | "network", message: string }
  const [refreshing, setRefreshing] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [remainingMs, setRemainingMs] = useState(null);
  const submittingRef = useRef(false);

  const fetchSession = useCallback(
    async (isBackground = false) => {
      if (!id) return;
      if (!isBackground) setLoading(true);
      else setRefreshing(true);

      try {
        const res = await getCheckoutSession(id);
        const data = res?.data || res;
        setPayment(data);
        if (data) {
          saveSessionPayment({ ...data, paymentId: data.paymentId || data._id });
        }
        setErrorInfo(null);
      } catch (err) {
        if (!isBackground) {
          const isNotFoundOrInvalid =
            err instanceof ApiError && (err.status === 404 || err.status === 400);
          setErrorInfo({
            kind: isNotFoundOrInvalid ? "expired" : "network",
            message: isNotFoundOrInvalid
              ? "This payment link is invalid or no longer available. Please contact the store for a new link."
              : "We couldn't load this payment right now. Please check your connection and try again.",
          });
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id]
  );

  useEffect(() => {
    fetchSession(false);
  }, [fetchSession]);

  // Auto-poll while waiting for the payment order to be prepared or while processing
  useEffect(() => {
    const needsOrder =
      payment &&
      (payment.status === "CREATED" || payment.status === "PROCESSING") &&
      !payment.razorpayOrderId;

    if (!needsOrder) return;

    const timer = setInterval(() => {
      fetchSession(true);
    }, 2000);

    return () => clearInterval(timer);
  }, [payment, fetchSession]);

  const keyId = payment?.razorpayKeyId || import.meta.env.VITE_RAZORPAY_KEY_ID || "";
  const isTestMode = Boolean(keyId && keyId.startsWith("rzp_test_"));
  const merchantName = payment?.merchant?.name || "Merchant Store";
  const orderRef = shortId(payment?.paymentId || payment?._id || id);

  const handlePayNow = async () => {
    if (submittingRef.current || submitting || verifying) return;
    setSubmitError("");

    const orderId = payment?.razorpayOrderId;
    if (!orderId) {
      setSubmitError("Payment is still being prepared. Please wait a moment and try again.");
      fetchSession(true);
      return;
    }

    if (!keyId) {
      setSubmitError("Payment checkout is temporarily unavailable. Please contact the store.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    const scriptLoaded = await loadRazorpayScript();
    if (!scriptLoaded || !window.Razorpay) {
      setSubmitError("Could not load the payment window. Please check your connection and try again.");
      submittingRef.current = false;
      setSubmitting(false);
      return;
    }

    const options = {
      key: keyId,
      amount: payment.amount,
      currency: payment.currency || "INR",
      name: merchantName,
      description: `Order #${orderRef}`,
      order_id: orderId,
      prefill: {
        name: payment.customerName || undefined,
        email: payment.customerEmail || undefined,
        contact: payment.customerPhone || undefined,
      },
      notes: {
        paymentId: payment.paymentId || payment._id || id,
      },
      theme: {
        color: "#8B3DFA",
      },
      handler: async function (response) {
        setVerifying(true);
        setSubmitError("");
        try {
          const res = await verifyCheckoutPayment({
            paymentId: payment.paymentId || payment._id || id,
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });
          const data = res?.data || res;

          // Refresh from backend to use authoritative amount, currency, and status
          await fetchSession(true);
          if (data?.status) {
            setPayment((prev) => (prev ? { ...prev, status: data.status } : prev));
          }
        } catch (err) {
          setSubmitError(
            err?.message ||
              "We could not confirm your payment yet. If funds were deducted, please check your status in a moment."
          );
        } finally {
          submittingRef.current = false;
          setSubmitting(false);
          setVerifying(false);
        }
      },
      modal: {
        ondismiss: function () {
          submittingRef.current = false;
          setSubmitting(false);
        },
      },
    };

    try {
      const rzpInstance = new window.Razorpay(options);
      rzpInstance.on("payment.failed", function (response) {
        setSubmitError(
          response.error?.description ||
            "Your payment could not be completed. Please try another method or retry."
        );
        submittingRef.current = false;
        setSubmitting(false);
      });
      rzpInstance.open();
    } catch {
      setSubmitError("Unable to open the payment window. Please try again.");
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const isSucceeded = payment?.status === "SUCCEEDED";
  const isFailed = payment?.status === "FAILED";
  const isCancelled = payment?.status === "CANCELLED";
  const isReadyToPay = Boolean(payment) && !isSucceeded && !isFailed && !isCancelled;

  // Live expiry countdown clock when payment.expiresAt is set
  useEffect(() => {
    if (!payment?.expiresAt || !isReadyToPay) {
      setRemainingMs(null);
      return;
    }

    const expiryTime = new Date(payment.expiresAt).getTime();
    if (Number.isNaN(expiryTime)) {
      setRemainingMs(null);
      return;
    }

    const updateRemaining = () => {
      const diff = expiryTime - Date.now();
      setRemainingMs(Math.max(0, diff));
    };

    updateRemaining();
    const interval = setInterval(updateRemaining, 1000);
    return () => clearInterval(interval);
  }, [payment?.expiresAt, isReadyToPay]);

  const isExpired =
    isReadyToPay &&
    Boolean(payment?.expiresAt) &&
    remainingMs !== null &&
    remainingMs <= 0;
  // Loading state
  if (loading && !payment) {
    return (
      <CheckoutLayout merchantName="Secure Checkout">
        <Card className="mx-auto w-full max-w-md p-8 text-center">
          <LoadingBlock label="Preparing your payment…" />
        </Card>
      </CheckoutLayout>
    );
  }

  // Expired / Invalid / Unreachable state
  if (errorInfo && !payment) {
    const isExpired = errorInfo.kind === "expired";
    return (
      <CheckoutLayout merchantName="Checkout">
        <Card className="mx-auto w-full max-w-md p-6 sm:p-8 text-center">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-400">
            <XCircle className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-semibold tracking-tight text-[#FAFAFA]">
            {isExpired ? "Payment link unavailable" : "Unable to load payment"}
          </h1>
          <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#8E8E93]">
            {errorInfo.message}
          </p>
          {!isExpired && (
            <div className="mt-6 flex justify-center">
              <Button variant="primary" size="md" onClick={() => fetchSession(false)}>
                <RefreshCw className="h-4 w-4" /> Try again
              </Button>
            </div>
          )}
        </Card>
      </CheckoutLayout>
    );
  }

  const isExpiringSoon =
    remainingMs !== null && remainingMs > 0 && remainingMs <= 2 * 60 * 1000;

  return (
    <CheckoutLayout merchantName={merchantName} isTestMode={isTestMode}>
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start lg:gap-8">
        {/* LEFT COLUMN: Order Summary (5 cols) */}
        <div className="min-w-0 lg:col-span-5">
          <Card className="p-5 sm:p-6 space-y-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#8E8E93]">Amount due</span>
                <Badge
                  tone={
                    isSucceeded
                      ? "success"
                      : isFailed || isCancelled
                      ? "danger"
                      : "neutral"
                  }
                  dot
                >
                  {isSucceeded
                    ? "Paid"
                    : isFailed
                    ? "Failed"
                    : isCancelled
                    ? "Cancelled"
                    : "Pending"}
                </Badge>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#FAFAFA] tabular-nums">
                  {formatMoney(payment.amount, payment.currency)}
                </span>
                <span className="rounded border border-[#26282E] bg-[#101114] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#A1A1AA]">
                  {payment.currency || "INR"}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[#8E8E93]">
                Pay to <strong className="font-medium text-[#F4F4F5]">{merchantName}</strong>
              </p>
              {isReadyToPay && remainingMs !== null && (
                <div
                  className={`mt-3 inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                    isExpired
                      ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                      : isExpiringSoon
                        ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                        : "border-[#2B2638] bg-[#1D1928] text-[#D4D4D8]"
                  }`}
                >
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  {isExpired ? (
                    <span className="font-medium">Payment link expired</span>
                  ) : (
                    <span>
                      Expires in{" "}
                      <strong className="font-mono font-semibold tabular-nums text-[#FAFAFA]">
                        {formatCountdown(remainingMs)}
                      </strong>
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Concise Order Breakdown */}
            <div className="space-y-2.5 rounded-xl border border-[#222429] bg-[#101114] p-4 text-xs">
              <div className="flex items-center justify-between text-[#8E8E93]">
                <span>Order subtotal</span>
                <span className="font-medium text-[#E4E4E7] tabular-nums">
                  {formatMoney(payment.amount, payment.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-[#1E2024] pt-2.5 text-sm font-semibold text-[#FAFAFA]">
                <span>Total</span>
                <span className="tabular-nums">
                  {formatMoney(payment.amount, payment.currency)}
                </span>
              </div>
            </div>

            {/* Minimal Customer Verification Details */}
            <div className="space-y-2.5 border-t border-[#1E2024] pt-4 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[#8E8E93]">Order reference</span>
                <span className="font-mono text-[#E4E4E7]">#{orderRef}</span>
              </div>
              {payment.customerEmail && (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8E8E93]">Receipt email</span>
                  <span className="min-w-0 truncate max-w-[165px] sm:max-w-[200px] text-[#E4E4E7]" title={payment.customerEmail}>
                    {payment.customerEmail}
                  </span>
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* RIGHT COLUMN: Payment Flow / Status (7 cols) */}
        <div className="min-w-0 lg:col-span-7">
          {isSucceeded ? (
            /* SUCCESS RECEIPT */
            <Card className="border-emerald-500/25 p-6 sm:p-8 text-center space-y-6">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400">
                <CheckCircle2 className="h-8 w-8" />
              </div>

              <div>
                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#FAFAFA]">
                  Payment complete
                </h1>
                <p className="mt-1.5 text-xs sm:text-sm text-[#8E8E93]">
                  Thank you! Your payment to <strong className="text-[#E4E4E7]">{merchantName}</strong> has been confirmed.
                </p>
              </div>

              <div className="space-y-3 rounded-xl border border-[#222429] bg-[#101114] p-4 sm:p-5 text-left text-xs">
                <div className="flex items-center justify-between border-b border-[#1E2024] pb-3">
                  <span className="text-[#8E8E93]">Amount paid</span>
                  <span className="text-base font-semibold text-[#FAFAFA] tabular-nums">
                    {formatMoney(payment.amount, payment.currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#8E8E93]">Order reference</span>
                  <span className="font-mono text-[#E4E4E7]">#{orderRef}</span>
                </div>
                {payment.razorpayPaymentId && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#8E8E93]">Transaction ID</span>
                    <span className="truncate font-mono text-[#E4E4E7]">
                      {payment.razorpayPaymentId}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-[#8E8E93]">Date</span>
                  <span className="text-[#E4E4E7]">
                    {formatDateTime(payment.updatedAt || payment.createdAt)}
                  </span>
                </div>
              </div>

              <div className="flex justify-center pt-1 print:hidden">
                <Button variant="secondary" size="md" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" /> Print receipt
                </Button>
              </div>
            </Card>
          ) : isCancelled ? (
            /* CANCELLED STATE */
            <Card className="p-6 sm:p-8 text-center space-y-5">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl border border-[#282A30] bg-[#1A1C21] text-[#A1A1AA]">
                <Ban className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-[#FAFAFA]">
                  Payment cancelled
                </h1>
                <p className="mt-1.5 text-xs sm:text-sm text-[#8E8E93]">
                  This payment request was cancelled. Please contact {merchantName} if you still need to complete your order.
                </p>
              </div>
            </Card>
          ) : isFailed ? (
            /* FAILED STATE */
            <Card className="border-rose-500/25 p-6 sm:p-8 text-center space-y-5">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-400">
                <XCircle className="h-6 w-6" />
              </div>

              <div>
                <h1 className="text-xl font-semibold tracking-tight text-[#FAFAFA]">
                  Payment not completed
                </h1>
                <p className="mt-1.5 text-xs sm:text-sm text-[#8E8E93]">
                  {payment.failureReason ||
                    "Your payment was declined or could not be processed. No charges were finalized."}
                </p>
              </div>

              <div className="flex flex-wrap justify-center gap-3 pt-1">
                <Button
                  variant="secondary"
                  size="md"
                  loading={refreshing}
                  onClick={() => fetchSession(true)}
                >
                  <RefreshCw className="h-4 w-4" /> Check status
                </Button>
              </div>
            </Card>
          ) : (
            /* ACTIVE PAYMENT CARD */
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222429] bg-[#101114] px-4 py-3.5 sm:px-5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span className="text-xs font-semibold text-[#F4F4F5]">
                    Choose a payment method
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => fetchSession(true)}
                  disabled={refreshing}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8E8E93] hover:text-[#FAFAFA] transition-colors"
                >
                  <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} />
                  Refresh
                </button>
              </div>

              <div className="p-4 sm:p-6 space-y-5">
                {submitError && (
                  <AlertBanner
                    tone="error"
                    title="Payment could not be completed"
                    description={submitError}
                  />
                )}

                {verifying && (
                  <AlertBanner
                    tone="info"
                    title="Confirming your payment…"
                    description="Please keep this page open while we verify your payment."
                  />
                )}

                {/* Supported Payment Methods */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {PAYMENT_METHODS.map((method) => {
                    const Icon = method.icon;
                    return (
                      <div
                        key={method.title}
                        className="flex flex-col items-center gap-1 rounded-xl border border-[#222429] bg-[#101114] p-3 text-center"
                      >
                        <Icon className="h-4 w-4 text-[#C084FC]" />
                        <span className="text-xs font-medium text-[#E4E4E7]">{method.title}</span>
                        <span className="text-[10px] text-[#71717A]">{method.subtitle}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Single Prominent Pay CTA */}
                <Button
                  size="xl"
                  className="w-full"
                  loading={submitting || verifying}
                  disabled={!payment.razorpayOrderId || verifying || isExpired}
                  onClick={handlePayNow}
                >
                  <Lock className="h-4 w-4" />
                  {isExpired
                    ? "Payment link expired"
                    : verifying
                      ? "Confirming payment…"
                      : payment.razorpayOrderId
                        ? `Pay ${formatMoney(payment.amount, payment.currency)}`
                        : "Preparing payment…"}
                </Button>

                {!payment.razorpayOrderId && (
                  <p className="text-center text-[11px] text-[#8E8E93]">
                    Waiting for Razorpay order creation (Outbox / Worker). Click Refresh if this takes more than a few seconds.
                  </p>
                )}

                {/* Test-Only Sandbox Helper (hidden in live mode) */}
                {isTestMode && isReadyToPay && (
                  <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-xs text-amber-200/90 space-y-2">
                    <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                      <Info className="h-4 w-4 shrink-0 text-amber-400" />
                      <span>Test Mode — Sample payment details</span>
                    </div>
                    <ul className="list-disc space-y-1 pl-5 text-[11px] leading-relaxed text-amber-200/85">
                      <li>
                        <strong>UPI:</strong> Enter{" "}
                        <code className="rounded border border-amber-500/20 bg-amber-500/10 px-1 py-0.5 font-mono text-amber-300">
                          success@razorpay
                        </code>{" "}
                        for instant test approval.
                      </li>
                      <li>
                        <strong>Card:</strong>{" "}
                        <code className="rounded border border-amber-500/20 bg-amber-500/10 px-1 py-0.5 font-mono text-amber-300">
                          4111 1111 1111 1111
                        </code>
                        , any future expiry, CVV{" "}
                        <code className="rounded border border-amber-500/20 bg-amber-500/10 px-1 py-0.5 font-mono text-amber-300">
                          123
                        </code>
                        , and any OTP.
                      </li>
                    </ul>
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>
      </div>
    </CheckoutLayout>
  );
}

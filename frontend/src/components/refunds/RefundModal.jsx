import { useState, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  RotateCcw,
  X,
  AlertCircle,
  HelpCircle,
  RefreshCw,
  ShieldCheck,
  Search,
  Keyboard,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { createRefund, getPayments } from "../../lib/api.js";
import { PAYMENT_STATUS_STYLES, statusStyle } from "../../lib/constants.js";
import { formatMoney, generateIdempotencyKey, shortId, toMinorUnits } from "../../lib/format.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import Button from "../ui/Button.jsx";
import Input from "../ui/Input.jsx";
import Select from "../ui/Select.jsx";

const PRESET_REASONS = [
  { value: "requested_by_customer", label: "Customer requested return / refund" },
  { value: "duplicate_charge", label: "Duplicate transaction" },
  { value: "fraudulent", label: "Fraudulent or unauthorized transaction" },
  { value: "product_dissatisfaction", label: "Product or service dissatisfaction" },
  { value: "other", label: "Other / Custom reason" },
];

function getRefundEligibility(p) {
  const total = Number(p?.amount) || 0;
  const refunded = Number(p?.refundedAmount) || 0;
  const remaining = Math.max(0, total - refunded);

  if (p?.status !== "SUCCEEDED") {
    return {
      eligible: false,
      remaining: 0,
      label: "Not eligible",
      reason: `Only SUCCEEDED payments can be refunded (status: ${p?.status || "UNKNOWN"}).`,
    };
  }
  if (remaining <= 0) {
    return {
      eligible: false,
      remaining: 0,
      label: "Fully refunded",
      reason: "This payment has already been fully refunded.",
    };
  }
  if (refunded > 0) {
    return {
      eligible: true,
      remaining,
      label: `Partially refunded · ${formatMoney(remaining, p.currency)} left`,
      reason: null,
    };
  }
  return {
    eligible: true,
    remaining,
    label: "Eligible for refund",
    reason: null,
  };
}

export default function RefundModal({
  isOpen,
  onClose,
  payment = null,
  onSuccess,
}) {
  const { accessToken } = useAuth();
  const toast = useToast();

  const [activePayment, setActivePayment] = useState(payment);
  const [paymentId, setPaymentId] = useState("");
  const [entryMode, setEntryMode] = useState("search"); // "search" | "manual"
  const [searchQuery, setSearchQuery] = useState("");
  const [availablePayments, setAvailablePayments] = useState([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [paymentsError, setPaymentsError] = useState("");

  const [refundMode, setRefundMode] = useState("full"); // "full" | "partial"
  const [customAmount, setCustomAmount] = useState("");
  const [reasonCategory, setReasonCategory] = useState("requested_by_customer");
  const [customNote, setCustomNote] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey("rfn"));
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  // Reset or initialize state whenever modal opens or payment changes
  useEffect(() => {
    if (isOpen) {
      setActivePayment(payment);
      const activeId = payment?.paymentId || payment?._id || "";
      setPaymentId(activeId);
      setEntryMode("search");
      setSearchQuery("");
      setRefundMode("full");
      setCustomAmount("");
      setReasonCategory("requested_by_customer");
      setCustomNote("");
      setIdempotencyKey(generateIdempotencyKey("rfn"));
      setErrors({});
    }
  }, [isOpen, payment]);

  // Fetch real payments from existing GET /v1/payments endpoint when choosing a payment
  useEffect(() => {
    if (!isOpen || payment || !accessToken) return;
    let cancelled = false;
    setPaymentsLoading(true);
    setPaymentsError("");
    getPayments(accessToken, { limit: 50 })
      .then(({ data }) => {
        if (cancelled) return;
        const list = (data?.data || []).map((p) => ({
          ...p,
          paymentId: p.paymentId || p._id,
        }));
        setAvailablePayments(list);
      })
      .catch((err) => {
        if (cancelled) return;
        setPaymentsError(err?.message || "Failed to load payments.");
      })
      .finally(() => {
        if (!cancelled) setPaymentsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, payment, accessToken]);

  // Prevent background scrolling when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === "Escape" && isOpen && !submitting) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, submitting, onClose]);

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const numericQuery = q.replace(/[₹,\s]/g, "");
    return availablePayments
      .filter((p) => {
        if (!q) return true;
        const idStr = String(p.paymentId || p._id || "").toLowerCase();
        const emailStr = String(p.customerEmail || "").toLowerCase();
        const nameStr = String(p.customerName || "").toLowerCase();
        const formattedAmt = formatMoney(p.amount, p.currency).toLowerCase();
        const majorAmt = ((Number(p.amount) || 0) / 100).toFixed(2);
        return (
          idStr.includes(q) ||
          emailStr.includes(q) ||
          nameStr.includes(q) ||
          formattedAmt.includes(q) ||
          (numericQuery && (majorAmt.includes(numericQuery) || String(p.amount || "").includes(numericQuery)))
        );
      })
      .sort((a, b) => {
        const aElig = getRefundEligibility(a).eligible ? 0 : 1;
        const bElig = getRefundEligibility(b).eligible ? 0 : 1;
        if (aElig !== bElig) return aElig - bElig;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
  }, [availablePayments, searchQuery]);

  if (!isOpen) return null;

  const totalAmount = Number(activePayment?.amount) || 0;
  const refundedAmount = Number(activePayment?.refundedAmount) || 0;
  const currency = activePayment?.currency || "INR";
  const remainingRefundable = Math.max(0, totalAmount - refundedAmount);
  const remainingMajor = (remainingRefundable / 100).toFixed(2);

  const minorAmount =
    refundMode === "full"
      ? remainingRefundable
      : toMinorUnits(customAmount, currency);

  function handleSelectPayment(selected) {
    const elig = getRefundEligibility(selected);
    if (!elig.eligible) {
      setErrors((prev) => ({ ...prev, paymentId: elig.reason }));
      return;
    }
    setActivePayment(selected);
    setPaymentId(selected.paymentId || selected._id || "");
    setRefundMode("full");
    setCustomAmount("");
    setErrors((prev) => ({ ...prev, paymentId: undefined, general: undefined, amount: undefined }));
  }

  function handlePresetPercent(percent) {
    setRefundMode("partial");
    const amountInMinor = Math.round((remainingRefundable * percent) / 100);
    setCustomAmount((amountInMinor / 100).toFixed(2));
    setErrors((prev) => ({ ...prev, amount: undefined }));
  }

  function validate() {
    const nextErrors = {};

    const targetId = (paymentId || activePayment?._id || activePayment?.paymentId || "").trim();
    if (!targetId) {
      nextErrors.paymentId =
        entryMode === "manual"
          ? "Enter a Payment ID to continue."
          : "Select an eligible payment or switch to manual entry.";
    }

    if (activePayment && activePayment.status !== "SUCCEEDED") {
      nextErrors.general = `Cannot refund payment with status: ${activePayment.status}. Only SUCCEEDED payments can be refunded.`;
    }

    if (activePayment && remainingRefundable <= 0) {
      nextErrors.general = "This payment has already been fully refunded.";
    }

    if (refundMode === "partial") {
      if (!customAmount || isNaN(Number(customAmount)) || Number(customAmount) <= 0) {
        nextErrors.amount = "Please enter a valid refund amount.";
      } else if (!Number.isFinite(minorAmount) || minorAmount <= 0) {
        nextErrors.amount = "Refund amount must be greater than zero.";
      } else if (activePayment && minorAmount > remainingRefundable) {
        nextErrors.amount = `Amount cannot exceed remaining refundable balance (${formatMoney(remainingRefundable, currency)}).`;
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!validate() || submitting) return;

    setSubmitting(true);
    try {
      const finalPaymentId = (paymentId || activePayment?._id || activePayment?.paymentId || "").trim();
      const finalReason =
        reasonCategory === "other"
          ? customNote.trim() || "other"
          : customNote.trim()
            ? `${reasonCategory}: ${customNote.trim()}`
            : reasonCategory;

      const payload = {
        paymentId: finalPaymentId,
        ...(refundMode === "partial"
          ? { amount: minorAmount }
          : activePayment
            ? { amount: remainingRefundable }
            : {}),
        reason: finalReason,
      };

      const { data, idempotentReplay } = await createRefund(
        payload,
        accessToken,
        idempotencyKey,
      );

      if (idempotentReplay) {
        toast.warning(
          "Existing refund replayed",
          `Refund ${shortId(data.refund?._id || data._id)} was already initiated.`,
        );
      } else {
        toast.success(
          "Refund initiated",
          minorAmount > 0
            ? `Successfully enqueued refund of ${formatMoney(minorAmount, currency)}.`
            : "Successfully enqueued refund request.",
        );
      }

      if (onSuccess) {
        onSuccess(data.refund || data);
      }
      onClose();
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        general: err.message || "Failed to initiate refund.",
      }));
      toast.error("Refund failed", err.message || "An error occurred.");
    } finally {
      setSubmitting(false);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 p-3 sm:p-6 flex items-center justify-center animate-fade-in overflow-y-auto">
      {/* Subtle backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/35 dark:bg-black/65 backdrop-blur-[2px] transition-opacity"
        onClick={() => {
          if (!submitting) onClose();
        }}
        aria-hidden="true"
      />

      {/* Modal Dialog */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="refund-modal-title"
        className="relative w-full max-w-lg max-h-[90dvh] flex flex-col rounded-2xl border border-fin-border bg-fin-card shadow-2xl transition-all overflow-hidden z-10 m-auto"
      >
        {/* Fixed Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-fin-border px-4 sm:px-6 py-3.5 sm:py-4 bg-fin-chrome">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20">
              <RotateCcw className="h-4 w-4" />
            </span>
            <div>
              <h2 id="refund-modal-title" className="text-base font-bold text-fin-primary">
                Issue Refund
              </h2>
              <p className="text-xs text-fin-secondary">
                Select a payment and confirm the amount to return.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="grid h-10 w-10 sm:h-8 sm:w-8 place-items-center rounded-lg text-fin-muted hover:bg-fin-inset hover:text-fin-primary transition-colors"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {/* General Error Banner */}
            {errors.general && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
                <div className="flex-1">{errors.general}</div>
              </div>
            )}

            {/* Payment Selection / Selected Payment Card */}
            {activePayment ? (
              <div className="rounded-xl border border-[#A855F7]/35 bg-[#F0E7FF]/40 p-4 space-y-3 dark:border-[#A855F7]/35 dark:bg-purple-500/[0.06]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#8B3DFA] dark:text-[#A855F7]" />
                      <span className="text-xs font-semibold text-fin-primary">
                        Selected Payment
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-fin-secondary">
                      {activePayment.customerEmail || activePayment.customerName || "Customer payment"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-md border border-fin-border bg-fin-card px-2 py-0.5 font-mono text-[11px] font-semibold text-[#8B3DFA] dark:text-[#A855F7]">
                      {shortId(activePayment.paymentId || activePayment._id)}
                    </span>
                    {!payment && (
                      <button
                        type="button"
                        onClick={() => {
                          setActivePayment(null);
                          setPaymentId("");
                          setErrors((prev) => ({ ...prev, paymentId: undefined, general: undefined, amount: undefined }));
                        }}
                        className="text-[11px] font-medium text-fin-secondary hover:text-fin-primary underline"
                      >
                        Change
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 border-t border-fin-border pt-2.5 text-xs tabular-nums">
                  <div>
                    <p className="text-[10px] text-fin-muted uppercase font-semibold tracking-wider">
                      Original
                    </p>
                    <p className="mt-0.5 font-bold text-fin-primary">
                      {formatMoney(totalAmount, currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-fin-muted uppercase font-semibold tracking-wider">
                      Refunded
                    </p>
                    <p className="mt-0.5 font-bold text-rose-600 dark:text-rose-400">
                      {formatMoney(refundedAmount, currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold uppercase tracking-wider">
                      Refundable
                    </p>
                    <p className="mt-0.5 font-bold text-emerald-700 dark:text-emerald-400">
                      {formatMoney(remainingRefundable, currency)}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Mode Toggle: Search vs Manual ID Fallback */}
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-fin-primary">
                    {entryMode === "search" ? "Select a payment" : "Manual Payment ID"}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setEntryMode((m) => (m === "search" ? "manual" : "search"));
                      setErrors((prev) => ({ ...prev, paymentId: undefined }));
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8B3DFA] hover:text-[#7C2AE8] dark:text-[#A855F7] dark:hover:text-[#C084FC]"
                  >
                    {entryMode === "search" ? (
                      <>
                        <Keyboard className="h-3 w-3" />
                        Enter ID manually
                      </>
                    ) : (
                      <>
                        <Search className="h-3 w-3" />
                        Search payments instead
                      </>
                    )}
                  </button>
                </div>

                {entryMode === "search" ? (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fin-muted" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          if (errors.paymentId) {
                            setErrors((prev) => ({ ...prev, paymentId: undefined }));
                          }
                        }}
                        placeholder="Search by Payment ID, email, or amount…"
                        aria-label="Search payments for refund"
                        className="input pl-9 pr-8 text-xs sm:text-sm"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          aria-label="Clear payment search"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-fin-muted hover:text-fin-primary"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {errors.paymentId && (
                      <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                        {errors.paymentId}
                      </p>
                    )}

                    {/* Search Results List */}
                    <div className="max-h-56 overflow-y-auto rounded-xl border border-fin-border bg-fin-inset/40 divide-y divide-fin-border">
                      {paymentsLoading ? (
                        <div className="flex items-center justify-center gap-2 py-8 text-xs text-fin-muted">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Loading payments…
                        </div>
                      ) : paymentsError ? (
                        <div className="p-4 text-center text-xs text-rose-600 dark:text-rose-400">
                          {paymentsError}
                        </div>
                      ) : availablePayments.length === 0 ? (
                        <div className="p-5 text-center text-xs text-fin-muted">
                          No payments found in this account yet.
                        </div>
                      ) : filteredPayments.length === 0 ? (
                        <div className="p-5 text-center text-xs text-fin-muted">
                          No payments match &ldquo;{searchQuery}&rdquo;. Try another email, amount, or switch to manual ID entry.
                        </div>
                      ) : (
                        filteredPayments.slice(0, 20).map((p) => {
                          const pStatus = statusStyle(PAYMENT_STATUS_STYLES, p.status);
                          const elig = getRefundEligibility(p);
                          return (
                            <button
                              key={p.paymentId}
                              type="button"
                              disabled={!elig.eligible}
                              onClick={() => handleSelectPayment(p)}
                              title={elig.reason || "Select this payment for refund"}
                              className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                                elig.eligible
                                  ? "bg-fin-card hover:bg-[#F0E7FF]/60 dark:hover:bg-purple-500/10 cursor-pointer"
                                  : "bg-fin-inset/50 opacity-60 cursor-not-allowed"
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-xs font-semibold text-fin-primary">
                                    {shortId(p.paymentId)}
                                  </span>
                                  <span className={`chip text-[10px] py-0 px-1.5 ${pStatus.className}`}>
                                    {pStatus.label}
                                  </span>
                                </div>
                                <p className="mt-0.5 truncate text-[11px] text-fin-secondary">
                                  {p.customerEmail || p.customerName || "—"}
                                </p>
                                <p
                                  className={`mt-0.5 text-[10px] font-medium ${
                                    elig.eligible
                                      ? "text-emerald-700 dark:text-emerald-400"
                                      : "text-fin-muted"
                                  }`}
                                >
                                  {elig.label}
                                </p>
                              </div>
                              <div className="shrink-0 text-right tabular-nums">
                                <p className="text-xs font-bold text-fin-primary">
                                  {formatMoney(p.amount, p.currency)}
                                </p>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                ) : (
                  <Input
                    placeholder="e.g. 671146869b8fa588ca752f92"
                    value={paymentId}
                    onChange={(e) => {
                      setPaymentId(e.target.value);
                      setErrors((prev) => ({ ...prev, paymentId: undefined }));
                    }}
                    error={errors.paymentId}
                    hint="Paste the full 24-character Payment ID if it is not shown in recent payments."
                    required
                  />
                )}
              </div>
            )}

            {/* Refund Type Selection */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-fin-primary">
                Refund Amount
              </label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setRefundMode("full");
                    setErrors((prev) => ({ ...prev, amount: undefined }));
                  }}
                  className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition ${
                    refundMode === "full"
                      ? "border-[#8B3DFA] bg-[#F0E7FF] ring-1 ring-[#8B3DFA]/20 text-fin-primary dark:border-[#A855F7]/60 dark:bg-[#A855F7]/15 dark:ring-[#A855F7]/30"
                      : "border-fin-border bg-fin-inset/50 hover:border-fin-borderBtn text-fin-secondary"
                  }`}
                >
                  <span className="text-xs font-bold text-fin-primary">Full Refund</span>
                  <span className="mt-0.5 text-[11px] text-fin-secondary tabular-nums">
                    {activePayment ? formatMoney(remainingRefundable, currency) : "Entire remaining balance"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setRefundMode("partial")}
                  className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition ${
                    refundMode === "partial"
                      ? "border-[#8B3DFA] bg-[#F0E7FF] ring-1 ring-[#8B3DFA]/20 text-fin-primary dark:border-[#A855F7]/60 dark:bg-[#A855F7]/15 dark:ring-[#A855F7]/30"
                      : "border-fin-border bg-fin-inset/50 hover:border-fin-borderBtn text-fin-secondary"
                  }`}
                >
                  <span className="text-xs font-bold text-fin-primary">Partial Refund</span>
                  <span className="mt-0.5 text-[11px] text-fin-secondary">
                    Specify custom amount
                  </span>
                </button>
              </div>
            </div>

            {/* Partial Amount Input & Quick Chips */}
            {refundMode === "partial" && (
              <div className="space-y-2.5 rounded-xl border border-fin-border bg-fin-inset/60 p-3.5">
                <Input
                  label={`Amount to refund (${currency})`}
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  placeholder={activePayment ? remainingMajor : "0.00"}
                  value={customAmount}
                  onChange={(e) => {
                    setCustomAmount(e.target.value);
                    setErrors((prev) => ({ ...prev, amount: undefined }));
                  }}
                  error={errors.amount}
                  required
                />

                {activePayment && remainingRefundable > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] font-medium text-fin-muted mr-1">Presets:</span>
                    {[25, 50, 75, 100].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => handlePresetPercent(pct)}
                        className="rounded-lg border border-fin-border bg-fin-card px-2 py-0.5 text-[11px] font-semibold text-fin-primary hover:border-fin-borderBtn hover:bg-fin-inset transition-colors"
                      >
                        {pct === 100 ? "Max" : `${pct}%`}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Reason Selection */}
            <div className="space-y-3">
              <Select
                label="Reason for refund"
                value={reasonCategory}
                onChange={(e) => setReasonCategory(e.target.value)}
              >
                {PRESET_REASONS.map((r) => (
                  <option key={r.value} value={r.value} className="bg-fin-card text-fin-primary">
                    {r.label}
                  </option>
                ))}
              </Select>

              <Input
                label="Notes or memo (optional)"
                placeholder="e.g. Customer returned damaged parcel on Oct 17"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
              />
            </div>

            {/* Idempotency Protection Collapsible */}
            <details className="group rounded-xl border border-fin-border bg-fin-inset/60 p-3 text-xs">
              <summary className="flex cursor-pointer items-center justify-between font-semibold text-fin-primary select-none">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#8B3DFA] dark:text-[#A855F7]" />
                  <span>Idempotency Key</span>
                </span>
                <span className="text-fin-muted group-open:rotate-180 transition-transform">▾</span>
              </summary>
              <div className="mt-2.5 space-y-2 text-fin-secondary">
                <p className="text-[11px]">
                  Guarantees this refund will never be double-charged or processed twice.
                </p>
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-lg border border-fin-border bg-fin-card px-2.5 py-1.5 font-mono text-[11px] text-fin-primary">
                    {idempotencyKey}
                  </code>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setIdempotencyKey(generateIdempotencyKey("rfn"))}
                  >
                    <RefreshCw className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            </details>

            {/* Notice */}
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/5 dark:text-amber-300/90 flex items-start gap-2">
              <HelpCircle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>
                Executing this refund triggers the upstream Razorpay refund API, records an immutable <strong>DEBIT</strong> ledger entry, and emits a webhook.
              </span>
            </div>
          </div>

          {/* Sticky Modal Actions Footer */}
          <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-fin-border bg-fin-chrome px-4 py-3.5 sm:flex-row sm:items-center sm:justify-end sm:px-6 sm:py-4">
            <Button
              type="button"
              variant="secondary"
              className="w-full sm:w-auto"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              className="w-full sm:w-auto"
              loading={submitting}
              disabled={Boolean(activePayment && remainingRefundable <= 0)}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>
                Process Refund{" "}
                {minorAmount > 0
                  ? `(${formatMoney(minorAmount, currency)})`
                  : refundMode === "full"
                    ? "(Full)"
                    : ""}
              </span>
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

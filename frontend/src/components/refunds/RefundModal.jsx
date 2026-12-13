import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  RotateCcw,
  X,
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  RefreshCw,
  ShieldCheck,
  CreditCard,
} from "lucide-react";
import { createRefund } from "../../lib/api.js";
import { formatMoney, generateIdempotencyKey, shortId, toMinorUnits } from "../../lib/format.js";
import { getSessionPayments } from "../../lib/paymentStore.js";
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

export default function RefundModal({
  isOpen,
  onClose,
  payment = null,
  onSuccess,
}) {
  const { accessToken, merchant } = useAuth();
  const toast = useToast();

  const [activePayment, setActivePayment] = useState(payment);
  const [paymentId, setPaymentId] = useState("");
  const [refundMode, setRefundMode] = useState("full"); // "full" or "partial"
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
      setRefundMode("full");
      setCustomAmount("");
      setReasonCategory("requested_by_customer");
      setCustomNote("");
      setIdempotencyKey(generateIdempotencyKey("rfn"));
      setErrors({});
    }
  }, [isOpen, payment]);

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

  if (!isOpen) return null;

  const totalAmount = activePayment?.amount || 0;
  const refundedAmount = activePayment?.refundedAmount || 0;
  const currency = activePayment?.currency || "INR";
  const remainingRefundable = Math.max(0, totalAmount - refundedAmount);

  // Remaining refundable in major units (for placeholder / presets)
  const remainingMajor = (remainingRefundable / 100).toFixed(2);

  // Calculate refund amount in minor units
  const minorAmount =
    refundMode === "full"
      ? remainingRefundable
      : toMinorUnits(customAmount, currency);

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
      nextErrors.paymentId = "Payment ID is required.";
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
        ...(refundMode === "partial" ? { amount: minorAmount } : activePayment ? { amount: remainingRefundable } : {}),
        reason: finalReason,
      };

      const { data, idempotentReplay } = await createRefund(
        payload,
        accessToken,
        idempotencyKey
      );

      if (idempotentReplay) {
        toast.warning(
          "Existing refund replayed",
          `Refund ${shortId(data.refund?._id || data._id)} was already initiated.`
        );
      } else {
        toast.success(
          "Refund initiated",
          `Successfully enqueued refund of ${formatMoney(minorAmount, currency)}.`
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

  const recentSucceededPayments = getSessionPayments(merchant?._id).filter((p) => p.status === "SUCCEEDED");

  return createPortal(
    <div className="fixed inset-0 z-50 p-3 sm:p-6 flex items-center justify-center animate-fade-in overflow-y-auto">
      {/* Frosted backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/50 dark:bg-black/75 backdrop-blur-md transition-opacity"
        onClick={() => {
          if (!submitting) onClose();
        }}
        aria-hidden="true"
      />

      {/* Modal Dialog - Perfectly Centered in Viewport */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="refund-modal-title"
        className="relative w-full max-w-lg max-h-[90dvh] flex flex-col rounded-2xl border border-fin-border bg-fin-card shadow-xl transition-all overflow-hidden z-10 m-auto"
      >
        {/* Header - Fixed at Top */}
        <div className="flex shrink-0 items-center justify-between border-b border-fin-border px-4 sm:px-6 py-3.5 sm:py-4 bg-fin-chrome">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20">
              <RotateCcw className="h-4 w-4" />
            </span>
            <div>
              <h2 id="refund-modal-title" className="text-base font-bold text-fin-primary">Issue Refund</h2>
              <p className="text-xs text-fin-secondary">
                Return money to the customer and update your store balance.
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

        {/* Form with Scrollable Body and Fixed Footer */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          {/* Scrollable Form Content */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {/* General Error Banner */}
            {errors.general && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
                <div className="flex-1">{errors.general}</div>
              </div>
            )}

            {/* Payment Context Card */}
            {activePayment ? (
              <div className="rounded-xl border border-fin-border bg-fin-inset/60 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-fin-secondary">Selected Payment</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#0D9488] dark:text-[#2DD4BF]">
                      {shortId(activePayment.paymentId || activePayment._id)}
                    </span>
                    {!payment && (
                      <button
                        type="button"
                        onClick={() => {
                          setActivePayment(null);
                          setPaymentId("");
                        }}
                        className="text-[10px] text-fin-muted hover:text-fin-primary underline"
                      >
                        Change
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2.5 border-t border-fin-border pt-2.5 text-xs sm:grid-cols-3">
                  <div>
                    <p className="text-[11px] text-fin-muted uppercase font-mono tracking-wider">Total Charged</p>
                    <p className="font-bold text-fin-primary">
                      {formatMoney(totalAmount, currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-fin-muted uppercase font-mono tracking-wider">Refunded</p>
                    <p className="font-bold text-rose-600 dark:text-rose-400">
                      {formatMoney(refundedAmount, currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium uppercase font-mono tracking-wider">Refundable</p>
                    <p className="font-bold text-emerald-700 dark:text-emerald-400">
                      {formatMoney(remainingRefundable, currency)}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Input
                  label="Payment ID"
                  placeholder="e.g. 671146869b8fa588ca752f92"
                  value={paymentId}
                  onChange={(e) => {
                    setPaymentId(e.target.value);
                    setErrors((prev) => ({ ...prev, paymentId: undefined }));
                  }}
                  error={errors.paymentId}
                  required
                />
                {recentSucceededPayments.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] text-fin-muted font-medium">Recent:</span>
                    {recentSucceededPayments.slice(0, 3).map((p) => (
                      <button
                        key={p.paymentId || p._id}
                        type="button"
                        onClick={() => {
                          setPaymentId(p.paymentId || p._id);
                          setActivePayment(p);
                          setErrors((prev) => ({ ...prev, paymentId: undefined, general: undefined }));
                        }}
                        className="rounded-md border border-fin-border bg-fin-inset px-2 py-0.5 font-mono text-[10px] font-medium text-fin-primary hover:border-fin-borderBtn hover:bg-fin-navActive transition-colors"
                      >
                        {shortId(p.paymentId || p._id)} ({formatMoney(p.amount, p.currency)})
                      </button>
                    ))}
                  </div>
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
                      ? "border-[#0D9488] bg-teal-50 ring-1 ring-teal-500/20 text-fin-primary dark:border-[#2DD4BF]/60 dark:bg-teal-400/10 dark:ring-teal-400/30"
                      : "border-fin-border bg-fin-inset/50 hover:border-fin-borderBtn text-fin-secondary"
                  }`}
                >
                  <span className="text-xs font-bold text-fin-primary">Full Refund</span>
                  <span className="mt-0.5 text-[11px] text-fin-secondary">
                    {activePayment ? formatMoney(remainingRefundable, currency) : "Entire remaining balance"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setRefundMode("partial")}
                  className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition ${
                    refundMode === "partial"
                      ? "border-[#0D9488] bg-teal-50 ring-1 ring-teal-500/20 text-fin-primary dark:border-[#2DD4BF]/60 dark:bg-teal-400/10 dark:ring-teal-400/30"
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
                  placeholder={remainingMajor}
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
                  <ShieldCheck className="h-3.5 w-3.5 text-[#0D9488] dark:text-[#2DD4BF]" />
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
                Process Refund {minorAmount > 0 ? `(${formatMoney(minorAmount, currency)})` : refundMode === "full" ? "(Full)" : ""}
              </span>
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

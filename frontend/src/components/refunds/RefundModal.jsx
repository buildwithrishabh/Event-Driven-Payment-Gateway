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
  const { apiKey, merchant } = useAuth();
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
        apiKey,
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
      {/* Dark frosted glass backdrop */}
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-md transition-opacity"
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
        className="relative w-full max-w-lg max-h-[90dvh] flex flex-col rounded-2xl border border-[#232529] bg-[#16171A] shadow-card transition-all overflow-hidden z-10 m-auto"
      >
        {/* Header - Fixed at Top */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#232529] px-4 sm:px-6 py-3.5 sm:py-4 bg-[#16171A]">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20">
              <RotateCcw className="h-4 w-4" />
            </span>
            <div>
              <h2 id="refund-modal-title" className="text-base font-bold text-[#F4F4F5]">Issue Refund</h2>
              <p className="text-xs text-zinc-400">
                Return money to the customer and update your store balance.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="grid h-10 w-10 sm:h-8 sm:w-8 place-items-center rounded-lg text-zinc-400 hover:bg-white/5 hover:text-white transition-colors"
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
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                <div className="flex-1">{errors.general}</div>
              </div>
            )}

            {/* Payment Context Card */}
            {activePayment ? (
              <div className="rounded-xl border border-[#232529] bg-[#111215] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-400">Selected Payment</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#2DD4BF]">
                      {shortId(activePayment.paymentId || activePayment._id)}
                    </span>
                    {!payment && (
                      <button
                        type="button"
                        onClick={() => {
                          setActivePayment(null);
                          setPaymentId("");
                        }}
                        className="text-[10px] text-zinc-500 hover:text-zinc-300 underline"
                      >
                        Change
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2.5 border-t border-[#1E2024] pt-2.5 text-xs sm:grid-cols-3">
                  <div>
                    <p className="text-[11px] text-zinc-500 uppercase font-mono tracking-wider">Total Charged</p>
                    <p className="font-bold text-[#F4F4F5]">
                      {formatMoney(totalAmount, currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-500 uppercase font-mono tracking-wider">Refunded</p>
                    <p className="font-bold text-rose-400">
                      {formatMoney(refundedAmount, currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-emerald-400 font-medium uppercase font-mono tracking-wider">Refundable</p>
                    <p className="font-bold text-emerald-400">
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
                    <span className="text-[11px] text-zinc-500 font-medium">Recent:</span>
                    {recentSucceededPayments.slice(0, 3).map((p) => (
                      <button
                        key={p.paymentId || p._id}
                        type="button"
                        onClick={() => {
                          setPaymentId(p.paymentId || p._id);
                          setActivePayment(p);
                          setErrors((prev) => ({ ...prev, paymentId: undefined, general: undefined }));
                        }}
                        className="rounded-md border border-[#26282E] bg-[#111215] px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-300 hover:bg-[#1E2024] hover:text-white transition-colors"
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
              <label className="block text-xs font-semibold text-zinc-300">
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
                      ? "border-[#2DD4BF]/60 bg-teal-400/10 ring-1 ring-teal-400/30 text-fin-primary"
                      : "border-fin-border bg-fin-inset hover:border-fin-borderBtn text-fin-secondary"
                  }`}
                >
                  <span className="text-xs font-bold text-white">Full Refund</span>
                  <span className="mt-0.5 text-[11px] text-zinc-400">
                    {activePayment ? formatMoney(remainingRefundable, currency) : "Entire remaining balance"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setRefundMode("partial")}
                  className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition ${
                    refundMode === "partial"
                      ? "border-[#2DD4BF]/60 bg-teal-400/10 ring-1 ring-teal-400/30 text-fin-primary"
                      : "border-fin-border bg-fin-inset hover:border-fin-borderBtn text-fin-secondary"
                  }`}
                >
                  <span className="text-xs font-bold text-white">Partial Refund</span>
                  <span className="mt-0.5 text-[11px] text-zinc-400">
                    Specify custom amount
                  </span>
                </button>
              </div>
            </div>

            {/* Partial Amount Input & Quick Chips */}
            {refundMode === "partial" && (
              <div className="space-y-2.5 rounded-xl border border-[#232529] bg-[#111215] p-3.5">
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
                    <span className="text-[11px] font-medium text-zinc-500 mr-1">Presets:</span>
                    {[25, 50, 75, 100].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => handlePresetPercent(pct)}
                        className="rounded-lg border border-[#26282E] bg-[#16171A] px-2 py-0.5 text-[11px] font-semibold text-zinc-300 hover:bg-[#1E2024] hover:text-white transition-colors"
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
                  <option key={r.value} value={r.value} className="bg-[#16171A] text-zinc-200">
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
            <details className="group rounded-xl border border-[#232529] bg-[#111215] p-3 text-xs">
              <summary className="flex cursor-pointer items-center justify-between font-semibold text-zinc-300 select-none">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#2DD4BF]" />
                  <span>Idempotency Key</span>
                </span>
                <span className="text-zinc-500 group-open:rotate-180 transition-transform">▾</span>
              </summary>
              <div className="mt-2.5 space-y-2 text-zinc-400">
                <p className="text-[11px]">
                  Guarantees this refund will never be double-charged or processed twice.
                </p>
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-lg border border-[#232529] bg-[#0C0D0E] px-2.5 py-1.5 font-mono text-[11px] text-zinc-300">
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
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-[11px] text-amber-300/90 flex items-start gap-2">
              <HelpCircle className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5" />
              <span>
                Executing this refund triggers the upstream Razorpay refund API, records an immutable <strong>DEBIT</strong> ledger entry, and emits a webhook.
              </span>
            </div>
          </div>

          {/* Sticky Modal Actions Footer */}
          <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-[#232529] bg-[#16171A] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-end sm:px-6 sm:py-4">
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

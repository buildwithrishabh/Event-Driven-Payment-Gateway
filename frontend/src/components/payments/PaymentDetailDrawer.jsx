import { useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Maximize2,
  RotateCcw,
  ShieldCheck,
  User,
  X,
  XCircle,
} from "lucide-react";
import { getPaymentRefunds } from "../../lib/api.js";
import {
  PAYMENT_REFUND_STATUS_STYLES,
  PAYMENT_STATUS_STYLES,
  REFUND_STATUS_STYLES,
  statusStyle,
} from "../../lib/constants.js";
import { formatDateTime, formatMoney, shortId } from "../../lib/format.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useFetch } from "../../hooks/useFetch.js";
import Button, { buttonClassName } from "../ui/Button.jsx";
import CopyButton from "../ui/CopyButton.jsx";
import { InfoRow } from "../ui/InfoRow.jsx";
import { SkeletonRows } from "../ui/Skeleton.jsx";

export default function PaymentDetailDrawer({ payment, onClose, onRefund }) {
  const { accessToken } = useAuth();
  const paymentId = payment?.paymentId || payment?._id || "";

  useEffect(() => {
    if (!payment) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [payment, onClose]);

  const refundsFetch = useFetch(
    () => getPaymentRefunds(paymentId, accessToken),
    [accessToken, paymentId],
    { enabled: Boolean(payment && accessToken && paymentId) },
  );

  const refundHistory = useMemo(() => {
    const list =
      refundsFetch.data?.refunds ||
      refundsFetch.data?.data ||
      (Array.isArray(refundsFetch.data) ? refundsFetch.data : []);
    return list;
  }, [refundsFetch.data]);

  if (!payment) return null;

  const pStatus = statusStyle(PAYMENT_STATUS_STYLES, payment.status);
  const rStatus = statusStyle(
    PAYMENT_REFUND_STATUS_STYLES,
    payment.refundStatus || "NONE",
  );
  const grossAmount = Number(payment.amount) || 0;
  const feeAmount = Number(payment.feeAmount) || 0;
  const refundedAmount = Number(payment.refundedAmount) || 0;
  const netBeforeRefund =
    typeof payment.netAmount === "number"
      ? payment.netAmount
      : grossAmount - feeAmount;
  const refundableRemaining = Math.max(0, grossAmount - refundedAmount);
  const canRefund = payment.status === "SUCCEEDED" && refundableRemaining > 0;
  const checkoutUrl = `${window.location.origin}/checkout/${paymentId}`;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Payment details"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close payment drawer"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/35 dark:bg-black/65 backdrop-blur-[2px] transition-opacity"
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 flex h-[100dvh] max-h-[100dvh] w-full flex-col border-l border-fin-border bg-fin-card shadow-2xl sm:max-w-[460px]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-fin-border px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-fin-border bg-fin-inset text-[#4338CA] dark:text-[#6366F1]">
              <CreditCard className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-fin-primary">
                Payment details
              </h2>
              <p className="font-mono text-[11px] text-fin-muted">
                {shortId(paymentId)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="grid h-10 w-10 sm:h-8 sm:w-8 shrink-0 place-items-center rounded-md border border-transparent text-fin-muted transition-colors hover:border-fin-border hover:bg-fin-card hover:text-fin-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* Amount Summary Card */}
          <div className="rounded-xl border border-fin-border bg-fin-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium uppercase tracking-wider text-fin-muted">
                Gross amount
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`chip ${pStatus.className}`}>{pStatus.label}</span>
                {payment.refundStatus && payment.refundStatus !== "NONE" && (
                  <span className={`chip ${rStatus.className}`}>{rStatus.label}</span>
                )}
              </div>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight text-fin-primary tabular-nums">
              {formatMoney(grossAmount, payment.currency)}
            </p>
            {payment.description && (
              <p className="mt-1 text-xs text-fin-secondary">{payment.description}</p>
            )}

            {/* Payment Link for in-flight payments */}
            {(payment.status === "CREATED" || payment.status === "PROCESSING") && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-fin-border bg-fin-inset px-2.5 py-2">
                <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-fin-secondary">
                  {checkoutUrl}
                </code>
                <CopyButton value={checkoutUrl} label="Copy link" />
              </div>
            )}
          </div>

          {/* Fee & Refund Breakdown (Payment view, separate from Ledger) */}
          <section aria-label="Fee breakdown">
            <div className="mb-2 flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-fin-muted" />
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-fin-muted">
                Fees &amp; refund summary
              </h3>
            </div>
            <div className="rounded-xl border border-fin-border bg-fin-card px-4">
              <dl className="divide-y divide-fin-border">
                <InfoRow
                  label="Gross Payment"
                  value={formatMoney(grossAmount, payment.currency)}
                />
                <InfoRow label="Platform Fee">
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      feeAmount > 0 ? "text-amber-700 dark:text-[#FBBF24]" : "text-fin-muted"
                    }`}
                  >
                    {feeAmount > 0
                      ? `-${formatMoney(feeAmount, payment.currency)}`
                      : "—"}
                  </span>
                </InfoRow>
                <InfoRow label="Net After Fee">
                  <span className="text-xs font-semibold text-fin-primary tabular-nums">
                    {payment.status === "SUCCEEDED"
                      ? formatMoney(Math.max(0, netBeforeRefund), payment.currency)
                      : "—"}
                  </span>
                </InfoRow>
                <InfoRow label="Total Refunded">
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      refundedAmount > 0 ? "text-rose-600 dark:text-[#FB7185]" : "text-fin-muted"
                    }`}
                  >
                    {refundedAmount > 0
                      ? `-${formatMoney(refundedAmount, payment.currency)}`
                      : formatMoney(0, payment.currency)}
                  </span>
                </InfoRow>
                {canRefund && (
                  <InfoRow label="Refundable Remaining">
                    <span className="text-xs font-semibold text-emerald-700 dark:text-[#10B981] tabular-nums">
                      {formatMoney(refundableRemaining, payment.currency)}
                    </span>
                  </InfoRow>
                )}
              </dl>
            </div>
          </section>

          {/* Customer Information */}
          <section aria-label="Customer information">
            <div className="mb-2 flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 text-fin-muted" />
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-fin-muted">
                Customer
              </h3>
            </div>
            <div className="rounded-xl border border-fin-border bg-fin-card px-4">
              <dl className="divide-y divide-fin-border">
                <InfoRow label="Name" value={payment.customerName || "—"} />
                <InfoRow label="Email" value={payment.customerEmail || "—"} />
                <InfoRow label="Phone" value={payment.customerPhone || "—"} />
              </dl>
            </div>
          </section>

          {/* Gateway References */}
          <section aria-label="Gateway reference">
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-fin-muted">
              Gateway reference
            </h3>
            <div className="rounded-xl border border-fin-border bg-fin-card px-4">
              <dl className="divide-y divide-fin-border">
                <InfoRow label="Payment ID">
                  <div className="flex items-center justify-end gap-1.5">
                    <span className="font-mono text-xs text-[#4338CA] dark:text-[#6366F1]">
                      {shortId(paymentId)}
                    </span>
                    <CopyButton
                      value={String(paymentId)}
                      showLabel={false}
                      label="Copy payment ID"
                    />
                  </div>
                </InfoRow>
                {payment.razorpayOrderId && (
                  <InfoRow label="Razorpay Order">
                    <div className="flex items-center justify-end gap-1.5">
                      <span className="font-mono text-xs text-fin-primary">
                        {payment.razorpayOrderId}
                      </span>
                      <CopyButton
                        value={payment.razorpayOrderId}
                        showLabel={false}
                        label="Copy order ID"
                      />
                    </div>
                  </InfoRow>
                )}
                {payment.razorpayPaymentId && (
                  <InfoRow label="Razorpay Payment">
                    <div className="flex items-center justify-end gap-1.5">
                      <span className="font-mono text-xs text-fin-primary">
                        {payment.razorpayPaymentId}
                      </span>
                      <CopyButton
                        value={payment.razorpayPaymentId}
                        showLabel={false}
                        label="Copy gateway payment ID"
                      />
                    </div>
                  </InfoRow>
                )}
                {payment.failureReason && (
                  <InfoRow label="Failure Reason">
                    <span className="text-xs font-medium text-[#FB7185]">
                      {payment.failureReason}
                    </span>
                  </InfoRow>
                )}
                <InfoRow label="Created" value={formatDateTime(payment.createdAt)} />
              </dl>
            </div>
          </section>

          {/* Payment Lifecycle */}
          <section aria-label="Payment lifecycle">
            <div className="mb-2 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-fin-muted" />
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-fin-muted">
                Lifecycle
              </h3>
            </div>
            <div className="rounded-xl border border-fin-border bg-fin-card p-3.5">
              <ol className="space-y-2.5 text-xs">
                <li className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-fin-primary font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-[#10B981]" />
                    Order Created
                  </span>
                  <span className="text-[11px] text-fin-muted">
                    {formatDateTime(payment.createdAt)}
                  </span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-fin-primary font-medium">
                    {payment.status === "SUCCEEDED" ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-[#10B981]" />
                    ) : payment.status === "FAILED" || payment.status === "CANCELLED" ? (
                      <XCircle className="h-3.5 w-3.5 text-rose-600 dark:text-[#FB7185]" />
                    ) : (
                      <Clock className="h-3.5 w-3.5 text-[#4338CA] dark:text-[#6366F1]" />
                    )}
                    {pStatus.label}
                  </span>
                  {payment.updatedAt && (
                    <span className="text-[11px] text-fin-muted">
                      {formatDateTime(payment.updatedAt)}
                    </span>
                  )}
                </li>
              </ol>
            </div>
          </section>

          {/* Refund History */}
          <section aria-label="Refund history">
            <div className="mb-2 flex items-center gap-1.5">
              <RotateCcw className="h-3.5 w-3.5 text-fin-muted" />
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-fin-muted">
                Refund history ({refundHistory.length})
              </h3>
            </div>

            {refundsFetch.loading && !refundHistory.length ? (
              <div className="rounded-xl border border-fin-border bg-fin-card p-3">
                <SkeletonRows rows={2} />
              </div>
            ) : refundHistory.length > 0 ? (
              <div className="space-y-2">
                {refundHistory.map((refund) => {
                  const refStyle = statusStyle(REFUND_STATUS_STYLES, refund.status);
                  return (
                    <div
                      key={refund._id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-fin-border bg-fin-card p-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`chip ${refStyle.className}`}>
                            {refStyle.label}
                          </span>
                          <span className="font-mono text-[11px] text-fin-muted">
                            {shortId(refund._id)}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs text-fin-secondary">
                          {refund.reason || "Customer refund"}
                        </p>
                        <p className="mt-0.5 text-[11px] text-fin-muted">
                          {formatDateTime(refund.createdAt)}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-bold text-rose-600 dark:text-[#FB7185] tabular-nums">
                        -{formatMoney(refund.amount, refund.currency)}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-fin-border bg-fin-inset/40 px-4 py-3 text-xs text-fin-muted">
                No refunds recorded for this payment.
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-fin-border bg-fin-card/50 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          {canRefund ? (
            <Button
              variant="danger"
              size="sm"
              onClick={() => onRefund?.(payment)}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Issue refund
            </Button>
          ) : (
            <span />
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/payments/${encodeURIComponent(paymentId)}`}
              onClick={onClose}
              className={buttonClassName({ variant: "secondary", size: "sm" })}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Open Full Details
            </Link>
            {(payment.status === "CREATED" || payment.status === "PROCESSING") && (
              <Link
                to={`/checkout/${encodeURIComponent(paymentId)}`}
                target="_blank"
                rel="noreferrer"
                className={buttonClassName({ variant: "primary", size: "sm" })}
              >
                Open checkout
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            )}
            <button
              type="button"
              onClick={onClose}
              className={buttonClassName({ variant: "ghost", size: "sm" })}
            >
              Close
            </button>
          </div>
        </div>
      </aside>
    </div>,
    document.body,
  );
}

import { useState, useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ExternalLink, Receipt, RefreshCw, RotateCcw } from "lucide-react";
import { ApiError, getPayment, getPaymentRefunds } from "../lib/api.js";
import { formatDateTime, formatMoney, shortId } from "../lib/format.js";
import {
  PAYMENT_STATUS_STYLES,
  REFUND_STATUS_STYLES,
  PAYMENT_REFUND_STATUS_STYLES,
  statusStyle,
} from "../lib/constants.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useFetch } from "../hooks/useFetch.js";
import { saveSessionPayment } from "../lib/paymentStore.js";
import PageHeader from "../components/ui/PageHeader.jsx";
import Button, { buttonClassName } from "../components/ui/Button.jsx";
import CopyButton from "../components/ui/CopyButton.jsx";
import { Card, CardBody } from "../components/ui/Card.jsx";
import { InfoRow } from "../components/ui/InfoRow.jsx";
import { LoadingBlock } from "../components/ui/Spinner.jsx";
import RefundModal from "../components/refunds/RefundModal.jsx";

export default function PaymentDetailPage() {
  const { id } = useParams();
  const { accessToken } = useAuth();
  const [refundModalOpen, setRefundModalOpen] = useState(false);

  const { data: payment, loading, error, refresh } = useFetch(
    () => getPayment(id, accessToken),
    [id, accessToken],
    { enabled: Boolean(id && accessToken) }
  );

  const refundsFetch = useFetch(
    () => getPaymentRefunds(payment?._id || id, accessToken),
    [payment?._id || id, accessToken],
    { enabled: Boolean((payment?._id || id) && accessToken) }
  );

  useEffect(() => {
    if (payment) saveSessionPayment({ ...payment, paymentId: payment.paymentId || payment._id });
  }, [payment]);

  const status = statusStyle(PAYMENT_STATUS_STYLES, payment?.status);
  const notFound = error instanceof ApiError && error.status === 404;
  const invalidId = error instanceof ApiError && error.status === 400;

  const totalAmount = payment?.amount || 0;
  const refundedAmount = payment?.refundedAmount || 0;
  const remainingRefundable = Math.max(0, totalAmount - refundedAmount);
  const canRefund = payment?.status === "SUCCEEDED" && remainingRefundable > 0;
  const refundList = refundsFetch.data?.refunds || [];
  const refundStatusStyle = statusStyle(
    PAYMENT_REFUND_STATUS_STYLES,
    payment?.refundStatus || (refundedAmount > 0 ? (remainingRefundable === 0 ? "FULL" : "PARTIAL") : "NONE")
  );

  const handleRefreshAll = () => {
    refresh();
    refundsFetch.refresh();
  };

  // Live Auto-Polling: poll if any refund is PENDING/PROCESSING or payment itself is in flight
  const hasInFlightRefund = refundList.some(
    (r) => r.status === "PENDING" || r.status === "PROCESSING"
  );
  const isInFlightPayment =
    payment?.status === "PENDING" || payment?.status === "PROCESSING";

  useEffect(() => {
    if (!hasInFlightRefund && !isInFlightPayment) return;

    const interval = setInterval(() => {
      handleRefreshAll();
    }, 2500);

    return () => clearInterval(interval);
  }, [hasInFlightRefund, isInFlightPayment]);

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Payment details"
        breadcrumb={
          <span className="inline-flex items-center gap-1.5">
            <Link to="/payments" className="hover:text-fin-primary transition-colors">
              Payments
            </Link>
            <span aria-hidden="true">/</span>
            <span>Details</span>
          </span>
        }
        description={payment ? `Payment reference ${payment._id || id}` : "View payment status, customer info, and refund history."}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {(hasInFlightRefund || isInFlightPayment) && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/20 animate-pulse">
                <RefreshCw className="h-3 w-3 animate-spin text-amber-600 dark:text-amber-400" />
                Live updating...
              </span>
            )}
            {canRefund && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setRefundModalOpen(true)}
                className="gap-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Issue Refund
              </Button>
            )}
            <Link
              to={`/checkout/${payment?._id || id}`}
              target="_blank"
              rel="noreferrer"
              className={buttonClassName({ variant: "success", size: "sm" })}
            >
              <ExternalLink className="h-3.5 w-3.5" /> Open payment page
            </Link>
            <Button variant="secondary" size="sm" onClick={handleRefreshAll} loading={loading || refundsFetch.loading}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
            <Link
              to="/payments"
              className={buttonClassName({ variant: "secondary", size: "sm" })}
            >
              <ArrowLeft className="h-3.5 w-3.5" /> All payments
            </Link>
          </div>
        }
      />

      {loading && !payment ? (
        <Card>
          <LoadingBlock label="Loading transaction details…" />
        </Card>
      ) : error ? (
        <Card>
          <CardBody className="py-14 text-center">
            <p className="text-base font-semibold text-fin-primary">
              {notFound ? "Payment not found" : invalidId ? "Invalid payment ID" : "Could not load payment"}
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-xs text-fin-secondary">
              {notFound
                ? "This transaction may not exist in your account, or the ID may be mistyped."
                : error.message}
            </p>
            <div className="mt-5 flex justify-center gap-2">
              {!invalidId && (
                <Button variant="secondary" size="sm" onClick={handleRefreshAll}>
                  <RefreshCw className="h-3.5 w-3.5" /> Retry
                </Button>
              )}
              <Link
                to="/payments"
                className={buttonClassName({ variant: "primary", size: "sm" })}
              >
                Back to payments
              </Link>
            </div>
          </CardBody>
        </Card>
      ) : payment ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          {/* Main Transaction Card */}
          <div className="space-y-6">
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-fin-border p-4 sm:p-6">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-fin-muted">Transaction amount</p>
                  <p className="mt-1 text-2xl font-extrabold tracking-tight text-fin-primary sm:text-3xl tabular-nums">
                    {formatMoney(payment.amount, payment.currency)}
                  </p>
                  {refundedAmount > 0 && (
                    <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                      {formatMoney(refundedAmount, payment.currency)} refunded ({formatMoney(remainingRefundable, payment.currency)} net)
                    </p>
                  )}
                </div>
                <div className="flex flex-col items-start gap-1.5 sm:items-end">
                  <div className="flex items-center gap-1.5">
                    <span className={`chip text-xs ${status.className}`}>{status.label}</span>
                    {payment.refundStatus && payment.refundStatus !== "NONE" && (
                      <span className={`chip text-xs ${refundStatusStyle.className}`}>
                        {refundStatusStyle.label}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-fin-muted">
                    {formatDateTime(payment.createdAt)}
                  </span>
                </div>
              </div>

              <CardBody className="p-4 sm:p-6">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-fin-muted">
                  Payment Information
                </h3>
                <dl className="divide-y divide-fin-border">
                  <InfoRow label="Payment ID">
                    <span className="flex items-center gap-2">
                      <code className="break-all font-mono text-xs font-medium text-fin-primary">
                        {payment._id}
                      </code>
                      <CopyButton value={payment._id} showLabel={false} label="Copy payment ID" />
                    </span>
                  </InfoRow>
                  <InfoRow label="Checkout URL">
                    <span className="flex min-w-0 items-center gap-2">
                      <a
                        href={`/checkout/${payment._id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-w-0 max-w-[175px] sm:max-w-[240px] items-center gap-1 font-mono text-xs font-medium text-[#2563EB] hover:text-[#059669] dark:text-[#3B82F6] dark:hover:text-[#60A5FA] hover:underline"
                      >
                        <span className="truncate">/checkout/{payment._id}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                      <CopyButton
                        value={`${window.location.origin}/checkout/${payment._id}`}
                        showLabel={false}
                        label="Copy customer checkout URL"
                      />
                    </span>
                  </InfoRow>
                  <InfoRow label="Customer Name" value={payment.customerName || "—"} />
                  <InfoRow label="Customer Email" value={payment.customerEmail || "—"} />
                  {payment.customerPhone && (
                    <InfoRow label="Customer Phone" value={payment.customerPhone} />
                  )}
                  <InfoRow label="Currency" value={payment.currency || "INR"} />
                  {refundedAmount > 0 && (
                    <>
                      <InfoRow label="Refunded Amount">
                        <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                          {formatMoney(refundedAmount, payment.currency)}
                        </span>
                      </InfoRow>
                      <InfoRow label="Remaining Refundable">
                        <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          {formatMoney(remainingRefundable, payment.currency)}
                        </span>
                      </InfoRow>
                      <InfoRow label="Refund Status">
                        <span className={`chip text-xs ${refundStatusStyle.className}`}>
                          {refundStatusStyle.label}
                        </span>
                      </InfoRow>
                    </>
                  )}
                  <InfoRow label="Created At" value={formatDateTime(payment.createdAt)} />
                  <InfoRow label="Last Updated" value={formatDateTime(payment.updatedAt)} />
                </dl>
              </CardBody>
            </Card>

            {/* Refund History Table */}
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-fin-border px-4 py-3.5 sm:px-6 sm:py-4">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-8 w-8 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20">
                    <RotateCcw className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-fin-primary">Refund History</h3>
                    <p className="text-xs text-fin-secondary">
                      Customer refunds and balance deductions for this payment.
                    </p>
                  </div>
                </div>
                {canRefund && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setRefundModalOpen(true)}
                    className="gap-1.5"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Issue Refund
                  </Button>
                )}
              </div>

              <CardBody className="p-0">
                {refundList.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-fin-border bg-fin-inset/40 text-[11px] font-medium uppercase tracking-wider text-fin-muted">
                        <tr>
                          <th className="px-5 py-3">Refund ID</th>
                          <th className="px-5 py-3">Bank / Razorpay ID</th>
                          <th className="px-5 py-3">Amount</th>
                          <th className="px-5 py-3">Status</th>
                          <th className="px-5 py-3">Reason</th>
                          <th className="px-5 py-3">Created</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-fin-border">
                        {refundList.map((rfn) => {
                          const rfnStyle = statusStyle(REFUND_STATUS_STYLES, rfn.status);
                          return (
                            <tr key={rfn._id} className="hover:bg-fin-inset/60 transition-colors">
                              <td className="px-5 py-3.5 font-mono">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-medium text-fin-primary">{shortId(rfn._id)}</span>
                                  <CopyButton value={rfn._id} showLabel={false} label="Copy refund ID" />
                                </div>
                              </td>
                              <td className="px-5 py-3.5 font-mono text-fin-secondary">
                                {rfn.processorRefundId ? (
                                  <div className="flex items-center gap-1">
                                    <span>{rfn.processorRefundId}</span>
                                    <CopyButton value={rfn.processorRefundId} showLabel={false} label="Copy processor ID" />
                                  </div>
                                ) : (
                                  <span className="text-fin-muted">—</span>
                                )}
                              </td>
                              <td className="px-5 py-3.5 font-semibold text-fin-primary whitespace-nowrap tabular-nums">
                                {formatMoney(rfn.amount, rfn.currency || payment.currency)}
                              </td>
                              <td className="px-5 py-3.5">
                                <span className={`chip ${rfnStyle.className}`}>
                                  {rfnStyle.label}
                                </span>
                              </td>
                              <td className="px-5 py-3.5 text-fin-secondary max-w-[200px] truncate" title={rfn.reason}>
                                {rfn.reason || "requested_by_customer"}
                              </td>
                              <td className="px-5 py-3.5 text-fin-muted whitespace-nowrap">
                                {formatDateTime(rfn.createdAt)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="py-10 text-center px-4">
                    <p className="text-xs font-semibold text-fin-primary">No refunds recorded yet</p>
                    <p className="mt-1 text-xs text-fin-secondary max-w-sm mx-auto">
                      {payment.status === "SUCCEEDED"
                        ? `This payment has a refundable balance of ${formatMoney(remainingRefundable, payment.currency)}.`
                        : "Only succeeded payments can be refunded."}
                    </p>
                    {canRefund && (
                      <div className="mt-3.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setRefundModalOpen(true)}
                          className="gap-1.5"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Refund this payment
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </CardBody>
            </Card>

            {/* Processor & Integration Details */}
            {(payment.failureReason || payment.razorpayOrderId || payment.razorpayPaymentId) && (
              <Card>
                <CardBody className="p-4 sm:p-6">
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-fin-muted">
                    Processor &amp; Gateway Info
                  </h3>
                  <dl className="divide-y divide-fin-border">
                    {payment.razorpayOrderId && (
                      <InfoRow label="Razorpay Order ID" value={payment.razorpayOrderId} mono />
                    )}
                    {payment.razorpayPaymentId && (
                      <InfoRow
                        label="Razorpay Payment ID"
                        value={payment.razorpayPaymentId}
                        mono
                      />
                    )}
                    {payment.failureReason && (
                      <InfoRow label="Failure Reason">
                        <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
                          {payment.failureReason}
                        </span>
                      </InfoRow>
                    )}
                  </dl>
                </CardBody>
              </Card>
            )}
          </div>

          {/* Sidebar / Quick Ledger Context & Refund Summary */}
          <div className="space-y-4">
            {/* Refund Settlement Card */}
            <Card>
              <CardBody className="space-y-4 p-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-fin-muted">
                  Settlement &amp; Reversals
                </h3>
                <div className="rounded-lg border border-fin-border bg-fin-inset/60 p-3.5 text-xs space-y-2.5">
                  <div className="flex items-center justify-between text-fin-secondary">
                    <span>Gross Capture</span>
                    <span className="font-semibold text-fin-primary tabular-nums">
                      {payment.status === "SUCCEEDED"
                        ? formatMoney(totalAmount, payment.currency)
                        : "₹0.00 (Uncaptured)"}
                    </span>
                  </div>
                  {payment.status === "SUCCEEDED" && payment.feeAmount > 0 && (
                    <div className="flex items-center justify-between text-fin-secondary">
                      <span>Platform Fee</span>
                      <span className="font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                        -{formatMoney(payment.feeAmount, payment.currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-fin-secondary">
                    <span>Total Refunded</span>
                    <span className="font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                      {refundedAmount > 0 ? `-${formatMoney(refundedAmount, payment.currency)}` : "₹0.00"}
                    </span>
                  </div>
                  <div className="border-t border-fin-border pt-2.5 flex items-center justify-between font-semibold text-fin-primary">
                    <span>Net Settled</span>
                    <span
                      className={`tabular-nums ${
                        payment.status === "SUCCEEDED"
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-fin-muted"
                      }`}
                    >
                      {payment.status === "SUCCEEDED"
                        ? formatMoney(
                            Math.max(
                              0,
                              (typeof payment.netAmount === "number"
                                ? payment.netAmount
                                : totalAmount - (payment.feeAmount || 0)) -
                                refundedAmount,
                            ),
                            payment.currency,
                          )
                        : "₹0.00"}
                    </span>
                  </div>
                </div>

                {canRefund ? (
                  <Button
                    variant="danger"
                    size="sm"
                    className="w-full gap-1.5"
                    onClick={() => setRefundModalOpen(true)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Issue Refund
                  </Button>
                ) : remainingRefundable <= 0 && refundedAmount > 0 ? (
                  <div className="rounded-lg border border-[#3B82F6]/35 bg-[#EFF6FF] p-2 text-center text-xs font-medium text-[#2563EB] dark:bg-purple-500/10 dark:border-purple-500/20 dark:text-purple-300">
                    Fully Refunded
                  </div>
                ) : null}
              </CardBody>
            </Card>

            <Card>
              <CardBody className="space-y-4 p-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-fin-muted">
                  Ledger Context
                </h3>
                <div className="rounded-lg border border-fin-border bg-fin-inset/60 p-3.5 text-xs space-y-2.5">
                  <div className="flex items-center justify-between text-fin-secondary">
                    <span>Ledger Status</span>
                    <span
                      className={`font-medium ${
                        payment.status === "SUCCEEDED"
                          ? "text-emerald-700 dark:text-emerald-400"
                          : payment.status === "FAILED"
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-amber-700 dark:text-amber-400"
                      }`}
                    >
                      {payment.status === "SUCCEEDED"
                        ? "Double-Entry Settled"
                        : payment.status === "FAILED"
                        ? "Declined (Not Settled)"
                        : "Pending Capture"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-fin-muted">
                    <span>Audit Trail</span>
                    <span className="text-fin-primary font-medium">Immutable</span>
                  </div>
                  {refundedAmount > 0 && (
                    <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
                      <span>Ledger Reversal</span>
                      <span className="font-medium">Debited to Merchant</span>
                    </div>
                  )}
                </div>
                <p className="text-[11px] leading-relaxed text-fin-secondary">
                  {payment.status === "SUCCEEDED"
                    ? "Transactions in ClearLedger automatically credit merchant ledger accounts upon capture and debit upon refund."
                    : "No ledger entries are settled until the transaction is successfully captured."}
                </p>
                <Link
                  to="/ledger"
                  className={buttonClassName({ variant: "secondary", size: "sm", className: "w-full" })}
                >
                  View full ledger entries →
                </Link>
              </CardBody>
            </Card>
          </div>
        </div>
      ) : null}

      {/* Refund Modal */}
      <RefundModal
        isOpen={refundModalOpen}
        onClose={() => setRefundModalOpen(false)}
        payment={payment}
        onSuccess={() => {
          handleRefreshAll();
          setTimeout(handleRefreshAll, 1000);
          setTimeout(handleRefreshAll, 3000);
        }}
      />
    </div>
  );
}

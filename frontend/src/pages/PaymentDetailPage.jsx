import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  BookText,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  User,
  XCircle,
} from "lucide-react";
import {
  getLedgerEntries,
  getPayment,
  getPaymentRefunds,
} from "../lib/api.js";
import {
  LEDGER_CATEGORY_STYLES,
  PAYMENT_REFUND_STATUS_STYLES,
  PAYMENT_STATUS_STYLES,
  REFUND_STATUS_STYLES,
  statusStyle,
} from "../lib/constants.js";
import { formatDateTime, formatMoney, shortId } from "../lib/format.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useFetch } from "../hooks/useFetch.js";
import AlertBanner from "../components/ui/AlertBanner.jsx";
import Button, { buttonClassName } from "../components/ui/Button.jsx";
import { Card, CardBody, CardHeader } from "../components/ui/Card.jsx";
import CopyButton from "../components/ui/CopyButton.jsx";
import { InfoRow } from "../components/ui/InfoRow.jsx";
import { SkeletonCard, SkeletonRows } from "../components/ui/Skeleton.jsx";
import RefundModal from "../components/refunds/RefundModal.jsx";

function resolveLedgerCategory(entry) {
  const raw = entry?.category;
  const desc = entry?.description || "";
  if (raw === "PLATFORM_FEE" || /platform\s*fee/i.test(desc)) return "PLATFORM_FEE";
  if (raw === "REFUND_DEBIT" || (entry?.type === "DEBIT" && /refund/i.test(desc))) {
    return "REFUND_DEBIT";
  }
  if (raw === "SETTLEMENT_REVERSAL" || /settlement\s*reversal/i.test(desc)) {
    return "SETTLEMENT_REVERSAL";
  }
  if (raw === "SETTLEMENT_PAYOUT" || entry?.settlementId || /settlement|payout/i.test(desc)) {
    return "SETTLEMENT_PAYOUT";
  }
  return "PAYMENT_CREDIT";
}

function buildPaymentTimeline(payment, refunds) {
  if (!payment) return [];
  const steps = [
    {
      id: "created",
      title: "Payment Order Created",
      detail: payment.razorpayOrderId
        ? `Order ${payment.razorpayOrderId} initialized`
        : "Payment record created",
      time: payment.createdAt,
      state: "done",
    },
  ];

  if (payment.status === "PROCESSING") {
    steps.push({
      id: "processing",
      title: "Checkout In Progress",
      detail: "Awaiting Razorpay payment capture confirmation",
      time: payment.updatedAt,
      state: "active",
    });
  } else if (payment.status === "SUCCEEDED") {
    steps.push({
      id: "succeeded",
      title: "Payment Captured & Ledger Credited",
      detail: payment.razorpayPaymentId
        ? `Captured via ${payment.razorpayPaymentId}`
        : "Payment finalized and credited to ledger",
      time: payment.updatedAt,
      state: "done",
    });
  } else if (payment.status === "FAILED" || payment.status === "CANCELLED") {
    steps.push({
      id: "terminal",
      title: payment.status === "CANCELLED" ? "Payment Cancelled" : "Payment Failed",
      detail: payment.failureReason || "Transaction did not complete",
      time: payment.updatedAt,
      state: "error",
    });
  } else {
    steps.push({
      id: "awaiting",
      title: "Awaiting Customer Payment",
      detail: "Checkout link active for customer completion",
      time: null,
      state: "pending",
    });
  }

  for (const refund of refunds) {
    steps.push({
      id: `refund-${refund._id}`,
      title: `Refund ${refund.status === "SUCCEEDED" ? "Completed" : refund.status.toLowerCase()}`,
      detail: `${formatMoney(refund.amount, refund.currency)} — ${refund.reason || "Customer refund"}`,
      time: refund.createdAt,
      state:
        refund.status === "FAILED"
          ? "error"
          : refund.status === "SUCCEEDED"
            ? "done"
            : "active",
    });
  }

  return steps;
}

export default function PaymentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { accessToken } = useAuth();
  const [refundModalOpen, setRefundModalOpen] = useState(false);

  const paymentFetch = useFetch(
    () => getPayment(id, accessToken),
    [id, accessToken],
    { enabled: Boolean(id && accessToken) },
  );

  const refundsFetch = useFetch(
    () => getPaymentRefunds(id, accessToken),
    [id, accessToken],
    { enabled: Boolean(id && accessToken) },
  );

  const ledgerFetch = useFetch(
    () => getLedgerEntries(accessToken, { paymentId: id, page: 1, limit: 50 }),
    [id, accessToken],
    { enabled: Boolean(id && accessToken) },
  );

  const payment = paymentFetch.data?.payment || paymentFetch.data || null;
  const paymentId = payment?.paymentId || payment?._id || id || "";

  const refunds = useMemo(() => {
    const raw = refundsFetch.data?.data || refundsFetch.data?.refunds || refundsFetch.data || [];
    return Array.isArray(raw) ? raw : [];
  }, [refundsFetch.data]);

  const relatedLedgerEntries = useMemo(() => {
    const all = ledgerFetch.data?.data || [];
    const targetMongoId = String(payment?._id || "");
    const targetPayId = String(paymentId || "");
    return all.filter((entry) => {
      const refId =
        typeof entry.paymentId === "object" && entry.paymentId !== null
          ? entry.paymentId._id
          : entry.paymentId;
      const refStr = String(refId || "");
      return (
        (targetMongoId && refStr === targetMongoId) ||
        (targetPayId && refStr === targetPayId)
      );
    });
  }, [ledgerFetch.data, payment?._id, paymentId]);

  const timeline = useMemo(
    () => buildPaymentTimeline(payment, refunds),
    [payment, refunds],
  );

  const handleRefreshAll = () => {
    paymentFetch.refresh();
    refundsFetch.refresh();
    ledgerFetch.refresh();
  };

  if (paymentFetch.loading && !payment) {
    return (
      <div className="space-y-6">
        <SkeletonCard />
        <SkeletonRows rows={5} />
      </div>
    );
  }

  if (paymentFetch.error && !payment) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => navigate("/payments")}>
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Payments
          </Button>
        </div>
        <AlertBanner
          variant="error"
          title="Could not load payment details"
          message={paymentFetch.error.message}
        />
      </div>
    );
  }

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
  const isInFlight = payment.status === "CREATED" || payment.status === "PROCESSING";

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate("/payments")}
            aria-label="Back to payments"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Payments
          </Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-lg font-semibold tracking-tight text-fin-primary">
                Payment {shortId(paymentId)}
              </h1>
              <span className={`chip ${pStatus.className}`}>{pStatus.label}</span>
              {payment.refundStatus && payment.refundStatus !== "NONE" && (
                <span className={`chip ${rStatus.className}`}>{rStatus.label}</span>
              )}
            </div>
            <p className="mt-0.5 font-mono text-xs text-fin-muted truncate">
              {paymentId}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleRefreshAll}
            loading={paymentFetch.loading || refundsFetch.loading}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
          {isInFlight && (
            <>
              <CopyButton value={checkoutUrl} label="Copy Checkout Link" />
              <Link
                to={`/checkout/${encodeURIComponent(paymentId)}`}
                target="_blank"
                rel="noreferrer"
                className={buttonClassName({ variant: "primary", size: "sm" })}
              >
                Open checkout <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </>
          )}
          {canRefund && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => setRefundModalOpen(true)}
            >
              <RotateCcw className="h-3.5 w-3.5" /> Issue refund
            </Button>
          )}
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Left Column */}
        <div className="space-y-6 min-w-0">
          {/* Amount & Checkout Link Card */}
          <Card>
            <CardHeader
              title="Payment summary"
              icon={CreditCard}
              action={<CopyButton value={String(paymentId)} label="Copy ID" />}
            />
            <CardBody className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-4">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-fin-muted">
                    Gross Amount
                  </p>
                  <p className="mt-1 text-3xl font-bold tracking-tight text-fin-primary tabular-nums">
                    {formatMoney(grossAmount, payment.currency)}
                  </p>
                  {payment.description && (
                    <p className="mt-1 text-xs text-fin-secondary">{payment.description}</p>
                  )}
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-fin-muted">
                    Net After Fee
                  </p>
                  <p className="mt-1 text-lg font-semibold text-fin-primary tabular-nums">
                    {payment.status === "SUCCEEDED"
                      ? formatMoney(Math.max(0, netBeforeRefund), payment.currency)
                      : "—"}
                  </p>
                </div>
              </div>

              {isInFlight && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-fin-border bg-fin-inset px-3 py-2.5">
                  <code className="min-w-0 flex-1 truncate font-mono text-xs text-fin-secondary">
                    {checkoutUrl}
                  </code>
                  <CopyButton value={checkoutUrl} label="Copy Checkout Link" />
                </div>
              )}

              <dl className="divide-y divide-fin-border border-t border-fin-border pt-2">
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
                    {feeAmount > 0 ? `-${formatMoney(feeAmount, payment.currency)}` : "—"}
                  </span>
                </InfoRow>
                <InfoRow label="Total Refunded">
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      refundedAmount > 0
                        ? "text-rose-600 dark:text-[#FB7185]"
                        : "text-fin-muted"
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
            </CardBody>
          </Card>

          {/* Payment Lifecycle Timeline */}
          <Card>
            <CardHeader title="Payment lifecycle" icon={Clock} />
            <CardBody>
              <ol className="space-y-4">
                {timeline.map((step, index) => {
                  const isLast = index === timeline.length - 1;
                  const dotColor =
                    step.state === "done"
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-[#10B981]"
                      : step.state === "error"
                        ? "border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-[#FB7185]"
                        : step.state === "active"
                          ? "border-[#A855F7]/40 bg-[#F0E7FF] text-[#8B3DFA] dark:bg-[#302044] dark:text-[#C084FC]"
                          : "border-fin-border bg-fin-inset text-fin-muted";

                  return (
                    <li key={step.id} className="relative flex gap-3">
                      <div className="flex flex-col items-center">
                        <span
                          className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border ${dotColor}`}
                        >
                          {step.state === "error" ? (
                            <XCircle className="h-3.5 w-3.5" />
                          ) : step.state === "done" ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" />
                          )}
                        </span>
                        {!isLast && (
                          <span className="mt-1 h-full w-px bg-fin-border" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 pb-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-fin-primary">{step.title}</p>
                          {step.time && (
                            <span className="text-[11px] text-fin-muted">
                              {formatDateTime(step.time)}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-fin-secondary break-all">
                          {step.detail}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </CardBody>
          </Card>

          {/* Related Ledger Entries */}
          <Card>
            <CardHeader
              title={`Related ledger entries (${relatedLedgerEntries.length})`}
              description="Immutable accounting entries linked to this payment."
              icon={BookText}
              action={
                <Link
                  to={`/ledger?search=${encodeURIComponent(payment?._id || paymentId)}`}
                  className={buttonClassName({ variant: "ghost", size: "sm" })}
                >
                  Open Ledger <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              }
            />
            <CardBody className="p-0">
              {ledgerFetch.loading && !ledgerFetch.data ? (
                <div className="p-5">
                  <SkeletonRows rows={2} />
                </div>
              ) : ledgerFetch.error ? (
                <div className="p-4">
                  <AlertBanner
                    variant="error"
                    title="Could not load related ledger entries"
                    message={ledgerFetch.error.message}
                  />
                </div>
              ) : relatedLedgerEntries.length > 0 ? (
                <div className="divide-y divide-fin-border">
                  {relatedLedgerEntries.map((entry) => {
                    const isCredit = entry.type === "CREDIT";
                    const category = resolveLedgerCategory(entry);
                    const catStyle = statusStyle(LEDGER_CATEGORY_STYLES, category);
                    return (
                      <div
                        key={entry._id}
                        className="flex items-center justify-between gap-3 px-5 py-3.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`grid h-7 w-7 shrink-0 place-items-center rounded-md border ${
                              isCredit
                                ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-[#10B981]"
                                : "border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-[#FB7185]"
                            }`}
                          >
                            {isCredit ? (
                              <ArrowDownLeft className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`chip ${catStyle.className}`}>
                                {catStyle.label}
                              </span>
                              <span className="font-mono text-[11px] text-fin-muted">
                                {shortId(entry._id)}
                              </span>
                            </div>
                            <p className="mt-1 truncate text-xs text-fin-secondary">
                              {entry.description || catStyle.label}
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <span
                            className={`block text-xs font-bold tabular-nums ${
                              isCredit
                                ? "text-emerald-700 dark:text-[#10B981]"
                                : "text-rose-600 dark:text-[#FB7185]"
                            }`}
                          >
                            {isCredit ? "+" : "-"}
                            {formatMoney(entry.amount, entry.currency)}
                          </span>
                          <span className="text-[11px] text-fin-muted">
                            {formatDateTime(entry.createdAt)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="px-5 py-6 text-xs text-fin-muted">
                  {ledgerFetch.data?.pagination?.totalPages > 1
                    ? `No matching entries in the latest 50 ledger records (${ledgerFetch.data.pagination.total} total records). Older entries are available in the full Ledger.`
                    : "No ledger entries found for this payment."}
                  {payment.status !== "SUCCEEDED" &&
                    " Ledger entries are created only after payment capture."}
                </div>
              )}
            </CardBody>
          </Card>
        </div>

        {/* Right Column */}
        <div className="space-y-6 min-w-0">
          {/* Customer Details */}
          <Card>
            <CardHeader title="Customer" icon={User} />
            <CardBody className="py-2">
              <dl className="divide-y divide-fin-border">
                <InfoRow label="Name" value={payment.customerName || "—"} />
                <InfoRow label="Email" value={payment.customerEmail || "—"} />
                <InfoRow label="Phone" value={payment.customerPhone || "—"} />
              </dl>
            </CardBody>
          </Card>

          {/* Gateway References */}
          <Card>
            <CardHeader title="Gateway references" icon={ShieldCheck} />
            <CardBody className="py-2">
              <dl className="divide-y divide-fin-border">
                <InfoRow label="Payment ID">
                  <div className="flex items-center justify-end gap-1.5">
                    <span className="font-mono text-xs text-[#8B3DFA] dark:text-[#A855F7]">
                      {shortId(paymentId)}
                    </span>
                    <CopyButton value={String(paymentId)} showLabel={false} label="Copy payment ID" />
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
                        label="Copy Razorpay order ID"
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
                        label="Copy Razorpay payment ID"
                      />
                    </div>
                  </InfoRow>
                )}
                {payment.failureReason && (
                  <InfoRow label="Failure Reason">
                    <span className="text-xs font-medium text-rose-600 dark:text-[#FB7185]">
                      {payment.failureReason}
                    </span>
                  </InfoRow>
                )}
                <InfoRow label="Created" value={formatDateTime(payment.createdAt)} />
                {payment.expiresAt && (
                  <InfoRow label="Expires" value={formatDateTime(payment.expiresAt)} />
                )}
              </dl>
            </CardBody>
          </Card>

          {/* Refunds */}
          <Card>
            <CardHeader title={`Refunds (${refunds.length})`} icon={RotateCcw} />
            <CardBody className="space-y-2.5">
              {refundsFetch.loading && !refunds.length ? (
                <SkeletonRows rows={2} />
              ) : refunds.length > 0 ? (
                refunds.map((refund) => {
                  const refStyle = statusStyle(REFUND_STATUS_STYLES, refund.status);
                  return (
                    <div
                      key={refund._id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-fin-border bg-fin-inset/40 p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`chip ${refStyle.className}`}>{refStyle.label}</span>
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
                })
              ) : (
                <p className="text-xs text-fin-muted">No refunds recorded for this payment.</p>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      <RefundModal
        isOpen={refundModalOpen}
        payment={{ ...payment, paymentId }}
        onClose={() => setRefundModalOpen(false)}
        onRefunded={handleRefreshAll}
      />
    </div>
  );
}

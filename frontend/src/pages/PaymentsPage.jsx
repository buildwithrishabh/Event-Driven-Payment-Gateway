import { useMemo, useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2, CreditCard, ExternalLink, RefreshCw, RotateCcw, Search, Send } from "lucide-react";
import { createPayment, getPayments } from "../lib/api.js";
import { formatDateTime, formatMoney, generateIdempotencyKey, shortId, toMinorUnits } from "../lib/format.js";
import { CURRENCIES, PAYMENT_STATUS_STYLES, PAYMENT_REFUND_STATUS_STYLES, statusStyle } from "../lib/constants.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { useFetch } from "../hooks/useFetch.js";
import { saveSessionPayment } from "../lib/paymentStore.js";
import PageHeader from "../components/ui/PageHeader.jsx";
import Button, { buttonClassName } from "../components/ui/Button.jsx";
import AlertBanner from "../components/ui/AlertBanner.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import Pagination from "../components/ui/Pagination.jsx";
import { SkeletonRows } from "../components/ui/Skeleton.jsx";
import Input from "../components/ui/Input.jsx";
import Select from "../components/ui/Select.jsx";
import CopyButton from "../components/ui/CopyButton.jsx";
import { Card, CardBody, CardHeader } from "../components/ui/Card.jsx";
import RefundModal from "../components/refunds/RefundModal.jsx";

export default function PaymentsPage() {
  const { accessToken, merchant } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const paymentsFetch = useFetch(
    () => getPayments(accessToken, { page, limit: 20 }),
    [accessToken, page],
    { enabled: Boolean(accessToken) }
  );

  const payments = (paymentsFetch.data?.data || []).map((p) => ({
    ...p,
    paymentId: p.paymentId || p._id,
  }));
  const pagination = paymentsFetch.data?.pagination || {
    page: 1,
    limit: 20,
    total: payments.length,
    totalPages: 1,
  };

  const [form, setForm] = useState({ amount: "", currency: "INR", customerName: "", customerEmail: "", customerPhone: "" });
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey("pay"));
  const [search, setSearch] = useState("");
  const [lookupId, setLookupId] = useState("");
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [refundPayment, setRefundPayment] = useState(null);
  const minorAmount = toMinorUnits(form.amount, form.currency);

  // Live Auto-Polling if any payment is in-flight (CREATED or PROCESSING)
  const hasInFlightPayment = useMemo(() => {
    return payments.some((p) => p.status === "CREATED" || p.status === "PROCESSING");
  }, [payments]);

  const refreshPayments = paymentsFetch.refresh;

  useEffect(() => {
    if (!hasInFlightPayment) return;

    const interval = setInterval(() => {
      refreshPayments();
    }, 2500);

    return () => clearInterval(interval);
  }, [hasInFlightPayment, refreshPayments]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return [...payments].filter((payment) => !query || [payment.paymentId, payment.customerName, payment.customerEmail, payment.status].some((value) => String(value || "").toLowerCase().includes(query))).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [payments, search]);

  function update(field) {
    return (event) => {
      setForm((current) => ({ ...current, [field]: event.target.value }));
      setErrors((current) => ({ ...current, [field]: undefined }));
    };
  }

  function validate() {
    const next = {};
    if (!form.amount || !Number.isFinite(Number(form.amount))) next.amount = "Enter a valid amount.";
    else if (!Number.isFinite(minorAmount) || minorAmount < 100) next.amount = "Minimum payment amount is 1.00.";
    if (!form.customerName || form.customerName.trim().length < 2) next.customerName = "Enter customer name (at least 2 chars).";
    if (!form.customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.customerEmail)) next.customerEmail = "Enter a valid email address.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!validate() || submitting) return;
    setSubmitting(true);
    try {
      const { data, idempotentReplay } = await createPayment({
        amount: minorAmount,
        currency: form.currency,
        customerName: form.customerName.trim(),
        customerEmail: form.customerEmail.trim(),
        ...(form.customerPhone.trim() ? { customerPhone: form.customerPhone.trim() } : {}),
      }, accessToken, idempotencyKey);
      saveSessionPayment(
        { ...data, merchantId: merchant?._id || data.merchantId, customerName: form.customerName.trim(), customerEmail: form.customerEmail.trim(), customerPhone: form.customerPhone.trim() },
        merchant?._id
      );
      setReceipt({ payment: data, replay: idempotentReplay });
      paymentsFetch.refresh();
      if (idempotentReplay) toast.warning("Existing payment returned", `Payment ${shortId(data.paymentId)} was already created.`);
      else toast.success("Payment created", `Payment ${shortId(data.paymentId)}`);
      setIdempotencyKey(generateIdempotencyKey("pay"));
      setForm((current) => ({ ...current, amount: "", customerName: "", customerEmail: "", customerPhone: "" }));
    } catch (error) {
      toast.error("Payment failed", error.message);
    } finally {
      setSubmitting(false);
    }
  }

  function handleLookup(event) {
    event.preventDefault();
    const id = lookupId.trim();
    if (id) navigate(`/payments/${encodeURIComponent(id)}`);
  }

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Payments"
        description="Create payment links for customers, track payment statuses, and issue refunds."
      />

      {receipt && (
        <AlertBanner
          tone="success"
          title={receipt.replay ? "Existing payment returned (duplicate prevented)" : "Payment link created"}
          description={`${formatMoney(receipt.payment.amount, receipt.payment.currency)} · ${statusStyle(PAYMENT_STATUS_STYLES, receipt.payment.status).label}`}
          action={
            <>
              <Link
                to={`/checkout/${receipt.payment.paymentId}`}
                target="_blank"
                rel="noreferrer"
                className={buttonClassName({ variant: "success", size: "sm" })}
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open payment page
              </Link>
              <Link
                to={`/payments/${receipt.payment.paymentId}`}
                className={buttonClassName({ variant: "secondary", size: "sm" })}
              >
                View details
              </Link>
              <Button variant="ghost" size="sm" onClick={() => setReceipt(null)}>
                Dismiss
              </Button>
            </>
          }
        />
      )}

      {/* Create Payment Card */}
      <Card>
        <CardHeader
          title="Create a payment link"
          description="Enter the amount and customer details to generate a checkout page."
        />
        <CardBody className="p-4 sm:p-5">
          <form onSubmit={handleSubmit} className="max-w-4xl space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input
                label="Amount"
                type="number"
                inputMode="decimal"
                min="1"
                step="0.01"
                placeholder="100.00"
                value={form.amount}
                onChange={update("amount")}
                error={errors.amount}
                required
              />
              <Select
                label="Currency"
                value="INR"
                disabled
                hint="Domestic payments only (INR)"
              >
                <option value="INR" className="bg-[#111215] text-[#F4F4F5]">
                  INR (₹)
                </option>
              </Select>
              <Input
                label="Customer name"
                type="text"
                placeholder="Rishabh Sharma"
                value={form.customerName}
                onChange={update("customerName")}
                error={errors.customerName}
                required
              />
              <Input
                label="Customer email"
                type="email"
                placeholder="customer@example.com"
                value={form.customerEmail}
                onChange={update("customerEmail")}
                error={errors.customerEmail}
                required
              />
              <Input
                label="Phone number (optional)"
                type="tel"
                placeholder="+91 9876543210"
                value={form.customerPhone}
                onChange={update("customerPhone")}
              />
            </div>

            {/* Duplicate-charge Protection */}
            <details className="group rounded-lg border border-[#232529] bg-[#111215] p-3.5 transition-colors">
              <summary className="flex cursor-pointer items-center justify-between text-xs font-medium text-[#D4D4D8] select-none">
                <span>Advanced: prevent duplicate payments (Optional)</span>
                <span className="text-[#71717A] transition group-open:rotate-180">▾</span>
              </summary>
              <div className="mt-3 space-y-2 text-xs text-[#8E8E93]">
                <p>
                  This unique request ID prevents accidental double-charges if your internet drops while submitting.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <code className="min-w-0 flex-1 break-all rounded border border-[#282A30] bg-[#0E0F11] px-2.5 py-1.5 font-mono text-[11px] text-[#D4D4D8]">
                    {idempotencyKey}
                  </code>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setIdempotencyKey(generateIdempotencyKey("pay"))}
                  >
                    Generate new
                  </Button>
                </div>
              </div>
            </details>

            <div className="flex justify-end pt-2">
              <Button type="submit" loading={submitting} size="lg" className="w-full sm:w-auto">
                <Send className="h-4 w-4" /> Create payment
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      {/* Payment History & Lookup */}
      <Card>
        <CardHeader
          title="Payment history"
          description="All payments created for your store and their current status."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={paymentsFetch.refresh}
              loading={paymentsFetch.loading}
              title="Refresh transaction history"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
          }
        />

        {/* Unified Search & Direct Lookup */}
        <div className="border-b border-[#232529] bg-[#111215] p-3.5">
          <form onSubmit={handleLookup} className="flex flex-col gap-3 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
              <input
                className="input pl-9 text-xs sm:text-sm"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Filter by payment ID, customer email, or status..."
              />
            </div>
            <div className="flex min-w-0 sm:w-72 gap-2">
              <input
                className="input text-xs sm:text-sm"
                value={lookupId}
                onChange={(event) => setLookupId(event.target.value)}
                placeholder="Enter exact payment ID"
              />
              <Button type="submit" variant="secondary" size="md" disabled={!lookupId.trim()}>
                Open
              </Button>
            </div>
          </form>
        </div>

        <CardBody className="p-0">
          {paymentsFetch.loading && !payments.length ? (
            <div className="p-6">
              <SkeletonRows rows={6} />
            </div>
          ) : paymentsFetch.error && !payments.length ? (
            <div className="p-5">
              <AlertBanner
                tone="error"
                title="Unable to load payments"
                description={paymentsFetch.error.message}
                action={
                  <Button variant="secondary" size="sm" onClick={paymentsFetch.refresh}>
                    <RefreshCw className="h-3.5 w-3.5" /> Try again
                  </Button>
                }
              />
            </div>
          ) : filtered.length ? (
            <>
              {/* Mobile Card List (320px - 767px) */}
              <div className="divide-y divide-fin-border md:hidden">
                {filtered.map((payment) => {
                  const status = statusStyle(PAYMENT_STATUS_STYLES, payment.status);
                  return (
                    <div key={payment.paymentId} className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              to={`/payments/${payment.paymentId}`}
                              className="font-mono text-xs font-medium text-[#2DD4BF] hover:text-[#5EEAD4] hover:underline"
                            >
                              {shortId(payment.paymentId)}
                            </Link>
                            <CopyButton
                              value={payment.paymentId}
                              showLabel={false}
                              label="Copy payment ID"
                            />
                          </div>
                          <p className="mt-1 truncate text-xs font-medium text-[#F4F4F5]">
                            {payment.customerName || "—"}
                          </p>
                          <p className="truncate text-[11px] text-[#71717A]">
                            {payment.customerEmail || "—"}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-semibold text-[#F4F4F5] tabular-nums">
                            {formatMoney(payment.amount, payment.currency)}
                          </p>
                          {payment.refundedAmount > 0 && (
                            <p className="text-[11px] text-rose-400 tabular-nums">
                              -{formatMoney(payment.refundedAmount, payment.currency)} ref
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`chip ${status.className}`}>{status.label}</span>
                          {payment.refundStatus && payment.refundStatus !== "NONE" && (
                            <span className={`chip text-[10px] ${statusStyle(PAYMENT_REFUND_STATUS_STYLES, payment.refundStatus).className}`}>
                              {statusStyle(PAYMENT_REFUND_STATUS_STYLES, payment.refundStatus).label}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          {payment.status === "SUCCEEDED" &&
                            payment.amount > (payment.refundedAmount || 0) && (
                              <button
                                type="button"
                                onClick={() => setRefundPayment(payment)}
                                className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-rose-400 hover:text-rose-300"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Refund
                              </button>
                            )}
                          {(payment.status === "CREATED" || payment.status === "PROCESSING") && (
                            <Link
                              to={`/checkout/${payment.paymentId}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300"
                            >
                              Checkout
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Link>
                          )}
                          <Link
                            to={`/payments/${payment.paymentId}`}
                            className="inline-flex min-h-[36px] items-center text-xs font-medium text-[#2DD4BF] hover:text-[#5EEAD4]"
                          >
                            Details →
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table (768px+) */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left">
                  <thead>
                    <tr>
                      <th className="px-5 py-3">Payment</th>
                      <th className="px-5 py-3">Customer</th>
                      <th className="px-5 py-3">Amount</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Created</th>
                      <th className="px-5 py-3 text-right" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-fin-border">
                    {filtered.map((payment) => {
                      const status = statusStyle(PAYMENT_STATUS_STYLES, payment.status);
                      return (
                        <tr key={payment.paymentId} className="hover:bg-fin-navActive/40 transition-colors">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-1.5">
                              <Link
                                to={`/payments/${payment.paymentId}`}
                                className="font-mono text-xs font-medium text-[#2DD4BF] hover:text-[#5EEAD4] hover:underline"
                              >
                                {shortId(payment.paymentId)}
                              </Link>
                              <CopyButton
                                value={payment.paymentId}
                                showLabel={false}
                                label="Copy payment ID"
                              />
                            </div>
                          </td>
                          <td className="max-w-[180px] truncate px-5 py-3.5 text-xs text-[#8E8E93]">
                            <span className="font-medium text-[#F4F4F5] block truncate">{payment.customerName || "—"}</span>
                            <span className="text-[11px] text-[#71717A] block truncate">{payment.customerEmail || "—"}</span>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs font-semibold text-[#F4F4F5]">
                            <div>
                              <span>{formatMoney(payment.amount, payment.currency)}</span>
                              {payment.refundedAmount > 0 && (
                                <span className="block text-[10px] font-normal text-rose-400">
                                  -{formatMoney(payment.refundedAmount, payment.currency)} ref
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex flex-col items-start gap-1">
                              <span className={`chip ${status.className}`}>{status.label}</span>
                              {payment.refundStatus && payment.refundStatus !== "NONE" && (
                                <span className={`chip text-[10px] ${statusStyle(PAYMENT_REFUND_STATUS_STYLES, payment.refundStatus).className}`}>
                                  {statusStyle(PAYMENT_REFUND_STATUS_STYLES, payment.refundStatus).label}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs text-[#71717A]">
                            {formatDateTime(payment.createdAt)}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-3">
                              {payment.status === "SUCCEEDED" &&
                                payment.amount > (payment.refundedAmount || 0) && (
                                  <button
                                    type="button"
                                    onClick={() => setRefundPayment(payment)}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-400 hover:text-rose-300 hover:underline transition-colors"
                                    title="Issue partial or full refund"
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                    <span>Refund</span>
                                  </button>
                                )}
                              {(payment.status === "CREATED" || payment.status === "PROCESSING") && (
                                <Link
                                  to={`/checkout/${payment.paymentId}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 hover:text-emerald-300 hover:underline transition-colors"
                                  title="Open customer checkout session"
                                >
                                  <span>Checkout</span>
                                  <ExternalLink className="h-3 w-3" />
                                </Link>
                              )}
                              <Link
                                to={`/payments/${payment.paymentId}`}
                                className="text-xs font-medium text-[#2DD4BF] hover:text-[#5EEAD4] hover:underline transition-colors"
                              >
                                Details →
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                total={pagination.total}
                onPageChange={setPage}
                loading={paymentsFetch.loading}
              />
            </>
          ) : (
            <EmptyState
              icon={CreditCard}
              title={payments.length ? "No matching payments" : "No payments yet"}
              description={
                payments.length
                  ? "Try adjusting your search query or payment ID."
                  : "Create your first test payment above to start recording activity."
              }
              className="py-14"
            />
          )}
        </CardBody>
      </Card>

      {/* Refund Modal */}
      <RefundModal
        isOpen={Boolean(refundPayment)}
        onClose={() => setRefundPayment(null)}
        payment={refundPayment}
        onSuccess={() => {
          paymentsFetch.refresh();
          setTimeout(() => paymentsFetch.refresh(), 1000);
          setTimeout(() => paymentsFetch.refresh(), 3000);
        }}
      />
    </div>
  );
}

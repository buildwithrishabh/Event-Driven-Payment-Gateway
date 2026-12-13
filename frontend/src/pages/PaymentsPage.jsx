import { useMemo, useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Calendar,
  ChevronRight,
  Clock,
  CreditCard,
  ExternalLink,
  Link2,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  X,
} from "lucide-react";
import { createPayment, getPayments } from "../lib/api.js";
import {
  formatDateTime,
  formatMoney,
  generateIdempotencyKey,
  shortId,
  toMinorUnits,
} from "../lib/format.js";
import {
  PAYMENT_STATUS_STYLES,
  PAYMENT_REFUND_STATUS_STYLES,
  statusStyle,
} from "../lib/constants.js";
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
import PaymentDetailDrawer from "../components/payments/PaymentDetailDrawer.jsx";

const STATUS_FILTERS = [
  { id: "ALL", label: "All" },
  { id: "SUCCEEDED", label: "Succeeded" },
  { id: "PROCESSING", label: "Processing" },
  { id: "CREATED", label: "Created" },
  { id: "FAILED", label: "Failed" },
];

const DATE_FILTERS = [
  { id: "ALL", label: "All time" },
  { id: "TODAY", label: "Today" },
  { id: "7D", label: "Last 7 days" },
  { id: "30D", label: "Last 30 days" },
];

const EXPIRY_OPTIONS = [
  { value: "none", label: "No expiry" },
  { value: "15m", label: "15 minutes" },
  { value: "1h", label: "1 hour" },
  { value: "24h", label: "24 hours" },
  { value: "7d", label: "7 days" },
];

const EXPIRY_MS_MAP = {
  "15m": 15 * 60 * 1000,
  "1h": 60 * 60 * 1000,
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
};

function matchesDateFilter(createdAt, filterId) {
  if (filterId === "ALL" || !createdAt) return true;
  const time = new Date(createdAt).getTime();
  if (Number.isNaN(time)) return true;

  const now = new Date();
  if (filterId === "TODAY") {
    const startOfDay = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();
    return time >= startOfDay;
  }
  const days = filterId === "7D" ? 7 : 30;
  return time >= Date.now() - days * 24 * 60 * 60 * 1000;
}

export default function PaymentsPage() {
  const { accessToken, merchant } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const paymentsFetch = useFetch(
    () => getPayments(accessToken, { page, limit: 20 }),
    [accessToken, page],
    { enabled: Boolean(accessToken) },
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

  const [form, setForm] = useState({
    amount: "",
    currency: "INR",
    customerName: "",
    customerEmail: "",
    customerPhone: "",
    description: "",
    expiresIn: "none",
  });
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    generateIdempotencyKey("pay"),
  );
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("ALL");
  const [lookupId, setLookupId] = useState("");
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [refundPayment, setRefundPayment] = useState(null);

  const minorAmount = toMinorUnits(form.amount, form.currency);

  // Live auto-polling while any payment is in-flight
  const hasInFlightPayment = useMemo(() => {
    return payments.some(
      (p) => p.status === "CREATED" || p.status === "PROCESSING",
    );
  }, [payments]);

  const refreshPayments = paymentsFetch.refresh;

  useEffect(() => {
    if (!hasInFlightPayment) return;
    const interval = setInterval(() => {
      refreshPayments();
    }, 2500);
    return () => clearInterval(interval);
  }, [hasInFlightPayment, refreshPayments]);

  const statusCounts = useMemo(() => {
    const counts = {
      ALL: payments.length,
      SUCCEEDED: 0,
      PROCESSING: 0,
      CREATED: 0,
      FAILED: 0,
    };
    for (const p of payments) {
      if (counts[p.status] !== undefined) counts[p.status] += 1;
    }
    return counts;
  }, [payments]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return [...payments]
      .filter((payment) => {
        if (statusFilter !== "ALL" && payment.status !== statusFilter) {
          return false;
        }
        if (!matchesDateFilter(payment.createdAt, dateFilter)) {
          return false;
        }
        if (!query) return true;
        return [
          payment.paymentId,
          payment.customerName,
          payment.customerEmail,
          payment.customerPhone,
          payment.razorpayOrderId,
          payment.razorpayPaymentId,
          payment.status,
        ].some((value) => String(value || "").toLowerCase().includes(query));
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [payments, search, statusFilter, dateFilter]);

  const hasActiveFilters =
    search.trim() !== "" || statusFilter !== "ALL" || dateFilter !== "ALL";

  function resetFilters() {
    setSearch("");
    setStatusFilter("ALL");
    setDateFilter("ALL");
  }

  function update(field) {
    return (event) => {
      setForm((current) => ({ ...current, [field]: event.target.value }));
      setErrors((current) => ({ ...current, [field]: undefined }));
    };
  }

  function validate() {
    const next = {};
    if (!form.amount || !Number.isFinite(Number(form.amount))) {
      next.amount = "Enter a valid amount.";
    } else if (!Number.isFinite(minorAmount) || minorAmount < 100) {
      next.amount = "Minimum payment amount is ₹1.00.";
    }
    if (!form.customerName || form.customerName.trim().length < 2) {
      next.customerName = "Enter customer name (at least 2 chars).";
    }
    if (
      !form.customerEmail ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.customerEmail.trim())
    ) {
      next.customerEmail = "Enter a valid email address.";
    }
    if (
      form.customerPhone.trim() &&
      form.customerPhone.replace(/\D/g, "").length < 7
    ) {
      next.customerPhone = "Enter a valid phone number.";
    }
    if (form.description.trim().length > 140) {
      next.description = "Description must be 140 characters or fewer.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!validate() || submitting) return;
    setSubmitting(true);
    try {
      const description = form.description.trim();
      const expiresAt =
        form.expiresIn !== "none" && EXPIRY_MS_MAP[form.expiresIn]
          ? new Date(Date.now() + EXPIRY_MS_MAP[form.expiresIn]).toISOString()
          : null;

      const { data, idempotentReplay } = await createPayment(
        {
          amount: minorAmount,
          currency: form.currency,
          customerName: form.customerName.trim(),
          customerEmail: form.customerEmail.trim(),
          ...(form.customerPhone.trim()
            ? { customerPhone: form.customerPhone.trim() }
            : {}),
        },
        accessToken,
        idempotencyKey,
      );

      saveSessionPayment(
        {
          ...data,
          merchantId: merchant?._id || data.merchantId,
          customerName: form.customerName.trim(),
          customerEmail: form.customerEmail.trim(),
          customerPhone: form.customerPhone.trim(),
          ...(description ? { description } : {}),
          ...(expiresAt ? { expiresAt } : {}),
        },
        merchant?._id,
      );

      setReceipt({
        payment: data,
        replay: idempotentReplay,
        description,
        expiresAt,
      });
      paymentsFetch.refresh();
      if (idempotentReplay) {
        toast.warning(
          "Existing payment returned",
          `Payment ${shortId(data.paymentId)} was already created.`,
        );
      } else {
        toast.success("Payment created", `Payment ${shortId(data.paymentId)}`);
      }
      setIdempotencyKey(generateIdempotencyKey("pay"));
      setForm((current) => ({
        ...current,
        amount: "",
        customerName: "",
        customerEmail: "",
        customerPhone: "",
        description: "",
        expiresIn: "none",
      }));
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

  const receiptLink = receipt?.payment?.paymentId
    ? `${window.location.origin}/checkout/${receipt.payment.paymentId}`
    : "";

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Payments"
        description="Create payment links for customers, track payment statuses, and issue refunds."
      />

      {/* Enhanced Success State with Copyable Payment Link */}
      {receipt && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:p-5 dark:border-emerald-500/30 dark:bg-emerald-500/[0.07]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-[#34D399]">
                  <Link2 className="h-3 w-3" />
                  {receipt.replay
                    ? "Duplicate prevented — existing link returned"
                    : "Payment link ready"}
                </span>
                <span className="font-mono text-xs text-fin-muted">
                  {shortId(receipt.payment.paymentId)}
                </span>
              </div>
              <p className="text-sm font-semibold text-fin-primary">
                {formatMoney(receipt.payment.amount, receipt.payment.currency)}{" "}
                <span className="font-normal text-fin-secondary">
                  · {statusStyle(PAYMENT_STATUS_STYLES, receipt.payment.status).label}
                  {receipt.description ? ` · ${receipt.description}` : ""}
                </span>
              </p>
              {receipt.expiresAt && (
                <p className="inline-flex items-center gap-1 text-[11px] text-fin-muted">
                  <Clock className="h-3 w-3" />
                  Expires {formatDateTime(receipt.expiresAt)}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <code className="min-w-0 max-w-full flex-1 truncate rounded-lg border border-fin-border bg-fin-inset px-3 py-1.5 font-mono text-[11px] text-fin-primary">
                  {receiptLink}
                </code>
                <CopyButton value={receiptLink} label="Copy link" />
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Link
                to={`/checkout/${receipt.payment.paymentId}`}
                target="_blank"
                rel="noreferrer"
                className={buttonClassName({ variant: "success", size: "sm" })}
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open checkout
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
            </div>
          </div>
        </div>
      )}

      {/* Create Payment Card */}
      <Card>
        <CardHeader
          title="Create a payment link"
          description="Enter amount and customer details to generate a hosted checkout page."
        />
        <CardBody className="p-4 sm:p-5">
          <form onSubmit={handleSubmit} className="max-w-4xl space-y-4" noValidate>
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
                <option value="INR" className="bg-white text-slate-900 dark:bg-fin-card dark:text-fin-primary">
                  INR (₹)
                </option>
              </Select>
              <Select
                label="Link expiry (optional)"
                value={form.expiresIn}
                onChange={update("expiresIn")}
                className="bg-white dark:bg-fin-inset"
              >
                {EXPIRY_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-white text-slate-900 dark:bg-fin-card dark:text-fin-primary"
                  >
                    {opt.label}
                  </option>
                ))}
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
                error={errors.customerPhone}
              />
            </div>

            <Input
              label="Payment description (optional)"
              type="text"
              placeholder="e.g., Invoice #1042 — Annual Pro Plan"
              value={form.description}
              onChange={update("description")}
              error={errors.description}
              maxLength={140}
            />

            {/* Duplicate-charge Protection */}
            <details className="group rounded-lg border border-fin-border bg-fin-inset/60 p-3.5 transition-colors">
              <summary className="flex cursor-pointer items-center justify-between text-xs font-medium text-fin-primary select-none">
                <span>Advanced: prevent duplicate payments (Optional)</span>
                <span className="text-fin-muted transition group-open:rotate-180">▾</span>
              </summary>
              <div className="mt-3 space-y-2 text-xs text-fin-secondary">
                <p>
                  This unique request ID prevents accidental double-charges if your
                  internet drops while submitting.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <code className="min-w-0 flex-1 break-all rounded border border-fin-border bg-fin-card px-2.5 py-1.5 font-mono text-[11px] text-fin-primary">
                    {idempotencyKey}
                  </code>
                  <Button
                    type="button"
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
              <Button
                type="submit"
                loading={submitting}
                size="lg"
                className="w-full sm:w-auto"
              >
                <Send className="h-4 w-4" />
                {submitting ? "Creating payment…" : "Create payment"}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      {/* Payment History & Filters */}
      <Card>
        <CardHeader
          title="Payment history"
          description="Track payment lifecycle across customer checkout, gateway capture, and refunds."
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

        {/* Search, Date & Status Filter Toolbar */}
        <div className="space-y-3 border-b border-fin-border bg-fin-inset/40 p-3.5 sm:px-5">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fin-muted" />
              <input
                className="h-9 w-full rounded-lg border border-fin-border bg-fin-card pl-9 pr-8 text-xs text-fin-primary placeholder:text-fin-muted focus:border-[#3B82F6] focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/20"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search ID, customer, email, or Razorpay ref…"
                aria-label="Search payments"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-fin-muted hover:text-fin-primary"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex items-center">
                <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-fin-muted" />
                <select
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  aria-label="Filter payments by date"
                  className="h-9 rounded-lg border border-fin-border bg-fin-card pl-8 pr-7 text-xs font-medium text-fin-primary focus:border-[#3B82F6] focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/20"
                >
                  {DATE_FILTERS.map((opt) => (
                    <option
                      key={opt.id}
                      value={opt.id}
                      className="bg-fin-card text-fin-primary"
                    >
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <form onSubmit={handleLookup} className="flex gap-1.5">
                <input
                  className="h-9 w-40 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 dark:border-fin-border dark:bg-fin-card dark:text-fin-primary dark:placeholder:text-fin-muted dark:focus:border-[#3B82F6]"
                  value={lookupId}
                  onChange={(event) => setLookupId(event.target.value)}
                  placeholder="Exact payment ID"
                />
                <Button
                  type="submit"
                  variant={lookupId.trim() ? "primary" : "secondary"}
                  size="sm"
                  disabled={!lookupId.trim()}
                >
                  Open
                </Button>
              </form>

              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={resetFilters}>
                  <X className="h-3.5 w-3.5" /> Reset
                </Button>
              )}
            </div>
          </div>

          {/* Status Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_FILTERS.map((filter) => {
              const active = statusFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => setStatusFilter(filter.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? "border-[#3B82F6]/50 bg-[#EFF6FF] text-[#2563EB] dark:border-[#3B82F6]/50 dark:bg-[#1C2D33] dark:text-[#3B82F6]"
                      : "border-fin-border bg-fin-card text-fin-secondary hover:border-fin-borderBtn hover:text-fin-primary"
                  }`}
                >
                  <span>{filter.label}</span>
                  <span
                    className={`rounded px-1 py-0.5 font-mono text-[10px] leading-none ${
                      active
                        ? "bg-[#DBEAFE] text-[#2563EB] dark:bg-[#3B82F6]/15 dark:text-[#60A5FA]"
                        : "bg-fin-inset text-fin-muted"
                    }`}
                  >
                    {statusCounts[filter.id]}
                  </span>
                </button>
              );
            })}
          </div>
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
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={paymentsFetch.refresh}
                  >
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
                  const canRefund =
                    payment.status === "SUCCEEDED" &&
                    payment.amount > (payment.refundedAmount || 0);

                  return (
                    <div
                      key={payment.paymentId}
                      onClick={() => setSelectedPayment(payment)}
                      className="cursor-pointer space-y-3 p-4 transition-colors hover:bg-fin-navActive/40"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div
                            className="flex flex-wrap items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="font-mono text-xs font-medium text-[#2563EB] dark:text-[#3B82F6]">
                              {shortId(payment.paymentId)}
                            </span>
                            <CopyButton
                              value={payment.paymentId}
                              showLabel={false}
                              label="Copy payment ID"
                            />
                          </div>
                          <p className="mt-1 truncate text-xs font-medium text-fin-primary">
                            {payment.customerName || "—"}
                          </p>
                          <p className="truncate text-[11px] text-fin-muted">
                            {payment.customerEmail || "—"}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-semibold text-fin-primary tabular-nums">
                            {formatMoney(payment.amount, payment.currency)}
                          </p>
                          {payment.refundedAmount > 0 && (
                            <p className="text-[11px] text-rose-600 dark:text-rose-400 tabular-nums">
                              -{formatMoney(payment.refundedAmount, payment.currency)} ref
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`chip ${status.className}`}>
                            {status.label}
                          </span>
                          {payment.refundStatus && payment.refundStatus !== "NONE" && (
                            <span
                              className={`chip text-[10px] ${
                                statusStyle(
                                  PAYMENT_REFUND_STATUS_STYLES,
                                  payment.refundStatus,
                                ).className
                              }`}
                            >
                              {
                                statusStyle(
                                  PAYMENT_REFUND_STATUS_STYLES,
                                  payment.refundStatus,
                                ).label
                              }
                            </span>
                          )}
                        </div>
                        <div
                          className="flex items-center gap-3"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {canRefund && (
                            <button
                              type="button"
                              onClick={() => setRefundPayment(payment)}
                              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Refund
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedPayment(payment)}
                            className="inline-flex min-h-[36px] items-center gap-0.5 text-xs font-medium text-[#3B82F6] hover:text-[#60A5FA]"
                          >
                            Details
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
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
                    <tr className="border-b border-fin-border bg-fin-inset/20 text-[11px] uppercase tracking-wider text-fin-muted">
                      <th className="px-5 py-3 font-semibold">Payment</th>
                      <th className="px-5 py-3 font-semibold">Customer</th>
                      <th className="px-5 py-3 text-right font-semibold">Amount</th>
                      <th className="px-5 py-3 font-semibold">Status</th>
                      <th className="px-5 py-3 font-semibold">Created</th>
                      <th className="px-5 py-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-fin-border">
                    {filtered.map((payment) => {
                      const status = statusStyle(PAYMENT_STATUS_STYLES, payment.status);
                      const canRefund =
                        payment.status === "SUCCEEDED" &&
                        payment.amount > (payment.refundedAmount || 0);

                      return (
                        <tr
                          key={payment.paymentId}
                          tabIndex={0}
                          onClick={() => setSelectedPayment(payment)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedPayment(payment);
                            }
                          }}
                          className="group cursor-pointer transition-colors hover:bg-fin-navActive/40 focus-visible:bg-fin-navActive/50 focus-visible:outline-none"
                        >
                          <td className="px-5 py-3.5">
                            <div
                              className="flex items-center gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span className="font-mono text-xs font-semibold text-[#2563EB] dark:text-[#3B82F6]">
                                {shortId(payment.paymentId)}
                              </span>
                              <CopyButton
                                value={payment.paymentId}
                                showLabel={false}
                                label="Copy payment ID"
                              />
                            </div>
                            {payment.razorpayOrderId && (
                              <p className="mt-0.5 font-mono text-[11px] text-fin-muted">
                                {payment.razorpayOrderId}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3.5">
                            <p className="text-xs font-medium text-fin-primary">
                              {payment.customerName || "—"}
                            </p>
                            <p className="text-[11px] text-fin-muted">
                              {payment.customerEmail || "—"}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-right">
                            <p className="text-xs font-bold text-fin-primary tabular-nums">
                              {formatMoney(payment.amount, payment.currency)}
                            </p>
                            {payment.refundedAmount > 0 && (
                              <p className="text-[11px] text-[#FB7185] tabular-nums">
                                -{formatMoney(payment.refundedAmount, payment.currency)} ref
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`chip ${status.className}`}>
                                {status.label}
                              </span>
                              {payment.refundStatus && payment.refundStatus !== "NONE" && (
                                <span
                                  className={`chip ${
                                    statusStyle(
                                      PAYMENT_REFUND_STATUS_STYLES,
                                      payment.refundStatus,
                                    ).className
                                  }`}
                                >
                                  {
                                    statusStyle(
                                      PAYMENT_REFUND_STATUS_STYLES,
                                      payment.refundStatus,
                                    ).label
                                  }
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs text-fin-secondary">
                            {formatDateTime(payment.createdAt)}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <div
                              className="inline-flex items-center gap-2"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {canRefund && (
                                <button
                                  type="button"
                                  onClick={() => setRefundPayment(payment)}
                                  className="inline-flex items-center gap-1 rounded-md border border-rose-500/25 bg-rose-500/10 px-2 py-1 text-[11px] font-medium text-[#FB7185] transition-colors hover:bg-rose-500/20"
                                >
                                  <RotateCcw className="h-3 w-3" /> Refund
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedPayment(payment)}
                                className="inline-flex items-center gap-0.5 rounded-md border border-fin-border bg-fin-card px-2.5 py-1 text-[11px] font-medium text-fin-secondary transition-colors group-hover:border-[#3B82F6]/40 group-hover:text-[#3B82F6]"
                              >
                                Details
                                <ChevronRight className="h-3 w-3" />
                              </button>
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
          ) : payments.length > 0 && hasActiveFilters ? (
            <EmptyState
              icon={Search}
              title="No matching payments"
              description="Try adjusting your search query, status filter, or date range."
              action={
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Clear filters
                </Button>
              }
              className="py-12"
            />
          ) : (
            <EmptyState
              icon={CreditCard}
              title="No payments yet"
              description="Create your first payment link above to start accepting payments."
              className="py-14"
            />
          )}
        </CardBody>
      </Card>

      <PaymentDetailDrawer
        payment={selectedPayment}
        onClose={() => setSelectedPayment(null)}
        onRefund={(p) => {
          setSelectedPayment(null);
          setRefundPayment(p);
        }}
      />

      <RefundModal
        isOpen={Boolean(refundPayment)}
        payment={refundPayment}
        onClose={() => setRefundPayment(null)}
        onSuccess={() => {
          setRefundPayment(null);
          paymentsFetch.refresh();
        }}
      />
    </div>
  );
}

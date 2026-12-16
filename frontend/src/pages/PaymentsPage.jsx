import { useMemo, useState, useEffect, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  ExternalLink,
  Link2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { getPayment, getPayments } from "../lib/api.js";
import {
  formatDateTime,
  formatMoney,
  shortId,
} from "../lib/format.js";
import {
  PAYMENT_STATUS_STYLES,
  PAYMENT_REFUND_STATUS_STYLES,
  statusStyle,
} from "../lib/constants.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { useFetch } from "../hooks/useFetch.js";
import PageHeader from "../components/ui/PageHeader.jsx";
import Button, { buttonClassName } from "../components/ui/Button.jsx";
import AlertBanner from "../components/ui/AlertBanner.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import Pagination from "../components/ui/Pagination.jsx";
import { SkeletonRows } from "../components/ui/Skeleton.jsx";
import CopyButton from "../components/ui/CopyButton.jsx";
import Select from "../components/ui/Select.jsx";
import StatCard from "../components/ui/StatCard.jsx";
import { Card, CardBody, CardHeader } from "../components/ui/Card.jsx";
import RefundModal from "../components/refunds/RefundModal.jsx";
import PaymentDetailDrawer from "../components/payments/PaymentDetailDrawer.jsx";
import CreatePaymentDrawer from "../components/payments/CreatePaymentDrawer.jsx";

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
  const { accessToken } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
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

  const [createDrawerOpen, setCreateDrawerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("ALL");
  const [lookupId, setLookupId] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [refundPayment, setRefundPayment] = useState(null);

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

  function handlePaymentCreated(createdReceipt) {
    setReceipt(createdReceipt);
    paymentsFetch.refresh();
  }

  const openPaymentById = useCallback(
    async (rawId) => {
      const id = String(rawId || "").trim();
      if (!id || !accessToken) return;
      const localMatch = payments.find((p) => p.paymentId === id || p._id === id);
      if (localMatch) {
        setSelectedPayment(localMatch);
        return;
      }
      try {
        const { data } = await getPayment(id, accessToken);
        const found = data?.payment || data;
        if (found) {
          setSelectedPayment({ ...found, paymentId: found.paymentId || found._id });
        }
      } catch (err) {
        toast.error("Payment lookup failed", err.message || "Payment not found.");
      }
    },
    [accessToken, payments, toast],
  );

  const deepLinkId = searchParams.get("id");
  useEffect(() => {
    if (!deepLinkId || !accessToken) return;
    openPaymentById(deepLinkId);
    setSearchParams({}, { replace: true });
  }, [deepLinkId, accessToken, openPaymentById, setSearchParams]);

  function handleLookup(event) {
    event.preventDefault();
    const id = lookupId.trim();
    if (id) openPaymentById(id);
  }

  const receiptLink = receipt?.payment?.paymentId
    ? `${window.location.origin}/checkout/${receipt.payment.paymentId}`
    : "";

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Payments"
        description="Create payment links for customers, track payment statuses, and issue refunds."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={paymentsFetch.refresh}
              loading={paymentsFetch.loading}
              title="Refresh transaction history"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => setCreateDrawerOpen(true)}
            >
              <Plus className="h-4 w-4" /> Create Payment
            </Button>
          </div>
        }
      />

      {/* Payment Statistics Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Payments"
          value={pagination.total}
          sublabel={pagination.totalPages > 1 ? `Showing page ${page} of ${pagination.totalPages}` : "Recorded payments"}
          icon={CreditCard}
          tone="brand"
        />
        <StatCard
          label="Succeeded"
          value={statusCounts.SUCCEEDED}
          sublabel={pagination.totalPages > 1 ? `Completed (page ${page})` : "Completed payments"}
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="In Progress"
          value={statusCounts.CREATED + statusCounts.PROCESSING}
          sublabel="Awaiting customer or bank"
          icon={Clock}
          tone="warning"
        />
        <StatCard
          label="Failed"
          value={statusCounts.FAILED}
          sublabel="Unsuccessful attempts"
          icon={AlertCircle}
          tone="danger"
        />
      </div>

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
              <Button
                variant="secondary"
                size="sm"
                onClick={() => openPaymentById(receipt.payment.paymentId)}
              >
                View details
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setReceipt(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        </div>
      )}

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
                className="h-9 w-full rounded-lg border border-fin-border bg-fin-card pl-9 pr-8 text-xs text-fin-primary placeholder:text-fin-muted focus:border-[#6366F1] focus:outline-none focus:ring-2 focus:ring-[#6366F1]/20"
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
              <Select
                compact
                icon={Calendar}
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Filter payments by date"
                className="w-auto"
              >
                {DATE_FILTERS.map((opt) => (
                  <option
                    key={opt.id}
                    value={opt.id}
                    className="bg-white text-slate-900 dark:bg-fin-card dark:text-fin-primary"
                  >
                    {opt.label}
                  </option>
                ))}
              </Select>

              <form onSubmit={handleLookup} className="flex gap-1.5">
                <input
                  className="h-9 w-40 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#4338CA] focus:outline-none focus:ring-2 focus:ring-[#4338CA]/20 dark:border-fin-border dark:bg-fin-card dark:text-fin-primary dark:placeholder:text-fin-muted dark:focus:border-[#6366F1]"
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
                      ? "border-[#6366F1]/50 bg-[#EEF2FF] text-[#4338CA] dark:border-[#6366F1]/50 dark:bg-[#1E253B] dark:text-[#6366F1]"
                      : "border-fin-border bg-fin-card text-fin-secondary hover:border-fin-borderBtn hover:text-fin-primary"
                  }`}
                >
                  <span>{filter.label}</span>
                  <span
                    className={`rounded px-1 py-0.5 font-mono text-[10px] leading-none ${
                      active
                        ? "bg-[#C7D2FE] text-[#4338CA] dark:bg-[#6366F1]/15 dark:text-[#818CF8]"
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
                            <span className="font-mono text-xs font-medium text-[#4338CA] dark:text-[#6366F1]">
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
                            className="inline-flex min-h-[36px] items-center gap-0.5 text-xs font-medium text-[#6366F1] hover:text-[#818CF8]"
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
                              <span className="font-mono text-xs font-semibold text-[#4338CA] dark:text-[#6366F1]">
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
                              {(payment.status === "CREATED" ||
                                payment.status === "PROCESSING") && (
                                <CopyButton
                                  value={`${window.location.origin}/checkout/${payment.paymentId || payment._id}`}
                                  label="Copy link"
                                />
                              )}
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
                                className="inline-flex items-center gap-0.5 rounded-md border border-fin-border bg-fin-card px-2.5 py-1 text-[11px] font-medium text-fin-secondary transition-colors group-hover:border-[#6366F1]/40 group-hover:text-[#6366F1]"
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
              description="Create your first payment link to start accepting payments."
              action={
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setCreateDrawerOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5" /> Create Payment
                </Button>
              }
              className="py-14"
            />
          )}
        </CardBody>
      </Card>

      <CreatePaymentDrawer
        isOpen={createDrawerOpen}
        onClose={() => setCreateDrawerOpen(false)}
        onCreated={handlePaymentCreated}
      />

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

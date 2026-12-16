import { useMemo, useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  RotateCcw,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertCircle,
  Clock,
  Info,
} from "lucide-react";
import { getRefunds, getRefund, getPaymentRefunds, ApiError } from "../lib/api.js";
import { formatDateTime, formatMoney, shortId } from "../lib/format.js";
import { REFUND_STATUS_STYLES, statusStyle } from "../lib/constants.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { useFetch } from "../hooks/useFetch.js";
import PageHeader from "../components/ui/PageHeader.jsx";
import StatCard from "../components/ui/StatCard.jsx";
import AlertBanner from "../components/ui/AlertBanner.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import Button, { buttonClassName } from "../components/ui/Button.jsx";
import CopyButton from "../components/ui/CopyButton.jsx";
import Pagination from "../components/ui/Pagination.jsx";
import Select from "../components/ui/Select.jsx";
import { Card, CardBody, CardHeader } from "../components/ui/Card.jsx";
import RefundModal from "../components/refunds/RefundModal.jsx";

export default function RefundsPage() {
  const { accessToken } = useAuth();
  const toast = useToast();

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [directLookupId, setDirectLookupId] = useState("");
  const [directResult, setDirectResult] = useState(null);
  const [directLoading, setDirectLoading] = useState(false);
  const [directError, setDirectError] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Fetch paginated refunds from backend (unfiltered so top KPI cards remain stable)
  const refundsFetch = useFetch(
    async () => {
      try {
        const res = await getRefunds(accessToken, {
          page,
          limit: 20,
        });
        return res;
      } catch (err) {
        if (err instanceof ApiError && (err.status === 404 || err.status === 501)) {
          // Graceful flag when backend does not have GET /v1/refunds mounted yet
          return { notImplemented: true, data: [] };
        }
        throw err;
      }
    },
    [accessToken, page],
    { enabled: Boolean(accessToken) }
  );

  const isEndpointMissing = Boolean(refundsFetch.data?.notImplemented);
  const refundsData = refundsFetch.data?.data || refundsFetch.data?.refunds || [];
  const pagination = refundsFetch.data?.pagination || {
    page: 1,
    limit: 20,
    total: refundsData.length,
    totalPages: 1,
  };

  const filteredRefunds = useMemo(() => {
    if (!Array.isArray(refundsData)) return [];
    const q = search.trim().toLowerCase();
    return refundsData.filter((r) => {
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (!q) return true;
      return [r._id, r.paymentId, r.processorRefundId, r.reason, r.status]
        .some((val) => String(val || "").toLowerCase().includes(q));
    });
  }, [refundsData, statusFilter, search]);

  // Overall refund statistics (independent of active search and status filter)
  const stats = useMemo(() => {
    let totalVolume = 0;
    let succeededCount = 0;
    let pendingCount = 0;
    let failedCount = 0;

    for (const r of refundsData) {
      if (r.status === "SUCCEEDED") {
        totalVolume += r.amount || 0;
        succeededCount++;
      } else if (r.status === "PENDING" || r.status === "PROCESSING") {
        pendingCount++;
      } else if (r.status === "FAILED") {
        failedCount++;
      }
    }

    return {
      totalVolume,
      succeededCount,
      pendingCount,
      failedCount,
    };
  }, [refundsData]);

  // Live Auto-Polling: poll if any refund in the list is in PENDING or PROCESSING state
  const hasInFlightRefund = useMemo(() => {
    return Array.isArray(refundsData) && refundsData.some(
      (r) => r.status === "PENDING" || r.status === "PROCESSING"
    );
  }, [refundsData]);

  const refreshRefunds = refundsFetch.refresh;

  useEffect(() => {
    if (!hasInFlightRefund) return;

    const interval = setInterval(() => {
      refreshRefunds();
    }, 2500);

    return () => clearInterval(interval);
  }, [hasInFlightRefund, refreshRefunds]);

  // Live Auto-Polling for Direct Lookup result if it is pending/processing
  const hasInFlightDirect = useMemo(() => {
    if (!directResult) return false;
    if (directResult.type === "single") {
      return (
        directResult.item?.status === "PENDING" ||
        directResult.item?.status === "PROCESSING"
      );
    }
    if (directResult.type === "payment" && Array.isArray(directResult.list)) {
      return directResult.list.some(
        (r) => r.status === "PENDING" || r.status === "PROCESSING"
      );
    }
    return false;
  }, [directResult]);

  useEffect(() => {
    if (!hasInFlightDirect || !directLookupId.trim()) return;

    const interval = setInterval(async () => {
      try {
        if (directResult.type === "single") {
          const { data } = await getRefund(directLookupId.trim(), accessToken);
          const refund = data?.refund || data;
          if (refund?._id) {
            setDirectResult({ type: "single", item: refund });
          }
        } else if (directResult.type === "payment") {
          const { data } = await getPaymentRefunds(directLookupId.trim(), accessToken);
          const refunds = data?.refunds || data?.data;
          if (Array.isArray(refunds)) {
            setDirectResult({ type: "payment", list: refunds, paymentId: directLookupId.trim() });
          }
        }
      } catch {
        // silent polling catch
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [hasInFlightDirect, directLookupId, accessToken, directResult?.type]);

  async function handleDirectLookup(e) {
    e.preventDefault();
    const id = directLookupId.trim();
    if (!id) return;

    setDirectLoading(true);
    setDirectError("");
    setDirectResult(null);

    try {
      // First attempt single refund lookup
      try {
        const { data } = await getRefund(id, accessToken);
        const refund = data?.refund || data;
        if (refund?._id) {
          setDirectResult({ type: "single", item: refund });
          toast.success("Refund found", `Refund ${shortId(refund._id)}`);
          return;
        }
      } catch (singleErr) {
        // If not found as refund ID, try looking up as payment ID
        try {
          const { data } = await getPaymentRefunds(id, accessToken);
          const refunds = data?.refunds || data?.data;
          if (Array.isArray(refunds) && refunds.length > 0) {
            setDirectResult({ type: "payment", list: refunds, paymentId: id });
            toast.success("Payment refunds found", `Found ${refunds.length} refund(s)`);
            return;
          }
        } catch {
          // Ignore and rethrow original or generic
        }
        throw singleErr;
      }
    } catch (err) {
      setDirectError(err.message || "No refund or payment refunds found with that ID.");
      toast.error("Lookup failed", err.message || "Not found.");
    } finally {
      setDirectLoading(false);
    }
  }

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Refunds"
        description="Issue full or partial refunds to customers and track their status."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {hasInFlightRefund && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 border border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/20 animate-pulse">
                <RefreshCw className="h-3 w-3 animate-spin text-amber-600 dark:text-amber-400" />
                Live updating...
              </span>
            )}
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsModalOpen(true)}
              className="gap-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Issue refund
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={refundsFetch.refresh}
              loading={refundsFetch.loading}
              title="Refresh refunds"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
          </div>
        }
      />

      {/* Helpful lookup notice when full refund listing is unavailable */}
      {isEndpointMissing && (
        <AlertBanner
          tone="info"
          title="Look up refunds by payment or refund ID"
          description="Use the search box below to check any refund or payment ID, or click Issue refund to return money to a customer."
        />
      )}

      {/* Metrics Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Refunded"
          value={formatMoney(stats.totalVolume, "INR")}
          sublabel={pagination.totalPages > 1 ? `Completed on page ${page}` : "Completed refunds"}
          icon={RotateCcw}
          tone="brand"
        />
        <StatCard
          label="Completed Refunds"
          value={stats.succeededCount}
          sublabel={pagination.totalPages > 1 ? `Returned (page ${page})` : "Returned to customers"}
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="In Progress"
          value={stats.pendingCount}
          sublabel={pagination.totalPages > 1 ? `Processing (page ${page})` : "Being processed by bank"}
          icon={Clock}
          tone="warning"
        />
        <StatCard
          label="Failed Refunds"
          value={stats.failedCount}
          sublabel={pagination.totalPages > 1 ? `Failed (page ${page})` : "Could not be completed"}
          icon={AlertCircle}
          tone="danger"
        />
      </div>

      {/* Refunds List & Integrated Lookup Card */}
      <Card>
        <CardHeader
          title="Refund History"
          description="All customer refund requests and their current status."
          action={
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <Select
                compact
                aria-label="Filter refunds by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full sm:w-auto"
              >
                <option value="ALL" className="bg-white text-slate-900 dark:bg-fin-card dark:text-fin-primary">
                  All Statuses
                </option>
                <option value="SUCCEEDED" className="bg-white text-slate-900 dark:bg-fin-card dark:text-fin-primary">
                  Succeeded
                </option>
                <option value="PENDING" className="bg-white text-slate-900 dark:bg-fin-card dark:text-fin-primary">
                  Pending
                </option>
                <option value="PROCESSING" className="bg-white text-slate-900 dark:bg-fin-card dark:text-fin-primary">
                  Processing
                </option>
                <option value="FAILED" className="bg-white text-slate-900 dark:bg-fin-card dark:text-fin-primary">
                  Failed
                </option>
              </Select>
            </div>
          }
        />

        {/* Unified Filter & Direct Lookup Toolbar */}
        <div className="space-y-3 border-b border-fin-border bg-fin-inset/40 px-4 py-3.5 sm:px-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fin-muted" />
              <input
                className="input pl-9 text-xs sm:text-sm"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by refund ID, payment ID, or reason..."
              />
            </div>

            <form
              onSubmit={handleDirectLookup}
              className="flex min-w-0 items-center gap-2 lg:w-[360px] xl:w-[400px]"
            >
              <input
                className="input min-w-0 flex-1 text-xs sm:text-sm"
                value={directLookupId}
                onChange={(e) => setDirectLookupId(e.target.value)}
                placeholder="Direct lookup by Refund or Payment ID..."
              />
              <Button
                type="submit"
                variant={directLookupId.trim() ? "primary" : "secondary"}
                size="md"
                loading={directLoading}
                disabled={!directLookupId.trim()}
                className="shrink-0"
              >
                Lookup
              </Button>
            </form>
          </div>

          {/* Direct Lookup Error / Results */}
          {directError && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{directError}</p>
          )}

          {directResult && (
            <div className="rounded-xl border border-fin-border bg-fin-card p-4">
              <div className="mb-3 flex items-center justify-between border-b border-fin-border pb-2">
                <span className="text-xs font-bold text-fin-primary">
                  {directResult.type === "single"
                    ? "Single Refund Found"
                    : `Refunds for Payment ${shortId(directResult.paymentId)}`}
                </span>
                <button
                  type="button"
                  onClick={() => setDirectResult(null)}
                  className="text-xs font-medium text-fin-muted transition-colors hover:text-fin-primary"
                >
                  Dismiss
                </button>
              </div>

              {directResult.type === "single" ? (
                <div className="grid gap-3 text-xs sm:grid-cols-4">
                  <div>
                    <span className="block font-mono text-[11px] uppercase tracking-wider text-fin-muted">
                      Refund ID
                    </span>
                    <span className="break-all font-mono font-semibold text-[#4338CA] dark:text-[#6366F1]">
                      {directResult.item._id}
                    </span>
                  </div>
                  <div>
                    <span className="block font-mono text-[11px] uppercase tracking-wider text-fin-muted">
                      Amount
                    </span>
                    <span className="font-bold text-fin-primary">
                      {formatMoney(directResult.item.amount, directResult.item.currency)}
                    </span>
                  </div>
                  <div>
                    <span className="block font-mono text-[11px] uppercase tracking-wider text-fin-muted">
                      Status
                    </span>
                    <span
                      className={`chip text-[11px] ${
                        statusStyle(REFUND_STATUS_STYLES, directResult.item.status).className
                      }`}
                    >
                      {statusStyle(REFUND_STATUS_STYLES, directResult.item.status).label}
                    </span>
                  </div>
                  <div>
                    <span className="block font-mono text-[11px] uppercase tracking-wider text-fin-muted">
                      Target Payment
                    </span>
                    <Link
                      to={`/payments?id=${encodeURIComponent(directResult.item.paymentId)}`}
                      className="font-mono font-semibold text-[#4338CA] hover:text-[#3730A3] dark:text-[#6366F1] dark:hover:text-[#818CF8] hover:underline"
                    >
                      {shortId(directResult.item.paymentId)} →
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {directResult.list.map((rfn) => (
                    <div
                      key={rfn._id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-fin-border bg-fin-inset/60 p-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono font-semibold text-[#4338CA] dark:text-[#6366F1]">
                          {shortId(rfn._id)}
                        </span>
                        <span className="font-bold text-fin-primary">
                          {formatMoney(rfn.amount, rfn.currency)}
                        </span>
                        <span
                          className={`chip text-[10px] ${
                            statusStyle(REFUND_STATUS_STYLES, rfn.status).className
                          }`}
                        >
                          {statusStyle(REFUND_STATUS_STYLES, rfn.status).label}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-fin-muted">
                        {formatDateTime(rfn.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <CardBody className="p-0">
          {filteredRefunds.length > 0 ? (
            <>
              {/* Mobile Card List (320px - 767px) */}
              <div className="divide-y divide-fin-border md:hidden">
                {filteredRefunds.map((refund) => {
                  const st = statusStyle(REFUND_STATUS_STYLES, refund.status);
                  return (
                    <div key={refund._id} className="space-y-2.5 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-semibold text-[#4338CA] dark:text-[#6366F1]">
                              {shortId(refund._id)}
                            </span>
                            <CopyButton value={refund._id} showLabel={false} label="Copy refund ID" />
                            <span className={`chip text-[10px] ${st.className}`}>{st.label}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-fin-secondary">
                            <span>Payment:</span>
                            <Link
                              to={`/payments?id=${encodeURIComponent(refund.paymentId)}`}
                              className="font-mono font-medium text-[#4338CA] hover:text-[#3730A3] dark:text-[#6366F1] dark:hover:text-[#818CF8] hover:underline"
                            >
                              {shortId(refund.paymentId)}
                            </Link>
                            <CopyButton value={refund.paymentId} showLabel={false} label="Copy payment ID" />
                          </div>
                          {refund.processorRefundId && (
                            <p className="truncate font-mono text-[11px] text-fin-muted">
                              Ref: {refund.processorRefundId}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 text-sm font-bold text-fin-primary tabular-nums">
                          {formatMoney(refund.amount, refund.currency || "INR")}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-fin-muted">
                        <span className="truncate max-w-[200px]">{refund.reason || "requested_by_customer"}</span>
                        <span>{formatDateTime(refund.createdAt)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table (768px+) */}
              <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-fin-border bg-fin-inset/40 text-[11px] font-semibold uppercase tracking-wider text-fin-muted">
                    <th className="px-5 py-3.5">Refund ID</th>
                    <th className="px-5 py-3.5">Payment ID</th>
                    <th className="px-5 py-3.5">Amount</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5">Processor ID</th>
                    <th className="px-5 py-3.5">Reason</th>
                    <th className="px-5 py-3.5">Created</th>
                    <th className="px-5 py-3.5 text-right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-fin-border">
                  {filteredRefunds.map((refund) => {
                    const st = statusStyle(REFUND_STATUS_STYLES, refund.status);
                    return (
                      <tr key={refund._id} className="hover:bg-fin-inset/60 transition-colors">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-semibold text-[#4338CA] dark:text-[#6366F1]">
                              {shortId(refund._id)}
                            </span>
                            <CopyButton value={refund._id} showLabel={false} label="Copy refund ID" />
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-1.5">
                            <Link
                              to={`/payments?id=${encodeURIComponent(refund.paymentId)}`}
                              className="font-mono text-xs font-semibold text-[#4338CA] hover:text-[#3730A3] dark:text-[#6366F1] dark:hover:text-[#818CF8] hover:underline"
                            >
                              {shortId(refund.paymentId)}
                            </Link>
                            <CopyButton value={refund.paymentId} showLabel={false} label="Copy payment ID" />
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-xs font-bold text-fin-primary">
                          {formatMoney(refund.amount, refund.currency || "INR")}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className={`chip ${st.className}`}>{st.label}</span>
                        </td>
                        <td className="px-5 py-3.5 font-mono text-fin-secondary">
                          {refund.processorRefundId ? (
                            <div className="flex items-center gap-1">
                              <span>{refund.processorRefundId}</span>
                              <CopyButton
                                value={refund.processorRefundId}
                                showLabel={false}
                                label="Copy processor ID"
                              />
                            </div>
                          ) : (
                            <span className="text-fin-muted">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-fin-secondary max-w-[200px] truncate" title={refund.reason}>
                          {refund.reason || "requested_by_customer"}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-xs text-fin-muted">
                          {formatDateTime(refund.createdAt)}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <Link
                            to={`/payments?id=${encodeURIComponent(refund.paymentId)}`}
                            className="text-xs font-semibold text-[#4338CA] hover:text-[#3730A3] dark:text-[#6366F1] dark:hover:text-[#818CF8] hover:underline"
                          >
                            Payment →
                          </Link>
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
                loading={refundsFetch.loading}
              />
            </>
          ) : (
            <EmptyState
              icon={RotateCcw}
              title={refundsData.length ? "No matching refunds" : "No refunds issued yet"}
              description={
                isEndpointMissing
                  ? "Use the direct lookup above to check any refund by ID or payment ID, or click Issue refund."
                  : "Issue full or partial refunds for any succeeded transaction at any time."
              }
              action={
                <>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setIsModalOpen(true)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Issue a refund
                  </Button>
                  <Link
                    to="/payments"
                    className={buttonClassName({ variant: "secondary", size: "sm" })}
                  >
                    View payments
                  </Link>
                </>
              }
            />
          )}
        </CardBody>
      </Card>

      {/* Modal */}
      <RefundModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => {
          refundsFetch.refresh();
          setTimeout(() => refundsFetch.refresh(), 1000);
          setTimeout(() => refundsFetch.refresh(), 3000);
        }}
      />
    </div>
  );
}

import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Landmark, RefreshCw, Search, Wallet, X } from "lucide-react";
import { getBalance, getSettlements, requestSettlement } from "../lib/api.js";
import { SETTLEMENT_STATUS_STYLES, statusStyle } from "../lib/constants.js";
import { formatDateTime, formatMoney, generateIdempotencyKey, shortId } from "../lib/format.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { useFetch } from "../hooks/useFetch.js";
import AlertBanner from "../components/ui/AlertBanner.jsx";
import Button from "../components/ui/Button.jsx";
import { Card, CardBody, CardHeader } from "../components/ui/Card.jsx";
import ConfirmationModal from "../components/ui/ConfirmationModal.jsx";
import CopyButton from "../components/ui/CopyButton.jsx";
import DataTable from "../components/ui/DataTable.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import Input from "../components/ui/Input.jsx";
import PageHeader from "../components/ui/PageHeader.jsx";
import Pagination from "../components/ui/Pagination.jsx";
import { SkeletonRows } from "../components/ui/Skeleton.jsx";
import StatCard from "../components/ui/StatCard.jsx";

const STATUS_FILTERS = [
  { id: "ALL", label: "All" },
  { id: "PENDING", label: "Pending" },
  { id: "PROCESSING", label: "Processing" },
  { id: "SUCCEEDED", label: "Succeeded" },
  { id: "FAILED", label: "Failed" },
];

export default function SettlementsPage() {
  const { merchant, accessToken } = useAuth();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [amountRupees, setAmountRupees] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [pendingConfirm, setPendingConfirm] = useState(null); // { amountPaise, idempotencyKey }

  const balanceFn = useCallback(() => getBalance(accessToken), [accessToken]);
  const settlementsFn = useCallback(
    () => getSettlements(accessToken, { page, limit: 15 }),
    [accessToken, page],
  );

  const balanceFetch = useFetch(balanceFn, [accessToken], { enabled: Boolean(accessToken) });
  const settlementsFetch = useFetch(settlementsFn, [accessToken, page], {
    enabled: Boolean(accessToken),
  });

  const balance = balanceFetch.data?.balance || balanceFetch.data || {};
  const availablePaise = balance.availableBalance || 0;
  const currency = balance.currency || "INR";

  const rows = settlementsFetch.data?.data || [];
  const pagination = settlementsFetch.data?.pagination || {
    page: 1,
    totalPages: 1,
    total: rows.length,
  };

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((s) => {
      if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
      if (!q) return true;
      return [s._id, s.processorPayoutId, s.status, s.failureReason]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [rows, search, statusFilter]);

  const isKycVerified = merchant?.kycStatus === "VERIFIED";

  function handleRequestSettlement(e) {
    e.preventDefault();
    setFormError("");

    let amountPaise;
    if (amountRupees.trim() !== "") {
      const parsed = Number(amountRupees);
      if (!Number.isFinite(parsed) || parsed < 1) {
        setFormError("Enter an amount of at least ₹1.00, or leave blank to settle full balance.");
        return;
      }
      amountPaise = Math.round(parsed * 100);
      if (amountPaise > availablePaise) {
        setFormError("Requested amount exceeds your available balance.");
        return;
      }
    }

    setPendingConfirm({
      amountPaise: amountPaise || availablePaise,
      payload: amountPaise ? { amount: amountPaise } : {},
      idempotencyKey: generateIdempotencyKey("stl"),
    });
  }

  async function confirmSettlementRequest() {
    if (!pendingConfirm || submitting) return;
    setSubmitting(true);
    try {
      const res = await requestSettlement(
        accessToken,
        pendingConfirm.payload,
        pendingConfirm.idempotencyKey,
      );
      const created = res?.data?.settlement;
      setAmountRupees("");
      setPendingConfirm(null);
      toast.success(
        "Settlement requested",
        created?.amount
          ? `${formatMoney(created.amount, created.currency || currency)} reserved for payout.`
          : "Funds are reserved in your ledger for payout.",
      );
      await Promise.all([balanceFetch.refresh(), settlementsFetch.refresh()]);
    } catch (err) {
      const msg = err.message || "Settlement request failed.";
      setFormError(msg);
      setPendingConfirm(null);
      toast.error("Settlement failed", msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Settlements"
        description="Withdraw your available ledger balance to your verified bank account."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              balanceFetch.refresh();
              settlementsFetch.refresh();
            }}
            loading={balanceFetch.loading || settlementsFetch.loading}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      {!isKycVerified && (
        <AlertBanner
          tone="warning"
          title="KYC verification required for settlements"
          description="Complete your bank details and wait for KYC verification before requesting payouts."
          action={
            <Link
              to="/settings?tab=bank"
              className="text-xs font-semibold text-amber-800 hover:underline dark:text-[#FBBF24]"
            >
              Manage Bank &amp; KYC →
            </Link>
          }
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Available to settle"
          value={formatMoney(availablePaise, currency)}
          icon={Wallet}
          sublabel="Net balance after fees, refunds & payouts"
        />
        <StatCard
          label="Total payouts recorded"
          value={String(pagination.total || 0)}
          icon={Landmark}
          sublabel="All settlement requests for this merchant"
        />
        <Card className="sm:col-span-2 lg:col-span-1">
          <CardBody className="p-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-fin-muted">
              Request payout
            </h3>
            <form onSubmit={handleRequestSettlement} className="mt-3 space-y-3">
              <Input
                id="settlement-amount"
                label="Amount (₹)"
                type="number"
                min="1"
                step="0.01"
                placeholder={`Blank = full ${formatMoney(availablePaise, currency)}`}
                value={amountRupees}
                onChange={(e) => {
                  setAmountRupees(e.target.value);
                  if (formError) setFormError("");
                }}
                error={formError || undefined}
                disabled={!isKycVerified || availablePaise < 100}
                className="bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 tabular-nums disabled:bg-slate-50 disabled:text-slate-400 disabled:border-slate-200 dark:bg-fin-inset dark:border-fin-border dark:text-fin-primary dark:disabled:bg-fin-canvas"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                className="w-full"
                loading={submitting}
                disabled={!isKycVerified || availablePaise < 100}
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                Request settlement
              </Button>
            </form>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Settlement history"
          description="Track pending, processing, succeeded, and reversed bank payouts."
        />

        {/* Search & Status Filter Toolbar */}
        <div className="space-y-3 border-b border-fin-border bg-fin-inset/40 px-4 py-3.5 sm:px-5">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fin-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search settlement ID or payout reference…"
                aria-label="Search settlements"
                className="h-9 w-full rounded-lg border border-fin-border bg-fin-card pl-9 pr-8 text-xs text-fin-primary placeholder:text-fin-muted focus:border-[#A855F7] focus:outline-none focus:ring-2 focus:ring-[#A855F7]/20"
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
            {(search || statusFilter !== "ALL") && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("ALL");
                }}
              >
                <X className="h-3.5 w-3.5" /> Reset
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_FILTERS.map((f) => {
              const active = statusFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? "border-[#A855F7]/50 bg-[#F0E7FF] text-[#8B3DFA] dark:border-[#A855F7]/50 dark:bg-[#302044] dark:text-[#A855F7]"
                      : "border-fin-border bg-fin-card text-fin-secondary hover:border-fin-borderBtn hover:text-fin-primary"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        <CardBody className="p-0">
          {settlementsFetch.loading && !rows.length ? (
            <div className="p-6">
              <SkeletonRows rows={5} />
            </div>
          ) : settlementsFetch.error && !rows.length ? (
            <div className="p-5">
              <AlertBanner
                tone="error"
                title="Unable to load settlements"
                description={settlementsFetch.error.message}
                action={
                  <Button variant="secondary" size="sm" onClick={settlementsFetch.refresh}>
                    <RefreshCw className="h-3.5 w-3.5" /> Try again
                  </Button>
                }
              />
            </div>
          ) : filteredRows.length ? (
            <>
              <DataTable
                rows={filteredRows}
                keyExtractor={(s) => s._id}
                columns={[
                  {
                    key: "id",
                    label: "Settlement ID",
                    render: (s) => (
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-semibold text-fin-primary">
                          {shortId(s._id)}
                        </span>
                        <CopyButton
                          value={String(s._id)}
                          showLabel={false}
                          label="Copy settlement ID"
                        />
                      </div>
                    ),
                  },
                  {
                    key: "status",
                    label: "Status",
                    render: (s) => {
                      const style = statusStyle(SETTLEMENT_STATUS_STYLES, s.status);
                      return (
                        <div>
                          <span className={`chip ${style.className}`}>{style.label}</span>
                          {s.failureReason && (
                            <p className="mt-1 text-[11px] text-rose-600 dark:text-[#FB7185]">
                              {s.failureReason}
                            </p>
                          )}
                        </div>
                      );
                    },
                  },
                  {
                    key: "amount",
                    label: "Amount",
                    align: "right",
                    cellClassName: "whitespace-nowrap text-xs font-bold text-fin-primary",
                    render: (s) => formatMoney(s.amount, s.currency),
                  },
                  {
                    key: "payoutRef",
                    label: "Payout Reference",
                    render: (s) =>
                      s.processorPayoutId ? (
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs text-fin-secondary">
                            {s.processorPayoutId}
                          </span>
                          <CopyButton
                            value={s.processorPayoutId}
                            showLabel={false}
                            label="Copy payout reference"
                          />
                        </div>
                      ) : (
                        <span className="text-xs text-fin-muted">—</span>
                      ),
                  },
                  {
                    key: "createdAt",
                    label: "Requested At",
                    cellClassName: "whitespace-nowrap text-xs text-fin-secondary",
                    render: (s) => formatDateTime(s.createdAt),
                  },
                ]}
                renderMobileCard={(s) => {
                  const style = statusStyle(SETTLEMENT_STATUS_STYLES, s.status);
                  return (
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-semibold text-fin-primary">
                              {shortId(s._id)}
                            </span>
                            <CopyButton
                              value={String(s._id)}
                              showLabel={false}
                              label="Copy settlement ID"
                            />
                          </div>
                          {s.processorPayoutId && (
                            <div className="mt-1 flex items-center gap-1.5">
                              <span className="truncate font-mono text-[11px] text-fin-muted">
                                {s.processorPayoutId}
                              </span>
                              <CopyButton
                                value={s.processorPayoutId}
                                showLabel={false}
                                label="Copy payout reference"
                              />
                            </div>
                          )}
                        </div>
                        <span className="shrink-0 text-sm font-bold text-fin-primary tabular-nums">
                          {formatMoney(s.amount, s.currency)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className={`chip ${style.className}`}>{style.label}</span>
                        <span className="text-[11px] text-fin-muted">
                          {formatDateTime(s.createdAt)}
                        </span>
                      </div>
                      {s.failureReason && (
                        <p className="text-[11px] text-rose-600 dark:text-[#FB7185]">{s.failureReason}</p>
                      )}
                    </div>
                  );
                }}
              />

              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                total={pagination.total}
                onPageChange={setPage}
                loading={settlementsFetch.loading}
              />
            </>
          ) : rows.length > 0 ? (
            <EmptyState
              icon={Search}
              title="No matching settlements"
              description="Try adjusting your search or status filter."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("ALL");
                  }}
                >
                  Clear filters
                </Button>
              }
              className="py-12"
            />
          ) : (
            <EmptyState
              icon={Landmark}
              title="No settlements yet"
              description="Once you request a payout, its bank transfer status will appear here."
            />
          )}
        </CardBody>
      </Card>

      <ConfirmationModal
        isOpen={Boolean(pendingConfirm)}
        onClose={() => {
          if (!submitting) setPendingConfirm(null);
        }}
        onConfirm={confirmSettlementRequest}
        title="Confirm Settlement Payout"
        description={
          pendingConfirm
            ? `Reserve ${formatMoney(pendingConfirm.amountPaise, currency)} from your available ledger balance for bank transfer?`
            : ""
        }
        confirmLabel="Request Settlement"
        variant="primary"
        loading={submitting}
      />
    </div>
  );
}

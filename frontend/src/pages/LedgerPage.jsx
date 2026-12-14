import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookText,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Download,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { getBalance, getLedgerEntries } from "../lib/api.js";
import { formatDateTime, formatMoney, shortId } from "../lib/format.js";
import {
  LEDGER_CATEGORY_STYLES,
  LEDGER_TYPE_STYLES,
  statusStyle,
} from "../lib/constants.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useFetch } from "../hooks/useFetch.js";
import PageHeader from "../components/ui/PageHeader.jsx";
import StatCard from "../components/ui/StatCard.jsx";
import Button, { buttonClassName } from "../components/ui/Button.jsx";
import AlertBanner from "../components/ui/AlertBanner.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import Pagination from "../components/ui/Pagination.jsx";
import CopyButton from "../components/ui/CopyButton.jsx";
import Select from "../components/ui/Select.jsx";
import { Card, CardBody, CardHeader } from "../components/ui/Card.jsx";
import { SkeletonCard, SkeletonRows } from "../components/ui/Skeleton.jsx";
import LedgerEntryDrawer from "../components/ledger/LedgerEntryDrawer.jsx";

const TYPE_FILTERS = [
  { id: "ALL", label: "All" },
  { id: "CREDIT", label: "Credits" },
  { id: "DEBIT", label: "Debits" },
  { id: "PLATFORM_FEE", label: "Fees" },
  { id: "REFUND_DEBIT", label: "Refunds" },
  { id: "SETTLEMENT_PAYOUT", label: "Payouts" },
];

const DATE_FILTERS = [
  { id: "ALL", label: "All time" },
  { id: "TODAY", label: "Today" },
  { id: "7D", label: "Last 7 days" },
  { id: "30D", label: "Last 30 days" },
  { id: "CUSTOM", label: "Custom range" },
];

/**
 * Derive accurate ledger entry category from real backend fields.
 * Handles entries where the backend omitted explicit category and relied on default.
 */
function resolveLedgerCategory(entry) {
  const rawCategory = entry?.category;
  const desc = entry?.description || "";
  const isDebit = entry?.type === "DEBIT";

  if (rawCategory === "PLATFORM_FEE" || (isDebit && /platform\s*fee/i.test(desc))) {
    return "PLATFORM_FEE";
  }
  if (
    rawCategory === "REFUND_DEBIT" ||
    Boolean(entry?.refundId) ||
    (isDebit && /refund/i.test(desc))
  ) {
    return "REFUND_DEBIT";
  }
  if (
    rawCategory === "SETTLEMENT_REVERSAL" ||
    /settlement\s*reversal/i.test(desc)
  ) {
    return "SETTLEMENT_REVERSAL";
  }
  if (
    rawCategory === "SETTLEMENT_PAYOUT" ||
    Boolean(entry?.settlementId) ||
    /settlement|payout/i.test(desc)
  ) {
    return "SETTLEMENT_PAYOUT";
  }
  return "PAYMENT_CREDIT";
}

function getEntryDescription(entry, category, paymentObj) {
  if (category === "PLATFORM_FEE") {
    return entry.description || "Platform commission fee";
  }
  if (category === "REFUND_DEBIT") {
    return entry.description || "Customer refund";
  }
  if (category === "SETTLEMENT_REVERSAL") {
    return entry.description || "Settlement reversal";
  }
  if (category === "SETTLEMENT_PAYOUT") {
    return entry.description || "Bank settlement payout";
  }
  return paymentObj?.customerEmail || entry.description || "Completed payment";
}

function matchesDateFilter(createdAt, filterId, customStart, customEnd) {
  if (filterId === "ALL" || !createdAt) return true;
  const entryTime = new Date(createdAt).getTime();
  if (Number.isNaN(entryTime)) return true;

  if (filterId === "CUSTOM") {
    if (customStart) {
      const start = new Date(`${customStart}T00:00:00`).getTime();
      if (!Number.isNaN(start) && entryTime < start) return false;
    }
    if (customEnd) {
      const end = new Date(`${customEnd}T23:59:59.999`).getTime();
      if (!Number.isNaN(end) && entryTime > end) return false;
    }
    return true;
  }

  const now = new Date();
  if (filterId === "TODAY") {
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return entryTime >= startOfDay;
  }
  const days = filterId === "7D" ? 7 : 30;
  return entryTime >= Date.now() - days * 24 * 60 * 60 * 1000;
}

export default function LedgerPage() {
  const { accessToken, isConnected } = useAuth();
  const [searchParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(() => searchParams.get("search") || "");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("ALL");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [selectedEntry, setSelectedEntry] = useState(null);

  const serverQueryParams = useMemo(() => {
    const params = { page, limit: 20 };
    if (typeFilter === "CREDIT" || typeFilter === "DEBIT") {
      params.type = typeFilter;
    } else if (typeFilter !== "ALL") {
      params.category = typeFilter;
    }

    if (dateFilter === "CUSTOM") {
      if (customStartDate) {
        params.startDate = new Date(`${customStartDate}T00:00:00`).toISOString();
      }
      if (customEndDate) {
        params.endDate = new Date(`${customEndDate}T23:59:59.999`).toISOString();
      }
    } else if (dateFilter !== "ALL") {
      const now = new Date();
      if (dateFilter === "TODAY") {
        params.startDate = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
        ).toISOString();
      } else {
        const days = dateFilter === "7D" ? 7 : 30;
        params.startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
      }
    }

    const q = search.trim();
    if (q) params.search = q;
    return params;
  }, [page, typeFilter, dateFilter, customStartDate, customEndDate, search]);

  const balance = useFetch(() => getBalance(accessToken), [accessToken], { enabled: isConnected });
  const entriesFetch = useFetch(
    () => getLedgerEntries(accessToken, serverQueryParams),
    [accessToken, serverQueryParams],
    { enabled: isConnected },
  );

  const balanceData = balance.data?.balance || balance.data;
  const currency = balanceData?.currency || "INR";
  const entries = entriesFetch.data?.data || [];
  const pagination = entriesFetch.data?.pagination || {
    page: 1,
    limit: 20,
    total: entries.length,
    totalPages: 1,
  };

  // Accurate totals derived from actual backend ledger entries
  const summary = useMemo(() => {
    let platformFees = 0;
    let refunds = 0;
    let settlements = 0;

    for (const entry of entries) {
      if (entry.type !== "DEBIT") continue;
      const cat = resolveLedgerCategory(entry);
      const amt = Number(entry.amount) || 0;
      if (cat === "PLATFORM_FEE") platformFees += amt;
      else if (cat === "REFUND_DEBIT") refunds += amt;
      else if (cat === "SETTLEMENT_PAYOUT") settlements += amt;
    }

    return { platformFees, refunds, settlements };
  }, [entries]);

  const filterCounts = useMemo(() => {
    const counts = {
      ALL: entries.length,
      CREDIT: 0,
      DEBIT: 0,
      PLATFORM_FEE: 0,
      REFUND_DEBIT: 0,
      SETTLEMENT_PAYOUT: 0,
    };
    for (const entry of entries) {
      const cat = resolveLedgerCategory(entry);
      if (entry.type === "CREDIT") counts.CREDIT += 1;
      if (entry.type === "DEBIT") counts.DEBIT += 1;
      if (cat === "PLATFORM_FEE") counts.PLATFORM_FEE += 1;
      if (cat === "REFUND_DEBIT") counts.REFUND_DEBIT += 1;
      if (cat === "SETTLEMENT_PAYOUT") counts.SETTLEMENT_PAYOUT += 1;
    }
    return counts;
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();

    return entries.filter((entry) => {
      const category = resolveLedgerCategory(entry);

      if (typeFilter === "CREDIT" && entry.type !== "CREDIT") return false;
      if (typeFilter === "DEBIT" && entry.type !== "DEBIT") return false;
      if (typeFilter === "PLATFORM_FEE" && category !== "PLATFORM_FEE") return false;
      if (typeFilter === "REFUND_DEBIT" && category !== "REFUND_DEBIT") return false;
      if (typeFilter === "SETTLEMENT_PAYOUT" && category !== "SETTLEMENT_PAYOUT") return false;

      if (!matchesDateFilter(entry.createdAt, dateFilter, customStartDate, customEndDate)) {
        return false;
      }

      if (!q) return true;
      const paymentObj =
        typeof entry.paymentId === "object" && entry.paymentId !== null
          ? entry.paymentId
          : null;
      const paymentRefId = paymentObj?._id || entry.paymentId || "";
      const haystack = [
        entry._id,
        paymentRefId,
        entry.refundId,
        entry.settlementId,
        entry.description,
        paymentObj?.customerEmail,
        category,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [entries, search, typeFilter, dateFilter, customStartDate, customEndDate]);

  const hasActiveFilters =
    search.trim() !== "" ||
    typeFilter !== "ALL" ||
    dateFilter !== "ALL" ||
    customStartDate !== "" ||
    customEndDate !== "";
  const totalDebitsBackend = balanceData?.totalDebits ?? 0;
  const isSinglePage = pagination.totalPages <= 1;
  const platformFeeSublabel =
    summary.refunds > 0
      ? `Deducted as platform fee (${formatMoney(summary.refunds, currency)} refunded)`
      : isSinglePage
        ? "Deducted as platform fee"
        : "Platform fees on this page";

  const handleRefresh = () => {
    balance.refresh();
    entriesFetch.refresh();
  };

  const resetFilters = () => {
    setSearch("");
    setTypeFilter("ALL");
    setDateFilter("ALL");
    setCustomStartDate("");
    setCustomEndDate("");
    setPage(1);
  };

  const handleExportCsv = () => {
    if (!filteredEntries.length) return;
    const headers = [
      "Entry ID",
      "Payment Reference",
      "Settlement Reference",
      "Type",
      "Category",
      "Amount (Major)",
      "Currency",
      "Description",
      "Recorded At",
    ];
    const escape = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const lines = [
      headers.map(escape).join(","),
      ...filteredEntries.map((entry) => {
        const paymentObj =
          typeof entry.paymentId === "object" && entry.paymentId !== null
            ? entry.paymentId
            : null;
        const paymentRefId = paymentObj?._id || entry.paymentId || "";
        const category = resolveLedgerCategory(entry);
        const signedMajor =
          (entry.type === "CREDIT" ? 1 : -1) * ((Number(entry.amount) || 0) / 100);
        return [
          entry._id,
          paymentRefId,
          entry.settlementId || "",
          entry.type,
          category,
          signedMajor.toFixed(2),
          entry.currency || "INR",
          getEntryDescription(entry, category, paymentObj),
          entry.createdAt,
        ]
          .map(escape)
          .join(",");
      }),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `clearledger-ledger-page-${pagination.page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Balance history"
        description="A permanent record of every rupee received from payments and deducted for platform fees, refunds, or settlements."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportCsv}
              disabled={!filteredEntries.length}
              title="Export visible ledger entries to CSV"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleRefresh}
              loading={balance.loading || entriesFetch.loading}
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh ledger
            </Button>
          </div>
        }
      />

      {balance.loading && !balanceData ? (
        <div className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <SkeletonCard key={item} />
          ))}
        </div>
      ) : balance.error ? (
        <AlertBanner
          tone="error"
          title="Ledger balance unavailable"
          description={balance.error.message}
          action={
            <Button variant="secondary" size="sm" onClick={balance.refresh}>
              <RefreshCw className="h-3.5 w-3.5" /> Try again
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            label="Available balance"
            icon={Wallet}
            tone="brand"
            value={formatMoney(balanceData?.availableBalance ?? 0, currency)}
            sublabel="Current store balance"
          />
          <StatCard
            label="Money received"
            icon={TrendingUp}
            tone="success"
            value={formatMoney(balanceData?.totalCredits ?? 0, currency)}
            sublabel="Added from completed payments"
          />
          <StatCard
            label="Platform fees"
            icon={TrendingDown}
            tone="neutral"
            value={formatMoney(summary.platformFees, currency)}
            sublabel={platformFeeSublabel}
          />
        </div>
      )}

      <Card>
        <CardHeader
          title="Balance activity"
          description="Immutable double-entry ledger across payments, platform fees, refunds, and settlements."
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={entriesFetch.refresh}
              loading={entriesFetch.loading}
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh entries
            </Button>
          }
        />

        {/* Search & Filter Toolbar */}
        <div className="space-y-3 border-b border-fin-border bg-fin-inset/40 px-4 py-3.5 sm:px-5">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            {/* Search Input */}
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fin-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by ID, email, or description…"
                aria-label="Search ledger transactions"
                className="h-9 w-full rounded-lg border border-fin-border bg-fin-card pl-9 pr-8 text-xs text-fin-primary placeholder:text-fin-muted focus:border-[#A855F7] focus:outline-none focus:ring-2 focus:ring-[#A855F7]/20"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-fin-muted hover:text-fin-primary"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Date Filter */}
            <div className="flex items-center gap-2">
              <Select
                compact
                icon={Calendar}
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by date range"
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

              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={resetFilters}>
                  <X className="h-3.5 w-3.5" /> Reset
                </Button>
              )}
            </div>
          </div>

          {dateFilter === "CUSTOM" && (
            <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
              <label className="flex items-center gap-1.5 text-xs text-fin-secondary">
                <span className="text-[11px] font-medium text-fin-muted">From</span>
                <input
                  type="date"
                  value={customStartDate}
                  max={customEndDate || undefined}
                  onChange={(e) => {
                    setCustomStartDate(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Start date"
                  className="h-8 rounded-lg border border-fin-border bg-fin-card px-2.5 text-xs text-fin-primary focus:border-[#A855F7] focus:outline-none focus:ring-2 focus:ring-[#A855F7]/20 dark:[color-scheme:dark]"
                />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-fin-secondary">
                <span className="text-[11px] font-medium text-fin-muted">To</span>
                <input
                  type="date"
                  value={customEndDate}
                  min={customStartDate || undefined}
                  onChange={(e) => {
                    setCustomEndDate(e.target.value);
                    setPage(1);
                  }}
                  aria-label="End date"
                  className="h-8 rounded-lg border border-fin-border bg-fin-card px-2.5 text-xs text-fin-primary focus:border-[#A855F7] focus:outline-none focus:ring-2 focus:ring-[#A855F7]/20 dark:[color-scheme:dark]"
                />
              </label>
            </div>
          )}

          {/* Type / Category Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {TYPE_FILTERS.map((filter) => {
              const active = typeFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => {
                    setTypeFilter(filter.id);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? "border-[#A855F7]/50 bg-[#F0E7FF] text-[#8B3DFA] dark:border-[#A855F7]/50 dark:bg-[#302044] dark:text-[#A855F7]"
                      : "border-fin-border bg-fin-card text-fin-secondary hover:border-fin-borderBtn hover:text-fin-primary"
                  }`}
                >
                  <span>{filter.label}</span>
                  <span
                    className={`rounded px-1 py-0.5 font-mono text-[10px] leading-none ${
                      active
                        ? "bg-[#E9D5FF] text-[#8B3DFA] dark:bg-[#A855F7]/15 dark:text-[#C084FC]"
                        : "bg-fin-inset text-fin-muted"
                    }`}
                  >
                    {filterCounts[filter.id]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <CardBody className="p-0">
          {entriesFetch.loading && !entries.length ? (
            <div className="p-6">
              <SkeletonRows rows={6} />
            </div>
          ) : filteredEntries.length ? (
            <>
              {/* Mobile Card List (320px - 767px) */}
              <div className="divide-y divide-fin-border md:hidden">
                {filteredEntries.map((entry) => {
                  const isCredit = entry.type === "CREDIT";
                  const paymentObj =
                    typeof entry.paymentId === "object" && entry.paymentId !== null
                      ? entry.paymentId
                      : null;
                  const paymentRefId = paymentObj?._id || entry.paymentId;
                  const referenceLabel = shortId(paymentRefId || entry._id);
                  const category = resolveLedgerCategory(entry);
                  const description = getEntryDescription(entry, category, paymentObj);
                  const typeStyle = statusStyle(LEDGER_TYPE_STYLES, entry.type);
                  const categoryStyle = statusStyle(LEDGER_CATEGORY_STYLES, category);

                  return (
                    <button
                      key={entry._id}
                      type="button"
                      onClick={() => setSelectedEntry(entry)}
                      className="block w-full space-y-2.5 p-4 text-left transition-colors hover:bg-fin-navActive/40"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          <span
                            className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border ${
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
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-fin-primary">
                              {description}
                            </p>
                            <div
                              className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-fin-muted"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {paymentRefId ? (
                                <Link
                                  to={`/payments/${encodeURIComponent(paymentRefId)}`}
                                  className="text-[#8B3DFA] hover:underline dark:text-[#C084FC]"
                                >
                                  Pay {shortId(paymentRefId)}
                                </Link>
                              ) : entry.settlementId ? (
                                <Link
                                  to="/settlements"
                                  className="text-[#8B3DFA] hover:underline dark:text-[#C084FC]"
                                >
                                  Payout {shortId(entry.settlementId)}
                                </Link>
                              ) : (
                                <span>Ref {referenceLabel}</span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <span
                            className={`block text-sm font-bold tabular-nums ${
                              isCredit
                                ? "text-emerald-700 dark:text-[#10B981]"
                                : "text-rose-600 dark:text-[#FB7185]"
                            }`}
                          >
                            {isCredit ? "+" : "-"}
                            {formatMoney(entry.amount, entry.currency)}
                          </span>
                          <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-[#10B981]">
                            <CheckCircle2 className="h-2.5 w-2.5" /> Posted
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`chip ${typeStyle.className}`}>{typeStyle.label}</span>
                          <span className={`chip ${categoryStyle.className}`}>
                            {categoryStyle.label}
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] text-fin-muted">
                          {formatDateTime(entry.createdAt)}
                          <ChevronRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Desktop Table (768px+) */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-fin-border bg-fin-inset/20 text-[11px] uppercase tracking-wider text-fin-muted">
                      <th className="px-5 py-3 font-semibold">Transaction</th>
                      <th className="px-5 py-3 font-semibold">Category</th>
                      <th className="px-5 py-3 font-semibold">Status</th>
                      <th className="px-5 py-3 text-right font-semibold">Amount</th>
                      <th className="px-5 py-3 font-semibold">Recorded</th>
                      <th className="px-5 py-3 text-right font-semibold">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-fin-border">
                    {filteredEntries.map((entry) => {
                      const isCredit = entry.type === "CREDIT";
                      const paymentObj =
                        typeof entry.paymentId === "object" && entry.paymentId !== null
                          ? entry.paymentId
                          : null;
                      const paymentRefId = paymentObj?._id || entry.paymentId;
                      const referenceLabel = shortId(paymentRefId || entry._id);
                      const category = resolveLedgerCategory(entry);
                      const description = getEntryDescription(entry, category, paymentObj);
                      const typeStyle = statusStyle(LEDGER_TYPE_STYLES, entry.type);
                      const categoryStyle = statusStyle(LEDGER_CATEGORY_STYLES, category);

                      return (
                        <tr
                          key={entry._id}
                          tabIndex={0}
                          onClick={() => setSelectedEntry(entry)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedEntry(entry);
                            }
                          }}
                          className="group cursor-pointer transition-colors hover:bg-fin-navActive/40 focus-visible:bg-fin-navActive/50 focus-visible:outline-none"
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex items-start gap-3">
                              <span
                                className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border ${
                                  isCredit
                                    ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-[#10B981]"
                                    : "border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-[#FB7185]"
                                }`}
                              >
                                {isCredit ? (
                                  <ArrowDownLeft className="h-4 w-4" />
                                ) : (
                                  <ArrowUpRight className="h-4 w-4" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <p className="max-w-xs truncate text-xs font-semibold text-fin-primary">
                                  {description}
                                </p>
                                <div
                                  className="mt-0.5 flex flex-wrap items-center gap-1.5"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {paymentRefId ? (
                                    <Link
                                      to={`/payments/${encodeURIComponent(paymentRefId)}`}
                                      className="font-mono text-[11px] text-[#8B3DFA] hover:underline dark:text-[#C084FC]"
                                    >
                                      Pay {shortId(paymentRefId)}
                                    </Link>
                                  ) : entry.settlementId ? (
                                    <Link
                                      to="/settlements"
                                      className="font-mono text-[11px] text-[#8B3DFA] hover:underline dark:text-[#C084FC]"
                                    >
                                      Payout {shortId(entry.settlementId)}
                                    </Link>
                                  ) : (
                                    <span className="font-mono text-[11px] text-fin-muted">
                                      Ref {referenceLabel}
                                    </span>
                                  )}
                                  {(paymentRefId || entry.settlementId) && (
                                    <CopyButton
                                      value={String(paymentRefId || entry.settlementId)}
                                      showLabel={false}
                                      label={
                                        paymentRefId
                                          ? "Copy payment reference"
                                          : "Copy settlement reference"
                                      }
                                    />
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`chip ${typeStyle.className}`}>
                                {typeStyle.label}
                              </span>
                              <span className={`chip ${categoryStyle.className}`}>
                                {categoryStyle.label}
                              </span>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5">
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-[#10B981]">
                              <CheckCircle2 className="h-3 w-3" />
                              Posted
                            </span>
                          </td>
                          <td
                            className={`whitespace-nowrap px-5 py-3.5 text-right text-xs font-bold tabular-nums ${
                              isCredit
                                ? "text-emerald-700 dark:text-[#10B981]"
                                : "text-rose-600 dark:text-[#FB7185]"
                            }`}
                          >
                            {isCredit ? "+" : "-"}
                            {formatMoney(entry.amount, entry.currency)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs text-fin-secondary">
                            {formatDateTime(entry.createdAt)}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedEntry(entry);
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-fin-border bg-fin-card px-2.5 py-1 text-[11px] font-medium text-fin-secondary transition-colors group-hover:border-[#A855F7]/40 group-hover:text-[#A855F7]"
                            >
                              Details
                              <ChevronRight className="h-3 w-3" />
                            </button>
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
                loading={entriesFetch.loading}
              />
            </>
          ) : entries.length > 0 && hasActiveFilters ? (
            <EmptyState
              icon={Search}
              title="No matching transactions"
              description="Try adjusting your search query, type filter, or date range."
              action={
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Clear filters
                </Button>
              }
              className="py-12"
            />
          ) : (
            <EmptyState
              icon={BookText}
              title="No balance activity yet"
              description="Once a customer completes a payment, it will appear here automatically."
              action={
                <Link
                  to="/payments"
                  className={buttonClassName({ variant: "primary", size: "sm" })}
                >
                  Create a payment
                </Link>
              }
              className="py-14"
            />
          )}
        </CardBody>
      </Card>

      <LedgerEntryDrawer
        entry={selectedEntry}
        allEntries={entries}
        resolveCategory={resolveLedgerCategory}
        getDescription={getEntryDescription}
        onSelectEntry={setSelectedEntry}
        onClose={() => setSelectedEntry(null)}
      />
    </div>
  );
}

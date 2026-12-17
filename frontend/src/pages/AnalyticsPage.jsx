import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  CreditCard,
  IndianRupee,
  RefreshCw,
  RotateCcw,
  TrendingUp,
} from "lucide-react";
import { ApiError, getAnalytics, getLedgerEntries, getPayments } from "../lib/api.js";
import { formatMoney } from "../lib/format.js";
import { PAYMENT_STATUS_STYLES, statusStyle } from "../lib/constants.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useFetch } from "../hooks/useFetch.js";
import PageHeader from "../components/ui/PageHeader.jsx";
import StatCard from "../components/ui/StatCard.jsx";
import Button, { buttonClassName } from "../components/ui/Button.jsx";
import AlertBanner from "../components/ui/AlertBanner.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import { Card, CardBody, CardHeader } from "../components/ui/Card.jsx";
import { SkeletonCard } from "../components/ui/Skeleton.jsx";

const RANGES = [
  { id: "7d", label: "7D", days: 7 },
  { id: "30d", label: "30D", days: 30 },
  { id: "90d", label: "90D", days: 90 },
];

const STATUS_BAR_COLORS = {
  SUCCEEDED: "bg-[#059669] dark:bg-[#6366F1]",
  PROCESSING: "bg-[#D97706] dark:bg-[#F59E0B]",
  CREATED: "bg-[#6366F1] dark:bg-[#818CF8]",
  FAILED: "bg-rose-600 dark:bg-rose-400",
  CANCELLED: "bg-[#94A3B8] dark:bg-[#6F786E]",
};

function toDateKey(date) {
  return date.toISOString().slice(0, 10);
}

function formatShortDate(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-IN", { month: "short", day: "numeric", timeZone: "UTC" });
}

function buildFallbackFromLists(payments, entries, days) {
  const sinceMs = Date.now() - days * 24 * 60 * 60 * 1000;
  const statusMap = new Map();

  for (const p of payments) {
    if (new Date(p.createdAt).getTime() < sinceMs) continue;
    const key = p.status || "CREATED";
    const cur = statusMap.get(key) || { _id: key, count: 0, volume: 0, refunded: 0 };
    cur.count += 1;
    cur.volume += p.amount || 0;
    cur.refunded += p.refundedAmount || 0;
    statusMap.set(key, cur);
  }

  const ledgerMap = new Map();
  for (const entry of entries) {
    const dt = new Date(entry.createdAt);
    if (dt.getTime() < sinceMs) continue;
    const dateKey = toDateKey(dt);
    const type = entry.type || "CREDIT";
    const category =
      entry.category || (type === "CREDIT" ? "PAYMENT_CREDIT" : "REFUND_DEBIT");
    const mapKey = `${dateKey}:${type}:${category}`;
    const cur = ledgerMap.get(mapKey) || {
      _id: { date: dateKey, type, category },
      total: 0,
      count: 0,
    };
    cur.total += entry.amount || 0;
    cur.count += 1;
    ledgerMap.set(mapKey, cur);
  }

  return {
    days,
    fallback: true,
    paymentStats: Array.from(statusMap.values()),
    dailyLedger: Array.from(ledgerMap.values()).sort((a, b) =>
      a._id.date.localeCompare(b._id.date),
    ),
  };
}

export default function AnalyticsPage() {
  const { accessToken, isConnected } = useAuth();
  const [range, setRange] = useState("30d");
  const [seriesFilter, setSeriesFilter] = useState("all"); // all | credits | debits
  const [activeIndex, setActiveIndex] = useState(null);

  const days = RANGES.find((r) => r.id === range)?.days || 30;

  const analyticsFetch = useFetch(
    async () => {
      try {
        return await getAnalytics(accessToken, range);
      } catch (err) {
        // Fallback to recent payments + ledger entries if /v1/ledger/analytics is not mounted yet
        if (err instanceof ApiError && (err.status === 404 || err.status === 501)) {
          const [paymentsRes, entriesRes] = await Promise.all([
            getPayments(accessToken, { page: 1, limit: 50 }),
            getLedgerEntries(accessToken, { page: 1, limit: 50 }),
          ]);
          return buildFallbackFromLists(
            paymentsRes?.data || [],
            entriesRes?.data || [],
            days,
          );
        }
        throw err;
      }
    },
    [accessToken, range],
    { enabled: isConnected },
  );

  const payload = analyticsFetch.data;
  const isFallback = Boolean(payload?.fallback);

  const { kpis, statusBreakdown, timeline, maxVal } = useMemo(() => {
    const stats = payload?.paymentStats || [];
    const daily = payload?.dailyLedger || [];

    let totalAttempts = 0;
    let totalVolume = 0;
    let succeededCount = 0;
    let succeededVolume = 0;
    let totalRefunded = 0;

    for (const row of stats) {
      totalAttempts += row.count || 0;
      totalVolume += row.volume || 0;
      totalRefunded += row.refunded || 0;
      if (row._id === "SUCCEEDED") {
        succeededCount += row.count || 0;
        succeededVolume += row.volume || 0;
      }
    }

    const successRate =
      totalAttempts > 0 ? Math.round((succeededCount / totalAttempts) * 1000) / 10 : 0;
    const avgTicket = succeededCount > 0 ? Math.round(succeededVolume / succeededCount) : 0;
    const refundRate =
      succeededVolume > 0 ? Math.round((totalRefunded / succeededVolume) * 1000) / 10 : 0;

    const statusOrder = ["SUCCEEDED", "PROCESSING", "CREATED", "FAILED", "CANCELLED"];
    const breakdown = statusOrder
      .map((statusKey) => {
        const match = stats.find((s) => s._id === statusKey);
        const count = match?.count || 0;
        const volume = match?.volume || 0;
        const pct = totalAttempts > 0 ? Math.round((count / totalAttempts) * 100) : 0;
        return { status: statusKey, count, volume, pct };
      })
      .filter((item) => item.count > 0 || item.status === "SUCCEEDED" || item.status === "FAILED");

    // Build continuous daily timeline
    // Only PAYMENT_CREDIT counts toward Sales and REFUND_DEBIT toward Refunds;
    // PLATFORM_FEE and settlement entries are tracked separately so fees never show as refunds.
    const byDate = new Map();
    for (const entry of daily) {
      const dateKey = entry?._id?.date;
      const type = entry?._id?.type;
      const category = entry?._id?.category;
      if (!dateKey) continue;
      const rec = byDate.get(dateKey) || {
        date: dateKey,
        credits: 0,
        debits: 0,
        fees: 0,
        count: 0,
      };
      if (type === "CREDIT" && (!category || category === "PAYMENT_CREDIT")) {
        rec.credits += entry.total || 0;
      } else if (type === "DEBIT" && (!category || category === "REFUND_DEBIT")) {
        rec.debits += entry.total || 0;
      } else if (category === "PLATFORM_FEE") {
        rec.fees += entry.total || 0;
      }
      rec.count += entry.count || 0;
      byDate.set(dateKey, rec);
    }

    const series = [];
    const today = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const dt = new Date(today.getTime() - i * 24 * 60 * 60 * 1000);
      const key = toDateKey(dt);
      const found = byDate.get(key) || { date: key, credits: 0, debits: 0, fees: 0, count: 0 };
      series.push(found);
    }

    let peak = 0;
    for (const pt of series) {
      if (seriesFilter !== "debits") peak = Math.max(peak, pt.credits);
      if (seriesFilter !== "credits") peak = Math.max(peak, pt.debits);
    }

    return {
      kpis: {
        totalAttempts,
        totalVolume,
        succeededCount,
        succeededVolume,
        totalRefunded,
        successRate,
        avgTicket,
        refundRate,
      },
      statusBreakdown: breakdown,
      timeline: series,
      maxVal: peak || 100,
    };
  }, [payload, days, seriesFilter]);

  const activePoint =
    activeIndex != null && timeline[activeIndex]
      ? timeline[activeIndex]
      : timeline[timeline.length - 1] || null;

  const hasChartActivity = timeline.some((d) => d.credits > 0 || d.debits > 0);

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Analytics"
        description="Interactive revenue trends, conversion rates, and refund activity."
        icon={BarChart3}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Time range"
              className="inline-flex rounded-lg border border-fin-border bg-fin-inset p-0.5"
            >
              {RANGES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setRange(item.id);
                    setActiveIndex(null);
                  }}
                  className={`min-h-[34px] rounded-md px-2.5 text-xs font-medium transition-colors sm:min-h-0 sm:py-1 ${
                    range === item.id
                      ? "bg-[#4338CA] text-white font-semibold shadow-xs dark:bg-[#6366F1] dark:text-[#0B1120]"
                      : "text-fin-secondary hover:text-fin-primary"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={analyticsFetch.refresh}
              loading={analyticsFetch.loading}
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
          </div>
        }
      />

      {isFallback && (
        <AlertBanner
          tone="info"
          title="Showing recent activity preview"
          description="Summary calculated from your most recent payments and balance activity."
        />
      )}

      {/* KPI Metrics Row */}
      {analyticsFetch.loading && !payload ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : analyticsFetch.error ? (
        <AlertBanner
          tone="error"
          title="Unable to load analytics"
          description={analyticsFetch.error.message}
          action={
            <Button variant="secondary" size="sm" onClick={analyticsFetch.refresh}>
              <RefreshCw className="h-3.5 w-3.5" /> Try again
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label={`Total Sales (${range.toUpperCase()})`}
              icon={IndianRupee}
              tone="brand"
              value={formatMoney(kpis.succeededVolume, "INR")}
              sublabel={`${kpis.succeededCount} completed payment${kpis.succeededCount === 1 ? "" : "s"}`}
            />
            <StatCard
              label="Success Rate"
              icon={CheckCircle2}
              tone="success"
              value={`${kpis.successRate}%`}
              sublabel={`${kpis.succeededCount} of ${kpis.totalAttempts} attempts`}
            />
            <StatCard
              label="Average Payment"
              icon={TrendingUp}
              tone="brand"
              value={formatMoney(kpis.avgTicket, "INR")}
              sublabel="Average completed payment"
            />
            <StatCard
              label="Refund Rate"
              icon={RotateCcw}
              tone={kpis.refundRate > 10 ? "warning" : "neutral"}
              value={`${kpis.refundRate}%`}
              sublabel={`${formatMoney(kpis.totalRefunded, "INR")} refunded`}
            />
          </div>

          {/* Interactive Charts & Status Breakdown */}
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Revenue vs Refunds Interactive SVG Chart */}
            <Card className="min-w-0 lg:col-span-8">
              <CardHeader
                title="Sales vs. Refunds"
                description={`Daily payments received and refunds issued over the last ${days} days. Hover or tap any bar to inspect.`}
                action={
                  <div className="inline-flex rounded-lg border border-fin-border bg-fin-inset p-0.5 text-[11px]">
                    {[
                      { id: "all", label: "All" },
                      { id: "credits", label: "Payments" },
                      { id: "debits", label: "Refunds" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSeriesFilter(opt.id)}
                        className={`min-h-[36px] sm:min-h-0 rounded-md px-2.5 py-1 font-medium transition-colors ${
                          seriesFilter === opt.id
                            ? "bg-fin-card text-fin-primary shadow-xs"
                            : "text-fin-secondary hover:text-fin-primary"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                }
              />
              <CardBody className="space-y-4">
                {/* Interactive Inspector Strip */}
                {activePoint && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-fin-border bg-fin-inset px-3.5 py-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-fin-primary">
                        {formatShortDate(activePoint.date)}
                      </span>
                      <span className="text-fin-muted">
                        · {activePoint.count} ledger {activePoint.count === 1 ? "entry" : "entries"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 tabular-nums">
                      {seriesFilter !== "debits" && (
                        <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                          <span className="h-2 w-2 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                          +{formatMoney(activePoint.credits, "INR")}
                        </span>
                      )}
                      {seriesFilter !== "credits" && (
                        <span className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-semibold">
                          <span className="h-2 w-2 rounded-full bg-rose-500 dark:bg-rose-400" />
                          -{formatMoney(activePoint.debits, "INR")}
                        </span>
                      )}
                      {activePoint.fees > 0 && (
                        <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium">
                          <span className="h-2 w-2 rounded-full bg-amber-500 dark:bg-amber-400" />
                          Fee -{formatMoney(activePoint.fees, "INR")}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {hasChartActivity ? (
                  <div className="w-full overflow-x-auto">
                    <svg
                      viewBox="0 0 720 220"
                      className="h-52 w-full min-w-[260px] select-none"
                      role="img"
                      aria-label="Daily revenue and refunds bar chart"
                    >
                      {/* Subtle Purple Gradient for Credits */}
                      <defs>
                        <linearGradient id="finoraCreditBar" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#6366F1" />
                          <stop offset="100%" stopColor="#4338CA" />
                        </linearGradient>
                      </defs>
                      {/* Horizontal grid lines */}
                      {[0.25, 0.5, 0.75, 1].map((ratio) => {
                        const y = 185 - ratio * 155;
                        return (
                          <line
                            key={ratio}
                            x1="8"
                            x2="712"
                            y1={y}
                            y2={y}
                            stroke="var(--chart-grid, #e2e8f0)"
                            strokeDasharray="3 3"
                          />
                        );
                      })}
                      <line x1="8" x2="712" y1="185" y2="185" stroke="var(--chart-axis, #cbd5e1)" />

                      {timeline.map((pt, idx) => {
                        const slotW = 704 / timeline.length;
                        const xCenter = 8 + idx * slotW + slotW / 2;
                        const barW = Math.max(2, Math.min(14, slotW * 0.34));
                        const creditH = (pt.credits / maxVal) * 155;
                        const debitH = (pt.debits / maxVal) * 155;
                        const isActive =
                          activeIndex === idx ||
                          (activeIndex == null && idx === timeline.length - 1);

                        return (
                          <g
                            key={pt.date}
                            className="cursor-pointer"
                            onMouseEnter={() => setActiveIndex(idx)}
                            onClick={() => setActiveIndex(idx)}
                          >
                            <rect
                              x={8 + idx * slotW}
                              y={16}
                              width={slotW}
                              height={172}
                              fill={isActive ? "var(--chart-hover-band, rgba(67, 56, 202, 0.07))" : "transparent"}
                              rx="4"
                            />
                            {seriesFilter !== "debits" && pt.credits > 0 && (
                              <rect
                                x={
                                  seriesFilter === "all"
                                    ? xCenter - barW - 1
                                    : xCenter - barW / 2
                                }
                                y={185 - Math.max(3, creditH)}
                                width={barW}
                                height={Math.max(3, creditH)}
                                rx="2"
                                fill="url(#finoraCreditBar)"
                                opacity={isActive ? 1 : 0.85}
                              />
                            )}
                            {seriesFilter !== "credits" && pt.debits > 0 && (
                              <rect
                                x={
                                  seriesFilter === "all"
                                    ? xCenter + 1
                                    : xCenter - barW / 2
                                }
                                y={185 - Math.max(3, debitH)}
                                width={barW}
                                height={Math.max(3, debitH)}
                                rx="2"
                                fill={isActive ? "#fb7185" : "#f43f5e"}
                                opacity={isActive ? 1 : 0.82}
                              />
                            )}
                          </g>
                        );
                      })}

                      {/* Sparse X-axis labels */}
                      {timeline
                        .filter(
                          (_, i) =>
                            i === 0 ||
                            i === Math.floor(timeline.length / 2) ||
                            i === timeline.length - 1,
                        )
                        .map((pt) => {
                          const idx = timeline.findIndex((t) => t.date === pt.date);
                          const slotW = 704 / timeline.length;
                          const x = 8 + idx * slotW + slotW / 2;
                          const anchor =
                            idx === 0
                              ? "start"
                              : idx === timeline.length - 1
                                ? "end"
                                : "middle";
                          return (
                            <text
                              key={pt.date}
                              x={x}
                              y="206"
                              textAnchor={anchor}
                              fill="var(--chart-label, #64748b)"
                              fontSize="10"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {formatShortDate(pt.date)}
                            </text>
                          );
                        })}
                    </svg>
                  </div>
                ) : (
                  <EmptyState
                    icon={BarChart3}
                    title="No ledger activity in this range"
                    description="Complete a payment or issue a refund to see daily revenue and reversal bars."
                    action={
                      <Link
                        to="/payments"
                        className={buttonClassName({ variant: "primary", size: "sm" })}
                      >
                        <CreditCard className="h-3.5 w-3.5" /> Create payment
                      </Link>
                    }
                    className="py-10"
                  />
                )}
              </CardBody>
            </Card>

            {/* Payment Status Breakdown */}
            <Card className="min-w-0 lg:col-span-4">
              <CardHeader
                title="Status breakdown"
                description={`Distribution across ${kpis.totalAttempts} payment${kpis.totalAttempts === 1 ? "" : "s"}.`}
                action={
                  <Link
                    to="/payments"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#6366F1] hover:text-[#818CF8]"
                  >
                    Payments <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              />
              <CardBody className="space-y-4">
                {statusBreakdown.length > 0 ? (
                  statusBreakdown.map((item) => {
                    const st = statusStyle(PAYMENT_STATUS_STYLES, item.status);
                    const barColor = STATUS_BAR_COLORS[item.status] || "bg-zinc-500";
                    return (
                      <div key={item.status} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className={`chip ${st.className}`}>{st.label}</span>
                          <div className="text-right tabular-nums">
                            <span className="font-semibold text-fin-primary">{item.count}</span>
                            <span className="ml-1.5 text-fin-muted">({item.pct}%)</span>
                          </div>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-fin-inset">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                            style={{ width: `${Math.max(item.count > 0 ? 4 : 0, item.pct)}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-fin-muted tabular-nums">
                          Volume: {formatMoney(item.volume, "INR")}
                        </p>
                      </div>
                    );
                  })
                ) : (
                  <p className="py-8 text-center text-xs text-fin-muted">
                    No payments recorded in this period.
                  </p>
                )}
              </CardBody>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

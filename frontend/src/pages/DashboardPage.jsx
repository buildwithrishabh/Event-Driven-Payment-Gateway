import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  CreditCard,
  Landmark,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Settings,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { getBalance, getPayments, getSettlements } from "../lib/api.js";
import { formatMoney, shortId, timeAgo } from "../lib/format.js";
import { PAYMENT_STATUS_STYLES, statusStyle } from "../lib/constants.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useHealth } from "../hooks/useHealth.js";
import { useFetch } from "../hooks/useFetch.js";
import PageHeader from "../components/ui/PageHeader.jsx";
import StatCard from "../components/ui/StatCard.jsx";
import Button, { buttonClassName } from "../components/ui/Button.jsx";
import AlertBanner from "../components/ui/AlertBanner.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import { Card, CardBody, CardHeader } from "../components/ui/Card.jsx";
import { SkeletonCard } from "../components/ui/Skeleton.jsx";

export default function DashboardPage() {
  const { accessToken, isConnected, merchant } = useAuth();
  const balance = useFetch(() => getBalance(accessToken), [accessToken], { enabled: isConnected });
  const paymentsFetch = useFetch(
    () => getPayments(accessToken, { limit: 10 }),
    [accessToken],
    { enabled: isConnected },
  );
  const settlementsFetch = useFetch(
    () => getSettlements(accessToken, { page: 1, limit: 20 }),
    [accessToken],
    { enabled: isConnected },
  );
  const health = useHealth();
  const balanceData = balance.data?.balance || balance.data;
  const currency = balanceData?.currency || "INR";

  const payments = (paymentsFetch.data?.data || []).map((p) => ({
    ...p,
    paymentId: p.paymentId || p._id,
  }));
  const totalPayments = paymentsFetch.data?.pagination?.total ?? payments.length;
  const succeeded = payments.filter((payment) => payment.status === "SUCCEEDED").length;
  const recent = [...payments]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 5);
  const pendingSettlements = (settlementsFetch.data?.data || []).filter(
    (s) => s.status === "PENDING" || s.status === "PROCESSING",
  );
  const pendingSettlementAmount = pendingSettlements.reduce(
    (sum, s) => sum + (Number(s.amount) || 0),
    0,
  );
  const isKycVerified = merchant?.kycStatus === "VERIFIED";

  const handleSync = () => {
    balance.refresh();
    paymentsFetch.refresh();
    settlementsFetch.refresh();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description={`${merchant?.name ? `${merchant.name} · ` : ""}Your store balance, completed payments, and recent activity.`}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleSync}
              loading={balance.loading || paymentsFetch.loading}
              title="Refresh balance and payments"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            <Link
              to="/payments"
              className={buttonClassName({ variant: "primary", size: "md" })}
            >
              <Plus className="h-4 w-4" />
              Create payment
            </Link>
          </div>
        }
      />

      {/* KYC Status Banner */}
      {!isKycVerified && (
        <AlertBanner
          tone="warning"
          title={`KYC status: ${merchant?.kycStatus === "REJECTED" ? "Action required" : "Pending verification"}`}
          description="Add your settlement bank account details. Payouts unlock once KYC is verified."
          action={
            <Link
              to="/settings?tab=bank"
              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:underline dark:text-[#FBBF24]"
            >
              Bank &amp; KYC <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          }
        />
      )}

      {/* Top Metrics Row: Balanced 4-column grid */}
      {balance.loading && !balanceData ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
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
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Available balance"
            icon={Wallet}
            tone="brand"
            featured
            value={formatMoney(balanceData?.availableBalance ?? 0, currency)}
            sublabel="Net balance after fees, refunds & payouts"
          />
          <StatCard
            label="Total received"
            icon={TrendingUp}
            tone="success"
            value={formatMoney(balanceData?.totalCredits ?? 0, currency)}
            sublabel="All payments collected so far"
          />
          <StatCard
            label="Recent succeeded"
            icon={CreditCard}
            tone="success"
            value={`${succeeded} / ${payments.length}`}
            sublabel={`From latest ${payments.length} fetched (${totalPayments} total)`}
          />
          <StatCard
            label="Pending payouts"
            icon={Receipt}
            tone="neutral"
            value={formatMoney(pendingSettlementAmount, currency)}
            sublabel={`${pendingSettlements.length} pending in latest 20 payouts`}
          />
        </div>
      )}

      {/* Main Grid: Transactions & System Console */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Recent Transactions Card */}
        <Card className="flex flex-col">
          <CardHeader
            title="Recent payments"
            description="Latest customer payments and their current status."
            action={
              <Link
                to="/payments"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#8B3DFA] hover:text-[#7C2AE8] dark:text-[#A855F7] dark:hover:text-[#C084FC] transition-colors"
              >
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <CardBody className="flex-1 p-0">
            {recent.length ? (
              <>
                {/* Mobile Card List (320px - 767px) */}
                <div className="divide-y divide-fin-border md:hidden">
                  {recent.map((payment) => {
                    const status = statusStyle(PAYMENT_STATUS_STYLES, payment.status);
                    return (
                      <Link
                        key={payment.paymentId}
                        to={`/payments?id=${encodeURIComponent(payment.paymentId)}`}
                        className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-fin-navActive/50 active:bg-fin-navActive"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-medium text-[#8B3DFA] dark:text-[#A855F7]">
                              {shortId(payment.paymentId)}
                            </span>
                            <span className={`chip text-[11px] ${status.className}`}>
                              {status.label}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-xs text-fin-secondary">
                            {payment.customerEmail || "—"} · {timeAgo(payment.createdAt)}
                          </p>
                        </div>
                        <span className="shrink-0 text-sm font-semibold text-fin-primary tabular-nums">
                          {formatMoney(payment.amount, payment.currency)}
                        </span>
                      </Link>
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
                        <th className="px-5 py-3 text-right">Created</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-fin-border">
                      {recent.map((payment) => {
                        const status = statusStyle(PAYMENT_STATUS_STYLES, payment.status);
                        return (
                          <tr key={payment.paymentId} className="hover:bg-fin-navActive/40 transition-colors">
                            <td className="px-5 py-3.5">
                              <Link
                                className="font-mono text-xs font-medium text-[#8B3DFA] hover:text-[#7C2AE8] dark:text-[#A855F7] dark:hover:text-[#C084FC] hover:underline"
                                to={`/payments?id=${encodeURIComponent(payment.paymentId)}`}
                              >
                                {shortId(payment.paymentId)}
                              </Link>
                            </td>
                            <td className="max-w-[200px] truncate px-5 py-3.5 text-xs text-fin-secondary">
                              {payment.customerEmail || "—"}
                            </td>
                            <td className="whitespace-nowrap px-5 py-3.5 text-xs font-semibold text-fin-primary">
                              {formatMoney(payment.amount, payment.currency)}
                            </td>
                            <td className="px-5 py-3.5">
                              <span className={`chip ${status.className}`}>{status.label}</span>
                            </td>
                            <td className="whitespace-nowrap px-5 py-3.5 text-right text-xs text-fin-muted">
                              {timeAgo(payment.createdAt)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <EmptyState
                icon={Receipt}
                title="No payments yet"
                description="Create your first payment link to test checkout and see your balance update here."
                action={
                  <Link
                    to="/payments"
                    className={buttonClassName({ variant: "primary", size: "sm" })}
                  >
                    <Plus className="h-3.5 w-3.5" /> Create payment
                  </Link>
                }
                className="py-14"
              />
            )}
          </CardBody>
        </Card>

        {/* System & Developer Status Card */}
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="System status"
              icon={Activity}
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={health.refresh}
                  loading={health.loading}
                  aria-label="Refresh health"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </Button>
              }
            />
            <CardBody className="space-y-2.5 p-4 sm:p-5">
              <div className="flex items-center justify-between rounded-lg border border-fin-border/80 bg-fin-inset/50 px-3.5 py-2.5 text-xs">
                <span className="font-medium text-fin-secondary">Checkout &amp; payments</span>
                <StatusBadge loading={health.loading} ok={health.apiUp} />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-fin-border/80 bg-fin-inset/50 px-3.5 py-2.5 text-xs">
                <span className="font-medium text-fin-secondary">Payment updates &amp; alerts</span>
                <StatusBadge loading={health.loading} ok={health.redisUp} />
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Quick actions" />
            <CardBody className="divide-y divide-fin-border p-0">
              <Link
                to="/analytics"
                className="group flex items-center justify-between px-4 py-3 text-xs font-medium text-fin-secondary transition-colors hover:bg-fin-navActive/45 hover:text-fin-primary"
              >
                <div className="flex items-center gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-fin-border bg-fin-inset text-fin-muted transition-colors group-hover:border-[#8B3DFA]/25 group-hover:bg-fin-navActive group-hover:text-fin-accent dark:group-hover:border-[#A855F7]/30">
                    <TrendingUp className="h-3.5 w-3.5" />
                  </span>
                  <span>Sales &amp; Payment Analytics</span>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-fin-muted transition-transform group-hover:translate-x-0.5 group-hover:text-fin-primary" />
              </Link>
              <Link
                to="/refunds"
                className="group flex items-center justify-between px-4 py-3 text-xs font-medium text-fin-secondary transition-colors hover:bg-fin-navActive/45 hover:text-fin-primary"
              >
                <div className="flex items-center gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-fin-border bg-fin-inset text-fin-muted transition-colors group-hover:border-[#8B3DFA]/25 group-hover:bg-fin-navActive group-hover:text-fin-accent dark:group-hover:border-[#A855F7]/30">
                    <RotateCcw className="h-3.5 w-3.5" />
                  </span>
                  <span>Customer Refunds</span>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-fin-muted transition-transform group-hover:translate-x-0.5 group-hover:text-fin-primary" />
              </Link>
              <Link
                to="/settlements"
                className="group flex items-center justify-between px-4 py-3 text-xs font-medium text-fin-secondary transition-colors hover:bg-fin-navActive/45 hover:text-fin-primary"
              >
                <div className="flex items-center gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-fin-border bg-fin-inset text-fin-muted transition-colors group-hover:border-[#8B3DFA]/25 group-hover:bg-fin-navActive group-hover:text-fin-accent dark:group-hover:border-[#A855F7]/30">
                    <Landmark className="h-3.5 w-3.5" />
                  </span>
                  <span>Settlements &amp; Payouts</span>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-fin-muted transition-transform group-hover:translate-x-0.5 group-hover:text-fin-primary" />
              </Link>
              <Link
                to="/settings"
                className="group flex items-center justify-between px-4 py-3 text-xs font-medium text-fin-secondary transition-colors hover:bg-fin-navActive/45 hover:text-fin-primary"
              >
                <div className="flex items-center gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-fin-border bg-fin-inset text-fin-muted transition-colors group-hover:border-[#8B3DFA]/25 group-hover:bg-fin-navActive group-hover:text-fin-accent dark:group-hover:border-[#A855F7]/30">
                    <Settings className="h-3.5 w-3.5" />
                  </span>
                  <span>Account Settings</span>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-fin-muted transition-transform group-hover:translate-x-0.5 group-hover:text-fin-primary" />
              </Link>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ loading, ok }) {
  const label = loading ? "Checking" : ok ? "Operational" : "Unavailable";
  return (
    <span
      className={`chip ${
        loading
          ? "border-fin-border bg-fin-inset text-fin-secondary"
          : ok
            ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#10B981]"
            : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-[#FB7185]"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          loading
            ? "bg-fin-muted"
            : ok
              ? "bg-emerald-500 dark:bg-[#10B981]"
              : "bg-rose-500 dark:bg-[#FB7185]"
        }`}
      />
      {label}
    </span>
  );
}

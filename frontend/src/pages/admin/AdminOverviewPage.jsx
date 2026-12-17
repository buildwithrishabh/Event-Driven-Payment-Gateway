import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  IndianRupee,
  Landmark,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import { getAdminOverview } from "../../lib/adminApi.js";
import { formatMoney } from "../../lib/format.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useFetch } from "../../hooks/useFetch.js";
import PageHeader from "../../components/ui/PageHeader.jsx";
import StatCard from "../../components/ui/StatCard.jsx";
import Button from "../../components/ui/Button.jsx";
import AlertBanner from "../../components/ui/AlertBanner.jsx";
import { Card, CardBody, CardHeader } from "../../components/ui/Card.jsx";
import { SkeletonCard } from "../../components/ui/Skeleton.jsx";

function countFor(list = [], key) {
  return list.find((item) => item._id === key)?.count || 0;
}

function amountFor(list = [], key) {
  return list.find((item) => item._id === key)?.amount || 0;
}

export default function AdminOverviewPage() {
  const { accessToken, isAdmin } = useAuth();
  const overviewFetch = useFetch(
    () => getAdminOverview(accessToken),
    [accessToken],
    { enabled: isAdmin },
  );

  const data = overviewFetch.data;
  const pendingKyc = countFor(data?.merchantsByKyc, "PENDING");
  const verifiedMerchants = countFor(data?.merchantsByKyc, "VERIFIED");
  const suspendedMerchants = countFor(data?.merchantsByStatus, "SUSPENDED");
  const activeMerchants = countFor(data?.merchantsByStatus, "ACTIVE");
  const pendingSettlements = countFor(data?.settlementsByStatus, "PENDING");
  const pendingSettlementAmount = amountFor(data?.settlementsByStatus, "PENDING");

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Admin Overview"
        description="Platform-wide GMV, commission revenue, merchant KYC queues, and pending payouts."
        icon={ShieldCheck}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={overviewFetch.refresh}
            loading={overviewFetch.loading}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      {overviewFetch.loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : overviewFetch.error ? (
        <AlertBanner
          tone="error"
          title="Unable to load platform overview"
          description={overviewFetch.error.message}
          action={
            <Button variant="secondary" size="sm" onClick={overviewFetch.refresh}>
              <RefreshCw className="h-3.5 w-3.5" /> Try again
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Platform GMV"
              icon={TrendingUp}
              tone="brand"
              value={formatMoney(data?.gmv || 0, "INR")}
              sublabel={`${data?.paymentCount || 0} succeeded payment${data?.paymentCount === 1 ? "" : "s"}`}
            />
            <StatCard
              label="Platform Fee Revenue"
              icon={IndianRupee}
              tone="success"
              value={formatMoney(data?.platformFees || 0, "INR")}
              sublabel={`${data?.feeCount || 0} fee entries recorded`}
            />
            <StatCard
              label="Pending KYC"
              icon={Users}
              tone={pendingKyc > 0 ? "warning" : "neutral"}
              value={String(pendingKyc)}
              sublabel={`${verifiedMerchants} verified · ${activeMerchants} active · ${suspendedMerchants} suspended`}
            />
            <StatCard
              label="Pending Settlements"
              icon={Landmark}
              tone={pendingSettlements > 0 ? "warning" : "neutral"}
              value={String(pendingSettlements)}
              sublabel={`${formatMoney(pendingSettlementAmount, "INR")} awaiting approval`}
            />
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            <Card>
              <CardHeader
                title="Merchant KYC Queue"
                description="Verify or reject merchant bank accounts and manage status."
                icon={Users}
              />
              <CardBody className="flex items-center justify-between pt-4">
                <span className="text-xs text-fin-secondary tabular-nums">
                  {pendingKyc} pending review
                </span>
                <Link
                  to="/admin/merchants"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#4338CA] hover:text-[#3730A3] dark:text-[#6366F1] dark:hover:text-[#818CF8]"
                >
                  Open merchants <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Settlement Approvals"
                description="Approve payouts with UTR or fail with automatic ledger reversal."
                icon={Landmark}
              />
              <CardBody className="flex items-center justify-between pt-4">
                <span className="text-xs text-fin-secondary tabular-nums">
                  {pendingSettlements} pending payout{pendingSettlements === 1 ? "" : "s"}
                </span>
                <Link
                  to="/admin/settlements"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#4338CA] hover:text-[#3730A3] dark:text-[#6366F1] dark:hover:text-[#818CF8]"
                >
                  Open settlements <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Platform Operations"
                description="Monitor BullMQ queues, retry outbox events, and inspect audit logs."
                icon={Activity}
              />
              <CardBody className="flex items-center justify-between pt-4">
                <span className="text-xs text-fin-secondary">Live ops &amp; audit trail</span>
                <Link
                  to="/admin/ops"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#4338CA] hover:text-[#3730A3] dark:text-[#6366F1] dark:hover:text-[#818CF8]"
                >
                  Open ops console <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </CardBody>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

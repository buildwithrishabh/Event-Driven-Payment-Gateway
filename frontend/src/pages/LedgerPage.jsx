import { useState } from "react";
import { Link } from "react-router-dom";
import { BookText, RefreshCw, TrendingDown, TrendingUp, Wallet } from "lucide-react";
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
import { Card, CardBody, CardHeader } from "../components/ui/Card.jsx";
import { SkeletonCard, SkeletonRows } from "../components/ui/Skeleton.jsx";

export default function LedgerPage() {
  const { accessToken, isConnected } = useAuth();
  const [page, setPage] = useState(1);
  const balance = useFetch(() => getBalance(accessToken), [accessToken], { enabled: isConnected });
  const entriesFetch = useFetch(
    () => getLedgerEntries(accessToken, { page, limit: 20 }),
    [accessToken, page],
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

  const handleRefresh = () => {
    balance.refresh();
    entriesFetch.refresh();
  };

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Balance history"
        description="A permanent record of every rupee received from payments and deducted for refunds."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={handleRefresh}
            loading={balance.loading || entriesFetch.loading}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh ledger
          </Button>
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
            label="Money refunded"
            icon={TrendingDown}
            tone="neutral"
            value={formatMoney(balanceData?.totalDebits ?? 0, currency)}
            sublabel="Deducted for customer refunds"
          />
        </div>
      )}

      <Card>
        <CardHeader
          title="Balance activity"
          description="Every credit (payment) and debit (refund) recorded for your store."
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
        <CardBody className="p-0">
          {entriesFetch.loading && !entries.length ? (
            <div className="p-6">
              <SkeletonRows rows={6} />
            </div>
          ) : entries.length ? (
            <>
              {/* Mobile Card List (320px - 767px) */}
              <div className="divide-y divide-fin-border md:hidden">
                {entries.map((entry) => {
                  const isCredit = entry.type === "CREDIT";
                  const paymentObj =
                    typeof entry.paymentId === "object" && entry.paymentId !== null
                      ? entry.paymentId
                      : null;
                  const paymentRefId = paymentObj?._id || entry.paymentId;
                  const referenceLabel = shortId(paymentRefId || entry._id);
                  const description =
                    paymentObj?.customerEmail || entry.description || "Settlement";
                  const typeStyle = statusStyle(LEDGER_TYPE_STYLES, entry.type);

                  return (
                    <div key={entry._id} className="space-y-2.5 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {paymentRefId ? (
                              <Link
                                to={`/payments/${paymentRefId}`}
                                className="font-mono text-xs font-semibold text-[#2DD4BF] hover:text-[#5EEAD4] hover:underline"
                              >
                                {referenceLabel}
                              </Link>
                            ) : (
                              <span className="font-mono text-xs font-semibold text-fin-primary">
                                {referenceLabel}
                              </span>
                            )}
                            {paymentRefId && (
                              <CopyButton
                                value={String(paymentRefId)}
                                showLabel={false}
                                label="Copy payment ID"
                              />
                            )}
                          </div>
                          <p className="mt-1 truncate text-xs text-fin-secondary">{description}</p>
                        </div>
                        <span
                          className={`shrink-0 text-sm font-bold tabular-nums ${
                            isCredit ? "text-[#34D399]" : "text-[#FB7185]"
                          }`}
                        >
                          {isCredit ? "+" : "-"}
                          {formatMoney(entry.amount, entry.currency)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`chip ${typeStyle.className}`}>{typeStyle.label}</span>
                          {entry.category && (
                            <span
                              className={`chip ${statusStyle(LEDGER_CATEGORY_STYLES, entry.category).className}`}
                            >
                              {statusStyle(LEDGER_CATEGORY_STYLES, entry.category).label}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-fin-muted">
                          {formatDateTime(entry.createdAt)}
                        </span>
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
                      <th className="px-5 py-3">Reference</th>
                      <th className="px-5 py-3">Type</th>
                      <th className="px-5 py-3">Amount</th>
                      <th className="px-5 py-3">Recorded At</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-fin-border">
                    {entries.map((entry) => {
                      const isCredit = entry.type === "CREDIT";
                      const paymentObj =
                        typeof entry.paymentId === "object" && entry.paymentId !== null
                          ? entry.paymentId
                          : null;
                      const paymentRefId = paymentObj?._id || entry.paymentId;
                      const referenceLabel = shortId(paymentRefId || entry._id);
                      const description =
                        paymentObj?.customerEmail || entry.description || "Settlement";
                      const typeStyle = statusStyle(LEDGER_TYPE_STYLES, entry.type);

                      return (
                        <tr key={entry._id} className="hover:bg-fin-navActive/40 transition-colors">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-1.5">
                              {paymentRefId ? (
                                <Link
                                  to={`/payments/${paymentRefId}`}
                                  className="font-mono text-xs font-semibold text-[#2DD4BF] hover:text-[#5EEAD4] hover:underline"
                                >
                                  {referenceLabel}
                                </Link>
                              ) : (
                                <span className="font-mono text-xs font-semibold text-fin-primary">
                                  {referenceLabel}
                                </span>
                              )}
                              {paymentRefId && (
                                <CopyButton
                                  value={String(paymentRefId)}
                                  showLabel={false}
                                  label="Copy payment ID"
                                />
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-fin-secondary">{description}</p>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`chip ${typeStyle.className}`}>
                                {typeStyle.label}
                              </span>
                              {entry.category && (
                                <span
                                  className={`chip ${statusStyle(LEDGER_CATEGORY_STYLES, entry.category).className}`}
                                >
                                  {statusStyle(LEDGER_CATEGORY_STYLES, entry.category).label}
                                </span>
                              )}
                            </div>
                          </td>
                          <td
                            className={`whitespace-nowrap px-5 py-3.5 text-xs font-bold ${
                              isCredit ? "text-[#34D399]" : "text-[#FB7185]"
                            }`}
                          >
                            {isCredit ? "+" : "-"}
                            {formatMoney(entry.amount, entry.currency)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs text-fin-secondary">
                            {formatDateTime(entry.createdAt)}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            {paymentRefId ? (
                              <Link
                                to={`/payments/${paymentRefId}`}
                                className="text-xs font-semibold text-[#2DD4BF] hover:text-[#5EEAD4] hover:underline"
                              >
                                Details →
                              </Link>
                            ) : (
                              <span className="text-xs text-fin-muted">—</span>
                            )}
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
    </div>
  );
}

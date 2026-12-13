import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Landmark, RefreshCw, Wallet } from "lucide-react";
import { getBalance, getSettlements, requestSettlement } from "../lib/api.js";
import { SETTLEMENT_STATUS_STYLES, statusStyle } from "../lib/constants.js";
import { formatDateTime, formatMoney, shortId } from "../lib/format.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { useFetch } from "../hooks/useFetch.js";
import AlertBanner from "../components/ui/AlertBanner.jsx";
import Button from "../components/ui/Button.jsx";
import { Card, CardBody, CardHeader } from "../components/ui/Card.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import Input from "../components/ui/Input.jsx";
import PageHeader from "../components/ui/PageHeader.jsx";
import Pagination from "../components/ui/Pagination.jsx";
import { SkeletonRows } from "../components/ui/Skeleton.jsx";
import StatCard from "../components/ui/StatCard.jsx";

export default function SettlementsPage() {
  const { merchant, accessToken } = useAuth();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [amountRupees, setAmountRupees] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const balanceFn = useCallback(() => getBalance(accessToken), [accessToken]);
  const settlementsFn = useCallback(
    () => getSettlements(accessToken, { page, limit: 15 }),
    [accessToken, page],
  );

  const balanceFetch = useFetch(balanceFn, [accessToken], { enabled: Boolean(accessToken) });
  const settlementsFetch = useFetch(settlementsFn, [accessToken, page], {
    enabled: Boolean(accessToken),
  });

  const balance = balanceFetch.data?.data || balanceFetch.data || {};
  const availablePaise = balance.availableBalance || 0;
  const currency = balance.currency || "INR";

  const rows = settlementsFetch.data?.data?.data || settlementsFetch.data?.data || [];
  const pagination = settlementsFetch.data?.data?.pagination ||
    settlementsFetch.data?.pagination || {
      page: 1,
      totalPages: 1,
      total: rows.length,
    };

  const isKycVerified = merchant?.kycStatus === "VERIFIED";

  async function handleRequestSettlement(e) {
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

    setSubmitting(true);
    try {
      await requestSettlement(accessToken, amountPaise ? { amount: amountPaise } : {});
      setAmountRupees("");
      toast.success?.("Settlement requested! Funds are reserved in your ledger.");
      await Promise.all([balanceFetch.refresh(), settlementsFetch.refresh()]);
    } catch (err) {
      setFormError(err.message || "Settlement request failed.");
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
            variant="ghost"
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
        <AlertBanner tone="warning" title="KYC verification required for settlements">
          Complete your bank details and wait for KYC verification before requesting payouts.{" "}
          <Link to="/settings?tab=bank" className="underline font-medium">
            Manage Bank &amp; KYC →
          </Link>
        </AlertBanner>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Available to settle"
          value={formatMoney(availablePaise, currency)}
          icon={Wallet}
          hint="Net balance after fees, refunds & reserved payouts"
        />
        <StatCard
          label="Total payouts recorded"
          value={String(pagination.total || 0)}
          icon={Landmark}
          hint="All settlement requests for this merchant"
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
                placeholder={`Leave blank for full ${formatMoney(availablePaise, currency)}`}
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                disabled={!isKycVerified || availablePaise < 100}
              />
              {formError && <p className="text-xs text-[#FB7185]">{formError}</p>}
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
        <CardBody className="p-0">
          {settlementsFetch.loading && !rows.length ? (
            <div className="p-6">
              <SkeletonRows rows={5} />
            </div>
          ) : rows.length ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr>
                      <th className="px-5 py-3">Settlement ID</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Amount</th>
                      <th className="px-5 py-3">Payout Reference</th>
                      <th className="px-5 py-3">Requested At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-fin-border">
                    {rows.map((s) => {
                      const style = statusStyle(SETTLEMENT_STATUS_STYLES, s.status);
                      return (
                        <tr key={s._id} className="hover:bg-fin-navActive/40 transition-colors">
                          <td className="px-5 py-3.5 font-mono text-xs font-semibold text-fin-primary">
                            {shortId(s._id)}
                          </td>
                          <td className="px-5 py-3.5">
                            <span className={`chip ${style.className}`}>{style.label}</span>
                            {s.failureReason && (
                              <p className="mt-1 text-[11px] text-[#FB7185]">{s.failureReason}</p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs font-bold text-fin-primary tabular-nums">
                            {formatMoney(s.amount, s.currency)}
                          </td>
                          <td className="px-5 py-3.5 font-mono text-xs text-fin-secondary">
                            {s.processorPayoutId || "—"}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs text-fin-secondary">
                            {formatDateTime(s.createdAt)}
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
                onPageChange={setPage}
              />
            </>
          ) : (
            <EmptyState
              icon={Landmark}
              title="No settlements yet"
              description="Once you request a payout, its bank transfer status will appear here."
            />
          )}
        </CardBody>
      </Card>
    </div>
  );
}

import { useState } from "react";
import { Landmark, RefreshCw } from "lucide-react";
import {
  approveAdminSettlement,
  failAdminSettlement,
  getAdminSettlements,
} from "../../lib/adminApi.js";
import { SETTLEMENT_STATUS_STYLES, statusStyle } from "../../lib/constants.js";
import { formatDateTime, formatMoney, shortId } from "../../lib/format.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useFetch } from "../../hooks/useFetch.js";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Button from "../../components/ui/Button.jsx";
import AlertBanner from "../../components/ui/AlertBanner.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import Pagination from "../../components/ui/Pagination.jsx";
import CopyButton from "../../components/ui/CopyButton.jsx";
import Input from "../../components/ui/Input.jsx";
import ConfirmationModal from "../../components/ui/ConfirmationModal.jsx";
import { Card, CardBody, CardHeader } from "../../components/ui/Card.jsx";
import { SkeletonRows } from "../../components/ui/Skeleton.jsx";

const STATUS_TABS = [
  { id: "ALL", label: "All" },
  { id: "PENDING", label: "Pending" },
  { id: "PROCESSING", label: "Processing" },
  { id: "SUCCEEDED", label: "Succeeded" },
  { id: "FAILED", label: "Failed" },
];

export default function AdminSettlementsPage() {
  const { accessToken, isAdmin } = useAuth();
  const toast = useToast();

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState(null);
  const [modal, setModal] = useState(null); // { type: "approve"|"fail", settlement }
  const [utr, setUtr] = useState("");
  const [reason, setReason] = useState("");

  const settlementsFetch = useFetch(
    () =>
      getAdminSettlements(accessToken, {
        status: statusFilter === "ALL" ? undefined : statusFilter,
        page,
        limit: 20,
      }),
    [accessToken, statusFilter, page],
    { enabled: isAdmin },
  );

  const rows = settlementsFetch.data?.data || [];
  const pagination = settlementsFetch.data?.pagination || {
    page: 1,
    totalPages: 1,
    total: rows.length,
  };

  function closeModal() {
    setModal(null);
    setUtr("");
    setReason("");
  }

  async function handleConfirm() {
    if (!modal?.settlement) return;
    const { type, settlement } = modal;
    setBusyId(settlement._id);
    try {
      if (type === "approve") {
        await approveAdminSettlement(accessToken, settlement._id, {
          processorPayoutId: utr.trim() || undefined,
          reason: reason.trim() || undefined,
        });
        toast.success("Settlement approved", `Marked ${shortId(settlement._id)} as succeeded.`);
      } else {
        await failAdminSettlement(accessToken, settlement._id, {
          reason: reason.trim() || "Failed by admin",
        });
        toast.success(
          "Settlement failed & reversed",
          `Credited ${formatMoney(settlement.amount, settlement.currency)} back to merchant ledger.`,
        );
      }
      closeModal();
      settlementsFetch.refresh();
    } catch (err) {
      toast.error("Action failed", err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Settlement Approvals"
        description="Approve pending bank payouts with UTR references or fail them to automatically reverse merchant ledger balances."
        icon={Landmark}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={settlementsFetch.refresh}
            loading={settlementsFetch.loading}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      <Card>
        <CardHeader title="All settlements" description={`${pagination.total || 0} settlement(s)`} />

        <div className="flex flex-wrap items-center gap-1.5 border-b border-fin-border bg-fin-inset/40 px-4 py-3 sm:px-5">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.id);
                  setPage(1);
                }}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? "border-[#78947B]/50 bg-[#E6ECE6] text-[#193D30] dark:border-[#8DB69A]/50 dark:bg-[#1C2D33] dark:text-[#8DB69A]"
                    : "border-fin-border bg-fin-card text-fin-secondary hover:border-fin-borderBtn hover:text-fin-primary"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <CardBody className="p-0">
          {settlementsFetch.loading && !rows.length ? (
            <div className="p-6">
              <SkeletonRows rows={5} />
            </div>
          ) : settlementsFetch.error ? (
            <div className="p-5">
              <AlertBanner
                tone="error"
                title="Unable to load settlements"
                description={settlementsFetch.error.message}
              />
            </div>
          ) : rows.length ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-fin-border bg-fin-inset/40 text-[11px] font-semibold uppercase tracking-wider text-fin-muted">
                      <th className="px-5 py-3">Settlement</th>
                      <th className="px-5 py-3">Merchant</th>
                      <th className="px-5 py-3 text-right">Amount</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Payout Ref</th>
                      <th className="px-5 py-3">Requested</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-fin-border">
                    {rows.map((s) => {
                      const st = statusStyle(SETTLEMENT_STATUS_STYLES, s.status);
                      const canApprove = s.status === "PENDING";
                      const canFail = s.status === "PENDING" || s.status === "PROCESSING";
                      const isBusy = busyId === s._id;

                      return (
                        <tr key={s._id} className="hover:bg-fin-inset/60 transition-colors">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-semibold text-fin-primary">
                                {shortId(s._id)}
                              </span>
                              <CopyButton value={String(s._id)} showLabel={false} label="Copy ID" />
                            </div>
                          </td>
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-fin-primary">
                              {s.merchant?.name || "—"}
                            </p>
                            <p className="text-[11px] text-fin-muted">
                              {s.merchant?.bankAccount
                                ? `${s.merchant.bankAccount.ifsc} · ••••${s.merchant.bankAccount.accountNumberLast4}`
                                : s.merchant?.email || "—"}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-right font-bold text-fin-primary tabular-nums">
                            {formatMoney(s.amount, s.currency)}
                          </td>
                          <td className="px-5 py-3.5">
                            <span className={`chip ${st.className}`}>{st.label}</span>
                            {s.failureReason && (
                              <p className="mt-1 text-[11px] text-rose-600 dark:text-[#FB7185]">
                                {s.failureReason}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3.5 font-mono text-fin-secondary">
                            {s.processorPayoutId || <span className="text-fin-muted">—</span>}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-fin-muted">
                            {formatDateTime(s.createdAt)}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {canApprove && (
                                <Button
                                  size="sm"
                                  variant="success"
                                  disabled={isBusy}
                                  onClick={() => setModal({ type: "approve", settlement: s })}
                                >
                                  Approve
                                </Button>
                              )}
                              {canFail && (
                                <Button
                                  size="sm"
                                  variant="danger"
                                  disabled={isBusy}
                                  onClick={() => setModal({ type: "fail", settlement: s })}
                                >
                                  Fail &amp; Reverse
                                </Button>
                              )}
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
                loading={settlementsFetch.loading}
              />
            </>
          ) : (
            <EmptyState
              icon={Landmark}
              title="No settlements found"
              description="No settlement requests match this filter."
            />
          )}
        </CardBody>
      </Card>

      <ConfirmationModal
        isOpen={Boolean(modal)}
        onClose={closeModal}
        onConfirm={handleConfirm}
        title={modal?.type === "approve" ? "Approve settlement payout" : "Fail & reverse settlement"}
        description={
          modal?.type === "approve"
            ? `Confirm bank payout for ${formatMoney(modal?.settlement?.amount || 0, modal?.settlement?.currency || "INR")}.`
            : `This will mark the settlement FAILED and atomically credit ${formatMoney(modal?.settlement?.amount || 0, modal?.settlement?.currency || "INR")} back to the merchant ledger.`
        }
        confirmLabel={modal?.type === "approve" ? "Approve payout" : "Fail & Reverse"}
        variant={modal?.type === "approve" ? "primary" : "danger"}
        loading={Boolean(busyId)}
      >
        <div className="space-y-3">
          {modal?.type === "approve" && (
            <Input
              label="UTR / Payout Reference (optional)"
              placeholder="e.g. UTR1234567890"
              value={utr}
              onChange={(e) => setUtr(e.target.value)}
            />
          )}
          <Input
            label={modal?.type === "approve" ? "Admin note (optional)" : "Failure reason"}
            placeholder={
              modal?.type === "approve"
                ? "Verified NEFT/IMPS transfer"
                : "e.g. Beneficiary account rejected"
            }
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
      </ConfirmationModal>
    </div>
  );
}

import { useState } from "react";
import { Check, RefreshCw, Search, ShieldAlert, Users, X } from "lucide-react";
import {
  getAdminMerchants,
  updateAdminMerchantCommission,
  updateAdminMerchantKyc,
  updateAdminMerchantStatus,
} from "../../lib/adminApi.js";
import { KYC_STATUS_STYLES, MERCHANT_STATUS_STYLES, statusStyle } from "../../lib/constants.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useFetch } from "../../hooks/useFetch.js";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Button from "../../components/ui/Button.jsx";
import AlertBanner from "../../components/ui/AlertBanner.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import Pagination from "../../components/ui/Pagination.jsx";
import ConfirmationModal from "../../components/ui/ConfirmationModal.jsx";
import { Card, CardBody, CardHeader } from "../../components/ui/Card.jsx";
import { SkeletonRows } from "../../components/ui/Skeleton.jsx";

const FILTER_TABS = [
  { id: "ALL", label: "All", params: {} },
  { id: "KYC_PENDING", label: "Pending KYC", params: { kycStatus: "PENDING" } },
  { id: "KYC_VERIFIED", label: "Verified", params: { kycStatus: "VERIFIED" } },
  { id: "KYC_REJECTED", label: "Rejected", params: { kycStatus: "REJECTED" } },
  { id: "SUSPENDED", label: "Suspended", params: { status: "SUSPENDED" } },
];

export default function AdminMerchantsPage() {
  const { accessToken, isAdmin } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState(null);
  const [editingCommission, setEditingCommission] = useState(null); // { id, bps }
  const [confirmAction, setConfirmAction] = useState(null); // { merchant, type, value, label }

  const activeFilter = FILTER_TABS.find((t) => t.id === tab) || FILTER_TABS[0];

  const merchantsFetch = useFetch(
    () =>
      getAdminMerchants(accessToken, {
        ...activeFilter.params,
        q: search.trim() || undefined,
        page,
        limit: 20,
      }),
    [accessToken, tab, search, page],
    { enabled: isAdmin },
  );

  const merchants = merchantsFetch.data?.data || [];
  const pagination = merchantsFetch.data?.pagination || {
    page: 1,
    totalPages: 1,
    total: merchants.length,
  };

  async function runConfirmedAction() {
    if (!confirmAction) return;
    const { merchant, type, value } = confirmAction;
    setBusyId(merchant._id);
    try {
      if (type === "kyc") {
        await updateAdminMerchantKyc(accessToken, merchant._id, { kycStatus: value });
        toast.success("KYC updated", `${merchant.name} is now ${value}.`);
      } else if (type === "status") {
        await updateAdminMerchantStatus(accessToken, merchant._id, { status: value });
        toast.success("Status updated", `${merchant.name} is now ${value}.`);
      }
      setConfirmAction(null);
      merchantsFetch.refresh();
    } catch (err) {
      toast.error("Action failed", err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function saveCommission(merchant) {
    const bps = Number(editingCommission?.bps);
    if (!Number.isFinite(bps) || bps < 0 || bps > 5000) {
      toast.error("Invalid rate", "Commission must be between 0 and 5000 bps (0%–50%).");
      return;
    }
    setBusyId(merchant._id);
    try {
      await updateAdminMerchantCommission(accessToken, merchant._id, {
        commissionRateBps: Math.round(bps),
      });
      toast.success("Commission updated", `${merchant.name} set to ${Math.round(bps)} bps.`);
      setEditingCommission(null);
      merchantsFetch.refresh();
    } catch (err) {
      toast.error("Commission update failed", err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Merchants & KYC"
        description="Review merchant verification, adjust commission rates (bps), and suspend or reactivate accounts."
        icon={Users}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={merchantsFetch.refresh}
            loading={merchantsFetch.loading}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      <Card>
        <CardHeader title="All merchants" description={`${pagination.total || 0} merchant account(s)`} />

        {/* Filter Toolbar */}
        <div className="space-y-3 border-b border-fin-border bg-fin-inset/40 px-4 py-3.5 sm:px-5">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fin-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search merchant name or email…"
              aria-label="Search merchants"
              className="input h-9 min-h-0 pl-9 pr-8 text-xs"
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

          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_TABS.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setPage(1);
                  }}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? "border-[#A855F7]/50 bg-[#F0E7FF] text-[#8B3DFA] dark:border-[#A855F7]/50 dark:bg-[#302044] dark:text-[#A855F7]"
                      : "border-fin-border bg-fin-card text-fin-secondary hover:border-fin-borderBtn hover:text-fin-primary"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <CardBody className="p-0">
          {merchantsFetch.loading && !merchants.length ? (
            <div className="p-6">
              <SkeletonRows rows={5} />
            </div>
          ) : merchantsFetch.error ? (
            <div className="p-5">
              <AlertBanner
                tone="error"
                title="Unable to load merchants"
                description={merchantsFetch.error.message}
              />
            </div>
          ) : merchants.length ? (
            <>
              {/* Mobile Card List (320px - 767px) */}
              <div className="divide-y divide-fin-border md:hidden">
                {merchants.map((m) => {
                  const kyc = statusStyle(KYC_STATUS_STYLES, m.kycStatus || "PENDING");
                  const st = statusStyle(MERCHANT_STATUS_STYLES, m.status || "ACTIVE");
                  const isEditing = editingCommission?.id === m._id;
                  const isBusy = busyId === m._id;
                  const hasBankAccount = Boolean(
                    m.bankAccount?.accountNumberLast4 || m.bankAccount?.ifsc,
                  );

                  return (
                    <div key={m._id} className="space-y-3 p-4 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-fin-primary">{m.name}</p>
                          <p className="truncate text-[11px] text-fin-muted">{m.email}</p>
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-1">
                          <span className={`chip ${kyc.className}`}>{kyc.label}</span>
                          <span className={`chip ${st.className}`}>{st.label}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-fin-border bg-fin-inset/40 px-3 py-2 text-[11px]">
                        <div>
                          <span className="text-fin-muted">Bank: </span>
                          {hasBankAccount ? (
                            <span className="font-mono text-fin-primary">
                              {m.bankAccount.ifsc} · ••••{m.bankAccount.accountNumberLast4}
                            </span>
                          ) : (
                            <span className="font-medium text-amber-700 dark:text-[#FBBF24]">
                              Not added
                            </span>
                          )}
                        </div>
                        {isEditing ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min="0"
                              max="5000"
                              value={editingCommission.bps}
                              onChange={(e) =>
                                setEditingCommission({ id: m._id, bps: e.target.value })
                              }
                              className="input h-7 min-h-0 w-16 px-2 py-0 text-xs"
                            />
                            <Button
                              size="icon-sm"
                              variant="primary"
                              loading={isBusy}
                              onClick={() => saveCommission(m)}
                              aria-label="Save commission"
                            >
                              <Check className="h-3 w-3" />
                            </Button>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              onClick={() => setEditingCommission(null)}
                              aria-label="Cancel commission edit"
                            >
                              <X className="h-3 w-3" />
                            </Button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setEditingCommission({
                                id: m._id,
                                bps: m.commissionRateBps ?? 200,
                              })
                            }
                            className="font-mono font-medium text-[#8B3DFA] hover:underline dark:text-[#A855F7]"
                          >
                            {((m.commissionRateBps ?? 200) / 100).toFixed(2)}%
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {m.kycStatus !== "VERIFIED" && (
                          <Button
                            size="sm"
                            variant="success"
                            disabled={isBusy || !hasBankAccount}
                            title={
                              hasBankAccount
                                ? "Verify merchant KYC"
                                : "Merchant must add a bank account first"
                            }
                            onClick={() => {
                              if (!hasBankAccount) return;
                              setConfirmAction({
                                merchant: m,
                                type: "kyc",
                                value: "VERIFIED",
                                title: "Verify merchant KYC",
                                description: `Approve KYC for ${m.name}? Settlements will be unlocked.`,
                                confirmLabel: "Verify KYC",
                                variant: "primary",
                              });
                            }}
                          >
                            {hasBankAccount ? "Verify" : "Bank required"}
                          </Button>
                        )}
                        {m.kycStatus !== "REJECTED" && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={isBusy}
                            onClick={() =>
                              setConfirmAction({
                                merchant: m,
                                type: "kyc",
                                value: "REJECTED",
                                title: "Reject merchant KYC",
                                description: `Reject KYC for ${m.name}?`,
                                confirmLabel: "Reject KYC",
                                variant: "danger",
                              })
                            }
                          >
                            Reject
                          </Button>
                        )}
                        {m.status === "ACTIVE" ? (
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={isBusy}
                            onClick={() =>
                              setConfirmAction({
                                merchant: m,
                                type: "status",
                                value: "SUSPENDED",
                                title: "Suspend merchant",
                                description: `Suspend ${m.name}? Their API key cache will be invalidated immediately.`,
                                confirmLabel: "Suspend",
                                variant: "danger",
                              })
                            }
                          >
                            Suspend
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={isBusy}
                            onClick={() =>
                              setConfirmAction({
                                merchant: m,
                                type: "status",
                                value: "ACTIVE",
                                title: "Activate merchant",
                                description: `Reactivate ${m.name}?`,
                                confirmLabel: "Activate",
                                variant: "primary",
                              })
                            }
                          >
                            Activate
                          </Button>
                        )}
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
                      <th className="px-5 py-3">Merchant</th>
                      <th className="px-5 py-3">KYC</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Commission</th>
                      <th className="px-5 py-3">Bank Account</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-fin-border">
                    {merchants.map((m) => {
                      const kyc = statusStyle(KYC_STATUS_STYLES, m.kycStatus || "PENDING");
                      const st = statusStyle(MERCHANT_STATUS_STYLES, m.status || "ACTIVE");
                      const isEditing = editingCommission?.id === m._id;
                      const isBusy = busyId === m._id;
                      const hasBankAccount = Boolean(
                        m.bankAccount?.accountNumberLast4 || m.bankAccount?.ifsc,
                      );

                      return (
                        <tr key={m._id} className="hover:bg-fin-inset/60 transition-colors">
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-fin-primary">{m.name}</p>
                            <p className="text-[11px] text-fin-muted">{m.email}</p>
                          </td>
                          <td className="px-5 py-3.5">
                            <span className={`chip ${kyc.className}`}>{kyc.label}</span>
                          </td>
                          <td className="px-5 py-3.5">
                            <span className={`chip ${st.className}`}>{st.label}</span>
                          </td>
                          <td className="px-5 py-3.5 tabular-nums">
                            {isEditing ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min="0"
                                  max="5000"
                                  value={editingCommission.bps}
                                  onChange={(e) =>
                                    setEditingCommission({ id: m._id, bps: e.target.value })
                                  }
                                  className="input h-7 min-h-0 w-20 px-2 py-0 text-xs"
                                />
                                <Button
                                  size="icon-sm"
                                  variant="primary"
                                  loading={isBusy}
                                  onClick={() => saveCommission(m)}
                                  aria-label="Save commission"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="icon-sm"
                                  variant="ghost"
                                  onClick={() => setEditingCommission(null)}
                                  aria-label="Cancel commission edit"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingCommission({
                                    id: m._id,
                                    bps: m.commissionRateBps ?? 200,
                                  })
                                }
                                className="font-mono text-xs font-medium text-[#8B3DFA] hover:underline dark:text-[#A855F7]"
                              >
                                {((m.commissionRateBps ?? 200) / 100).toFixed(2)}% ({m.commissionRateBps ?? 200} bps)
                              </button>
                            )}
                          </td>
                          <td className="px-5 py-3.5">
                            {hasBankAccount ? (
                              <div className="text-[11px] text-fin-secondary">
                                <p className="font-mono text-fin-primary">
                                  ••••{m.bankAccount.accountNumberLast4}
                                </p>
                                <p className="text-fin-muted">{m.bankAccount.ifsc}</p>
                              </div>
                            ) : (
                              <span className="text-[11px] font-medium text-amber-700 dark:text-[#FBBF24]">
                                Not added
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {m.kycStatus !== "VERIFIED" && (
                                <Button
                                  size="sm"
                                  variant="success"
                                  disabled={isBusy || !hasBankAccount}
                                  title={
                                    hasBankAccount
                                      ? "Verify merchant KYC"
                                      : "Merchant must add a bank account before KYC verification"
                                  }
                                  onClick={() => {
                                    if (!hasBankAccount) return;
                                    setConfirmAction({
                                      merchant: m,
                                      type: "kyc",
                                      value: "VERIFIED",
                                      title: "Verify merchant KYC",
                                      description: `Approve KYC for ${m.name}? Settlements will be unlocked.`,
                                      confirmLabel: "Verify KYC",
                                      variant: "primary",
                                    });
                                  }}
                                >
                                  {hasBankAccount ? "Verify" : "Bank required"}
                                </Button>
                              )}
                              {m.kycStatus !== "REJECTED" && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setConfirmAction({
                                      merchant: m,
                                      type: "kyc",
                                      value: "REJECTED",
                                      title: "Reject merchant KYC",
                                      description: `Reject KYC for ${m.name}?`,
                                      confirmLabel: "Reject KYC",
                                      variant: "danger",
                                    })
                                  }
                                >
                                  Reject
                                </Button>
                              )}
                              {m.status === "ACTIVE" ? (
                                <Button
                                  size="sm"
                                  variant="danger"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setConfirmAction({
                                      merchant: m,
                                      type: "status",
                                      value: "SUSPENDED",
                                      title: "Suspend merchant",
                                      description: `Suspend ${m.name}? Their API key cache will be invalidated immediately.`,
                                      confirmLabel: "Suspend",
                                      variant: "danger",
                                    })
                                  }
                                >
                                  <ShieldAlert className="h-3 w-3" />
                                  Suspend
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setConfirmAction({
                                      merchant: m,
                                      type: "status",
                                      value: "ACTIVE",
                                      title: "Activate merchant",
                                      description: `Reactivate ${m.name}?`,
                                      confirmLabel: "Activate",
                                      variant: "primary",
                                    })
                                  }
                                >
                                  Activate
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
                loading={merchantsFetch.loading}
              />
            </>
          ) : (
            <EmptyState
              icon={Users}
              title="No matching merchants"
              description="Try adjusting your search or filter tab."
            />
          )}
        </CardBody>
      </Card>

      <ConfirmationModal
        isOpen={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={runConfirmedAction}
        title={confirmAction?.title || "Confirm action"}
        description={confirmAction?.description}
        confirmLabel={confirmAction?.confirmLabel || "Confirm"}
        variant={confirmAction?.variant || "danger"}
        loading={Boolean(busyId)}
      />
    </div>
  );
}

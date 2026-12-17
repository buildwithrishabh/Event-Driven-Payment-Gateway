import { useState } from "react";
import { Activity, RefreshCw, RotateCcw, ShieldCheck } from "lucide-react";
import {
  getAdminAuditLogs,
  getAdminOutbox,
  getAdminQueues,
  retryAdminOutboxEvent,
} from "../../lib/adminApi.js";
import { formatDateTime, shortId } from "../../lib/format.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useFetch } from "../../hooks/useFetch.js";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Button from "../../components/ui/Button.jsx";
import AlertBanner from "../../components/ui/AlertBanner.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import Pagination from "../../components/ui/Pagination.jsx";
import { Card, CardBody, CardHeader } from "../../components/ui/Card.jsx";
import { SkeletonRows } from "../../components/ui/Skeleton.jsx";

const OUTBOX_TABS = ["ALL", "PENDING", "FAILED", "PROCESSED"];

export default function AdminOpsPage() {
  const { accessToken, isAdmin } = useAuth();
  const toast = useToast();

  const [outboxStatus, setOutboxStatus] = useState("ALL");
  const [outboxPage, setOutboxPage] = useState(1);
  const [auditPage, setAuditPage] = useState(1);
  const [retryingId, setRetryingId] = useState(null);

  const queuesFetch = useFetch(() => getAdminQueues(accessToken), [accessToken], {
    enabled: isAdmin,
  });
  const outboxFetch = useFetch(
    () =>
      getAdminOutbox(accessToken, {
        status: outboxStatus === "ALL" ? undefined : outboxStatus,
        page: outboxPage,
        limit: 10,
      }),
    [accessToken, outboxStatus, outboxPage],
    { enabled: isAdmin },
  );
  const auditFetch = useFetch(
    () => getAdminAuditLogs(accessToken, { page: auditPage, limit: 10 }),
    [accessToken, auditPage],
    { enabled: isAdmin },
  );

  const queues = queuesFetch.data || {};
  const queueEntries = Object.entries(queues);
  const outboxRows = outboxFetch.data?.data || [];
  const outboxPagination = outboxFetch.data?.pagination || {
    page: 1,
    totalPages: 1,
    total: outboxRows.length,
  };
  const auditRows = auditFetch.data?.data || [];
  const auditPagination = auditFetch.data?.pagination || {
    page: 1,
    totalPages: 1,
    total: auditRows.length,
  };

  async function handleRetry(event) {
    setRetryingId(event._id);
    try {
      await retryAdminOutboxEvent(accessToken, event._id);
      toast.success("Outbox event queued", `Reset ${shortId(event._id)} to PENDING.`);
      outboxFetch.refresh();
      auditFetch.refresh();
    } catch (err) {
      toast.error("Retry failed", err.message);
    } finally {
      setRetryingId(null);
    }
  }

  function refreshAll() {
    queuesFetch.refresh();
    outboxFetch.refresh();
    auditFetch.refresh();
  }

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Platform Operations"
        description="Monitor BullMQ queue depths, retry failed outbox events, and review immutable admin audit logs."
        icon={Activity}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={refreshAll}
            loading={queuesFetch.loading || outboxFetch.loading || auditFetch.loading}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh all
          </Button>
        }
      />

      {/* BullMQ Queue Health */}
      <section aria-labelledby="queues-heading" className="space-y-3">
        <h2 id="queues-heading" className="text-xs font-semibold uppercase tracking-wider text-fin-muted">
          BullMQ Queue Depths
        </h2>
        {queuesFetch.error ? (
          <AlertBanner
            tone="error"
            title="Unable to load queue metrics"
            description={queuesFetch.error.message}
          />
        ) : (
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-5">
            {queueEntries.length > 0 ? (
              queueEntries.map(([name, counts]) => (
                <div key={name} className="stat-tile p-4">
                  <p className="text-xs font-semibold capitalize text-fin-primary">{name}</p>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] tabular-nums">
                    <div>
                      <span className="text-fin-muted">Waiting</span>
                      <p className="font-mono font-semibold text-fin-primary">{counts?.waiting ?? 0}</p>
                    </div>
                    <div>
                      <span className="text-fin-muted">Active</span>
                      <p className="font-mono font-semibold text-emerald-700 dark:text-[#10B981]">
                        {counts?.active ?? 0}
                      </p>
                    </div>
                    <div>
                      <span className="text-fin-muted">Delayed</span>
                      <p className="font-mono font-semibold text-amber-700 dark:text-[#FBBF24]">
                        {counts?.delayed ?? 0}
                      </p>
                    </div>
                    <div>
                      <span className="text-fin-muted">Failed</span>
                      <p className="font-mono font-semibold text-rose-600 dark:text-[#FB7185]">
                        {counts?.failed ?? 0}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="col-span-full rounded-xl border border-fin-border bg-fin-card p-4 text-xs text-fin-muted">
                Loading queue metrics…
              </div>
            )}
          </div>
        )}
      </section>

      {/* Outbox Events */}
      <Card>
        <CardHeader title="Outbox Events" description="Inspect and manually retry failed relay events." />
        <div className="flex flex-wrap items-center gap-1.5 border-b border-fin-border bg-fin-inset/40 px-4 py-3 sm:px-5">
          {OUTBOX_TABS.map((status) => {
            const active = outboxStatus === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setOutboxStatus(status);
                  setOutboxPage(1);
                }}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? "border-[#6366F1]/50 bg-[#EEF2FF] text-[#4338CA] dark:border-[#6366F1]/50 dark:bg-[#1E253B] dark:text-[#6366F1]"
                    : "border-fin-border bg-fin-card text-fin-secondary hover:border-fin-borderBtn hover:text-fin-primary"
                }`}
              >
                {status}
              </button>
            );
          })}
        </div>
        <CardBody className="p-0">
          {outboxFetch.loading && !outboxRows.length ? (
            <div className="p-5">
              <SkeletonRows rows={4} />
            </div>
          ) : outboxFetch.error ? (
            <div className="p-5">
              <AlertBanner
                tone="error"
                title="Unable to load outbox events"
                description={outboxFetch.error.message}
              />
            </div>
          ) : outboxRows.length ? (
            <>
              {/* Mobile Card List (320px - 767px) */}
              <div className="divide-y divide-fin-border md:hidden">
                {outboxRows.map((evt) => (
                  <div key={evt._id} className="space-y-2.5 p-4 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-mono font-semibold text-fin-primary">
                          {evt.eventType || evt.type || "—"}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-fin-muted">
                          {shortId(evt._id)} · {evt.attempts ?? 0} attempt{evt.attempts === 1 ? "" : "s"}
                        </p>
                      </div>
                      <span
                        className={`chip shrink-0 ${
                          evt.status === "PROCESSED"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#10B981]"
                            : evt.status === "FAILED"
                              ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-[#FB7185]"
                              : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-[#FBBF24]"
                        }`}
                      >
                        {evt.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-fin-muted">
                        {formatDateTime(evt.createdAt)}
                      </span>
                      {evt.status === "FAILED" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={retryingId === evt._id}
                          onClick={() => handleRetry(evt)}
                        >
                          <RotateCcw className="h-3 w-3" />
                          Retry
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table (768px+) */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-fin-border bg-fin-inset/40 text-[11px] font-semibold uppercase tracking-wider text-fin-muted">
                      <th className="px-5 py-3">Event ID</th>
                      <th className="px-5 py-3">Type</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Attempts</th>
                      <th className="px-5 py-3">Created</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-fin-border">
                    {outboxRows.map((evt) => (
                      <tr key={evt._id} className="hover:bg-fin-inset/60 transition-colors">
                        <td className="px-5 py-3 font-mono text-fin-primary">{shortId(evt._id)}</td>
                        <td className="px-5 py-3 font-mono text-fin-secondary">
                          {evt.eventType || evt.type || "—"}
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={`chip ${
                              evt.status === "PROCESSED"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#10B981]"
                                : evt.status === "FAILED"
                                  ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-[#FB7185]"
                                  : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-[#FBBF24]"
                            }`}
                          >
                            {evt.status}
                          </span>
                        </td>
                        <td className="px-5 py-3 tabular-nums text-fin-secondary">
                          {evt.attempts ?? 0}
                        </td>
                        <td className="px-5 py-3 text-fin-muted whitespace-nowrap">
                          {formatDateTime(evt.createdAt)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {evt.status === "FAILED" && (
                            <Button
                              size="sm"
                              variant="secondary"
                              loading={retryingId === evt._id}
                              onClick={() => handleRetry(evt)}
                            >
                              <RotateCcw className="h-3 w-3" />
                              Retry
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={outboxPagination.page}
                totalPages={outboxPagination.totalPages}
                total={outboxPagination.total}
                onPageChange={setOutboxPage}
                loading={outboxFetch.loading}
              />
            </>
          ) : (
            <EmptyState
              icon={Activity}
              title="No outbox events"
              description="No outbox records match the selected status."
              className="py-10"
            />
          )}
        </CardBody>
      </Card>

      {/* Immutable Audit Log */}
      <Card>
        <CardHeader
          title="Admin Audit Log"
          description="Append-only trail of every operator mutation."
          icon={ShieldCheck}
        />
        <CardBody className="p-0">
          {auditFetch.loading && !auditRows.length ? (
            <div className="p-5">
              <SkeletonRows rows={4} />
            </div>
          ) : auditFetch.error ? (
            <div className="p-5">
              <AlertBanner
                tone="error"
                title="Unable to load audit logs"
                description={auditFetch.error.message}
              />
            </div>
          ) : auditRows.length ? (
            <>
              <div className="divide-y divide-fin-border">
                {auditRows.map((log) => (
                  <div
                    key={log._id}
                    className="flex flex-col gap-1.5 px-5 py-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-fin-primary">
                          {log.action}
                        </span>
                        <span className="chip chip-neutral text-[10px]">
                          {log.targetType} · {shortId(log.targetId)}
                        </span>
                      </div>
                      <p className="text-[11px] text-fin-secondary">
                        by <span className="font-medium text-fin-primary">{log.actorEmail}</span>
                        {log.reason ? ` — ${log.reason}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-fin-muted whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
              <Pagination
                page={auditPagination.page}
                totalPages={auditPagination.totalPages}
                total={auditPagination.total}
                onPageChange={setAuditPage}
                loading={auditFetch.loading}
              />
            </>
          ) : (
            <EmptyState
              icon={ShieldCheck}
              title="No audit log entries yet"
              description="Operator actions such as KYC updates, suspensions, and settlement approvals will appear here."
              className="py-10"
            />
          )}
        </CardBody>
      </Card>
    </div>
  );
}

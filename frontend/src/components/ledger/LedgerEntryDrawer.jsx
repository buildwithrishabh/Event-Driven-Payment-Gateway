import { useEffect } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  Layers,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  LEDGER_CATEGORY_STYLES,
  LEDGER_TYPE_STYLES,
  PAYMENT_STATUS_STYLES,
  statusStyle,
} from "../../lib/constants.js";
import { formatDateTime, formatMoney, shortId } from "../../lib/format.js";
import { buttonClassName } from "../ui/Button.jsx";
import CopyButton from "../ui/CopyButton.jsx";
import { InfoRow } from "../ui/InfoRow.jsx";

function getPaymentRefId(entry) {
  if (!entry) return null;
  if (typeof entry.paymentId === "object" && entry.paymentId !== null) {
    return entry.paymentId._id || null;
  }
  return entry.paymentId || null;
}

export default function LedgerEntryDrawer({
  entry,
  allEntries = [],
  resolveCategory,
  getDescription,
  onSelectEntry,
  onClose,
}) {
  useEffect(() => {
    if (!entry) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [entry, onClose]);

  if (!entry) return null;

  const isCredit = entry.type === "CREDIT";
  const category = resolveCategory(entry);
  const paymentObj =
    typeof entry.paymentId === "object" && entry.paymentId !== null
      ? entry.paymentId
      : null;
  const paymentRefId = getPaymentRefId(entry);
  const description = getDescription(entry, category, paymentObj);

  const typeStyle = statusStyle(LEDGER_TYPE_STYLES, entry.type);
  const categoryStyle = statusStyle(LEDGER_CATEGORY_STYLES, category);
  const paymentStatusStyle = paymentObj?.status
    ? statusStyle(PAYMENT_STATUS_STYLES, paymentObj.status)
    : null;

  // Sibling ledger entries linked to the same payment (e.g., payment credit + platform fee + refunds)
  const relatedEntries = paymentRefId
    ? allEntries.filter(
        (item) =>
          item._id !== entry._id &&
          String(getPaymentRefId(item) || "") === String(paymentRefId),
      )
    : [];

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ledger-drawer-title"
    >
      {/* Subtle backdrop so underlying dashboard remains visible */}
      <button
        type="button"
        aria-label="Close transaction drawer"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/25 backdrop-blur-[1px] transition-opacity dark:bg-black/45"
      />

      {/* Drawer Panel — full-screen on mobile, elevated right sheet on desktop */}
      <aside className="relative z-10 flex h-[100dvh] max-h-[100dvh] w-full flex-col border-l border-fin-border bg-fin-card shadow-2xl sm:max-w-[460px]">
        {/* Fixed Header */}
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-fin-border bg-fin-chrome px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${
                isCredit
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#34D399]"
                  : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-[#FB7185]"
              }`}
            >
              {isCredit ? (
                <ArrowDownLeft className="h-4 w-4" />
              ) : (
                <ArrowUpRight className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0">
              <h2
                id="ledger-drawer-title"
                className="truncate text-[15px] font-semibold tracking-tight text-fin-primary"
              >
                Ledger Entry Details
              </h2>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span className="text-[11px] text-fin-muted">Entry ID</span>
                <code className="truncate font-mono text-[11px] font-medium text-fin-secondary">
                  {shortId(entry._id)}
                </code>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="grid h-10 w-10 sm:h-9 sm:w-9 shrink-0 place-items-center rounded-lg border border-transparent text-fin-muted transition-colors hover:border-fin-border hover:bg-fin-inset hover:text-fin-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Independently Scrollable Content Area */}
        <div className="flex-1 space-y-6 overflow-y-auto bg-fin-canvas/60 px-5 py-5 dark:bg-fin-canvas/40">
          {/* Section 1: Ledger Impact */}
          <section aria-label="Ledger impact" className="rounded-xl border border-fin-border bg-fin-card p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-fin-muted">
                Ledger Impact
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#34D399]">
                <CheckCircle2 className="h-3 w-3" />
                Posted
              </span>
            </div>

            <p
              className={`mt-2.5 text-3xl font-bold tracking-tight tabular-nums ${
                isCredit
                  ? "text-emerald-700 dark:text-[#34D399]"
                  : "text-rose-600 dark:text-[#FB7185]"
              }`}
            >
              {isCredit ? "+" : "-"}
              {formatMoney(entry.amount, entry.currency)}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-fin-secondary">{description}</p>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-fin-border pt-3.5">
              <span className={`chip ${typeStyle.className}`}>{typeStyle.label}</span>
              <span className={`chip ${categoryStyle.className}`}>{categoryStyle.label}</span>
              <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-fin-muted">
                <ShieldCheck className="h-3.5 w-3.5" />
                Immutable
              </span>
            </div>
          </section>

          {/* Section 2: Identifiers & References */}
          <section aria-label="Entry references">
            <h3 className="mb-2 px-0.5 text-[11px] font-semibold uppercase tracking-wider text-fin-muted">
              Breakdown
            </h3>
            <div className="rounded-xl border border-fin-border bg-fin-card px-4 shadow-xs">
              <dl className="divide-y divide-fin-border">
                <InfoRow label="Ledger Entry ID">
                  <div className="flex items-center justify-end gap-1.5">
                    <span className="rounded-md bg-fin-inset px-2 py-0.5 font-mono text-[11px] font-medium text-fin-primary border border-fin-border">
                      {shortId(entry._id)}
                    </span>
                    <CopyButton
                      value={String(entry._id)}
                      showLabel={false}
                      label="Copy ledger entry ID"
                    />
                  </div>
                </InfoRow>

                {paymentRefId && (
                  <InfoRow label="Payment Reference">
                    <div className="flex items-center justify-end gap-1.5">
                      <Link
                        to={`/payments/${encodeURIComponent(paymentRefId)}`}
                        onClick={onClose}
                        className="rounded-md border border-[#6366F1]/35 bg-[#EEF2FF] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#4338CA] hover:bg-[#C7D2FE] transition-colors dark:border-[#6366F1]/30 dark:bg-indigo-500/10 dark:text-[#818CF8] dark:hover:bg-indigo-500/20"
                      >
                        {shortId(paymentRefId)}
                      </Link>
                      <CopyButton
                        value={String(paymentRefId)}
                        showLabel={false}
                        label="Copy payment reference"
                      />
                    </div>
                  </InfoRow>
                )}

                {entry.refundId && (
                  <InfoRow label="Refund Reference">
                    <div className="flex items-center justify-end gap-1.5">
                      <span className="rounded-md bg-fin-inset px-2 py-0.5 font-mono text-[11px] font-medium text-fin-primary border border-fin-border">
                        {shortId(entry.refundId)}
                      </span>
                      <CopyButton
                        value={String(entry.refundId)}
                        showLabel={false}
                        label="Copy refund reference"
                      />
                    </div>
                  </InfoRow>
                )}

                {entry.settlementId && (
                  <InfoRow label="Settlement Reference">
                    <div className="flex items-center justify-end gap-1.5">
                      <span className="rounded-md bg-fin-inset px-2 py-0.5 font-mono text-[11px] font-medium text-fin-primary border border-fin-border">
                        {shortId(entry.settlementId)}
                      </span>
                      <CopyButton
                        value={String(entry.settlementId)}
                        showLabel={false}
                        label="Copy settlement reference"
                      />
                    </div>
                  </InfoRow>
                )}

                {paymentObj?.customerEmail && (
                  <InfoRow label="Customer Email" value={paymentObj.customerEmail} />
                )}

                {paymentStatusStyle && (
                  <InfoRow label="Payment Status">
                    <span className={`chip ${paymentStatusStyle.className}`}>
                      {paymentStatusStyle.label}
                    </span>
                  </InfoRow>
                )}

                <InfoRow label="Currency" value={entry.currency || "INR"} mono />
                <InfoRow label="Recorded At" value={formatDateTime(entry.createdAt)} />
              </dl>
            </div>
          </section>

          {/* Section 3: Related Entries */}
          <section aria-label="Related entries">
            <div className="mb-2 flex items-center justify-between px-0.5">
              <div className="flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-fin-muted" />
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-fin-muted">
                  Related Entries
                </h3>
              </div>
              <span className="rounded-full border border-fin-border bg-fin-card px-2 py-0.5 font-mono text-[10px] font-medium text-fin-muted tabular-nums">
                {relatedEntries.length}
              </span>
            </div>

            {relatedEntries.length > 0 ? (
              <div className="space-y-2">
                {relatedEntries.map((rel) => {
                  const relIsCredit = rel.type === "CREDIT";
                  const relCategory = resolveCategory(rel);
                  const relCategoryStyle = statusStyle(
                    LEDGER_CATEGORY_STYLES,
                    relCategory,
                  );
                  const relPaymentObj =
                    typeof rel.paymentId === "object" && rel.paymentId !== null
                      ? rel.paymentId
                      : null;

                  return (
                    <button
                      key={rel._id}
                      type="button"
                      onClick={() => onSelectEntry(rel)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-fin-border bg-fin-card p-3.5 text-left shadow-xs transition-colors hover:border-fin-borderBtn hover:bg-fin-inset/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4338CA]/30"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`chip ${relCategoryStyle.className}`}>
                            {relCategoryStyle.label}
                          </span>
                          <span className="font-mono text-[11px] text-fin-muted">
                            {shortId(rel._id)}
                          </span>
                        </div>
                        <p className="mt-1.5 truncate text-xs text-fin-secondary">
                          {getDescription(rel, relCategory, relPaymentObj)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-bold tabular-nums ${
                          relIsCredit
                            ? "text-emerald-700 dark:text-[#10B981]"
                            : "text-rose-600 dark:text-[#FB7185]"
                        }`}
                      >
                        {relIsCredit ? "+" : "-"}
                        {formatMoney(rel.amount, rel.currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-fin-border bg-fin-card px-4 py-4 text-center text-xs text-fin-muted">
                No other linked entries found on this page.
              </div>
            )}
          </section>
        </div>

        {/* Fixed Footer */}
        <footer className="flex shrink-0 items-center justify-between gap-2.5 border-t border-fin-border bg-fin-chrome px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onClose}
            className={buttonClassName({ variant: "secondary", size: "sm" })}
          >
            Close
          </button>
          {paymentRefId ? (
            <Link
              to={`/payments/${encodeURIComponent(paymentRefId)}`}
              onClick={onClose}
              className={buttonClassName({ variant: "primary", size: "sm" })}
            >
              View payment
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          ) : entry.settlementId ? (
            <Link
              to="/settlements"
              onClick={onClose}
              className={buttonClassName({ variant: "primary", size: "sm" })}
            >
              View settlements
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </footer>
      </aside>
    </div>,
    document.body,
  );
}

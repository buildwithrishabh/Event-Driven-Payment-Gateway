import { useEffect } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  Layers,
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

  // Find sibling ledger entries linked to the same payment (e.g., payment credit + platform fee + refunds)
  const relatedEntries = paymentRefId
    ? allEntries.filter(
        (item) =>
          item._id !== entry._id &&
          String(getPaymentRefId(item) || "") === String(paymentRefId),
      )
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Ledger entry details"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close transaction drawer"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/50 dark:bg-black/60 backdrop-blur-[2px] transition-opacity"
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-fin-border bg-fin-chrome shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-fin-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-md border ${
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
                <h2 className="truncate text-sm font-semibold text-fin-primary">
                  Transaction details
                </h2>
                <p className="font-mono text-[11px] text-fin-muted">
                  Entry {shortId(entry._id)}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-transparent text-fin-muted transition-colors hover:border-fin-border hover:bg-fin-card hover:text-fin-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* Amount Hero */}
          <div className="rounded-xl border border-fin-border bg-fin-card p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium uppercase tracking-wider text-fin-muted">
                Ledger impact
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#34D399]">
                <CheckCircle2 className="h-3 w-3" />
                Posted
              </span>
            </div>
            <p
              className={`mt-2 text-2xl font-bold tracking-tight tabular-nums ${
                isCredit ? "text-emerald-700 dark:text-[#34D399]" : "text-rose-600 dark:text-[#FB7185]"
              }`}
            >
              {isCredit ? "+" : "-"}
              {formatMoney(entry.amount, entry.currency)}
            </p>
            <p className="mt-1 text-xs text-fin-secondary">{description}</p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className={`chip ${typeStyle.className}`}>{typeStyle.label}</span>
              <span className={`chip ${categoryStyle.className}`}>
                {categoryStyle.label}
              </span>
            </div>
          </div>

          {/* Complete Entry Metadata */}
          <section aria-label="Entry metadata">
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-fin-muted">
              Breakdown
            </h3>
            <div className="rounded-xl border border-fin-border bg-fin-card px-4">
              <dl className="divide-y divide-fin-border">
                <InfoRow label="Ledger Entry ID">
                  <div className="flex items-center justify-end gap-1.5">
                    <span className="font-mono text-xs text-fin-primary">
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
                      <span className="font-mono text-xs text-[#0D9488] dark:text-[#2DD4BF]">
                        {shortId(paymentRefId)}
                      </span>
                      <CopyButton
                        value={String(paymentRefId)}
                        showLabel={false}
                        label="Copy payment ID"
                      />
                    </div>
                  </InfoRow>
                )}

                {entry.refundId && (
                  <InfoRow label="Refund Reference">
                    <div className="flex items-center justify-end gap-1.5">
                      <span className="font-mono text-xs text-fin-primary">
                        {shortId(entry.refundId)}
                      </span>
                      <CopyButton
                        value={String(entry.refundId)}
                        showLabel={false}
                        label="Copy refund ID"
                      />
                    </div>
                  </InfoRow>
                )}

                {entry.settlementId && (
                  <InfoRow label="Settlement Reference">
                    <div className="flex items-center justify-end gap-1.5">
                      <span className="font-mono text-xs text-fin-primary">
                        {shortId(entry.settlementId)}
                      </span>
                      <CopyButton
                        value={String(entry.settlementId)}
                        showLabel={false}
                        label="Copy settlement ID"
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

                <InfoRow label="Currency" value={entry.currency || "INR"} />
                <InfoRow label="Recorded At" value={formatDateTime(entry.createdAt)} />
              </dl>
            </div>
          </section>

          {/* Related Ledger Entries */}
          <section aria-label="Related entries">
            <div className="mb-2 flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-fin-muted" />
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-fin-muted">
                Related entries ({relatedEntries.length})
              </h3>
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
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-fin-border bg-fin-card p-3.5 text-left transition-colors hover:border-fin-borderBtn hover:bg-fin-navActive/40"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className={`chip ${relCategoryStyle.className}`}>
                            {relCategoryStyle.label}
                          </span>
                          <span className="font-mono text-[11px] text-fin-muted">
                            {shortId(rel._id)}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs text-fin-secondary">
                          {getDescription(rel, relCategory, relPaymentObj)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-bold tabular-nums ${
                          relIsCredit ? "text-emerald-700 dark:text-[#34D399]" : "text-rose-600 dark:text-[#FB7185]"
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
              <div className="rounded-xl border border-dashed border-fin-border bg-fin-inset/40 px-4 py-3 text-xs text-fin-muted">
                No other linked entries found on this page.
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-fin-border bg-fin-card/50 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className={buttonClassName({ variant: "secondary", size: "sm" })}
          >
            Close
          </button>
          {paymentRefId && (
            <Link
              to={`/payments/${paymentRefId}`}
              className={buttonClassName({ variant: "primary", size: "sm" })}
            >
              View payment
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </aside>
    </div>
  );
}

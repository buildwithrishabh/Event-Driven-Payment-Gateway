/**
 * Definition-list row for key/value detail panels.
 * `mono` renders the value in a monospace font (ids, hashes, keys).
 */
export function InfoRow({ label, value, mono = false, className = "", children }) {
  return (
    <div
      className={`flex flex-col gap-1 border-b border-fin-border py-3 last:border-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4 ${className}`}
    >
      <dt className="text-[11px] font-semibold uppercase tracking-[0.05em] text-fin-muted">
        {label}
      </dt>
      <dd
        className={`min-w-0 break-words text-sm text-fin-primary tabular-nums sm:text-right ${
          mono ? "font-mono text-xs text-fin-primary" : "font-medium"
        }`}
      >
        {children ?? value ?? "—"}
      </dd>
    </div>
  );
}

export default InfoRow;

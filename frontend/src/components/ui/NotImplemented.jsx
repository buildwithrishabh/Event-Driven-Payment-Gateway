import { Construction, Clock3 } from "lucide-react";

const METHOD_STYLES = {
  GET: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/20",
  POST: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20",
  PATCH: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20",
  DELETE: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20",
};

/**
 * A calm empty state for areas that are not yet available.
 * Shows the proposed endpoint (method + path) and why the screen needs it.
 */
export default function NotImplemented({
  variant = "panel",
  endpoint,
  title,
  note,
  className = "",
}) {
  if (variant === "inline") {
    return (
      <div
        className={`flex flex-wrap items-center gap-2 rounded-lg border border-fin-border bg-fin-inset px-4 py-3 ${className}`}
      >
        <Clock3 className="h-4 w-4 shrink-0 text-fin-muted" />
        <p className="text-xs font-medium text-fin-primary">Coming soon</p>
        {endpoint && (
          <code className="font-mono text-[11px] text-fin-secondary">
            {endpoint.method} {endpoint.path}
          </code>
        )}
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col items-center rounded-xl border border-dashed border-fin-border bg-fin-inset px-6 py-9 text-center ${className}`}
    >
      <span className="mb-3.5 grid h-11 w-11 place-items-center rounded-xl border border-fin-border bg-fin-card text-[#3B82F6]">
        <Construction className="h-5 w-5" />
      </span>
      <h3 className="text-sm font-semibold text-fin-primary">
        {title || "Not implemented yet"}
      </h3>
      {endpoint && (
        <div className="mt-2.5 flex items-center gap-2">
          <span
            className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
              METHOD_STYLES[endpoint.method] ||
              "border-fin-border bg-fin-card text-fin-secondary"
            }`}
          >
            {endpoint.method}
          </span>
          <code className="font-mono text-xs text-fin-secondary">{endpoint.path}</code>
        </div>
      )}
      {(note || endpoint?.purpose) && (
        <p className="mt-3 max-w-md text-xs leading-relaxed text-fin-muted">
          {note || endpoint.purpose}
        </p>
      )}
    </div>
  );
}

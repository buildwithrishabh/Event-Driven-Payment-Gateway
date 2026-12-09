import { ArrowDownRight, ArrowUpRight } from "lucide-react";

/**
 * Compact metric tile. Accepts a real `value`, or renders custom children.
 * Optional `trend` renders a coloured delta pill.
 */
export default function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = "brand",
  trend,
  children,
}) {
  const trendUp = trend != null && trend >= 0;

  return (
    <div className="stat-tile">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-fin-secondary">{label}</p>
        {Icon && (
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-fin-navActive text-fin-secondary border border-fin-border">
            <Icon className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      <div className="mt-2">
        {children || (
          <>
            <div className="flex items-baseline gap-2.5">
              <p className="text-2xl font-semibold tracking-tight text-fin-primary tabular-nums">{value}</p>
              {trend != null && (
                <span
                  className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-medium border tabular-nums ${
                    trendUp
                      ? "bg-emerald-500/10 text-[#34D399] border-emerald-500/25"
                      : "bg-rose-500/10 text-[#FB7185] border-rose-500/25"
                  }`}
                >
                  {trendUp ? (
                    <ArrowUpRight className="h-3 w-3" />
                  ) : (
                    <ArrowDownRight className="h-3 w-3" />
                  )}
                  {Math.abs(trend)}%
                </span>
              )}
            </div>
            {sublabel && <p className="mt-1 text-xs text-fin-muted">{sublabel}</p>}
          </>
        )}
      </div>
    </div>
  );
}

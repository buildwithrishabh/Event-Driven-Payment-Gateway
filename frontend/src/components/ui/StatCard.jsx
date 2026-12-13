import { ArrowDownRight, ArrowUpRight } from "lucide-react";

const TONE_ICON_STYLES = {
  brand: "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-500/10 dark:text-[#2DD4BF] dark:border-teal-500/20",
  success: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-[#34D399] dark:border-emerald-500/20",
  warning: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-[#FBBF24] dark:border-amber-500/20",
  danger: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-[#FB7185] dark:border-rose-500/20",
  neutral: "bg-fin-inset text-fin-secondary border-fin-border",
};

/**
 * Compact metric tile. Accepts a real `value`, or renders custom children.
 * Optional `trend` renders a coloured delta pill.
 */
export default function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = "neutral",
  trend,
  children,
}) {
  const trendUp = trend != null && trend >= 0;
  const iconTone = TONE_ICON_STYLES[tone] || TONE_ICON_STYLES.neutral;

  return (
    <div className="stat-tile">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-fin-secondary">{label}</p>
        {Icon && (
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border ${iconTone}`}>
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <div className="mt-2.5">
        {children || (
          <>
            <div className="flex items-baseline gap-2.5">
              <p className="text-2xl font-semibold tracking-tight text-fin-primary tabular-nums">
                {value}
              </p>
              {trend != null && (
                <span
                  className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-medium border tabular-nums ${
                    trendUp
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-[#34D399] dark:border-emerald-500/25"
                      : "border-rose-200 bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-[#FB7185] dark:border-rose-500/25"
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

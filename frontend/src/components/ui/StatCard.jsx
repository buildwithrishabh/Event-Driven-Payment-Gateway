import { ArrowDownRight, ArrowUpRight } from "lucide-react";

const TONE_ICON_STYLES = {
  brand: "bg-[#EEF2FF] text-[#4338CA] border-[#4338CA]/20 dark:bg-[#1E253B] dark:text-[#818CF8] dark:border-[#6366F1]/30",
  success: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-[#10B981] dark:border-emerald-500/25",
  warning: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/12 dark:text-[#F59E0B] dark:border-amber-500/30",
  danger: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-[#F87171] dark:border-rose-500/25",
  neutral: "bg-fin-inset text-fin-secondary border-fin-border",
};

/**
 * Compact metric tile. Accepts a real `value`, or renders custom children.
 * Optional `trend` renders a coloured delta pill.
 * Optional `featured` applies the selective Finora purple gradient surface.
 */
export default function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = "neutral",
  trend,
  featured = false,
  children,
}) {
  const trendUp = trend != null && trend >= 0;
  const iconTone = featured
    ? "bg-white/15 text-white border-white/25"
    : TONE_ICON_STYLES[tone] || TONE_ICON_STYLES.neutral;

  return (
    <div
      className={
        featured
          ? "relative overflow-hidden rounded-xl border border-[#4338CA]/75 bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#312E81] p-5 text-white shadow-[0_10px_28px_-8px_rgba(30,27,75,0.45)] tabular-nums"
          : "stat-tile"
      }
    >
      {featured && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-indigo-400/15 blur-xl"
        />
      )}
      <div className="relative flex items-center justify-between gap-3">
        <p className={`text-xs font-medium ${featured ? "text-indigo-200" : "text-fin-secondary"}`}>
          {label}
        </p>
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
              <p
                className={`text-xl sm:text-2xl font-semibold tracking-tight tabular-nums ${
                  featured ? "text-white" : "text-fin-primary"
                }`}
              >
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
            {sublabel && (
              <p className={`mt-1 text-xs ${featured ? "text-indigo-200/80" : "text-fin-muted"}`}>
                {sublabel}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

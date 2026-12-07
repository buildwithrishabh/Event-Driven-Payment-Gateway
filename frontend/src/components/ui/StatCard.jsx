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
  const tones = {
    brand: "bg-[#1A1C21] text-[#A1A1AA] border border-[#26282E]",
    success: "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20",
    warning: "bg-amber-500/10 text-amber-400 border border-amber-500/20",
    danger: "bg-rose-500/10 text-rose-400 border border-rose-500/20",
    neutral: "bg-[#1A1C21] text-[#A1A1AA] border border-[#26282E]",
  };

  const trendUp = trend != null && trend >= 0;

  return (
    <div className="stat-tile">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-[#8E8E93]">{label}</p>
        {Icon && (
          <span
            className={`grid h-7 w-7 shrink-0 place-items-center rounded-md ${
              tones[tone] || tones.neutral
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      <div className="mt-2">
        {children || (
          <>
            <div className="flex items-baseline gap-2.5">
              <p className="text-xl font-semibold tracking-tight text-[#FAFAFA] tabular-nums sm:text-2xl">{value}</p>
              {trend != null && (
                <span
                  className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-medium border ${
                    trendUp
                      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                      : "bg-rose-500/10 text-rose-400 border-rose-500/20"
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
            {sublabel && <p className="mt-1 text-xs text-[#8E8E93]">{sublabel}</p>}
          </>
        )}
      </div>
    </div>
  );
}

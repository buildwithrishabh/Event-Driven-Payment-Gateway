const TONES = {
  neutral: "border-fin-border bg-fin-inset text-fin-secondary",
  brand: "border-[#3B82F6]/35 bg-[#EFF6FF] text-[#2563EB] dark:border-[#3B82F6]/30 dark:bg-[#3B82F6]/15 dark:text-[#60A5FA]",
  solid: "border-transparent bg-[#2563EB] text-[#FFFFFF] dark:bg-[#3B82F6] dark:text-[#0B1120] font-semibold shadow-xs",
  success: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#34D399]",
  warning: "border-[#D97706]/40 bg-[#FFFBEB] text-[#B45309] dark:border-[#F59E0B]/30 dark:bg-[#F59E0B]/12 dark:text-[#FCD34D]",
  danger: "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-[#FB7185]",
  purple: "border-purple-200 bg-purple-50 text-purple-800 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300",
  sky: "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-sky-300",
};

/**
 * Small pill used for statuses and tags. Pass `tone` for a preset colour, or a
 * raw `className` from the status-style maps in lib/constants.js.
 */
export function Badge({ children, tone = "neutral", className = "", dot = false }) {
  const toneClass = TONES[tone] || TONES.neutral;
  return (
    <span className={`chip ${className || toneClass}`}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />}
      {children}
    </span>
  );
}

export default Badge;

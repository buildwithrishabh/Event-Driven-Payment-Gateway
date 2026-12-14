const TONES = {
  neutral: "border-fin-border bg-fin-inset text-fin-secondary",
  brand: "border-[#8B3DFA]/25 bg-[#F0E7FF] text-[#6D28D9] dark:border-[#A855F7]/35 dark:bg-[#302044] dark:text-[#D8B4FE]",
  solid: "border-transparent bg-gradient-to-r from-[#8B3DFA] to-[#A855F7] text-white font-semibold shadow-xs",
  success: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#34D399]",
  warning: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/12 dark:text-[#FCD34D]",
  danger: "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-[#F87171]",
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

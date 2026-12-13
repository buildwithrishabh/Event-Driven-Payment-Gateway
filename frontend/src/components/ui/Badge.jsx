const TONES = {
  neutral: "border-fin-border bg-fin-inset text-fin-secondary",
  brand: "border-[#78947B]/35 bg-[#E6ECE6] text-[#193D30] dark:border-[#8DB69A]/30 dark:bg-[#8DB69A]/15 dark:text-[#A7BBA6]",
  solid: "border-transparent bg-[#193D30] text-[#F4F1E8] dark:bg-[#8DB69A] dark:text-[#101713] font-semibold shadow-xs",
  success: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#78C796]",
  warning: "border-[#B89A62]/40 bg-[#F8F3E6] text-[#7D6130] dark:border-[#C9AB73]/30 dark:bg-[#C9AB73]/12 dark:text-[#DFC48E]",
  danger: "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-[#F0929D]",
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

const TONES = {
  neutral: "border-fin-border bg-fin-inset text-fin-secondary",
  brand: "border-teal-400/25 bg-teal-400/10 text-[#5EEAD4]",
  solid: "border-transparent bg-[#2DD4BF] text-[#0D171C] font-semibold shadow-xs",
  success: "border-emerald-500/25 bg-emerald-500/10 text-[#34D399]",
  warning: "border-amber-500/25 bg-amber-500/10 text-[#FBBF24]",
  danger: "border-rose-500/25 bg-rose-500/10 text-[#FB7185]",
  purple: "border-purple-500/25 bg-purple-500/10 text-purple-300",
  sky: "border-sky-500/25 bg-sky-500/10 text-sky-300",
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

import { forwardRef } from "react";
import { Loader2 } from "lucide-react";

const VARIANTS = {
  primary:
    "bg-[#FAFAFA] text-[#09090B] hover:bg-[#E4E4E7] active:bg-[#D4D4D8] border border-white/80 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.9)]",
  accent:
    "bg-[#2563EB] text-white hover:bg-[#1D4ED8] active:bg-[#1E40AF] border border-blue-400/25 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.18)]",
  secondary:
    "bg-[#111114] text-[#E4E4E7] border border-white/[0.08] hover:border-white/[0.15] hover:bg-[#18181B] hover:text-[#FFFFFF] active:bg-[#0D0D10] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]",
  subtle:
    "bg-[#16161A] text-[#D4D4D8] hover:bg-[#1C1C21] hover:text-[#FFFFFF] border border-white/[0.07]",
  danger:
    "bg-[#241417] text-[#F87171] border border-[#3E1D22] hover:bg-[#2E181D] hover:border-[#52242B] active:bg-[#381B21]",
  success:
    "bg-emerald-600 text-white border border-emerald-500/40 hover:bg-emerald-500 active:bg-emerald-700 shadow-xs",
  ghost:
    "bg-transparent text-[#A1A1AA] hover:bg-white/[0.05] hover:text-[#FAFAFA] border border-transparent",
  link: "bg-transparent text-[#60A5FA] underline-offset-4 hover:text-[#93C5FD] hover:underline p-0 h-auto border-transparent",
};

const SIZES = {
  sm: "min-h-[40px] sm:min-h-0 sm:h-8 px-3 sm:px-2.5 text-xs gap-1.5 rounded-lg",
  md: "min-h-[44px] sm:min-h-0 sm:h-9 px-3.5 text-xs gap-2 rounded-lg",
  lg: "h-11 sm:h-10 px-4 text-sm gap-2 rounded-lg",
  xl: "h-12 sm:h-11 px-5 text-sm gap-2.5 rounded-lg",
  icon: "h-11 w-11 sm:h-9 sm:w-9 p-0 rounded-lg",
  "icon-sm": "h-10 w-10 sm:h-8 sm:w-8 p-0 rounded-lg",
};

const BASE =
  "inline-flex items-center justify-center font-medium transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 disabled:opacity-45 disabled:pointer-events-none disabled:cursor-not-allowed whitespace-nowrap select-none";

/**
 * Shared class builder so `<Link>` elements can match `<Button>` styling.
 */
export function buttonClassName({ variant = "primary", size = "md", className = "" } = {}) {
  return `${BASE} ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`;
}

const Button = forwardRef(function Button(
  {
    children,
    variant = "primary",
    size = "md",
    loading = false,
    disabled = false,
    className = "",
    type = "button",
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading ? "true" : undefined}
      className={buttonClassName({ variant, size, className })}
      {...props}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
});

export default Button;

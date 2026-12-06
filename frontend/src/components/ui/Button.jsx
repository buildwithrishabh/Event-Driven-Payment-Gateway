import { forwardRef } from "react";
import { Loader2 } from "lucide-react";

const VARIANTS = {
  primary:
    "bg-indigo-600 text-white hover:bg-indigo-500 active:bg-indigo-700 border border-indigo-500/40 shadow-xs",
  secondary:
    "bg-[#16171A] text-[#E4E4E7] border border-[#26282E] hover:border-[#363942] hover:bg-[#1C1E23] hover:text-[#FFFFFF] active:bg-[#131416]",
  subtle:
    "bg-[#191A1E] text-[#D4D4D8] hover:bg-[#202227] hover:text-[#FFFFFF] border border-[#26282E]",
  danger:
    "bg-[#241417] text-[#F87171] border border-[#3E1D22] hover:bg-[#2E181D] hover:border-[#52242B] active:bg-[#381B21]",
  success:
    "bg-emerald-600 text-white border border-emerald-500/40 hover:bg-emerald-500 active:bg-emerald-700 shadow-xs",
  ghost:
    "bg-transparent text-[#8E8E93] hover:bg-[#18191D] hover:text-[#F4F4F5] border border-transparent",
  link: "bg-transparent text-indigo-400 underline-offset-4 hover:text-indigo-300 hover:underline p-0 h-auto border-transparent",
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
  "inline-flex items-center justify-center font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:opacity-45 disabled:pointer-events-none disabled:cursor-not-allowed whitespace-nowrap select-none";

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

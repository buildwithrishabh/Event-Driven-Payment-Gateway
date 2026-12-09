import { forwardRef } from "react";
import { Loader2 } from "lucide-react";

const VARIANTS = {
  primary:
    "bg-[#2DD4BF] text-[#0D171C] font-semibold hover:bg-[#14B8A6] active:bg-[#0D9488] border border-[#5EEAD4]/80 shadow-[inset_0_1px_0_0_rgba(94,234,212,0.5)]",
  secondary:
    "bg-[#1C2D33] text-[#D1D5DB] border border-[#34474D] hover:bg-[#26383D] hover:text-[#E5E7EB] active:bg-[#142127]",
  subtle:
    "bg-[#0D171C] text-[#D1D5DB] hover:bg-[#1C2D33] hover:text-[#E5E7EB] border border-[#26383D]",
  danger:
    "bg-rose-500/10 text-[#FB7185] border border-rose-500/25 hover:bg-rose-500/15 hover:border-rose-500/40",
  success:
    "bg-emerald-500/15 text-[#34D399] border border-emerald-500/25 hover:bg-emerald-500/20",
  ghost:
    "bg-transparent text-[#A3B3B8] hover:bg-[#1C2D33] hover:text-[#E5E7EB] border border-transparent",
  link: "bg-transparent text-[#2DD4BF] underline-offset-4 hover:text-[#5EEAD4] hover:underline p-0 h-auto border-transparent",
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
  "inline-flex items-center justify-center font-medium transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/25 disabled:opacity-45 disabled:pointer-events-none disabled:cursor-not-allowed whitespace-nowrap select-none";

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

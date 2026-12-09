import { forwardRef } from "react";
import { Loader2 } from "lucide-react";

const VARIANTS = {
  primary:
    "bg-[#2563EB] text-white hover:bg-[#1D4ED8] active:bg-[#1E40AF] border border-[#3B82F6]/60 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.2)]",
  secondary:
    "bg-[#161F30] text-[#E2E8F0] border border-[#26334D] hover:bg-[#1E293B] hover:border-[#334155] hover:text-[#F8FAFC] active:bg-[#0F172A]",
  subtle:
    "bg-[#0B101B] text-[#E2E8F0] hover:bg-[#162033] hover:text-[#F8FAFC] border border-[#1E293B]",
  danger:
    "bg-rose-500/10 text-[#FB7185] border border-rose-500/25 hover:bg-rose-500/15 hover:border-rose-500/40",
  success:
    "bg-emerald-500/15 text-[#34D399] border border-emerald-500/25 hover:bg-emerald-500/20",
  ghost:
    "bg-transparent text-[#94A3B8] hover:bg-[#162033] hover:text-[#F8FAFC] border border-transparent",
  link: "bg-transparent text-[#3B82F6] underline-offset-4 hover:text-[#60A5FA] hover:underline p-0 h-auto border-transparent",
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

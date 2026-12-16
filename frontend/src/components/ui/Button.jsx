import { forwardRef } from "react";
import { Loader2 } from "lucide-react";

const VARIANTS = {
  primary:
    "bg-gradient-to-r from-[#4338CA] to-[#4F46E5] text-white font-semibold hover:from-[#3730A3] hover:to-[#4338CA] active:from-[#312E81] active:to-[#3730A3] border border-[#4338CA] shadow-xs dark:border-[#6366F1]/70",
  secondary:
    "bg-fin-card text-fin-primary border border-fin-borderBtn hover:bg-fin-inset active:bg-fin-inset/80 shadow-xs",
  subtle:
    "bg-fin-inset text-fin-primary hover:bg-fin-navActive border border-fin-border",
  danger:
    "bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 hover:border-rose-300 dark:bg-rose-500/10 dark:text-[#FB7185] dark:border-rose-500/25 dark:hover:bg-rose-500/15 dark:hover:border-rose-500/40",
  success:
    "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-[#10B981] dark:border-emerald-500/25 dark:hover:bg-emerald-500/20",
  ghost:
    "bg-transparent text-fin-secondary hover:bg-fin-inset hover:text-fin-primary border border-transparent",
  link:
    "bg-transparent text-[#4338CA] dark:text-[#818CF8] underline-offset-4 hover:underline p-0 h-auto border-transparent",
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
  "inline-flex cursor-pointer items-center justify-center font-medium transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4338CA]/30 dark:focus-visible:ring-[#6366F1]/35 disabled:bg-[#F1F5F9] disabled:text-[#94A3B8] disabled:border-[#E2E8F0] disabled:shadow-none disabled:pointer-events-none disabled:cursor-not-allowed disabled:active:scale-100 dark:disabled:bg-fin-inset dark:disabled:text-fin-muted dark:disabled:border-fin-border dark:disabled:opacity-50 whitespace-nowrap select-none";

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

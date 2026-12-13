import { forwardRef } from "react";
import { Loader2 } from "lucide-react";

const VARIANTS = {
  primary:
    "bg-[#0D9488] text-white font-semibold hover:bg-[#0F766E] active:bg-[#115E59] border border-[#0D9488] shadow-xs dark:bg-[#2DD4BF] dark:text-[#0D171C] dark:border-[#5EEAD4]/80 dark:hover:bg-[#14B8A6] dark:active:bg-[#0D9488]",
  secondary:
    "bg-fin-card text-fin-primary border border-fin-borderBtn hover:bg-fin-inset active:bg-fin-inset/80 shadow-xs",
  subtle:
    "bg-fin-inset text-fin-primary hover:bg-fin-navActive border border-fin-border",
  danger:
    "bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 hover:border-rose-300 dark:bg-rose-500/10 dark:text-[#FB7185] dark:border-rose-500/25 dark:hover:bg-rose-500/15 dark:hover:border-rose-500/40",
  success:
    "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-[#34D399] dark:border-emerald-500/25 dark:hover:bg-emerald-500/20",
  ghost:
    "bg-transparent text-fin-secondary hover:bg-fin-inset hover:text-fin-primary border border-transparent",
  link:
    "bg-transparent text-[#0D9488] dark:text-[#2DD4BF] underline-offset-4 hover:underline p-0 h-auto border-transparent",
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
  "inline-flex items-center justify-center font-medium transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/30 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:shadow-none disabled:pointer-events-none disabled:cursor-not-allowed dark:disabled:bg-fin-inset dark:disabled:text-fin-muted dark:disabled:border-fin-border dark:disabled:opacity-50 whitespace-nowrap select-none";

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

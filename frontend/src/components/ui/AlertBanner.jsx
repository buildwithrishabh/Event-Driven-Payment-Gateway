import { AlertCircle, CheckCircle2, Info, AlertTriangle } from "lucide-react";

const TONES = {
  error: {
    container:
      "border-rose-200 bg-rose-50 dark:border-rose-500/25 dark:bg-rose-500/[0.08]",
    icon: AlertCircle,
    iconColor: "text-rose-600 dark:text-[#FB7185]",
    titleColor: "text-rose-900 dark:text-fin-primary",
    descColor: "text-rose-700 dark:text-rose-200/85",
  },
  warning: {
    container:
      "border-amber-200 bg-amber-50 dark:border-amber-500/25 dark:bg-amber-500/[0.08]",
    icon: AlertTriangle,
    iconColor: "text-amber-600 dark:text-[#FBBF24]",
    titleColor: "text-amber-900 dark:text-fin-primary",
    descColor: "text-amber-800 dark:text-amber-200/85",
  },
  success: {
    container:
      "border-emerald-200 bg-emerald-50 dark:border-emerald-500/25 dark:bg-emerald-500/[0.08]",
    icon: CheckCircle2,
    iconColor: "text-emerald-600 dark:text-[#34D399]",
    titleColor: "text-emerald-900 dark:text-fin-primary",
    descColor: "text-emerald-800 dark:text-emerald-200/85",
  },
  info: {
    container:
      "border-[#3B82F6]/35 bg-[#EFF6FF]/70 dark:border-[#3B82F6]/25 dark:bg-[#3B82F6]/[0.08]",
    icon: Info,
    iconColor: "text-[#2563EB] dark:text-[#3B82F6]",
    titleColor: "text-[#2563EB] dark:text-fin-primary",
    descColor: "text-[#059669] dark:text-fin-secondary",
  },
};

/**
 * Restrained inline status banner for errors, warnings, receipts, and notices.
 */
export default function AlertBanner({
  tone = "info",
  title,
  description,
  action,
  children,
  className = "",
}) {
  const cfg = TONES[tone] || TONES.info;
  const Icon = cfg.icon;

  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3.5 ${cfg.container} ${className}`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${cfg.iconColor}`} aria-hidden="true" />
        <div className="min-w-0">
          {title && <p className={`text-sm font-semibold ${cfg.titleColor}`}>{title}</p>}
          {description && (
            <p className={`mt-0.5 text-xs leading-relaxed ${cfg.descColor}`}>{description}</p>
          )}
          {children}
        </div>
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

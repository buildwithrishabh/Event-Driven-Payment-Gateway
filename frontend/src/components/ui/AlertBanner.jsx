import { AlertCircle, CheckCircle2, Info, AlertTriangle } from "lucide-react";

const TONES = {
  error: {
    container: "border-rose-500/25 bg-rose-500/[0.07]",
    icon: AlertCircle,
    iconColor: "text-rose-400",
    titleColor: "text-[#F4F4F5]",
    descColor: "text-rose-300/90",
  },
  warning: {
    container: "border-amber-500/25 bg-amber-500/[0.07]",
    icon: AlertTriangle,
    iconColor: "text-amber-400",
    titleColor: "text-[#F4F4F5]",
    descColor: "text-amber-300/90",
  },
  success: {
    container: "border-emerald-500/25 bg-emerald-500/[0.08]",
    icon: CheckCircle2,
    iconColor: "text-emerald-400",
    titleColor: "text-[#F4F4F5]",
    descColor: "text-emerald-300/90",
  },
  info: {
    container: "border-indigo-500/25 bg-indigo-500/[0.07]",
    icon: Info,
    iconColor: "text-indigo-400",
    titleColor: "text-[#F4F4F5]",
    descColor: "text-[#A1A1AA]",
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
      className={`flex flex-wrap items-center justify-between gap-3 rounded-[0.625rem] border px-4 py-3.5 ${cfg.container} ${className}`}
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

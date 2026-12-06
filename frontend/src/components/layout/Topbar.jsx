import { Menu, Search } from "lucide-react";
import Button from "../ui/Button.jsx";
import { useHealth } from "../../hooks/useHealth.js";

export default function Topbar({ onOpenSidebar, onOpenSearch }) {
  const { loading, apiUp, redisUp } = useHealth();

  const statusConfig = loading
    ? {
        label: "Checking status...",
        dotClass: "bg-zinc-500",
        pillClass: "border-[#26282E] bg-[#16171A] text-zinc-400",
      }
    : apiUp && redisUp
    ? {
        label: "Systems Ready",
        dotClass: "bg-emerald-400",
        pillClass: "border-emerald-500/20 bg-emerald-500/10 text-emerald-400",
      }
    : apiUp && !redisUp
    ? {
        label: "Processing Delayed",
        dotClass: "bg-amber-400",
        pillClass: "border-amber-500/20 bg-amber-500/10 text-amber-400",
      }
    : {
        label: "Connection Issue",
        dotClass: "bg-rose-400",
        pillClass: "border-rose-500/20 bg-rose-500/10 text-rose-400",
      };

  return (
    <header className="sticky top-0 z-30 border-b border-[#222429] bg-[#0B0C0E]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-7 xl:px-9">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            variant="ghost"
            size="icon-sm"
            className="lg:hidden text-[#8E8E93] hover:text-[#F4F4F5]"
            onClick={onOpenSidebar}
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-2">
            <span
              className={`flex items-center gap-1.5 rounded-full border px-2 sm:px-2.5 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${statusConfig.pillClass}`}
            >
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusConfig.dotClass}`} />
              <span className="truncate max-w-[115px] sm:max-w-none">{statusConfig.label}</span>
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onOpenSearch}
            className="inline-flex h-10 sm:h-8 min-w-[40px] sm:min-w-0 items-center justify-center gap-2 rounded-lg border border-[#232529] bg-[#16171A] px-2.5 sm:px-3 text-xs text-[#8E8E93] transition-colors hover:border-[#33363D] hover:bg-[#1C1D21] hover:text-[#E4E4E7]"
            aria-label="Search console"
          >
            <Search className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-[#71717A]" />
            <span className="hidden sm:inline">Search payments or docs</span>
            <kbd className="hidden rounded border border-[#282A30] bg-[#111215] px-1.5 py-0.5 font-mono text-[9px] font-medium text-[#71717A] sm:inline">
              Ctrl K
            </kbd>
          </button>
        </div>
      </div>
    </header>
  );
}

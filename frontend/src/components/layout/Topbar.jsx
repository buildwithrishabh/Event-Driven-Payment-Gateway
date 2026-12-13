import { Menu, Search } from "lucide-react";
import Button from "../ui/Button.jsx";
import { useHealth } from "../../hooks/useHealth.js";

export default function Topbar({ onOpenSidebar, onOpenSearch }) {
  const { loading, apiUp, redisUp } = useHealth();

  const statusConfig = loading
    ? {
        label: "Checking status...",
        dotClass: "bg-fin-muted",
        pillClass: "border-fin-border bg-fin-inset text-fin-secondary",
      }
    : apiUp && redisUp
    ? {
        label: "Systems Ready",
        dotClass: "bg-[#34D399]",
        pillClass: "border-emerald-500/25 bg-emerald-500/10 text-[#34D399]",
      }
    : apiUp && !redisUp
    ? {
        label: "Processing Delayed",
        dotClass: "bg-[#FBBF24]",
        pillClass: "border-amber-500/25 bg-amber-500/10 text-[#FBBF24]",
      }
    : {
        label: "Connection Issue",
        dotClass: "bg-[#FB7185]",
        pillClass: "border-rose-500/25 bg-rose-500/10 text-[#FB7185]",
      };

  return (
    <header className="sticky top-0 z-30 border-b border-fin-border bg-fin-chrome/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-7 xl:px-9">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden text-fin-secondary hover:text-fin-primary"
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
            className="inline-flex h-11 w-11 sm:h-8 sm:w-auto items-center justify-center gap-2 rounded-lg border border-fin-border bg-fin-inset px-2.5 sm:px-3 text-xs text-fin-secondary transition-colors hover:border-fin-borderBtn hover:bg-fin-navActive hover:text-fin-primary"
            aria-label="Search payments or pages"
          >
            <Search className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-fin-muted" />
            <span className="hidden sm:inline">Search payments or pages</span>
            <kbd className="hidden rounded border border-fin-border bg-fin-card px-1.5 py-0.5 font-mono text-[9px] font-medium text-fin-muted sm:inline">
              Ctrl K
            </kbd>
          </button>
        </div>
      </div>
    </header>
  );
}

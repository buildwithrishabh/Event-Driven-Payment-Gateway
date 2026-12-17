import { Menu, Moon, Search, Sun } from "lucide-react";
import Button from "../ui/Button.jsx";
import { useHealth } from "../../hooks/useHealth.js";
import { useTheme } from "../../context/ThemeContext.jsx";
import { useAuth } from "../../context/AuthContext.jsx";

export default function Topbar({ onOpenSidebar, onOpenSearch }) {
  const { loading, apiUp, redisUp, mongoUp } = useHealth();
  const { isDark, toggleTheme } = useTheme();
  const { isAdmin } = useAuth();
  const allHealthy = apiUp && redisUp && mongoUp !== false;

  const statusConfig = loading
    ? {
        label: "Checking status...",
        dotClass: "bg-fin-muted",
        pillClass: "border-fin-border bg-fin-inset text-fin-secondary",
      }
    : allHealthy
      ? {
          label: "Systems Ready",
          dotClass: "bg-[#059669] dark:bg-[#6366F1]",
          pillClass:
            "border-[#6366F1]/35 bg-[#EEF2FF] text-[#4338CA] dark:border-[#6366F1]/30 dark:bg-[#6366F1]/15 dark:text-[#818CF8]",
        }
      : apiUp && (!redisUp || mongoUp === false)
        ? {
            label: "Processing Delayed",
            dotClass: "bg-[#D97706]",
            pillClass:
              "border-[#D97706]/40 bg-[#FFFBEB] text-[#B45309] dark:border-[#F59E0B]/30 dark:bg-[#F59E0B]/12 dark:text-[#FCD34D]",
          }
        : {
            label: "Connection Issue",
            dotClass: "bg-rose-600 dark:bg-rose-400",
            pillClass:
              "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-[#FB7185]",
          };

  return (
    <header className="sticky top-0 z-30 border-b border-fin-border bg-fin-chrome/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-7 xl:px-9">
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
          <span
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${statusConfig.pillClass}`}
          >
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusConfig.dotClass}`} />
            <span className="truncate max-w-[125px] sm:max-w-none">{statusConfig.label}</span>
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenSearch}
            className="inline-flex h-10 w-10 sm:h-8 sm:w-auto items-center justify-center gap-2 rounded-lg border border-fin-border bg-fin-canvas px-2.5 sm:px-3 text-xs text-fin-secondary transition-colors hover:border-fin-borderBtn hover:bg-fin-inset/60 hover:text-fin-primary"
            aria-label={isAdmin ? "Search admin pages" : "Search payments or pages"}
          >
            <Search className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-fin-muted" />
            <span className="hidden sm:inline">
              {isAdmin ? "Search admin pages" : "Search payments or pages"}
            </span>
            <kbd className="hidden rounded border border-fin-border bg-fin-inset/70 px-1.5 py-0.5 font-mono text-[9px] font-medium text-fin-muted sm:inline">
              Ctrl K
            </kbd>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            title={isDark ? "Switch to light theme" : "Switch to dark theme"}
            aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
            className="inline-flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-fin-border bg-fin-canvas text-fin-secondary transition-all active:scale-95 hover:border-fin-borderBtn hover:bg-fin-inset/60 hover:text-fin-primary"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}

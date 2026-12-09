import { useEffect } from "react";
import { NavLink } from "react-router-dom";
import { BarChart3, BookText, Code2, CreditCard, LayoutDashboard, RotateCcw, Settings, Webhook, X } from "lucide-react";
import { NAV_ITEMS } from "../../lib/constants.js";
import { useAuth } from "../../context/AuthContext.jsx";
import BrandMark from "../ui/BrandMark.jsx";

const ICONS = { BarChart3, LayoutDashboard, CreditCard, RotateCcw, BookText, Webhook, Code2, Settings };

function NavItem({ item, onNavigate }) {
  const Icon = ICONS[item.icon] || Settings;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        `group flex min-h-[44px] lg:min-h-0 items-center gap-2.5 rounded-r-lg px-2.5 py-2 text-[13px] font-medium transition-all duration-150 ${
          isActive
            ? "border-l-2 border-[#3B82F6] bg-[#162033] text-[#F8FAFC]"
            : "border-l-2 border-transparent rounded-lg text-[#94A3B8] hover:bg-[#162033]/50 hover:text-[#F8FAFC]"
        }`
      }
    >
      {({ isActive }) => (
        <>
          <Icon
            className={`h-4 w-4 shrink-0 transition-colors ${
              isActive ? "text-[#3B82F6]" : "text-[#64748B] group-hover:text-[#94A3B8]"
            }`}
          />
          <span>{item.label}</span>
        </>
      )}
    </NavLink>
  );
}

function SidebarInner({ onNavigate, showVersion = true }) {
  const { merchant, isConnected } = useAuth();
  const initial = merchant?.name ? merchant.name.charAt(0).toUpperCase() : "M";

  return (
    <div className="flex h-full flex-col overflow-hidden border-r border-fin-border bg-fin-chrome">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-fin-border px-4 pr-14 lg:pr-4">
        <div className="flex items-center gap-2.5">
          <BrandMark size="md" />
          <span className="text-sm font-semibold tracking-tight text-fin-primary">ClearLedger</span>
        </div>
        {showVersion && (
          <span className="rounded-md border border-fin-border bg-fin-inset px-1.5 py-0.5 font-mono text-[10px] font-medium text-fin-muted">
            v1.0
          </span>
        )}
      </div>

      <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <div className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-wider text-fin-muted">
          Platform
        </div>
        {NAV_ITEMS.map((item) => (
          <NavItem key={item.to} item={item} onNavigate={onNavigate} />
        ))}
      </nav>

      {isConnected && (
        <div className="border-t border-fin-border p-3">
          <div className="flex items-center gap-2.5 rounded-lg border border-fin-border bg-fin-card p-2.5 shadow-fin-card transition-colors hover:border-fin-borderBtn">
            <div className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-fin-navActive text-xs font-semibold text-[#3B82F6] border border-fin-border">
              {initial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-fin-primary">{merchant?.name}</p>
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                <p className="truncate text-[11px] text-fin-muted">{merchant?.email}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="hidden w-60 shrink-0 lg:block">
      <div className="fixed inset-y-0 left-0 z-40 w-60">
        <SidebarInner showVersion={true} />
      </div>
    </aside>
  );
}

export function MobileSidebar({ open, onClose }) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function handleKeyDown(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Mobile navigation"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/70 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-label="Close navigation"
      />
      <div className="animate-slide-in absolute inset-y-0 left-0 flex h-[100dvh] max-h-[100dvh] w-72 max-w-[85vw] flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] shadow-pop">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-2 top-1.5 z-10 grid h-11 w-11 place-items-center rounded-lg text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
        <SidebarInner onNavigate={onClose} showVersion={false} />
      </div>
    </div>
  );
}

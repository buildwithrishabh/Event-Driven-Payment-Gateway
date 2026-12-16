import { useEffect } from "react";
import { NavLink } from "react-router-dom";
import {
  Activity,
  BarChart3,
  BookText,
  CreditCard,
  Landmark,
  LayoutDashboard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Settings,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { ADMIN_NAV_GROUP, NAV_GROUPS } from "../../lib/constants.js";
import { useAuth } from "../../context/AuthContext.jsx";
import BrandMark from "../ui/BrandMark.jsx";

const ICONS = {
  Activity,
  BarChart3,
  LayoutDashboard,
  CreditCard,
  Landmark,
  RotateCcw,
  BookText,
  Settings,
  ShieldCheck,
  Users,
};

function NavItem({ item, onNavigate, collapsed = false }) {
  const Icon = ICONS[item.icon] || Settings;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        `group flex min-h-[44px] lg:min-h-0 items-center ${
          collapsed ? "justify-center px-2 py-2" : "gap-2.5 px-2.5 py-2"
        } rounded-lg text-[13px] font-medium transition-colors duration-150 ${
          isActive
            ? `bg-[#EEF2FF] text-[#3730A3] border border-[#4338CA]/20 dark:bg-[#1E253B] dark:text-[#F8FAFC] dark:border-[#6366F1]/35 ${
                collapsed ? "" : "shadow-[inset_3px_0_0_0_#4338CA] dark:shadow-[inset_3px_0_0_0_#6366F1]"
              }`
            : "border border-transparent text-fin-secondary hover:bg-fin-inset/80 hover:text-fin-primary"
        }`
      }
    >
      {({ isActive }) => (
        <>
          <Icon
            className={`h-4 w-4 shrink-0 transition-colors ${
              isActive
                ? "text-[#4338CA] dark:text-[#6366F1]"
                : "text-fin-muted group-hover:text-fin-primary"
            }`}
          />
          {!collapsed && <span className="truncate">{item.label}</span>}
        </>
      )}
    </NavLink>
  );
}

function SidebarInner({ onNavigate, collapsed = false, onToggleCollapse, showVersion = true }) {
  const { merchant, isConnected, isAdmin, logout } = useAuth();
  const initial = merchant?.name ? merchant.name.charAt(0).toUpperCase() : isAdmin ? "A" : "M";
  const groups = isAdmin ? [ADMIN_NAV_GROUP] : NAV_GROUPS;

  return (
    <div className="flex h-full flex-col overflow-hidden border-r border-fin-border bg-fin-chrome">
      <div
        className={`flex h-14 shrink-0 items-center border-b border-fin-border ${
          collapsed ? "justify-center px-2" : "justify-between px-4 pr-14 lg:pr-3"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandMark size="md" />
          {!collapsed && (
            <span className="truncate text-sm font-semibold tracking-tight text-fin-primary">
              ClearLedger
            </span>
          )}
        </div>
        {!collapsed && showVersion && (
          <div className="flex items-center gap-1.5">
            {onToggleCollapse ? (
              <button
                type="button"
                onClick={onToggleCollapse}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className="hidden h-7 w-7 items-center justify-center rounded-md text-fin-muted transition-colors hover:bg-fin-inset hover:text-fin-primary lg:inline-flex"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            ) : (
              <span className="rounded-md border border-fin-border bg-fin-inset px-1.5 py-0.5 font-mono text-[10px] font-medium text-fin-muted">
                v1.0
              </span>
            )}
          </div>
        )}
      </div>

      <nav aria-label="Main navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {groups.map((group) => (
          <div key={group.label} className="space-y-1">
            {!collapsed ? (
              <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-fin-muted/90">
                {group.label}
              </div>
            ) : (
              <div className="mx-auto my-2 h-px w-6 bg-fin-border" aria-hidden="true" />
            )}
            {group.items.map((item) => (
              <NavItem
                key={item.to}
                item={item}
                onNavigate={onNavigate}
                collapsed={collapsed}
              />
            ))}
          </div>
        ))}
      </nav>

      {collapsed && (onToggleCollapse || isAdmin) && (
        <div className="hidden flex-col items-center gap-1.5 border-t border-fin-border py-2.5 lg:flex">
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="grid h-8 w-8 place-items-center rounded-lg text-fin-muted transition-colors hover:bg-fin-inset hover:text-fin-primary"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => logout()}
              title="Sign out"
              aria-label="Sign out"
              className="grid h-8 w-8 place-items-center rounded-lg text-fin-muted transition-colors hover:bg-fin-inset hover:text-rose-600 dark:hover:text-[#FB7185]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {isConnected && (
        <div className="border-t border-fin-border p-3">
          <div
            title={collapsed ? `${merchant?.name || ""} (${merchant?.email || ""})` : undefined}
            className={`flex items-center rounded-lg border border-fin-border bg-fin-canvas p-2 transition-colors hover:border-fin-borderBtn ${
              collapsed ? "justify-center" : "gap-2.5"
            }`}
          >
            <div className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-[#4338CA]/25 bg-[#EEF2FF] text-xs font-semibold text-[#3730A3] dark:border-[#6366F1]/35 dark:bg-[#1E253B] dark:text-[#A5B4FC]">
              {initial}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-fin-primary">
                  {merchant?.name || (isAdmin ? "Platform Admin" : "Merchant")}
                </p>
                <div className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                  <p className="truncate text-[11px] text-fin-muted">
                    {isAdmin ? "Admin Console" : merchant?.email}
                  </p>
                </div>
              </div>
            )}
            {!collapsed && isAdmin && (
              <button
                type="button"
                onClick={() => logout()}
                title="Sign out"
                aria-label="Sign out"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-fin-muted transition-colors hover:bg-fin-inset hover:text-rose-600 dark:hover:text-[#FB7185]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function Sidebar({ collapsed = false, onToggleCollapse }) {
  return (
    <aside
      className={`hidden shrink-0 transition-[width] duration-200 ease-out lg:block ${
        collapsed ? "w-[68px]" : "w-60"
      }`}
    >
      <div
        className={`fixed inset-y-0 left-0 z-40 transition-[width] duration-200 ease-out ${
          collapsed ? "w-[68px]" : "w-60"
        }`}
      >
        <SidebarInner
          showVersion={true}
          collapsed={collapsed}
          onToggleCollapse={onToggleCollapse}
        />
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
        className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm transition-opacity dark:bg-black/70"
        onClick={onClose}
        aria-label="Close navigation"
      />
      <div className="animate-slide-in absolute inset-y-0 left-0 flex h-[100dvh] max-h-[100dvh] w-72 max-w-[85vw] flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] shadow-xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-2 top-1.5 z-10 grid h-11 w-11 place-items-center rounded-lg text-fin-muted transition-colors hover:bg-fin-inset hover:text-fin-primary"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
        <SidebarInner onNavigate={onClose} showVersion={false} />
      </div>
    </div>
  );
}

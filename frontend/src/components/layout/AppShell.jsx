import { Suspense, useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { Sidebar, MobileSidebar } from "./Sidebar.jsx";
import Topbar from "./Topbar.jsx";
import SearchModal from "./SearchModal.jsx";
import { LoadingBlock } from "../ui/Spinner.jsx";

const SIDEBAR_STORAGE_KEY = "clearledger:sidebar-collapsed";

export default function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const openSearch = () => setSearchOpen(true);
    window.addEventListener("gateway:open-search", openSearch);
    return () => window.removeEventListener("gateway:open-search", openSearch);
  }, []);

  function toggleCollapse() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  return (
    <div className="relative flex min-h-screen bg-fin-canvas text-fin-secondary">
      {/* Subtle layered ambient lighting & masked dot texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="app-canvas-ambient absolute inset-0" />
        <div className="app-canvas-dots absolute inset-0 opacity-[0.42] dark:opacity-[0.28]" />
      </div>

      <Sidebar collapsed={collapsed} onToggleCollapse={toggleCollapse} />
      <MobileSidebar open={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <Topbar onOpenSidebar={() => setMobileOpen(true)} onOpenSearch={() => setSearchOpen(true)} />
        <main className="relative mx-auto w-full max-w-[1440px] flex-1 px-4 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-7 sm:py-6 xl:px-9">
          <Suspense
            fallback={
              <div className="grid min-h-[50vh] place-items-center">
                <LoadingBlock label="Loading..." />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </main>
      </div>
      <SearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}

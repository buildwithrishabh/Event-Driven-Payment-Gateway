import { Lock, ShieldCheck, Store } from "lucide-react";
import BrandMark from "../ui/BrandMark.jsx";

/**
 * Standalone, distraction-free layout for customer checkout (/checkout/:id, /pay/:id).
 * Visually independent from the authenticated merchant dashboard.
 */
export default function CheckoutLayout({
  merchantName = "Merchant Store",
  isTestMode = false,
  children,
}) {
  return (
    <div className="dark min-h-screen bg-[#0A090E] text-[#D4D4D8] flex flex-col font-sans overflow-x-clip">
      {/* Minimal Checkout Header */}
      <header className="sticky top-0 z-30 border-b border-[#222429] bg-[#0B0C0E]/90 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark size="sm" />
            <div className="flex min-w-0 items-center gap-2">
              <Store className="hidden sm:block h-3.5 w-3.5 shrink-0 text-[#71717A]" />
              <span className="truncate text-sm font-semibold tracking-tight text-[#FAFAFA]">
                {merchantName}
              </span>
              {isTestMode && (
                <span className="shrink-0 rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                  Test Mode
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 text-xs text-[#8E8E93]">
            <Lock className="h-3.5 w-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Secure Checkout</span>
          </div>
        </div>
      </header>

      {/* Main Checkout Content */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 py-6 sm:px-6 sm:py-10">
        {children}
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-[#222429] bg-[#0B0C0E] py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] print:hidden">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-2 px-4 text-[11px] text-[#71717A] sm:flex-row sm:px-6">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>Powered by ClearLedger</span>
          </div>
          <span>Payments processed securely via Razorpay</span>
        </div>
      </footer>
    </div>
  );
}

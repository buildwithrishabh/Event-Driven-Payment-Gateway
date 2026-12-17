import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  CreditCard,
  RotateCcw,
  BookText,
  Landmark,
  ShieldCheck,
  Users,
  Activity,
  Settings,
  LayoutDashboard,
  BarChart3,
  ArrowRight,
  X,
} from "lucide-react";
import { getPayments } from "../../lib/api.js";
import { useSessionPayments } from "../../lib/paymentStore.js";
import { formatMoney, shortId, timeAgo } from "../../lib/format.js";
import { PAYMENT_STATUS_STYLES, statusStyle } from "../../lib/constants.js";
import { useAuth } from "../../context/AuthContext.jsx";

const QUICK_PAGES = [
  { title: "Overview", path: "/", icon: LayoutDashboard },
  { title: "Analytics", path: "/analytics", icon: BarChart3 },
  { title: "Payments", path: "/payments", icon: CreditCard },
  { title: "Refunds", path: "/refunds", icon: RotateCcw },
  { title: "Settlements", path: "/settlements", icon: Landmark },
  { title: "Balance Activity", path: "/ledger", icon: BookText },
  { title: "Settings", path: "/settings", icon: Settings },
];

const ADMIN_QUICK_PAGES = [
  { title: "Admin Overview", path: "/admin", icon: ShieldCheck },
  { title: "Merchants & KYC", path: "/admin/merchants", icon: Users },
  { title: "Settlement Approvals", path: "/admin/settlements", icon: Landmark },
  { title: "Platform Operations", path: "/admin/ops", icon: Activity },
];

export default function SearchModal({ isOpen, onClose }) {
  const { merchant, isAdmin, accessToken } = useAuth();
  const [query, setQuery] = useState("");
  const [remotePayments, setRemotePayments] = useState([]);
  const [searching, setSearching] = useState(false);
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const sessionPayments = useSessionPayments(merchant?._id);

  // Live backend search for payments (debounced, >= 2 chars, merchant-only)
  useEffect(() => {
    if (!isOpen || !accessToken || isAdmin) {
      setRemotePayments([]);
      setSearching(false);
      return;
    }
    const trimmed = query.trim();
    if (trimmed.length < 2 || /^[a-f0-9]{24}$/i.test(trimmed)) {
      setRemotePayments([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await getPayments(accessToken, { search: trimmed, limit: 5 });
        if (cancelled) return;
        const list = (res?.data || []).map((p) => ({
          ...p,
          paymentId: p.paymentId || p._id,
        }));
        setRemotePayments(list);
      } catch {
        if (!cancelled) setRemotePayments([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, query, accessToken, isAdmin]);

  // Prevent background scrolling while open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  useEffect(() => {
    function handleKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        if (isOpen) onClose();
        else window.dispatchEvent(new CustomEvent("gateway:open-search"));
      }
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const q = query.trim().toLowerCase();
  const looksLikePaymentId = !isAdmin && /^[a-f0-9]{24}$/i.test(q);

  // Filter navigation links strictly by role
  const allQuickPages = isAdmin ? ADMIN_QUICK_PAGES : QUICK_PAGES;
  const matchedPages = allQuickPages.filter(
    (page) => !q || page.title.toLowerCase().includes(q) || page.path.includes(q),
  );

  // Merge session payments and live backend search results (merchant-only)
  const localMatches = isAdmin
    ? []
    : sessionPayments.filter(
        (p) =>
          !q ||
          p.paymentId?.toLowerCase().includes(q) ||
          p.customerEmail?.toLowerCase().includes(q) ||
          String(p.amount).includes(q),
      );
  const seenIds = new Set();
  const matchedPayments = [];
  if (!isAdmin) {
    for (const p of [...remotePayments, ...localMatches]) {
      if (!p?.paymentId || seenIds.has(p.paymentId)) continue;
      seenIds.add(p.paymentId);
      matchedPayments.push(p);
    }
  }

  function handleSelectPage(path) {
    navigate(path);
    onClose();
  }

  function handleSelectPayment(id) {
    navigate(`/payments?id=${encodeURIComponent(id)}`);
    onClose();
  }

  function handleDirectLookup(e) {
    e.preventDefault();
    if (!looksLikePaymentId) return;
    navigate(`/payments?id=${encodeURIComponent(q)}`);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-4 sm:pt-24 px-3 sm:px-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-slate-900/50 dark:bg-black/75 backdrop-blur-md animate-fade-in"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search payments or pages"
        className="w-full max-w-xl max-h-[85dvh] flex flex-col overflow-hidden rounded-xl border border-fin-border bg-fin-card shadow-xl transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search header */}
        <div className="relative flex items-center border-b border-fin-border px-4 py-3 bg-fin-inset/60">
          <Search className="h-4 w-4 text-fin-muted mr-3 shrink-0" />
          <form onSubmit={handleDirectLookup} className="flex-1">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search pages, recent payments, or paste a payment ID..."
              className="w-full bg-transparent text-base sm:text-sm text-fin-primary placeholder:text-fin-muted focus:outline-none focus:shadow-none"
            />
          </form>
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="grid h-9 w-9 sm:h-7 sm:w-7 shrink-0 place-items-center rounded-lg text-fin-muted hover:bg-fin-inset hover:text-fin-primary"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <kbd className="hidden sm:inline-block ml-2 rounded border border-fin-border bg-fin-card px-1.5 py-0.5 text-[10px] font-medium text-fin-muted">
            ESC
          </kbd>
        </div>

        {/* Content list */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
          {/* Direct ID quick action if query looks like an ID */}
          {looksLikePaymentId && (
            <button
              type="button"
              onClick={handleDirectLookup}
              className="flex w-full items-center justify-between rounded-lg p-3 text-left bg-[#EEF2FF] border border-[#6366F1]/35 text-[#4338CA] hover:bg-[#C7D2FE] dark:bg-[#6366F1]/15 dark:border-[#6366F1]/30 dark:text-[#818CF8] dark:hover:bg-[#6366F1]/20 transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <Search className="h-4 w-4 text-[#4338CA] dark:text-[#6366F1] shrink-0" />
                <span className="text-xs font-medium">
                  Look up payment ID: <strong className="font-mono text-fin-primary">{q}</strong>
                </span>
              </div>
              <ArrowRight className="h-4 w-4 text-[#4338CA] dark:text-[#6366F1]" />
            </button>
          )}

          {/* Pages */}
          <div>
            <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-fin-muted">
              Quick Navigation
            </p>
            <div className="space-y-0.5">
              {matchedPages.map((page) => {
                const Icon = page.icon;
                return (
                  <button
                    key={page.path}
                    type="button"
                    onClick={() => handleSelectPage(page.path)}
                    className="flex min-h-[44px] sm:min-h-0 w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium text-fin-primary hover:bg-fin-inset transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 text-fin-muted" />
                      <span>{page.title}</span>
                    </div>
                    <span className="text-[10px] font-mono text-fin-muted">{page.path}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Recent Payments in this session */}
          {matchedPayments.length > 0 && (
            <div>
              <p className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-fin-muted">
                Recent payments ({matchedPayments.length})
              </p>
              <div className="space-y-1">
                {matchedPayments.slice(0, 5).map((payment) => {
                  const st = statusStyle(PAYMENT_STATUS_STYLES, payment.status);
                  return (
                    <button
                      key={payment.paymentId}
                      type="button"
                      onClick={() => handleSelectPayment(payment.paymentId)}
                      className="flex w-full items-center justify-between rounded-lg p-2.5 text-left border border-fin-border bg-fin-canvas hover:border-fin-borderBtn hover:bg-fin-inset transition-colors group"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-fin-primary group-hover:text-[#4338CA] dark:group-hover:text-[#6366F1]">
                            {shortId(payment.paymentId)}
                          </span>
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${st.className}`}>
                            {st.label}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-fin-muted">
                          {payment.customerEmail || "No email"} · {timeAgo(payment.createdAt)}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-semibold text-fin-primary">
                        {formatMoney(payment.amount, payment.currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {searching && (
            <p className="px-3 py-2 text-xs text-fin-muted">Searching payments…</p>
          )}

          {q && !searching && !looksLikePaymentId && matchedPages.length === 0 && matchedPayments.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-fin-muted">No matching pages or payments found.</p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-fin-border bg-fin-inset/60 px-4 py-2 text-[11px] text-fin-muted">
          <span>Tip: Press <strong className="text-fin-primary">Ctrl K</strong> anytime to open search</span>
        </div>
      </div>
    </div>
  );
}

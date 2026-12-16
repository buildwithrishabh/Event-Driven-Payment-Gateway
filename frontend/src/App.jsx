import { Suspense, lazy, useEffect } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import AppShell from "./components/layout/AppShell.jsx";
import AdminRoute from "./components/layout/AdminRoute.jsx";
import ProtectedRoute from "./components/layout/ProtectedRoute.jsx";
import BrandMark from "./components/ui/BrandMark.jsx";
import { buttonClassName } from "./components/ui/Button.jsx";
import ErrorBoundary from "./components/ui/ErrorBoundary.jsx";
import { LoadingBlock } from "./components/ui/Spinner.jsx";
import { useAuth } from "./context/AuthContext.jsx";

const LandingPage = lazy(() => import("./pages/LandingPage.jsx"));
const ConnectPage = lazy(() => import("./pages/ConnectPage.jsx"));
const VerifyEmailPage = lazy(() => import("./pages/VerifyEmailPage.jsx"));
const DashboardPage = lazy(() => import("./pages/DashboardPage.jsx"));
const AnalyticsPage = lazy(() => import("./pages/AnalyticsPage.jsx"));
const PaymentsPage = lazy(() => import("./pages/PaymentsPage.jsx"));
const PaymentDetailPage = lazy(() => import("./pages/PaymentDetailPage.jsx"));
const RefundsPage = lazy(() => import("./pages/RefundsPage.jsx"));
const SettlementsPage = lazy(() => import("./pages/SettlementsPage.jsx"));
const LedgerPage = lazy(() => import("./pages/LedgerPage.jsx"));
const WebhooksPage = lazy(() => import("./pages/WebhooksPage.jsx"));
const ApiReferencePage = lazy(() => import("./pages/ApiReferencePage.jsx"));
const SettingsPage = lazy(() => import("./pages/SettingsPage.jsx"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage.jsx"));
const CheckoutPage = lazy(() => import("./pages/CheckoutPage.jsx"));
const AdminOverviewPage = lazy(() => import("./pages/admin/AdminOverviewPage.jsx"));
const AdminMerchantsPage = lazy(() => import("./pages/admin/AdminMerchantsPage.jsx"));
const AdminSettlementsPage = lazy(() => import("./pages/admin/AdminSettlementsPage.jsx"));
const AdminOpsPage = lazy(() => import("./pages/admin/AdminOpsPage.jsx"));

/** Reset scroll on navigation. */
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);
  return null;
}

function PageSuspenseFallback() {
  return (
    <div className="grid min-h-[60vh] place-items-center">
      <LoadingBlock label="Loading..." />
    </div>
  );
}

/** The connect screen bounces to the dashboard when a key is already valid. */
function ConnectRoute() {
  const { isConnected, isAdmin, status } = useAuth();
  if (status === "checking") {
    return (
      <div className="grid min-h-screen place-items-center bg-fin-canvas">
        <LoadingBlock label="Restoring your session…" />
      </div>
    );
  }
  if (status === "connected" && isConnected) {
    return <Navigate to={isAdmin ? "/admin" : "/"} replace />;
  }
  return <ConnectPage />;
}

/** Public wrapper so visitors can browse API Reference from the landing page without signing in. */
function PublicDocsLayout() {
  const { isConnected } = useAuth();
  return (
    <div className="min-h-screen bg-fin-canvas text-fin-secondary flex flex-col">
      <header className="sticky top-0 z-30 border-b border-fin-border bg-fin-chrome/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link to="/landing" className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <span className="text-sm font-semibold tracking-tight text-fin-primary">ClearLedger</span>
            <span className="rounded border border-fin-border bg-fin-inset px-1.5 py-0.5 font-mono text-[10px] text-fin-muted">
              API Docs
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link to="/landing" className={buttonClassName({ variant: "ghost", size: "sm" })}>
              Home
            </Link>
            <Link
              to={isConnected ? "/" : "/connect"}
              className={buttonClassName({ variant: "primary", size: "sm" })}
            >
              {isConnected ? "Dashboard" : "Connect Console"}
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <ApiReferencePage />
      </main>
    </div>
  );
}

/** Shows the public landing page when disconnected, or the authenticated dashboard when connected. */
function HomeRoute() {
  const { isConnected, isAdmin, status } = useAuth();
  if (status === "checking") {
    return (
      <div className="grid min-h-screen place-items-center bg-fin-canvas">
        <LoadingBlock label="Restoring your session…" />
      </div>
    );
  }
  if (status === "connected" && isConnected) {
    if (isAdmin) {
      return <Navigate to="/admin" replace />;
    }
    return (
      <ProtectedRoute>
        <AppShell />
      </ProtectedRoute>
    );
  }
  return <LandingPage />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ScrollToTop />
      <Suspense fallback={<PageSuspenseFallback />}>
        <Routes>
          <Route path="/landing" element={<LandingPage />} />
          <Route path="/docs" element={<PublicDocsLayout />} />
          <Route path="/connect" element={<ConnectRoute />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/checkout/:id" element={<CheckoutPage />} />
          <Route path="/pay/:id" element={<CheckoutPage />} />

          <Route path="/" element={<HomeRoute />}>
            <Route index element={<DashboardPage />} />
          </Route>

          <Route
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="payments" element={<PaymentsPage />} />
            <Route path="payments/:id" element={<PaymentDetailPage />} />
            <Route path="refunds" element={<RefundsPage />} />
            <Route path="settlements" element={<SettlementsPage />} />
            <Route path="ledger" element={<LedgerPage />} />
            <Route path="webhooks" element={<WebhooksPage />} />
            <Route path="api" element={<ApiReferencePage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AppShell />
              </AdminRoute>
            }
          >
            <Route index element={<AdminOverviewPage />} />
            <Route path="merchants" element={<AdminMerchantsPage />} />
            <Route path="settlements" element={<AdminSettlementsPage />} />
            <Route path="ops" element={<AdminOpsPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

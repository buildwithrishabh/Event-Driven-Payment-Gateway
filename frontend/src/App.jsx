import { Suspense, lazy, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import AppShell from "./components/layout/AppShell.jsx";
import ProtectedRoute from "./components/layout/ProtectedRoute.jsx";
import ErrorBoundary from "./components/ui/ErrorBoundary.jsx";
import { LoadingBlock } from "./components/ui/Spinner.jsx";
import { useAuth } from "./context/AuthContext.jsx";

const ConnectPage = lazy(() => import("./pages/ConnectPage.jsx"));
const DashboardPage = lazy(() => import("./pages/DashboardPage.jsx"));
const PaymentsPage = lazy(() => import("./pages/PaymentsPage.jsx"));
const PaymentDetailPage = lazy(() => import("./pages/PaymentDetailPage.jsx"));
const RefundsPage = lazy(() => import("./pages/RefundsPage.jsx"));
const LedgerPage = lazy(() => import("./pages/LedgerPage.jsx"));
const WebhooksPage = lazy(() => import("./pages/WebhooksPage.jsx"));
const ApiReferencePage = lazy(() => import("./pages/ApiReferencePage.jsx"));
const SettingsPage = lazy(() => import("./pages/SettingsPage.jsx"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage.jsx"));
const CheckoutPage = lazy(() => import("./pages/CheckoutPage.jsx"));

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
  const { isConnected, status, apiKey } = useAuth();
  if (status === "checking" && apiKey) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#0C0D0E]">
        <LoadingBlock label="Restoring your session…" />
      </div>
    );
  }
  if (status === "connected" && isConnected) {
    return <Navigate to="/" replace />;
  }
  return <ConnectPage />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ScrollToTop />
      <Suspense fallback={<PageSuspenseFallback />}>
        <Routes>
          <Route path="/connect" element={<ConnectRoute />} />
          <Route path="/checkout/:id" element={<CheckoutPage />} />
          <Route path="/pay/:id" element={<CheckoutPage />} />

          <Route
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="payments" element={<PaymentsPage />} />
            <Route path="payments/:id" element={<PaymentDetailPage />} />
            <Route path="refunds" element={<RefundsPage />} />
            <Route path="ledger" element={<LedgerPage />} />
            <Route path="webhooks" element={<WebhooksPage />} />
            <Route path="api" element={<ApiReferencePage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

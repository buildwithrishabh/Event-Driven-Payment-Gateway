import { Link, Navigate, useLocation } from "react-router-dom";
import { AlertCircle, ArrowLeft, RefreshCw } from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import { LoadingBlock } from "../ui/Spinner.jsx";
import BrandMark from "../ui/BrandMark.jsx";
import Button, { buttonClassName } from "../ui/Button.jsx";

/**
 * Guards authenticated merchant & admin routes.
 * Auth uses an in-memory JWT accessToken restored via HttpOnly refresh cookie.
 */
export default function ProtectedRoute({ allowAdmin = false, children }) {
  const { isConnected, isAdmin, status, error, refresh, logout } = useAuth();
  const location = useLocation();

  if (status === "checking") {
    return (
      <div className="grid min-h-screen place-items-center bg-fin-canvas p-4">
        <div className="flex flex-col items-center gap-4">
          <BrandMark size="lg" />
          <LoadingBlock label="Restoring your session…" />
        </div>
      </div>
    );
  }

  // If session check failed because backend could not be reached (e.g. network down)
  if (status === "error" && !isConnected) {
    return (
      <div className="grid min-h-screen place-items-center bg-fin-canvas p-4 text-fin-secondary">
        <div className="w-full max-w-md rounded-xl border border-fin-border bg-fin-card p-6 text-center shadow-fin-card">
          <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-400">
            <AlertCircle className="h-5 w-5" />
          </div>
          <h2 className="text-base font-semibold text-fin-primary">Gateway Connection Failed</h2>
          <p className="mt-1.5 text-xs text-fin-muted leading-relaxed">
            {error || "Could not reach the payment gateway to verify your credentials. Ensure the backend server is running."}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <Button variant="primary" size="sm" onClick={() => refresh()}>
              <RefreshCw className="h-3.5 w-3.5" /> Try again
            </Button>
            <Button variant="secondary" size="sm" onClick={() => logout()}>
              Sign out
            </Button>
            <Link to="/landing" className={buttonClassName({ variant: "ghost", size: "sm" })}>
              <ArrowLeft className="h-3.5 w-3.5" /> Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isConnected) {
    return <Navigate to="/connect" replace state={{ from: location.pathname }} />;
  }

  if (!allowAdmin && isAdmin) {
    return <Navigate to="/admin" replace />;
  }

  return children;
}

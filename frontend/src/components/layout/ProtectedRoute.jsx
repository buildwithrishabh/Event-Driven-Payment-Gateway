import { Navigate, useLocation } from "react-router-dom";
import { AlertCircle, RefreshCw } from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import { LoadingBlock } from "../ui/Spinner.jsx";
import Button from "../ui/Button.jsx";

/**
 * Guards dashboard routes. Since the backend has no login endpoint, "logged in"
 * simply means a valid x-api-key is stored and GET /v1/merchants/me succeeded.
 */
export default function ProtectedRoute({ children }) {
  const { isConnected, status, error, apiKey, refresh, disconnect } = useAuth();
  const location = useLocation();

  if (status === "checking") {
    return (
      <div className="grid min-h-screen place-items-center bg-[#0C0D0E]">
        <LoadingBlock label="Verifying API key…" />
      </div>
    );
  }

  // If a key is stored but the backend could not be reached (e.g. network down)
  if (status === "error" && apiKey && !isConnected) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#0C0D0E] p-4 text-[#D4D4D8]">
        <div className="w-full max-w-md rounded-2xl border border-[#232529] bg-[#16171A] p-6 text-center shadow-card">
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-[#F4F4F5]">Gateway Connection Failed</h2>
          <p className="mt-1 text-xs text-[#8E8E93] leading-relaxed">
            {error || "Could not reach the payment gateway to verify your credentials. Ensure the backend server is running."}
          </p>
          <div className="mt-5 flex items-center justify-center gap-2.5">
            <Button variant="primary" size="sm" onClick={() => refresh()}>
              <RefreshCw className="h-3.5 w-3.5" /> Try again
            </Button>
            <Button variant="secondary" size="sm" onClick={() => disconnect()}>
              Disconnect
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!isConnected) {
    return <Navigate to="/connect" replace state={{ from: location.pathname }} />;
  }

  return children;
}

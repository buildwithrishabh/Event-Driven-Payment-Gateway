import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, LogOut } from "lucide-react";
import {
  KYC_STATUS_STYLES,
  MERCHANT_STATUS_STYLES,
  statusStyle,
} from "../../lib/constants.js";
import { useAuth } from "../../context/AuthContext.jsx";
import Button from "../ui/Button.jsx";
import { InfoRow } from "../ui/InfoRow.jsx";

export default function GeneralSettingsSection({ onNavigateTab }) {
  const { merchant, logout } = useAuth();
  const navigate = useNavigate();
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const merchantStyle = statusStyle(MERCHANT_STATUS_STYLES, merchant?.status);
  const kycStyle = statusStyle(KYC_STATUS_STYLES, merchant?.kycStatus || "PENDING");

  async function handleSignOut() {
    await logout();
    navigate("/connect", { replace: true });
  }

  return (
    <div className="space-y-8">
      {/* Store Profile */}
      <section aria-labelledby="store-profile-heading">
        <div className="border-b border-fin-border pb-3">
          <h2 id="store-profile-heading" className="text-sm font-semibold text-fin-primary">
            Store profile
          </h2>
          <p className="mt-0.5 text-xs text-fin-secondary">
            Your business details and account verification status on ClearLedger.
          </p>
        </div>

        <dl className="divide-y divide-fin-border">
          <InfoRow label="Business Name" value={merchant?.name || "—"} />
          <InfoRow label="Contact Email" value={merchant?.email || "—"} />
          <InfoRow label="Email Verification">
            <span
              className={`chip ${
                merchant?.isEmailVerified
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-[#34D399]"
                  : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-[#FBBF24]"
              }`}
            >
              {merchant?.isEmailVerified ? "Verified" : "Pending"}
            </span>
          </InfoRow>
          <InfoRow label="Payment Notification URL">
            <div className="flex flex-wrap items-center justify-end gap-2">
              <span
                className={
                  merchant?.webhookUrl
                    ? "font-mono text-xs text-fin-primary break-all"
                    : "text-xs text-fin-muted"
                }
              >
                {merchant?.webhookUrl || "Not set"}
              </span>
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab("webhooks")}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#193D30] hover:text-[#285642] dark:text-[#8DB69A] dark:hover:text-[#A7BBA6] transition-colors"
                >
                  {merchant?.webhookUrl ? "Edit" : "Set up"}
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>
          </InfoRow>
          <InfoRow label="Account Status">
            <span className={`chip ${merchantStyle.className}`}>{merchantStyle.label}</span>
          </InfoRow>
          <InfoRow label="KYC Status">
            <div className="flex flex-wrap items-center justify-end gap-2">
              <span className={`chip ${kycStyle.className}`}>{kycStyle.label}</span>
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab("bank")}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#193D30] hover:text-[#285642] dark:text-[#8DB69A] dark:hover:text-[#A7BBA6] transition-colors"
                >
                  Bank &amp; KYC
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>
          </InfoRow>
        </dl>
      </section>

      {/* Session & Sign Out */}
      <section aria-labelledby="session-heading" className="border-t border-fin-border pt-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="session-heading" className="text-sm font-semibold text-fin-primary">
              Account session
            </h2>
            <p className="mt-0.5 text-xs text-fin-secondary">
              Sign out of ClearLedger on this browser.
            </p>
          </div>

          {confirmSignOut ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-rose-600 dark:text-[#FB7185]">Sign out now?</span>
              <Button variant="danger" size="sm" onClick={handleSignOut}>
                <LogOut className="h-3.5 w-3.5" />
                Yes, sign out
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setConfirmSignOut(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => setConfirmSignOut(true)}>
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}

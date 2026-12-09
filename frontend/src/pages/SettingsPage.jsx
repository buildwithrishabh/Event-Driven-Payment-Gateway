import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, KeyRound, LogOut, RefreshCw, Trash2 } from "lucide-react";
import { generateApiKey, revokeApiKey } from "../lib/api.js";
import { formatDate } from "../lib/format.js";
import { MERCHANT_STATUS_STYLES, statusStyle } from "../lib/constants.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import AlertBanner from "../components/ui/AlertBanner.jsx";
import PageHeader from "../components/ui/PageHeader.jsx";
import Button from "../components/ui/Button.jsx";
import CopyButton from "../components/ui/CopyButton.jsx";
import { Card, CardBody, CardHeader } from "../components/ui/Card.jsx";
import { InfoRow } from "../components/ui/InfoRow.jsx";

export default function SettingsPage() {
  const { merchant, accessToken, logout, refresh } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [revealedKey, setRevealedKey] = useState("");
  const [busyAction, setBusyAction] = useState(""); // "" | "generate" | "revoke"
  const [confirmAction, setConfirmAction] = useState(""); // "" | "rotate" | "revoke"
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  const merchantStyle = statusStyle(MERCHANT_STATUS_STYLES, merchant?.status);
  const hasApiKey = Boolean(merchant?.hasApiKey);
  const canManageKey = Boolean(merchant?.isEmailVerified);

  // Clear one-time raw key when leaving Settings
  useEffect(() => () => setRevealedKey(""), []);

  async function handleGenerateOrRotate() {
    if (busyAction || !accessToken) return;
    setBusyAction("generate");
    setConfirmAction("");
    try {
      const { data } = await generateApiKey(accessToken);
      setRevealedKey(data.apiKey);
      await refresh();
      toast.success(
        hasApiKey ? "API key rotated" : "API key generated",
        "Copy your key now — it will not be shown again.",
      );
    } catch (err) {
      toast.error("Could not generate API key", err.message);
    } finally {
      setBusyAction("");
    }
  }

  async function handleRevoke() {
    if (busyAction || !accessToken) return;
    setBusyAction("revoke");
    setConfirmAction("");
    try {
      await revokeApiKey(accessToken);
      setRevealedKey("");
      await refresh();
      toast.success("API key revoked", "Server requests using the old key are now blocked.");
    } catch (err) {
      toast.error("Could not revoke API key", err.message);
    } finally {
      setBusyAction("");
    }
  }

  async function handleSignOut() {
    await logout();
    navigate("/connect", { replace: true });
  }

  const maskedKey = hasApiKey
    ? `${merchant.apiKeyPrefix}${"•".repeat(16)}${merchant.apiKeyLast4}`
    : null;

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Settings"
        description="View your store profile, manage your server API key, and sign out."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Merchant Profile Card */}
        <Card>
          <CardHeader
            title="Store profile"
            description="Your registered business details on ClearLedger."
            icon={Building2}
          />
          <CardBody className="p-4 sm:p-6">
            <dl className="divide-y divide-[#1E2024]">
              <InfoRow label="Business Name" value={merchant?.name || "—"} />
              <InfoRow label="Contact Email" value={merchant?.email || "—"} />
              <InfoRow label="Email Verification">
                <span
                  className={`chip ${
                    merchant?.isEmailVerified
                      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                      : "bg-amber-500/10 text-amber-400 border-amber-500/20"
                  }`}
                >
                  {merchant?.isEmailVerified ? "Verified" : "Pending"}
                </span>
              </InfoRow>
              <InfoRow
                label="Webhook Destination"
                value={merchant?.webhookUrl || "Not configured"}
                mono={Boolean(merchant?.webhookUrl)}
              />
              <InfoRow label="Account Status">
                <span className={`chip ${merchantStyle.className}`}>{merchantStyle.label}</span>
              </InfoRow>
            </dl>
          </CardBody>
        </Card>

        {/* Server API Key Management Card */}
        <Card>
          <CardHeader
            title="Server API key"
            description="Use this secret key in x-api-key headers from your backend servers."
            icon={KeyRound}
          />
          <CardBody className="space-y-4 p-4 sm:p-6">
            {revealedKey && (
              <div className="space-y-2.5">
                <AlertBanner
                  tone="warning"
                  title="Save your API key now"
                  description="For security, this full key is only shown once. Store it in your server environment variables."
                />
                <div className="flex items-center gap-2 rounded-xl border border-indigo-500/30 bg-[#111215] p-3.5">
                  <code className="min-w-0 flex-1 break-all font-mono text-xs font-medium text-indigo-300">
                    {revealedKey}
                  </code>
                  <CopyButton value={revealedKey} showLabel={false} label="Copy API key" />
                </div>
                <div className="flex justify-end">
                  <Button variant="ghost" size="sm" onClick={() => setRevealedKey("")}>
                    I have saved this key
                  </Button>
                </div>
              </div>
            )}

            {hasApiKey ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#232529] bg-[#111215] p-3.5">
                  <code className="min-w-0 flex-1 break-all font-mono text-xs font-medium text-zinc-200">
                    {maskedKey}
                  </code>
                  <span className="shrink-0 text-[11px] text-zinc-500">
                    {merchant.apiKeyCreatedAt ? `Created ${formatDate(merchant.apiKeyCreatedAt)}` : "Active"}
                  </span>
                </div>

                {confirmAction ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#2A2D35] bg-[#111215] p-3">
                    <span className="text-xs font-medium text-amber-300 flex-1">
                      {confirmAction === "rotate"
                        ? "Rotating immediately invalidates the current key. Continue?"
                        : "Revoking immediately blocks all x-api-key requests. Continue?"}
                    </span>
                    <Button
                      variant={confirmAction === "revoke" ? "danger" : "primary"}
                      size="sm"
                      loading={Boolean(busyAction)}
                      onClick={confirmAction === "rotate" ? handleGenerateOrRotate : handleRevoke}
                    >
                      Confirm
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={Boolean(busyAction)}
                      onClick={() => setConfirmAction("")}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!canManageKey || Boolean(busyAction)}
                      onClick={() => setConfirmAction("rotate")}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Rotate API key
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={Boolean(busyAction)}
                      onClick={() => setConfirmAction("revoke")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Revoke key
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl border border-dashed border-[#2A2D35] bg-[#111215] p-4 text-xs text-zinc-400">
                  No server API key generated yet. Generate one when you are ready to call
                  ClearLedger from your backend.
                </div>
                <Button
                  size="sm"
                  loading={busyAction === "generate"}
                  disabled={!canManageKey || Boolean(busyAction)}
                  onClick={handleGenerateOrRotate}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Generate API key
                </Button>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Sign Out Card */}
      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
          <div>
            <p className="text-sm font-semibold text-[#F4F4F5]">Sign out of Console</p>
            <p className="mt-0.5 text-xs text-zinc-400">
              Ends your dashboard session and revokes the browser refresh cookie.
            </p>
          </div>
          {confirmSignOut ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-rose-400 font-medium">Are you sure?</span>
              <Button variant="danger" size="sm" onClick={handleSignOut}>
                <LogOut className="h-3.5 w-3.5" /> Yes, sign out
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setConfirmSignOut(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => setConfirmSignOut(true)}>
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </Button>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

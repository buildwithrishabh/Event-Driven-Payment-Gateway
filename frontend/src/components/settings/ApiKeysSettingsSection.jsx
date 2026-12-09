import { useEffect, useState } from "react";
import { KeyRound, RefreshCw, Trash2 } from "lucide-react";
import { generateApiKey, revokeApiKey } from "../../lib/api.js";
import { formatDate } from "../../lib/format.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import AlertBanner from "../ui/AlertBanner.jsx";
import Button from "../ui/Button.jsx";
import CopyButton from "../ui/CopyButton.jsx";
import Input from "../ui/Input.jsx";

export default function ApiKeysSettingsSection() {
  const { merchant, accessToken, refresh } = useAuth();
  const toast = useToast();

  const [revealedKey, setRevealedKey] = useState("");
  const [busyAction, setBusyAction] = useState(""); // "" | "generate" | "revoke"
  const [confirmAction, setConfirmAction] = useState(""); // "" | "rotate" | "revoke"
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const hasApiKey = Boolean(merchant?.hasApiKey);
  const canManageKey = Boolean(merchant?.isEmailVerified);

  // Clear one-time raw key and password when leaving this section
  useEffect(
    () => () => {
      setRevealedKey("");
      setPassword("");
      setPasswordError("");
    },
    [],
  );

  function openConfirm(action) {
    setConfirmAction(action);
    setPassword("");
    setPasswordError("");
  }

  function closeConfirm() {
    setConfirmAction("");
    setPassword("");
    setPasswordError("");
  }

  async function handleGenerateInitial() {
    if (busyAction || !accessToken) return;
    setBusyAction("generate");
    try {
      const { data } = await generateApiKey(accessToken);
      setRevealedKey(data.apiKey);
      await refresh();
      toast.success(
        "API key generated",
        "Copy your key now — it will not be shown again.",
      );
    } catch (err) {
      toast.error("Could not generate API key", err.message);
    } finally {
      setBusyAction("");
    }
  }

  async function handleConfirmAction(event) {
    event.preventDefault();
    if (busyAction || !accessToken) return;

    if (!password.trim()) {
      setPasswordError("Please enter your account password to continue.");
      return;
    }

    const action = confirmAction;
    setBusyAction(action === "rotate" ? "generate" : "revoke");
    setPasswordError("");

    try {
      if (action === "rotate") {
        const { data } = await generateApiKey(accessToken, password);
        setRevealedKey(data.apiKey);
        await refresh();
        toast.success(
          "API key rotated",
          "Copy your key now — it will not be shown again.",
        );
      } else {
        await revokeApiKey(accessToken, password);
        setRevealedKey("");
        await refresh();
        toast.success(
          "API key revoked",
          "Server requests using the old key are now blocked.",
        );
      }
      closeConfirm();
    } catch (err) {
      if (err.status === 401) {
        setPasswordError(err.message);
      } else {
        toast.error(
          action === "rotate"
            ? "Could not rotate API key"
            : "Could not revoke API key",
          err.message,
        );
      }
    } finally {
      setBusyAction("");
    }
  }

  const maskedKey = hasApiKey
    ? `${merchant.apiKeyPrefix}${"•".repeat(16)}${merchant.apiKeyLast4}`
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-fin-border pb-3">
        <div>
          <h2 className="text-sm font-semibold text-fin-primary">Server API key</h2>
          <p className="mt-0.5 text-xs text-fin-secondary">
            Authenticate backend requests using the{" "}
            <code className="font-mono text-fin-primary">x-api-key</code> header. Keys are
            SHA-256 hashed at rest and revocable immediately.
          </p>
        </div>
        <span
          className={`chip ${
            hasApiKey
              ? "border-emerald-500/25 bg-emerald-500/10 text-[#34D399]"
              : "border-fin-border bg-fin-inset text-fin-muted"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              hasApiKey ? "bg-[#34D399]" : "bg-fin-muted"
            }`}
          />
          {hasApiKey ? "Active" : "Not generated"}
        </span>
      </div>

      {!canManageKey && (
        <AlertBanner
          tone="warning"
          title="Email verification required"
          description="Verify your business email address before generating or rotating a server API key."
        />
      )}

      {revealedKey && (
        <div className="space-y-3">
          <AlertBanner
            tone="warning"
            title="Save your API key now"
            description="For security, this full key is only shown once. Store it in your server environment variables."
          />
          <div className="flex items-center gap-2 rounded-lg border border-teal-400/30 bg-fin-inset p-3.5">
            <code className="min-w-0 flex-1 break-all font-mono text-xs font-medium text-[#5EEAD4]">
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
        <div className="space-y-4">
          <div className="grid gap-3 rounded-lg border border-fin-border bg-fin-inset p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div className="min-w-0 space-y-1">
              <p className="text-[11px] font-medium uppercase tracking-wider text-fin-muted">
                Masked Key
              </p>
              <code className="block break-all font-mono text-xs font-medium text-fin-primary">
                {maskedKey}
              </code>
            </div>
            <div className="sm:text-right">
              <p className="text-[11px] font-medium uppercase tracking-wider text-fin-muted">
                Created
              </p>
              <p className="mt-1 font-mono text-xs text-fin-secondary">
                {merchant.apiKeyCreatedAt ? formatDate(merchant.apiKeyCreatedAt) : "Active"}
              </p>
            </div>
          </div>

          {confirmAction ? (
            <form
              onSubmit={handleConfirmAction}
              className="space-y-3 rounded-lg border border-fin-border bg-fin-inset p-4"
            >
              <p className="text-xs font-medium text-[#FBBF24]">
                {confirmAction === "rotate"
                  ? "Rotating immediately invalidates your current API key. Enter your password to confirm."
                  : "Revoking immediately blocks all x-api-key requests. Enter your password to confirm."}
              </p>

              <Input
                type="password"
                label="Account password"
                placeholder="Enter your password"
                autoComplete="current-password"
                autoFocus
                value={password}
                error={passwordError}
                disabled={Boolean(busyAction)}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (passwordError) setPasswordError("");
                }}
              />

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="submit"
                  variant={confirmAction === "revoke" ? "danger" : "primary"}
                  size="sm"
                  loading={Boolean(busyAction)}
                  disabled={!password.trim() || Boolean(busyAction)}
                >
                  {confirmAction === "rotate" ? "Confirm rotation" : "Confirm revocation"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={Boolean(busyAction)}
                  onClick={closeConfirm}
                >
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                disabled={!canManageKey || Boolean(busyAction)}
                onClick={() => openConfirm("rotate")}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Rotate API key
              </Button>
              <Button
                variant="danger"
                size="sm"
                disabled={Boolean(busyAction)}
                onClick={() => openConfirm("revoke")}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Revoke key
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-lg border border-dashed border-fin-border bg-fin-inset p-4 text-xs leading-relaxed text-fin-secondary">
            No server API key generated yet. Generate one when you are ready to call ClearLedger
            from your backend.
          </div>
          <Button
            size="sm"
            loading={busyAction === "generate"}
            disabled={!canManageKey || Boolean(busyAction)}
            onClick={handleGenerateInitial}
          >
            <KeyRound className="h-3.5 w-3.5" />
            Generate API key
          </Button>
        </div>
      )}
    </div>
  );
}

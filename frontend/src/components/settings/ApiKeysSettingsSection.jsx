import { useEffect, useState } from "react";
import { KeyRound, RefreshCw, Trash2 } from "lucide-react";
import { generateApiKey, revokeApiKey } from "../../lib/api.js";
import { formatDate } from "../../lib/format.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import AlertBanner from "../ui/AlertBanner.jsx";
import Button from "../ui/Button.jsx";
import CopyButton from "../ui/CopyButton.jsx";
import PasswordConfirmModal from "./PasswordConfirmModal.jsx";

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
          "API key replaced",
          "Copy your new key now — it will not be shown again.",
        );
      } else {
        await revokeApiKey(accessToken, password);
        setRevealedKey("");
        await refresh();
        toast.success(
          "API key disabled",
          "Any website or server using the old key can no longer create payments.",
        );
      }
      closeConfirm();
    } catch (err) {
      if (err.status === 401 && /password/i.test(err.message || "")) {
        setPasswordError(err.message);
      } else {
        toast.error(
          action === "rotate"
            ? "Could not replace API key"
            : "Could not disable API key",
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
          <h2 className="text-sm font-semibold text-fin-primary">Developer API key</h2>
          <p className="mt-0.5 text-xs text-fin-secondary">
            Used by your website or app to create payments automatically. Keep this key private —
            you can replace or disable it anytime.{" "}
            <span className="text-fin-muted">
              (Developers: pass via the{" "}
              <code className="font-mono text-fin-primary">x-api-key</code> header.)
            </span>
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
          description="Verify your business email address before creating or replacing an API key."
        />
      )}

      {revealedKey && (
        <div className="space-y-3">
          <AlertBanner
            tone="warning"
            title="Save your API key now"
            description="For security, this full key is only shown once. Save it in a secure place or share it with your developer."
          />
          <div className="flex items-center gap-2 rounded-lg border border-[#3B82F6]/35 bg-fin-inset p-3.5">
            <code className="min-w-0 flex-1 break-all font-mono text-xs font-medium text-[#60A5FA]">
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
                Active Key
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

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              disabled={!canManageKey || Boolean(busyAction)}
              onClick={() => openConfirm("rotate")}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Replace API key
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={Boolean(busyAction)}
              onClick={() => openConfirm("revoke")}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Disable key
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-lg border border-dashed border-fin-border bg-fin-inset p-4 text-xs leading-relaxed text-fin-secondary">
            No API key created yet. You only need one if a developer is connecting ClearLedger to
            your website or app — you can still create payment links directly from the Payments page.
          </div>
          <Button
            size="sm"
            loading={busyAction === "generate"}
            disabled={!canManageKey || Boolean(busyAction)}
            onClick={handleGenerateInitial}
          >
            <KeyRound className="h-3.5 w-3.5" />
            Create API key
          </Button>
        </div>
      )}

      <PasswordConfirmModal
        isOpen={Boolean(confirmAction)}
        mode={confirmAction}
        password={password}
        error={passwordError}
        loading={Boolean(busyAction)}
        onPasswordChange={(val) => {
          setPassword(val);
          if (passwordError) setPasswordError("");
        }}
        onConfirm={handleConfirmAction}
        onClose={closeConfirm}
      />
    </div>
  );
}

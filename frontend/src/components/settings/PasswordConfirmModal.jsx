import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Eye, EyeOff, KeyRound, ShieldAlert, X } from "lucide-react";
import Button from "../ui/Button.jsx";
import Input from "../ui/Input.jsx";

export default function PasswordConfirmModal({
  isOpen,
  mode, // "rotate" | "revoke"
  title,
  subtitle,
  warning,
  confirmLabel,
  password,
  error,
  loading = false,
  onPasswordChange,
  onConfirm,
  onClose,
}) {
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setShowPassword(false);
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(e) {
      if (e.key === "Escape" && !loading) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const isRevoke = mode === "revoke";

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 animate-fade-in overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/50 dark:bg-black/75 backdrop-blur-sm transition-opacity"
        onClick={() => {
          if (!loading) onClose();
        }}
        aria-hidden="true"
      />

      {/* Modal Dialog */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="password-confirm-title"
        className="relative z-10 w-full max-w-md overflow-hidden rounded-xl border border-fin-border bg-fin-card shadow-pop animate-scale-in"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-fin-border bg-fin-chrome px-5 py-4">
          <div className="flex items-center gap-3">
            <span
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border ${
                isRevoke
                  ? "border-rose-500/25 bg-rose-500/10 text-[#FB7185]"
                  : "border-[#6366F1]/30 bg-[#6366F1]/15 text-[#6366F1]"
              }`}
            >
              {isRevoke ? (
                <ShieldAlert className="h-4 w-4" />
              ) : (
                <KeyRound className="h-4 w-4" />
              )}
            </span>
            <div>
              <h2
                id="password-confirm-title"
                className="text-sm font-semibold text-fin-primary"
              >
                {title || (isRevoke ? "Disable API key" : "Replace API key")}
              </h2>
              <p className="mt-0.5 text-xs text-fin-secondary">
                {subtitle ||
                  (isRevoke
                    ? "Confirm your password to disable this key."
                    : "Confirm your password to create a new key.")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close dialog"
            className="grid h-10 w-10 sm:h-8 sm:w-8 shrink-0 place-items-center rounded-lg text-fin-muted transition-colors hover:bg-fin-navActive hover:text-fin-primary disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={onConfirm} className="space-y-4 p-5">
          <div
            className={`rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed ${
              isRevoke
                ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/25 dark:bg-rose-500/[0.07] dark:text-rose-200/90"
                : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/[0.07] dark:text-amber-200/90"
            }`}
          >
            {warning ||
              (isRevoke
                ? "Any website or app using this API key will immediately stop being able to create payments."
                : "Your current API key will stop working as soon as the new key is created.")}
          </div>

          <Input
            type={showPassword ? "text" : "password"}
            label="Account password"
            placeholder="Enter your password"
            autoComplete="current-password"
            autoFocus
            required
            value={password}
            error={error}
            disabled={loading}
            onChange={(e) => onPasswordChange(e.target.value)}
            suffix={
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="grid h-9 w-9 sm:h-7 sm:w-7 place-items-center rounded-md text-fin-muted transition-colors hover:bg-fin-inset hover:text-fin-primary"
              >
                {showPassword ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
            }
          />

          {/* Footer */}
          <div className="flex flex-col-reverse gap-2 border-t border-fin-border pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={loading}
              onClick={onClose}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={isRevoke ? "danger" : "primary"}
              size="sm"
              loading={loading}
              disabled={!password.trim() || loading}
              className="w-full sm:w-auto"
            >
              {confirmLabel || (isRevoke ? "Confirm revocation" : "Confirm rotation")}
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

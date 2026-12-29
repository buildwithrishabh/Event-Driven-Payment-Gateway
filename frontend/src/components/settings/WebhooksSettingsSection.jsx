import { useEffect, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, KeyRound } from "lucide-react";
import { API_BASE_URL, rotateWebhookSecret, updateWebhookUrl } from "../../lib/api.js";
import { useAuth } from "../../context/AuthContext.jsx";
import AlertBanner from "../ui/AlertBanner.jsx";
import Badge from "../ui/Badge.jsx";
import Button from "../ui/Button.jsx";
import CopyButton from "../ui/CopyButton.jsx";
import Input from "../ui/Input.jsx";
import PasswordConfirmModal from "./PasswordConfirmModal.jsx";

const EVENT_SAMPLE = `{
  "event": "payment.succeeded",
  "data": {
    "paymentId": "<PAYMENT_ID>",
    "amount": 249900,
    "currency": "INR",
    "status": "SUCCEEDED"
  }
}`;

function EndpointRow({ label, value, configured = true }) {
  return (
    <div className="rounded-lg border border-fin-border bg-fin-inset px-4 py-3">
      <p className="text-[11px] font-medium uppercase tracking-wider text-fin-muted">{label}</p>
      <div className="mt-1.5 flex items-center justify-between gap-3">
        <code
          className={`min-w-0 break-all font-mono text-xs sm:text-sm ${
            configured ? "text-fin-primary" : "text-fin-muted"
          }`}
        >
          {value}
        </code>
        {configured && (
          <CopyButton value={value} showLabel={false} label={`Copy ${label.toLowerCase()}`} />
        )}
      </div>
    </div>
  );
}

export default function WebhooksSettingsSection() {
  const { merchant, accessToken, reloadProfile } = useAuth();
  const outboundUrl = merchant?.webhookUrl || "";
  const inboundUrl = `${API_BASE_URL}/v1/webhooks/razorpay`;

  const [urlInput, setUrlInput] = useState(outboundUrl);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [rotateOpen, setRotateOpen] = useState(false);
  const [rotatePassword, setRotatePassword] = useState("");
  const [rotateError, setRotateError] = useState("");
  const [rotating, setRotating] = useState(false);
  const [revealedSecret, setRevealedSecret] = useState("");

  useEffect(() => {
    setUrlInput(outboundUrl);
  }, [outboundUrl]);

  async function handleConfirmRotate(e) {
    e.preventDefault();
    if (!rotatePassword.trim()) return;
    setRotateError("");
    setRotating(true);
    try {
      const { data } = await rotateWebhookSecret(accessToken, rotatePassword);
      await reloadProfile();
      setRevealedSecret(data.webhookSecret || "");
      setRotateOpen(false);
      setRotatePassword("");
      setSuccess(data.message || "Webhook signing secret rotated.");
    } catch (err) {
      setRotateError(err.message || "Failed to rotate webhook signing secret.");
    } finally {
      setRotating(false);
    }
  }

  const isDirty = urlInput.trim() !== outboundUrl;

  async function handleSave(e) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);
    try {
      const { data } = await updateWebhookUrl(accessToken, urlInput.trim());
      await reloadProfile();
      setSuccess(data.message || "Webhook URL updated successfully");
    } catch (err) {
      setError(err.message || "Failed to update webhook URL");
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove() {
    setError("");
    setSuccess("");
    setSaving(true);
    try {
      const { data } = await updateWebhookUrl(accessToken, "");
      await reloadProfile();
      setUrlInput("");
      setSuccess(data.message || "Webhook URL removed");
    } catch (err) {
      setError(err.message || "Failed to remove webhook URL");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* 1. Outbound Merchant Destination */}
      <section aria-labelledby="outbound-webhook-heading" className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-fin-border pb-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border border-fin-border bg-fin-inset text-[#6366F1]">
              <ArrowUpFromLine className="h-3.5 w-3.5" />
            </span>
            <div>
              <h2 id="outbound-webhook-heading" className="text-sm font-semibold text-fin-primary">
                Payment notification URL (Webhooks)
              </h2>
              <p className="mt-0.5 text-xs text-fin-secondary">
                Receive automatic updates on your store&apos;s server whenever a customer completes or
                fails a payment.
              </p>
            </div>
          </div>
          <Badge tone={outboundUrl ? "success" : "neutral"} dot>
            {outboundUrl ? "Configured" : "Not Set"}
          </Badge>
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          <Input
            label="Notification URL (optional)"
            type="url"
            placeholder="https://your-store.com/webhooks/clearledger"
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              if (error) setError("");
              if (success) setSuccess("");
            }}
            hint="Only needed if your website or app automatically updates orders after payment. Must be a public https:// address."
            disabled={saving}
          />

          {error && <AlertBanner tone="error" description={error} />}
          {success && <AlertBanner tone="success" description={success} />}

          <div className="flex flex-wrap items-center gap-2.5">
            <Button type="submit" variant="primary" size="md" loading={saving} disabled={!isDirty}>
              {outboundUrl ? "Update webhook URL" : "Save webhook URL"}
            </Button>
            {outboundUrl && (
              <Button
                type="button"
                variant="danger"
                size="md"
                disabled={saving}
                onClick={handleRemove}
              >
                Remove URL
              </Button>
            )}
          </div>
        </form>

        {outboundUrl && (
          <EndpointRow label="Active Destination URL" value={outboundUrl} configured />
        )}

        {/* Signing Secret Rotation */}
        <div className="rounded-xl border border-fin-border bg-fin-inset p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border border-fin-border bg-fin-card text-[#4338CA] dark:text-[#818CF8]">
                <KeyRound className="h-3.5 w-3.5" />
              </span>
              <div>
                <p className="text-xs font-semibold text-fin-primary">
                  Webhook signing secret
                </p>
                <p className="mt-0.5 text-xs text-fin-secondary">
                  Used to sign every outbound request with{" "}
                  <code className="font-mono text-[#4338CA] dark:text-[#818CF8]">
                    x-signature
                  </code>
                  . Rotate if lost or compromised.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={merchant?.hasWebhookSecret ? "success" : "neutral"} dot>
                {merchant?.hasWebhookSecret ? "Active" : "Missing"}
              </Badge>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setRotateError("");
                  setRotatePassword("");
                  setRotateOpen(true);
                }}
              >
                Rotate secret
              </Button>
            </div>
          </div>

          {revealedSecret && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-500/25 dark:bg-amber-500/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                  Save this signing secret now — it will not be shown again
                </p>
                <CopyButton value={revealedSecret} label="Copy secret" showLabel />
              </div>
              <code className="block break-all rounded-md border border-fin-border bg-fin-card px-3 py-2 font-mono text-xs text-[#4338CA] dark:text-[#818CF8]">
                {revealedSecret}
              </code>
            </div>
          )}
        </div>

        <PasswordConfirmModal
          isOpen={rotateOpen}
          mode="rotate"
          title="Rotate webhook signing secret"
          subtitle="Confirm your password to generate a new signing secret."
          warning="Your previous signing secret will stop working immediately. Update your receiving backend's environment variable after rotating."
          confirmLabel="Rotate signing secret"
          password={rotatePassword}
          error={rotateError}
          loading={rotating}
          onPasswordChange={(val) => {
            setRotatePassword(val);
            if (rotateError) setRotateError("");
          }}
          onConfirm={handleConfirmRotate}
          onClose={() => {
            setRotateOpen(false);
            setRotatePassword("");
            setRotateError("");
          }}
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-fin-border bg-fin-inset p-3.5 text-xs space-y-1.5">
            <p className="font-semibold text-fin-primary flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-[#6366F1]" />
              Automatic retries
            </p>
            <p className="text-fin-secondary leading-relaxed">
              If your server is temporarily unreachable, ClearLedger automatically retries sending
              the payment update.
            </p>
          </div>
          <div className="rounded-lg border border-fin-border bg-fin-inset p-3.5 text-xs space-y-1.5">
            <p className="font-semibold text-fin-primary">Updates sent</p>
            <p className="text-fin-secondary leading-relaxed">
              Sends alerts for{" "}
              <code className="font-mono text-[#6366F1] font-medium">payment.succeeded</code> and{" "}
              <code className="font-mono text-[#6366F1] font-medium">payment.failed</code>.
            </p>
          </div>
        </div>

        <details className="group rounded-lg border border-fin-border bg-fin-inset p-3.5 transition-colors">
          <summary className="flex cursor-pointer items-center justify-between text-xs font-semibold text-fin-primary select-none">
            <span>Developer details: verifying signatures &amp; sample payload</span>
            <span className="text-fin-muted transition group-open:rotate-180">▾</span>
          </summary>
          <div className="mt-3 space-y-3 text-xs text-fin-secondary">
            <p className="leading-relaxed">
              Every outbound request includes an HMAC-SHA256 digest in the{" "}
              <code className="font-mono rounded border border-fin-border bg-fin-card px-1.5 py-0.5 text-[#6366F1]">
                x-signature
              </code>{" "}
              header. Verify it against your merchant webhook secret before processing.
            </p>
            <div className="relative overflow-hidden rounded-lg border border-fin-border bg-fin-canvas p-3.5">
              <div className="absolute right-2.5 top-2.5">
                <CopyButton value={EVENT_SAMPLE} showLabel={false} label="Copy payload" />
              </div>
              <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-fin-secondary">
                <code>{EVENT_SAMPLE}</code>
              </pre>
            </div>
          </div>
        </details>
      </section>

      {/* 2. Inbound Razorpay Webhook */}
      <section
        aria-labelledby="inbound-webhook-heading"
        className="space-y-4 border-t border-fin-border pt-7"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-fin-border pb-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border border-fin-border bg-fin-inset text-[#34D399]">
              <ArrowDownToLine className="h-3.5 w-3.5" />
            </span>
            <div>
              <h2 id="inbound-webhook-heading" className="text-sm font-semibold text-fin-primary">
                Razorpay payment sync (Advanced)
              </h2>
              <p className="mt-0.5 text-xs text-fin-secondary">
                Address where Razorpay sends payment confirmations back to ClearLedger.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-[#34D399]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
            Ready
          </span>
        </div>

        <EndpointRow label="ClearLedger Listener URL" value={inboundUrl} />

        <div className="rounded-lg border border-fin-border bg-fin-inset p-3.5 text-xs space-y-1.5">
          <p className="font-semibold text-fin-primary">Razorpay dashboard setup</p>
          <p className="text-fin-secondary leading-relaxed">
            Add this URL in your Razorpay Dashboard and enable:{" "}
            <code className="font-mono text-fin-primary font-medium">payment.captured</code>,{" "}
            <code className="font-mono text-fin-primary font-medium">order.paid</code>, and{" "}
            <code className="font-mono text-fin-primary font-medium">payment.failed</code>.
          </p>
        </div>

        <details className="group rounded-lg border border-fin-border bg-fin-inset p-3.5 transition-colors">
          <summary className="flex cursor-pointer items-center justify-between text-xs font-semibold text-fin-primary select-none">
            <span>Signature verification details</span>
            <span className="text-fin-muted transition group-open:rotate-180">▾</span>
          </summary>
          <div className="mt-3 text-xs text-fin-secondary leading-relaxed">
            Inbound requests are verified against the raw request body via the{" "}
            <code className="font-mono rounded border border-fin-border bg-fin-card px-1.5 py-0.5 text-[#6366F1]">
              x-razorpay-signature
            </code>{" "}
            HMAC header before any ledger credit or payment status update is committed.
          </div>
        </details>
      </section>
    </div>
  );
}

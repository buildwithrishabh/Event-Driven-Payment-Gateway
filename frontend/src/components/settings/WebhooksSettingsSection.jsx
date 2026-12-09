import { ArrowDownToLine, ArrowUpFromLine } from "lucide-react";
import { API_BASE_URL } from "../../lib/api.js";
import { useAuth } from "../../context/AuthContext.jsx";
import Badge from "../ui/Badge.jsx";
import CopyButton from "../ui/CopyButton.jsx";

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
  const { merchant } = useAuth();
  const outboundUrl = merchant?.webhookUrl;
  const inboundUrl = `${API_BASE_URL}/v1/webhooks/razorpay`;

  return (
    <div className="space-y-8">
      {/* 1. Outbound Merchant Destination */}
      <section aria-labelledby="outbound-webhook-heading" className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-fin-border pb-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border border-fin-border bg-fin-inset text-[#2DD4BF]">
              <ArrowUpFromLine className="h-3.5 w-3.5" />
            </span>
            <div>
              <h2 id="outbound-webhook-heading" className="text-sm font-semibold text-fin-primary">
                Merchant destination URL
              </h2>
              <p className="mt-0.5 text-xs text-fin-secondary">
                Outbound endpoint where ClearLedger dispatches signed payment lifecycle events.
              </p>
            </div>
          </div>
          <Badge tone={outboundUrl ? "success" : "neutral"} dot>
            {outboundUrl ? "Configured" : "Not Set"}
          </Badge>
        </div>

        <EndpointRow
          label="Destination URL"
          value={outboundUrl || "No webhook URL configured during store registration"}
          configured={Boolean(outboundUrl)}
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-fin-border bg-fin-inset p-3.5 text-xs space-y-1.5">
            <p className="font-semibold text-fin-primary flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2DD4BF]" />
              Delivery guarantees
            </p>
            <p className="text-fin-secondary leading-relaxed">
              Queued via BullMQ with exponential backoff and SSRF validation before dispatch.
            </p>
          </div>
          <div className="rounded-lg border border-fin-border bg-fin-inset p-3.5 text-xs space-y-1.5">
            <p className="font-semibold text-fin-primary">Supported events</p>
            <p className="text-fin-secondary leading-relaxed">
              Dispatches{" "}
              <code className="font-mono text-[#2DD4BF] font-medium">payment.succeeded</code> and{" "}
              <code className="font-mono text-[#2DD4BF] font-medium">payment.failed</code>.
            </p>
          </div>
        </div>

        <p className="text-[11px] text-fin-muted">
          Destination URLs are registered at onboarding and protected against private-network SSRF.
        </p>

        <details className="group rounded-lg border border-fin-border bg-fin-inset p-3.5 transition-colors">
          <summary className="flex cursor-pointer items-center justify-between text-xs font-semibold text-fin-primary select-none">
            <span>Verifying signatures &amp; sample payload</span>
            <span className="text-fin-muted transition group-open:rotate-180">▾</span>
          </summary>
          <div className="mt-3 space-y-3 text-xs text-fin-secondary">
            <p className="leading-relaxed">
              Every outbound request includes an HMAC-SHA256 digest in the{" "}
              <code className="font-mono rounded border border-fin-border bg-fin-card px-1.5 py-0.5 text-[#2DD4BF]">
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
                Razorpay inbound webhook
              </h2>
              <p className="mt-0.5 text-xs text-fin-secondary">
                Gateway listener endpoint for upstream Razorpay payment callbacks.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-[#34D399]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
            Ready
          </span>
        </div>

        <EndpointRow label="Gateway Inbound Webhook URL" value={inboundUrl} />

        <div className="rounded-lg border border-fin-border bg-fin-inset p-3.5 text-xs space-y-1.5">
          <p className="font-semibold text-fin-primary">Processor configuration</p>
          <p className="text-fin-secondary leading-relaxed">
            Subscribe this URL in your Razorpay Dashboard to:{" "}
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
            <code className="font-mono rounded border border-fin-border bg-fin-card px-1.5 py-0.5 text-[#2DD4BF]">
              x-razorpay-signature
            </code>{" "}
            HMAC header before any ledger credit or payment status update is committed.
          </div>
        </details>
      </section>
    </div>
  );
}

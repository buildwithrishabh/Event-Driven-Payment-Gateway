import { ArrowDownToLine, ArrowUpFromLine } from "lucide-react";
import { API_BASE_URL } from "../lib/api.js";
import { useAuth } from "../context/AuthContext.jsx";
import PageHeader from "../components/ui/PageHeader.jsx";
import Badge from "../components/ui/Badge.jsx";
import CopyButton from "../components/ui/CopyButton.jsx";
import { Card, CardBody, CardHeader } from "../components/ui/Card.jsx";

const EVENT_SAMPLE = `{
  "event": "payment.succeeded",
  "data": {
    "paymentId": "<PAYMENT_ID>",
    "amount": 0,
    "currency": "INR",
    "status": "SUCCEEDED"
  }
}`;

function Endpoint({ label, value, configured = true }) {
  return (
    <div className="rounded-xl border border-fin-border bg-fin-inset p-3.5">
      <p className="text-xs font-medium text-fin-secondary">{label}</p>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <code className="min-w-0 break-all font-mono text-sm text-fin-primary">{value}</code>
        {configured && <CopyButton value={value} showLabel={false} label={`Copy ${label.toLowerCase()}`} />}
      </div>
    </div>
  );
}

export default function WebhooksPage() {
  const { merchant } = useAuth();
  const outboundUrl = merchant?.webhookUrl;
  const inboundUrl = `${API_BASE_URL}/v1/webhooks/razorpay`;

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Store Alerts (Webhooks)"
        description="Automatically notify your website or app whenever a customer payment succeeds or fails."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Outbound Merchant Webhook Card */}
        <Card className="flex flex-col">
          <CardHeader
            title="Your store notification URL"
            description="Where ClearLedger sends real-time payment updates."
            icon={ArrowUpFromLine}
            action={
              <Badge tone={outboundUrl ? "success" : "neutral"} dot>
                {outboundUrl ? "Configured" : "Not Set"}
              </Badge>
            }
          />
          <CardBody className="flex-1 space-y-5 p-4 sm:p-6">
            <Endpoint
              label="Merchant Destination URL"
              value={outboundUrl || "No webhook URL configured"}
              configured={Boolean(outboundUrl)}
            />

            <div className="rounded-xl border border-fin-border bg-fin-inset p-4 text-xs text-fin-secondary space-y-2">
              <p className="font-semibold text-fin-primary flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#6366F1]" />
                Delivery Guarantees
              </p>
              <p className="text-fin-secondary leading-relaxed">
                Events dispatched: <code className="font-mono text-[#6366F1] font-semibold">payment.succeeded</code>,{" "}
                <code className="font-mono text-[#6366F1] font-semibold">payment.failed</code>, and{" "}
                <code className="font-mono text-[#6366F1] font-semibold">refund.succeeded</code>.
              </p>
            </div>

            <details className="group rounded-xl border border-fin-border bg-fin-inset p-4 transition-colors">
              <summary className="flex cursor-pointer items-center justify-between text-xs font-semibold text-fin-primary select-none">
                <span>For developers: verifying alerts &amp; sample payload</span>
                <span className="text-fin-muted transition group-open:rotate-180">▾</span>
              </summary>
              <div className="mt-3.5 space-y-3 text-xs text-fin-secondary">
                <p className="leading-relaxed">
                  Every dispatch includes an HMAC-SHA256 signature in the{" "}
                  <code className="font-mono rounded border border-fin-border bg-fin-card px-1.5 py-0.5 text-[#6366F1]">
                    x-signature
                  </code>{" "}
                  header. Validate it against your merchant secret.
                </p>
                <div className="relative overflow-hidden rounded-xl border border-fin-border bg-fin-canvas p-4">
                  <div className="absolute right-2.5 top-2.5">
                    <CopyButton
                      value={EVENT_SAMPLE}
                      showLabel={false}
                      label="Copy payload"
                    />
                  </div>
                  <pre className="overflow-x-auto text-[11px] leading-relaxed text-fin-primary font-mono">
                    <code>{EVENT_SAMPLE}</code>
                  </pre>
                </div>
              </div>
            </details>
          </CardBody>
        </Card>

        {/* Inbound Provider Webhook Card */}
        <Card className="flex flex-col">
          <CardHeader
            title="Payment provider listener (Razorpay)"
            description="Razorpay sends payment confirmation updates to this address."
            icon={ArrowDownToLine}
            action={
              <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                Ready
              </span>
            }
          />
          <CardBody className="flex-1 space-y-5 p-4 sm:p-6">
            <Endpoint label="Gateway Inbound Webhook URL" value={inboundUrl} />

            <div className="rounded-xl border border-fin-border bg-fin-inset p-4 text-xs text-fin-secondary space-y-2">
              <p className="font-semibold text-fin-primary flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                Processor Configuration
              </p>
              <p className="text-fin-secondary leading-relaxed">
                Configure this webhook in your Razorpay Dashboard with events:{" "}
                <code className="font-mono text-fin-primary font-semibold">payment.captured</code>,{" "}
                <code className="font-mono text-fin-primary font-semibold">order.paid</code>,{" "}
                <code className="font-mono text-fin-primary font-semibold">payment.failed</code>,{" "}
                <code className="font-mono text-fin-primary font-semibold">payout.processed</code>,{" "}
                <code className="font-mono text-fin-primary font-semibold">payout.failed</code>, and{" "}
                <code className="font-mono text-fin-primary font-semibold">payout.reversed</code>.
              </p>
            </div>

            <details className="group rounded-xl border border-fin-border bg-fin-inset p-4 transition-colors">
              <summary className="flex cursor-pointer items-center justify-between text-xs font-semibold text-fin-primary select-none">
                <span>Verification details</span>
                <span className="text-fin-muted transition group-open:rotate-180">▾</span>
              </summary>
              <div className="mt-3.5 space-y-2 text-xs text-fin-secondary leading-relaxed">
                <p>
                  Inbound requests are verified automatically via the{" "}
                  <code className="font-mono rounded border border-fin-border bg-fin-card px-1.5 py-0.5 text-[#6366F1]">
                    x-razorpay-signature
                  </code>{" "}
                  HMAC header before committing double-entry records.
                </p>
              </div>
            </details>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

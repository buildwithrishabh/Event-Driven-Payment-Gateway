import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CreditCard, Send, ShieldCheck, User, X } from "lucide-react";
import { createPayment } from "../../lib/api.js";
import {
  generateIdempotencyKey,
  shortId,
  toMinorUnits,
} from "../../lib/format.js";
import { saveSessionPayment } from "../../lib/paymentStore.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import AlertBanner from "../ui/AlertBanner.jsx";
import Button from "../ui/Button.jsx";
import Input from "../ui/Input.jsx";
import Select from "../ui/Select.jsx";

const EXPIRY_OPTIONS = [
  { value: "none", label: "No expiry" },
  { value: "15m", label: "15 minutes" },
  { value: "1h", label: "1 hour" },
  { value: "24h", label: "24 hours" },
  { value: "7d", label: "7 days" },
];

const EXPIRY_MS_MAP = {
  "15m": 15 * 60 * 1000,
  "1h": 60 * 60 * 1000,
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
};

const INITIAL_FORM = {
  amount: "",
  currency: "INR",
  customerName: "",
  customerEmail: "",
  customerPhone: "",
  description: "",
  expiresIn: "none",
};

export default function CreatePaymentDrawer({ isOpen, onClose, onCreated }) {
  const { accessToken, merchant } = useAuth();
  const toast = useToast();

  const [form, setForm] = useState(INITIAL_FORM);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    generateIdempotencyKey("pay"),
  );
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const minorAmount = toMinorUnits(form.amount, form.currency);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(e) {
      if (e.key === "Escape" && !submitting) onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  function update(field) {
    return (event) => {
      setForm((current) => ({ ...current, [field]: event.target.value }));
      setErrors((current) => ({ ...current, [field]: undefined }));
      if (apiError) setApiError("");
    };
  }

  function validate() {
    const next = {};
    if (!form.amount || !Number.isFinite(Number(form.amount))) {
      next.amount = "Enter a valid amount.";
    } else if (!Number.isFinite(minorAmount) || minorAmount < 100) {
      next.amount = "Minimum payment amount is ₹1.00.";
    }
    if (!form.customerName || form.customerName.trim().length < 2) {
      next.customerName = "Enter customer name (at least 2 chars).";
    }
    if (
      !form.customerEmail ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.customerEmail.trim())
    ) {
      next.customerEmail = "Enter a valid email address.";
    }
    if (
      form.customerPhone.trim() &&
      form.customerPhone.replace(/\D/g, "").length < 7
    ) {
      next.customerPhone = "Enter a valid phone number.";
    }
    if (form.description.trim().length > 140) {
      next.description = "Description must be 140 characters or fewer.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!validate() || submitting) return;
    setSubmitting(true);
    setApiError("");
    try {
      const description = form.description.trim();
      const expiresAt =
        form.expiresIn !== "none" && EXPIRY_MS_MAP[form.expiresIn]
          ? new Date(Date.now() + EXPIRY_MS_MAP[form.expiresIn]).toISOString()
          : null;

      const { data, idempotentReplay } = await createPayment(
        {
          amount: minorAmount,
          currency: form.currency,
          customerName: form.customerName.trim(),
          customerEmail: form.customerEmail.trim(),
          ...(form.customerPhone.trim()
            ? { customerPhone: form.customerPhone.trim() }
            : {}),
          ...(expiresAt ? { expiresAt } : {}),
        },
        accessToken,
        idempotencyKey,
      );

      saveSessionPayment(
        {
          ...data,
          merchantId: merchant?._id || data.merchantId,
          customerName: form.customerName.trim(),
          customerEmail: form.customerEmail.trim(),
          customerPhone: form.customerPhone.trim(),
          ...(description ? { description } : {}),
          ...(expiresAt ? { expiresAt } : {}),
        },
        merchant?._id,
      );

      if (idempotentReplay) {
        toast.warning(
          "Existing payment returned",
          `Payment ${shortId(data.paymentId)} was already created.`,
        );
      } else {
        toast.success("Payment created", `Payment ${shortId(data.paymentId)}`);
      }

      setIdempotencyKey(generateIdempotencyKey("pay"));
      setForm(INITIAL_FORM);
      setErrors({});
      onCreated?.({
        payment: data,
        replay: idempotentReplay,
        description,
        expiresAt,
      });
      onClose();
    } catch (error) {
      const msg = error.message || "Could not create payment.";
      setApiError(msg);
      toast.error("Payment failed", msg);
    } finally {
      setSubmitting(false);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-payment-drawer-title"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close create payment drawer"
        onClick={() => {
          if (!submitting) onClose();
        }}
        className="fixed inset-0 bg-slate-900/35 dark:bg-black/65 backdrop-blur-[2px] transition-opacity"
      />

      {/* Drawer Panel: full-screen on mobile, right-side drawer on desktop */}
      <aside className="relative z-10 flex h-[100dvh] max-h-[100dvh] w-full flex-col border-l border-fin-border bg-fin-card shadow-2xl sm:max-w-[500px]">
        {/* Fixed Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-fin-border bg-fin-chrome px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-fin-border bg-fin-inset text-[#4338CA] dark:text-[#6366F1]">
              <CreditCard className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="create-payment-drawer-title"
                className="text-sm font-semibold text-fin-primary"
              >
                Create Payment Link
              </h2>
              <p className="text-xs text-fin-secondary">
                Generate a hosted INR checkout link for your customer.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!submitting) onClose();
            }}
            disabled={submitting}
            aria-label="Close drawer"
            className="grid h-10 w-10 sm:h-8 sm:w-8 shrink-0 place-items-center rounded-md border border-transparent text-fin-muted transition-colors hover:border-fin-border hover:bg-fin-inset hover:text-fin-primary disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Form */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-1 min-h-0 flex-col overflow-hidden"
          noValidate
        >
          <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
            {apiError && (
              <AlertBanner
                tone="error"
                title="Could not create payment"
                description={apiError}
              />
            )}

            {/* Group 1: Payment Details */}
            <section className="space-y-3.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-fin-muted">
                <CreditCard className="h-3.5 w-3.5" />
                <span>Payment Details</span>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <Input
                  label="Amount (INR)"
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="0.01"
                  prefix="₹"
                  placeholder="100.00"
                  value={form.amount}
                  onChange={update("amount")}
                  error={errors.amount}
                  hint="Minimum ₹1.00"
                  required
                  autoFocus
                />
                <Select
                  label="Currency"
                  value="INR"
                  disabled
                  hint="Domestic payments only"
                >
                  <option
                    value="INR"
                    className="bg-white text-slate-900 dark:bg-fin-card dark:text-fin-primary"
                  >
                    INR (₹)
                  </option>
                </Select>
              </div>

              <Select
                label="Link expiry (optional)"
                value={form.expiresIn}
                onChange={update("expiresIn")}
              >
                {EXPIRY_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-white text-slate-900 dark:bg-fin-card dark:text-fin-primary"
                  >
                    {opt.label}
                  </option>
                ))}
              </Select>

              <Input
                label="Payment description (optional)"
                type="text"
                placeholder="e.g., Invoice #1042 — Annual Pro Plan"
                value={form.description}
                onChange={update("description")}
                error={errors.description}
                hint="Shown on your receipt and payment summary (max 140 chars)"
                maxLength={140}
              />
            </section>

            {/* Group 2: Customer Details */}
            <section className="space-y-3.5 border-t border-fin-border pt-5">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-fin-muted">
                <User className="h-3.5 w-3.5" />
                <span>Customer Details</span>
              </div>

              <Input
                label="Customer name"
                type="text"
                placeholder="Rishabh Sharma"
                value={form.customerName}
                onChange={update("customerName")}
                error={errors.customerName}
                required
              />

              <div className="grid gap-3.5 sm:grid-cols-2">
                <Input
                  label="Customer email"
                  type="email"
                  placeholder="customer@example.com"
                  value={form.customerEmail}
                  onChange={update("customerEmail")}
                  error={errors.customerEmail}
                  required
                />
                <Input
                  label="Phone number (optional)"
                  type="tel"
                  placeholder="+91 9876543210"
                  value={form.customerPhone}
                  onChange={update("customerPhone")}
                  error={errors.customerPhone}
                />
              </div>
            </section>

            {/* Group 3: Duplicate-Charge Protection */}
            <section className="border-t border-fin-border pt-5">
              <details className="group rounded-lg border border-fin-border bg-fin-inset/60 p-3.5 transition-colors">
                <summary className="flex cursor-pointer items-center justify-between text-xs font-medium text-fin-primary select-none">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#4338CA] dark:text-[#6366F1]" />
                    Advanced: Duplicate-charge protection
                  </span>
                  <span className="text-fin-muted transition group-open:rotate-180">
                    ▾
                  </span>
                </summary>
                <div className="mt-3 space-y-2 text-xs text-fin-secondary">
                  <p>
                    This idempotency key prevents accidental double-charges if
                    your connection drops during submission.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <code className="min-w-0 flex-1 break-all rounded border border-fin-border bg-fin-card px-2.5 py-1.5 font-mono text-[11px] text-fin-primary">
                      {idempotencyKey}
                    </code>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        setIdempotencyKey(generateIdempotencyKey("pay"))
                      }
                    >
                      Generate new
                    </Button>
                  </div>
                </div>
              </details>
            </section>
          </div>

          {/* Sticky Footer */}
          <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-fin-border bg-fin-chrome px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={onClose}
              disabled={submitting}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={submitting}
              className="w-full sm:w-auto"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? "Creating payment…" : "Create Payment"}
            </Button>
          </div>
        </form>
      </aside>
    </div>,
    document.body,
  );
}

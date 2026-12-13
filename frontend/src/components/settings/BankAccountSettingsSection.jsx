import { useState } from "react";
import { Landmark, ShieldCheck } from "lucide-react";
import { updateBankAccount } from "../../lib/api.js";
import { KYC_STATUS_STYLES, statusStyle } from "../../lib/constants.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import AlertBanner from "../ui/AlertBanner.jsx";
import Button from "../ui/Button.jsx";
import Input from "../ui/Input.jsx";
import { InfoRow } from "../ui/InfoRow.jsx";

export default function BankAccountSettingsSection() {
  const { merchant, accessToken, reloadProfile } = useAuth();
  const toast = useToast();

  const [beneficiaryName, setBeneficiaryName] = useState(
    merchant?.bankAccount?.beneficiaryName || "",
  );
  const [accountNumber, setAccountNumber] = useState("");
  const [ifsc, setIfsc] = useState(merchant?.bankAccount?.ifsc || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const kycStyle = statusStyle(KYC_STATUS_STYLES, merchant?.kycStatus || "PENDING");
  const feePercent =
    typeof merchant?.commissionRateBps === "number"
      ? `${(merchant.commissionRateBps / 100).toFixed(2)}%`
      : "2.00%";

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (!beneficiaryName.trim() || !accountNumber.trim() || !ifsc.trim()) {
      setError("Please fill in beneficiary name, account number, and IFSC code.");
      return;
    }

    setSaving(true);
    try {
      await updateBankAccount(accessToken, {
        beneficiaryName: beneficiaryName.trim(),
        accountNumber: accountNumber.trim(),
        ifsc: ifsc.trim().toUpperCase(),
      });
      setAccountNumber("");
      toast.success("Bank account saved", "Your encrypted settlement details are up to date.");
      if (reloadProfile) await reloadProfile();
    } catch (err) {
      const msg = err.message || "Failed to update bank account.";
      setError(msg);
      toast.error("Could not save bank details", msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* KYC & Fee Overview */}
      <section aria-labelledby="kyc-overview-heading">
        <div className="border-b border-fin-border pb-3">
          <h2 id="kyc-overview-heading" className="text-sm font-semibold text-fin-primary">
            KYC & Payout Eligibility
          </h2>
          <p className="mt-0.5 text-xs text-fin-secondary">
            Verified merchants can request bank settlements from their available ledger balance.
          </p>
        </div>

        <dl className="divide-y divide-fin-border">
          <InfoRow label="KYC Status">
            <span className={`chip ${kycStyle.className}`}>{kycStyle.label}</span>
          </InfoRow>
          <InfoRow label="Platform Commission Rate" value={feePercent} />
          <InfoRow label="Current Account">
            {merchant?.bankAccount?.ifsc ? (
              <span className="font-mono text-xs text-fin-primary">
                {merchant.bankAccount.beneficiaryName} · {merchant.bankAccount.ifsc}
                {merchant.bankAccount.accountNumberLast4
                  ? ` · ••••${merchant.bankAccount.accountNumberLast4}`
                  : ""}
              </span>
            ) : (
              <span className="text-xs text-fin-muted">Not configured</span>
            )}
          </InfoRow>
        </dl>
      </section>

      {merchant?.kycStatus !== "VERIFIED" && (
        <AlertBanner
          tone="warning"
          title="KYC verification required for payouts"
          description="You can save your settlement bank details below now. Payout requests unlock as soon as your account KYC is marked as Verified."
        />
      )}

      {/* Bank Account Form */}
      <section aria-labelledby="bank-form-heading" className="border-t border-fin-border pt-6">
        <div className="mb-4 flex items-start gap-3">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-fin-border bg-fin-inset text-[#2DD4BF]">
            <Landmark className="h-4 w-4" />
          </div>
          <div>
            <h2 id="bank-form-heading" className="text-sm font-semibold text-fin-primary">
              Settlement Bank Account
            </h2>
            <p className="mt-0.5 text-xs text-fin-secondary">
              Account numbers are encrypted at rest with AES-256-GCM before storage.
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4">
            <AlertBanner
              tone="error"
              title="Could not save bank details"
              description={error}
            />
          </div>
        )}

        <form onSubmit={handleSubmit} className="max-w-lg space-y-4">
          <Input
            id="bank-beneficiary"
            label="Beneficiary Name"
            placeholder="Acme Technologies Pvt Ltd"
            value={beneficiaryName}
            onChange={(e) => setBeneficiaryName(e.target.value)}
            required
          />
          <Input
            id="bank-account-number"
            label="Account Number"
            type="password"
            placeholder="Enter bank account number"
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            required
          />
          <Input
            id="bank-ifsc"
            label="IFSC Code"
            placeholder="HDFC0001234"
            value={ifsc}
            onChange={(e) => setIfsc(e.target.value.toUpperCase())}
            maxLength={11}
            required
          />

          <div className="flex items-center gap-3 pt-1">
            <Button type="submit" variant="primary" size="sm" loading={saving}>
              <ShieldCheck className="h-3.5 w-3.5" />
              Save bank account
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

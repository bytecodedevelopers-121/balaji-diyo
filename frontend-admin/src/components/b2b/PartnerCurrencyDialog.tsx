import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Select } from "@/components/ui/Select";
import { PageModal as Modal } from "@/components/ui/PageModal";
import { AdminButton } from "@/components/b2b/admin-kit";
import { usePartnerDecision } from "@/hooks/queries/useB2B";
import { getDetailedErrorMessage } from "@/lib/apiError";
import { toast } from "@/lib/toast";
import type { PriceCurrency } from "@/services/b2b.service";

const OPTIONS = [
  { value: "NPR", label: "NPR · Nepalese rupee" },
  { value: "INR", label: "INR · Indian rupee" },
  { value: "USD", label: "USD · US dollar" },
];

/**
 * Changes an agency's settlement currency. There is no FX conversion, so the server only allows it
 * while no money is open in the current one; the error explains why otherwise.
 */
export function PartnerCurrencyDialog({ partnerId, current, onClose }: { partnerId: string; current: string; onClose: () => void }) {
  const decide = usePartnerDecision(partnerId);
  const [currency, setCurrency] = useState<PriceCurrency>((OPTIONS.some((o) => o.value === current) ? current : "USD") as PriceCurrency);
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    setError(null);
    decide.mutate({ currency }, {
      onSuccess: () => { toast.success(`Settlement currency set to ${currency}`); onClose(); },
      onError: (e) => setError(getDetailedErrorMessage(e)),
    });
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Change settlement currency"
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <AdminButton variant="secondary" onClick={onClose} disabled={decide.isPending}>Cancel</AdminButton>
          <AdminButton isLoading={decide.isPending} disabled={currency === current} onClick={save}>Change currency</AdminButton>
        </div>
      }
    >
      <div className="space-y-3">
        {error && <Alert variant="error" message={error} />}
        <p className="text-sm text-slate-600">
          The agency's wallet, invoices and new bookings use this currency. It can only book packages that have a price in it, so set those on the Pricing tab.
          Existing bookings keep the currency they were made in.
        </p>
        <Select label="Settlement currency" options={OPTIONS} value={currency} onChange={(e) => setCurrency(e.target.value as PriceCurrency)} hint="Allowed only while the wallet is empty and there are no unpaid bookings or receipts to verify." />
      </div>
    </Modal>
  );
}

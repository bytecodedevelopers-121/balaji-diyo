import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Input } from "@/components/ui/Input";
import { PageModal as Modal } from "@/components/ui/PageModal";
import { Select } from "@/components/ui/Select";
import { AdminButton } from "@/components/b2b/admin-kit";
import { formatMoney, fromCents, parseAmount, toCents } from "@/components/b2b/b2b-helpers";
import { useB2BAction } from "@/hooks/queries/useB2BOps";
import { b2bFinanceOps } from "@/services/b2b-ops.service";
import { getDetailedErrorMessage } from "@/lib/apiError";
import type { RecordSettlementInput } from "@/types/b2b";

type EntryKind = "CREDIT" | "DEBIT" | "COMMISSION";
const KINDS: { value: EntryKind; label: string }[] = [
  { value: "CREDIT", label: "Add money" }, { value: "DEBIT", label: "Deduct money" }, { value: "COMMISSION", label: "Pay commission" },
];
const REF = /^[A-Za-z0-9._:-]{1,64}$/;
const newRef = () => `ADJ-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`.toUpperCase();

/** Posts a permanent entry to an agency's wallet. */
export function WalletAdjustDialog({ partner, balance, onClose }: { partner: { id: string; legalName: string; currency: string }; balance: string; onClose: () => void }) {
  const record = useB2BAction((body: RecordSettlementInput) => b2bFinanceOps.record(partner.id, body));
  // Sent when no reference is typed, and kept for as long as the form is open: a retry after a lost connection can't post twice.
  const [fallbackRef] = useState(newRef);
  const [kind, setKind] = useState<EntryKind>("CREDIT");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [reference, setReference] = useState("");
  const [errors, setErrors] = useState<{ amount?: string; description?: string; reference?: string }>({});

  const clear = (field: keyof typeof errors) => setErrors((e) => ({ ...e, [field]: undefined }));

  const value = parseAmount(amount);
  const after = toCents(balance) + (kind === "DEBIT" ? -1 : 1) * (value ? toCents(value) : 0);

  const submit = () => {
    const e: typeof errors = {};
    if (!value) e.amount = "Enter an amount above zero, with at most 2 decimals.";
    else if (after < 0) e.amount = `The wallet holds only ${formatMoney(balance, partner.currency)}.`;
    if (description.trim().length < 3) e.description = "Say what this entry is for (at least 3 characters).";
    if (reference.trim() && !REF.test(reference.trim())) e.reference = "Use up to 64 letters, digits and . _ : - only.";
    setErrors(e);
    if (Object.keys(e).length || !value) return;
    const common = { amount: value, description: description.trim(), settlementRef: reference.trim() || fallbackRef };
    record.mutate(kind === "COMMISSION" ? { kind: "COMMISSION_CREDIT", ...common } : { kind: "ADJUSTMENT", direction: kind, ...common }, { onSuccess: onClose });
  };

  return (
    <Modal isOpen onClose={() => { if (!record.isPending) onClose(); }} title="Adjust wallet" size="sm"
      footer={<div className="flex justify-end gap-2"><AdminButton variant="secondary" onClick={onClose} disabled={record.isPending}>Cancel</AdminButton><AdminButton onClick={submit} isLoading={record.isPending}>Post entry</AdminButton></div>}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600"><span className="font-medium text-slate-900">{partner.legalName}</span> holds {formatMoney(balance, partner.currency)}.</p>
        {record.error && <Alert variant="error" message={getDetailedErrorMessage(record.error)} />}
        <Select label="Entry" value={kind} options={KINDS} onChange={(e) => { setKind(e.target.value as EntryKind); clear("amount"); }} />
        <Input label={`Amount (${partner.currency})`} required inputMode="decimal" value={amount} error={errors.amount} onChange={(e) => { setAmount(e.target.value); clear("amount"); }} hint={value && after >= 0 ? `Balance after this entry: ${formatMoney(fromCents(after), partner.currency)}` : undefined} />
        <Input label="Description" required maxLength={500} value={description} error={errors.description} onChange={(e) => { setDescription(e.target.value); clear("description"); }} hint="The agency sees this in its wallet history." />
        <Input label="Reference (optional)" value={reference} error={errors.reference} onChange={(e) => { setReference(e.target.value); clear("reference"); }} hint="For example a bank transaction id. The same reference can only be posted once." />
        <Alert variant="info" message={kind === "DEBIT" ? "Entries can't be edited or deleted. To undo one, post the opposite entry." : "Entries can't be edited or deleted. If the agency has unpaid bookings, money added here pays them off straight away."} />
      </div>
    </Modal>
  );
}

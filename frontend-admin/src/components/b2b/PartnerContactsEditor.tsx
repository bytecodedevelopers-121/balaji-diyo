import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import type { PartnerContact } from "@/types/b2b";
import { isValidPhone } from "@/lib/contact-fields";

export const emptyContact = (isPrimary = false): PartnerContact => ({ name: "", designation: "", phone: "", email: "", isPrimary });

/** Returns a message for the first invalid contact, or null. Fully blank rows are ignored by `cleanContacts`. */
export function validateContacts(list: PartnerContact[]): string | null {
  for (const [i, c] of cleanContacts(list).entries()) {
    const n = `Contact ${i + 1}`;
    if (!c.name.trim()) return `${n}: name is required.`;
    if (!c.designation.trim()) return `${n}: position / designation is required.`;
    if (!c.phone?.trim() && !c.email?.trim()) return `${n}: add a phone number or an email.`;
    if (c.phone?.trim() && !isValidPhone(c.phone)) return `${n}: enter a valid phone number.`;
    if (c.email?.trim() && !/^\S+@\S+\.\S+$/.test(c.email.trim())) return `${n}: enter a valid email.`;
  }
  return null;
}

export const cleanContacts = (list: PartnerContact[]): PartnerContact[] =>
  list.filter((c) => c.name.trim() || c.designation.trim() || c.phone?.trim() || c.email?.trim());

/** Editable list of an agency's contact persons. Exactly one is the primary contact. */
export function PartnerContactsEditor({ value, onChange, disabled }: { value: PartnerContact[]; onChange: (v: PartnerContact[]) => void; disabled?: boolean }) {
  const update = (i: number, patch: Partial<PartnerContact>) => onChange(value.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const setPrimary = (i: number) => onChange(value.map((c, j) => ({ ...c, isPrimary: j === i })));
  const remove = (i: number) => {
    const next = value.filter((_, j) => j !== i);
    if (next.length > 0 && !next.some((c) => c.isPrimary)) next[0] = { ...next[0], isPrimary: true };
    onChange(next);
  };
  return (
    <div className="space-y-3">
      {value.length === 0 && <p className="text-sm text-gray-500">No contact persons yet.</p>}
      {value.map((c, i) => (
        <fieldset key={c.id ?? `new-${i}`} className="rounded-lg border border-gray-200 p-3">
          <legend className="sr-only">Contact {i + 1}</legend>
          <div className="mb-2 flex items-center justify-between">
            <label className="flex items-center gap-1.5 text-xs text-gray-600"><input type="radio" name="primary-contact" checked={c.isPrimary} disabled={disabled} onChange={() => setPrimary(i)} /> Primary contact</label>
            <Button variant="ghost" size="sm" disabled={disabled} onClick={() => remove(i)}>Remove</Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Name" required value={c.name} disabled={disabled} onChange={(e) => update(i, { name: e.target.value })} />
            <Input label="Position / designation" required value={c.designation} disabled={disabled} onChange={(e) => update(i, { designation: e.target.value })} />
            <Input label="Phone" value={c.phone ?? ""} disabled={disabled} onChange={(e) => update(i, { phone: e.target.value })} />
            <Input label="Email" type="email" value={c.email ?? ""} disabled={disabled} onChange={(e) => update(i, { email: e.target.value })} />
          </div>
        </fieldset>
      ))}
      <Button variant="outline" size="sm" disabled={disabled || value.length >= 20} onClick={() => onChange([...value, emptyContact(value.length === 0)])}>+ Add contact person</Button>
    </div>
  );
}

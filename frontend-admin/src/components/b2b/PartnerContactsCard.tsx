import { useState } from "react";
import { AdminButton, AdminCard, Pill } from "@/components/b2b/admin-kit";
import { Alert } from "@/components/ui/Alert";
import { PartnerContactsEditor } from "@/components/b2b/PartnerContactsEditor";
import { cleanContacts, validateContacts } from "@/lib/partner-contacts";
import { useSavePartnerContacts } from "@/hooks/queries/useB2B";
import { getDetailedErrorMessage } from "@/lib/apiError";
import type { PartnerContact } from "@/types/b2b";

/** An agency's contact persons: read-only list with an Edit mode to add, update and remove entries. */
export function PartnerContactsCard({ partnerId, contacts, canEdit }: { partnerId: string; contacts: PartnerContact[]; canEdit: boolean }) {
  const save = useSavePartnerContacts(partnerId);
  const [draft, setDraft] = useState<PartnerContact[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (!draft) return;
    const problem = validateContacts(draft);
    if (problem) return setError(problem);
    setError(null);
    save.mutate(cleanContacts(draft), { onSuccess: () => setDraft(null), onError: (e) => setError(getDetailedErrorMessage(e)) });
  };

  return (
    <AdminCard className="p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900">Contact persons <span className="font-normal tabular-nums text-slate-400">{contacts.length}</span></h2>
        {canEdit && !draft && <AdminButton variant="secondary" size="sm" onClick={() => { setError(null); setDraft(contacts.map((c) => ({ ...c }))); }}>{contacts.length ? "Edit contacts" : "Add contacts"}</AdminButton>}
      </div>
      {error && <div className="mb-3"><Alert variant="error" message={error} /></div>}
      {draft ? (
        <>
          <PartnerContactsEditor value={draft} onChange={setDraft} disabled={save.isPending} />
          <div className="mt-4 flex justify-end gap-2">
            <AdminButton variant="ghost" onClick={() => { setDraft(null); setError(null); }}>Cancel</AdminButton>
            <AdminButton onClick={submit} isLoading={save.isPending}>Save contacts</AdminButton>
          </div>
        </>
      ) : contacts.length === 0 ? (
        <p className="text-sm text-slate-500">No contact persons recorded.</p>
      ) : (
        <ul className="divide-y divide-slate-100 text-sm">
          {contacts.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span><span className="font-medium text-slate-900">{c.name}</span> <span className="text-slate-500">· {c.designation}</span></span>
              <span className="flex items-center gap-3 text-[13px] text-slate-600">
                {c.phone && <span className="tabular-nums">{c.phone}</span>}{c.email && <span>{c.email}</span>}
                {c.isPrimary && <Pill tone="slate" dot={false}>Primary</Pill>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </AdminCard>
  );
}

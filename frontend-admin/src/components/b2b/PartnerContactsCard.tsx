import { useState } from "react";
import { PageCard } from "@/components/layout/PageCard";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { PartnerContactsEditor, cleanContacts, validateContacts } from "@/components/b2b/PartnerContactsEditor";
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
    <PageCard>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold text-gray-900">Contact persons ({contacts.length})</h2>
        {canEdit && !draft && <Button variant="outline" size="sm" onClick={() => { setError(null); setDraft(contacts.map((c) => ({ ...c }))); }}>{contacts.length ? "Edit contacts" : "Add contacts"}</Button>}
      </div>
      {error && <div className="mb-3"><Alert variant="error" message={error} /></div>}
      {draft ? (
        <>
          <PartnerContactsEditor value={draft} onChange={setDraft} disabled={save.isPending} />
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => { setDraft(null); setError(null); }}>Cancel</Button>
            <Button onClick={submit} isLoading={save.isPending}>Save contacts</Button>
          </div>
        </>
      ) : contacts.length === 0 ? (
        <p className="text-sm text-gray-500">No contact persons recorded.</p>
      ) : (
        <ul className="divide-y divide-gray-100 text-sm">
          {contacts.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span><span className="font-medium text-gray-900">{c.name}</span> <span className="text-gray-500">· {c.designation}</span></span>
              <span className="flex items-center gap-3 text-gray-700">
                {c.phone && <span>{c.phone}</span>}{c.email && <span>{c.email}</span>}
                {c.isPrimary && <Badge label="Primary" variant="green" size="sm" />}
              </span>
            </li>
          ))}
        </ul>
      )}
    </PageCard>
  );
}

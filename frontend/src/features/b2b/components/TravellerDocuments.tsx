"use client";

import { Plus, Trash2 } from "lucide-react";
import { errorMessage, portal } from "../lib/api";
import { Btn, Input } from "./ui";
import type { BookingTraveller, DraftDocument, TravellerInput } from "../types";

/** Must match the backend's uploadTravellerDocument limit (config/multer.ts). */
export const MAX_DOC_BYTES = 10 * 1024 * 1024;
export const DOC_NAME_MAX = 100;
/** The API allows 12 per traveller; this leaves room for the passport, back page and photo asked for later. */
const MAX_DRAFTS = 9;
/** Row keys only. crypto.randomUUID is missing on plain-http hosts. */
let nextId = 1;

/** What is wrong with one document row, or null. */
export const draftProblem = (d: DraftDocument): { name?: string; file?: string } | null => {
  const p = {
    ...(!d.name.trim() ? { name: "Enter a document name" } : {}),
    ...(!d.file ? { file: "Choose a file" } : d.file.size > MAX_DOC_BYTES ? { file: "This file is larger than 10 MB" } : {}),
  };
  return Object.keys(p).length ? p : null;
};

/** Named documents for one traveller, kept in the form and uploaded once the booking exists. */
export function TravellerDocuments({ documents, onChange, disabled, showErrors }: { documents: DraftDocument[]; onChange: (d: DraftDocument[]) => void; disabled?: boolean; showErrors?: boolean }) {
  const update = (id: string, patch: Partial<DraftDocument>) => onChange(documents.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  return (
    <div className="rounded-lg border border-dashed border-(--b2b-hairline) p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm"><span className="font-medium text-neutral-800">Documents</span> <span className="text-neutral-500">· optional, max 10 MB per file</span></p>
        <Btn type="button" size="sm" variant="outline" disabled={disabled || documents.length >= MAX_DRAFTS} onClick={() => onChange([...documents, { id: `doc-${nextId++}`, name: "", file: null }])}><Plus className="size-3.5" aria-hidden="true" />Add document</Btn>
      </div>
      {documents.length > 0 && (
        <ul className="mt-3 space-y-3">
          {documents.map((d, i) => {
            const problem = draftProblem(d);
            // An oversized file is reported at once; blanks only after the user tries to submit.
            const fileError = d.file || showErrors ? problem?.file : undefined;
            return (
              <li key={d.id} className="grid items-start gap-3 sm:grid-cols-[1fr_1fr_auto]">
                <Input label="Document name" required maxLength={DOC_NAME_MAX} placeholder="e.g. Travel insurance" value={d.name} disabled={disabled} error={showErrors ? problem?.name : undefined} onChange={(e) => update(d.id, { name: e.target.value })} />
                <Input label="File" type="file" required disabled={disabled} error={fileError} onChange={(e) => update(d.id, { file: e.target.files?.[0] ?? null })} />
                <button type="button" disabled={disabled} aria-label={`Remove document ${d.name.trim() || i + 1}`} onClick={() => onChange(documents.filter((x) => x.id !== d.id))} className="rounded-lg p-2.5 text-neutral-500 hover:bg-neutral-100 hover:text-red-600 disabled:opacity-50 sm:mt-6"><Trash2 className="size-4" aria-hidden="true" /></button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export const uploadNamedDocument = (bookingId: string, travellerId: string, name: string, file: File) => {
  const form = new FormData();
  form.append("docType", "OTHER");
  form.append("name", name.trim());
  form.append("file", file);
  return portal.upload(`bookings/${bookingId}/travellers/${travellerId}/documents`, form);
};

/**
 * Uploads every document picked at checkout to the booking just made. The booking already stands, so a failed
 * upload is reported (one line each) instead of thrown.
 */
export async function uploadDraftDocuments(bookingId: string, rows: TravellerInput[], saved: BookingTraveller[]): Promise<string[]> {
  const failed: string[] = [];
  // The API returns the lead first, so rows are matched by who they are, not by position.
  const left = [...saved];
  const same = (a: string | null | undefined, b: string | null | undefined) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();
  for (const row of rows) {
    const at = left.findIndex((t) => same(t.fullName, row.fullName) && same(t.email, row.email) && same(t.passportNo, row.passportNo) && t.isLead === !!row.isLead);
    const traveller = at >= 0 ? left.splice(at, 1)[0] : undefined;
    for (const d of row.documents ?? []) {
      if (!d.file) continue;
      try {
        if (!traveller) throw new Error("Traveller not found on the booking");
        await uploadNamedDocument(bookingId, traveller.id, d.name, d.file);
      } catch (e) {
        failed.push(`${row.fullName.trim()} – ${d.name.trim()}: ${errorMessage(e)}`);
      }
    }
  }
  return failed;
}

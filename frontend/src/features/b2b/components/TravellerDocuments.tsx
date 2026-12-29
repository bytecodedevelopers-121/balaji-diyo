"use client";

import { Plus, Trash2 } from "lucide-react";
import { errorMessage, portal } from "../lib/api";
import { Btn, Input, Select } from "./ui";
import { TRAVELLER_DOC_LABELS, type BookingTraveller, type DraftDocument, type IdentityDraft, type TravellerInput } from "../types";

/** Must match the backend's uploadTravellerDocument limit (config/multer.ts). */
export const MAX_DOC_BYTES = 10 * 1024 * 1024;
export const DOC_NAME_MAX = 100;
/** The API allows 12 per traveller; this leaves room for the passport, back page and photo asked for later. */
const MAX_DRAFTS = 9;
/** Row keys only. crypto.randomUUID is missing on plain-http hosts. */
let nextId = 1;

/** What the backend accepts for the fixed document types (it also checks the file's content). */
export const DOC_ACCEPT = "application/pdf,image/jpeg,image/png,image/webp";
export const PASSPORT_NOTE = "Every traveller's passport is required. We can't approve the booking without it.";

/** Mirrors the backend: Indian nationals can travel on an Aadhaar / voter ID, except on trips that need a passport. */
const idProofAllowed = (nationality: string) => /^(india|indian|in)$/i.test(nationality.trim());
/** The compulsory document as it will be sent; an ID proof falls back to passport when the nationality rules it out. */
export const identityOf = (t: TravellerInput): IdentityDraft => {
  const d = t.identityDoc ?? { docType: "PASSPORT_FRONT", file: null };
  return idProofAllowed(t.nationality) ? d : { ...d, docType: "PASSPORT_FRONT" };
};

/** What is wrong with the compulsory document, or null. */
export const identityProblem = (t: TravellerInput): string | null => {
  const { file, docType } = identityOf(t);
  if (!file) return docType === "ID_PROOF" ? "Upload the ID proof" : "Upload the passport photo page";
  if (!DOC_ACCEPT.split(",").includes(file.type)) return "Use a PDF, JPG, PNG or WebP file";
  return file.size > MAX_DOC_BYTES ? "This file is larger than 10 MB" : null;
};

/** The compulsory passport upload for one traveller. */
export function IdentityDocument({ t, onChange, disabled, error }: { t: TravellerInput; onChange: (d: IdentityDraft) => void; disabled?: boolean; error?: string }) {
  const doc = identityOf(t);
  const choice = idProofAllowed(t.nationality);
  return (
    <div className="space-y-3 rounded-lg border border-(--b2b-hairline) p-3">
      <div>
        <p className="text-sm font-medium text-neutral-800">{choice ? "Passport or ID document" : "Passport document"}<span className="ml-0.5 text-red-500">*</span></p>
        <p className="mt-0.5 text-xs text-neutral-500">
          {PASSPORT_NOTE} Upload a clear scan or photo of the page with the name, photo, passport number and expiry date.
          {choice && " Indian nationals can use an Aadhaar or voter ID instead, except on trips that need a passport, such as Kailash."}
        </p>
      </div>
      <div className="grid items-start gap-3 sm:grid-cols-2">
        {choice && <Select label="Document" value={doc.docType} disabled={disabled} options={(["PASSPORT_FRONT", "ID_PROOF"] as const).map((v) => ({ value: v, label: TRAVELLER_DOC_LABELS[v] }))} onChange={(e) => onChange({ ...doc, docType: e.target.value as IdentityDraft["docType"] })} />}
        <Input label={TRAVELLER_DOC_LABELS[doc.docType]} type="file" required accept={DOC_ACCEPT} disabled={disabled} error={error ?? (doc.file ? identityProblem(t) ?? undefined : undefined)} hint="PDF, JPG, PNG or WebP, max 10 MB" onChange={(e) => onChange({ ...doc, file: e.target.files?.[0] ?? null })} />
      </div>
    </div>
  );
}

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
        <p className="text-sm"><span className="font-medium text-neutral-800">Other documents</span> <span className="text-neutral-500">· optional, max 10 MB per file</span></p>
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

const uploadIdentityDocument = (bookingId: string, travellerId: string, docType: IdentityDraft["docType"], file: File) => {
  const form = new FormData();
  form.append("docType", docType);
  form.append("file", file);
  return portal.upload(`bookings/${bookingId}/travellers/${travellerId}/documents`, form);
};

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
    const identity = identityOf(row);
    if (identity.file) {
      try {
        if (!traveller) throw new Error("Traveller not found on the booking");
        await uploadIdentityDocument(bookingId, traveller.id, identity.docType, identity.file);
      } catch (e) {
        failed.push(`${row.fullName.trim()} – ${TRAVELLER_DOC_LABELS[identity.docType]}: ${errorMessage(e)}`);
      }
    }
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

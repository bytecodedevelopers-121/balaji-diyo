"use client";

import { useState } from "react";
import { Check, ChevronDown, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { portal, useQuery, type Page } from "../lib/api";
import { Input, Select } from "./ui";
import { CountryFields } from "./CountryFields";
import { IdentityDocument, TravellerDocuments, draftProblem, identityProblem } from "./TravellerDocuments";
import type { IdType, SavedClient, TravellerInput } from "../types";

export const ID_TYPES: { value: IdType; label: string }[] = [
  { value: "PASSPORT", label: "Passport" }, { value: "AADHAAR", label: "Aadhaar" }, { value: "VOTER_ID", label: "Voter ID" }, { value: "NATIONAL_ID", label: "National ID" },
];

export const emptyTraveller = (isLead = false): TravellerInput => ({ fullName: "", email: "", gender: "", nationality: "", countryCode: "", mobileNumber: "", passportNo: "", isLead });

/** Grows/shrinks the list to `count`, keeping typed data and exactly one lead. */
export function resizeTravellers(list: TravellerInput[], count: number): TravellerInput[] {
  const next = list.slice(0, count);
  while (next.length < count) next.push(emptyTraveller(next.length === 0));
  if (!next.some((t) => t.isLead) && next[0]) next[0] = { ...next[0], isLead: true };
  return next;
}

export type TravellerField = "fullName" | "email" | "nationality" | "countryCode" | "mobileNumber" | "passportNo" | "gender" | "identityDoc" | "documents";
export interface TravellerRules { requireGender?: boolean; /** Each traveller needs a passport (or accepted ID) file. */ requireDocuments?: boolean }
export type TravellerErrors = Partial<Record<TravellerField, string>>[];

/** Per-field problems for each traveller (empty objects when a traveller is complete). */
export function travellerErrors(list: TravellerInput[], opts: TravellerRules = {}): TravellerErrors {
  return list.map((t) => {
    const e: Partial<Record<TravellerField, string>> = {};
    if (!t.fullName.trim()) e.fullName = "Full name is required";
    if (!/^\S+@\S+\.\S+$/.test(t.email.trim())) e.email = t.email.trim() ? "Enter a valid email" : "Email is required";
    if (t.nationality.trim().length < 2) e.nationality = "Nationality is required";
    if (!t.countryCode.trim()) e.countryCode = "Country code is required";
    if (!t.mobileNumber?.trim()) e.mobileNumber = "Mobile number is required";
    if (!t.passportNo?.trim()) e.passportNo = "Passport / ID number is required";
    if (opts.requireGender && !t.gender?.trim()) e.gender = "Gender is required";
    const identity = opts.requireDocuments ? identityProblem(t) : null;
    if (identity) e.identityDoc = identity;
    if (t.documents?.some(draftProblem)) e.documents = "Give each document a name and a file up to 10 MB";
    return e;
  });
}

const FIELD_LABEL: Record<TravellerField, string> = { fullName: "full name", email: "email", nationality: "nationality", countryCode: "country code", mobileNumber: "mobile number", passportNo: "passport / ID number", gender: "gender", identityDoc: "a valid passport document", documents: "a document name or valid file" };

/** First problem as one sentence ("Traveller 2: email is required."), or null when every traveller is complete. */
export function validateTravellers(list: TravellerInput[], opts: TravellerRules = {}): string | null {
  const errs = travellerErrors(list, opts);
  const bad = errs.filter((e) => Object.keys(e).length > 0).length;
  if (!bad) return null;
  const i = errs.findIndex((e) => Object.keys(e).length > 0);
  const fields = (Object.keys(errs[i]) as TravellerField[]).map((f) => FIELD_LABEL[f]);
  return `Traveller ${i + 1} is missing ${fields.join(", ")}${bad > 1 ? ` (and ${bad - 1} more ${bad - 1 === 1 ? "traveller needs" : "travellers need"} attention)` : ""}.`;
}

/** Drops blank optional fields so the API doesn't see "" as a value. */
export const cleanTravellers = (list: TravellerInput[]): TravellerInput[] =>
  list.map((t) => ({
    fullName: t.fullName.trim(), email: t.email.trim(), nationality: t.nationality.trim(), countryCode: t.countryCode.trim(), isLead: !!t.isLead,
    ...(t.gender?.trim() ? { gender: t.gender.trim() } : {}),
    ...(t.mobileNumber?.trim() ? { mobileNumber: t.mobileNumber.trim() } : {}),
    ...(t.passportNo?.trim() ? { passportNo: t.passportNo.trim() } : {}),
    ...(t.dateOfBirth ? { dateOfBirth: t.dateOfBirth } : {}),
    ...(t.passportExpiry ? { passportExpiry: t.passportExpiry } : {}),
    ...(t.idType ? { idType: t.idType } : {}),
    ...(t.emergencyContact?.trim() ? { emergencyContact: t.emergencyContact.trim() } : {}),
    ...(t.dietary?.trim() ? { dietary: t.dietary.trim() } : {}),
  }));

/** Pre-fills a pilgrim from one this agency has booked before. */
function ClientPicker({ onPick, disabled }: { onPick: (t: Partial<TravellerInput>) => void; disabled?: boolean }) {
  const clients = useQuery<Page<SavedClient>>("client-picker", () => portal.get("clients", { perPage: 100 }));
  const [busy, setBusy] = useState(false);
  const items = clients.data?.items ?? [];
  if (items.length === 0) return null;
  return (
    <select
      aria-label="Fill from a saved client"
      disabled={disabled || busy}
      value=""
      className="rounded-lg border border-(--b2b-hairline) bg-white px-2 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
      onChange={async (e) => {
        if (!e.target.value) return;
        setBusy(true);
        try {
          const c = await portal.get<Record<string, string | null>>(`clients/${e.target.value}`);
          onPick({
            fullName: c.fullName ?? "", email: c.email ?? "", gender: c.gender ?? "", nationality: c.nationality ?? "", countryCode: c.countryCode ?? "", mobileNumber: c.mobileNumber ?? "",
            passportNo: c.passportNo ?? "", dateOfBirth: c.dateOfBirth ? c.dateOfBirth.slice(0, 10) : "", passportExpiry: c.passportExpiry ? c.passportExpiry.slice(0, 10) : "",
            idType: (c.idType as IdType | null) ?? undefined, emergencyContact: c.emergencyContact ?? "", dietary: c.dietary ?? "",
          });
        } finally { setBusy(false); }
      }}
    >
      <option value="">Fill from saved client…</option>
      {items.map((c) => <option key={c.id} value={c.id}>{c.fullName}{c.idMasked ? ` · ${c.idMasked}` : ""}</option>)}
    </select>
  );
}

/** The detail fields shared by the checkout form and the edit-details dialog. */
export function TravellerDetailFields({ t, onChange, disabled }: { t: TravellerInput; onChange: (patch: Partial<TravellerInput>) => void; disabled?: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Input label="Date of birth" type="date" value={t.dateOfBirth ?? ""} disabled={disabled} onChange={(e) => onChange({ dateOfBirth: e.target.value })} />
      <Select label="ID type" value={t.idType ?? ""} disabled={disabled} placeholder="—" options={ID_TYPES} onChange={(e) => onChange({ idType: (e.target.value || undefined) as IdType | undefined })} />
      <Input label="Passport expiry" type="date" value={t.passportExpiry ?? ""} disabled={disabled} onChange={(e) => onChange({ passportExpiry: e.target.value })} hint="Must be valid 6 months after the trip" />
      <Input label="Emergency contact" value={t.emergencyContact ?? ""} disabled={disabled} onChange={(e) => onChange({ emergencyContact: e.target.value })} hint="Name and phone" />
      <Select label="Dietary" value={t.dietary ?? ""} disabled={disabled} placeholder="—" options={["Vegetarian", "Jain", "Vegan", "No onion / garlic", "Halal", "Other"].map((v) => ({ value: v, label: v }))} onChange={(e) => onChange({ dietary: e.target.value })} />
    </div>
  );
}

/** Whether a traveller still needs required details, shown as the card's status chip. */
const isComplete = (e: Partial<Record<TravellerField, string>> | undefined) => !e || Object.keys(e).length === 0;

/**
 * One card per traveller: required fields up front, the remaining details folded away.
 * Pass `errors` (from travellerErrors) once the user has tried to submit, to show problems under each field.
 */
export function TravellerFields({ travellers, onChange, disabled, errors, requireGender, withDocuments }: { travellers: TravellerInput[]; onChange: (n: TravellerInput[]) => void; disabled?: boolean; errors?: TravellerErrors; requireGender?: boolean; /** Show the compulsory passport upload and other documents; the caller uploads them. */ withDocuments?: boolean }) {
  const update = (i: number, patch: Partial<TravellerInput>) => onChange(travellers.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const setLead = (i: number) => onChange(travellers.map((t, j) => ({ ...t, isLead: j === i })));
  const lead = travellers.find((t) => t.isLead);
  const copyLeadContact = (i: number) => lead && update(i, { email: lead.email, countryCode: lead.countryCode, mobileNumber: lead.mobileNumber ?? "", nationality: travellers[i].nationality || lead.nationality });
  return (
    <div className="space-y-4">
      {travellers.map((tr, i) => {
        const e = errors?.[i] ?? {};
        const done = isComplete(travellerErrors([tr], { requireGender, requireDocuments: withDocuments })[0]);
        return (
          <fieldset key={i} className={cn("overflow-hidden rounded-xl border bg-white", errors && !isComplete(errors[i]) ? "border-red-200" : "border-(--b2b-hairline)")}>
            <legend className="sr-only">Traveller {i + 1}{tr.isLead ? " (lead)" : ""}</legend>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--b2b-hairline) bg-neutral-50/70 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span aria-hidden="true" className={cn("flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold", done ? "bg-green-600 text-white" : "bg-neutral-200 text-neutral-700")}>
                  {done ? <Check className="size-4" /> : i + 1}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-neutral-900">{tr.fullName.trim() || `Traveller ${i + 1}`}</p>
                  <p className="text-xs text-neutral-500">{tr.isLead ? "Lead traveller · main contact for this booking" : done ? "Details complete" : "Required details missing"}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ClientPicker disabled={disabled} onPick={(p) => update(i, p)} />
                {!tr.isLead && lead && lead.email.trim() && (
                  <button type="button" disabled={disabled} onClick={() => copyLeadContact(i)} className="rounded-lg border border-(--b2b-hairline) bg-white px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50">Use lead&apos;s contact</button>
                )}
                {tr.isLead
                  ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800"><Star className="size-3 fill-current" aria-hidden="true" />Lead</span>
                  : <button type="button" disabled={disabled} onClick={() => setLead(i)} className="rounded-lg px-2.5 py-1 text-xs font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-50">Make lead</button>}
              </div>
            </div>
            <div className="space-y-4 p-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Input label="Full name" required autoComplete="off" placeholder="As on passport / ID" value={tr.fullName} disabled={disabled} error={e.fullName} onChange={(ev) => update(i, { fullName: ev.target.value })} />
                <Input label="Email" type="email" required autoComplete="off" placeholder="name@example.com" value={tr.email} disabled={disabled} error={e.email} onChange={(ev) => update(i, { email: ev.target.value })} />
                <Select label="Gender" required={requireGender} value={tr.gender ?? ""} disabled={disabled} error={e.gender} placeholder="Select" options={[{ value: "Female", label: "Female" }, { value: "Male", label: "Male" }, { value: "Other", label: "Other" }]} onChange={(ev) => update(i, { gender: ev.target.value })} />
                <CountryFields nationality={tr.nationality} countryCode={tr.countryCode} disabled={disabled} errors={{ nationality: e.nationality, countryCode: e.countryCode }} onChange={(p) => update(i, p)} />
                <Input label="Mobile" type="tel" inputMode="tel" required maxLength={30} placeholder="Without country code" value={tr.mobileNumber ?? ""} disabled={disabled} error={e.mobileNumber} onChange={(ev) => update(i, { mobileNumber: ev.target.value })} />
                <Input label="Passport / ID no." required maxLength={40} autoComplete="off" value={tr.passportNo ?? ""} disabled={disabled} error={e.passportNo} onChange={(ev) => update(i, { passportNo: ev.target.value })} />
              </div>
              <details className="group rounded-lg border border-dashed border-(--b2b-hairline)">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-sm [&::-webkit-details-marker]:hidden">
                  <span><span className="font-medium text-neutral-800">Passport expiry &amp; other details</span> <span className="text-neutral-500">· optional now, needed before departure</span></span>
                  <ChevronDown className="size-4 shrink-0 text-neutral-400 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="border-t border-dashed border-(--b2b-hairline) p-3"><TravellerDetailFields t={tr} disabled={disabled} onChange={(p) => update(i, p)} /></div>
              </details>
              {withDocuments && <IdentityDocument t={tr} disabled={disabled} error={e.identityDoc} onChange={(identityDoc) => update(i, { identityDoc })} />}
              {withDocuments && <TravellerDocuments documents={tr.documents ?? []} disabled={disabled} showErrors={!!errors} onChange={(documents) => update(i, { documents })} />}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

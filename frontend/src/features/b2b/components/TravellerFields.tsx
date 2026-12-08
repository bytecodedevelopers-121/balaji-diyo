"use client";

import { useState } from "react";
import { portal, useQuery, type Page } from "../lib/api";
import { Input, Select } from "./ui";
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

export function validateTravellers(list: TravellerInput[]): string | null {
  for (const [i, t] of list.entries()) {
    const label = `Traveller ${i + 1}`;
    if (!t.fullName.trim()) return `${label}: full name is required.`;
    if (!/^\S+@\S+\.\S+$/.test(t.email.trim())) return `${label}: a valid email is required.`;
    if (t.nationality.trim().length < 2) return `${label}: nationality is required (2+ characters).`;
    if (!t.countryCode.trim()) return `${label}: country code is required.`;
  }
  return null;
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
      className="rounded-lg border border-neutral-300 bg-white px-2 py-1 text-xs text-neutral-700"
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
      <Input label="Passport / ID no." value={t.passportNo ?? ""} disabled={disabled} onChange={(e) => onChange({ passportNo: e.target.value })} />
      <Input label="Passport expiry" type="date" value={t.passportExpiry ?? ""} disabled={disabled} onChange={(e) => onChange({ passportExpiry: e.target.value })} hint="Must be valid 6 months after the trip" />
      <Input label="Emergency contact" value={t.emergencyContact ?? ""} disabled={disabled} onChange={(e) => onChange({ emergencyContact: e.target.value })} hint="Name and phone" />
      <Select label="Dietary" value={t.dietary ?? ""} disabled={disabled} placeholder="—" options={["Vegetarian", "Jain", "Vegan", "No onion / garlic", "Halal", "Other"].map((v) => ({ value: v, label: v }))} onChange={(e) => onChange({ dietary: e.target.value })} />
    </div>
  );
}

export function TravellerFields({ travellers, onChange, disabled }: { travellers: TravellerInput[]; onChange: (n: TravellerInput[]) => void; disabled?: boolean }) {
  const update = (i: number, patch: Partial<TravellerInput>) => onChange(travellers.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const setLead = (i: number) => onChange(travellers.map((t, j) => ({ ...t, isLead: j === i })));
  return (
    <div className="space-y-3">
      {travellers.map((t, i) => (
        <fieldset key={i} className="rounded-xl border border-neutral-200 p-4">
          <legend className="sr-only">Traveller {i + 1}</legend>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-neutral-900">Traveller {i + 1}</p>
            <div className="flex items-center gap-3">
              <ClientPicker disabled={disabled} onPick={(p) => update(i, p)} />
              <label className="flex items-center gap-1.5 text-xs text-neutral-600"><input type="radio" name="lead-traveller" checked={!!t.isLead} disabled={disabled} onChange={() => setLead(i)} /> Lead traveller</label>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label="Full name" required value={t.fullName} disabled={disabled} onChange={(e) => update(i, { fullName: e.target.value })} />
            <Input label="Email" type="email" required value={t.email} disabled={disabled} onChange={(e) => update(i, { email: e.target.value })} />
            <Input label="Mobile" value={t.mobileNumber ?? ""} disabled={disabled} onChange={(e) => update(i, { mobileNumber: e.target.value })} />
            <Input label="Nationality" required value={t.nationality} disabled={disabled} onChange={(e) => update(i, { nationality: e.target.value })} />
            <Input label="Country code" required placeholder="977" value={t.countryCode} disabled={disabled} onChange={(e) => update(i, { countryCode: e.target.value })} />
            <Select label="Gender" value={t.gender ?? ""} disabled={disabled} placeholder="—" options={[{ value: "Female", label: "Female" }, { value: "Male", label: "Male" }, { value: "Other", label: "Other" }]} onChange={(e) => update(i, { gender: e.target.value })} />
          </div>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-medium text-(--b2b-accent)">Passport, ID &amp; other details <span className="font-normal text-neutral-500">(can be added later, before departure)</span></summary>
            <div className="mt-3"><TravellerDetailFields t={t} disabled={disabled} onChange={(p) => update(i, p)} /></div>
          </details>
        </fieldset>
      ))}
    </div>
  );
}

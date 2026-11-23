"use client";

import { Input, Select } from "./ui";
import type { TravellerInput } from "../types";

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
  }));

export function TravellerFields({ travellers, onChange, disabled }: { travellers: TravellerInput[]; onChange: (n: TravellerInput[]) => void; disabled?: boolean }) {
  const update = (i: number, patch: Partial<TravellerInput>) => onChange(travellers.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const setLead = (i: number) => onChange(travellers.map((t, j) => ({ ...t, isLead: j === i })));
  return (
    <div className="space-y-3">
      {travellers.map((t, i) => (
        <fieldset key={i} className="rounded-xl border border-neutral-200 p-4">
          <legend className="sr-only">Traveller {i + 1}</legend>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-semibold text-neutral-900">Traveller {i + 1}</p>
            <label className="flex items-center gap-1.5 text-xs text-neutral-600"><input type="radio" name="lead-traveller" checked={!!t.isLead} disabled={disabled} onChange={() => setLead(i)} /> Lead traveller</label>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label="Full name" required value={t.fullName} disabled={disabled} onChange={(e) => update(i, { fullName: e.target.value })} />
            <Input label="Email" type="email" required value={t.email} disabled={disabled} onChange={(e) => update(i, { email: e.target.value })} />
            <Input label="Mobile" value={t.mobileNumber ?? ""} disabled={disabled} onChange={(e) => update(i, { mobileNumber: e.target.value })} />
            <Input label="Nationality" required value={t.nationality} disabled={disabled} onChange={(e) => update(i, { nationality: e.target.value })} />
            <Input label="Country code" required placeholder="977" value={t.countryCode} disabled={disabled} onChange={(e) => update(i, { countryCode: e.target.value })} />
            <Input label="Passport no." value={t.passportNo ?? ""} disabled={disabled} onChange={(e) => update(i, { passportNo: e.target.value })} />
            <Select label="Gender" value={t.gender ?? ""} disabled={disabled} placeholder="—" options={[{ value: "Female", label: "Female" }, { value: "Male", label: "Male" }, { value: "Other", label: "Other" }]} onChange={(e) => update(i, { gender: e.target.value })} />
          </div>
        </fieldset>
      ))}
    </div>
  );
}

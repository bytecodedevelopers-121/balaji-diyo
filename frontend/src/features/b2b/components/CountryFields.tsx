"use client";

import { Select } from "./ui";
import { dialCodeFor, dialCodeOptions, nationalityOptions } from "../lib/countries";

interface Props {
  nationality: string;
  countryCode: string;
  disabled?: boolean;
  onChange: (patch: { nationality?: string; countryCode?: string }) => void;
  errors?: { nationality?: string; countryCode?: string };
}

/**
 * Nationality and country (dialling) code as dropdowns. Picking a nationality fills in its dialling code
 * unless a different code was already chosen by hand.
 */
export function CountryFields({ nationality, countryCode, disabled, onChange, errors }: Props) {
  const code = countryCode.replace(/^\+/, "");
  const pickNationality = (next: string) => {
    const nextDial = dialCodeFor(next);
    const autoFilled = code === "" || code === dialCodeFor(nationality);
    onChange({ nationality: next, ...(nextDial && autoFilled ? { countryCode: nextDial } : {}) });
  };
  return (
    <>
      <Select label="Nationality" required error={errors?.nationality} value={nationality} disabled={disabled} placeholder="Select country" options={nationalityOptions(nationality)} onChange={(e) => pickNationality(e.target.value)} />
      <Select label="Country code" required error={errors?.countryCode} value={code} disabled={disabled} placeholder="Select code" options={dialCodeOptions(code)} onChange={(e) => onChange({ countryCode: e.target.value })} />
    </>
  );
}

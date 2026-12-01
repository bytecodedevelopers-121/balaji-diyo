"use client";

import { Btn, Select } from "./ui";
import { KYC_DOC_TYPES, type KycDocType } from "../types";

export interface KycRow { key: number; docType: KycDocType; file: File | null }
export const MAX_KYC_FILES = 5;
const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp";

let nextKey = 1;
export const newKycRow = (docType: KycDocType = "BUSINESS_REGISTRATION"): KycRow => ({ key: nextKey++, docType, file: null });

/** Error message if the chosen files can't be submitted, else null. */
export function validateKycRows(rows: KycRow[], { requireOne }: { requireOne: boolean }): string | null {
  const filled = rows.filter((r) => r.file);
  if (requireOne && filled.length === 0) return "Attach at least one KYC document.";
  if (rows.some((r) => !r.file)) return "Choose a file for every document row, or remove the empty row.";
  const big = filled.find((r) => (r.file?.size ?? 0) > MAX_BYTES);
  return big ? `"${big.file?.name}" is larger than 10 MB.` : null;
}

export function KycFilePicker({ rows, onChange, disabled }: { rows: KycRow[]; onChange: (r: KycRow[]) => void; disabled?: boolean }) {
  const update = (key: number, patch: Partial<KycRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.key} className="grid gap-3 rounded-xl border border-neutral-200 p-3 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end">
          <Select label="Document type" value={row.docType} disabled={disabled} options={KYC_DOC_TYPES.map((t) => ({ value: t.value, label: t.label }))} onChange={(e) => update(row.key, { docType: e.target.value as KycDocType })} />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-700">File (PDF, JPG, PNG, WebP · max 10 MB)</label>
            <input type="file" accept={ACCEPT} disabled={disabled} onChange={(e) => update(row.key, { file: e.target.files?.[0] ?? null })} className="block w-full rounded-lg border border-dashed border-neutral-300 bg-neutral-50 p-1.5 text-sm text-neutral-700 file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium file:shadow-xs hover:border-neutral-400" />
            {row.file && <p className={`mt-1 text-xs ${row.file.size > MAX_BYTES ? "text-red-600" : "text-neutral-500"}`}>{row.file.name} · {(row.file.size / 1024 / 1024).toFixed(2)} MB{row.file.size > MAX_BYTES ? " — exceeds 10 MB" : ""}</p>}
          </div>
          <Btn variant="ghost" size="sm" disabled={disabled} aria-label="Remove document" onClick={() => onChange(rows.filter((r) => r.key !== row.key))}>Remove</Btn>
        </div>
      ))}
      {rows.length < MAX_KYC_FILES && <Btn variant="outline" size="sm" disabled={disabled} onClick={() => onChange([...rows, newKycRow("TAX_CERTIFICATE")])}>+ Add another document</Btn>}
    </div>
  );
}

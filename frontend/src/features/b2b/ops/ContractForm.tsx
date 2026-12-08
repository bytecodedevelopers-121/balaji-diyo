"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { staff, useAction, useQuery } from "../lib/api";
import { Alert, Btn, Centered, Input, Select, Spinner } from "../components/ui";
import { FormPage, Section } from "../components/FormPage";
import { useCan } from "../components/session";
import type { AdminContract, B2BRateType, ContractInput } from "../types";
import { Needs, PackageSelect, PartnerSelect } from "./common";

export interface Draft {
  id?: string; partnerId: string; packageId: string; rateType: B2BRateType; netUnitPrice: string; commissionPct: string; validFrom: string; validTo: string;
  blackoutDates: { start: string; end: string }[]; minPax: string; maxPax: string; cutoffHours: string; isActive: boolean;
}
export const EMPTY: Draft = { partnerId: "", packageId: "", rateType: "NET", netUnitPrice: "", commissionPct: "", validFrom: "", validTo: "", blackoutDates: [], minPax: "", maxPax: "", cutoffHours: "48", isActive: true };
const day = (iso: string) => iso.slice(0, 10);
export const toDraft = (c: AdminContract): Draft => ({
  id: c.id, partnerId: c.partnerId, packageId: c.packageId, rateType: c.rateType, netUnitPrice: c.netUnitPrice ?? "", commissionPct: c.commissionPct ?? "",
  validFrom: day(c.validFrom), validTo: day(c.validTo), blackoutDates: c.blackoutDates ?? [], minPax: c.minPax?.toString() ?? "", maxPax: c.maxPax?.toString() ?? "",
  cutoffHours: String(c.cutoffHours), isActive: c.isActive,
});
export const toInput = (d: Draft): ContractInput => ({
  ...(d.id ? {} : { partnerId: d.partnerId, packageId: d.packageId }),
  rateType: d.rateType,
  netUnitPrice: d.rateType === "NET" ? Number(d.netUnitPrice) : null,
  commissionPct: d.rateType === "COMMISSIONABLE" && d.commissionPct !== "" ? Number(d.commissionPct) : null,
  validFrom: d.validFrom, validTo: d.validTo, blackoutDates: d.blackoutDates.filter((b) => b.start && b.end),
  minPax: d.minPax === "" ? null : Number(d.minPax), maxPax: d.maxPax === "" ? null : Number(d.maxPax),
  cutoffHours: Number(d.cutoffHours), isActive: d.isActive,
});


export function ContractCreate() { return <Needs perm="create:b2b_contract"><Editor /></Needs>; }
export function ContractEdit() { return <Needs perm="read:b2b_contract"><Loader /></Needs>; }

function Loader() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery<AdminContract>(`ops-contract:${id}`, () => staff.get<AdminContract>(`contracts/${id}`));
  if (q.error) return <Alert variant="error">{q.error}</Alert>;
  if (!q.data) return <Centered><Spinner /></Centered>;
  return <Editor contract={q.data} />;
}

function Editor({ contract }: { contract?: AdminContract }) {
  const router = useRouter();
  const canWrite = useCan(contract ? "update:b2b_contract" : "create:b2b_contract");
  const save = useAction((id: string | undefined, data: ContractInput) => (id ? staff.send("PATCH", `contracts/${id}`, data) : staff.send("POST", "contracts", data)).then(() => true as const));
  const [d, setD] = useState<Draft>(() => (contract ? toDraft(contract) : EMPTY));
  const [localError, setLocalError] = useState<string | null>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const back = "/b2b/ops/contracts";

  const submit = async () => {
    setLocalError(null);
    if (!d.id && (!d.partnerId || !d.packageId)) return setLocalError("Choose a partner and a package.");
    if (d.rateType === "NET" && !(Number(d.netUnitPrice) >= 0 && d.netUnitPrice !== "")) return setLocalError("Enter the net price per person.");
    if (!d.validFrom || !d.validTo) return setLocalError("Set the valid from and valid to dates.");
    if (d.validTo < d.validFrom) return setLocalError("Valid to must be on or after valid from.");
    if (await save.run(d.id, toInput(d))) router.push(back);
  };

  return (
    <FormPage
      title={contract ? "Edit contract" : "New contract"}
      subtitle={contract ? `${contract.partner.legalName} · ${contract.package.title}` : "Set one partner's price for one package."}
      crumbs={[{ label: "Contracts", href: back }, { label: contract ? "Edit" : "New" }]}
      error={localError ?? save.error} notice={canWrite ? undefined : "You can view this contract but not change it."}
      canWrite={canWrite} backHref={back} saveLabel={contract ? "Save changes" : "Create contract"} saving={save.pending} onSave={submit}
      side={<label className="flex items-start gap-2.5 text-sm"><input type="checkbox" className="mt-0.5" checked={d.isActive} onChange={() => set("isActive", !d.isActive)} /><span><span className="font-medium text-neutral-900">Active</span><span className="block text-xs text-neutral-500">Inactive contracts are ignored when quoting.</span></span></label>}
    >
      <Section title="Partner & package" hint="Who this price is for. These can't be changed after the contract is created.">
            <div className="grid gap-4 sm:grid-cols-2">
              <PartnerSelect label="Partner" value={d.partnerId} disabled={!!d.id} onChange={(e) => set("partnerId", e.target.value)} />
              <PackageSelect label="Package" value={d.packageId} disabled={!!d.id} onChange={(e) => set("packageId", e.target.value)} />
            </div>
          </Section>
          <Section title="Price" hint="Overrides the package's all-agents price for this partner.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Rate type" value={d.rateType} options={[{ value: "NET", label: "Net rate" }, { value: "COMMISSIONABLE", label: "Commissionable" }]} onChange={(e) => set("rateType", e.target.value as B2BRateType)} />
              {d.rateType === "NET"
                ? <Input label="Net price per person" type="number" min={0} step="0.01" value={d.netUnitPrice} onChange={(e) => set("netUnitPrice", e.target.value)} required />
                : <Input label="Commission %" type="number" min={0} max={100} step="0.01" value={d.commissionPct} onChange={(e) => set("commissionPct", e.target.value)} hint="Blank = no commission" />}
            </div>
          </Section>
          <Section title="Validity & limits" hint="Valid dates are UTC calendar days.">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input label="Valid from" type="date" value={d.validFrom} onChange={(e) => set("validFrom", e.target.value)} required />
              <Input label="Valid to" type="date" value={d.validTo} min={d.validFrom || undefined} onChange={(e) => set("validTo", e.target.value)} required />
              <Input label="Booking cut-off (hours)" type="number" min={0} value={d.cutoffHours} onChange={(e) => set("cutoffHours", e.target.value)} hint="Before departure" />
              <Input label="Min travellers" type="number" min={1} value={d.minPax} onChange={(e) => set("minPax", e.target.value)} />
              <Input label="Max travellers" type="number" min={1} value={d.maxPax} onChange={(e) => set("maxPax", e.target.value)} />
            </div>
          </Section>
          <Section title="Blackout dates" hint="Departures in these ranges can't be booked at this price.">
            {d.blackoutDates.length === 0 && <p className="text-sm text-neutral-500">None — every date in the validity window is bookable.</p>}
            <div className="space-y-2">
              {d.blackoutDates.map((b, i) => (
                <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-3">
                  <Input label={i === 0 ? "From" : undefined} aria-label="Blackout start" type="date" value={b.start} onChange={(e) => set("blackoutDates", d.blackoutDates.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} />
                  <Input label={i === 0 ? "To" : undefined} aria-label="Blackout end" type="date" value={b.end} min={b.start || undefined} onChange={(e) => set("blackoutDates", d.blackoutDates.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} />
                  <Btn variant="ghost" size="sm" aria-label="Remove range" onClick={() => set("blackoutDates", d.blackoutDates.filter((_, j) => j !== i))}><Trash2 className="size-4" aria-hidden="true" /></Btn>
                </div>
              ))}
            </div>
            <Btn className="mt-3" variant="outline" size="sm" onClick={() => set("blackoutDates", [...d.blackoutDates, { start: "", end: "" }])}><Plus className="size-3.5" aria-hidden="true" />Add range</Btn>
          </Section>
    </FormPage>
  );
}

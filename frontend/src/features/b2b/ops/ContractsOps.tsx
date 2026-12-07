"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { staff, useAction, useQuery, type Page } from "../lib/api";
import { formatDate } from "../lib/format";
import { Alert, Badge, Btn, DataTable, Input, Modal, PageHeader, Pager, Select, type Column } from "../components/ui";
import { useCan } from "../components/session";
import type { AdminContract, B2BRateType, ContractInput } from "../types";
import { Needs, PackageSelect, PartnerSelect, qkey, usePage } from "./common";

interface Draft {
  id?: string; partnerId: string; packageId: string; rateType: B2BRateType; netUnitPrice: string; commissionPct: string; validFrom: string; validTo: string;
  blackoutDates: { start: string; end: string }[]; minPax: string; maxPax: string; cutoffHours: string; isActive: boolean;
}
const EMPTY: Draft = { partnerId: "", packageId: "", rateType: "NET", netUnitPrice: "", commissionPct: "", validFrom: "", validTo: "", blackoutDates: [], minPax: "", maxPax: "", cutoffHours: "48", isActive: true };
const day = (iso: string) => iso.slice(0, 10);
const toDraft = (c: AdminContract): Draft => ({
  id: c.id, partnerId: c.partnerId, packageId: c.packageId, rateType: c.rateType, netUnitPrice: c.netUnitPrice ?? "", commissionPct: c.commissionPct ?? "",
  validFrom: day(c.validFrom), validTo: day(c.validTo), blackoutDates: c.blackoutDates ?? [], minPax: c.minPax?.toString() ?? "", maxPax: c.maxPax?.toString() ?? "",
  cutoffHours: String(c.cutoffHours), isActive: c.isActive,
});
const toInput = (d: Draft): ContractInput => ({
  ...(d.id ? {} : { partnerId: d.partnerId, packageId: d.packageId }),
  rateType: d.rateType,
  netUnitPrice: d.rateType === "NET" ? Number(d.netUnitPrice) : null,
  commissionPct: d.rateType === "COMMISSIONABLE" && d.commissionPct !== "" ? Number(d.commissionPct) : null,
  validFrom: d.validFrom, validTo: d.validTo, blackoutDates: d.blackoutDates.filter((b) => b.start && b.end),
  minPax: d.minPax === "" ? null : Number(d.minPax), maxPax: d.maxPax === "" ? null : Number(d.maxPax),
  cutoffHours: Number(d.cutoffHours), isActive: d.isActive,
});

export function ContractsOps() { return <Needs perm="read:b2b_contract"><Inner /></Needs>; }

function Inner() {
  const canCreate = useCan("create:b2b_contract");
  const canUpdate = useCan("update:b2b_contract");
  const { page, setPage, reset } = usePage();
  const [partnerId, setPartnerId] = useState("");
  const [packageId, setPackageId] = useState("");
  const params = { page, perPage: 15, partnerId, packageId };
  const list = useQuery<Page<AdminContract>>(qkey("ops-contracts", params), () => staff.get<Page<AdminContract>>("contracts", params));
  const save = useAction((id: string | undefined, data: ContractInput) => (id ? staff.send("PATCH", `contracts/${id}`, data) : staff.send("POST", "contracts", data)).then(() => true as const));
  const [draft, setDraft] = useState<Draft | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const meta = list.data?.meta;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  const submit = async () => {
    if (!draft) return;
    setLocalError(null);
    if (!draft.id && (!draft.partnerId || !draft.packageId)) return setLocalError("Choose a partner and a package.");
    if (await save.run(draft.id, toInput(draft))) { setDraft(null); list.reload(); }
  };
  const toggleActive = async (c: AdminContract) => { if (await save.run(c.id, { ...toInput(toDraft(c)), isActive: !c.isActive })) list.reload(); };

  const columns: Column<AdminContract>[] = [
    { key: "partner", header: "Partner", render: (c) => <div><p className="font-medium">{c.partner.legalName}</p><p className="text-xs text-neutral-500">{c.partner.partnerCode}</p></div> },
    { key: "pkg", header: "Package", render: (c) => c.package.title },
    { key: "rate", header: "Rate", render: (c) => c.rateType === "NET" ? `Net ${Number(c.netUnitPrice)}` : `Commission ${c.commissionPct ? `${Number(c.commissionPct)}%` : "(tier default)"}` },
    { key: "valid", header: "Valid", render: (c) => <span className="whitespace-nowrap text-neutral-600">{formatDate(c.validFrom)} – {formatDate(c.validTo)}</span> },
    { key: "pax", header: "Pax / cut-off", render: (c) => `${c.minPax ?? 1}–${c.maxPax ?? "∞"} · ${c.cutoffHours}h${c.blackoutDates?.length ? ` · ${c.blackoutDates.length} blackout` : ""}` },
    { key: "status", header: "Status", render: (c) => <Badge label={c.isActive ? "Active" : "Inactive"} color={c.isActive ? "green" : "gray"} /> },
    ...(canUpdate ? [{ key: "act", header: "", render: (c: AdminContract) => <div className="flex gap-2"><Btn variant="outline" size="sm" onClick={() => { save.clearError(); setLocalError(null); setDraft(toDraft(c)); }}>Edit</Btn><Btn variant="ghost" size="sm" onClick={() => toggleActive(c)} disabled={save.pending}>{c.isActive ? "Deactivate" : "Activate"}</Btn></div> }] : []),
  ];

  return (
    <div>
      <PageHeader title="Partner contracts" subtitle="A contract overrides tier pricing for one partner on one package between its valid dates (UTC calendar days). Quotes always use the current contract; holds don't store a price."
        action={canCreate ? <Btn onClick={() => { save.clearError(); setLocalError(null); setDraft(EMPTY); }}><Plus className="size-4" aria-hidden="true" />New contract</Btn> : undefined} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <PartnerSelect aria-label="Filter by partner" placeholder="All partners" value={partnerId} onChange={(e) => { setPartnerId(e.target.value); reset(); }} />
        <PackageSelect aria-label="Filter by package" placeholder="All packages" value={packageId} onChange={(e) => { setPackageId(e.target.value); reset(); }} />
      </div>
      {(list.error || (!draft && save.error)) && <div className="mb-4"><Alert variant="error">{list.error ?? save.error}</Alert></div>}
      <DataTable columns={columns} rows={list.data?.items ?? []} loading={list.loading} empty="No contracts yet" />
      {meta && <div className="mt-3"><Pager page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} perPage={meta.perPage} onChange={setPage} /></div>}

      <Modal open={!!draft} wide onClose={() => setDraft(null)} title={draft?.id ? "Edit contract" : "New contract"}
        footer={<div className="flex justify-end gap-2"><Btn variant="secondary" onClick={() => setDraft(null)}>Cancel</Btn><Btn onClick={submit} loading={save.pending}>Save</Btn></div>}>
        {draft && (
          <div className="space-y-3">
            {(localError ?? save.error) && <Alert variant="error">{localError ?? save.error}</Alert>}
            <div className="grid gap-3 sm:grid-cols-2">
              <PartnerSelect label="Partner" value={draft.partnerId} disabled={!!draft.id} onChange={(e) => set("partnerId", e.target.value)} />
              <PackageSelect label="Package" value={draft.packageId} disabled={!!draft.id} onChange={(e) => set("packageId", e.target.value)} />
              <Select label="Rate type" value={draft.rateType} options={[{ value: "NET", label: "Net rate" }, { value: "COMMISSIONABLE", label: "Commissionable" }]} onChange={(e) => set("rateType", e.target.value as B2BRateType)} />
              {draft.rateType === "NET"
                ? <Input label="Net price per person" type="number" min={0} step="0.01" value={draft.netUnitPrice} onChange={(e) => set("netUnitPrice", e.target.value)} required />
                : <Input label="Commission %" type="number" min={0} max={100} step="0.01" value={draft.commissionPct} onChange={(e) => set("commissionPct", e.target.value)} hint="Blank = tier default" />}
              <Input label="Valid from" type="date" value={draft.validFrom} onChange={(e) => set("validFrom", e.target.value)} required />
              <Input label="Valid to" type="date" value={draft.validTo} onChange={(e) => set("validTo", e.target.value)} required />
              <Input label="Min travellers" type="number" min={1} value={draft.minPax} onChange={(e) => set("minPax", e.target.value)} />
              <Input label="Max travellers" type="number" min={1} value={draft.maxPax} onChange={(e) => set("maxPax", e.target.value)} />
              <Input label="Booking cut-off (hours before departure)" type="number" min={0} value={draft.cutoffHours} onChange={(e) => set("cutoffHours", e.target.value)} />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-sm font-medium text-neutral-700">Blackout dates</span>
                <Btn variant="outline" size="sm" onClick={() => set("blackoutDates", [...draft.blackoutDates, { start: "", end: "" }])}><Plus className="size-3.5" aria-hidden="true" />Add range</Btn>
              </div>
              {draft.blackoutDates.length === 0 && <p className="text-xs text-neutral-500">None — every date in the validity window is bookable.</p>}
              {draft.blackoutDates.map((b, i) => (
                <div key={i} className="mb-2 grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                  <Input aria-label="Blackout start" type="date" value={b.start} onChange={(e) => set("blackoutDates", draft.blackoutDates.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} />
                  <Input aria-label="Blackout end" type="date" value={b.end} onChange={(e) => set("blackoutDates", draft.blackoutDates.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} />
                  <Btn variant="ghost" size="sm" aria-label="Remove range" onClick={() => set("blackoutDates", draft.blackoutDates.filter((_, j) => j !== i))}><Trash2 className="size-4" aria-hidden="true" /></Btn>
                </div>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.isActive} onChange={() => set("isActive", !draft.isActive)} /> Active</label>
          </div>
        )}
      </Modal>
    </div>
  );
}

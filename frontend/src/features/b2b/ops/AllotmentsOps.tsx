"use client";

import { useState } from "react";
import { staff, useAction, useQuery, type Page } from "../lib/api";
import { formatDate } from "../lib/format";
import { Alert, Badge, Btn, Card, DataTable, Input, Modal, PageHeader, Pager, Select, type Column } from "../components/ui";
import { useCan } from "../components/session";
import type { AdminAllotment, LookupDeparture } from "../types";
import { Needs, PackageSelect, PartnerSelect, qkey, useDepartures, usePage } from "./common";

interface AllotDraft { partnerId: string; packageId: string; departureId: string; allocatedSeats: string; releaseBeforeHours: string; isActive: boolean }
interface CapDraft { departure: LookupDeparture; totalSeats: string; cutoffHours: string }

export function AllotmentsOps() { return <Needs perm="read:b2b_allotment"><div className="space-y-8"><PageHeader title="Allotments & capacity" /><Card><Allotments /></Card><Card><Capacity /></Card></div></Needs>; }

function Allotments() {
  const canEdit = useCan("update:b2b_allotment");
  const { page, setPage, reset } = usePage();
  const [packageId, setPackageId] = useState("");
  const params = { page, perPage: 15, packageId };
  const list = useQuery<Page<AdminAllotment>>(qkey("ops-allot", params), () => staff.get<Page<AdminAllotment>>("allotments", params));
  const upsert = useAction((body: unknown) => staff.send("PUT", "allotments", body).then(() => true as const));
  const [draft, setDraft] = useState<AllotDraft | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const deps = useDepartures(draft?.packageId ?? "");
  const meta = list.data?.meta;
  const set = <K extends keyof AllotDraft>(k: K, v: AllotDraft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const openDraft = (d: AllotDraft) => { upsert.clearError(); setLocalError(null); setDraft(d); };

  const submit = async () => {
    if (!draft) return;
    setLocalError(null);
    if (!draft.partnerId || !draft.departureId) return setLocalError("Choose a partner, package and departure.");
    if (await upsert.run({ partnerId: draft.partnerId, departureId: draft.departureId, allocatedSeats: Number(draft.allocatedSeats), releaseBeforeHours: Number(draft.releaseBeforeHours), isActive: draft.isActive })) { setDraft(null); list.reload(); }
  };

  const columns: Column<AdminAllotment>[] = [
    { key: "partner", header: "Partner", render: (a) => <div><p className="font-medium">{a.partner.legalName}</p><p className="text-xs text-neutral-500">{a.partner.partnerCode}</p></div> },
    { key: "dep", header: "Departure", render: (a) => <div><p>{a.departure.package.title}</p><p className="text-xs text-neutral-500">{formatDate(a.departure.departureDate)}</p></div> },
    { key: "seats", header: "Allocated / booked / held", render: (a) => `${a.allocatedSeats} / ${a.bookedSeats} / ${a.heldSeats}` },
    { key: "rel", header: "Released", render: (a) => `${a.releaseBeforeHours}h before` },
    { key: "status", header: "Status", render: (a) => <Badge label={a.isActive ? "Active" : "Inactive"} color={a.isActive ? "green" : "gray"} /> },
    ...(canEdit ? [{ key: "act", header: "", render: (a: AdminAllotment) => <Btn variant="outline" size="sm" onClick={() => openDraft({ partnerId: a.partnerId, packageId: a.departure.package.id, departureId: a.departureId, allocatedSeats: String(a.allocatedSeats), releaseBeforeHours: String(a.releaseBeforeHours), isActive: a.isActive })}>Edit</Btn> }] : []),
  ];

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-lg font-semibold">Partner allotments</h2>
        {canEdit && <Btn onClick={() => openDraft({ partnerId: "", packageId: "", departureId: "", allocatedSeats: "1", releaseBeforeHours: "72", isActive: true })}>New allotment</Btn>}
      </div>
      <p className="text-sm text-neutral-500">A dedicated block reserves seats for one partner until its release window opens; unused seats then return to the shared pool.</p>
      <div className="max-w-sm"><PackageSelect aria-label="Filter by package" placeholder="All packages" value={packageId} onChange={(e) => { setPackageId(e.target.value); reset(); }} /></div>
      {list.error && <Alert variant="error">{list.error}</Alert>}
      <DataTable columns={columns} rows={list.data?.items ?? []} loading={list.loading} empty="No allotments yet" />
      {meta && <Pager page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} perPage={meta.perPage} onChange={setPage} />}

      <Modal open={!!draft} onClose={() => setDraft(null)} title="Partner allotment"
        footer={<div className="flex justify-end gap-2"><Btn variant="secondary" onClick={() => setDraft(null)}>Cancel</Btn><Btn onClick={submit} loading={upsert.pending}>Save</Btn></div>}>
        {draft && (
          <div className="space-y-3">
            {(localError ?? upsert.error) && <Alert variant="error">{localError ?? upsert.error}</Alert>}
            <PartnerSelect label="Partner" value={draft.partnerId} onChange={(e) => set("partnerId", e.target.value)} />
            <PackageSelect label="Package" value={draft.packageId} onChange={(e) => setDraft({ ...draft, packageId: e.target.value, departureId: "" })} />
            <Select label="Departure" value={draft.departureId} placeholder={draft.packageId ? "Select departure" : "Choose a package first"} disabled={!draft.packageId}
              options={(deps.data?.items ?? []).map((d) => ({ value: d.id, label: `${formatDate(d.departureDate)} · capacity ${d.totalSeats ?? "untracked"}` }))} onChange={(e) => set("departureId", e.target.value)} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Allocated seats" type="number" min={0} value={draft.allocatedSeats} onChange={(e) => set("allocatedSeats", e.target.value)} />
              <Input label="Release (hours before departure)" type="number" min={0} value={draft.releaseBeforeHours} onChange={(e) => set("releaseBeforeHours", e.target.value)} />
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.isActive} onChange={() => set("isActive", !draft.isActive)} /> Active</label>
          </div>
        )}
      </Modal>
    </section>
  );
}

function Capacity() {
  const canEdit = useCan("update:travel");
  const [packageId, setPackageId] = useState("");
  const deps = useDepartures(packageId);
  const setCapacity = useAction((id: string, body: unknown) => staff.send("PATCH", `departure-capacity/${id}`, body).then(() => true as const));
  const [draft, setDraft] = useState<CapDraft | null>(null);

  const submit = async () => {
    if (!draft) return;
    if (await setCapacity.run(draft.departure.id, { totalSeats: draft.totalSeats === "" ? null : Number(draft.totalSeats), cutoffHours: Number(draft.cutoffHours) })) { setDraft(null); deps.reload(); }
  };

  const columns: Column<LookupDeparture>[] = [
    { key: "date", header: "Departure", render: (d) => <span className="font-medium">{formatDate(d.departureDate)}</span> },
    { key: "status", header: "Status", render: (d) => d.departureStatus ?? "—" },
    { key: "total", header: "Capacity", render: (d) => d.totalSeats == null ? <span className="text-neutral-400">Not tracked</span> : d.totalSeats },
    { key: "used", header: "Booked / held", render: (d) => `${d.bookedSeats ?? 0} / ${d.heldSeats ?? 0}` },
    { key: "cut", header: "Cut-off", render: (d) => `${d.cutoffHours ?? 24}h` },
    ...(canEdit ? [{ key: "act", header: "", render: (d: LookupDeparture) => <Btn variant="outline" size="sm" onClick={() => { setCapacity.clearError(); setDraft({ departure: d, totalSeats: d.totalSeats?.toString() ?? "", cutoffHours: String(d.cutoffHours ?? 24) }); }}>Set capacity</Btn> }] : []),
  ];

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Departure capacity</h2>
      <p className="text-sm text-neutral-500">Leave capacity blank to keep a departure uncapped (no seat limit enforced). Capacity can&apos;t drop below seats already booked, held or reserved by allotments.</p>
      <div className="max-w-sm"><PackageSelect aria-label="Package" value={packageId} onChange={(e) => setPackageId(e.target.value)} /></div>
      {packageId && <DataTable columns={columns} rows={deps.data?.items ?? []} loading={deps.loading} empty="No departures for this package" />}
      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft ? `Capacity · ${formatDate(draft.departure.departureDate)}` : ""}
        footer={<div className="flex justify-end gap-2"><Btn variant="secondary" onClick={() => setDraft(null)}>Cancel</Btn><Btn onClick={submit} loading={setCapacity.pending}>Save</Btn></div>}>
        {draft && (
          <div className="space-y-3">
            {setCapacity.error && <Alert variant="error">{setCapacity.error}</Alert>}
            <Input label="Total seats" type="number" min={0} value={draft.totalSeats} onChange={(e) => setDraft({ ...draft, totalSeats: e.target.value })} hint="Blank = not tracked" />
            <Input label="Default cut-off (hours before departure)" type="number" min={0} value={draft.cutoffHours} onChange={(e) => setDraft({ ...draft, cutoffHours: e.target.value })} />
          </div>
        )}
      </Modal>
    </section>
  );
}

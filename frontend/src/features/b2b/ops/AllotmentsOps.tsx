"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { staff, useQuery, type Page } from "../lib/api";
import { formatDate } from "../lib/format";
import { Alert, Badge, Card, DataTable, PageHeader, Pager, type Column } from "../components/ui";
import { useCan } from "../components/session";
import type { AdminAllotment, LookupDeparture } from "../types";
import { Needs, PackageSelect, qkey, useDepartures, usePage } from "./common";

const linkBtn = "inline-flex items-center rounded-[10px] border border-(--b2b-hairline) bg-white px-3 py-1.5 text-sm font-medium text-neutral-800 shadow-(--b2b-shadow) hover:bg-neutral-50";
const primaryLink = "inline-flex items-center rounded-[10px] bg-(--b2b-accent) px-4 py-2 text-sm font-medium text-white shadow-(--b2b-shadow) hover:bg-(--b2b-accent-strong)";

export function AllotmentsOps() { return <Needs perm="read:b2b_allotment"><div className="space-y-8"><PageHeader title="Allotments & capacity" /><Card><Allotments /></Card><Card><Capacity /></Card></div></Needs>; }

function Allotments() {
  const canEdit = useCan("update:b2b_allotment");
  const { page, setPage, reset } = usePage();
  const [packageId, setPackageId] = useState("");
  const params = { page, perPage: 15, packageId };
  const list = useQuery<Page<AdminAllotment>>(qkey("ops-allot", params), () => staff.get<Page<AdminAllotment>>("allotments", params));
  const router = useRouter();
  const meta = list.data?.meta;

  const columns: Column<AdminAllotment>[] = [
    { key: "partner", header: "Partner", render: (a) => <div><p className="font-medium">{a.partner.legalName}</p><p className="text-xs text-neutral-500">{a.partner.partnerCode}</p></div> },
    { key: "dep", header: "Departure", render: (a) => <div><p>{a.departure.package.title}</p><p className="text-xs text-neutral-500">{formatDate(a.departure.departureDate)}</p></div> },
    { key: "seats", header: "Allocated / booked / held", render: (a) => `${a.allocatedSeats} / ${a.bookedSeats} / ${a.heldSeats}` },
    { key: "rel", header: "Released", render: (a) => `${a.releaseBeforeHours}h before` },
    { key: "status", header: "Status", render: (a) => <Badge label={a.isActive ? "Active" : "Inactive"} color={a.isActive ? "green" : "gray"} /> },
    ...(canEdit ? [{ key: "act", header: "", render: (a: AdminAllotment) => <Link href={`/b2b/ops/allotments/${a.id}`} onClick={(e) => e.stopPropagation()} className={linkBtn}>Edit</Link> }] : []),
  ];

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-lg font-semibold">Partner allotments</h2>
        {canEdit && <Link href="/b2b/ops/allotments/create" className={primaryLink}>New allotment</Link>}
      </div>
      <p className="text-sm text-neutral-500">A dedicated block reserves seats for one partner until its release window opens; unused seats then return to the shared pool.</p>
      <div className="max-w-sm"><PackageSelect aria-label="Filter by package" placeholder="All packages" value={packageId} onChange={(e) => { setPackageId(e.target.value); reset(); }} /></div>
      {list.error && <Alert variant="error">{list.error}</Alert>}
      <DataTable columns={columns} rows={list.data?.items ?? []} loading={list.loading} empty="No allotments yet" onRowClick={(a) => router.push(`/b2b/ops/allotments/${a.id}`)} />
      {meta && <Pager page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} perPage={meta.perPage} onChange={setPage} />}

    </section>
  );
}

function Capacity() {
  const canEdit = useCan("update:travel");
  const [packageId, setPackageId] = useState("");
  const deps = useDepartures(packageId);

  const columns: Column<LookupDeparture>[] = [
    { key: "date", header: "Departure", render: (d) => <span className="font-medium">{formatDate(d.departureDate)}</span> },
    { key: "status", header: "Status", render: (d) => d.departureStatus ?? "—" },
    { key: "total", header: "Capacity", render: (d) => d.totalSeats == null ? <span className="text-neutral-400">Not tracked</span> : d.totalSeats },
    { key: "used", header: "Booked / held", render: (d) => `${d.bookedSeats ?? 0} / ${d.heldSeats ?? 0}` },
    { key: "cut", header: "Cut-off", render: (d) => `${d.cutoffHours ?? 24}h` },
    ...(canEdit ? [{ key: "act", header: "", render: (d: LookupDeparture) => <Link href={`/b2b/ops/allotments/capacity/${packageId}/${d.id}`} className={linkBtn}>Set capacity</Link> }] : []),
  ];

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Departure capacity</h2>
      <p className="text-sm text-neutral-500">Leave capacity blank to keep a departure uncapped (no seat limit enforced). Capacity can&apos;t drop below seats already booked, held or reserved by allotments.</p>
      <div className="max-w-sm"><PackageSelect aria-label="Package" value={packageId} onChange={(e) => setPackageId(e.target.value)} /></div>
      {packageId && <DataTable columns={columns} rows={deps.data?.items ?? []} loading={deps.loading} empty="No departures for this package" />}
    </section>
  );
}

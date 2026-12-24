"use client";

import { useState } from "react";
import Link from "next/link";
import { staff, useQuery, errorMessage } from "../lib/api";
import { formatDate, formatTotals } from "../lib/format";
import { Alert, Badge, Btn, DataTable, Input, PageHeader, type Column } from "../components/ui";
import type { DepartureReportRow } from "../types";
import { useCan } from "../components/session";
import { Needs, isoDay } from "./common";

const linkBtn = "inline-flex items-center rounded-[10px] border border-(--b2b-hairline) bg-white px-3 py-1.5 text-sm font-medium text-neutral-800 shadow-(--b2b-shadow) hover:bg-neutral-50";

export function DeparturesOps() { return <Needs perm="read:b2b_booking"><Inner /></Needs>; }

function Inner() {
  const canEditSeats = useCan("update:travel");
  const [from, setFrom] = useState(() => isoDay(new Date()));
  const [to, setTo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const list = useQuery<DepartureReportRow[]>(`ops-deps-report:${from}:${to}`, () => staff.get<DepartureReportRow[]>("reports/departures", { from, to }));

  const columns: Column<DepartureReportRow>[] = [
    { key: "date", header: "Departure", render: (d) => <span className="whitespace-nowrap font-medium">{formatDate(d.departureDate)}</span> },
    { key: "pkg", header: "Package", render: (d) => d.packageTitle },
    {
      key: "seats", header: "Seats", render: (d) => (
        <div className="whitespace-nowrap">
          <span className="tabular-nums">{d.booked} / {d.totalSeats ?? "∞"}</span>
          {d.totalSeats != null && <span className="ml-1.5 text-xs text-neutral-500">· {Math.max(d.totalSeats - d.booked, 0)} left</span>}
        </div>
      ),
    },
    { key: "b", header: "B2B bookings", render: (d) => d.b2bBookings },
    { key: "docs", header: "Pilgrims ready", render: (d) => d.pilgrims === 0 ? <span className="text-neutral-400">—</span> : <Badge label={`${d.pilgrimsReady} / ${d.pilgrims}`} color={d.pilgrimsReady === d.pilgrims ? "green" : "orange"} /> },
    { key: "o", header: "Outstanding", render: (d) => d.outstanding.length > 0 ? <span className="font-medium tabular-nums text-amber-700">{formatTotals(d.outstanding)}</span> : "—" },
    { key: "m", header: "", render: (d) => (
      <div className="flex justify-end gap-2">
        {canEditSeats && <Link href={`/b2b/ops/allotments/capacity/${d.packageId}/${d.id}?from=departures`} className={linkBtn}>Edit seats</Link>}
        <Btn size="sm" variant="outline" disabled={d.pilgrims === 0} onClick={() => staff.download(`reports/departures/${d.id}/manifest.csv`, {}, `manifest-${d.departureDate.slice(0, 10)}.csv`).catch((e) => setError(errorMessage(e)))}>Manifest CSV</Btn>
      </div>
    ) },
  ];

  return (
    <div>
      <PageHeader title="Departures & manifests" subtitle="“Pilgrims ready” counts travellers whose details and required documents are complete. The manifest lists every pilgrim for visa, permit and hotel applications." />
      <div className="mb-4 grid max-w-md grid-cols-2 gap-3">
        <Input label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input label="To (optional)" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
      </div>
      {(error ?? list.error) && <div className="mb-3"><Alert variant="error">{error ?? list.error}</Alert></div>}
      <DataTable columns={columns} rows={list.data ?? []} loading={list.loading} empty="No departures in this range" />
    </div>
  );
}

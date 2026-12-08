"use client";

import { useState } from "react";
import { staff, useQuery, errorMessage } from "../lib/api";
import { formatDate, formatMoney } from "../lib/format";
import { Alert, Badge, Btn, DataTable, Input, PageHeader, type Column } from "../components/ui";
import type { DepartureReportRow } from "../types";
import { Needs, isoDay } from "./common";

export function DeparturesOps() { return <Needs perm="read:b2b_booking"><Inner /></Needs>; }

function Inner() {
  const [from, setFrom] = useState(() => isoDay(new Date()));
  const [to, setTo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const list = useQuery<DepartureReportRow[]>(`ops-deps-report:${from}:${to}`, () => staff.get<DepartureReportRow[]>("reports/departures", { from, to }));

  const columns: Column<DepartureReportRow>[] = [
    { key: "date", header: "Departure", render: (d) => <span className="whitespace-nowrap font-medium">{formatDate(d.departureDate)}</span> },
    { key: "pkg", header: "Package", render: (d) => d.packageTitle },
    { key: "seats", header: "Seats", render: (d) => <span>{d.booked}{d.held > 0 ? ` + ${d.held} held` : ""} / {d.totalSeats ?? "∞"}</span> },
    { key: "b", header: "B2B bookings", render: (d) => d.b2bBookings },
    { key: "docs", header: "Pilgrims ready", render: (d) => d.pilgrims === 0 ? <span className="text-neutral-400">—</span> : <Badge label={`${d.pilgrimsReady} / ${d.pilgrims}`} color={d.pilgrimsReady === d.pilgrims ? "green" : "orange"} /> },
    { key: "o", header: "Outstanding", render: (d) => Number(d.outstanding) > 0 ? <span className="font-medium text-amber-700">{formatMoney(d.outstanding)}</span> : "—" },
    { key: "m", header: "", render: (d) => <Btn size="sm" variant="outline" disabled={d.pilgrims === 0} onClick={() => staff.download(`reports/departures/${d.id}/manifest.csv`, {}, `manifest-${d.departureDate.slice(0, 10)}.csv`).catch((e) => setError(errorMessage(e)))}>Manifest CSV</Btn> },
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

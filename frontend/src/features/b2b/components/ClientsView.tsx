"use client";

import { useEffect, useState } from "react";
import { portal, useQuery, type Page } from "../lib/api";
import { formatDate } from "../lib/format";
import { Alert, Badge, DataTable, PageHeader, Pager, SearchInput, type Column } from "./ui";
import type { SavedClient } from "../types";

/** Pilgrims this agency has booked before. IDs are masked here; pick one on a new booking to pre-fill the form. */
export function ClientsView() {
  const [page, setPage] = useState(1);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => { setQ(text.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [text]);
  const { data, error, loading } = useQuery<Page<SavedClient>>(`clients:${page}:${q}`, () => portal.get("clients", { page, perPage: 15, q }));

  const columns: Column<SavedClient>[] = [
    { key: "name", header: "Name", render: (c) => <div><p className="font-medium text-neutral-900">{c.fullName}</p><p className="text-xs text-neutral-500">{c.email}</p></div> },
    { key: "nat", header: "Nationality", render: (c) => c.nationality },
    { key: "id", header: "ID / passport", render: (c) => <span className="font-mono text-xs">{c.idMasked ?? "—"}</span> },
    { key: "exp", header: "Passport expiry", render: (c) => (c.passportExpiry ? <span className={c.passportExpiringSoon ? "font-medium text-red-600" : ""}>{formatDate(c.passportExpiry)}{c.passportExpiringSoon && <> <Badge label="Expires soon" color="red" /></>}</span> : "—") },
    { key: "trips", header: "Trips", render: (c) => c.trips },
    { key: "last", header: "Last trip", render: (c) => <div><p className="text-neutral-900">{c.lastTrip.title ?? "—"}</p><p className="text-xs text-neutral-500">{formatDate(c.lastTrip.startDate)}</p></div> },
  ];

  return (
    <div>
      <PageHeader title="Clients" subtitle="Pilgrims you have booked before — reuse them on new bookings." />
      {error && <div className="mb-4"><Alert variant="error">{error}</Alert></div>}
      <div className="mb-4 max-w-md"><SearchInput placeholder="Search name, email or ID…" value={text} onChange={setText} /></div>
      <DataTable columns={columns} rows={data?.items ?? []} loading={loading} empty="No clients yet — they appear here after your first booking" />
      {data && <Pager page={data.meta.currentPage} totalPages={data.meta.totalPages} onChange={setPage} total={data.meta.total} perPage={15} />}
    </div>
  );
}

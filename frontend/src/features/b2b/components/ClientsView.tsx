"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Eye } from "lucide-react";
import { portal, useQuery, type Page } from "../lib/api";
import { formatDate } from "../lib/format";
import { Alert, AvatarChip, Badge, DataTable, PageHeader, Pager, RowActions, SearchInput, SegmentedControl, TableToolbar, type Column } from "./ui";
import { useClientActions, type ClientRef } from "./ClientActions";
import { TravellerEditModal } from "./TravellerPanel";
import type { ClientDetail, SavedClient } from "../types";

/** Pilgrims this agency has booked before. IDs are masked here; pick one on a new booking to pre-fill the form. */
export function ClientsView() {
  const router = useRouter();
  const [tab, setTab] = useState<"ACTIVE" | "ARCHIVED">("ACTIVE");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<ClientRef | null>(null);
  useEffect(() => { const t = setTimeout(() => { setQ(text.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [text]);
  const { data, error, loading, reload } = useQuery<Page<SavedClient>>(`clients:${tab}:${page}:${perPage}:${q}`, () => portal.get("clients", { page, perPage, q, status: tab }));
  const { actionsFor, dialogs } = useClientActions({ onChanged: () => reload(), onEdit: setEditing });
  const ref = (c: SavedClient): ClientRef => ({ id: c.id, fullName: c.fullName, status: tab });

  const columns: Column<SavedClient>[] = [
    { key: "name", header: "Name", render: (c) => <div><AvatarChip name={c.fullName} /><p className="mt-0.5 text-xs text-neutral-500">{c.email}</p></div> },
    { key: "nat", header: "Nationality", render: (c) => c.nationality },
    { key: "id", header: "ID / passport", render: (c) => <span className="font-mono text-xs">{c.idMasked ?? "—"}</span> },
    { key: "exp", header: "Passport expiry", render: (c) => (c.passportExpiry ? <span className={c.passportExpiringSoon ? "font-medium text-red-600" : ""}>{formatDate(c.passportExpiry)}{c.passportExpiringSoon && <> <Badge label="Expires soon" color="red" /></>}</span> : "—") },
    { key: "trips", header: "Trips", render: (c) => c.trips },
    { key: "last", header: "Last trip", render: (c) => <div><p className="text-neutral-900">{c.lastTrip.title ?? "—"}</p><p className="text-xs text-neutral-500">{formatDate(c.lastTrip.startDate)}</p></div> },
    { key: "actions", header: "", render: (c) => <RowActions actions={[{ label: "View", icon: Eye, href: `/b2b/clients/${c.id}` }, ...actionsFor(ref(c))]} /> },
  ];

  return (
    <div>
      <PageHeader title="Clients" subtitle="Pilgrims you have booked before — reuse them on new bookings." />
      {error && <div className="mb-4"><Alert variant="error">{error}</Alert></div>}
      <TableToolbar
        search={<SearchInput className="w-full sm:w-72" placeholder="Search name, email or ID…" value={text} onChange={setText} />}
        filters={<SegmentedControl label="Clients shown" value={tab} onChange={(v) => { setTab(v); setPage(1); }} options={[{ value: "ACTIVE", label: "Active" }, { value: "ARCHIVED", label: "Archived" }]} />}
      />
      <DataTable columns={columns} rows={data?.items ?? []} loading={loading} empty={tab === "ARCHIVED" ? "No archived clients" : "No clients yet — they appear here after your first booking"} onRowClick={(c) => router.push(`/b2b/clients/${c.id}`)} />
      {data && <Pager page={data.meta.currentPage} totalPages={data.meta.totalPages} onChange={setPage} total={data.meta.total} perPage={perPage} onPerPageChange={(n) => { setPerPage(n); setPage(1); }} />}
      {dialogs}
      {editing && <ClientEdit id={editing.id} onClose={() => setEditing(null)} onDone={reload} />}
    </div>
  );
}

/** Loads the full client record, then shows the shared edit form. */
export function ClientEdit({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
  const { data } = useQuery<ClientDetail>(`client:${id}`, () => portal.get(`clients/${id}`));
  if (!data) return null;
  return <TravellerEditModal path={`clients/${id}`} t={data} onClose={onClose} onDone={onDone} />;
}

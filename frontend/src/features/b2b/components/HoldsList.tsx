"use client";

import { useState } from "react";
import { portal, useAction, useQuery, type Page } from "../lib/api";
import { formatDate } from "../lib/format";
import { Alert, Badge, Btn, Countdown, DataTable, PageHeader, Pager, Select, type BadgeColor, type Column } from "./ui";
import { useCanBook } from "./session";
import type { Hold, HoldStatus } from "../types";

const COLOR: Record<HoldStatus, BadgeColor> = { ACTIVE: "green", CONVERTED: "blue", EXPIRED: "gray", RELEASED: "orange" };
const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

export function HoldsList() {
  const canRelease = useCanBook();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [status, setStatus] = useState<HoldStatus | "">("");
  const { data, loading, reload } = useQuery<Page<Hold>>(`holds:${page}:${perPage}:${status}`, () => portal.get("inventory/holds", { page, perPage, status }), { refetchMs: 30_000 });
  const release = useAction((id: string) => portal.send<Hold>("POST", `inventory/holds/${id}/release`), { success: "Seat hold released" });
  const [busy, setBusy] = useState<string | null>(null);

  const columns: Column<Hold>[] = [
    { key: "pkg", header: "Package", render: (h) => <div><p className="font-medium text-neutral-900">{h.departure.package.title}</p><p className="text-xs text-neutral-500">Departs {formatDate(h.departure.departureDate)}</p></div> },
    { key: "seats", header: "Seats", render: (h) => h.seatsHeld },
    { key: "status", header: "Status", render: (h) => <Badge label={label(h.effectiveStatus)} color={COLOR[h.effectiveStatus]} /> },
    { key: "left", header: "Time left", render: (h) => (h.effectiveStatus === "ACTIVE" ? <Countdown expiresAt={h.expiresAt} /> : <span className="text-neutral-400">—</span>) },
    { key: "created", header: "Created", render: (h) => <span className="text-neutral-600">{formatDate(h.createdAt)}</span> },
    { key: "act", header: "", render: (h) => (canRelease && h.effectiveStatus === "ACTIVE" ? <Btn variant="outline" size="sm" loading={busy === h.id} onClick={async () => { setBusy(h.id); if (await release.run(h.id)) reload(); setBusy(null); }}>Release</Btn> : null) },
  ];

  return (
    <div>
      <PageHeader title="Seat holds" />
      <div className="mb-4 max-w-xs"><Select aria-label="Status" value={status} placeholder="All statuses" options={(["ACTIVE", "CONVERTED", "EXPIRED", "RELEASED"] as const).map((s) => ({ value: s, label: label(s) }))} onChange={(e) => { setStatus(e.target.value as HoldStatus | ""); setPage(1); }} /></div>
      {release.error && <div className="mb-4"><Alert variant="error" onClose={release.clearError}>{release.error}</Alert></div>}
      <DataTable columns={columns} rows={data?.items ?? []} loading={loading} empty="No seat holds yet" />
      {data && <Pager page={data.meta.currentPage} totalPages={data.meta.totalPages} onChange={setPage} total={data.meta.total} perPage={perPage} onPerPageChange={(n) => { setPerPage(n); setPage(1); }} />}
    </div>
  );
}

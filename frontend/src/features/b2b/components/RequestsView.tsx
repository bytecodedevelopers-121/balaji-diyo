"use client";

import { useState } from "react";
import { portal, useQuery, type Page } from "../lib/api";
import { formatDate } from "../lib/format";
import { Badge, DataTable, PageHeader, Pager, Select, useNow, type BadgeColor, type Column } from "./ui";
import type { SlaStatus, SlaTicket } from "../types";

const COLOR: Record<SlaStatus, BadgeColor> = { OPEN: "blue", IN_PROGRESS: "indigo", ESCALATED: "orange", BREACHED: "red", RESOLVED: "green" };
const pretty = (s: string) => s.replace("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

const span = (ms: number): string => {
  const m = Math.floor(Math.abs(ms) / 60_000);
  const h = Math.floor(m / 60);
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h > 0 ? `${h}h ${m % 60}m` : `${m}m`;
};

function TimeLeft({ t }: { t: SlaTicket }) {
  const now = useNow(30_000);
  if (t.status === "RESOLVED") return <span className="text-neutral-400">—</span>;
  const ms = new Date(t.dueAt).getTime() - now;
  return ms >= 0 ? <span className="text-neutral-700">{span(ms)} left</span> : <span className="font-medium text-red-600">overdue {span(ms)}</span>;
}

export function RequestsView() {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [status, setStatus] = useState<SlaStatus | "">("");
  const { data, loading } = useQuery<Page<SlaTicket>>(`sla:${page}:${perPage}:${status}`, () => portal.get("sla-tickets", { page, perPage, status }), { refetchMs: 60_000 });
  const columns: Column<SlaTicket>[] = [
    { key: "ref", header: "Reference", render: (t) => <span className="font-mono">{t.reference ?? "—"}</span> },
    { key: "subject", header: "Request", render: (t) => t.subject },
    { key: "status", header: "Status", render: (t) => <Badge label={pretty(t.status)} color={COLOR[t.status]} /> },
    { key: "due", header: "Response due", render: (t) => <div><p>{formatDate(t.dueAt)}</p><p className="text-xs"><TimeLeft t={t} /></p></div> },
    { key: "created", header: "Opened", render: (t) => <span className="text-neutral-600">{formatDate(t.createdAt)}</span> },
  ];
  return (
    <div>
      <PageHeader title="Request tracking" subtitle="On-request bookings and amendments are answered within your tier's response time." />
      <div className="mb-4 max-w-xs"><Select aria-label="Status" value={status} placeholder="All statuses" options={(["OPEN", "IN_PROGRESS", "ESCALATED", "BREACHED", "RESOLVED"] as const).map((s) => ({ value: s, label: pretty(s) }))} onChange={(e) => { setStatus(e.target.value as SlaStatus | ""); setPage(1); }} /></div>
      <DataTable columns={columns} rows={data?.items ?? []} loading={loading} empty="No requests yet" />
      {data && <Pager page={data.meta.currentPage} totalPages={data.meta.totalPages} onChange={setPage} total={data.meta.total} perPage={perPage} onPerPageChange={(n) => { setPerPage(n); setPage(1); }} />}
    </div>
  );
}

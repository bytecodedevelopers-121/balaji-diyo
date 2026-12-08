"use client";

import { useState } from "react";
import { staff, useAction, useQuery, type Page } from "../lib/api";
import { formatDate } from "../lib/format";
import { Alert, Badge, Btn, DataTable, Input, Modal, PageHeader, Pager, Select, Textarea, useNow, type BadgeColor, type Column } from "../components/ui";
import { useCan } from "../components/session";
import type { SlaPriority, SlaStatus, SlaTicket } from "../types";
import { Needs, label, qkey, usePage } from "./common";

const PRIORITY: Record<SlaPriority, BadgeColor> = { LOW: "gray", NORMAL: "blue", HIGH: "orange", URGENT: "red" };
const STATUS: Record<SlaStatus, BadgeColor> = { OPEN: "blue", IN_PROGRESS: "indigo", ESCALATED: "orange", BREACHED: "red", RESOLVED: "green" };
const toLocalInput = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const fmt = (ms: number) => { const m = Math.floor(Math.abs(ms) / 60_000); const h = Math.floor(m / 60); return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h > 0 ? `${h}h ${m % 60}m` : `${m}m`; };

function TimeLeft({ ticket }: { ticket: Pick<SlaTicket, "dueAt" | "status"> }) {
  const now = useNow(30_000);
  if (ticket.status === "RESOLVED") return <span className="text-neutral-400">—</span>;
  const ms = new Date(ticket.dueAt).getTime() - now;
  return ms >= 0 ? <span>{fmt(ms)} left</span> : <span className="font-medium text-red-600">overdue {fmt(ms)}</span>;
}

export function SlaOps() { return <Needs perm="read:b2b_sla"><Inner /></Needs>; }

function Inner() {
  const canEdit = useCan("update:b2b_sla");
  const { page, setPage, reset } = usePage();
  const [status, setStatus] = useState<SlaStatus | "">("");
  const [overdue, setOverdue] = useState(false);
  const params = { page, perPage: 15, status, overdue: overdue || undefined };
  const list = useQuery<Page<SlaTicket>>(qkey("ops-sla", params), () => staff.get<Page<SlaTicket>>("sla-tickets", params));
  const [ticket, setTicket] = useState<SlaTicket | null>(null);
  const [notes, setNotes] = useState("");
  const [priority, setPriority] = useState<SlaPriority>("NORMAL");
  const [due, setDue] = useState("");
  const update = useAction((id: string, body: unknown) => staff.send("PATCH", `sla-tickets/${id}`, body).then(() => true as const));
  const items = list.data?.items ?? [];
  const meta = list.data?.meta;
  const attention = items.filter((t) => t.status === "ESCALATED" || t.status === "BREACHED").length;

  const open = (t: SlaTicket) => { update.clearError(); setTicket(t); setNotes(t.notes ?? ""); setPriority(t.priority); setDue(toLocalInput(t.dueAt)); };
  const act = async (status?: "IN_PROGRESS" | "ESCALATED" | "RESOLVED") => {
    if (!ticket) return;
    const body = { ...(status ? { status } : {}), notes, priority, ...(due && new Date(due).toISOString() !== ticket.dueAt ? { dueAt: new Date(due).toISOString() } : {}) };
    if (await update.run(ticket.id, body)) { setTicket(null); list.reload(); }
  };

  const columns: Column<SlaTicket>[] = [
    { key: "ref", header: "Reference", render: (t) => <span className="font-mono font-medium">{t.reference ?? "—"}</span> },
    { key: "partner", header: "Partner", render: (t) => <div><p>{t.partner?.legalName}</p><p className="text-xs text-neutral-500">{t.partner?.partnerCode}</p></div> },
    { key: "subject", header: "Request", render: (t) => t.subject },
    { key: "priority", header: "Priority", render: (t) => <Badge label={label(t.priority)} color={PRIORITY[t.priority]} /> },
    { key: "status", header: "Status", render: (t) => <Badge label={label(t.status)} color={STATUS[t.status]} /> },
    { key: "due", header: "Due", render: (t) => <div><p className="whitespace-nowrap">{formatDate(t.dueAt)}</p><p className="text-xs"><TimeLeft ticket={t} /></p></div> },
    { key: "act", header: "", render: (t) => <Btn variant="outline" size="sm" onClick={() => open(t)}>{canEdit ? "Manage" : "View"}</Btn> },
  ];

  const editable = !!ticket && canEdit && ticket.status !== "RESOLVED";
  return (
    <div>
      <PageHeader title="SLA tickets" />
      {attention > 0 && <div className="mb-4"><Alert variant="warning">{attention} ticket(s) on this page are escalated or breached.</Alert></div>}
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-56"><Select aria-label="Status" value={status} placeholder="All statuses" options={(["OPEN", "IN_PROGRESS", "ESCALATED", "BREACHED", "RESOLVED"] as const).map((s) => ({ value: s, label: label(s) }))} onChange={(e) => { setStatus(e.target.value as SlaStatus | ""); reset(); }} /></div>
        <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={overdue} onChange={(e) => { setOverdue(e.target.checked); reset(); }} /> Overdue only</label>
      </div>
      {list.error && <Alert variant="error">{list.error}</Alert>}
      <DataTable columns={columns} rows={items} loading={list.loading} empty="No tickets" />
      {meta && <div className="mt-3"><Pager page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} perPage={meta.perPage} onChange={setPage} /></div>}

      <Modal open={!!ticket} wide onClose={() => setTicket(null)} title={ticket?.reference ?? "Ticket"}
        footer={editable && ticket ? (
          <div className="flex flex-wrap justify-end gap-2">
            <Btn variant="secondary" onClick={() => setTicket(null)}>Close</Btn>
            <Btn variant="outline" loading={update.pending} onClick={() => act()}>Save notes</Btn>
            {ticket.status !== "ESCALATED" && ticket.status !== "BREACHED" && <Btn variant="outline" loading={update.pending} onClick={() => act("ESCALATED")}>Escalate now</Btn>}
            {(ticket.status === "OPEN" || ticket.status === "ESCALATED") && <Btn variant="outline" loading={update.pending} onClick={() => act("IN_PROGRESS")}>Start work</Btn>}
            <Btn loading={update.pending} onClick={() => act("RESOLVED")}>Resolve</Btn>
          </div>
        ) : <div className="flex justify-end"><Btn variant="secondary" onClick={() => setTicket(null)}>Close</Btn></div>}>
        {ticket && (
          <div className="space-y-3 text-sm">
            {update.error && <Alert variant="error">{update.error}</Alert>}
            <div className="flex flex-wrap items-center gap-3"><Badge label={label(ticket.status)} color={STATUS[ticket.status]} /><span className="text-neutral-600">{ticket.partner?.legalName}</span><TimeLeft ticket={ticket} /></div>
            <p>{ticket.subject}</p>
            {editable && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Select label="Priority" value={priority} options={(["LOW", "NORMAL", "HIGH", "URGENT"] as const).map((p) => ({ value: p, label: label(p) }))} onChange={(e) => setPriority(e.target.value as SlaPriority)} />
                <Input label="Due" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} hint="Extend this when moving an overdue ticket to In progress." />
              </div>
            )}
            <Textarea label="Internal notes (never shown to the partner)" rows={4} value={notes} disabled={!canEdit} onChange={(e) => setNotes(e.target.value)} />
          </div>
        )}
      </Modal>
    </div>
  );
}

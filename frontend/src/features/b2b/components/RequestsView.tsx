"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Eye, Undo2 } from "lucide-react";
import { portal, useQuery, type Page } from "../lib/api";
import { formatDate } from "../lib/format";
import { Badge, ConfirmDialog, DataTable, PageHeader, Pager, RowActions, Select, TableToolbar, useNow, type BadgeColor, type Column } from "./ui";
import { CancelBookingDialog } from "./CancelBookingDialog";
import { useCan } from "./session";
import type { AnyB2BBooking } from "../types";
import type { SlaStatus, SlaTicket } from "../types";

export const SLA_COLOR: Record<SlaStatus, BadgeColor> = { OPEN: "blue", IN_PROGRESS: "indigo", ESCALATED: "orange", BREACHED: "red", RESOLVED: "green" };
export const prettySla = (s: string) => s.replace("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

const span = (ms: number): string => {
  const m = Math.floor(Math.abs(ms) / 60_000);
  const h = Math.floor(m / 60);
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h > 0 ? `${h}h ${m % 60}m` : `${m}m`;
};

export function TimeLeft({ t }: { t: SlaTicket }) {
  const now = useNow(30_000);
  if (t.status === "RESOLVED") return <span className="text-neutral-400">—</span>;
  const ms = new Date(t.dueAt).getTime() - now;
  return ms >= 0 ? <span className="text-neutral-700">{span(ms)} left</span> : <span className="font-medium text-red-600">overdue {span(ms)}</span>;
}

export function RequestsView() {
  const router = useRouter();
  const canUpdate = useCan("update:portal_booking");
  const [withdrawing, setWithdrawing] = useState<SlaTicket | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [status, setStatus] = useState<SlaStatus | "">("");
  const { data, loading, reload } = useQuery<Page<SlaTicket>>(`sla:${page}:${perPage}:${status}`, () => portal.get("sla-tickets", { page, perPage, status }), { refetchMs: 60_000 });
  const columns: Column<SlaTicket>[] = [
    { key: "ref", header: "Reference", render: (t) => <span className="font-mono">{t.reference ?? "—"}</span> },
    { key: "subject", header: "Request", render: (t) => t.subject },
    { key: "status", header: "Status", render: (t) => <Badge label={prettySla(t.status)} color={SLA_COLOR[t.status]} /> },
    { key: "due", header: "Response due", render: (t) => <div><p>{formatDate(t.dueAt)}</p><p className="text-xs"><TimeLeft t={t} /></p></div> },
    { key: "created", header: "Opened", render: (t) => <span className="text-neutral-600">{formatDate(t.createdAt)}</span> },
    { key: "actions", header: "", render: (t) => (
      <RowActions actions={[
        { label: "View", icon: Eye, href: `/b2b/requests/${t.id}` },
        { label: "Withdraw request", icon: Undo2, tone: "danger", hidden: !canUpdate || !(t.bookingId || t.customBookingId), disabled: t.status === "RESOLVED", reason: "Already answered", onClick: () => setWithdrawing(t) },
      ]} />
    ) },
  ];
  return (
    <div>
      <PageHeader title="Request tracking" subtitle="On-request bookings and amendments are answered by our team. Track their status here." />
      <TableToolbar filters={<Select className="w-48" aria-label="Status" value={status} placeholder="All statuses" options={(["OPEN", "IN_PROGRESS", "ESCALATED", "BREACHED", "RESOLVED"] as const).map((s) => ({ value: s, label: prettySla(s) }))} onChange={(e) => { setStatus(e.target.value as SlaStatus | ""); setPage(1); }} />} />
      <DataTable columns={columns} rows={data?.items ?? []} loading={loading} empty="No requests yet" onRowClick={(t) => router.push(`/b2b/requests/${t.id}`)} />
      {withdrawing && <WithdrawRequest ticket={withdrawing} onClose={() => setWithdrawing(null)} onDone={reload} />}
      {data && <Pager page={data.meta.currentPage} totalPages={data.meta.totalPages} onChange={setPage} total={data.meta.total} perPage={perPage} onPerPageChange={(n) => { setPerPage(n); setPage(1); }} />}
    </div>
  );
}

/** Withdrawing a request cancels the booking behind it — allowed only while that booking still awaits approval. */
export function WithdrawRequest({ ticket, onClose, onDone }: { ticket: SlaTicket; onClose: () => void; onDone: () => void }) {
  const bookingId = ticket.bookingId ?? ticket.customBookingId;
  const { data: booking, error } = useQuery<AnyB2BBooking>(bookingId ? `booking:${bookingId}` : null, () => portal.get(`bookings/${bookingId}`));
  if (error) return <ConfirmDialog open onClose={onClose} title="Can't withdraw" confirmLabel="OK" cancelLabel="Close" error={error} onConfirm={onClose} />;
  if (!booking) return null;
  if (booking.b2bStatus !== "PENDING_APPROVAL") return <ConfirmDialog open onClose={onClose} title="Can't withdraw" confirmLabel="OK" cancelLabel="Close" onConfirm={onClose}><p>This request is already being acted on. To change a confirmed booking, request an amendment or cancel it from the booking page.</p></ConfirmDialog>;
  return <CancelBookingDialog booking={booking} open onClose={onClose} onDone={onDone} />;
}

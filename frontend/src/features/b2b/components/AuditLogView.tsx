"use client";

import { useState } from "react";
import { portal, staff, useQuery, errorMessage, type Page } from "../lib/api";
import { Alert, Btn, Card, DataTable, Input, PageHeader, Pager, Select, type Column } from "./ui";
import { usePartnerOptions, daysAgo, isoDay, qkey, Needs } from "../ops/common";
import { useCan } from "./session";

interface AuditEntry {
  id: string;
  createdAt: string;
  loggerType: string;
  loggerId: string;
  actionKey: string | null;
  actionTitle: string | null;
  actionData: unknown;
  partnerId: string | null;
  ipAddress: string | null;
  actor: { id: string; name: string | null; email: string } | null;
}
type AuditPage = Page<AuditEntry> & { scope?: "agency" | "self" };

const ACTIONS = [
  { value: "auth", label: "Sign-ins" }, { value: "booking", label: "Bookings" }, { value: "traveller", label: "Travellers & documents" },
  { value: "client", label: "Clients" }, { value: "wallet", label: "Wallet" }, { value: "payment_proof", label: "Payment proofs" },
  { value: "team", label: "Users & roles" }, { value: "partner", label: "Agency profile" }, { value: "hold", label: "Seat holds" },
];

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export function AuditLogView({ audience }: { audience: "partner" | "staff" }) {
  const body = <Inner audience={audience} />;
  return audience === "staff" ? <Needs perm="read:activity-log">{body}</Needs> : body;
}

function Inner({ audience }: { audience: "partner" | "staff" }) {
  const client = audience === "staff" ? staff : portal;
  const canViewAll = useCan("read:portal_audit");
  const partners = usePartnerOptions();
  const [from, setFrom] = useState(() => daysAgo(30));
  const [to, setTo] = useState(() => isoDay(new Date()));
  const [action, setAction] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const filters = { from, to, action, ...(audience === "staff" ? { partnerId } : {}) };
  const list = useQuery<AuditPage>(qkey(`audit-${audience}`, { ...filters, page }), () => client.get<AuditPage>("audit-log", { ...filters, page, perPage: 20 }));
  const meta = list.data?.meta;
  const change = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

  const exportCsv = async () => {
    setErr(null); setExporting(true);
    try { await client.download("audit-log/export", Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) as Record<string, string>, `audit-log-${from}_${to}.csv`); } catch (e) { setErr(errorMessage(e)); } finally { setExporting(false); }
  };

  const columns: Column<AuditEntry>[] = [
    { key: "when", header: "When", render: (r) => <span className="whitespace-nowrap">{when(r.createdAt)}</span> },
    { key: "who", header: "User", render: (r) => <div><p className="font-medium">{r.actor?.name || r.actor?.email || (r.loggerType === "system" ? "System" : r.loggerId)}</p>{r.actor?.name && <p className="text-xs text-neutral-500">{r.actor.email}</p>}</div> },
    ...(audience === "staff" ? [{ key: "type", header: "Side", render: (r: AuditEntry) => (r.loggerType === "admin" ? "Staff" : r.loggerType === "user" ? "Agency" : "System") }] : []),
    { key: "what", header: "Activity", render: (r) => <div><p>{r.actionTitle ?? r.actionKey}</p><p className="font-mono text-xs text-neutral-400">{r.actionKey}</p></div> },
    { key: "ip", header: "IP", render: (r) => <span className="text-xs text-neutral-500">{r.ipAddress ?? "—"}</span> },
  ];

  return (
    <div className="space-y-4">
      <PageHeader title="Audit log" action={<Btn variant="outline" onClick={exportCsv} loading={exporting}>Export CSV</Btn>} />
      {audience === "partner" && !canViewAll && <Alert variant="info">You are seeing your own activity. Ask an agency admin for audit access to view everyone&apos;s.</Alert>}
      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <Input label="From" type="date" value={from} max={to} onChange={(e) => change(setFrom)(e.target.value)} />
          <Input label="To" type="date" value={to} min={from} onChange={(e) => change(setTo)(e.target.value)} />
          <Select label="Activity" value={action} placeholder="All activity" options={ACTIONS} onChange={(e) => change(setAction)(e.target.value)} />
          {audience === "staff" && <Select label="Agency" value={partnerId} placeholder="All agencies" options={partners} onChange={(e) => change(setPartnerId)(e.target.value)} />}
        </div>
      </Card>
      {err && <Alert variant="error" onClose={() => setErr(null)}>{err}</Alert>}
      {list.error && <Alert variant="error">{list.error}</Alert>}
      <DataTable columns={columns} rows={list.data?.items ?? []} loading={list.loading} empty="No activity in this period" />
      {meta && <Pager page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} perPage={meta.perPage} onChange={setPage} />}
    </div>
  );
}

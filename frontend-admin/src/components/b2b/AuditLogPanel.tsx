import { History } from "lucide-react";
import { AdminButton, AdminCard, Pill } from "@/components/b2b/admin-kit";
import { AdminTable, type DataColumn } from "@/components/b2b/data-table";
import { DateField, ExportButton } from "@/components/b2b/ops-ui";
import { FilterSelect } from "@/components/b2b/wallet-console";
import { formatDateTime } from "@/components/b2b/b2b-helpers";
import { useB2BAuditLog, usePartnerOptions } from "@/hooks/queries/useB2BOps";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { b2bReportOps } from "@/services/b2b-ops.service";
import type { B2BAuditEntry } from "@/types/b2b";

const ACTIONS = [
  { value: "auth", label: "Sign-ins" }, { value: "booking", label: "Bookings" }, { value: "traveller", label: "Travellers and documents" }, { value: "client", label: "Clients" },
  { value: "wallet", label: "Wallet top-ups" }, { value: "settlement", label: "Wallet adjustments" }, { value: "payment_proof", label: "Payment receipts" }, { value: "team", label: "Users and roles" }, { value: "partner", label: "Agency profile and prices" }, { value: "allotment", label: "Allotments" }, { value: "departure", label: "Departure seats" },
];

const actorName = (e: B2BAuditEntry) => e.actor?.name || e.actor?.email || (e.loggerType === "system" ? "System" : "Unknown user");

/** Who did what and when: for one agency, or across all of them. */
export function AuditLogPanel({ partnerId }: { partnerId?: string }) {
  const url = useUrlFilters();
  const action = ACTIONS.find((a) => a.value === url.get("action"))?.value;
  const agency = partnerId ?? (url.get("partner") || undefined);
  const from = url.getDay("from");
  const to = url.getDay("to");
  const filters = { action, partnerId: agency, from: from || undefined, to: to || undefined };
  const filtered = !!(action || (!partnerId && agency) || from || to);
  const partners = usePartnerOptions(!partnerId);
  const { data, isLoading, isFetching, error, refetch } = useB2BAuditLog({ ...filters, page: url.page, perPage: 25 });
  const clear = () => url.set({ action: null, partner: null, from: null, to: null });

  const columns: DataColumn<B2BAuditEntry>[] = [
    { key: "when", label: "When", render: (e) => <span className="whitespace-nowrap tabular-nums text-slate-700">{formatDateTime(e.createdAt)}</span> },
    { key: "what", label: "Activity", className: "min-w-[220px]", render: (e) => <><p className="text-slate-900">{e.actionTitle ?? e.actionKey ?? "—"}</p>{e.actionTitle && <p className="mt-0.5 font-mono text-xs text-slate-500">{e.actionKey}</p>}</> },
    { key: "who", label: "By", render: (e) => <><p className="text-slate-900">{actorName(e)}</p>{e.actor?.name && <p className="mt-0.5 text-xs text-slate-500">{e.actor.email}</p>}</> },
    { key: "side", label: "Side", render: (e) => <Pill tone="slate" dot={false}>{e.loggerType === "admin" ? "Staff" : e.loggerType === "user" ? "Agency" : "System"}</Pill> },
    ...(partnerId || !partners.data ? [] : [{ key: "agency", label: "Agency", render: (e: B2BAuditEntry) => <span className="text-[13px] text-slate-700">{partners.data.find((p) => p.value === e.partnerId)?.label ?? "—"}</span> }]),
    { key: "ip", label: "IP address", render: (e) => <span className="font-mono text-xs text-slate-500">{e.ipAddress ?? "—"}</span> },
  ];

  return (
    <AdminCard className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3">
        <FilterSelect label="Activity" value={action ?? ""} onChange={(e) => url.set({ action: e.target.value })}>
          <option value="">All activity</option>
          {ACTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
        </FilterSelect>
        {!partnerId && !!partners.data?.length && (
          <FilterSelect label="Agency" className="max-w-56" value={agency ?? ""} onChange={(e) => url.set({ partner: e.target.value })}>
            <option value="">All agencies</option>
            {partners.data.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </FilterSelect>
        )}
        <DateField label="From" value={from} max={to} onChange={(v) => url.set({ from: v })} />
        <DateField label="To" value={to} min={from} onChange={(v) => url.set({ to: v })} />
        {filtered && <AdminButton variant="ghost" size="sm" onClick={clear}>Clear</AdminButton>}
        <div className="ml-auto"><ExportButton url={b2bReportOps.auditExportUrl} params={filters} filename="b2b-audit-log.csv" /></div>
      </div>
      <AdminTable label="Audit log" columns={columns} rows={data?.items ?? []} isLoading={isLoading} isFetching={isFetching} error={error} onRetry={() => void refetch()}
        empty={{ icon: <History className="h-5 w-5" />, title: "No activity yet", body: "Sign-ins, bookings, payments and staff decisions are recorded here." }}
        onClearFilters={filtered ? clear : undefined} meta={data?.meta} noun={["entry", "entries"]} onPageChange={(page) => url.set({ page })} />
    </AdminCard>
  );
}

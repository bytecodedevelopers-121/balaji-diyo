import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PlaneTakeoff } from "lucide-react";
import { AdminButton, AdminCanvas, AdminCard, Pill } from "@/components/b2b/admin-kit";
import { AdminTable, type DataColumn } from "@/components/b2b/data-table";
import { DateField, ExportButton, PageHead, linkClass } from "@/components/b2b/ops-ui";
import { CapacityDialog } from "@/components/b2b/SeatDialogs";
import { FilterSelect } from "@/components/b2b/wallet-console";
import { formatDay, formatMoney, isoDay, travelCountdown } from "@/components/b2b/b2b-helpers";
import { useDepartureReport, usePackageOptions } from "@/hooks/queries/useB2BOps";
import { usePermission } from "@/hooks/usePermission";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { b2bReportOps } from "@/services/b2b-ops.service";
import { PATHS } from "@/constants/PATHS";
import { COMPANY_INFO } from "@/constants";
import type { DepartureReportRow } from "@/types/b2b";

/** The API returns at most this many departures. */
const ROW_LIMIT = 200;

export default function B2BDeparturesPage() {
  const url = useUrlFilters();
  const canEditSeats = usePermission("update:travel");
  const [editing, setEditing] = useState<DepartureReportRow | null>(null);
  const today = isoDay(new Date());
  const from = url.getDay("from", today);
  const to = url.getDay("to");
  const packageId = url.get("package") || undefined;
  const filtered = from !== today || !!to || !!packageId;
  const packages = usePackageOptions();
  const invalid = !!to && from > to;
  const { data, isLoading, isFetching, error, refetch } = useDepartureReport({ from, to: to || undefined, packageId }, !invalid);
  const rows = invalid ? [] : data ?? [];
  useEffect(() => { document.title = `B2B Departures | ${COMPANY_INFO.name} Admin`; }, []);

  const columns: DataColumn<DepartureReportRow>[] = [
    { key: "date", label: "Departure", render: (d) => <div className="whitespace-nowrap"><p className="font-medium tabular-nums text-slate-900">{formatDay(d.departureDate)}</p><p className="mt-0.5 text-xs text-slate-500">{travelCountdown(d.departureDate)}</p></div> },
    { key: "package", label: "Package", className: "min-w-[180px]", render: (d) => d.packageTitle },
    { key: "seats", label: "Seats booked", render: (d) => <div className="whitespace-nowrap tabular-nums"><p className="text-slate-900">{d.booked}{d.totalSeats !== null && ` of ${d.totalSeats}`}</p><p className="mt-0.5 text-xs text-slate-500">{d.totalSeats === null ? "No seat limit" : `${Math.max(d.totalSeats - d.booked, 0)} left`}</p></div> },
    { key: "bookings", label: "Agency bookings", render: (d) => d.b2bBookings > 0
      ? <Link to={`${PATHS.B2B_BOOKINGS}?${new URLSearchParams({ queue: "all", package: d.packageId, departure: d.id })}`} className={`${linkClass} tabular-nums`}>{d.b2bBookings}</Link>
      : <span className="text-slate-400">None</span> },
    { key: "ready", label: "Travellers ready", render: (d) => d.pilgrims === 0 ? <span className="text-slate-400">—</span> : <Pill tone={d.pilgrimsReady === d.pilgrims ? "emerald" : "amber"}>{d.pilgrimsReady} of {d.pilgrims}</Pill> },
    { key: "due", label: "Still due", align: "right", render: (d) => d.outstanding.length ? <ul className="whitespace-nowrap font-medium tabular-nums text-amber-700">{d.outstanding.map((o) => <li key={o.currency}>{formatMoney(o.amount, o.currency)}</li>)}</ul> : <span className="text-slate-400">—</span> },
    { key: "act", label: "", align: "right", render: (d) => (
      <div className="flex justify-end gap-1.5">
        {canEditSeats && <AdminButton variant="secondary" size="sm" onClick={() => setEditing(d)} aria-label={`Edit seats for ${d.packageTitle} on ${formatDay(d.departureDate)}`}>Edit seats</AdminButton>}
        <ExportButton url={b2bReportOps.manifestUrl(d.id)} filename={`manifest-${d.departureDate.slice(0, 10)}-${d.id.slice(-6)}.csv`} label="Manifest" disabled={d.pilgrims === 0} title={d.pilgrims === 0 ? "No travellers yet" : "Download every traveller for visas, permits and hotels"} />
      </div>
    ) },
  ];

  return (
    <AdminCanvas>
      <PageHead title="Departures" description="Seats, agency bookings and traveller readiness for each departure. A traveller is ready once their details and required documents are complete." />
      <AdminCard className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3">
          <FilterSelect label="Package" className="max-w-64" value={packageId ?? ""} onChange={(e) => url.set({ package: e.target.value })}>
            <option value="">All packages</option>{packages.data?.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </FilterSelect>
          <DateField label="From" value={from} max={to} onChange={(v) => url.set({ from: v })} />
          <DateField label="To" value={to} min={from} onChange={(v) => url.set({ to: v })} />
          {filtered && <AdminButton variant="ghost" size="sm" onClick={() => url.set({ from: null, to: null, package: null })}>Clear</AdminButton>}
        </div>
        <AdminTable label="Departures" columns={columns} rows={rows} isLoading={isLoading} isFetching={isFetching} error={error} onRetry={() => void refetch()} minWidth="min-w-[1000px]" noun={["departure", "departures"]}
          empty={{ icon: <PlaneTakeoff className="h-5 w-5" />, title: "No upcoming departures", body: "Departures added to a package appear here." }} onClearFilters={filtered ? () => url.set({ from: null, to: null, package: null }) : undefined} />
        {rows.length >= ROW_LIMIT && <p className="border-t border-slate-200 px-4 py-3 text-[13px] text-slate-500">Showing the first {ROW_LIMIT} departures. Choose a package or a shorter period to see the rest.</p>}
      </AdminCard>
      {editing && <CapacityDialog departureId={editing.id} title={editing.packageTitle} onClose={() => setEditing(null)} />}
    </AdminCanvas>
  );
}

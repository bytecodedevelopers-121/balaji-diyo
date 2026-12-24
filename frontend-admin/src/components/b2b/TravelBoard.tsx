import { Link } from "react-router-dom";
import { CalendarDays } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { AdminButton, AdminCard, TablePager } from "@/components/b2b/admin-kit";
import { BookingStatusBadge } from "@/components/b2b/b2b-ui";
import { AdminTable, type DataColumn } from "@/components/b2b/data-table";
import { DateField, LoadingBlock, linkClass } from "@/components/b2b/ops-ui";
import { FilterSelect } from "@/components/b2b/wallet-console";
import { formatDay, formatMoney, travelCountdown } from "@/components/b2b/b2b-helpers";
import { usePackageOptions, usePartnerOptions, useTravelBoardAgencies, useTravelBoardBookings, useTravelBoardDestinations } from "@/hooks/queries/useB2BOps";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { getErrorMessage } from "@/lib/apiError";
import { cn } from "@/utils";
import { PATHS } from "@/constants/PATHS";
import type { TravelBoardBooking } from "@/types/b2b";

const COLUMNS: DataColumn<TravelBoardBooking>[] = [
  { key: "ref", label: "Booking", render: (b) => <><Link to={PATHS.B2B_BOOKING_DETAIL(b.id)} className={`${linkClass} whitespace-nowrap font-mono text-[13px]`}>{b.reference}</Link>{b.kind === "CUSTOM" && <p className="mt-0.5 text-xs text-slate-500">Custom request</p>}</> },
  { key: "trip", label: "Trip", className: "min-w-[160px]", render: (b) => <><p className="text-slate-900">{b.package?.title ?? "—"}</p><p className="mt-0.5 text-xs text-slate-500">{b.package?.destination.title}</p></> },
  { key: "travel", label: "Travel", render: (b) => <div className="whitespace-nowrap"><p className="tabular-nums text-slate-900">{formatDay(b.startDate)}</p><p className="mt-0.5 text-xs text-slate-500">{travelCountdown(b.startDate)}</p></div> },
  { key: "pax", label: "Travellers", render: (b) => <><p className="tabular-nums text-slate-900">{b.pax}</p><p className="mt-0.5 text-xs text-slate-500">{b.leadClient ?? "—"}</p></> },
  { key: "net", label: "Net price", align: "right", render: (b) => (b.netPayable ? <span className="font-medium tabular-nums">{formatMoney(b.netPayable, b.currency)}</span> : <span className="text-slate-500">To be agreed</span>) },
  { key: "status", label: "Status", render: (b) => <span className="whitespace-nowrap"><BookingStatusBadge status={b.status} /></span> },
];

/** Who travels next: agencies by nearest travel date, with the chosen agency's bookings beside them. */
export function TravelBoard() {
  const url = useUrlFilters();
  const partnerId = url.get("partner") || undefined;
  const packageId = url.get("package") || undefined;
  const destinationId = url.get("destination") || undefined;
  const from = url.getDay("from");
  const to = url.getDay("to");
  const includePast = url.get("past") === "1";
  const trip = { destinationId, packageId, from: from || undefined, to: to || undefined, ...(includePast ? { includePast } : {}) };
  const filtered = !!(partnerId || packageId || destinationId || from || to || includePast);
  const clear = () => url.set({ partner: null, package: null, destination: null, from: null, to: null, past: null, agency: null });

  const partners = usePartnerOptions();
  const packages = usePackageOptions();
  const destinations = useTravelBoardDestinations();
  const agencies = useTravelBoardAgencies({ ...trip, partnerId, page: url.page, perPage: 12 });
  const rows = agencies.data?.items ?? [];
  // The chosen agency, or the first one when it isn't on this page of the list.
  const selected = rows.find((r) => r.id === url.get("agency")) ?? rows[0];
  const bookingsPage = Math.max(1, Number(url.get("bpage")) || 1);
  const bookings = useTravelBoardBookings(selected?.id, { ...trip, page: bookingsPage, perPage: 10 });
  // Any filter change starts both lists again from the top.
  const change = (patch: Record<string, string | null>) => url.set({ ...patch, bpage: null });

  return (
    <div className="space-y-4">
      <AdminCard className="flex flex-wrap items-center gap-2 px-4 py-3">
        {!!partners.data?.length && (
          <FilterSelect label="Agency" className="max-w-56" value={partnerId ?? ""} onChange={(e) => change({ partner: e.target.value, agency: null })}>
            <option value="">All agencies</option>{partners.data.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </FilterSelect>
        )}
        <FilterSelect label="Destination" className="max-w-56" value={destinationId ?? ""} onChange={(e) => change({ destination: e.target.value })}>
          <option value="">All destinations</option>{destinations.data?.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
        </FilterSelect>
        <FilterSelect label="Package" className="max-w-56" value={packageId ?? ""} onChange={(e) => change({ package: e.target.value })}>
          <option value="">All packages</option>{packages.data?.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </FilterSelect>
        <DateField label="Travel from" value={from} max={to} onChange={(v) => change({ from: v })} />
        <DateField label="to" value={to} min={from} onChange={(v) => change({ to: v })} />
        <label className="inline-flex h-9 items-center gap-2 px-1 text-[13px] text-slate-700"><input type="checkbox" checked={includePast} onChange={(e) => change({ past: e.target.checked ? "1" : null })} className="h-4 w-4 accent-slate-900" />Include past trips</label>
        {filtered && <AdminButton variant="ghost" size="sm" onClick={clear}>Clear</AdminButton>}
      </AdminCard>

      {agencies.error ? <Alert variant="error" message={getErrorMessage(agencies.error)} /> : (
        <div className="grid items-start gap-4 xl:grid-cols-[17rem_minmax(0,1fr)]">
          <AdminCard className="overflow-hidden">
            <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">Agencies travelling next</h2>
            {agencies.isLoading ? <LoadingBlock label="Loading agencies" /> : rows.length === 0 ? <p className="px-4 py-10 text-center text-sm text-slate-500">{filtered ? "No agencies match these filters." : "No upcoming trips."}</p> : (
              <ul className="divide-y divide-slate-100">
                {rows.map((a) => {
                  const active = a.id === selected?.id;
                  return (
                    <li key={a.id}>
                      <button type="button" aria-pressed={active} onClick={() => url.set({ agency: a.id, bpage: null, page: url.page })} className={cn("w-full px-4 py-3 text-left outline-none transition-colors hover:bg-slate-50 focus-visible:bg-slate-100", active && "bg-slate-100 hover:bg-slate-100")}>
                        <span className="flex items-baseline justify-between gap-2"><span className="min-w-0 truncate text-sm font-medium text-slate-900">{a.legalName}</span><span className="shrink-0 text-xs tabular-nums text-slate-700">{formatDay(a.nextTravelDate)}</span></span>
                        <span className="mt-0.5 flex justify-between gap-2 text-xs text-slate-500"><span>{a.bookingCount} {a.bookingCount === 1 ? "booking" : "bookings"} · {a.travellerCount} {a.travellerCount === 1 ? "traveller" : "travellers"}</span><span>{travelCountdown(a.nextTravelDate)}</span></span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {agencies.data && agencies.data.meta.totalPages > 1 && <TablePager page={agencies.data.meta.currentPage} totalPages={agencies.data.meta.totalPages} total={agencies.data.meta.total} perPage={agencies.data.meta.perPage} noun={["agency", "agencies"]} onPageChange={(page) => url.set({ page, agency: null, bpage: null })} />}
          </AdminCard>
          <AdminCard className="overflow-hidden">
            <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">{selected ? <Link to={`${PATHS.B2B_PARTNER_DETAIL(selected.id)}?tab=bookings`} className="hover:underline">{selected.legalName}</Link> : "Bookings"}</h2>
            <AdminTable label="Bookings by travel date" columns={COLUMNS} rows={bookings.data?.items ?? []} isLoading={agencies.isLoading || bookings.isLoading} isFetching={bookings.isFetching} error={bookings.error} onRetry={() => void bookings.refetch()} skeletonRows={4}
              empty={{ icon: <CalendarDays className="h-5 w-5" />, title: "No trips to show", body: "Bookings appear here once an agency has upcoming travel. Cancelled bookings are left out." }}
              meta={bookings.data?.meta} noun={["booking", "bookings"]} onPageChange={(p) => url.set({ bpage: p > 1 ? p : null, page: url.page })} />
          </AdminCard>
        </div>
      )}
    </div>
  );
}

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CalendarCheck2 } from "lucide-react";
import { SearchInput } from "@/components/table/SearchInput";
import { AdminButton, AdminCard, UnderlineTabs } from "@/components/b2b/admin-kit";
import { SEARCH_CLASS } from "@/components/b2b/admin-kit-styles";
import { BookingActionDialog } from "@/components/b2b/BookingDialogs";
import { allowedActions, type BookingAction } from "@/components/b2b/booking-actions";
import { BookingStatusBadge, PaymentStatusBadge } from "@/components/b2b/b2b-ui";
import { AdminTable, type DataColumn } from "@/components/b2b/data-table";
import { AgencyCell, DateField, ExportButton, linkClass } from "@/components/b2b/ops-ui";
import { FilterSelect } from "@/components/b2b/wallet-console";
import { BOOKING_STATUS_LABEL, PAYMENT_STATUS_LABEL, bookingCurrency, bookingRef, formatDay, formatMoney, isoDay, oneOf } from "@/components/b2b/b2b-helpers";
import { useB2BBookings, useBookingQueueCounts, usePackageDepartures, usePackageOptions, usePartnerOptions } from "@/hooks/queries/useB2BOps";
import { usePermission } from "@/hooks/usePermission";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { b2bBookingOps, type BookingKind } from "@/services/b2b-ops.service";
import { PATHS } from "@/constants/PATHS";
import type { AnyB2BBooking, BookingStatus, PaymentStatus } from "@/types/b2b";

type Queue = "approval" | "agency" | "amendment" | "all";
const QUEUE_STATUS: Record<Exclude<Queue, "all">, BookingStatus> = { approval: "PENDING_APPROVAL", agency: "CHANGES_REQUESTED", amendment: "AMENDMENT_REQUESTED" };
const QUEUES: Queue[] = ["approval", "agency", "amendment", "all"];
const KINDS: BookingKind[] = ["BOOKING", "CUSTOM"];
const STATUSES = Object.keys(BOOKING_STATUS_LABEL) as BookingStatus[];
const PAYMENT_STATUSES = Object.keys(PAYMENT_STATUS_LABEL) as PaymentStatus[];
const EMPTY: Record<Queue, { title: string; body: string }> = {
  approval: { title: "Nothing to approve", body: "New bookings that need a decision appear here." },
  agency: { title: "Nothing waiting on an agency", body: "Bookings you sent back for changes stay here until they are resubmitted." },
  amendment: { title: "No amendment requests", body: "Requests to change a confirmed booking appear here." },
  all: { title: "No bookings yet", body: "Bookings made in the partner portal appear here." },
};

/** Booking queues, filters and decisions: for every agency, or for one when `partnerId` is given. */
export function BookingsWorkspace({ partnerId }: { partnerId?: string }) {
  const url = useUrlFilters();
  const navigate = useNavigate();
  const canAct = usePermission("update:b2b_booking");
  const [dialog, setDialog] = useState<{ action: BookingAction; booking: AnyB2BBooking } | null>(null);

  // The all-agency page is a work queue; an agency's page opens on everything it has booked.
  const home: Queue = partnerId ? "all" : "approval";
  const queue = oneOf(url.get("queue"), QUEUES) ?? home;
  // Custom requests can't be sent back or amended, so only these two views offer them.
  const hasCustom = queue === "approval" || queue === "all";
  const kind: BookingKind = hasCustom ? oneOf(url.get("kind"), KINDS) ?? "BOOKING" : "BOOKING";
  const status = queue === "all" ? oneOf(url.get("status"), STATUSES) : QUEUE_STATUS[queue];
  const paymentStatus = kind === "BOOKING" ? oneOf(url.get("pay"), PAYMENT_STATUSES) : undefined;
  const agency = partnerId ?? (url.get("partner") || undefined);
  const packageId = url.get("package") || undefined;
  const departureId = packageId && kind === "BOOKING" ? url.get("departure") || undefined : undefined;
  const from = url.getDay("from");
  const to = url.getDay("to");
  const q = url.get("q");

  const filters = { kind, status, partnerId: agency, packageId, departureId, paymentStatus, from: from || undefined, to: to || undefined };
  const list = useB2BBookings({ ...filters, q: q || undefined, page: url.page, perPage: 20 });
  const counts = useBookingQueueCounts(partnerId).data;
  const partners = usePartnerOptions(!partnerId);
  const packages = usePackageOptions();
  const departures = usePackageDepartures(kind === "BOOKING" ? packageId : undefined);

  const filtered = !!(q || (queue === "all" && status) || paymentStatus || (!partnerId && agency) || packageId || from || to);
  const clear = () => url.set({ q: null, status: null, pay: null, partner: null, package: null, departure: null, from: null, to: null });

  const columns: DataColumn<AnyB2BBooking>[] = [
    { key: "ref", label: "Booking", render: (b) => (
      <>
        <Link to={PATHS.B2B_BOOKING_DETAIL(b.id)} className={`${linkClass} whitespace-nowrap font-mono text-[13px]`}>{bookingRef(b)}</Link>
        <p className="mt-0.5 whitespace-nowrap text-xs text-slate-500">Booked {formatDay(b.createdAt)}</p>
      </>
    ) },
    ...(partnerId ? [] : [{ key: "agency", label: "Agency", className: "min-w-[220px]", render: (b: AnyB2BBooking) => <AgencyCell partner={b.b2bPartner} tab="bookings" /> }]),
    { key: "trip", label: "Trip", className: "min-w-[220px]", render: (b) => (
      <>
        <p className="line-clamp-2 text-slate-900">{b.package?.title ?? "—"}</p>
        <p className="mt-0.5 text-xs tabular-nums text-slate-500">{formatDay(b.startDate)} · {b.numberOfTraveller} {b.numberOfTraveller === 1 ? "traveller" : "travellers"}</p>
      </>
    ) },
    { key: "amount", label: "Net price", align: "right", render: (b) => (
      <>
        <p className="font-medium tabular-nums text-slate-900">{b.netPayable ? formatMoney(b.netPayable, bookingCurrency(b)) : <span className="font-normal text-slate-500">To be agreed</span>}</p>
        {b.kind === "BOOKING" && b.b2bStatus !== "CANCELLED" && Number(b.outstanding) > 0 && <p className="mt-0.5 text-xs tabular-nums text-amber-700">{formatMoney(b.outstanding, bookingCurrency(b))} due</p>}
      </>
    ) },
    { key: "status", label: "Status", render: (b) => <div className="flex flex-wrap items-center gap-1.5"><BookingStatusBadge status={b.b2bStatus} />{b.kind === "BOOKING" && <PaymentStatusBadge status={b.paymentStatus} />}</div> },
    { key: "act", label: "", align: "right", render: (b) => {
      const main = canAct ? allowedActions(b).find((a) => a === "approve" || a === "amendment") : undefined;
      return main
        ? <AdminButton size="sm" aria-label={`${main === "approve" ? "Approve" : "Review amendment for"} ${bookingRef(b)}`} onClick={() => setDialog({ action: main, booking: b })}>{main === "approve" ? "Approve" : "Review"}</AdminButton>
        : <Link to={PATHS.B2B_BOOKING_DETAIL(b.id)} aria-label={`Open ${bookingRef(b)}`} className="text-[13px] font-medium text-slate-500 hover:text-slate-900 hover:underline">Open</Link>;
    } },
  ];

  const exportNote = kind === "CUSTOM" ? "Custom requests are not part of the export" : q ? "Clear the search to export" : undefined;

  return (
    <AdminCard className="overflow-hidden">
      <div className="border-b border-slate-200 px-4">
        <UnderlineTabs<Queue> label="Booking queues" value={queue} onChange={(v) => url.set({ queue: v === home ? null : v, status: null, kind: null })} tabs={[
          { value: "approval", label: "Needs approval", count: counts ? counts.approvals + counts.customApprovals : null },
          { value: "agency", label: "Waiting on agency", count: counts ? counts.changes : null },
          { value: "amendment", label: "Amendments", count: counts ? counts.amendments : null },
          { value: "all", label: "All bookings" },
        ]} />
      </div>

      <div className="flex flex-col gap-2 border-b border-slate-200 px-4 py-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="w-full sm:max-w-xs"><SearchInput value={q} onChange={(v) => url.set({ q: v.trim() })} placeholder="Search reference, name or email…" inputClassName={SEARCH_CLASS} /></div>
          {hasCustom && (
            <FilterSelect label="Booking type" value={kind} onChange={(e) => url.set({ kind: e.target.value === "BOOKING" ? null : e.target.value, pay: null, departure: null })}>
              <option value="BOOKING">Departure bookings{queue === "approval" && counts ? ` (${counts.approvals})` : ""}</option>
              <option value="CUSTOM">Custom requests{queue === "approval" && counts ? ` (${counts.customApprovals})` : ""}</option>
            </FilterSelect>
          )}
          <div className="sm:ml-auto"><ExportButton url={b2bBookingOps.exportUrl} params={{ partnerId: agency, packageId, departureId, status, paymentStatus, from: from || "2000-01-01", to: to || undefined }} filename={`b2b-bookings-${isoDay(new Date())}.csv`} disabled={!!exportNote} title={exportNote ?? "Download every booking that matches these filters"} /></div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {queue === "all" && (
            <FilterSelect label="Booking status" value={status ?? ""} onChange={(e) => url.set({ status: e.target.value })}>
              <option value="">Any status</option>
              {STATUSES.map((s) => <option key={s} value={s}>{BOOKING_STATUS_LABEL[s]}</option>)}
            </FilterSelect>
          )}
          {kind === "BOOKING" && (
            <FilterSelect label="Payment status" value={paymentStatus ?? ""} onChange={(e) => url.set({ pay: e.target.value })}>
              <option value="">Any payment</option>
              {PAYMENT_STATUSES.map((s) => <option key={s} value={s}>{PAYMENT_STATUS_LABEL[s]}</option>)}
            </FilterSelect>
          )}
          {!partnerId && !!partners.data?.length && (
            <FilterSelect label="Agency" className="max-w-56" value={agency ?? ""} onChange={(e) => url.set({ partner: e.target.value })}>
              <option value="">All agencies</option>
              {partners.data.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </FilterSelect>
          )}
          <FilterSelect label="Package" className="max-w-56" value={packageId ?? ""} onChange={(e) => url.set({ package: e.target.value, departure: null })}>
            <option value="">All packages</option>
            {packages.data?.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </FilterSelect>
          {packageId && kind === "BOOKING" && (
            <FilterSelect label="Departure" value={departureId ?? ""} onChange={(e) => url.set({ departure: e.target.value })}>
              <option value="">All departures</option>
              {departures.data?.map((d) => <option key={d.id} value={d.id}>{formatDay(d.departureDate)}</option>)}
            </FilterSelect>
          )}
          <DateField label="Booked from" value={from} max={to} onChange={(v) => url.set({ from: v })} />
          <DateField label="to" value={to} min={from} onChange={(v) => url.set({ to: v })} />
          {filtered && <AdminButton variant="ghost" size="sm" onClick={clear}>Clear</AdminButton>}
        </div>
      </div>

      <AdminTable
        label="Bookings" columns={columns} rows={list.data?.items ?? []} isLoading={list.isLoading} isFetching={list.isFetching} error={list.error} onRetry={() => void list.refetch()}
        empty={{ icon: <CalendarCheck2 className="h-5 w-5" />, ...EMPTY[queue] }} onClearFilters={filtered ? clear : undefined}
        onRowClick={(b) => navigate(PATHS.B2B_BOOKING_DETAIL(b.id))} meta={list.data?.meta} noun={kind === "CUSTOM" ? ["custom request", "custom requests"] : ["booking", "bookings"]} onPageChange={(page) => url.set({ page })}
      />
      {dialog && <BookingActionDialog action={dialog.action} booking={dialog.booking} onClose={() => setDialog(null)} />}
    </AdminCard>
  );
}

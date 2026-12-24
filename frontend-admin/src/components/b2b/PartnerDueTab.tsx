import { Link } from "react-router-dom";
import { CircleCheckBig } from "lucide-react";
import { AdminCard, Pill, SectionTitle } from "@/components/b2b/admin-kit";
import { PaymentStatusBadge } from "@/components/b2b/b2b-ui";
import { AdminTable, type DataColumn } from "@/components/b2b/data-table";
import { linkClass } from "@/components/b2b/ops-ui";
import { bookingCurrency, bookingRef, daysUntil, formatDay, formatMoney, travelCountdown } from "@/components/b2b/b2b-helpers";
import { useB2BBookings, usePartnerSummary } from "@/hooks/queries/useB2BOps";
import { usePermission } from "@/hooks/usePermission";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { PATHS } from "@/constants/PATHS";
import type { AnyB2BBooking } from "@/types/b2b";

function Totals({ partnerId }: { partnerId: string }) {
  const { data: s } = usePartnerSummary(partnerId);
  if (!s?.finance) return null;
  const { due, overdue } = s.finance;
  const lines = [
    { currency: s.currency, amount: due.amount, count: due.count, late: overdue.amount },
    ...due.other.map((o) => ({ ...o, late: overdue.other.find((x) => x.currency === o.currency)?.amount ?? "0" })),
  ].filter((l) => l.count > 0);
  if (lines.length === 0) return null;
  return (
    <dl className="mb-5 flex flex-wrap gap-x-10 gap-y-3">
      {lines.map((l) => (
        <div key={l.currency}>
          <dt className="text-xs text-slate-500">Owed in {l.currency} on {l.count} {l.count === 1 ? "booking" : "bookings"}</dt>
          <dd className="mt-0.5 text-xl font-semibold tabular-nums text-slate-900">{formatMoney(l.amount, l.currency)}</dd>
          {Number(l.late) > 0 && <dd className="text-xs tabular-nums text-red-600">{formatMoney(l.late, l.currency)} overdue</dd>}
        </div>
      ))}
    </dl>
  );
}

/** Every booking this agency still owes money on, nearest travel date first. */
export function PartnerDueTab({ partnerId }: { partnerId: string }) {
  const url = useUrlFilters();
  const canSeeBookings = usePermission("read:b2b_booking");
  return (
    <AdminCard className="overflow-hidden">
      <div className="px-6 pb-1 pt-6">
        <SectionTitle title="Amount due" description="Unpaid bookings, nearest travel date first. A booking is overdue once its trip has started. New wallet credit pays these off in the same order." />
        <Totals partnerId={partnerId} />
      </div>
      <div className="border-t border-slate-200">
        {canSeeBookings
          ? <DueTable partnerId={partnerId} page={url.page} onPage={(page) => url.set({ page })} />
          : <p className="px-6 py-8 text-sm text-slate-500">Your role shows the totals only. Seeing each booking needs access to B2B bookings.</p>}
      </div>
    </AdminCard>
  );
}

function DueTable({ partnerId, page, onPage }: { partnerId: string; page: number; onPage: (p: number) => void }) {
  const { data, isLoading, isFetching, error, refetch } = useB2BBookings({ kind: "BOOKING", due: true, partnerId, page, perPage: 20 });
  const columns: DataColumn<AnyB2BBooking>[] = [
    { key: "ref", label: "Booking", render: (b) => <><Link to={PATHS.B2B_BOOKING_DETAIL(b.id)} className={`${linkClass} font-mono text-[13px]`}>{bookingRef(b)}</Link><p className="mt-0.5 line-clamp-1 max-w-64 text-xs text-slate-500">{b.package?.title}</p></> },
    { key: "travel", label: "Travel date", render: (b) => {
      const late = daysUntil(b.startDate) < 0;
      return <><p className="whitespace-nowrap tabular-nums text-slate-900">{formatDay(b.startDate)}</p><p className="mt-1 text-xs text-slate-500">{late ? <Pill tone="red">Overdue</Pill> : travelCountdown(b.startDate)}</p></>;
    } },
    { key: "status", label: "Payment", render: (b) => (b.kind === "BOOKING" ? <PaymentStatusBadge status={b.paymentStatus} /> : null) },
    { key: "total", label: "Total", align: "right", render: (b) => <span className="tabular-nums text-slate-700">{formatMoney(b.netPayable ?? 0, bookingCurrency(b))}</span> },
    { key: "paid", label: "Paid", align: "right", render: (b) => <span className="tabular-nums text-slate-700">{b.kind === "BOOKING" ? formatMoney(b.amountPaid, bookingCurrency(b)) : "—"}</span> },
    { key: "due", label: "Due", align: "right", render: (b) => <span className="font-semibold tabular-nums text-slate-900">{b.kind === "BOOKING" ? formatMoney(b.outstanding, bookingCurrency(b)) : "—"}</span> },
  ];
  return (
    <AdminTable label="Unpaid bookings" columns={columns} rows={data?.items ?? []} isLoading={isLoading} isFetching={isFetching} error={error} onRetry={() => void refetch()} minWidth="min-w-[760px]" skeletonRows={4}
      empty={{ icon: <CircleCheckBig className="h-5 w-5" />, title: "Nothing owed", body: "Every booking from this agency is paid in full." }}
      meta={data?.meta} noun={["unpaid booking", "unpaid bookings"]} onPageChange={onPage} />
  );
}

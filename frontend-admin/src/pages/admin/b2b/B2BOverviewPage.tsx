import { useEffect } from "react";
import { Link } from "react-router-dom";
import { Users } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { AdminButton, AdminCanvas, AdminCard } from "@/components/b2b/admin-kit";
import { TH_CLASS } from "@/components/b2b/admin-kit-styles";
import { AdminTable, type DataColumn } from "@/components/b2b/data-table";
import { AgencyCell, LoadingBlock, MoneyCard, PageHead, PeriodPicker } from "@/components/b2b/ops-ui";
import { BOOKING_STATUS_LABEL, daysAgo, formatDay, formatMoney, formatTotals, isoDay } from "@/components/b2b/b2b-helpers";
import { useBookingQueueCounts, useReportOverview } from "@/hooks/queries/useB2BOps";
import { usePermission } from "@/hooks/usePermission";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { getErrorMessage } from "@/lib/apiError";
import { cn } from "@/utils";
import { PATHS } from "@/constants/PATHS";
import { COMPANY_INFO } from "@/constants";
import type { ReportOverview } from "@/types/b2b";

type TopAgency = ReportOverview["topPartners"][number] & { id: string };

export default function B2BOverviewPage() {
  const url = useUrlFilters();
  const from = url.getDay("from", daysAgo(90));
  const to = url.getDay("to", isoDay(new Date()));
  const invalid = from > to;
  const { data: o, error, isFetching, refetch } = useReportOverview({ from, to }, !invalid);
  useEffect(() => { document.title = `B2B Overview | ${COMPANY_INFO.name} Admin`; }, []);
  return (
    <AdminCanvas>
      <PageHead title="B2B Overview" description="Money, bookings and departures across every agency." actions={<PeriodPicker from={from} to={to} onChange={url.set} />} />
      {invalid ? <Alert variant="warning" message="The start date must be on or before the end date." />
        : error ? <div className="space-y-3"><Alert variant="error" message={getErrorMessage(error)} /><AdminButton variant="secondary" size="sm" onClick={() => void refetch()}>Try again</AdminButton></div>
        : !o ? <LoadingBlock label="Loading overview" />
        : <div className={cn("space-y-6 transition-opacity", isFetching && "opacity-60")}><Overview o={o} /></div>}
    </AdminCanvas>
  );
}

function ToDo({ proofs }: { proofs: ReportOverview["money"]["awaitingVerification"] }) {
  const canSeeBookings = usePermission("read:b2b_booking");
  return (
    <section aria-label="Waiting for staff" className="grid gap-3 sm:grid-cols-3">
      <MoneyCard label="Receipts to verify" value={proofs.count} tone={proofs.count > 0 ? "amber" : undefined} note={proofs.count > 0 ? formatTotals(proofs.amount) : "All checked"} to={PATHS.B2B_PAYMENT_PROOFS} />
      {canSeeBookings && <QueueCards />}
    </section>
  );
}

function QueueCards() {
  const { data } = useBookingQueueCounts();
  const approvals = data ? data.approvals + data.customApprovals : undefined;
  return (
    <>
      <MoneyCard label="Bookings to approve" value={approvals ?? "–"} tone={approvals ? "amber" : undefined} note={data ? `${data.customApprovals} custom ${data.customApprovals === 1 ? "request" : "requests"}` : undefined} to={PATHS.B2B_BOOKINGS} />
      <MoneyCard label="Amendments to review" value={data?.amendments ?? "–"} tone={data?.amendments ? "amber" : undefined} note="Changes to confirmed bookings" to={`${PATHS.B2B_BOOKINGS}?queue=amendment`} />
    </>
  );
}

function Overview({ o }: { o: ReportOverview }) {
  const canSeeBookings = usePermission("read:b2b_booking");
  const total = o.bookings.reduce((n, b) => n + b.count, 0);
  const travellers = o.bookings.filter((b) => b.status !== "CANCELLED").reduce((n, b) => n + b.travellers, 0);
  const suspended = o.partners.SUSPENDED ?? 0;
  const agencies: TopAgency[] = o.topPartners.map((t) => ({ ...t, id: `${t.partnerId}:${t.currency}` }));

  const columns: DataColumn<TopAgency>[] = [
    { key: "agency", label: "Agency", className: "min-w-[240px]", render: (t) => <AgencyCell partner={t.partnerId ? { id: t.partnerId, legalName: t.legalName, partnerCode: t.partnerCode } : null} /> },
    { key: "bookings", label: "Bookings", align: "right", render: (t) => <span className="tabular-nums">{t.bookings}</span> },
    { key: "travellers", label: "Travellers", align: "right", render: (t) => <span className="tabular-nums">{t.travellers}</span> },
    { key: "net", label: "Net value", align: "right", render: (t) => <span className="font-medium tabular-nums">{formatMoney(t.netPayable, t.currency)}</span> },
    { key: "paid", label: "Paid", align: "right", render: (t) => <span className="tabular-nums text-slate-700">{formatMoney(t.paid, t.currency)}</span> },
    { key: "due", label: "Still due", align: "right", render: (t) => <span className={cn("tabular-nums", Number(t.outstanding) > 0 ? "font-medium text-amber-700" : "text-slate-400")}>{Number(t.outstanding) > 0 ? formatMoney(t.outstanding, t.currency) : "—"}</span> },
  ];

  return (
    <>
      <ToDo proofs={o.money.awaitingVerification} />
      <section aria-label="Totals" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MoneyCard label="Collected in this period" value={formatTotals(o.money.collected)} note="Payments received, minus refunds" />
        <MoneyCard label="Owed to us now" value={formatTotals(o.money.receivable)} tone={o.money.receivable.length ? "amber" : undefined} note="Every unpaid booking, any date" />
        <MoneyCard label="Bookings in this period" value={total} note={`${travellers} ${travellers === 1 ? "traveller" : "travellers"}, cancelled trips left out`} />
        <MoneyCard label="Active agencies" value={o.partners.ACTIVE ?? 0} note={suspended ? `${suspended} suspended` : "None suspended"} to={PATHS.B2B_PARTNERS} />
      </section>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <StatusTable rows={o.bookings} />
        <DepartureFill rows={o.departureFill} linkAll={canSeeBookings} />
      </div>
      <AdminCard className="overflow-hidden">
        <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">Top agencies in this period</h2>
        <AdminTable label="Top agencies" columns={columns} rows={agencies} isLoading={false} empty={{ icon: <Users className="h-5 w-5" />, title: "No bookings in this period", body: "Choose a longer period to compare agencies." }} />
      </AdminCard>
    </>
  );
}

const STATUS_ORDER = Object.keys(BOOKING_STATUS_LABEL);

/** Counts with a bar for comparison; travellers stay a plain column because they are on a different scale. */
function StatusTable({ rows }: { rows: ReportOverview["bookings"] }) {
  const sorted = [...rows].sort((a, b) => STATUS_ORDER.indexOf(a.status ?? "") - STATUS_ORDER.indexOf(b.status ?? ""));
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <AdminCard className="overflow-hidden">
      <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">Bookings by status</h2>
      {rows.length === 0 ? <p className="px-4 py-10 text-center text-sm text-slate-500">No bookings in this period.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80"><tr><th scope="col" className={TH_CLASS}>Status</th><th scope="col" className={cn(TH_CLASS, "w-2/5")}>Bookings</th><th scope="col" className={cn(TH_CLASS, "text-right")}>Travellers</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {sorted.map((r) => (
                <tr key={r.status ?? "none"}>
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-700">{r.status ? BOOKING_STATUS_LABEL[r.status] : "No status"}</td>
                  <td className="px-4 py-2.5"><div className="flex items-center gap-2"><div className="min-w-0 flex-1"><div className="h-2 min-w-0.5 rounded-r bg-sky-700" style={{ width: `${(r.count / max) * 100}%` }} /></div><span className="w-10 text-right tabular-nums text-slate-900">{r.count}</span></div></td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{r.travellers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminCard>
  );
}

function DepartureFill({ rows, linkAll }: { rows: ReportOverview["departureFill"]; linkAll: boolean }) {
  return (
    <AdminCard className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-900">Seats on the next departures</h2>
        {linkAll && <Link to={PATHS.B2B_DEPARTURES} className="text-[13px] font-medium text-slate-500 hover:text-slate-900 hover:underline">All departures</Link>}
      </div>
      {rows.length === 0 ? <p className="px-4 py-10 text-center text-sm text-slate-500">No upcoming departures with a seat limit.</p> : (
        <ul className="divide-y divide-slate-100">
          {rows.map((d) => {
            const seats = d.totalSeats ?? 0;
            const pct = seats ? Math.min(100, (d.booked / seats) * 100) : 0;
            return (
              <li key={d.id} className="px-4 py-3">
                <div className="flex items-baseline justify-between gap-4 text-sm"><p className="min-w-0 truncate text-slate-900">{d.packageTitle} <span className="text-slate-500">· {formatDay(d.departureDate)}</span></p><p className="shrink-0 tabular-nums text-slate-700">{d.booked} of {seats}{d.booked >= seats && " · full"}</p></div>
                <div role="img" aria-label={`${Math.round(pct)}% booked`} className="mt-2 h-2 overflow-hidden rounded-full bg-sky-100"><div className="h-full rounded-r bg-sky-700" style={{ width: `${pct}%` }} /></div>
              </li>
            );
          })}
        </ul>
      )}
    </AdminCard>
  );
}

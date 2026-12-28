import { Alert } from "@/components/ui/Alert";
import { AdminButton, AdminCard } from "@/components/b2b/admin-kit";
import { TH_CLASS } from "@/components/b2b/admin-kit-styles";
import { ExportButton, LoadingBlock, MoneyCard, PeriodPicker } from "@/components/b2b/ops-ui";
import { BOOKING_STATUS_LABEL, daysAgo, formatMoney, formatTotals, isoDay, periodProblem } from "@/components/b2b/b2b-helpers";
import { usePartnerStatement } from "@/hooks/queries/useB2BOps";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { getErrorMessage } from "@/lib/apiError";
import { b2bFinanceOps } from "@/services/b2b-ops.service";
import { cn } from "@/utils";
import type { BookingStatus, SettlementSummary } from "@/types/b2b";

/** One agency's account for a period: bookings made, payments received, what it owes now, and the payments as CSV. */
export function StatementPanel({ partner }: { partner: { id: string; partnerCode: string } }) {
  const url = useUrlFilters();
  const from = url.getDay("from", daysAgo(30));
  const to = url.getDay("to", isoDay(new Date()));
  const problem = periodProblem(from, to);
  const { data, error, isLoading, isFetching, refetch } = usePartnerStatement(partner.id, { from, to }, !problem);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PeriodPicker from={from} to={to} onChange={url.set} />
        <ExportButton url={b2bFinanceOps.statementExportUrl(partner.id)} params={{ from, to }} filename={`statement-${partner.partnerCode}-${from}_${to}.csv`} label="Download CSV" disabled={!!problem} />
      </div>
      {problem ? <Alert variant="warning" message={problem} />
        : error ? <div className="space-y-3"><Alert variant="error" message={getErrorMessage(error)} /><AdminButton variant="secondary" size="sm" onClick={() => void refetch()}>Try again</AdminButton></div>
        : isLoading || !data ? <LoadingBlock label="Loading statement" />
        : <div className={cn("space-y-6 transition-opacity", isFetching && "opacity-60")}><Statement s={data} /></div>}
    </div>
  );
}

function Statement({ s }: { s: SettlementSummary }) {
  const m = (v: string) => formatMoney(v, s.currency);
  const statuses = (Object.keys(BOOKING_STATUS_LABEL) as BookingStatus[]).filter((k) => s.bookings.byStatus[k]);
  const received = s.payments.reduce((n, p) => n + p.count, 0);
  const unpaid = s.due.count + s.due.other.reduce((n, d) => n + d.count, 0);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <MoneyCard label="Booked in this period" value={m(s.bookings.totals.netPayable)} note={`${s.bookings.totals.count} ${s.bookings.totals.count === 1 ? "booking" : "bookings"} made; the price counts confirmed ones`} />
        <MoneyCard label="Payments received" value={s.payments.length ? formatTotals(s.payments) : m("0")} note={`${received} verified in this period`} />
        <MoneyCard label="Amount due now" value={formatTotals([{ currency: s.currency, amount: s.due.amount }, ...s.due.other])} tone={unpaid > 0 ? "amber" : undefined} note={unpaid > 0 ? `${unpaid} unpaid, all dates` : "Nothing owed"} />
      </div>
      <AdminCard className="overflow-hidden">
        <h2 className="px-4 py-3 text-sm font-semibold text-slate-900">Bookings made in this period</h2>
        <SimpleTable head={["Status", "Bookings", "Net price"]} empty="No bookings in this period."
          rows={statuses.map((k) => [BOOKING_STATUS_LABEL[k], s.bookings.byStatus[k].count, m(s.bookings.byStatus[k].netPayable)])} />
      </AdminCard>
    </>
  );
}

function SimpleTable({ head, rows, empty }: { head: [string, string, string]; rows: (string | number)[][]; empty: string }) {
  if (rows.length === 0) return <p className="border-t border-slate-200 px-4 py-8 text-sm text-slate-500">{empty}</p>;
  return (
    <table className="w-full text-left text-sm">
      <thead className="border-y border-slate-200 bg-slate-50/80"><tr>{head.map((h, i) => <th key={h} scope="col" className={cn(TH_CLASS, i > 0 && "text-right")}>{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-slate-100">{rows.map((r) => <tr key={String(r[0])}>{r.map((c, i) => <td key={i} className={cn("px-4 py-2.5 text-slate-700", i > 0 && "text-right tabular-nums")}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
}

import { Alert } from "@/components/ui/Alert";
import { AdminButton, AdminCard, Pill, SectionTitle } from "@/components/b2b/admin-kit";
import { TH_CLASS } from "@/components/b2b/admin-kit-styles";
import { ExportButton, LoadingBlock, MoneyCard, PeriodPicker } from "@/components/b2b/ops-ui";
import { BOOKING_STATUS_LABEL, LEDGER_TYPE_LABEL, daysAgo, formatDay, formatMoney, isoDay, periodProblem } from "@/components/b2b/b2b-helpers";
import { usePartnerStatement } from "@/hooks/queries/useB2BOps";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { getErrorMessage } from "@/lib/apiError";
import { b2bFinanceOps } from "@/services/b2b-ops.service";
import { cn } from "@/utils";
import type { BookingStatus, SettlementSummary } from "@/types/b2b";

/** One agency's account for a period: opening and closing balance, what moved, and the CSV. */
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
  const p = s.position;
  const movement = Number(p.movement.wallet);
  const statuses = (Object.keys(BOOKING_STATUS_LABEL) as BookingStatus[]).filter((k) => s.bookings.byStatus[k]);
  return (
    <>
      <AdminCard className="p-6">
        <SectionTitle title="Wallet for this period" description={`${formatDay(s.period.from)} to ${formatDay(s.period.to)}`}
          action={<Pill tone={p.reconciles ? "emerald" : "red"}>{p.reconciles ? "Balances match" : "Balances don't match"}</Pill>} />
        {!p.reconciles && <div className="mb-4"><Alert variant="error" message="The opening balance plus the movements doesn't equal the closing balance. Don't settle on this statement until it has been investigated." /></div>}
        <dl className="grid gap-4 sm:grid-cols-3">
          <div><dt className="text-xs text-slate-500">Opening balance</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums">{m(p.opening.wallet)}</dd></div>
          <div><dt className="text-xs text-slate-500">Net movement</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums">{movement > 0 ? "+" : movement < 0 ? "−" : ""}{m(String(Math.abs(movement)))}</dd></div>
          <div><dt className="text-xs text-slate-500">Closing balance</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums">{m(p.closing.wallet)}</dd></div>
        </dl>
      </AdminCard>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MoneyCard label="Top-ups" value={m(s.ledger.topUps)} />
        <MoneyCard label="Paid for bookings" value={m(s.ledger.bookingDebits)} />
        <MoneyCard label="Refunds" value={m(s.ledger.refunds)} note={Number(s.ledger.cancellationPenaltiesRetained) > 0 ? `${m(s.ledger.cancellationPenaltiesRetained)} kept as penalties` : undefined} />
        <MoneyCard label="Commission paid out" value={m(s.ledger.commissionPayouts)} note={`${m(s.commission.net)} earned`} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <AdminCard className="overflow-hidden">
          <h2 className="px-4 py-3 text-sm font-semibold text-slate-900">Wallet movements by type</h2>
          <SimpleTable head={["Type", "Entries", "Total"]} empty="Nothing moved in this period."
            rows={s.ledger.byType.map((r) => [`${LEDGER_TYPE_LABEL[r.entryType]} (${r.direction === "CREDIT" ? "in" : "out"})`, r.count, m(r.amount)])} />
        </AdminCard>
        <AdminCard className="overflow-hidden">
          <h2 className="px-4 py-3 text-sm font-semibold text-slate-900">Bookings made in this period</h2>
          <SimpleTable head={["Status", "Bookings", "Net price"]} empty="No bookings in this period."
            rows={statuses.map((k) => [BOOKING_STATUS_LABEL[k], s.bookings.byStatus[k].count, m(s.bookings.byStatus[k].netPayable)])} />
        </AdminCard>
      </div>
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

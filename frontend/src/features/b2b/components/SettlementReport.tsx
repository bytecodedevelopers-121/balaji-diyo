import { formatMoney, formatTotals } from "../lib/format";
import { Card } from "./ui";
import type { SettlementSummary } from "../types";

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return <Card><p className="text-xs font-medium uppercase tracking-wide text-neutral-500">{label}</p><p className="mt-1 text-xl font-semibold text-neutral-900">{value}</p>{hint && <p className="mt-0.5 text-xs text-neutral-500">{hint}</p>}</Card>;
}

const pretty = (k: string) => k.replace(/_/g, " ").toLowerCase().replace(/^\w/, (x) => x.toUpperCase());

export function SettlementReport({ s }: { s: SettlementSummary }) {
  const m = (v: string) => formatMoney(v, s.currency);
  const payments = s.payments.reduce((n, p) => n + p.count, 0);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Bookings" value={String(s.bookings.totals.count)} hint={`Active net ${m(s.bookings.totals.netPayable)}`} />
        <Stat label="Payments received" value={s.payments.length ? formatTotals(s.payments) : m("0")} hint={`${payments} payment${payments === 1 ? "" : "s"} verified in this period`} />
        <Stat label="Amount due now" value={formatTotals([{ currency: s.currency, amount: s.due.amount }, ...s.due.other])} hint={`On ${s.due.count + s.due.other.reduce((n, d) => n + d.count, 0)} unpaid booking(s), all dates`} />
      </div>
      <Card>
        <h2 className="mb-3 font-semibold text-neutral-900">Bookings by status</h2>
        <table className="w-full text-left text-sm">
          <thead><tr className="text-xs uppercase tracking-wide text-neutral-500"><th className="py-2">Status</th><th>Count</th><th>Net payable</th></tr></thead>
          <tbody className="divide-y divide-neutral-100">
            {["PENDING_APPROVAL", "CHANGES_REQUESTED", "CONFIRMED", "AMENDMENT_REQUESTED", "COMPLETED", "CANCELLED"].map((k) => { const r = s.bookings.byStatus[k]; return <tr key={k}><td className="py-2">{pretty(k)}</td><td>{r?.count ?? 0}</td><td>{m(r?.netPayable ?? "0")}</td></tr>; })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

import { formatMoney } from "../lib/format";
import { Badge, Card } from "./ui";
import type { SettlementSummary } from "../types";

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return <Card><p className="text-xs font-medium uppercase tracking-wide text-neutral-500">{label}</p><p className="mt-1 text-xl font-semibold text-neutral-900">{value}</p>{hint && <p className="mt-0.5 text-xs text-neutral-500">{hint}</p>}</Card>;
}

const pretty = (k: string) => k.replace(/_/g, " ").toLowerCase().replace(/^\w/, (x) => x.toUpperCase());

export function SettlementReport({ s }: { s: SettlementSummary }) {
  const m = (v: string) => formatMoney(v, s.currency);
  const p = s.position;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Bookings" value={String(s.bookings.totals.count)} hint={`Active net ${m(s.bookings.totals.netPayable)}`} />
        <Stat label="Commission (net)" value={m(s.commission.net)} hint={`Earned ${m(s.commission.earned)} · reversed ${m(s.commission.reversed)}`} />
        <Stat label="Your markup" value={m(s.agentMarkup)} hint="On active bookings" />
        <Stat label="Net debits / refunds" value={`${m(s.ledger.bookingDebits)} / ${m(s.ledger.refunds)}`} hint={`Penalties retained ${m(s.ledger.cancellationPenaltiesRetained)}`} />
      </div>
      <Card>
        <h2 className="mb-3 font-semibold text-neutral-900">Bookings by status</h2>
        <table className="w-full text-left text-sm">
          <thead><tr className="text-xs uppercase tracking-wide text-neutral-500"><th className="py-2">Status</th><th>Count</th><th>Net payable</th><th>Commission</th><th>Markup</th></tr></thead>
          <tbody className="divide-y divide-neutral-100">
            {["CONFIRMED", "AMENDMENT_REQUESTED", "PENDING_APPROVAL", "CANCELLED"].map((k) => { const r = s.bookings.byStatus[k]; return <tr key={k}><td className="py-2">{pretty(k)}</td><td>{r?.count ?? 0}</td><td>{m(r?.netPayable ?? "0")}</td><td>{m(r?.commission ?? "0")}</td><td>{m(r?.agentMarkup ?? "0")}</td></tr>; })}
          </tbody>
        </table>
      </Card>
      <Card>
        <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold text-neutral-900">Wallet &amp; credit position</h2><Badge label={p.reconciles ? "Reconciled" : "Does not reconcile"} color={p.reconciles ? "green" : "red"} /></div>
        <table className="w-full text-left text-sm">
          <thead><tr className="text-xs uppercase tracking-wide text-neutral-500"><th className="py-2" /><th>Opening</th><th>Movement</th><th>Closing</th></tr></thead>
          <tbody className="divide-y divide-neutral-100">
            <tr><td className="py-2 font-medium">Wallet</td><td>{m(p.opening.wallet)}</td><td>{m(p.movement.wallet)}</td><td>{m(p.closing.wallet)}</td></tr>
            <tr><td className="py-2 font-medium">Credit used</td><td>{m(p.opening.creditUsed)}</td><td>{m(p.movement.creditUsed)}</td><td>{m(p.closing.creditUsed)}</td></tr>
          </tbody>
        </table>
        <p className="mt-3 text-xs text-neutral-500">Now: wallet {m(p.current.wallet)} · credit used {m(p.current.creditUsed)} of {m(p.current.creditLimit)} (available {m(p.current.creditAvailable)}). Top-ups {m(s.ledger.topUps)} · repayments {m(s.ledger.repayments)} · commission payouts {m(s.ledger.commissionPayouts)}.</p>
      </Card>
      <Card>
        <h2 className="mb-3 font-semibold text-neutral-900">Ledger activity</h2>
        {s.ledger.byType.length === 0 ? <p className="text-sm text-neutral-500">No ledger movements in this period.</p> : (
          <table className="w-full text-left text-sm">
            <thead><tr className="text-xs uppercase tracking-wide text-neutral-500"><th className="py-2">Type</th><th>Account</th><th>Direction</th><th>Entries</th><th>Total</th></tr></thead>
            <tbody className="divide-y divide-neutral-100">{s.ledger.byType.map((r, i) => <tr key={i}><td className="py-2">{pretty(r.entryType)}</td><td>{r.account.toLowerCase()}</td><td>{r.direction.toLowerCase()}</td><td>{r.count}</td><td>{m(r.amount)}</td></tr>)}</tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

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
        <Stat label="Paid for bookings" value={m(s.ledger.bookingDebits)} />
        <Stat label="Refunds" value={m(s.ledger.refunds)} hint={Number(s.ledger.cancellationPenaltiesRetained) > 0 ? `Penalties retained ${m(s.ledger.cancellationPenaltiesRetained)}` : undefined} />
        <Stat label="Wallet balance" value={m(p.current.wallet)} hint={`Top-ups ${m(s.ledger.topUps)}`} />
      </div>
      <Card>
        <h2 className="mb-3 font-semibold text-neutral-900">Bookings by status</h2>
        <table className="w-full text-left text-sm">
          <thead><tr className="text-xs uppercase tracking-wide text-neutral-500"><th className="py-2">Status</th><th>Count</th><th>Net payable</th></tr></thead>
          <tbody className="divide-y divide-neutral-100">
            {["CONFIRMED", "AMENDMENT_REQUESTED", "PENDING_APPROVAL", "CANCELLED"].map((k) => { const r = s.bookings.byStatus[k]; return <tr key={k}><td className="py-2">{pretty(k)}</td><td>{r?.count ?? 0}</td><td>{m(r?.netPayable ?? "0")}</td></tr>; })}
          </tbody>
        </table>
      </Card>
      <Card>
        <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold text-neutral-900">Wallet</h2><Badge label={p.reconciles ? "Reconciled" : "Does not reconcile"} color={p.reconciles ? "green" : "red"} /></div>
        <table className="w-full text-left text-sm">
          <thead><tr className="text-xs uppercase tracking-wide text-neutral-500"><th className="py-2">Opening</th><th>Movement</th><th>Closing</th></tr></thead>
          <tbody><tr><td className="py-2">{m(p.opening.wallet)}</td><td>{m(p.movement.wallet)}</td><td className="font-medium">{m(p.closing.wallet)}</td></tr></tbody>
        </table>
      </Card>
      <Card>
        <h2 className="mb-3 font-semibold text-neutral-900">Wallet activity</h2>
        {s.ledger.byType.filter((r) => r.account === "WALLET").length === 0 ? <p className="text-sm text-neutral-500">No wallet movements in this period.</p> : (
          <table className="w-full text-left text-sm">
            <thead><tr className="text-xs uppercase tracking-wide text-neutral-500"><th className="py-2">Type</th><th>Entries</th><th>Total</th></tr></thead>
            <tbody className="divide-y divide-neutral-100">{s.ledger.byType.filter((r) => r.account === "WALLET").map((r, i) => <tr key={i}><td className="py-2">{pretty(r.entryType)} <span className="text-neutral-400">({r.direction === "CREDIT" ? "in" : "out"})</span></td><td>{r.count}</td><td>{m(r.amount)}</td></tr>)}</tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

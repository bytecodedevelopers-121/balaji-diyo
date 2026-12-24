import type { ReactNode } from "react";
import { CheckCircle2, Clock, Undo2, XCircle } from "lucide-react";
import { Pill, type PillTone } from "@/components/b2b/admin-kit";
import { formatDateTime, formatMoney, fromCents } from "@/components/b2b/b2b-helpers";
import { paymentHistory, type BookingBalance, type HistoryRow } from "@/components/b2b/booking-money";
import { cn } from "@/utils";
import type { B2BBooking } from "@/types/b2b";

/** Paid / waiting / still due, as one bar with the figures beside it. `applying` = what the receipt under review would add. */
export function BalanceBar({ balance: b, currency, applying = 0 }: { balance: BookingBalance; currency: string; applying?: number }) {
  const pct = (c: number) => (b.total > 0 ? Math.max(0, Math.min(100, (c / b.total) * 100)) : 0);
  const money = (c: number) => formatMoney(fromCents(c), currency);
  const thisReceipt = Math.min(Math.max(applying, 0), b.outstanding);
  const items: { label: string; value: string; swatch?: string; strong?: boolean }[] = [
    { label: "Booking total", value: money(b.total) },
    { label: "Paid", value: money(b.paid), swatch: "bg-emerald-600" },
    ...(thisReceipt > 0 ? [{ label: "This receipt", value: money(thisReceipt), swatch: "bg-sky-600" }] : []),
    ...(b.pending > 0 ? [{ label: `Awaiting check (${b.pendingCount})`, value: money(b.pending), swatch: "bg-amber-400" }] : []),
    { label: "Still due", value: money(b.outstanding), strong: true },
  ];
  return (
    <section aria-label="Booking balance" className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
      <dl className="flex flex-wrap gap-x-8 gap-y-3">
        {items.map((i) => (
          <div key={i.label}>
            <dt className="flex items-center gap-1.5 text-xs text-slate-500">{i.swatch && <span aria-hidden className={cn("h-2 w-2 rounded-full", i.swatch)} />}{i.label}</dt>
            <dd className={cn("mt-0.5 tabular-nums text-slate-900", i.strong ? "text-base font-semibold" : "text-sm font-medium")}>{i.value}</dd>
          </div>
        ))}
      </dl>
      <div role="img" aria-label={`${Math.round(pct(b.paid))}% paid`} className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full bg-slate-200">
        {b.paid > 0 && <span className="bg-emerald-600" style={{ width: `${pct(b.paid)}%` }} />}
        {thisReceipt > 0 && <span className="bg-sky-600" style={{ width: `${pct(thisReceipt)}%` }} />}
        {b.pending > 0 && <span className="bg-amber-400" style={{ width: `${Math.min(pct(b.pending), 100 - pct(b.paid + thisReceipt))}%` }} />}
      </div>
    </section>
  );
}

const KIND: Record<HistoryRow["kind"], { icon: typeof Clock; tone: PillTone; label: string; circle: string }> = {
  payment: { icon: CheckCircle2, tone: "emerald", label: "Verified", circle: "bg-emerald-50 text-emerald-600" },
  refund: { icon: Undo2, tone: "slate", label: "Refunded", circle: "bg-slate-100 text-slate-500" },
  pending: { icon: Clock, tone: "amber", label: "To verify", circle: "bg-amber-50 text-amber-600" },
  rejected: { icon: XCircle, tone: "red", label: "Rejected", circle: "bg-red-50 text-red-600" },
};

export function PaymentHistoryList({ booking, currentProofId, action }: { booking: B2BBooking; currentProofId?: string; action?: (row: HistoryRow) => ReactNode }) {
  const rows = paymentHistory(booking);
  if (rows.length === 0) return <p className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">No payments or receipts yet.</p>;
  return (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
      {rows.map((r) => {
        const k = KIND[r.kind];
        return (
          <li key={r.key} className={cn("flex items-start gap-3 px-4 py-3", r.id === currentProofId && "bg-amber-50/60")}>
            <span className={cn("mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full", k.circle)}><k.icon aria-hidden className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-900">{r.title}{r.id === currentProofId && <span className="ml-2 text-xs font-normal text-amber-800">This receipt</span>}</p>
              <p className="break-words text-xs text-slate-500">{formatDateTime(r.at)} · <span className="font-mono">{r.ref}</span></p>
              {r.note && <p className={cn("mt-1 break-words text-xs", r.kind === "rejected" ? "text-red-700" : "text-slate-500")}>{r.note}</p>}
              {action && <div className="mt-1.5 flex flex-wrap gap-1.5 empty:hidden">{action(r)}</div>}
            </div>
            <div className="shrink-0 text-right">
              <p className={cn("text-sm font-medium tabular-nums", r.kind === "rejected" ? "text-slate-400 line-through" : "text-slate-900")}>{r.kind === "refund" && "−"}{formatMoney(r.amount, r.currency)}</p>
              <div className="mt-1"><Pill tone={k.tone} dot={false}>{k.label}</Pill></div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

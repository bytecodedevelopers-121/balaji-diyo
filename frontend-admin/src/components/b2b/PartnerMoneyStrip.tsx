import { Alert } from "@/components/ui/Alert";
import { AdminCard } from "@/components/b2b/admin-kit";
import { MoneyCard } from "@/components/b2b/ops-ui";
import { formatDay, formatMoney, formatTotals, travelCountdown } from "@/components/b2b/b2b-helpers";
import { usePartnerSummary } from "@/hooks/queries/useB2BOps";
import { getErrorMessage } from "@/lib/apiError";
import { PATHS } from "@/constants/PATHS";

type StripTab = "finance" | "due" | "payments" | "bookings";

/** The agency's position at a glance. Each figure opens the tab that explains it; figures the viewer may not see are left out. */
export function PartnerMoneyStrip({ partnerId, onOpen }: { partnerId: string; onOpen: (tab: StripTab) => void }) {
  const { data: s, error } = usePartnerSummary(partnerId);
  if (error) return <Alert variant="error" message={`The agency's figures could not be loaded: ${getErrorMessage(error)}`} />;
  if (!s) {
    return (
      <div aria-hidden className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => <AdminCard key={i} className="p-4"><div className="h-3 w-20 animate-pulse rounded bg-slate-100" /><div className="mt-2 h-6 w-28 animate-pulse rounded bg-slate-100" /></AdminCard>)}
      </div>
    );
  }
  const f = s.finance;
  const next = s.bookings?.nextDeparture;
  if (!f && !s.bookings) return null;
  const otherDue = f?.due.other ?? [];
  const dueCount = f ? f.due.count + otherDue.reduce((n, o) => n + o.count, 0) : 0;
  const overdueCount = f ? f.overdue.count + f.overdue.other.reduce((n, o) => n + o.count, 0) : 0;
  const balance = Number(f?.walletBalance ?? 0);
  return (
    <section aria-label="Agency position" className="grid grid-cols-2 gap-3 xl:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]">
      {f && (
        <>
          <MoneyCard label="Wallet balance" value={formatMoney(f.walletBalance, s.currency)} tone={balance < 0 ? "red" : undefined} note={balance < 0 ? "Overdrawn" : "Available to book with"} onClick={() => onOpen("finance")} />
          <MoneyCard label="Amount due" value={formatMoney(f.due.amount, s.currency)} tone={Number(f.due.amount) > 0 ? "amber" : undefined}
            note={otherDue.length ? `Plus ${formatTotals(otherDue)}` : Number(f.due.amount) > 0 && balance < Number(f.due.amount) ? "More than the wallet holds" : Number(f.due.amount) > 0 ? "Covered by the wallet" : "Nothing owed"} onClick={() => onOpen("due")} />
          <MoneyCard label="Unpaid bookings" value={dueCount} tone={overdueCount > 0 ? "red" : undefined} note={overdueCount > 0 ? `${overdueCount} overdue: trip already started` : "None overdue"} onClick={() => onOpen("due")} />
          <MoneyCard label="Receipts to verify" value={f.proofsPending.count} tone={f.proofsPending.count > 0 ? "amber" : undefined} note={f.proofsPending.count > 0 ? formatTotals(f.proofsPending.amount) : "All checked"} onClick={() => onOpen("payments")} />
        </>
      )}
      {s.bookings && (next
        ? <MoneyCard label="Next departure" value={formatDay(next.startDate)} note={`${travelCountdown(next.startDate)} · ${next.reference} · ${next.travellers} ${next.travellers === 1 ? "traveller" : "travellers"}`} to={PATHS.B2B_BOOKING_DETAIL(next.id)} />
        : <MoneyCard label="Next departure" value="None" note="No upcoming trips" onClick={() => onOpen("bookings")} />)}
    </section>
  );
}

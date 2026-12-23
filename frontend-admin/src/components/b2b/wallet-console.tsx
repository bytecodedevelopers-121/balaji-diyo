import type { ReactNode, SelectHTMLAttributes } from "react";
import { ArrowDownLeft, ArrowUpRight, ChevronDown, WalletMinimal } from "lucide-react";
import { cn } from "@/utils";
import { AdminCard, Pill, type PillTone } from "@/components/b2b/admin-kit";
import { LEDGER_TYPE_LABEL, formatMoney } from "@/components/b2b/b2b-helpers";
import type { AdminWalletTotals, LedgerEntryType } from "@/types/b2b";

/** Pieces of the cross-agency wallet console (B2BWalletsPage). */

// ── Filters ──────────────────────────────────────────────────────────────────

/** Compact native select matching the admin kit (native for keyboard + mobile behaviour). */
export function FilterSelect({ label, className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; children: ReactNode }) {
  return (
    <label className={cn("relative inline-flex shrink-0", className)}>
      <span className="sr-only">{label}</span>
      <select
        {...rest}
        className="h-9 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-8 text-[13px] font-medium text-slate-700 shadow-xs outline-none transition-colors hover:border-slate-300 focus:border-slate-400 focus:ring-4 focus:ring-slate-900/5"
      >
        {children}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
    </label>
  );
}

// ── Money ────────────────────────────────────────────────────────────────────

/** Balance with tone: red when overdrawn, muted when empty. */
export function BalanceAmount({ amount, currency, className }: { amount: string; currency: string; className?: string }) {
  const n = Number(amount);
  return (
    <span className={cn("font-semibold tabular-nums", n < 0 ? "text-red-600" : n === 0 ? "text-slate-400" : "text-slate-900", className)}>
      {formatMoney(amount, currency)}
    </span>
  );
}

/** Signed ledger movement: credits green with "+", debits neutral with "−". */
export function SignedAmount({ amount, currency, direction, className }: { amount: string; currency: string; direction: "DEBIT" | "CREDIT"; className?: string }) {
  const credit = direction === "CREDIT";
  return (
    <span className={cn("whitespace-nowrap font-medium tabular-nums", credit ? "text-emerald-700" : "text-slate-900", className)}>
      {credit ? "+" : "−"}{formatMoney(amount, currency)}
    </span>
  );
}

const ENTRY_TONE: Record<LedgerEntryType, PillTone> = {
  WALLET_TOPUP: "emerald",
  REFUND_CREDIT: "emerald",
  COMMISSION_CREDIT: "emerald",
  BOOKING_DEBIT: "slate",
  ADJUSTMENT: "amber",
};

export function EntryTypePill({ type }: { type: LedgerEntryType }) {
  return <Pill tone={ENTRY_TONE[type]} dot={false}>{LEDGER_TYPE_LABEL[type]}</Pill>;
}

export function DirectionIcon({ direction }: { direction: "DEBIT" | "CREDIT" }) {
  const credit = direction === "CREDIT";
  return (
    <span aria-label={credit ? "Money in" : "Money out"} className={cn("inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full", credit ? "bg-emerald-50 text-emerald-600" : "bg-slate-100 text-slate-500")}>
      {credit ? <ArrowDownLeft className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
    </span>
  );
}

// ── KPI cards ────────────────────────────────────────────────────────────────

function MiniStat({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">{label}</dt>
      <dd className="mt-1 truncate text-sm font-semibold tabular-nums text-slate-900">{children}</dd>
      {hint && <dd className="mt-0.5 text-xs tabular-nums text-slate-500">{hint}</dd>}
    </div>
  );
}

/**
 * One card per settlement currency. Agencies settle in one currency each and there is no FX
 * conversion, so balances are never added up across currencies.
 */
export function WalletTotalsCards({ totals, isLoading, onPickCurrency }: { totals?: AdminWalletTotals; isLoading: boolean; onPickCurrency?: (currency: string) => void }) {
  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-hidden>
        {[0, 1].map((i) => (
          <AdminCard key={i} className="p-5">
            <div className="h-3 w-24 animate-pulse rounded bg-slate-100" />
            <div className="mt-3 h-7 w-40 animate-pulse rounded bg-slate-100" />
            <div className="mt-5 grid grid-cols-3 gap-4">{[0, 1, 2].map((j) => <div key={j} className="h-9 animate-pulse rounded bg-slate-100" />)}</div>
          </AdminCard>
        ))}
      </div>
    );
  }
  if (!totals || totals.byCurrency.length === 0) {
    return (
      <AdminCard className="flex items-center gap-3 p-5 text-sm text-slate-500">
        <WalletMinimal className="h-5 w-5 text-slate-400" /> No agency wallets yet.
      </AdminCard>
    );
  }
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {totals.byCurrency.map((c) => {
        const net = Number(c.credits.amount) - Number(c.debits.amount);
        const attention = c.emptyWallets + c.negativeWallets;
        return (
          <AdminCard key={c.currency} className="flex flex-col p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">Held in {c.currency} wallets</p>
                <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-slate-900">{formatMoney(c.totalBalance, c.currency)}</p>
                <p className="mt-1 text-xs text-slate-500">
                  across <span className="font-medium text-slate-700">{c.wallets}</span> {c.wallets === 1 ? "agency" : "agencies"}
                </p>
              </div>
              {onPickCurrency ? (
                <button type="button" onClick={() => onPickCurrency(c.currency)} className="rounded-md bg-slate-900 px-2 py-1 font-mono text-[11px] font-semibold text-white outline-none transition-opacity hover:opacity-85 focus-visible:ring-4 focus-visible:ring-slate-900/20" title={`Show ${c.currency} wallets`}>
                  {c.currency}
                </button>
              ) : (
                <span className="rounded-md bg-slate-900 px-2 py-1 font-mono text-[11px] font-semibold text-white">{c.currency}</span>
              )}
            </div>
            <dl className="mt-5 grid grid-cols-3 gap-4 border-t border-slate-100 pt-4">
              <MiniStat label={`In · ${totals.windowDays}d`} hint={`${c.credits.count} entries`}>
                <span className="text-emerald-700">+{formatMoney(c.credits.amount, c.currency)}</span>
              </MiniStat>
              <MiniStat label={`Out · ${totals.windowDays}d`} hint={<>Net <span className={net < 0 ? "text-red-600" : "text-slate-700"}>{net < 0 ? "−" : "+"}{formatMoney(Math.abs(net), c.currency)}</span></>}>
                −{formatMoney(c.debits.amount, c.currency)}
              </MiniStat>
              <MiniStat label="Attention" hint={c.negativeWallets > 0 ? <span className="text-red-600">{c.negativeWallets} overdrawn</span> : "none overdrawn"}>
                <span className={attention > 0 ? "text-amber-700" : undefined}>{c.emptyWallets} empty</span>
              </MiniStat>
            </dl>
          </AdminCard>
        );
      })}
    </div>
  );
}

import { useState } from "react";
import { Link } from "react-router-dom";
import { Receipt, SlidersHorizontal } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { AdminButton, AdminCard } from "@/components/b2b/admin-kit";
import { AdminTable, type DataColumn } from "@/components/b2b/data-table";
import { DateField, linkClass } from "@/components/b2b/ops-ui";
import { WalletAdjustDialog } from "@/components/b2b/WalletAdjustDialog";
import { BalanceAmount, DirectionIcon, EntryTypePill, FilterSelect, SignedAmount } from "@/components/b2b/wallet-console";
import { LEDGER_TYPE_LABEL, formatDateTime, formatMoney, formatTotals, oneOf } from "@/components/b2b/b2b-helpers";
import { usePartnerWallet } from "@/hooks/queries/useB2B";
import { usePartnerLedgerEntries } from "@/hooks/queries/useB2BOps";
import { usePermission } from "@/hooks/usePermission";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { getErrorMessage } from "@/lib/apiError";
import { PATHS } from "@/constants/PATHS";
import type { LedgerEntry, LedgerEntryType } from "@/types/b2b";

const TYPES = Object.keys(LEDGER_TYPE_LABEL) as LedgerEntryType[];

/** One agency's wallet: what it holds, every movement, and manual entries. */
export function PartnerWalletTab({ partner }: { partner: { id: string; legalName: string; currency: string } }) {
  const url = useUrlFilters();
  const canAdjust = usePermission("update:b2b_finance");
  const canSeeBooking = usePermission("read:b2b_booking");
  const [adjusting, setAdjusting] = useState(false);
  const wallet = usePartnerWallet(partner.id);
  const w = wallet.data?.data;

  const entryType = oneOf(url.get("type"), TYPES);
  const from = url.getDay("from");
  const to = url.getDay("to");
  const filtered = !!(entryType || from || to);
  const { data, isLoading, isFetching, error, refetch } = usePartnerLedgerEntries(partner.id, { page: url.page, perPage: 20, entryType, from: from || undefined, to: to || undefined });
  const clear = () => url.set({ type: null, from: null, to: null });

  const columns: DataColumn<LedgerEntry>[] = [
    { key: "when", label: "Date", render: (e) => <div className="flex items-center gap-3"><DirectionIcon direction={e.direction} /><span className="whitespace-nowrap tabular-nums text-slate-700">{formatDateTime(e.createdAt)}</span></div> },
    { key: "type", label: "Type", render: (e) => <EntryTypePill type={e.entryType} /> },
    { key: "what", label: "Description", className: "min-w-[240px]", render: (e) => (
      <>
        <p className="break-words text-[13px] text-slate-700">{e.description || "—"}</p>
        {e.booking && (canSeeBooking ? <Link to={PATHS.B2B_BOOKING_DETAIL(e.booking.id)} className={`${linkClass} text-xs`}>{e.booking.reference}</Link> : <span className="text-xs text-slate-500">{e.booking.reference}</span>)}
      </>
    ) },
    { key: "amount", label: "Amount", align: "right", render: (e) => <SignedAmount amount={e.amount} currency={e.currency} direction={e.direction} /> },
    { key: "after", label: "Balance after", align: "right", render: (e) => <BalanceAmount amount={e.balanceAfter} currency={e.currency} className="font-medium" /> },
  ];

  return (
    <div className="space-y-6">
      <AdminCard className="flex flex-col gap-4 p-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-xs font-medium text-slate-500">Wallet balance</h2>
          {wallet.error ? <div className="mt-2"><Alert variant="error" message={getErrorMessage(wallet.error)} /></div>
            : !w ? <div className="mt-2 h-8 w-40 animate-pulse rounded bg-slate-100" />
            : (
              <>
                <p className="mt-1 text-2xl"><BalanceAmount amount={w.walletBalance} currency={w.currency} /></p>
                <p className="mt-1 text-[13px] text-slate-500">
                  {Number(w.amountDue) > 0 ? `${formatMoney(w.amountDue, w.currency)} owed on ${w.dueBookings} ${w.dueBookings === 1 ? "booking" : "bookings"}` : `Nothing owed in ${w.currency}`}
                  {w.otherDues.length > 0 && `, plus ${formatTotals(w.otherDues)}`}
                </p>
              </>
            )}
        </div>
        {canAdjust && w && <AdminButton variant="secondary" onClick={() => setAdjusting(true)}><SlidersHorizontal className="h-4 w-4" />Adjust wallet</AdminButton>}
      </AdminCard>

      <AdminCard className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3">
          <h2 className="mr-auto text-sm font-semibold text-slate-900">Movements</h2>
          <FilterSelect label="Entry type" value={entryType ?? ""} onChange={(e) => url.set({ type: e.target.value })}>
            <option value="">All types</option>
            {TYPES.map((t) => <option key={t} value={t}>{LEDGER_TYPE_LABEL[t]}</option>)}
          </FilterSelect>
          <DateField label="From" value={from} max={to} onChange={(v) => url.set({ from: v })} />
          <DateField label="To" value={to} min={from} onChange={(v) => url.set({ to: v })} />
          {filtered && <AdminButton variant="ghost" size="sm" onClick={clear}>Clear</AdminButton>}
        </div>
        <AdminTable label="Wallet movements" columns={columns} rows={data?.items ?? []} isLoading={isLoading} isFetching={isFetching} error={error} onRetry={() => void refetch()} minWidth="min-w-[780px]"
          empty={{ icon: <Receipt className="h-5 w-5" />, title: "No wallet movements yet", body: "Top-ups, booking payments, refunds and adjustments appear here." }}
          onClearFilters={filtered ? clear : undefined} meta={data?.meta} noun={["movement", "movements"]} onPageChange={(page) => url.set({ page })} />
      </AdminCard>
      {adjusting && w && <WalletAdjustDialog partner={partner} balance={w.walletBalance} onClose={() => setAdjusting(false)} />}
    </div>
  );
}

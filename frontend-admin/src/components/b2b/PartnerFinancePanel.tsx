import { useState } from "react";
import { AdminCard } from "@/components/b2b/admin-kit";
import { Pagination } from "@/components/table/Pagination";
import { LEDGER_TYPE_LABEL, formatMoney } from "@/components/b2b/b2b-helpers";
import { usePartnerLedger, usePartnerWallet } from "@/hooks/queries/useB2B";
import { formatDate } from "@/lib/formatDate";

/** Read-only view of one agency's wallet. Balance changes and settlements are made in the B2B portal. */
export function PartnerFinancePanel({ partnerId }: { partnerId: string }) {
  const { data } = usePartnerWallet(partnerId);
  const [page, setPage] = useState(1);
  const { data: ledger } = usePartnerLedger(partnerId, { page, perPage: 8 });
  const w = data?.data;
  const meta = ledger?.data.meta;
  if (!w) return null;

  return (
    <AdminCard className="p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">Wallet</h2>
      </div>
      <div className="text-sm">
        <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Wallet balance</p><p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{formatMoney(w.walletBalance, w.currency)}</p>
      </div>

      <h3 className="mb-1 mt-6 text-sm font-semibold text-slate-900">Ledger (immutable)</h3>
      <ul className="divide-y divide-slate-100 text-sm">
        {(ledger?.data.items ?? []).map((e) => (
          <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
            <span className="flex items-center gap-2"><span className="text-xs tabular-nums text-slate-500">{formatDate(e.createdAt)}</span> {LEDGER_TYPE_LABEL[e.entryType]} <span className="text-slate-500">{e.description}</span></span>
            <span className={e.direction === "CREDIT" ? "font-medium tabular-nums text-emerald-700" : "font-medium tabular-nums text-slate-900"}>{e.direction === "CREDIT" ? "+" : "−"}{formatMoney(e.amount, e.currency)} <span className="text-xs font-normal text-slate-400">→ {formatMoney(e.balanceAfter, e.currency)}</span></span>
          </li>
        ))}
        {ledger && ledger.data.items.length === 0 && <li className="py-2 text-slate-500">No ledger entries yet.</li>}
      </ul>
      {meta && meta.totalPages > 1 && <Pagination page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} limit={meta.perPage} onPageChange={setPage} />}

    </AdminCard>
  );
}

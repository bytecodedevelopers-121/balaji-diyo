import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { PageCard } from "@/components/layout/PageCard";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Pagination } from "@/components/table/Pagination";
import { LEDGER_TYPE_LABEL, formatMoney } from "@/components/b2b/b2b-helpers";
import { CreditBar } from "@/components/b2b/WalletWidgets";
import { usePartnerLedger, usePartnerWallet } from "@/hooks/queries/useB2B";
import { formatDate } from "@/lib/formatDate";

/** Read-only view of one agency's wallet and credit. Balance changes and settlements are made in the B2B portal. */
export function PartnerFinancePanel({ partnerId }: { partnerId: string }) {
  const { data } = usePartnerWallet(partnerId);
  const [page, setPage] = useState(1);
  const { data: ledger } = usePartnerLedger(partnerId, { page, perPage: 8 });
  const w = data?.data;
  const meta = ledger?.data.meta;
  if (!w) return null;

  return (
    <PageCard>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-gray-900">Wallet &amp; credit</h2>
      </div>
      {w.alert.atOrAboveThreshold && <div className="mb-3"><Alert variant="warning" title="Credit utilization ≥ 80%" message={`${Number(w.utilizationPct)}% of the limit is in use.`} /></div>}
      <div className="grid gap-3 text-sm sm:grid-cols-4">
        <div><p className="text-xs uppercase text-gray-500">Wallet</p><p className="text-lg font-semibold">{formatMoney(w.walletBalance, w.currency)}</p></div>
        <div><p className="text-xs uppercase text-gray-500">Credit limit</p><p className="text-lg font-semibold">{formatMoney(w.creditLimit, w.currency)}</p></div>
        <div><p className="text-xs uppercase text-gray-500">Credit used</p><p className="text-lg font-semibold">{formatMoney(w.creditUsed, w.currency)}</p></div>
        <div><p className="text-xs uppercase text-gray-500">Available</p><p className="text-lg font-semibold">{formatMoney(w.creditAvailable, w.currency)}</p></div>
      </div>
      {w.creditEnabled && (
        <div className="mt-3"><div className="mb-1 flex items-center gap-1 text-xs text-gray-600">{w.alert.atOrAboveThreshold && <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />}Utilization {Number(w.utilizationPct)}%</div><CreditBar utilizationPct={Number(w.utilizationPct)} thresholdPct={Number(w.alert.thresholdPct)} /></div>
      )}

      <h3 className="mb-1 mt-5 text-sm font-semibold text-gray-900">Ledger (immutable)</h3>
      <ul className="divide-y divide-gray-100 text-sm">
        {(ledger?.data.items ?? []).map((e) => (
          <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
            <span className="flex items-center gap-2"><span className="text-xs text-gray-500">{formatDate(e.createdAt)}</span> {LEDGER_TYPE_LABEL[e.entryType]} <Badge label={e.account.toLowerCase()} variant="gray" size="sm" /> <span className="text-gray-500">{e.description}</span></span>
            <span className={e.direction === "CREDIT" ? "font-medium text-green-700" : "font-medium"}>{e.direction === "CREDIT" ? "+" : "−"}{formatMoney(e.amount, e.currency)} <span className="text-xs font-normal text-gray-400">→ {formatMoney(e.balanceAfter, e.currency)}</span></span>
          </li>
        ))}
        {ledger && ledger.data.items.length === 0 && <li className="py-2 text-gray-500">No ledger entries yet.</li>}
      </ul>
      {meta && meta.totalPages > 1 && <Pagination page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} limit={meta.perPage} onPageChange={setPage} />}

    </PageCard>
  );
}

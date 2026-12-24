import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Scale } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { AdminCanvas, AdminCard } from "@/components/b2b/admin-kit";
import { adminButtonClass } from "@/components/b2b/admin-kit-styles";
import { AdminTable, type DataColumn } from "@/components/b2b/data-table";
import { AgencyCell, PageHead, PeriodPicker } from "@/components/b2b/ops-ui";
import { BalanceAmount } from "@/components/b2b/wallet-console";
import { daysAgo, formatMoney, isoDay, periodProblem } from "@/components/b2b/b2b-helpers";
import { useSettlements } from "@/hooks/queries/useB2BOps";
import { usePermission } from "@/hooks/usePermission";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { PATHS } from "@/constants/PATHS";
import { COMPANY_INFO } from "@/constants";
import type { SettlementOverviewRow } from "@/types/b2b";

/** Every agency's wallet movements for a period, each leading to its statement. */
export default function B2BSettlementsPage() {
  const url = useUrlFilters();
  const navigate = useNavigate();
  const canOpen = usePermission("read:b2b_partner");
  const from = url.getDay("from", daysAgo(30));
  const to = url.getDay("to", isoDay(new Date()));
  const problem = periodProblem(from, to);
  useEffect(() => { document.title = `B2B Settlements | ${COMPANY_INFO.name} Admin`; }, []);
  const { data, isLoading, isFetching, error, refetch } = useSettlements({ from, to, page: url.page, perPage: 20 }, !problem);
  const statement = (id: string) => `${PATHS.B2B_PARTNER_DETAIL(id)}?${new URLSearchParams({ tab: "statement", from, to })}`;

  const amount = (v: string, currency: string) => (Number(v) === 0 ? <span className="text-slate-400">—</span> : <span className="tabular-nums text-slate-700">{formatMoney(v, currency)}</span>);
  const columns: DataColumn<SettlementOverviewRow>[] = [
    { key: "agency", label: "Agency", className: "min-w-[240px]", render: (r) => <AgencyCell partner={r} tab="statement" /> },
    { key: "in", label: "Top-ups", align: "right", render: (r) => amount(r.period.topUps, r.currency) },
    { key: "out", label: "Paid for bookings", align: "right", render: (r) => amount(r.period.bookingDebits, r.currency) },
    { key: "refund", label: "Refunds", align: "right", render: (r) => amount(r.period.refunds, r.currency) },
    { key: "commission", label: "Commission paid", align: "right", render: (r) => amount(r.period.commissionPayouts, r.currency) },
    { key: "wallet", label: "Wallet now", align: "right", render: (r) => <BalanceAmount amount={r.walletBalance} currency={r.currency} /> },
    ...(canOpen ? [{ key: "open", label: "", align: "right" as const, render: (r: SettlementOverviewRow) => <Link to={statement(r.id)} aria-label={`Statement for ${r.legalName}`} className={adminButtonClass("secondary", "sm")}>Statement</Link> }] : []),
  ];
  return (
    <AdminCanvas>
      <PageHead title="Settlements" description="What moved through each agency's wallet in a period. Open a statement to reconcile it or download it." />
      <AdminCard className="overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-3"><PeriodPicker from={from} to={to} onChange={url.set} /></div>
        {problem ? <div className="p-4"><Alert variant="warning" message={problem} /></div> : (
          <AdminTable label="Settlements by agency" columns={columns} rows={data?.items ?? []} isLoading={isLoading} isFetching={isFetching} error={error} onRetry={() => void refetch()} minWidth="min-w-[980px]"
            empty={{ icon: <Scale className="h-5 w-5" />, title: "No agencies yet", body: "Agencies appear here once they are added." }} onRowClick={canOpen ? (r) => navigate(statement(r.id)) : undefined}
            meta={data?.meta} noun={["agency", "agencies"]} onPageChange={(page) => url.set({ page })} />
        )}
      </AdminCard>
    </AdminCanvas>
  );
}

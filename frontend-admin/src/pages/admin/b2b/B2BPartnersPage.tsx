import { useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Building2, ChevronRight, ExternalLink, MapPin, Plus, Users } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { B2B_OPS_URL } from "@/lib/partnerPortal";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { RefreshButton } from "@/components/ui/RefreshButton";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import { Pagination } from "@/components/table/Pagination";
import { SearchInput } from "@/components/table/SearchInput";
import { AgencyMark, KycProgress, PartnerStatusBadge } from "@/components/b2b/b2b-ui";
import { formatMoney } from "@/components/b2b/b2b-helpers";
import { useAdminPartners } from "@/hooks/queries/useB2B";
import { usePermission } from "@/hooks/usePermission";
import { getErrorMessage } from "@/lib/apiError";
import { formatDate } from "@/lib/formatDate";
import { cn } from "@/utils";
import { PATHS } from "@/constants/PATHS";
import { COMPANY_INFO } from "@/constants";
import type { AdminPartnerRow, B2BPartnerStatus } from "@/types/b2b";

const TABS: { value: B2BPartnerStatus | ""; label: string; dot: string }[] = [
  { value: "", label: "All", dot: "bg-gray-400" },
  { value: "PENDING_KYC", label: "Pending KYC", dot: "bg-yellow-400" },
  { value: "ACTIVE", label: "Active", dot: "bg-green-500" },
  { value: "SUSPENDED", label: "Suspended", dot: "bg-orange-500" },
  { value: "REJECTED", label: "Rejected", dot: "bg-red-500" },
];
const STATUSES = TABS.map((t) => t.value);
const PER_PAGE = 15;

/** Count for one status tab (one tiny request each; cached by react-query). */
function useStatusCount(status: B2BPartnerStatus | "") {
  const { data } = useAdminPartners({ page: 1, perPage: 1, status: status || undefined });
  return data?.data.meta.total;
}

function StatusTab({ tab, active, onSelect }: { tab: (typeof TABS)[number]; active: boolean; onSelect: () => void }) {
  const count = useStatusCount(tab.value);
  return (
    <button type="button" role="tab" aria-selected={active} onClick={onSelect}
      className={cn("-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-1 pb-3 text-sm font-medium transition-colors",
        active ? "border-indigo-600 text-indigo-700" : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-800")}>
      <span className={cn("h-2 w-2 rounded-full", tab.dot)} />
      {tab.label}
      <span className={cn("min-w-[1.5rem] rounded-full px-1.5 py-0.5 text-center text-[11px] font-semibold", active ? "bg-indigo-100 text-indigo-700" : "bg-gray-100 text-gray-600")}>{count ?? "–"}</span>
    </button>
  );
}

/** Partner list — every agency, with status tabs to work through pending applications. */
export default function B2BPartnersPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const canCreate = usePermission("create:b2b_partner");

  // Filters live in the URL so a filtered view survives refresh and can be shared.
  const rawStatus = params.get("status") ?? "";
  const status = (STATUSES as string[]).includes(rawStatus) ? (rawStatus as B2BPartnerStatus | "") : "";
  const q = params.get("q") ?? "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const update = (patch: Record<string, string | number | undefined>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v === undefined || v === "" || (k === "page" && v === 1) ? next.delete(k) : next.set(k, String(v))));
    setParams(next, { replace: true });
  };

  useEffect(() => { document.title = `B2B Partners | ${COMPANY_INFO.name} Admin`; }, []);

  const { data, isLoading, isError, error, isFetching, refetch } = useAdminPartners({ page, perPage: PER_PAGE, q: q || undefined, status: status || undefined });
  const items = data?.data.items ?? [];
  const meta = data?.data.meta;
  const filtered = !!q || !!status;

  const columns: DataTableColumn<AdminPartnerRow>[] = [
    { key: "partner", header: "Agency", render: (p) => (
      <div className="flex items-center gap-3">
        <AgencyMark name={p.legalName} size="sm" />
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900">{p.legalName}</p>
          <p className="truncate text-xs text-gray-500">{p.tradeName ? `${p.tradeName} · ` : ""}<span className="font-mono">{p.partnerCode}</span></p>
        </div>
      </div>
    ) },
    { key: "contact", header: "Contact", render: (p) => (
      <div className="text-xs">
        <p className="truncate text-gray-800">{p.email}</p>
        <p className="mt-0.5 flex items-center gap-1 text-gray-500"><MapPin className="h-3 w-3" />{p.country}</p>
      </div>
    ) },
    { key: "status", header: "Status", render: (p) => <PartnerStatusBadge status={p.status} /> },
    { key: "kyc", header: "KYC", width: "140px", render: (p) => <KycProgress verified={p.kyc.verified} total={p.kyc.total} /> },
    { key: "credit", header: "Credit limit", render: (p) => Number(p.creditLimit) > 0 ? <span className="font-medium tabular-nums text-gray-900">{formatMoney(p.creditLimit, p.currency)}</span> : <span className="text-xs text-gray-400">Wallet only</span> },
    { key: "users", header: "Users", render: (p) => <span className="inline-flex items-center gap-1 text-gray-700"><Users className="h-3.5 w-3.5 text-gray-400" />{p._count.users}</span> },
    { key: "created", header: "Joined", render: (p) => <span className="whitespace-nowrap text-gray-600">{formatDate(p.createdAt)}</span> },
    { key: "go", header: "", width: "40px", render: () => <ChevronRight className="h-4 w-4 text-gray-300" /> },
  ];

  const empty = filtered ? (
    <Button variant="outline" size="sm" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>
  ) : canCreate ? (
    <Link to={PATHS.B2B_PARTNER_CREATE}><Button size="sm"><Plus className="mr-1 h-4 w-4" />Create the first agency</Button></Link>
  ) : undefined;

  return (
    <div>
      <PageHeader
        title="B2B Partners"
        action={
          <>
            <a href={B2B_OPS_URL} target="_blank" rel="noreferrer" className="hidden items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900 md:inline-flex">
              Operations portal <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <RefreshButton isFetching={isFetching} onRefresh={refetch} />
            {canCreate && <Link to={PATHS.B2B_PARTNER_CREATE}><Button size="sm"><Plus className="mr-1 h-4 w-4" />Create agency</Button></Link>}
          </>
        }
      />
      <p className="-mt-4 mb-6 max-w-3xl text-sm text-gray-500">Travel agencies that book through the partner portal. Review applications, verify KYC, and manage credit and pricing per agency.</p>

      <div className="mb-4 flex flex-col gap-3 border-b border-gray-200 lg:flex-row lg:items-end lg:justify-between">
        <div role="tablist" aria-label="Filter by status" className="flex gap-6 overflow-x-auto">
          {TABS.map((t) => <StatusTab key={t.value || "all"} tab={t} active={status === t.value} onSelect={() => update({ status: t.value, page: 1 })} />)}
        </div>
        <SearchInput value={q} onChange={(v) => update({ q: v, page: 1 })} placeholder="Search name, code, email, tax no…" className="mb-3 w-full lg:w-80" />
      </div>

      {isError && <div className="mb-4"><Alert variant="error" message={getErrorMessage(error)} /></div>}
      <DataTable
        columns={columns}
        data={items}
        isLoading={isLoading}
        skeletonRows={8}
        emptyMessage={filtered ? "No agencies match these filters." : "No agencies yet."}
        emptyAction={empty}
        onRowClick={(p) => navigate(PATHS.B2B_PARTNER_DETAIL(p.id))}
      />
      {meta && meta.totalPages > 1 && (
        <Pagination page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} limit={meta.perPage} onPageChange={(p) => update({ page: p })} isLoading={isLoading} />
      )}
      {meta && meta.totalPages <= 1 && meta.total > 0 && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-gray-500"><Building2 className="h-3.5 w-3.5" />{meta.total} {meta.total === 1 ? "agency" : "agencies"}</p>
      )}
    </div>
  );
}

import { useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Building2, ChevronRight, ExternalLink, MapPin, Plus, RefreshCw, SearchX, WalletMinimal } from "lucide-react";
import { B2B_OPS_URL } from "@/lib/partnerPortal";
import { Alert } from "@/components/ui/Alert";
import { SearchInput } from "@/components/table/SearchInput";
import { AdminButton, AdminCanvas, AdminCard, TablePager, UnderlineTabs, type UnderlineTab } from "@/components/b2b/admin-kit";
import { TH_CLASS, adminButtonClass } from "@/components/b2b/admin-kit-styles";
import { AgencyMark, PartnerStatusBadge } from "@/components/b2b/b2b-ui";
import { useAdminPartners } from "@/hooks/queries/useB2B";
import { usePermission } from "@/hooks/usePermission";
import { getErrorMessage } from "@/lib/apiError";
import { formatDate } from "@/lib/formatDate";
import { cn } from "@/utils";
import { PATHS } from "@/constants/PATHS";
import { COMPANY_INFO } from "@/constants";
import type { B2BPartnerStatus } from "@/types/b2b";

type StatusFilter = B2BPartnerStatus | "";

const TABS: { value: StatusFilter; label: string }[] = [
  { value: "", label: "All" },
  { value: "ACTIVE", label: "Active" },
  { value: "SUSPENDED", label: "Suspended" },
];
const STATUSES = TABS.map((t) => t.value);
const PER_PAGE = 15;

/** Column layout shared by the header, skeleton and rows. `align` right-aligns numeric columns. */
const COLUMNS: { key: string; label: string; align?: "right"; className?: string }[] = [
  { key: "agency", label: "Agency", className: "min-w-[260px]" },
  { key: "contact", label: "Contact" },
  { key: "status", label: "Status" },
  { key: "users", label: "Users", align: "right" },
  { key: "joined", label: "Joined" },
  { key: "go", label: "", className: "w-10" },
];

/** Count for one status tab (one tiny request each; cached by react-query). */
function useStatusCount(status: StatusFilter) {
  const { data } = useAdminPartners({ page: 1, perPage: 1, status: status || undefined });
  return data?.data.meta.total;
}

function SkeletonRows({ rows }: { rows: number }) {
  const bar = "animate-pulse rounded bg-slate-100";
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <tr key={i} aria-hidden>
          <td className="px-4 py-3.5"><div className="flex items-center gap-3"><div className={cn(bar, "h-8 w-8 rounded-lg")} /><div className="space-y-1.5"><div className={cn(bar, "h-3.5 w-40")} /><div className={cn(bar, "h-3 w-24")} /></div></div></td>
          <td className="px-4 py-3.5"><div className="space-y-1.5"><div className={cn(bar, "h-3 w-36")} /><div className={cn(bar, "h-3 w-16")} /></div></td>
          <td className="px-4 py-3.5"><div className={cn(bar, "h-5 w-16 rounded-full")} /></td>
          <td className="px-4 py-3.5"><div className={cn(bar, "ml-auto h-3.5 w-20")} /></td>
          <td className="px-4 py-3.5"><div className={cn(bar, "ml-auto h-3.5 w-6")} /></td>
          <td className="px-4 py-3.5"><div className={cn(bar, "h-3.5 w-20")} /></td>
          <td className="px-4 py-3.5" />
        </tr>
      ))}
    </>
  );
}

/** Partner list — every agency, with status tabs (active / suspended). */
export default function B2BPartnersPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const canCreate = usePermission("create:b2b_partner");
  const canSeeWallets = usePermission("read:b2b_finance");

  // Filters live in the URL so a filtered view survives refresh and can be shared.
  const rawStatus = params.get("status") ?? "";
  const status = (STATUSES as string[]).includes(rawStatus) ? (rawStatus as StatusFilter) : "";
  const q = params.get("q") ?? "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const update = (patch: Record<string, string | number | undefined>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v === undefined || v === "" || (k === "page" && v === 1) ? next.delete(k) : next.set(k, String(v))));
    setParams(next, { replace: true });
  };
  const clearFilters = () => setParams({}, { replace: true });

  useEffect(() => { document.title = `B2B Partners | ${COMPANY_INFO.name} Admin`; }, []);

  const counts: Record<StatusFilter, number | undefined> = {
    "": useStatusCount(""),
    ACTIVE: useStatusCount("ACTIVE"),
    SUSPENDED: useStatusCount("SUSPENDED"),
  };
  const tabs: UnderlineTab<StatusFilter>[] = TABS.map((t) => ({ ...t, count: counts[t.value] ?? null }));

  const { data, isLoading, isError, error, isFetching, refetch } = useAdminPartners({ page, perPage: PER_PAGE, q: q || undefined, status: status || undefined });
  const items = data?.data.items ?? [];
  const meta = data?.data.meta;
  const filtered = !!q || !!status;

  return (
    <AdminCanvas>
      {/* Header */}
      <header className="mb-6 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">B2B Partners</h1>
          <p className="mt-1 max-w-4xl text-pretty text-sm text-slate-500">
            Travel agencies that book through the partner portal. Add agencies, review their documents, and manage pricing per agency.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <a href={B2B_OPS_URL} target="_blank" rel="noreferrer" className={adminButtonClass("ghost", "md", "hidden lg:inline-flex")}>
            Operations portal <ExternalLink className="h-3.5 w-3.5" />
          </a>
          {canSeeWallets && (
            <Link to={PATHS.B2B_WALLETS} className={adminButtonClass("secondary", "md")}>
              <WalletMinimal className="h-4 w-4" />Wallets
            </Link>
          )}
          <AdminButton variant="secondary" onClick={() => void refetch()} disabled={isFetching} aria-label="Refresh list" title="Refresh">
            <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
            <span className="hidden sm:inline">Refresh</span>
          </AdminButton>
          {canCreate && (
            <Link to={PATHS.B2B_PARTNER_CREATE} className={adminButtonClass("primary", "md")}>
              <Plus className="h-4 w-4" />Create agency
            </Link>
          )}
        </div>
      </header>

      {isError && <div className="mb-4"><Alert variant="error" message={getErrorMessage(error)} /></div>}

      <AdminCard className="overflow-hidden">
        {/* Toolbar: filter tabs left, search right */}
        <div className="flex flex-col-reverse gap-1 border-b border-slate-200 px-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <UnderlineTabs label="Filter by status" tabs={tabs} value={status} onChange={(v) => update({ status: v, page: 1 })} />
          <div className="w-full pt-3 sm:w-80 sm:py-2">
            <SearchInput
              value={q}
              onChange={(v) => update({ q: v, page: 1 })}
              placeholder="Search name, code, email, tax no…"
              inputClassName="h-9 border-slate-200 bg-white text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-slate-400 focus:ring-4 focus:ring-slate-900/5"
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm" aria-busy={isLoading || undefined}>
            <thead className="border-b border-slate-200 bg-slate-50/80">
              <tr>
                {COLUMNS.map((c) => (
                  <th key={c.key} scope="col" className={cn(TH_CLASS, c.align === "right" && "text-right", c.className)}>
                    {c.label || <span className="sr-only">Open</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <SkeletonRows rows={8} />
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={COLUMNS.length} className="px-4 py-16">
                    <div className="mx-auto flex max-w-sm flex-col items-center text-center">
                      <span className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                        {filtered ? <SearchX className="h-5 w-5" /> : <Building2 className="h-5 w-5" />}
                      </span>
                      <p className="text-sm font-medium text-slate-900">
                        {q ? "No agencies match your search" : filtered ? "No agencies match this filter" : "No agencies yet"}
                      </p>
                      <p className="mt-1 text-[13px] text-slate-500">
                        {q ? <>Nothing found for <span className="font-medium text-slate-700">“{q}”</span>. Check the spelling or try a code, email or tax number.</>
                          : filtered ? "Try another status, or clear the filter to see every agency."
                          : "Agencies you add appear here, ready for document review and pricing."}
                      </p>
                      <div className="mt-4">
                        {filtered ? (
                          <AdminButton variant="secondary" size="sm" onClick={clearFilters}>Clear filter</AdminButton>
                        ) : canCreate ? (
                          <Link to={PATHS.B2B_PARTNER_CREATE} className={adminButtonClass("primary", "sm")}><Plus className="h-4 w-4" />Create the first agency</Link>
                        ) : null}
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                items.map((p) => {
                  const href = PATHS.B2B_PARTNER_DETAIL(p.id);
                  return (
                    <tr key={p.id} onClick={() => navigate(href)} className="group cursor-pointer transition-colors hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <AgencyMark name={p.legalName} size="sm" />
                          <div className="min-w-0">
                            {/* Real link for keyboard + middle-click; the whole row is also clickable. */}
                            <Link to={href} onClick={(e) => e.stopPropagation()} className="block max-w-[320px] truncate font-medium text-slate-900 outline-none hover:underline focus-visible:underline focus-visible:decoration-2">
                              {p.legalName}
                            </Link>
                            <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-slate-500">
                              {p.tradeName && <><span className="max-w-[160px] truncate">{p.tradeName}</span><span aria-hidden className="text-slate-300">·</span></>}
                              <span className="font-mono text-xs text-slate-500">{p.partnerCode}</span>
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="max-w-[220px] truncate text-[13px] text-slate-700">{p.email}</p>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-3 w-3 text-slate-400" />{p.country}</p>
                      </td>
                      <td className="px-4 py-3"><PartnerStatusBadge status={p.status} /></td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">{p._count.users}</td>
                      <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-500">{formatDate(p.createdAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <ChevronRight aria-hidden className="ml-auto h-4 w-4 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-500" />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {meta && meta.total > 0 && (
          <TablePager
            page={meta.currentPage}
            totalPages={meta.totalPages}
            total={meta.total}
            perPage={meta.perPage}
            noun={["agency", "agencies"]}
            onPageChange={(p) => update({ page: p })}
            disabled={isFetching}
          />
        )}
      </AdminCard>
    </AdminCanvas>
  );
}

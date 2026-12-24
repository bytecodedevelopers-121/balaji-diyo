import { useEffect, useState } from "react";
import { Armchair, Plus } from "lucide-react";
import { AdminButton, AdminCanvas, AdminCard, Pill } from "@/components/b2b/admin-kit";
import { AdminTable, type DataColumn } from "@/components/b2b/data-table";
import { AgencyCell, PageHead } from "@/components/b2b/ops-ui";
import { AllotmentDialog } from "@/components/b2b/SeatDialogs";
import { FilterSelect } from "@/components/b2b/wallet-console";
import { formatDay, travelCountdown } from "@/components/b2b/b2b-helpers";
import { useAllotments, usePackageOptions, usePartnerOptions } from "@/hooks/queries/useB2BOps";
import { usePermission } from "@/hooks/usePermission";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { COMPANY_INFO } from "@/constants";
import type { AdminAllotment } from "@/types/b2b";

const releaseText = (h: number) => (h === 0 ? "Never released early" : h % 24 === 0 ? `${h / 24} ${h === 24 ? "day" : "days"} before` : `${h} hours before`);

export default function B2BAllotmentsPage() {
  const url = useUrlFilters();
  const canEdit = usePermission("update:b2b_allotment");
  const [editing, setEditing] = useState<AdminAllotment | "new" | null>(null);
  const packageId = url.get("package") || undefined;
  const partnerId = url.get("partner") || undefined;
  const packages = usePackageOptions();
  const partners = usePartnerOptions();
  const { data, isLoading, isFetching, error, refetch } = useAllotments({ packageId, partnerId, page: url.page, perPage: 20 });
  const clear = () => url.set({ package: null, partner: null });
  useEffect(() => { document.title = `B2B Allotments | ${COMPANY_INFO.name} Admin`; }, []);

  const columns: DataColumn<AdminAllotment>[] = [
    { key: "agency", label: "Agency", className: "min-w-[240px]", render: (a) => <AgencyCell partner={a.partner} /> },
    { key: "departure", label: "Departure", className: "min-w-[220px]", render: (a) => <><p className="text-slate-900">{a.departure.package.title}</p><p className="mt-0.5 text-xs tabular-nums text-slate-500">{formatDay(a.departure.departureDate)} · {travelCountdown(a.departure.departureDate)}</p></> },
    { key: "seats", label: "Seats used", render: (a) => <span className="whitespace-nowrap tabular-nums">{a.bookedSeats} of {a.allocatedSeats}</span> },
    { key: "release", label: "Unused seats released", render: (a) => <span className="whitespace-nowrap text-slate-700">{releaseText(a.releaseBeforeHours)}</span> },
    { key: "status", label: "Status", render: (a) => <Pill tone={a.isActive ? "emerald" : "slate"}>{a.isActive ? "Active" : "Off"}</Pill> },
    ...(canEdit ? [{ key: "act", label: "", align: "right" as const, render: (a: AdminAllotment) => <AdminButton variant="secondary" size="sm" onClick={() => setEditing(a)} aria-label={`Edit allotment for ${a.partner.legalName}`}>Edit</AdminButton> }] : []),
  ];

  return (
    <AdminCanvas>
      <PageHead title="Allotments" description="Seats held on a departure for one agency. Unused seats go back on open sale at the release time." actions={canEdit && <AdminButton onClick={() => setEditing("new")}><Plus className="h-4 w-4" />New allotment</AdminButton>} />
      <AdminCard className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3">
          {!!partners.data?.length && (
            <FilterSelect label="Agency" className="max-w-64" value={partnerId ?? ""} onChange={(e) => url.set({ partner: e.target.value })}>
              <option value="">All agencies</option>{partners.data.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </FilterSelect>
          )}
          <FilterSelect label="Package" className="max-w-64" value={packageId ?? ""} onChange={(e) => url.set({ package: e.target.value })}>
            <option value="">All packages</option>{packages.data?.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </FilterSelect>
          {(packageId || partnerId) && <AdminButton variant="ghost" size="sm" onClick={clear}>Clear</AdminButton>}
        </div>
        <AdminTable label="Allotments" columns={columns} rows={data?.items ?? []} isLoading={isLoading} isFetching={isFetching} error={error} onRetry={() => void refetch()} noun={["allotment", "allotments"]}
          empty={{ icon: <Armchair className="h-5 w-5" />, title: "No allotments yet", body: "Hold seats on a departure so an agency can sell them without competing for space." }} onClearFilters={packageId || partnerId ? clear : undefined}
          meta={data?.meta} onPageChange={(page) => url.set({ page })} />
      </AdminCard>
      {editing && <AllotmentDialog key={editing === "new" ? "new" : editing.id} allotment={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </AdminCanvas>
  );
}

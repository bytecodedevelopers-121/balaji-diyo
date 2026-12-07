import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { B2B_OPS_URL } from "@/lib/partnerPortal";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PageModal as Modal } from "@/components/ui/PageModal";
import { Select } from "@/components/ui/Select";
import { RefreshButton } from "@/components/ui/RefreshButton";
import { DataTable, type DataTableColumn } from "@/components/table/DataTable";
import { Pagination } from "@/components/table/Pagination";
import { SearchInput } from "@/components/table/SearchInput";
import { PartnerStatusBadge } from "@/components/b2b/b2b-ui";
import { useAdminPartners, useAdminTiers, useCreatePartner } from "@/hooks/queries/useB2B";
import { usePermission } from "@/hooks/usePermission";
import { getDetailedErrorMessage, getErrorMessage } from "@/lib/apiError";
import { formatDate } from "@/lib/formatDate";
import { PATHS } from "@/constants/PATHS";
import { COMPANY_INFO } from "@/constants";
import type { AdminPartnerRow, B2BPartnerStatus } from "@/types/b2b";

const STATUS_OPTIONS: { value: B2BPartnerStatus; label: string }[] = [
  { value: "PENDING_KYC", label: "Pending KYC" },
  { value: "ACTIVE", label: "Active" },
  { value: "SUSPENDED", label: "Suspended" },
  { value: "REJECTED", label: "Rejected" },
];

function CreateDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const create = useCreatePartner();
  const { data: tiers } = useAdminTiers();
  const [f, setF] = useState({ legalName: "", tradeName: "", email: "", phone: "", country: "", city: "", taxOrRegNumber: "", tierId: "", creditLimit: "", adminFirstName: "", adminLastName: "", adminEmail: "" });
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ link: string; email: string; id: string } | null>(null);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const tierOptions = (tiers?.data ?? []).filter((t) => t.isActive).map((t) => ({ value: t.id, label: t.name }));

  const submit = () => {
    setError(null);
    const req = [f.legalName, f.email, f.country, f.tierId, f.adminFirstName, f.adminLastName, f.adminEmail];
    if (req.some((v) => !v.trim())) return setError("Fill in the agency name, email, country, tier and the first admin's name and email.");
    const opt = (v: string) => (v.trim() ? v.trim() : undefined);
    create.mutate(
      { legalName: f.legalName.trim(), email: f.email.trim(), country: f.country.trim(), tierId: f.tierId, adminFirstName: f.adminFirstName.trim(), adminLastName: f.adminLastName.trim(), adminEmail: f.adminEmail.trim(),
        tradeName: opt(f.tradeName), phone: opt(f.phone), city: opt(f.city), taxOrRegNumber: opt(f.taxOrRegNumber), ...(f.creditLimit.trim() ? { creditLimit: Number(f.creditLimit) } : {}) },
      { onSuccess: (r) => setDone({ link: r.data.setupLink, email: r.data.user.email, id: r.data.partner.id }), onError: (e) => setError(getDetailedErrorMessage(e)) },
    );
  };

  return (
    <Modal isOpen onClose={onClose} title="Create agency" size="lg"
      footer={<div className="flex justify-end gap-2">{done ? <Button onClick={() => onCreated(done.id)}>Open agency</Button> : <><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit} isLoading={create.isPending}>Create agency</Button></>}</div>}>
      {done ? (
        <div className="space-y-3 text-sm">
          <Alert variant="success" message="Agency created and active. Its first admin sets their own password with the link below (valid 3 days); it was also emailed if mail is configured." />
          <p className="text-gray-700">Setup link for <strong>{done.email}</strong> — shown once:</p>
          <div className="flex gap-2"><input readOnly aria-label="Setup link" value={done.link} className="w-full rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} /><Button variant="outline" size="sm" onClick={() => void navigator.clipboard.writeText(done.link)}>Copy</Button></div>
        </div>
      ) : (
        <div className="space-y-3">
          {error && <Alert variant="error" message={error} />}
          <p className="text-sm text-gray-600">For existing partners or offline onboarding. The agency starts <strong>active</strong> (no KYC wait); KYC documents can be added later by the agency.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Legal name" required value={f.legalName} onChange={(e) => set("legalName", e.target.value)} />
            <Input label="Trade name" value={f.tradeName} onChange={(e) => set("tradeName", e.target.value)} />
            <Input label="Agency email" type="email" required value={f.email} onChange={(e) => set("email", e.target.value)} />
            <Input label="Phone" value={f.phone} onChange={(e) => set("phone", e.target.value)} />
            <Input label="Country" required value={f.country} onChange={(e) => set("country", e.target.value)} />
            <Input label="City" value={f.city} onChange={(e) => set("city", e.target.value)} />
            <Input label="Tax / registration no." value={f.taxOrRegNumber} onChange={(e) => set("taxOrRegNumber", e.target.value)} />
            <Select label="Tier" required value={f.tierId} placeholder="Choose a tier" options={tierOptions} onChange={(e) => set("tierId", e.target.value)} />
            <Input label="Credit limit (USD)" type="number" min={0} step="0.01" value={f.creditLimit} onChange={(e) => set("creditLimit", e.target.value)} hint="Blank = the tier's default" />
          </div>
          <p className="pt-1 text-sm font-medium text-gray-900">First agency admin</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label="First name" required value={f.adminFirstName} onChange={(e) => set("adminFirstName", e.target.value)} />
            <Input label="Last name" required value={f.adminLastName} onChange={(e) => set("adminLastName", e.target.value)} />
            <Input label="Login email" type="email" required value={f.adminEmail} onChange={(e) => set("adminEmail", e.target.value)} />
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Partner queue — defaults to the KYC review backlog. */
export default function B2BPartnersPage() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<B2BPartnerStatus | "">("PENDING_KYC");
  const [tierId, setTierId] = useState("");
  const [creating, setCreating] = useState(false);
  const canCreate = usePermission("create:b2b_partner");

  useEffect(() => { document.title = `B2B Partners | ${COMPANY_INFO.name} Admin`; }, []);

  const { data, isLoading, isError, error, isFetching, refetch } = useAdminPartners({
    page, perPage: 15, q: q || undefined, status: status || undefined, tierId: tierId || undefined,
  });
  const { data: tiers } = useAdminTiers();
  const items = data?.data.items ?? [];
  const meta = data?.data.meta;

  const columns: DataTableColumn<AdminPartnerRow>[] = [
    { key: "partner", header: "Agency", render: (p) => (
      <div><p className="font-medium text-gray-900">{p.legalName}</p><p className="text-xs text-gray-500">{p.partnerCode} · {p.email}</p></div>
    ) },
    { key: "country", header: "Country", render: (p) => p.country },
    { key: "tier", header: "Tier", render: (p) => <Badge label={p.tier.name} variant="indigo" /> },
    { key: "status", header: "Status", render: (p) => <PartnerStatusBadge status={p.status} /> },
    { key: "kyc", header: "KYC docs", render: (p) => <span className="text-gray-700">{p.kyc.verified}/{p.kyc.total} verified</span> },
    { key: "users", header: "Users", render: (p) => p._count.users },
    { key: "created", header: "Applied", render: (p) => <span className="text-gray-600">{formatDate(p.createdAt)}</span> },
  ];

  return (
    <div>
      <PageHeader title="B2B Partners" action={<div className="flex items-center gap-2"><a href={B2B_OPS_URL} target="_blank" rel="noreferrer" className="text-sm font-medium text-blue-700 hover:underline">Bookings, finance &amp; operations → B2B portal</a>{canCreate && <Button size="sm" onClick={() => setCreating(true)}>Create agency</Button>}<RefreshButton isFetching={isFetching} onRefresh={refetch} /></div>} />
      {creating && <CreateDialog onClose={() => setCreating(false)} onCreated={(id) => navigate(`/b2b/partners/${id}`)} />}
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_200px_200px]">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search name, code, email, tax no…" />
        <Select aria-label="Status" value={status} placeholder="All statuses" options={STATUS_OPTIONS} onChange={(e) => { setStatus(e.target.value as B2BPartnerStatus | ""); setPage(1); }} />
        <Select aria-label="Tier" value={tierId} placeholder="All tiers" options={(tiers?.data ?? []).map((t) => ({ value: t.id, label: t.name }))} onChange={(e) => { setTierId(e.target.value); setPage(1); }} />
      </div>
      {isError && <div className="mb-4"><Alert variant="error" message={getErrorMessage(error)} /></div>}
      <DataTable columns={columns} data={items} isLoading={isLoading} emptyMessage="No partners match these filters" onRowClick={(p) => navigate(PATHS.B2B_PARTNER_DETAIL(p.id))} />
      {meta && meta.totalPages > 0 && (
        <Pagination page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} limit={meta.perPage} onPageChange={setPage} isLoading={isLoading} />
      )}
    </div>
  );
}

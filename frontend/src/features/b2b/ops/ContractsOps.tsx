"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { staff, useAction, useQuery, type Page } from "../lib/api";
import { formatDate } from "../lib/format";
import { Alert, Badge, Btn, DataTable, PageHeader, Pager, type Column } from "../components/ui";
import { useCan } from "../components/session";
import type { AdminContract, ContractInput } from "../types";
import { toDraft, toInput } from "./ContractForm";
import { Needs, PackageSelect, PartnerSelect, qkey, usePage } from "./common";

export function ContractsOps() { return <Needs perm="read:b2b_contract"><Inner /></Needs>; }

function Inner() {
  const canCreate = useCan("create:b2b_contract");
  const canUpdate = useCan("update:b2b_contract");
  const router = useRouter();
  const { page, setPage, reset } = usePage();
  const [partnerId, setPartnerId] = useState("");
  const [packageId, setPackageId] = useState("");
  const params = { page, perPage: 15, partnerId, packageId };
  const list = useQuery<Page<AdminContract>>(qkey("ops-contracts", params), () => staff.get<Page<AdminContract>>("contracts", params));
  const save = useAction((id: string | undefined, data: ContractInput) => (id ? staff.send("PATCH", `contracts/${id}`, data) : staff.send("POST", "contracts", data)).then(() => true as const));
  const meta = list.data?.meta;

  const toggleActive = async (c: AdminContract) => { if (await save.run(c.id, { ...toInput(toDraft(c)), isActive: !c.isActive })) list.reload(); };

  const columns: Column<AdminContract>[] = [
    { key: "partner", header: "Partner", render: (c) => <div><p className="font-medium">{c.partner.legalName}</p><p className="text-xs text-neutral-500">{c.partner.partnerCode}</p></div> },
    { key: "pkg", header: "Package", render: (c) => c.package.title },
    { key: "rate", header: "Rate", render: (c) => c.rateType === "NET" ? `Net ${Number(c.netUnitPrice)}` : `Commission ${c.commissionPct ? `${Number(c.commissionPct)}%` : "(none)"}` },
    { key: "valid", header: "Valid", render: (c) => <span className="whitespace-nowrap text-neutral-600">{formatDate(c.validFrom)} – {formatDate(c.validTo)}</span> },
    { key: "pax", header: "Pax / cut-off", render: (c) => `${c.minPax ?? 1}–${c.maxPax ?? "∞"} · ${c.cutoffHours}h${c.blackoutDates?.length ? ` · ${c.blackoutDates.length} blackout` : ""}` },
    { key: "status", header: "Status", render: (c) => <Badge label={c.isActive ? "Active" : "Inactive"} color={c.isActive ? "green" : "gray"} /> },
    ...(canUpdate ? [{ key: "act", header: "", render: (c: AdminContract) => <div className="flex gap-2"><Link href={`/b2b/ops/contracts/${c.id}`} onClick={(e) => e.stopPropagation()} className="inline-flex items-center rounded-[10px] border border-(--b2b-hairline) bg-white px-3 py-1.5 text-sm font-medium text-neutral-800 shadow-(--b2b-shadow) hover:bg-neutral-50">Edit</Link><Btn variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); toggleActive(c); }} disabled={save.pending}>{c.isActive ? "Deactivate" : "Activate"}</Btn></div> }] : []),
  ];

  return (
    <div>
      <PageHeader title="Partner contracts" subtitle="A contract sets one partner's price for one package, overriding the package's all-agents price, between its valid dates (UTC calendar days). Quotes always use the current contract; seat holds don't store a price."
        action={canCreate ? <Link href="/b2b/ops/contracts/create" className="inline-flex items-center gap-2 rounded-[10px] bg-(--b2b-accent) px-4 py-2 text-sm font-medium text-white shadow-(--b2b-shadow) hover:bg-(--b2b-accent-strong)"><Plus className="size-4" aria-hidden="true" />New contract</Link> : undefined} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <PartnerSelect aria-label="Filter by partner" placeholder="All partners" value={partnerId} onChange={(e) => { setPartnerId(e.target.value); reset(); }} />
        <PackageSelect aria-label="Filter by package" placeholder="All packages" value={packageId} onChange={(e) => { setPackageId(e.target.value); reset(); }} />
      </div>
      {(list.error || save.error) && <div className="mb-4"><Alert variant="error">{list.error ?? save.error}</Alert></div>}
      <DataTable columns={columns} rows={list.data?.items ?? []} loading={list.loading} empty="No contracts yet" onRowClick={(c) => router.push(`/b2b/ops/contracts/${c.id}`)} />
      {meta && <div className="mt-3"><Pager page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} perPage={meta.perPage} onChange={setPage} /></div>}
    </div>
  );
}

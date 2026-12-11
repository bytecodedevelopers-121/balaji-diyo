"use client";

import { useState } from "react";
import Link from "next/link";
import { staff, useQuery, type Page } from "../lib/api";
import { formatMoney } from "../lib/format";
import { Alert, Btn, Card, Centered, DataTable, Input, Modal, PageHeader, Pager, Spinner, type Column } from "../components/ui";
import { PartnerStatusBadge } from "../components/badges";
import { SettlementReport } from "../components/SettlementReport";
import { useCan } from "../components/session";
import type { SettlementOverviewRow, SettlementSummary } from "../types";
import { Needs, daysAgo, isoDay, qkey, usePage } from "./common";

export function SettlementsOps() { return <Needs perm="read:b2b_finance"><Inner /></Needs>; }

function Inner() {
  const canEdit = useCan("update:b2b_finance");
  const [from, setFrom] = useState(() => daysAgo(30));
  const [to, setTo] = useState(() => isoDay(new Date()));
  const { page, setPage, reset } = usePage();
  const params = { from, to, page, perPage: 15 };
  const list = useQuery<Page<SettlementOverviewRow>>(qkey("ops-settle", params), () => staff.get<Page<SettlementOverviewRow>>("settlements", params));
  const [detail, setDetail] = useState<SettlementOverviewRow | null>(null);
  const meta = list.data?.meta;

  const columns: Column<SettlementOverviewRow>[] = [
    { key: "partner", header: "Partner", render: (p) => <div><p className="font-medium">{p.legalName}</p><p className="text-xs text-neutral-500">{p.partnerCode}</p></div> },
    { key: "status", header: "Status", render: (p) => <PartnerStatusBadge status={p.status} /> },
    { key: "wallet", header: "Wallet", render: (p) => formatMoney(p.walletBalance, p.currency) },
    { key: "debits", header: "Bookings (period)", render: (p) => formatMoney(p.period.bookingDebits, p.currency) },
    { key: "refunds", header: "Refunds", render: (p) => formatMoney(p.period.refunds, p.currency) },
    { key: "act", header: "", render: (p) => <div className="flex gap-2"><Btn variant="ghost" size="sm" onClick={() => setDetail(p)}>Reconcile</Btn>{canEdit && <Link href={`/b2b/ops/settlements/${p.id}/adjust`} className="inline-flex items-center rounded-[10px] border border-(--b2b-hairline) bg-white px-3 py-1.5 text-sm font-medium text-neutral-800 shadow-(--b2b-shadow) hover:bg-neutral-50">Adjust wallet</Link>}</div> },
  ];

  return (
    <div className="space-y-4">
      <PageHeader title="Settlements" />
      <Card><div className="flex flex-wrap items-end gap-3"><Input label="From" type="date" value={from} max={to} onChange={(e) => { setFrom(e.target.value); reset(); }} /><Input label="To" type="date" value={to} min={from} onChange={(e) => { setTo(e.target.value); reset(); }} /></div></Card>
      {list.error && <Alert variant="error">{list.error}</Alert>}
      <DataTable columns={columns} rows={list.data?.items ?? []} loading={list.loading} empty="No active partners" />
      {meta && <Pager page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} perPage={meta.perPage} onChange={setPage} />}
      {detail && <DetailDialog row={detail} from={from} to={to} onClose={() => setDetail(null)} />}
    </div>
  );
}

function DetailDialog({ row, from, to, onClose }: { row: SettlementOverviewRow; from: string; to: string; onClose: () => void }) {
  const { data, error } = useQuery<SettlementSummary>(`ops-settle-detail:${row.id}:${from}:${to}`, () => staff.get<SettlementSummary>("settlements", { from, to, partnerId: row.id }));
  return (
    <Modal open wide onClose={onClose} title={`Reconciliation · ${row.legalName}`} footer={<div className="flex justify-end"><Btn variant="secondary" onClick={onClose}>Close</Btn></div>}>
      {error && <Alert variant="error">{error}</Alert>}
      {data ? <SettlementReport s={data} /> : !error && <Centered><Spinner /></Centered>}
    </Modal>
  );
}

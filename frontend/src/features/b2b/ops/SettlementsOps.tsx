"use client";

import { useState } from "react";
import { staff, useAction, useQuery, type Page } from "../lib/api";
import { formatMoney } from "../lib/format";
import { Alert, Badge, Btn, Card, Centered, DataTable, Input, Modal, PageHeader, Pager, Select, Spinner, type Column } from "../components/ui";
import { PartnerStatusBadge } from "../components/badges";
import { SettlementReport } from "../components/SettlementReport";
import { useCan } from "../components/session";
import type { RecordSettlementInput, SettlementOverviewRow, SettlementSummary } from "../types";
import { Needs, daysAgo, isoDay, qkey, usePage } from "./common";

type Kind = "CREDIT_LINE_REPAYMENT" | "COMMISSION_CREDIT" | "ADJUSTMENT";

export function SettlementsOps() { return <Needs perm="read:b2b_finance"><Inner /></Needs>; }

function Inner() {
  const canEdit = useCan("update:b2b_finance");
  const [from, setFrom] = useState(() => daysAgo(30));
  const [to, setTo] = useState(() => isoDay(new Date()));
  const { page, setPage, reset } = usePage();
  const params = { from, to, page, perPage: 15 };
  const list = useQuery<Page<SettlementOverviewRow>>(qkey("ops-settle", params), () => staff.get<Page<SettlementOverviewRow>>("settlements", params));
  const [detail, setDetail] = useState<SettlementOverviewRow | null>(null);
  const [recordFor, setRecordFor] = useState<SettlementOverviewRow | null>(null);
  const meta = list.data?.meta;

  const columns: Column<SettlementOverviewRow>[] = [
    { key: "partner", header: "Partner", render: (p) => <div><p className="font-medium">{p.legalName}</p><p className="text-xs text-neutral-500">{p.partnerCode}</p></div> },
    { key: "status", header: "Status", render: (p) => <PartnerStatusBadge status={p.status} /> },
    { key: "wallet", header: "Wallet", render: (p) => formatMoney(p.walletBalance, p.currency) },
    { key: "credit", header: "Credit used / limit", render: (p) => <span>{formatMoney(p.creditUsed, p.currency)} <span className="text-neutral-400">/ {formatMoney(p.creditLimit, p.currency)}</span>{Number(p.creditLimit) > 0 && Number(p.creditUsed) / Number(p.creditLimit) >= 0.8 && <> <Badge label="≥80%" color="orange" /></>}</span> },
    { key: "debits", header: "Bookings (period)", render: (p) => formatMoney(p.period.bookingDebits, p.currency) },
    { key: "refunds", header: "Refunds", render: (p) => formatMoney(p.period.refunds, p.currency) },
    { key: "act", header: "", render: (p) => <div className="flex gap-2"><Btn variant="ghost" size="sm" onClick={() => setDetail(p)}>Reconcile</Btn>{canEdit && <Btn variant="outline" size="sm" onClick={() => setRecordFor(p)}>Record</Btn>}</div> },
  ];

  return (
    <div className="space-y-4">
      <PageHeader title="Settlements" />
      <Card><div className="flex flex-wrap items-end gap-3"><Input label="From" type="date" value={from} max={to} onChange={(e) => { setFrom(e.target.value); reset(); }} /><Input label="To" type="date" value={to} min={from} onChange={(e) => { setTo(e.target.value); reset(); }} /></div></Card>
      {list.error && <Alert variant="error">{list.error}</Alert>}
      <DataTable columns={columns} rows={list.data?.items ?? []} loading={list.loading} empty="No active partners" />
      {meta && <Pager page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} perPage={meta.perPage} onChange={setPage} />}
      {recordFor && <RecordDialog row={recordFor} onClose={() => setRecordFor(null)} onDone={list.reload} />}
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

function RecordDialog({ row, onClose, onDone }: { row: SettlementOverviewRow; onClose: () => void; onDone: () => void }) {
  const record = useAction((body: RecordSettlementInput) => staff.send<{ replayed: boolean }>("POST", `partners/${row.id}/settlements`, body));
  const [kind, setKind] = useState<Kind>("CREDIT_LINE_REPAYMENT");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [ref, setRef] = useState("");
  const [account, setAccount] = useState<"WALLET" | "CREDIT">("WALLET");
  const [direction, setDirection] = useState<"CREDIT" | "DEBIT">("CREDIT");
  const [localError, setLocalError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const submit = async () => {
    setLocalError(null);
    const n = Number(amount);
    if (!(n > 0)) return setLocalError("Enter an amount greater than zero.");
    const base = { amount: n, ...(ref.trim() ? { settlementRef: ref.trim() } : {}) };
    const body: RecordSettlementInput =
      kind === "CREDIT_LINE_REPAYMENT" ? { kind, ...base, ...(description ? { description } : {}) }
      : kind === "COMMISSION_CREDIT" ? { kind, ...base, description }
      : { kind, ...base, account, direction, description };
    const r = await record.run(body);
    if (r) { setDone(r.replayed ? "Already recorded earlier (same reference) — nothing was posted again." : "Recorded. An immutable ledger entry was posted."); onDone(); }
  };

  return (
    <Modal open onClose={onClose} title={`Record settlement · ${row.legalName}`}
      footer={<div className="flex justify-end gap-2"><Btn variant="secondary" onClick={onClose}>{done ? "Close" : "Cancel"}</Btn>{!done && <Btn onClick={submit} loading={record.pending}>Post entry</Btn>}</div>}>
      <div className="space-y-3">
        {(localError ?? record.error) && <Alert variant="error">{localError ?? record.error}</Alert>}
        {done && <Alert variant="success">{done}</Alert>}
        {!done && (
          <>
            <Select label="Type" value={kind} options={[{ value: "CREDIT_LINE_REPAYMENT", label: `Credit line repayment (used ${formatMoney(row.creditUsed, row.currency)})` }, { value: "COMMISSION_CREDIT", label: "Commission payout (credits wallet)" }, { value: "ADJUSTMENT", label: "Manual adjustment" }]} onChange={(e) => setKind(e.target.value as Kind)} />
            {kind === "ADJUSTMENT" && (
              <div className="grid grid-cols-2 gap-3">
                <Select label="Account" value={account} options={[{ value: "WALLET", label: "Wallet" }, { value: "CREDIT", label: "Credit used" }]} onChange={(e) => setAccount(e.target.value as "WALLET" | "CREDIT")} />
                <Select label="Direction" value={direction} options={[{ value: "CREDIT", label: "Credit (+ wallet / − credit used)" }, { value: "DEBIT", label: "Debit (− wallet / + credit used)" }]} onChange={(e) => setDirection(e.target.value as "CREDIT" | "DEBIT")} />
              </div>
            )}
            <Input label={`Amount (${row.currency})`} type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <Input label={kind === "CREDIT_LINE_REPAYMENT" ? "Description (optional)" : "Description (required)"} value={description} onChange={(e) => setDescription(e.target.value)} />
            <Input label="Settlement reference (optional)" value={ref} onChange={(e) => setRef(e.target.value)} hint="Bank/transaction id. Re-submitting the same reference can never post twice." />
          </>
        )}
      </div>
    </Modal>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { portal, useQuery, type Page } from "../lib/api";
import { LEDGER_TYPE_LABEL, formatDate, formatMoney } from "../lib/format";
import { cn } from "@/lib/utils";
import { CreditCard, Gauge, Wallet as WalletIcon } from "lucide-react";
import { Alert, Badge, Card, Centered, DataTable, PageHeader, Pager, Select, Spinner, StatCard, type BadgeColor, type Column } from "./ui";
import { useCan } from "./session";
import { ProofHistory } from "./PaymentProofs";
import type { LedgerEntry, LedgerEntryType, WalletSummary } from "../types";

const COLOR: Record<LedgerEntryType, BadgeColor> = { WALLET_TOPUP: "green", BOOKING_DEBIT: "blue", CREDIT_LINE_DRAW: "orange", CREDIT_LINE_REPAYMENT: "indigo", REFUND_CREDIT: "purple", COMMISSION_CREDIT: "blue", ADJUSTMENT: "gray" };

function CreditBar({ pct, threshold }: { pct: number; threshold: number }) {
  const v = Math.min(Math.max(pct, 0), 100);
  return (
    <div className="relative h-3 w-full rounded-full bg-neutral-100" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label="Credit utilization">
      <div className={cn("h-3 rounded-full transition-all", v >= 95 ? "bg-red-500" : v >= threshold ? "bg-amber-500" : "bg-(--b2b-accent)")} style={{ width: `${v}%` }} />
      <div className="absolute inset-y-0 w-px bg-neutral-400" style={{ left: `${threshold}%` }} title={`${threshold}% alert threshold`} />
    </div>
  );
}

export function WalletView() {
  const canFinance = useCan("read:portal_finance");
  const { data: w, loading } = useQuery<WalletSummary>("wallet", () => portal.get("wallet/summary"), { refetchMs: 60_000 });
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [entryType, setEntryType] = useState<LedgerEntryType | "">("");
  const [account, setAccount] = useState<"WALLET" | "CREDIT" | "">("");
  const ledger = useQuery<Page<LedgerEntry>>(canFinance ? `ledger:${page}:${perPage}:${entryType}:${account}` : null, () => portal.get("ledger", { page, perPage, entryType, account }));

  if (loading || !w) return <Centered><Spinner /></Centered>;
  const pct = Number(w.utilizationPct);

  const columns: Column<LedgerEntry>[] = [
    { key: "date", header: "Date", render: (e) => <span className="whitespace-nowrap text-neutral-600">{formatDate(e.createdAt)}</span> },
    { key: "type", header: "Type", render: (e) => <Badge label={LEDGER_TYPE_LABEL[e.entryType]} color={COLOR[e.entryType]} /> },
    { key: "desc", header: "Description", render: (e) => (
      <span className="text-neutral-700">
        {e.booking && <Link href={`/b2b/bookings/${e.booking.id}`} onClick={(ev) => ev.stopPropagation()} className="mr-1.5 rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs font-medium text-(--b2b-accent) hover:underline">{e.booking.reference}</Link>}
        {(e.booking ? e.description?.replace(e.booking.reference, "").trim() || LEDGER_TYPE_LABEL[e.entryType] : e.description) ?? "—"}
      </span>
    ) },
    { key: "acct", header: "Account", render: (e) => (e.account === "WALLET" ? "Wallet" : "Credit") },
    { key: "amt", header: "Amount", render: (e) => <span className={e.direction === "CREDIT" ? "font-medium text-green-700" : "font-medium text-neutral-900"}>{e.direction === "CREDIT" ? "+" : "−"}{formatMoney(e.amount, e.currency)}</span> },
    { key: "bal", header: "Wallet after", render: (e) => formatMoney(e.balanceAfter, e.currency) },
    { key: "used", header: "Credit used after", render: (e) => formatMoney(e.creditUsedAfter, e.currency) },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Wallet & credit" action={canFinance ? <Link href="/b2b/wallet/transfer" className="inline-flex items-center rounded-[10px] bg-(--b2b-accent) px-4 py-2 text-sm font-medium text-white shadow-(--b2b-shadow) hover:bg-(--b2b-accent-strong)">Top up wallet</Link> : undefined} />
      {w.alert.atOrAboveThreshold && <Alert variant="warning" title="Credit limit almost reached">You&apos;ve used {pct}% of your credit line ({formatMoney(w.creditUsed, w.currency)} of {formatMoney(w.creditLimit, w.currency)}). Arrange a repayment to keep booking on credit.</Alert>}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Wallet balance" tone="blue" icon={WalletIcon} value={formatMoney(w.walletBalance, w.currency)} />
        <StatCard label="Credit available" tone="green" icon={CreditCard} value={w.creditEnabled ? formatMoney(w.creditAvailable, w.currency) : "—"} note={!w.creditEnabled ? "No credit line on this account" : undefined} />
        <StatCard label="Credit used / limit" tone={pct >= 80 ? "red" : "amber"} icon={Gauge} value={<>{formatMoney(w.creditUsed, w.currency)} <span className="text-base font-normal text-neutral-500">/ {formatMoney(w.creditLimit, w.currency)}</span></>} />
      </div>
      {w.creditEnabled && <Card><div className="mb-2 flex items-center justify-between text-sm"><span className="font-medium text-neutral-900">Credit utilization</span><span className="text-neutral-600">{pct}%</span></div><CreditBar pct={pct} threshold={Number(w.alert.thresholdPct)} /></Card>}

      {canFinance && <ProofHistory refreshKey={0} />}

      {canFinance ? (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-neutral-900">Statement</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select aria-label="Entry type" value={entryType} placeholder="All entry types" options={(Object.keys(LEDGER_TYPE_LABEL) as LedgerEntryType[]).map((t) => ({ value: t, label: LEDGER_TYPE_LABEL[t] }))} onChange={(e) => { setEntryType(e.target.value as LedgerEntryType | ""); setPage(1); }} />
            <Select aria-label="Account" value={account} placeholder="Wallet & credit" options={[{ value: "WALLET", label: "Wallet only" }, { value: "CREDIT", label: "Credit only" }]} onChange={(e) => { setAccount(e.target.value as "WALLET" | "CREDIT" | ""); setPage(1); }} />
          </div>
          <DataTable columns={columns} rows={ledger.data?.items ?? []} loading={ledger.loading} empty="No transactions yet" />
          {ledger.data && <Pager page={ledger.data.meta.currentPage} totalPages={ledger.data.meta.totalPages} onChange={setPage} total={ledger.data.meta.total} perPage={perPage} onPerPageChange={(n) => { setPerPage(n); setPage(1); }} />}
        </div>
      ) : <p className="text-sm text-neutral-500">The transaction statement is available to agency admins and finance managers.</p>}

    </div>
  );
}

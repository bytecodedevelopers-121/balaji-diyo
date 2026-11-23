"use client";

import { useState } from "react";
import { portal, useAction, useQuery, type Page } from "../lib/api";
import { LEDGER_TYPE_LABEL, formatDate, formatMoney } from "../lib/format";
import { cn } from "@/lib/utils";
import { Alert, Badge, Btn, Card, Centered, DataTable, Input, Modal, PageHeader, Pager, Select, Spinner, type BadgeColor, type Column } from "./ui";
import { usePortalUser } from "./session";
import type { LedgerEntry, LedgerEntryType, WalletSummary } from "../types";

const COLOR: Record<LedgerEntryType, BadgeColor> = { WALLET_TOPUP: "green", BOOKING_DEBIT: "blue", CREDIT_LINE_DRAW: "orange", CREDIT_LINE_REPAYMENT: "indigo", REFUND_CREDIT: "purple", COMMISSION_CREDIT: "blue", ADJUSTMENT: "gray" };

function CreditBar({ pct, threshold }: { pct: number; threshold: number }) {
  const v = Math.min(Math.max(pct, 0), 100);
  return (
    <div className="relative h-3 w-full rounded-full bg-neutral-100" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label="Credit utilization">
      <div className={cn("h-3 rounded-full transition-all", v >= 95 ? "bg-red-500" : v >= threshold ? "bg-amber-500" : "bg-primary-500")} style={{ width: `${v}%` }} />
      <div className="absolute inset-y-0 w-px bg-neutral-400" style={{ left: `${threshold}%` }} title={`${threshold}% alert threshold`} />
    </div>
  );
}

export function WalletView() {
  const role = usePortalUser().b2bRole;
  const canFinance = role === "AGENCY_ADMIN" || role === "FINANCE_MANAGER";
  const { data: w, loading } = useQuery<WalletSummary>("wallet", () => portal.get("wallet/summary"), { refetchMs: 60_000 });
  const [page, setPage] = useState(1);
  const [entryType, setEntryType] = useState<LedgerEntryType | "">("");
  const [account, setAccount] = useState<"WALLET" | "CREDIT" | "">("");
  const ledger = useQuery<Page<LedgerEntry>>(canFinance ? `ledger:${page}:${entryType}:${account}` : null, () => portal.get("ledger", { page, perPage: 20, entryType, account }));
  const topUp = useAction((amount: number) => portal.send<{ paymentUrl: string }>("POST", "wallet/topup/initiate", { amount }));
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");

  if (loading || !w) return <Centered><Spinner /></Centered>;
  const pct = Number(w.utilizationPct);

  const columns: Column<LedgerEntry>[] = [
    { key: "date", header: "Date", render: (e) => <span className="whitespace-nowrap text-neutral-600">{formatDate(e.createdAt)}</span> },
    { key: "type", header: "Type", render: (e) => <Badge label={LEDGER_TYPE_LABEL[e.entryType]} color={COLOR[e.entryType]} /> },
    { key: "desc", header: "Description", render: (e) => <span className="text-neutral-700">{e.description ?? "—"}</span> },
    { key: "acct", header: "Account", render: (e) => (e.account === "WALLET" ? "Wallet" : "Credit") },
    { key: "amt", header: "Amount", render: (e) => <span className={e.direction === "CREDIT" ? "font-medium text-green-700" : "font-medium text-neutral-900"}>{e.direction === "CREDIT" ? "+" : "−"}{formatMoney(e.amount, e.currency)}</span> },
    { key: "bal", header: "Wallet after", render: (e) => formatMoney(e.balanceAfter, e.currency) },
    { key: "used", header: "Credit used after", render: (e) => formatMoney(e.creditUsedAfter, e.currency) },
  ];

  const startTopUp = async () => {
    const r = await topUp.run(Number(amount));
    if (r) window.location.assign(r.paymentUrl);
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Wallet & credit" action={canFinance ? <Btn onClick={() => { topUp.clearError(); setOpen(true); }}>Top up wallet</Btn> : undefined} />
      {w.alert.atOrAboveThreshold && <Alert variant="warning" title="Credit limit almost reached">You&apos;ve used {pct}% of your credit line ({formatMoney(w.creditUsed, w.currency)} of {formatMoney(w.creditLimit, w.currency)}). Arrange a repayment to keep booking on credit.</Alert>}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card><p className="text-xs font-medium uppercase tracking-wide text-neutral-500">Wallet balance</p><p className="mt-1 text-2xl font-semibold text-neutral-900">{formatMoney(w.walletBalance, w.currency)}</p></Card>
        <Card><p className="text-xs font-medium uppercase tracking-wide text-neutral-500">Credit available</p><p className="mt-1 text-2xl font-semibold text-neutral-900">{w.creditEnabled ? formatMoney(w.creditAvailable, w.currency) : "—"}</p>{!w.creditEnabled && <p className="text-xs text-neutral-500">No credit line on this account</p>}</Card>
        <Card><p className="text-xs font-medium uppercase tracking-wide text-neutral-500">Credit used / limit</p><p className="mt-1 text-2xl font-semibold text-neutral-900">{formatMoney(w.creditUsed, w.currency)} <span className="text-base font-normal text-neutral-500">/ {formatMoney(w.creditLimit, w.currency)}</span></p></Card>
      </div>
      {w.creditEnabled && <Card><div className="mb-2 flex items-center justify-between text-sm"><span className="font-medium text-neutral-900">Credit utilization</span><span className="text-neutral-600">{pct}%</span></div><CreditBar pct={pct} threshold={Number(w.alert.thresholdPct)} /></Card>}

      {canFinance ? (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-neutral-900">Statement</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select aria-label="Entry type" value={entryType} placeholder="All entry types" options={(Object.keys(LEDGER_TYPE_LABEL) as LedgerEntryType[]).map((t) => ({ value: t, label: LEDGER_TYPE_LABEL[t] }))} onChange={(e) => { setEntryType(e.target.value as LedgerEntryType | ""); setPage(1); }} />
            <Select aria-label="Account" value={account} placeholder="Wallet & credit" options={[{ value: "WALLET", label: "Wallet only" }, { value: "CREDIT", label: "Credit only" }]} onChange={(e) => { setAccount(e.target.value as "WALLET" | "CREDIT" | ""); setPage(1); }} />
          </div>
          <DataTable columns={columns} rows={ledger.data?.items ?? []} loading={ledger.loading} empty="No transactions yet" />
          {ledger.data && <Pager page={ledger.data.meta.currentPage} totalPages={ledger.data.meta.totalPages} onChange={setPage} />}
        </div>
      ) : <p className="text-sm text-neutral-500">The transaction statement is available to agency admins and finance managers.</p>}

      <Modal open={open} onClose={() => setOpen(false)} title="Top up wallet" footer={<div className="flex justify-end gap-2"><Btn variant="secondary" onClick={() => setOpen(false)}>Cancel</Btn><Btn onClick={startTopUp} loading={topUp.pending} disabled={!(Number(amount) > 0)}>Continue to payment</Btn></div>}>
        <div className="space-y-3">
          {topUp.error && <Alert variant="error">{topUp.error}</Alert>}
          <Input label={`Amount (${w.currency})`} type="number" min={1} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} hint="You'll be redirected to the secure payment page. The wallet is credited as soon as the payment is confirmed." />
        </div>
      </Modal>
    </div>
  );
}

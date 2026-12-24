"use client";

import { useState } from "react";
import Link from "next/link";
import { portal, useQuery, type Page } from "../lib/api";
import { LEDGER_TYPE_LABEL, formatDate, formatMoney } from "../lib/format";
import { Alert, Badge, Btn, Centered, DataTable, PageHeader, Pager, Select, Spinner, type BadgeColor, type Column } from "./ui";
import { useCan } from "./session";
import { ProofHistory, SubmitProofModal } from "./PaymentProofs";
import { WalletStats } from "./WalletStats";
import { PaymentStatusBadge } from "./badges";
import type { B2BBooking, LedgerEntry, LedgerEntryType, WalletSummary } from "../types";

const COLOR: Record<LedgerEntryType, BadgeColor> = { WALLET_TOPUP: "green", BOOKING_DEBIT: "blue", REFUND_CREDIT: "purple", COMMISSION_CREDIT: "blue", ADJUSTMENT: "gray" };

export function WalletView() {
  const canFinance = useCan("read:portal_finance");
  const canPay = useCan("create:portal_finance");
  const { data: w, loading, reload } = useQuery<WalletSummary>("wallet", () => portal.get("wallet/summary"), { refetchMs: 60_000 });
  const [refreshKey, setRefreshKey] = useState(0);
  const [duePage, setDuePage] = useState(1);
  const dues = useQuery<Page<B2BBooking>>(`wallet-dues:${duePage}:${refreshKey}`, () => portal.get("bookings", { page: duePage, perPage: 10, kind: "BOOKING", due: "true" }));
  const [paying, setPaying] = useState<B2BBooking | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [entryType, setEntryType] = useState<LedgerEntryType | "">("");
  const ledger = useQuery<Page<LedgerEntry>>(canFinance ? `ledger:${page}:${perPage}:${entryType}` : null, () => portal.get("ledger", { page, perPage, entryType }));

  if (loading || !w) return <Centered><Spinner /></Centered>;

  const columns: Column<LedgerEntry>[] = [
    { key: "date", header: "Date", render: (e) => <span className="whitespace-nowrap text-neutral-600">{formatDate(e.createdAt)}</span> },
    { key: "type", header: "Type", render: (e) => <Badge label={LEDGER_TYPE_LABEL[e.entryType]} color={COLOR[e.entryType]} /> },
    { key: "desc", header: "Description", render: (e) => (
      <span className="text-neutral-700">
        {e.booking && <Link href={`/b2b/bookings/${e.booking.id}`} onClick={(ev) => ev.stopPropagation()} className="mr-1.5 rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs font-medium text-(--b2b-accent) hover:underline">{e.booking.reference}</Link>}
        {(e.booking ? e.description?.replace(e.booking.reference, "").trim() || LEDGER_TYPE_LABEL[e.entryType] : e.description) ?? "—"}
      </span>
    ) },
    { key: "amt", header: "Amount", render: (e) => <span className={e.direction === "CREDIT" ? "font-medium text-green-700" : "font-medium text-neutral-900"}>{e.direction === "CREDIT" ? "+" : "−"}{formatMoney(e.amount, e.currency)}</span> },
    { key: "bal", header: "Wallet after", render: (e) => formatMoney(e.balanceAfter, e.currency) },
  ];

  const dueColumns: Column<B2BBooking>[] = [
    { key: "ref", header: "Booking", render: (b) => <Link href={`/b2b/bookings/${b.id}`} className="font-mono text-sm font-medium text-(--b2b-accent) hover:underline">{b.reference}</Link> },
    { key: "pkg", header: "Package", render: (b) => <span className="text-neutral-700">{b.package?.title ?? "—"}</span> },
    { key: "dep", header: "Departure", render: (b) => <span className="whitespace-nowrap text-neutral-600">{formatDate(b.startDate)}</span> },
    { key: "net", header: "Total", render: (b) => formatMoney(b.netPayable ?? 0, b.currency ?? w.currency) },
    { key: "due", header: "Due", render: (b) => <span className="font-semibold text-neutral-900">{formatMoney(b.outstanding, b.currency ?? w.currency)}</span> },
    { key: "status", header: "Payment", render: (b) => <PaymentStatusBadge status={b.paymentStatus} /> },
    ...(canPay ? [{ key: "pay", header: "", render: (b: B2BBooking) => <Btn size="sm" variant="outline" onClick={() => setPaying(b)}>Pay this booking</Btn> }] : []),
  ];
  const hasDues = (dues.data?.items.length ?? 0) > 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Wallet" action={canFinance ? <Link href="/b2b/wallet/transfer" className="inline-flex items-center rounded-[10px] bg-(--b2b-accent) px-4 py-2 text-sm font-medium text-white shadow-(--b2b-shadow) hover:bg-(--b2b-accent-strong)">Top up wallet</Link> : undefined} />
      <WalletStats w={w} className="grid gap-4 sm:grid-cols-3" />

      {hasDues && (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-neutral-900">Bookings to pay</h2>
          <Alert variant="info">Two ways to pay: <strong>top up your wallet</strong> and the amount due is paid off automatically, soonest departure first, or <strong>pay a single booking</strong> by bank transfer with “Pay this booking”.</Alert>
          <DataTable columns={dueColumns} rows={dues.data?.items ?? []} loading={dues.loading} empty="Nothing due" />
          {dues.data && <Pager page={dues.data.meta.currentPage} totalPages={dues.data.meta.totalPages} onChange={setDuePage} />}
        </div>
      )}

      {canFinance && <ProofHistory refreshKey={refreshKey} />}

      {canFinance ? (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-neutral-900">Statement</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select aria-label="Entry type" value={entryType} placeholder="All entry types" options={(Object.keys(LEDGER_TYPE_LABEL) as LedgerEntryType[]).map((t) => ({ value: t, label: LEDGER_TYPE_LABEL[t] }))} onChange={(e) => { setEntryType(e.target.value as LedgerEntryType | ""); setPage(1); }} />
          </div>
          <DataTable columns={columns} rows={ledger.data?.items ?? []} loading={ledger.loading} empty="No transactions yet" />
          {ledger.data && <Pager page={ledger.data.meta.currentPage} totalPages={ledger.data.meta.totalPages} onChange={setPage} total={ledger.data.meta.total} perPage={perPage} onPerPageChange={(n) => { setPerPage(n); setPage(1); }} />}
        </div>
      ) : <p className="text-sm text-neutral-500">The transaction statement is available to agency admins and finance managers.</p>}

      {paying && (
        <SubmitProofModal
          open
          onClose={() => setPaying(null)}
          onDone={() => { setRefreshKey((k) => k + 1); reload(); }}
          booking={{ id: paying.id, reference: paying.reference, outstanding: paying.outstanding, currency: paying.currency }}
        />
      )}

    </div>
  );
}

"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, Landmark, ListOrdered, SlidersHorizontal, TriangleAlert, Wallet } from "lucide-react";
import { staff, useQuery, type Page } from "../lib/api";
import { LEDGER_TYPE_LABEL, formatDate, formatDateTime, formatMoney } from "../lib/format";
import { Alert, Badge, Btn, Card, Centered, DataTable, Modal, PageHeader, Pager, RowActions, SearchInput, SegmentedControl, Select, Spinner, StatCard, TableToolbar, type BadgeColor, type Column } from "../components/ui";
import { PartnerStatusBadge } from "../components/badges";
import { WalletStats } from "../components/WalletStats";
import { useCan } from "../components/session";
import { cn } from "@/lib/utils";
import type { LedgerEntry, LedgerEntryType, OpsLedgerEntry, OpsWalletRow, OpsWalletTotals, WalletSummary } from "../types";
import { Needs, qkey } from "./common";

type View = "balances" | "transactions";
type Key = "view" | "q" | "currency" | "balance" | "status" | "sort" | "type" | "direction" | "page" | "per";
type Patch = Partial<Record<Key, string | number | null>>;

const VIEWS: { value: View; label: string }[] = [
  { value: "balances", label: "Balances" },
  { value: "transactions", label: "Transactions" },
];
const SORTS = [
  { value: "balance_desc", label: "Highest balance" },
  { value: "balance_asc", label: "Lowest balance" },
  { value: "name", label: "Name A–Z" },
  { value: "recent", label: "Newest agency" },
];
const BALANCES = [
  { value: "positive", label: "Funded" },
  { value: "zero", label: "Empty" },
  { value: "negative", label: "Overdrawn" },
];
const STATUSES = [
  { value: "ACTIVE", label: "Active" },
  { value: "SUSPENDED", label: "Suspended" },
];
const DIRECTIONS = [
  { value: "CREDIT", label: "Money in" },
  { value: "DEBIT", label: "Money out" },
];
const ENTRY_TYPES = (Object.entries(LEDGER_TYPE_LABEL) as [LedgerEntryType, string][]).map(([value, label]) => ({ value, label }));
const ENTRY_COLOR: Record<LedgerEntryType, BadgeColor> = { WALLET_TOPUP: "green", REFUND_CREDIT: "green", COMMISSION_CREDIT: "green", BOOKING_DEBIT: "gray", ADJUSTMENT: "yellow" };
const PER_PAGE = [10, 25, 50];

const pick = (v: string, opts: { value: string }[]) => (opts.some((o) => o.value === v) ? v : "");

/** Filters live in the URL so a filtered view survives reloads, back navigation and sharing. */
function useUrlFilters() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const get = (k: Key) => sp.get(k) ?? "";
  const set = (patch: Patch) => {
    const next = new URLSearchParams(sp.toString());
    if (!("page" in patch)) next.delete("page");
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "" || v === undefined) next.delete(k);
      else next.set(k, String(v));
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  return { get, set };
}

/** Search box that reaches the URL (and the API) after a short pause, so typing stays smooth. */
function DebouncedSearch({ value, onCommit, placeholder }: { value: string; onCommit: (v: string) => void; placeholder: string }) {
  const [text, setText] = useState(value);
  const pushed = useRef(value);
  useEffect(() => { if (value !== pushed.current) { pushed.current = value; setText(value); } }, [value]);
  useEffect(() => {
    const next = text.trim();
    if (next === pushed.current) return;
    const t = setTimeout(() => { pushed.current = next; onCommit(next); }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return <SearchInput value={text} onChange={setText} placeholder={placeholder} className="w-full sm:w-72" />;
}

// ── money bits ────────────────────────────────────────────────────────────

function Balance({ amount, currency, className }: { amount: string; currency: string; className?: string }) {
  const n = Number(amount);
  return <span className={cn("whitespace-nowrap font-semibold tabular-nums", n < 0 ? "text-red-600" : n === 0 ? "text-neutral-400" : "text-neutral-900", className)}>{formatMoney(amount, currency)}</span>;
}

function Signed({ amount, currency, direction }: { amount: string; currency: string; direction: "DEBIT" | "CREDIT" }) {
  const credit = direction === "CREDIT";
  return <span className={cn("whitespace-nowrap font-medium tabular-nums", credit ? "text-green-700" : "text-neutral-900")}>{credit ? "+" : "−"}{formatMoney(amount, currency)}</span>;
}

function DirectionDot({ direction }: { direction: "DEBIT" | "CREDIT" }) {
  const credit = direction === "CREDIT";
  return (
    <span aria-label={credit ? "Money in" : "Money out"} className={cn("inline-flex size-7 shrink-0 items-center justify-center rounded-full", credit ? "bg-green-50 text-green-600" : "bg-neutral-100 text-neutral-500")}>
      {credit ? <ArrowDownLeft className="size-3.5" /> : <ArrowUpRight className="size-3.5" />}
    </span>
  );
}

const ago = (iso: string) => {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  const d = Math.floor(s / 86400);
  return d < 30 ? `${d}d ago` : formatDate(iso);
};

// ── page ──────────────────────────────────────────────────────────────────

export function WalletsOps() {
  return (
    <Needs perm="read:b2b_finance">
      <Suspense fallback={<Centered><Spinner /></Centered>}><Inner /></Suspense>
    </Needs>
  );
}

function Inner() {
  const url = useUrlFilters();
  const view: View = url.get("view") === "transactions" ? "transactions" : "balances";
  const totals = useQuery<OpsWalletTotals>("ops-wallet-totals", () => staff.get<OpsWalletTotals>("wallets/summary"));
  const currencies = (totals.data?.byCurrency ?? []).map((c) => ({ value: c.currency, label: c.currency }));
  const [agency, setAgency] = useState<{ id: string; legalName: string; partnerCode: string } | null>(null);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Wallets"
        subtitle="Prepaid balances held for every agency, what they still owe on bookings, and every wallet movement."
        action={<Link href="/b2b/ops/settlements" className="inline-flex items-center gap-2 rounded-[10px] border border-(--b2b-hairline) bg-white px-3 py-2 text-sm font-medium text-neutral-800 shadow-(--b2b-shadow) hover:bg-neutral-50"><Landmark className="size-4" />Settlements</Link>}
      />

      {totals.error && <Alert variant="error">{totals.error}</Alert>}
      <Totals data={totals.data} loading={totals.loading} onPick={(currency) => url.set({ currency })} />

      <div>
        <div className="mb-3">
          <SegmentedControl label="Wallet view" value={view} options={VIEWS} onChange={(v) => url.set({ view: v === "balances" ? null : v, q: null, currency: null, balance: null, status: null, sort: null, type: null, direction: null })} />
        </div>
        {view === "balances"
          ? <Balances url={url} currencies={currencies} onOpen={setAgency} />
          : <Transactions url={url} currencies={currencies} onOpen={setAgency} />}
      </div>

      {agency && <AgencyLedger agency={agency} onClose={() => setAgency(null)} />}
    </div>
  );
}

// ── totals ────────────────────────────────────────────────────────────────

/** One row of figures per settlement currency: agencies settle in one currency each and nothing is converted. */
function Totals({ data, loading, onPick }: { data?: OpsWalletTotals; loading: boolean; onPick: (currency: string) => void }) {
  if (loading && !data) {
    return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-hidden="true">{[0, 1, 2, 3].map((i) => <div key={i} className="h-[104px] animate-pulse rounded-xl border border-(--b2b-hairline) bg-neutral-50" />)}</div>;
  }
  if (!data || data.byCurrency.length === 0) return <Card className="text-sm text-neutral-500">No agency wallets yet.</Card>;
  const many = data.byCurrency.length > 1;
  return (
    <div className="space-y-4">
      {data.byCurrency.map((c) => {
        const net = Number(c.credits.amount) - Number(c.debits.amount);
        const attention = c.emptyWallets + c.negativeWallets;
        return (
          <section key={c.currency} aria-label={`${c.currency} wallets`}>
            {many && (
              <button type="button" onClick={() => onPick(c.currency)} className="mb-2 rounded-md bg-neutral-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white hover:opacity-85" title={`Show ${c.currency} wallets`}>
                {c.currency}
              </button>
            )}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label={`Held in ${c.currency} wallets`} value={<span className="tabular-nums">{formatMoney(c.totalBalance, c.currency)}</span>} icon={Wallet} tone="blue" note={`across ${c.wallets} ${c.wallets === 1 ? "agency" : "agencies"}`} />
              <StatCard label={`Money in · ${data.windowDays} days`} value={<span className="tabular-nums text-green-700">+{formatMoney(c.credits.amount, c.currency)}</span>} icon={ArrowDownLeft} tone="green" note={`${c.credits.count} ${c.credits.count === 1 ? "entry" : "entries"} · top-ups, refunds, credits`} />
              <StatCard label={`Money out · ${data.windowDays} days`} value={<span className="tabular-nums">−{formatMoney(c.debits.amount, c.currency)}</span>} icon={ArrowUpRight} tone="slate" note={<>Net <span className={cn("font-medium", net < 0 ? "text-red-600" : "text-neutral-700")}>{net < 0 ? "−" : "+"}{formatMoney(Math.abs(net), c.currency)}</span></>} />
              <StatCard label="Need attention" value={<span className="tabular-nums">{attention}</span>} icon={TriangleAlert} tone={c.negativeWallets > 0 ? "red" : attention > 0 ? "amber" : "slate"} note={`${c.emptyWallets} empty · ${c.negativeWallets} overdrawn`} />
            </div>
          </section>
        );
      })}
    </div>
  );
}

// ── balances ──────────────────────────────────────────────────────────────

type Url = ReturnType<typeof useUrlFilters>;
type Opt = { value: string; label: string };
type OpenAgency = (a: { id: string; legalName: string; partnerCode: string }) => void;

function usePaging(url: Url) {
  const page = Math.max(1, Number(url.get("page")) || 1);
  const perPage = PER_PAGE.includes(Number(url.get("per"))) ? Number(url.get("per")) : 25;
  return { page, perPage };
}

function Balances({ url, currencies, onOpen }: { url: Url; currencies: Opt[]; onOpen: OpenAgency }) {
  const canAdjust = useCan("update:b2b_finance");
  const q = url.get("q");
  const currency = pick(url.get("currency"), currencies);
  const balance = pick(url.get("balance"), BALANCES);
  const status = pick(url.get("status"), STATUSES);
  const sort = pick(url.get("sort"), SORTS) || "balance_desc";
  const { page, perPage } = usePaging(url);
  const filtered = !!(q || currency || balance || status);

  const params = Object.fromEntries(Object.entries({ page, perPage, q, currency, balance, status, sort }).filter(([, v]) => v !== ""));
  const list = useQuery<Page<OpsWalletRow>>(qkey("ops-wallets", params), () => staff.get<Page<OpsWalletRow>>("wallets", params));
  const meta = list.data?.meta;

  const columns: Column<OpsWalletRow>[] = [
    { key: "agency", header: "Agency", render: (w) => <div className="min-w-[200px]"><p className="font-medium text-neutral-900">{w.legalName}</p><p className="text-xs text-neutral-500"><span className="font-mono">{w.partnerCode}</span> · {w.country}</p></div> },
    { key: "status", header: "Status", render: (w) => <PartnerStatusBadge status={w.status} /> },
    { key: "balance", header: "Wallet balance", render: (w) => <Balance amount={w.walletBalance} currency={w.currency} /> },
    {
      key: "due", header: "Owed on bookings", render: (w) => {
        const due = Number(w.amountDue);
        if (due <= 0) return <span className="text-neutral-400">—</span>;
        const short = Number(w.walletBalance) < due;
        return <div><p className={cn("whitespace-nowrap font-medium tabular-nums", short ? "text-amber-700" : "text-neutral-800")}>{formatMoney(w.amountDue, w.currency)}</p><p className="text-xs text-neutral-500">{w.dueBookings} {w.dueBookings === 1 ? "booking" : "bookings"}{short && " · wallet short"}</p></div>;
      },
    },
    {
      key: "last", header: "Last movement", render: (w) => w.lastEntry ? (
        <div className="flex items-center gap-2.5">
          <DirectionDot direction={w.lastEntry.direction} />
          <div><p className="whitespace-nowrap text-[13px] text-neutral-700">{LEDGER_TYPE_LABEL[w.lastEntry.entryType]} <Signed amount={w.lastEntry.amount} currency={w.lastEntry.currency} direction={w.lastEntry.direction} /></p><p className="text-xs text-neutral-500" title={formatDateTime(w.lastEntry.createdAt)}>{ago(w.lastEntry.createdAt)}</p></div>
        </div>
      ) : <span className="text-xs text-neutral-400">No movements yet</span>,
    },
    {
      key: "act", header: "", render: (w) => (
        <div onClick={(e) => e.stopPropagation()}>
          <RowActions actions={[
            { label: "View ledger", icon: ListOrdered, onClick: () => onOpen(w) },
            { label: "Adjust wallet", icon: SlidersHorizontal, href: `/b2b/ops/settlements/${w.id}/adjust`, hidden: !canAdjust },
          ]} />
        </div>
      ),
    },
  ];

  return (
    <>
      <TableToolbar
        search={<DebouncedSearch value={q} onCommit={(v) => url.set({ q: v })} placeholder="Search agency, code, email…" />}
        filters={<>
          <Select aria-label="Currency" placeholder="All currencies" options={currencies} value={currency} onChange={(e) => url.set({ currency: e.target.value })} className="w-auto" />
          <Select aria-label="Balance" placeholder="Any balance" options={BALANCES} value={balance} onChange={(e) => url.set({ balance: e.target.value })} className="w-auto" />
          <Select aria-label="Status" placeholder="Any status" options={STATUSES} value={status} onChange={(e) => url.set({ status: e.target.value })} className="w-auto" />
          <Select aria-label="Sort" options={SORTS} value={sort} onChange={(e) => url.set({ sort: e.target.value === "balance_desc" ? null : e.target.value })} className="w-auto" />
          {filtered && <Btn variant="ghost" size="sm" onClick={() => url.set({ q: null, currency: null, balance: null, status: null })}>Clear filters</Btn>}
        </>}
      />
      {list.error && <div className="mb-3"><Alert variant="error">{list.error}</Alert></div>}
      <DataTable
        columns={columns}
        rows={list.data?.items ?? []}
        loading={list.loading}
        onRowClick={onOpen}
        empty={filtered ? "No wallets match these filters" : "No agency wallets yet"}
        emptyAction={filtered ? <Btn variant="secondary" size="sm" onClick={() => url.set({ q: null, currency: null, balance: null, status: null })}>Clear filters</Btn> : undefined}
      />
      {meta && <Pager page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} perPage={meta.perPage} onChange={(p) => url.set({ page: p })} onPerPageChange={(n) => url.set({ per: n })} />}
    </>
  );
}

// ── transactions ──────────────────────────────────────────────────────────

function Transactions({ url, currencies, onOpen }: { url: Url; currencies: Opt[]; onOpen: OpenAgency }) {
  const q = url.get("q");
  const currency = pick(url.get("currency"), currencies);
  const entryType = pick(url.get("type"), ENTRY_TYPES);
  const direction = pick(url.get("direction"), DIRECTIONS);
  const { page, perPage } = usePaging(url);
  const filtered = !!(q || currency || entryType || direction);
  const clear = () => url.set({ q: null, currency: null, type: null, direction: null });

  const params = Object.fromEntries(Object.entries({ page, perPage, q, currency, entryType, direction }).filter(([, v]) => v !== ""));
  const list = useQuery<Page<OpsLedgerEntry>>(qkey("ops-ledger", params), () => staff.get<Page<OpsLedgerEntry>>("ledger", params));
  const meta = list.data?.meta;

  const columns: Column<OpsLedgerEntry>[] = [
    {
      key: "agency", header: "Agency", render: (e) => (
        <div className="flex min-w-[200px] items-center gap-3">
          <DirectionDot direction={e.direction} />
          <div><p className="font-medium text-neutral-900">{e.partner.legalName}</p><p className="font-mono text-xs text-neutral-500">{e.partner.partnerCode}</p></div>
        </div>
      ),
    },
    { key: "type", header: "Type", render: (e) => <Badge label={LEDGER_TYPE_LABEL[e.entryType]} color={ENTRY_COLOR[e.entryType]} /> },
    { key: "desc", header: "Description", render: (e) => <p className="line-clamp-2 max-w-[340px] text-[13px] text-neutral-700">{e.description || <span className="text-neutral-400">—</span>}</p> },
    { key: "when", header: "Date", render: (e) => <span className="whitespace-nowrap tabular-nums text-neutral-700">{formatDateTime(e.createdAt)}</span> },
    { key: "amount", header: "Amount", render: (e) => <Signed amount={e.amount} currency={e.currency} direction={e.direction} /> },
    { key: "after", header: "Balance after", render: (e) => <Balance amount={e.balanceAfter} currency={e.currency} className="font-medium" /> },
  ];

  return (
    <>
      <TableToolbar
        search={<DebouncedSearch value={q} onCommit={(v) => url.set({ q: v })} placeholder="Search agency or description…" />}
        filters={<>
          <Select aria-label="Currency" placeholder="All currencies" options={currencies} value={currency} onChange={(e) => url.set({ currency: e.target.value })} className="w-auto" />
          <Select aria-label="Direction" placeholder="In & out" options={DIRECTIONS} value={direction} onChange={(e) => url.set({ direction: e.target.value })} className="w-auto" />
          <Select aria-label="Entry type" placeholder="All types" options={ENTRY_TYPES} value={entryType} onChange={(e) => url.set({ type: e.target.value })} className="w-auto" />
          {filtered && <Btn variant="ghost" size="sm" onClick={clear}>Clear filters</Btn>}
        </>}
      />
      {list.error && <div className="mb-3"><Alert variant="error">{list.error}</Alert></div>}
      <DataTable
        columns={columns}
        rows={list.data?.items ?? []}
        loading={list.loading}
        onRowClick={(e) => onOpen(e.partner)}
        empty={filtered ? "No transactions match these filters" : "No wallet movements yet"}
        emptyAction={filtered ? <Btn variant="secondary" size="sm" onClick={clear}>Clear filters</Btn> : undefined}
      />
      {meta && <Pager page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} perPage={meta.perPage} onChange={(p) => url.set({ page: p })} onPerPageChange={(n) => url.set({ per: n })} />}
    </>
  );
}

// ── one agency ────────────────────────────────────────────────────────────

function AgencyLedger({ agency, onClose }: { agency: { id: string; legalName: string; partnerCode: string }; onClose: () => void }) {
  const canAdjust = useCan("update:b2b_finance");
  const [page, setPage] = useState(1);
  const wallet = useQuery<WalletSummary>(`ops-wallet:${agency.id}`, () => staff.get<WalletSummary>(`partners/${agency.id}/wallet`));
  const ledger = useQuery<Page<LedgerEntry>>(`ops-wallet-ledger:${agency.id}:${page}`, () => staff.get<Page<LedgerEntry>>(`partners/${agency.id}/ledger`, { page, perPage: 10 }));
  const meta = ledger.data?.meta;

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={`Wallet · ${agency.legalName}`}
      footer={
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs text-neutral-500">{agency.partnerCode}</span>
          <div className="flex gap-2">
            {canAdjust && <Link href={`/b2b/ops/settlements/${agency.id}/adjust`} className="inline-flex items-center gap-1.5 rounded-[10px] border border-(--b2b-hairline) bg-white px-3 py-2 text-sm font-medium text-neutral-800 shadow-(--b2b-shadow) hover:bg-neutral-50"><SlidersHorizontal className="size-4" />Adjust wallet</Link>}
            <Btn variant="secondary" onClick={onClose}>Close</Btn>
          </div>
        </div>
      }
    >
      {(wallet.error || ledger.error) && <div className="mb-3"><Alert variant="error">{wallet.error ?? ledger.error}</Alert></div>}
      {wallet.data ? <WalletStats w={wallet.data} /> : !wallet.error && <Centered><Spinner /></Centered>}

      <h3 className="mb-2 mt-6 text-sm font-semibold text-neutral-900">Ledger</h3>
      <ul className="divide-y divide-(--b2b-hairline) rounded-xl border border-(--b2b-hairline)">
        {ledger.loading && !ledger.data && Array.from({ length: 4 }, (_, i) => <li key={i} className="px-4 py-3"><div className="h-4 animate-pulse rounded bg-neutral-100" /></li>)}
        {ledger.data?.items.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <DirectionDot direction={e.direction} />
              <div className="min-w-0">
                <p className="text-sm text-neutral-800">{LEDGER_TYPE_LABEL[e.entryType]}{e.booking && <span className="ml-1.5 font-mono text-xs text-neutral-500">{e.booking.reference}</span>}</p>
                <p className="truncate text-xs text-neutral-500">{formatDateTime(e.createdAt)}{e.description && ` · ${e.description}`}</p>
              </div>
            </div>
            <div className="text-right">
              <Signed amount={e.amount} currency={e.currency} direction={e.direction} />
              <p className="text-xs tabular-nums text-neutral-400">→ {formatMoney(e.balanceAfter, e.currency)}</p>
            </div>
          </li>
        ))}
        {ledger.data && ledger.data.items.length === 0 && <li className="px-4 py-8 text-center text-sm text-neutral-500">No wallet movements yet.</li>}
      </ul>
      {meta && <Pager page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} perPage={meta.perPage} onChange={setPage} />}
    </Modal>
  );
}

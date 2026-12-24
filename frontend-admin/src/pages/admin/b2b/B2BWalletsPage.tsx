import { useEffect, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronRight, Receipt, RefreshCw, SearchX, Users, WalletMinimal } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Alert } from "@/components/ui/Alert";
import { SearchInput } from "@/components/table/SearchInput";
import { AdminButton, AdminCanvas, AdminCard, TablePager, UnderlineTabs } from "@/components/b2b/admin-kit";
import { TH_CLASS, adminButtonClass } from "@/components/b2b/admin-kit-styles";
import { AgencyMark, PartnerStatusBadge } from "@/components/b2b/b2b-ui";
import { LEDGER_TYPE_LABEL, formatMoney } from "@/components/b2b/b2b-helpers";
import { BalanceAmount, DirectionIcon, EntryTypePill, FilterSelect, SignedAmount, WalletTotalsCards } from "@/components/b2b/wallet-console";
import { useAdminLedger, useAdminWalletTotals, useAdminWallets } from "@/hooks/queries/useB2B";
import { getErrorMessage } from "@/lib/apiError";
import { formatDate, timeAgo } from "@/lib/formatDate";
import { queryKeys } from "@/lib/queryKeys";
import { cn } from "@/utils";
import { PATHS } from "@/constants/PATHS";
import { COMPANY_INFO } from "@/constants";
import type { WalletBalanceFilter, WalletSort } from "@/services/b2b.service";
import type { B2BPartnerStatus, LedgerEntryType } from "@/types/b2b";

const PER_PAGE = 20;

type View = "balances" | "transactions";
const VIEWS: { value: View; label: string }[] = [
  { value: "balances", label: "Balances" },
  { value: "transactions", label: "Transactions" },
];

const SORTS: { value: WalletSort; label: string }[] = [
  { value: "balance_desc", label: "Highest balance" },
  { value: "balance_asc", label: "Lowest balance" },
  { value: "name", label: "Name A–Z" },
  { value: "recent", label: "Newest agency" },
];
const BALANCES: { value: WalletBalanceFilter; label: string }[] = [
  { value: "positive", label: "Funded" },
  { value: "zero", label: "Empty" },
  { value: "negative", label: "Overdrawn" },
];
const STATUSES: { value: B2BPartnerStatus; label: string }[] = [
  { value: "ACTIVE", label: "Active" },
  { value: "SUSPENDED", label: "Suspended" },
];
const ENTRY_TYPES = Object.entries(LEDGER_TYPE_LABEL) as [LedgerEntryType, string][];

const oneOf = <T extends string>(value: string | null, options: readonly { value: T }[]): T | undefined =>
  options.find((o) => o.value === value)?.value;

const financeHref = (partnerId: string) => `${PATHS.B2B_PARTNER_DETAIL(partnerId)}?tab=finance`;

// ── Shared table chrome ──────────────────────────────────────────────────────

interface Column { key: string; label: string; align?: "right"; className?: string }

function TableHead({ columns }: { columns: Column[] }) {
  return (
    <thead className="border-b border-slate-200 bg-slate-50/80">
      <tr>
        {columns.map((c) => (
          <th key={c.key} scope="col" className={cn(TH_CLASS, c.align === "right" && "text-right", c.className)}>
            {c.label || <span className="sr-only">Open</span>}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function SkeletonRows({ columns, rows = 8 }: { columns: Column[]; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <tr key={i} aria-hidden>
          {columns.map((c, j) => (
            <td key={c.key} className="px-4 py-3.5">
              {j === 0 ? (
                <div className="flex items-center gap-3"><div className="h-8 w-8 animate-pulse rounded-lg bg-slate-100" /><div className="space-y-1.5"><div className="h-3.5 w-36 animate-pulse rounded bg-slate-100" /><div className="h-3 w-20 animate-pulse rounded bg-slate-100" /></div></div>
              ) : c.label ? (
                <div className={cn("h-3.5 w-20 animate-pulse rounded bg-slate-100", c.align === "right" && "ml-auto")} />
              ) : null}
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

function EmptyRow({ colSpan, icon, title, body, action }: { colSpan: number; icon: ReactNode; title: string; body: ReactNode; action?: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-16">
        <div className="mx-auto flex max-w-sm flex-col items-center text-center">
          <span className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">{icon}</span>
          <p className="text-sm font-medium text-slate-900">{title}</p>
          <p className="mt-1 text-[13px] text-slate-500">{body}</p>
          {action && <div className="mt-4">{action}</div>}
        </div>
      </td>
    </tr>
  );
}

const searchClass = "h-9 border-slate-200 bg-white text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-slate-400 focus:ring-4 focus:ring-slate-900/5";

// ── Page ─────────────────────────────────────────────────────────────────────

/** Every agency's wallet in one place: totals per currency, balances, and the combined ledger. Read-only. */
export default function B2BWalletsPage() {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const view: View = params.get("view") === "transactions" ? "transactions" : "balances";
  const totals = useAdminWalletTotals();
  const currencies = totals.data?.data.byCurrency.map((c) => c.currency) ?? [];

  const update = (patch: Record<string, string | number | undefined>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v === undefined || v === "" || (k === "page" && v === 1) ? next.delete(k) : next.set(k, String(v))));
    setParams(next, { replace: true });
  };

  useEffect(() => { document.title = `B2B Wallets | ${COMPANY_INFO.name} Admin`; }, []);

  const refreshing = qc.isFetching({ queryKey: ["b2b"] }) > 0;
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: queryKeys.b2b.adminWalletTotals });
    void qc.invalidateQueries({ queryKey: ["b2b", "admin-wallets"] });
    void qc.invalidateQueries({ queryKey: ["b2b", "admin-ledger"] });
  };

  return (
    <AdminCanvas>
      <header className="mb-6 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">B2B Wallets</h1>
          <p className="mt-1 max-w-4xl text-pretty text-sm text-slate-500">
            Prepaid balances held for each agency, what they still owe on bookings, and every wallet movement. Read-only here; open an agency to see its full ledger.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link to={PATHS.B2B_PARTNERS} className={adminButtonClass("ghost", "md")}>
            <Users className="h-4 w-4" />Partners
          </Link>
          <AdminButton variant="secondary" onClick={refresh} disabled={refreshing} aria-label="Refresh" title="Refresh">
            <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
            <span className="hidden sm:inline">Refresh</span>
          </AdminButton>
        </div>
      </header>

      {totals.isError && <div className="mb-4"><Alert variant="error" message={getErrorMessage(totals.error)} /></div>}

      <section aria-label="Wallet totals" className="mb-6">
        <WalletTotalsCards
          totals={totals.data?.data}
          isLoading={totals.isLoading}
          onPickCurrency={(currency) => update({ currency, page: 1 })}
        />
      </section>

      <AdminCard className="overflow-hidden">
        <div className="border-b border-slate-200 px-4">
          <UnderlineTabs label="Wallet views" tabs={VIEWS} value={view} onChange={(v) => setParams(v === "balances" ? {} : { view: v }, { replace: true })} />
        </div>
        {view === "balances"
          ? <BalancesView params={params} update={update} currencies={currencies} />
          : <TransactionsView params={params} update={update} currencies={currencies} />}
      </AdminCard>
    </AdminCanvas>
  );
}

interface ViewProps {
  params: URLSearchParams;
  update: (patch: Record<string, string | number | undefined>) => void;
  currencies: string[];
}

// ── Balances ─────────────────────────────────────────────────────────────────

const BALANCE_COLUMNS: Column[] = [
  { key: "agency", label: "Agency", className: "min-w-[260px]" },
  { key: "status", label: "Status" },
  { key: "balance", label: "Wallet balance", align: "right" },
  { key: "due", label: "Owed on bookings", align: "right" },
  { key: "last", label: "Last movement" },
  { key: "go", label: "", className: "w-10" },
];

function BalancesView({ params, update, currencies }: ViewProps) {
  const navigate = useNavigate();
  const q = params.get("q") ?? "";
  const status = oneOf(params.get("status"), STATUSES);
  const balance = oneOf(params.get("balance"), BALANCES);
  const sort = oneOf(params.get("sort"), SORTS) ?? "balance_desc";
  const currency = currencies.includes(params.get("currency") ?? "") ? (params.get("currency") as string) : undefined;
  const page = Math.max(1, Number(params.get("page")) || 1);
  const filtered = !!(q || status || balance || currency);

  const { data, isLoading, isError, error, isFetching } = useAdminWallets({ page, perPage: PER_PAGE, q: q || undefined, status, balance, currency, sort });
  const items = data?.data.items ?? [];
  const meta = data?.data.meta;
  const clear = () => update({ q: undefined, status: undefined, balance: undefined, currency: undefined, page: 1 });

  return (
    <>
      <div className="flex flex-col gap-2 border-b border-slate-200 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect label="Currency" value={currency ?? ""} onChange={(e) => update({ currency: e.target.value, page: 1 })}>
            <option value="">All currencies</option>
            {currencies.map((c) => <option key={c} value={c}>{c}</option>)}
          </FilterSelect>
          <FilterSelect label="Balance" value={balance ?? ""} onChange={(e) => update({ balance: e.target.value, page: 1 })}>
            <option value="">Any balance</option>
            {BALANCES.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
          </FilterSelect>
          <FilterSelect label="Status" value={status ?? ""} onChange={(e) => update({ status: e.target.value, page: 1 })}>
            <option value="">Any status</option>
            {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </FilterSelect>
          <FilterSelect label="Sort" value={sort} onChange={(e) => update({ sort: e.target.value === "balance_desc" ? undefined : e.target.value, page: 1 })}>
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </FilterSelect>
          {filtered && <AdminButton variant="ghost" size="sm" onClick={clear}>Clear</AdminButton>}
        </div>
        <div className="w-full lg:w-72">
          <SearchInput value={q} onChange={(v) => update({ q: v, page: 1 })} placeholder="Search agency, code, email…" inputClassName={searchClass} />
        </div>
      </div>

      {isError && <div className="border-b border-slate-200 p-4"><Alert variant="error" message={getErrorMessage(error)} /></div>}

      <div className="overflow-x-auto">
        <table className={cn("w-full min-w-[900px] text-left text-sm transition-opacity", isFetching && !isLoading && "opacity-60")} aria-busy={isFetching || undefined}>
          <TableHead columns={BALANCE_COLUMNS} />
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <SkeletonRows columns={BALANCE_COLUMNS} />
            ) : items.length === 0 ? (
              <EmptyRow
                colSpan={BALANCE_COLUMNS.length}
                icon={filtered ? <SearchX className="h-5 w-5" /> : <WalletMinimal className="h-5 w-5" />}
                title={filtered ? "No wallets match these filters" : "No agency wallets yet"}
                body={filtered ? "Try another filter, or clear them to see every agency." : "Each agency gets a wallet when it is created."}
                action={filtered ? <AdminButton variant="secondary" size="sm" onClick={clear}>Clear filters</AdminButton> : undefined}
              />
            ) : (
              items.map((w) => {
                const href = financeHref(w.id);
                const due = Number(w.amountDue);
                const short = due > 0 && Number(w.walletBalance) < due;
                return (
                  <tr key={w.id} onClick={() => navigate(href)} className="group cursor-pointer transition-colors hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <AgencyMark name={w.legalName} size="sm" />
                        <div className="min-w-0">
                          <Link to={href} onClick={(e) => e.stopPropagation()} className="block max-w-[300px] truncate font-medium text-slate-900 outline-none hover:underline focus-visible:underline focus-visible:decoration-2">
                            {w.legalName}
                          </Link>
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                            <span className="font-mono">{w.partnerCode}</span>
                            <span aria-hidden className="text-slate-300">·</span>
                            <span>{w.country}</span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3"><PartnerStatusBadge status={w.status} /></td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <BalanceAmount amount={w.walletBalance} currency={w.currency} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {due > 0 ? (
                        <>
                          <p className={cn("font-medium tabular-nums", short ? "text-amber-700" : "text-slate-700")}>{formatMoney(w.amountDue, w.currency)}</p>
                          <p className="mt-0.5 text-xs text-slate-500">{w.dueBookings} {w.dueBookings === 1 ? "booking" : "bookings"}{short && " · short"}</p>
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {w.lastEntry ? (
                        <div className="flex items-center gap-2.5">
                          <DirectionIcon direction={w.lastEntry.direction} />
                          <div className="min-w-0">
                            <p className="text-[13px] text-slate-700">
                              {LEDGER_TYPE_LABEL[w.lastEntry.entryType]}{" "}
                              <SignedAmount amount={w.lastEntry.amount} currency={w.lastEntry.currency} direction={w.lastEntry.direction} className="text-[13px]" />
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500" title={new Date(w.lastEntry.createdAt).toLocaleString()}>{timeAgo(w.lastEntry.createdAt)}</p>
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">No movements yet</span>
                      )}
                    </td>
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
        <TablePager page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} perPage={meta.perPage} noun={["wallet", "wallets"]} onPageChange={(p) => update({ page: p })} disabled={isFetching} />
      )}
    </>
  );
}

// ── Transactions ─────────────────────────────────────────────────────────────

const LEDGER_COLUMNS: Column[] = [
  { key: "agency", label: "Agency", className: "min-w-[240px]" },
  { key: "type", label: "Type" },
  { key: "description", label: "Description", className: "min-w-[220px]" },
  { key: "when", label: "Date" },
  { key: "amount", label: "Amount", align: "right" },
  { key: "after", label: "Balance after", align: "right" },
];

function TransactionsView({ params, update, currencies }: ViewProps) {
  const q = params.get("q") ?? "";
  const entryType = ENTRY_TYPES.some(([t]) => t === params.get("type")) ? (params.get("type") as LedgerEntryType) : undefined;
  const direction = params.get("direction") === "CREDIT" || params.get("direction") === "DEBIT" ? (params.get("direction") as "CREDIT" | "DEBIT") : undefined;
  const currency = currencies.includes(params.get("currency") ?? "") ? (params.get("currency") as string) : undefined;
  const page = Math.max(1, Number(params.get("page")) || 1);
  const filtered = !!(q || entryType || direction || currency);

  const { data, isLoading, isError, error, isFetching } = useAdminLedger({ page, perPage: PER_PAGE, q: q || undefined, entryType, direction, currency });
  const items = data?.data.items ?? [];
  const meta = data?.data.meta;
  const clear = () => update({ q: undefined, type: undefined, direction: undefined, currency: undefined, page: 1 });

  return (
    <>
      <div className="flex flex-col gap-2 border-b border-slate-200 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect label="Currency" value={currency ?? ""} onChange={(e) => update({ currency: e.target.value, page: 1 })}>
            <option value="">All currencies</option>
            {currencies.map((c) => <option key={c} value={c}>{c}</option>)}
          </FilterSelect>
          <FilterSelect label="Direction" value={direction ?? ""} onChange={(e) => update({ direction: e.target.value, page: 1 })}>
            <option value="">In &amp; out</option>
            <option value="CREDIT">Money in</option>
            <option value="DEBIT">Money out</option>
          </FilterSelect>
          <FilterSelect label="Entry type" value={entryType ?? ""} onChange={(e) => update({ type: e.target.value, page: 1 })}>
            <option value="">All types</option>
            {ENTRY_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </FilterSelect>
          {filtered && <AdminButton variant="ghost" size="sm" onClick={clear}>Clear</AdminButton>}
        </div>
        <div className="w-full lg:w-72">
          <SearchInput value={q} onChange={(v) => update({ q: v, page: 1 })} placeholder="Search agency or description…" inputClassName={searchClass} />
        </div>
      </div>

      {isError && <div className="border-b border-slate-200 p-4"><Alert variant="error" message={getErrorMessage(error)} /></div>}

      <div className="overflow-x-auto">
        <table className={cn("w-full min-w-[960px] text-left text-sm transition-opacity", isFetching && !isLoading && "opacity-60")} aria-busy={isFetching || undefined}>
          <TableHead columns={LEDGER_COLUMNS} />
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <SkeletonRows columns={LEDGER_COLUMNS} />
            ) : items.length === 0 ? (
              <EmptyRow
                colSpan={LEDGER_COLUMNS.length}
                icon={filtered ? <SearchX className="h-5 w-5" /> : <Receipt className="h-5 w-5" />}
                title={filtered ? "No transactions match these filters" : "No wallet movements yet"}
                body={filtered ? "Try another filter, or clear them to see every movement." : "Top-ups, booking payments, refunds and adjustments appear here as they happen."}
                action={filtered ? <AdminButton variant="secondary" size="sm" onClick={clear}>Clear filters</AdminButton> : undefined}
              />
            ) : (
              items.map((e) => (
                <tr key={e.id} className="transition-colors hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <DirectionIcon direction={e.direction} />
                      <div className="min-w-0">
                        <Link to={financeHref(e.partner.id)} className="block max-w-[260px] truncate font-medium text-slate-900 outline-none hover:underline focus-visible:underline focus-visible:decoration-2">
                          {e.partner.legalName}
                        </Link>
                        <p className="mt-0.5 font-mono text-xs text-slate-500">{e.partner.partnerCode}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3"><EntryTypePill type={e.entryType} /></td>
                  <td className="px-4 py-3">
                    <p className="line-clamp-2 max-w-[340px] text-[13px] text-slate-700">{e.description || <span className="text-slate-400">—</span>}</p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <p className="tabular-nums text-slate-700">{formatDate(e.createdAt)}</p>
                    <p className="mt-0.5 text-xs tabular-nums text-slate-500">{new Date(e.createdAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</p>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <SignedAmount amount={e.amount} currency={e.currency} direction={e.direction} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <BalanceAmount amount={e.balanceAfter} currency={e.currency} className="font-medium" />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {meta && meta.total > 0 && (
        <TablePager page={meta.currentPage} totalPages={meta.totalPages} total={meta.total} perPage={meta.perPage} noun={["transaction", "transactions"]} onPageChange={(p) => update({ page: p })} disabled={isFetching} />
      )}
    </>
  );
}

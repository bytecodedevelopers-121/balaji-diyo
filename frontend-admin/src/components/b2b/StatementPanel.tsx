import { useState } from "react";
import { Link } from "react-router-dom";
import { Printer, ReceiptText, ScrollText } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { AdminButton, AdminCard } from "@/components/b2b/admin-kit";
import { AdminTable, type DataColumn } from "@/components/b2b/data-table";
import { FilterSelect } from "@/components/b2b/filter-select";
import { ProofReview } from "@/components/b2b/ProofReview";
import { ExportButton, LoadingBlock, MoneyCard, PeriodPicker, ProofStatusPill, linkClass } from "@/components/b2b/ops-ui";
import { PROOF_STATUS_LABEL, daysAgo, formatDay, formatMoney, formatTotals, isoDay, oneOf, periodProblem } from "@/components/b2b/b2b-helpers";
import { methodLabel } from "@/components/b2b/booking-money";
import { usePartnerStatement } from "@/hooks/queries/useB2BOps";
import { usePermission } from "@/hooks/usePermission";
import { useUrlFilters } from "@/hooks/useUrlFilters";
import { getErrorMessage } from "@/lib/apiError";
import { printStatement } from "@/lib/b2bDocuments";
import { toast } from "@/lib/toast";
import { b2bFinanceOps } from "@/services/b2b-ops.service";
import { PATHS } from "@/constants/PATHS";
import { cn } from "@/utils";
import type { AccountStatement, ProofStatus, StatementAccount, StatementEntry, StatementReceipt } from "@/types/b2b";

const PER_PAGE = 50;
const COMPANY = "Balaji Diyo";
const STATUSES: ProofStatus[] = ["PENDING", "APPROVED", "REJECTED"];

/** One agency's account for a period: every charge and credit with a running balance, and every receipt it sent. */
export function StatementPanel({ partner }: { partner: { id: string; partnerCode: string } }) {
  const url = useUrlFilters();
  const from = url.getDay("from", daysAgo(30));
  const to = url.getDay("to", isoDay(new Date()));
  const problem = periodProblem(from, to);
  const { data, error, isLoading, isFetching, refetch } = usePartnerStatement(partner.id, { from, to }, !problem);
  const print = () => {
    try { if (data) printStatement(data, COMPANY); } catch (e) { toast.error(getErrorMessage(e, "The statement could not be opened.")); }
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PeriodPicker from={from} to={to} onChange={url.set} />
        <div className="flex flex-wrap gap-2">
          <AdminButton variant="secondary" size="sm" disabled={!!problem || !data || isFetching} onClick={print}><Printer className="h-4 w-4" />Print / save as PDF</AdminButton>
          <ExportButton url={b2bFinanceOps.statementExportUrl(partner.id)} params={{ from, to }} filename={`statement-${partner.partnerCode}-${from}_${to}.csv`} label="Download CSV" disabled={!!problem} />
        </div>
      </div>
      {problem ? <Alert variant="warning" message={problem} />
        : error ? <div className="space-y-3"><Alert variant="error" message={getErrorMessage(error)} /><AdminButton variant="secondary" size="sm" onClick={() => void refetch()}>Try again</AdminButton></div>
        : isLoading || !data ? <LoadingBlock label="Loading statement" />
        : <div className={cn("space-y-6 transition-opacity", isFetching && "opacity-60")}><Statement s={data} period={`${from}:${to}`} /></div>}
    </div>
  );
}

function Statement({ s, period }: { s: AccountStatement; period: string }) {
  return (
    <>
      <p className="text-sm text-slate-500">
        {formatDay(s.period.from)} to {formatDay(s.period.to)} (UTC). Owed today, all dates: <span className="font-medium text-slate-900">{formatTotals([{ currency: s.currency, amount: s.due.amount }, ...s.due.other])}</span>
      </p>
      {s.accounts.map((a) => <Account key={`${a.currency}:${period}`} a={a} from={s.period.from} />)}
      <Receipts key={period} rows={s.receipts} />
    </>
  );
}

/** One page of rows already in memory. */
function usePaged<T>(rows: T[]) {
  const [wanted, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const page = Math.min(wanted, totalPages);
  return { page, setPage, rows: rows.slice((page - 1) * PER_PAGE, page * PER_PAGE), meta: totalPages > 1 ? { currentPage: page, totalPages, total: rows.length, perPage: PER_PAGE, hasNextPage: page < totalPages, hasPreviousPage: page > 1 } : undefined };
}

function Account({ a, from }: { a: StatementAccount; from: string }) {
  const canSeeBooking = usePermission("read:b2b_booking");
  const paged = usePaged(a.entries);
  const m = (v: string) => formatMoney(v, a.currency);
  const side = (v: string) => (Number(v) ? <span className="tabular-nums text-slate-900">{m(v)}</span> : null);
  const columns: DataColumn<StatementEntry>[] = [
    { key: "date", label: "Date", render: (e) => <span className="whitespace-nowrap tabular-nums text-slate-700">{formatDay(e.date)}</span> },
    { key: "details", label: "Details", className: "min-w-[240px]", render: (e) => <span className="text-slate-900">{e.details}</span> },
    { key: "ref", label: "Reference", render: (e) => (
      <>
        {canSeeBooking ? <Link to={PATHS.B2B_BOOKING_DETAIL(e.bookingId)} className={linkClass}>{e.bookingRef}</Link> : e.bookingRef}
        {e.receiptNo && <p className="mt-0.5 font-mono text-xs text-slate-500">{e.receiptNo}</p>}
      </>
    ) },
    { key: "charge", label: "Due balance", align: "right", render: (e) => side(e.charge) },
    { key: "credit", label: "Amount received", align: "right", render: (e) => side(e.credit) },
    { key: "balance", label: "Balance", align: "right", render: (e) => <span className="font-medium tabular-nums text-slate-900">{m(e.balance)}</span> },
  ];
  return (
    <section aria-label={`Account in ${a.currency}`} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MoneyCard label="Opening balance" value={m(a.opening)} note={`Owed before ${formatDay(from)}`} />
        <MoneyCard label="Bookings charged" value={m(a.charged)} note="Approved in this period" />
        <MoneyCard label="Adjustments" value={m(a.adjustments)} note="Price changes and cancellations" />
        <MoneyCard label="Payments received" value={m(a.received)} note="Verified in this period" />
        <MoneyCard label="Closing balance" value={m(a.closing)} tone={Number(a.closing) > 0 ? "amber" : undefined} note="Owed at the end of the period" />
      </div>
      {(Number(a.creditHeld) > 0 || Number(a.retained) > 0) && (
        <p className="text-sm text-slate-600">
          {Number(a.creditHeld) > 0 && <>Credit held: <strong>{m(a.creditHeld)}</strong> paid above the price after a price cut; not deducted from other bookings. </>}
          {Number(a.retained) > 0 && <>Payments retained on cancelled bookings: <strong>{m(a.retained)}</strong>.</>}
        </p>
      )}
      <AdminCard className="overflow-hidden">
        <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-900">Account activity ({a.currency})</h2>
        <AdminTable label={`Account activity ${a.currency}`} columns={columns} rows={paged.rows} isLoading={false}
          empty={{ icon: <ScrollText className="h-5 w-5" />, title: "No activity in this period", body: "Approved bookings, payments and cancellations appear here." }}
          meta={paged.meta} noun={["entry", "entries"]} onPageChange={paged.setPage} />
      </AdminCard>
    </section>
  );
}

function Receipts({ rows }: { rows: StatementReceipt[] }) {
  const url = useUrlFilters();
  const [open, setOpen] = useState<string | null>(null);
  const canSeeBooking = usePermission("read:b2b_booking");
  const status = oneOf(url.get("receipts"), STATUSES);
  const paged = usePaged(status ? rows.filter((r) => r.status === status) : rows);
  const count = (s: ProofStatus) => rows.filter((r) => r.status === s).length;
  const columns: DataColumn<StatementReceipt>[] = [
    { key: "sent", label: "Submitted", render: (r) => <span className="whitespace-nowrap tabular-nums text-slate-700">{formatDay(r.createdAt)}</span> },
    { key: "ref", label: "Payment", render: (r) => <><p className="font-mono text-[13px] text-slate-900">{r.referenceNo}</p><p className="mt-0.5 text-xs text-slate-500">{methodLabel(r.method)}</p></> },
    { key: "for", label: "Pays for", render: (r) => (canSeeBooking ? <Link to={PATHS.B2B_BOOKING_DETAIL(r.bookingId)} className={linkClass}>{r.bookingRef}</Link> : r.bookingRef) },
    { key: "amount", label: "Sent", align: "right", render: (r) => <span className="tabular-nums text-slate-900">{formatMoney(r.amount, r.currency)}</span> },
    { key: "verified", label: "Verified", align: "right", render: (r) => r.receivedAmount && <><p className="tabular-nums text-slate-900">{formatMoney(r.receivedAmount, r.currency)}</p>{r.receiptNo && <p className="mt-0.5 font-mono text-xs text-slate-500">{r.receiptNo}</p>}</> },
    { key: "status", label: "Status", render: (r) => <><ProofStatusPill status={r.status} />{r.reviewNote && <p className="mt-1 max-w-[260px] text-xs text-slate-600">{r.reviewNote}</p>}</> },
    { key: "by", label: "Reviewed", render: (r) => r.reviewedAt && <><p className="whitespace-nowrap tabular-nums text-slate-700">{formatDay(r.reviewedAt)}</p>{r.reviewedBy && <p className="mt-0.5 text-xs text-slate-500">{r.reviewedBy}</p>}</> },
    { key: "open", label: "", align: "right", render: (r) => <AdminButton size="sm" variant="secondary" onClick={() => setOpen(r.id)} aria-label={`Open ${r.referenceNo}`}>Open</AdminButton> },
  ];
  return (
    <AdminCard className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Payment receipts</h2>
          <p className="mt-0.5 text-xs text-slate-500">Sent or reviewed in this period. Only verified ones change the balance.</p>
        </div>
        <FilterSelect label="Status" value={status ?? "all"} onChange={(e) => { paged.setPage(1); url.set({ receipts: e.target.value === "all" ? null : e.target.value }); }}>
          <option value="all">All ({rows.length})</option>
          {STATUSES.map((s) => <option key={s} value={s}>{PROOF_STATUS_LABEL[s]} ({count(s)})</option>)}
        </FilterSelect>
      </div>
      <AdminTable label="Payment receipts" columns={columns} rows={paged.rows} isLoading={false}
        empty={{ icon: <ReceiptText className="h-5 w-5" />, title: "No receipts in this period", body: "Transfer receipts the agency sends appear here." }}
        onClearFilters={status ? () => url.set({ receipts: null }) : undefined} onRowClick={(r) => setOpen(r.id)}
        meta={paged.meta} noun={["receipt", "receipts"]} onPageChange={paged.setPage} />
      {open && <ProofReview id={open} onClose={() => setOpen(null)} />}
    </AdminCard>
  );
}

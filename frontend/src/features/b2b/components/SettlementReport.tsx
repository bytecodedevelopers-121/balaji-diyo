import { useState, type ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { COMPANY } from "../lib/company";
import { PROOF_STATUS, formatDate, formatMoney, formatTotals } from "../lib/format";
import { Badge, Card, Select } from "./ui";
import { PAYMENT_METHODS, type AccountStatement, type ProofStatus, type StatementAccount, type StatementReceipt } from "../types";

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return <Card className="print:p-2 print:shadow-none"><p className="text-xs font-medium uppercase tracking-wide text-neutral-500">{label}</p><p className="mt-1 text-xl font-semibold text-neutral-900 print:text-sm">{value}</p>{hint && <p className="mt-0.5 text-xs text-neutral-500 print:hidden">{hint}</p>}</Card>;
}

function Table({ head, right, empty, children }: { head: string[]; right: string[]; empty?: string; children: ReactNode }) {
  return (
    <div className="overflow-x-auto print:overflow-visible">
      <table className="w-full min-w-[720px] text-left text-sm print:min-w-0 print:text-xs">
        <thead><tr className="border-b border-neutral-200 text-xs text-neutral-500">{head.map((h) => <th key={h} scope="col" className={cn("px-2 py-2 font-medium", right.includes(h) && "text-right")}>{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-neutral-100">
          {children}
          {empty && <tr><td colSpan={head.length} className="px-2 py-8 text-center text-neutral-500">{empty}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

const Cell = ({ children, money }: { children?: ReactNode; money?: boolean }) => <td className={cn("px-2 py-2 align-top text-neutral-800", money && "whitespace-nowrap text-right tabular-nums")}>{children}</td>;
const BookingLink = ({ id, label }: { id: string; label: string }) => <Link href={`/b2b/bookings/${id}`} className="font-medium text-neutral-900 hover:underline">{label}</Link>;

function Account({ a, from }: { a: StatementAccount; from: string }) {
  const m = (v: string) => formatMoney(v, a.currency);
  const side = (v: string) => (Number(v) ? m(v) : "");
  return (
    <section aria-label={`Account in ${a.currency}`} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 print:grid-cols-5 print:gap-2">
        <Stat label="Opening balance" value={m(a.opening)} hint={`Owed before ${formatDate(from)}`} />
        <Stat label="Bookings charged" value={m(a.charged)} hint="Approved in this period" />
        <Stat label="Adjustments" value={m(a.adjustments)} hint="Price changes and cancellations" />
        <Stat label="Payments received" value={m(a.received)} hint="Verified in this period" />
        <Stat label="Closing balance" value={m(a.closing)} hint="Owed at the end of the period" />
      </div>
      {(Number(a.creditHeld) > 0 || Number(a.retained) > 0) && (
        <p className="text-sm text-neutral-600">
          {Number(a.creditHeld) > 0 && <>Credit held: <strong>{m(a.creditHeld)}</strong> paid above the price after a price cut; not deducted from other bookings. </>}
          {Number(a.retained) > 0 && <>Payments retained on cancelled bookings: <strong>{m(a.retained)}</strong>.</>}
        </p>
      )}
      <Card className="print:border-0 print:p-0 print:shadow-none">
        <h2 className="mb-3 font-semibold text-neutral-900">Account activity ({a.currency})</h2>
        <Table head={["Date", "Details", "Reference", "Due balance", "Amount received", "Balance"]} right={["Due balance", "Amount received", "Balance"]} empty={a.entries.length ? undefined : "No activity in this period."}>
          <tr><Cell>{formatDate(from)}</Cell><Cell>Opening balance</Cell><Cell /><Cell /><Cell /><Cell money>{m(a.opening)}</Cell></tr>
          {a.entries.map((e) => (
            <tr key={e.id}>
              <Cell><span className="whitespace-nowrap">{formatDate(e.date)}</span></Cell><Cell>{e.details}</Cell>
              <Cell><BookingLink id={e.bookingId} label={e.bookingRef} />{e.receiptNo && <p className="font-mono text-xs text-neutral-500">{e.receiptNo}</p>}</Cell>
              <Cell money>{side(e.charge)}</Cell><Cell money>{side(e.credit)}</Cell><Cell money><span className="font-medium">{m(e.balance)}</span></Cell>
            </tr>
          ))}
        </Table>
      </Card>
    </section>
  );
}

const STATUSES = Object.keys(PROOF_STATUS) as ProofStatus[];

function Receipts({ rows }: { rows: StatementReceipt[] }) {
  const [status, setStatus] = useState("");
  const shown = status ? rows.filter((r) => r.status === status) : rows;
  return (
    <Card className="print:border-0 print:p-0 print:shadow-none">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="font-semibold text-neutral-900">Payment receipts</h2><p className="text-xs text-neutral-500">Sent or reviewed in this period. Only verified ones change the balance.</p>{status && <p className="hidden text-xs font-medium print:block">Showing only: {PROOF_STATUS[status as ProofStatus].label} ({shown.length} of {rows.length})</p>}</div>
        <div className="w-56 print:hidden">
          <Select aria-label="Receipt status" value={status} onChange={(e) => setStatus(e.target.value)}
            options={[{ value: "", label: `All (${rows.length})` }, ...STATUSES.map((s) => ({ value: s, label: `${PROOF_STATUS[s].label} (${rows.filter((r) => r.status === s).length})` }))]} />
        </div>
      </div>
      <Table head={["Submitted", "Payment", "Booking", "Sent", "Verified", "Status"]} right={["Sent", "Verified"]} empty={shown.length ? undefined : status ? "No receipts with this status." : "No receipts in this period."}>
        {shown.map((r) => (
          <tr key={r.id}>
            <Cell><span className="whitespace-nowrap">{formatDate(r.createdAt)}</span></Cell>
            <Cell><p className="font-mono text-xs">{r.referenceNo}</p><p className="text-xs text-neutral-500">{PAYMENT_METHODS.find((x) => x.value === r.method)?.label ?? r.method}</p></Cell>
            <Cell><BookingLink id={r.bookingId} label={r.bookingRef} /></Cell>
            <Cell money>{formatMoney(r.amount, r.currency)}</Cell>
            <Cell money>{r.receivedAmount && formatMoney(r.receivedAmount, r.currency)}{r.receiptNo && <p className="font-mono text-xs text-neutral-500">{r.receiptNo}</p>}</Cell>
            <Cell><Badge label={PROOF_STATUS[r.status].label} color={PROOF_STATUS[r.status].color} />{r.reviewNote && <p className="mt-1 text-xs text-neutral-600">{r.reviewNote}</p>}</Cell>
          </tr>
        ))}
      </Table>
    </Card>
  );
}

/** The agency's own account statement, the same figures staff see. */
export function SettlementReport({ s }: { s: AccountStatement }) {
  return (
    <div className="space-y-6">
      <header className="hidden border-b border-neutral-200 pb-3 print:block">
        <p className="text-xl font-bold text-neutral-900">{COMPANY.name}</p>
        <p className="font-semibold">Account statement</p>
        <p className="text-sm">{s.partner.legalName} ({s.partner.partnerCode})</p>
        <p className="text-sm text-neutral-600">Generated {formatDate(s.generatedAt)}</p>
      </header>
      <p className="text-sm text-neutral-600">{formatDate(s.period.from)} to {formatDate(s.period.to)} (UTC). Owed today, all dates: <strong className="text-neutral-900">{formatTotals([{ currency: s.currency, amount: s.due.amount }, ...s.due.other])}</strong></p>
      {s.accounts.map((a) => <Account key={a.currency} a={a} from={s.period.from} />)}
      <Receipts rows={s.receipts} />
    </div>
  );
}

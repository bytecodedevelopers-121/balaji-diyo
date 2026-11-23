"use client";

import { useParams, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { portal, useQuery } from "../lib/api";
import { COMPANY } from "../lib/company";
import { formatDate, formatMoney } from "../lib/format";
import { Alert, Btn, Centered, Spinner } from "./ui";
import { TRAVELLER_DOC_LABELS, type AnyB2BBooking, type B2BBooking, type MyPartner } from "../types";

type Kind = "confirmation" | "invoice" | "voucher" | "receipt";
const TITLES: Record<Kind, string> = { confirmation: "Booking confirmation", invoice: "Invoice", voucher: "Travel voucher", receipt: "Payment receipt" };

function Sheet({ children }: { children: ReactNode }) {
  return <article className="mx-auto max-w-3xl rounded-xl border border-neutral-200 bg-white p-8 shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">{children}</article>;
}

function Letterhead({ name, lines }: { name: string; lines: (string | null | undefined)[] }) {
  return (
    <header className="mb-6 border-b border-neutral-200 pb-4">
      <p className="text-xl font-bold text-neutral-900">{name}</p>
      {lines.filter(Boolean).map((l) => <p key={l} className="text-sm text-neutral-600">{l}</p>)}
    </header>
  );
}

const Field = ({ label, value }: { label: string; value: ReactNode }) => <div className="flex justify-between gap-4 border-b border-neutral-100 py-1.5 text-sm"><dt className="text-neutral-600">{label}</dt><dd className="text-right font-medium text-neutral-900">{value}</dd></div>;

function Pilgrims({ b }: { b: B2BBooking }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-500">Pilgrims</h2>
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b border-neutral-200 text-xs uppercase text-neutral-500"><th className="py-1.5">#</th><th>Name</th><th>Nationality</th></tr></thead>
        <tbody>{b.travellers.map((t, i) => <tr key={t.id} className="border-b border-neutral-100"><td className="py-1.5">{i + 1}</td><td>{t.fullName}{t.isLead ? " (lead)" : ""}</td><td>{t.nationality}</td></tr>)}</tbody>
      </table>
    </section>
  );
}

const tripRows = (b: B2BBooking) => (
  <dl>
    <Field label="Booking reference" value={<span className="font-mono">{b.reference}</span>} />
    <Field label="Trip" value={b.package?.title ?? "—"} />
    <Field label="Departure" value={formatDate(b.startDate)} />
    <Field label="Return" value={formatDate(b.endDate)} />
    <Field label="Travellers" value={b.numberOfTraveller} />
  </dl>
);

/** Client-facing: the agent's letterhead, the client price only — never the net rate or commission. */
function Confirmation({ b, p }: { b: B2BBooking; p: MyPartner }) {
  return (
    <Sheet>
      <Letterhead name={p.tradeName ?? p.legalName} lines={[p.address, [p.city, p.country].filter(Boolean).join(", "), p.phone, p.email]} />
      <h1 className="mb-4 text-lg font-semibold text-neutral-900">Booking confirmation</h1>
      {tripRows(b)}
      <Pilgrims b={b} />
      <section className="mt-6"><Field label="Total price" value={<span className="text-base">{formatMoney(b.totalPrice)}</span>} /></section>
      <p className="mt-8 text-xs text-neutral-500">Operated by {COMPANY.name}{COMPANY.email ? ` · ${COMPANY.email}` : ""}. Please carry valid identification and your passport on the trip. This confirmation is not a travel voucher.</p>
    </Sheet>
  );
}

/** Company → agency: what the agency owes at its net price, what it has paid, and the balance. */
function Invoice({ b, p }: { b: B2BBooking; p: MyPartner }) {
  const list = Number(b.totalPrice) - Number(b.agentMarkup ?? 0);
  const paid = (b.payments ?? []).filter((x) => x.direction === "IN");
  return (
    <Sheet>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 pb-4">
        <div><p className="text-xl font-bold text-neutral-900">{COMPANY.name}</p><p className="text-sm text-neutral-600">{COMPANY.address}</p><p className="text-sm text-neutral-600">{COMPANY.email}</p></div>
        <div className="text-right"><p className="text-lg font-semibold">Invoice</p><p className="font-mono text-sm">INV-{b.reference}</p><p className="text-sm text-neutral-600">{formatDate(b.createdAt)}</p></div>
      </div>
      <div className="mb-4 text-sm"><p className="text-xs uppercase tracking-wide text-neutral-500">Bill to</p><p className="font-medium text-neutral-900">{p.legalName}</p><p className="text-neutral-600">{[p.address, p.city, p.country].filter(Boolean).join(", ")}</p>{p.taxOrRegNumber && <p className="text-neutral-600">Tax / reg. no. {p.taxOrRegNumber}</p>}</div>
      {tripRows(b)}
      <section className="mt-6">
        <dl>
          <Field label="Package price (list)" value={formatMoney(list)} />
          <Field label="Less agency commission" value={`− ${formatMoney(b.commissionAmount ?? 0)}`} />
          <Field label="Net payable" value={<span className="text-base">{formatMoney(b.netPayable ?? 0)}</span>} />
        </dl>
      </section>
      <section className="mt-6">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-500">Payments received</h2>
        {paid.length === 0 ? <p className="text-sm text-neutral-500">None yet.</p> : (
          <table className="w-full text-left text-sm"><tbody>
            {(b.payments ?? []).map((x) => <tr key={x.id} className="border-b border-neutral-100"><td className="py-1.5">{formatDate(x.createdAt)}</td><td className="font-mono text-xs">{x.receiptNo}</td><td>{x.source === "MANUAL" ? "Bank transfer" : x.source === "WALLET" ? "Wallet" : "Credit line"}{x.direction === "OUT" ? " (refund)" : ""}</td><td className="text-right">{x.direction === "OUT" ? "−" : ""}{formatMoney(x.amount, x.currency)}</td></tr>)}
          </tbody></table>
        )}
        <dl className="mt-2"><Field label="Total paid" value={formatMoney(b.amountPaid)} /><Field label="Balance due" value={<span className="text-base">{formatMoney(b.outstanding)}</span>} />{b.balanceDueAt && Number(b.outstanding) > 0 && <Field label="Due by" value={formatDate(b.balanceDueAt)} />}</dl>
      </section>
      <p className={`mt-6 inline-block rounded border-2 px-3 py-1 text-sm font-bold uppercase tracking-wide ${b.paymentStatus === "PAID" ? "border-green-600 text-green-700" : "border-amber-500 text-amber-700"}`}>{b.paymentStatus === "PAID" ? "Paid in full" : b.overdue ? "Overdue" : "Payment pending"}</p>
    </Sheet>
  );
}

function Receipt({ b, p, receiptNo }: { b: B2BBooking; p: MyPartner; receiptNo: string | null }) {
  const rows = [...(b.payments ?? [])];
  const pay = rows.find((x) => x.receiptNo === receiptNo || x.id === receiptNo);
  if (!pay) return <Alert variant="error">Receipt not found.</Alert>;
  const upTo = rows.filter((x) => x.createdAt <= pay.createdAt);
  const paidThen = upTo.reduce((s, x) => s + (x.direction === "IN" ? Number(x.amount) : -Number(x.amount)), 0);
  return (
    <Sheet>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 pb-4">
        <div><p className="text-xl font-bold text-neutral-900">{COMPANY.name}</p><p className="text-sm text-neutral-600">{COMPANY.email}</p></div>
        <div className="text-right"><p className="text-lg font-semibold">{pay.direction === "OUT" ? "Refund note" : "Payment receipt"}</p><p className="font-mono text-sm">{pay.receiptNo}</p><p className="text-sm text-neutral-600">{formatDate(pay.createdAt)}</p></div>
      </div>
      <dl>
        <Field label={pay.direction === "OUT" ? "Returned to" : "Received from"} value={p.legalName} />
        <Field label="Booking" value={<span className="font-mono">{b.reference}</span>} />
        <Field label="Trip" value={`${b.package?.title ?? "—"} · ${formatDate(b.startDate)}`} />
        <Field label="Method" value={pay.source === "MANUAL" ? "Bank transfer (verified)" : pay.source === "WALLET" ? "Wallet" : "Credit line"} />
        <Field label={pay.direction === "OUT" ? "Amount refunded to wallet" : "Amount received"} value={<span className="text-base">{formatMoney(pay.amount, pay.currency)}</span>} />
        <Field label="Total paid on this booking after this payment" value={formatMoney(paidThen)} />
        <Field label="Booking total" value={formatMoney(b.netPayable ?? 0)} />
        <Field label="Balance after this payment" value={formatMoney(Math.max(0, Number(b.netPayable ?? 0) - paidThen))} />
      </dl>
      <p className="mt-8 text-xs text-neutral-500">Computer-generated receipt; no signature required.</p>
    </Sheet>
  );
}

/** Client-facing final voucher; only issued once the booking is paid in full. */
function Voucher({ b, p }: { b: B2BBooking; p: MyPartner }) {
  const ok = b.paymentStatus === "PAID" && (b.b2bStatus === "CONFIRMED" || b.b2bStatus === "COMPLETED");
  if (!ok) return <Alert variant="warning" title="Voucher not available yet">The travel voucher is issued once the booking is confirmed and paid in full.</Alert>;
  return (
    <Sheet>
      <Letterhead name={p.tradeName ?? p.legalName} lines={[p.phone, p.email]} />
      <h1 className="mb-1 text-lg font-semibold text-neutral-900">Travel voucher</h1>
      <p className="mb-4 text-sm text-neutral-600">Present this voucher to the tour operator.</p>
      {tripRows(b)}
      <Pilgrims b={b} />
      {b.travellers.some((t) => (t.documents?.length ?? 0) > 0) && (
        <p className="mt-4 text-xs text-neutral-500">Documents on file: {[...new Set(b.travellers.flatMap((t) => (t.documents ?? []).map((d) => TRAVELLER_DOC_LABELS[d.docType])))].join(", ")}.</p>
      )}
      <section className="mt-6 rounded-lg border border-neutral-200 p-4 text-sm">
        <p className="font-semibold text-neutral-900">Operator</p>
        <p>{COMPANY.name}{COMPANY.email ? ` · ${COMPANY.email}` : ""}{COMPANY.phone ? ` · ${COMPANY.phone}` : ""}</p>
        {COMPANY.emergency && <p className="mt-1 text-neutral-600">24-hour contact on the trip: {COMPANY.emergency}</p>}
      </section>
    </Sheet>
  );
}

export function DocumentView() {
  const { id, kind } = useParams<{ id: string; kind: Kind }>();
  const receipt = useSearchParams().get("payment");
  const booking = useQuery<AnyB2BBooking>(`doc-booking:${id}`, () => portal.get(`bookings/${id}`));
  const partner = useQuery<MyPartner>("doc-partner", () => portal.get("partner/me"));
  if (!(kind in TITLES)) return <Alert variant="error">Unknown document.</Alert>;
  if (booking.loading || partner.loading) return <Centered><Spinner /></Centered>;
  const b = booking.data; const p = partner.data;
  if (booking.error || partner.error || !b || !p) return <Alert variant="error">{booking.error ?? partner.error ?? "Could not load the document."}</Alert>;
  if (b.kind !== "BOOKING") return <Alert variant="warning">Documents are available for departure bookings.</Alert>;
  if (kind === "confirmation" && !["CONFIRMED", "COMPLETED"].includes(b.b2bStatus)) return <Alert variant="warning" title="Not confirmed yet">The confirmation is available once the booking is confirmed.</Alert>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <h1 className="text-xl font-bold text-neutral-900">{TITLES[kind]} · {b.reference}</h1>
        <Btn onClick={() => window.print()}>Print / save as PDF</Btn>
      </div>
      {kind === "confirmation" && <Confirmation b={b} p={p} />}
      {kind === "invoice" && <Invoice b={b} p={p} />}
      {kind === "voucher" && <Voucher b={b} p={p} />}
      {kind === "receipt" && <Receipt b={b} p={p} receiptNo={receipt} />}
    </div>
  );
}

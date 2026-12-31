import { PROOF_STATUS_LABEL, bookingCurrency, formatDay } from "@/components/b2b/b2b-helpers";
import { methodLabel } from "@/components/b2b/booking-money";
import type { AccountStatement, B2BBooking } from "@/types/b2b";
import { formatDate } from "@/lib/formatDate";

const esc = (v: unknown): string => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
const money = (v: string | number, cur = "USD"): string => new Intl.NumberFormat("en-US", { style: "currency", currency: cur }).format(Number(v));

const CSS = `body{font:14px/1.5 system-ui,sans-serif;color:#111;margin:32px auto;max-width:760px;padding:0 16px}h1{font-size:20px;margin:0}table{width:100%;border-collapse:collapse;margin:8px 0}
td,th{padding:6px 4px;border-bottom:1px solid #e5e5e5;text-align:left}td.r,th.r{text-align:right}.muted{color:#666}.row{display:flex;justify-content:space-between;gap:16px;border-bottom:1px solid #eee;padding:5px 0}
.head{display:flex;justify-content:space-between;border-bottom:2px solid #111;padding-bottom:12px;margin-bottom:16px}.tag{display:inline-block;border:2px solid;padding:2px 10px;font-weight:700;text-transform:uppercase;margin-top:12px}@media print{button{display:none}}`;

const row = (l: string, v: string) => `<div class="row"><span class="muted">${esc(l)}</span><strong>${esc(v)}</strong></div>`;

function open(title: string, body: string): void {
  const w = window.open("", "_blank");
  if (!w) throw new Error("Allow pop-ups to print this document.");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>${body}<p><button onclick="window.print()">Print / save as PDF</button></p></body></html>`);
  w.document.close();
}

/** Staff copy of the agency invoice (net price, payments, balance). Everything is escaped; nothing is fetched. */
export function printInvoice(b: B2BBooking, company: string): void {
  const partner = b.b2bPartner?.legalName ?? "";
  const pays = (b.payments ?? []).map((p) => `<tr><td>${esc(formatDate(p.createdAt))}</td><td>${esc(p.receiptNo)}</td><td class="r">${esc(money(p.amount, p.currency))}</td></tr>`).join("");
  open(`Invoice ${b.reference}`, `
    <div class="head"><div><h1>${esc(company)}</h1></div><div style="text-align:right"><h1>Invoice</h1><div>INV-${esc(b.reference)}</div><div class="muted">${esc(formatDate(b.createdAt))}</div></div></div>
    <p class="muted" style="margin:0">Bill to</p><p style="margin:0 0 12px"><strong>${esc(partner)}</strong></p>
    ${row("Booking", b.reference)}${row("Trip", b.package?.title ?? "—")}${row("Departure", formatDate(b.startDate))}${row("Travellers", String(b.numberOfTraveller))}
    <p></p>${row("Net payable", money(b.netPayable ?? 0, bookingCurrency(b)))}
    <h3>Payments</h3><table><tbody>${pays || '<tr><td class="muted">None yet</td></tr>'}</tbody></table>
    ${row("Total paid", money(b.amountPaid, bookingCurrency(b)))}${row("Balance due", money(b.outstanding, bookingCurrency(b)))}
    <div class="tag">${b.paymentStatus === "PAID" ? "Paid in full" : "Payment pending"}</div>`);
}

export function printReceipt(b: B2BBooking, receiptNo: string, company: string): void {
  const p = (b.payments ?? []).find((x) => x.receiptNo === receiptNo);
  if (!p) throw new Error("Receipt not found");
  open(`Receipt ${p.receiptNo}`, `
    <div class="head"><div><h1>${esc(company)}</h1></div><div style="text-align:right"><h1>Payment receipt</h1><div>${esc(p.receiptNo)}</div><div class="muted">${esc(formatDate(p.createdAt))}</div></div></div>
    ${row("Received from", b.b2bPartner?.legalName ?? "")}${row("Booking", b.reference)}
    ${row("Amount received", money(p.amount, p.currency))}${row("Booking total", money(b.netPayable ?? 0, bookingCurrency(b)))}
    <p class="muted">Computer-generated receipt; no signature required.</p>`);
}

/** The whole statement on paper: every line of every currency, then every receipt. */
export function printStatement(s: AccountStatement, company: string): void {
  const side = (v: string, cur: string) => (Number(v) ? money(v, cur) : "");
  const accounts = s.accounts.map((a) => `
    <h3>Account activity (${esc(a.currency)})</h3>
    ${row("Opening balance", money(a.opening, a.currency))}${row("Bookings charged", money(a.charged, a.currency))}${row("Adjustments", money(a.adjustments, a.currency))}${row("Payments received", money(a.received, a.currency))}${row("Closing balance", money(a.closing, a.currency))}
    ${Number(a.creditHeld) ? row("Credit held (not deducted)", money(a.creditHeld, a.currency)) : ""}${Number(a.retained) ? row("Payments retained on cancelled bookings", money(a.retained, a.currency)) : ""}
    <table><thead><tr><th>Date</th><th>Details</th><th>Reference</th><th class="r">Due balance</th><th class="r">Amount received</th><th class="r">Balance</th></tr></thead><tbody>
    <tr><td>${esc(formatDay(s.period.from))}</td><td>Opening balance</td><td></td><td></td><td></td><td class="r">${esc(money(a.opening, a.currency))}</td></tr>
    ${a.entries.map((e) => `<tr><td>${esc(formatDay(e.date))}</td><td>${esc(e.details)}</td><td>${esc([e.bookingRef, e.receiptNo].filter(Boolean).join(" / "))}</td><td class="r">${esc(side(e.charge, a.currency))}</td><td class="r">${esc(side(e.credit, a.currency))}</td><td class="r">${esc(money(e.balance, a.currency))}</td></tr>`).join("")}
    </tbody></table>`).join("");
  const receipts = s.receipts.map((r) => `<tr><td>${esc(formatDay(r.createdAt))}</td><td>${esc(methodLabel(r.method))}<br><span class="muted">${esc(r.referenceNo)}</span></td><td>${esc(r.bookingRef)}</td><td class="r">${esc(money(r.amount, r.currency))}</td><td class="r">${r.receivedAmount ? esc(money(r.receivedAmount, r.currency)) : ""}</td><td>${esc(PROOF_STATUS_LABEL[r.status])}${r.reviewNote ? `<br><span class="muted">${esc(r.reviewNote)}</span>` : ""}</td></tr>`).join("");
  open(`Statement ${s.partner.partnerCode}`, `
    <div class="head"><div><h1>${esc(company)}</h1></div><div style="text-align:right"><h1>Account statement</h1><div>${esc(formatDay(s.period.from))} to ${esc(formatDay(s.period.to))}</div><div class="muted">Generated ${esc(formatDay(s.generatedAt))}</div></div></div>
    <p style="margin:0 0 12px"><strong>${esc(s.partner.legalName)}</strong><br><span class="muted">${esc(s.partner.partnerCode)}</span></p>
    ${accounts}
    <h3>Payment receipts</h3><p class="muted">Pending and rejected receipts do not change the balance.</p>
    <table><thead><tr><th>Submitted</th><th>Payment</th><th>Booking</th><th class="r">Sent</th><th class="r">Verified</th><th>Status</th></tr></thead><tbody>${receipts || '<tr><td class="muted" colspan="6">None in this period</td></tr>'}</tbody></table>
    <p class="muted">Dates are in UTC.</p>`);
}

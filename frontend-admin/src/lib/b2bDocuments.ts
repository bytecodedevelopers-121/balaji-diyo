import type { B2BBooking } from "@/types/b2b";
import { formatDate } from "@/lib/formatDate";

const esc = (v: unknown): string => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
const money = (v: string | number, cur = "USD"): string => new Intl.NumberFormat("en-US", { style: "currency", currency: cur }).format(Number(v));
const SOURCE: Record<string, string> = { WALLET: "Wallet", CREDIT: "Credit line", MANUAL: "Bank transfer" };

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
  const pays = (b.payments ?? []).map((p) => `<tr><td>${esc(formatDate(p.createdAt))}</td><td>${esc(p.receiptNo)}</td><td>${esc(SOURCE[p.source] ?? p.source)}${p.direction === "OUT" ? " (refund)" : ""}</td><td class="r">${p.direction === "OUT" ? "−" : ""}${esc(money(p.amount, p.currency))}</td></tr>`).join("");
  open(`Invoice ${b.reference}`, `
    <div class="head"><div><h1>${esc(company)}</h1></div><div style="text-align:right"><h1>Invoice</h1><div>INV-${esc(b.reference)}</div><div class="muted">${esc(formatDate(b.createdAt))}</div></div></div>
    <p class="muted" style="margin:0">Bill to</p><p style="margin:0 0 12px"><strong>${esc(partner)}</strong></p>
    ${row("Booking", b.reference)}${row("Trip", b.package?.title ?? "—")}${row("Departure", formatDate(b.startDate))}${row("Travellers", String(b.numberOfTraveller))}
    <p></p>${row("Net payable", money(b.netPayable ?? 0))}
    <h3>Payments</h3><table><tbody>${pays || '<tr><td class="muted">None yet</td></tr>'}</tbody></table>
    ${row("Total paid", money(b.amountPaid))}${row("Balance due", money(b.outstanding))}
    <div class="tag">${b.paymentStatus === "PAID" ? "Paid in full" : b.overdue ? "Overdue" : "Payment pending"}</div>`);
}

export function printReceipt(b: B2BBooking, receiptNo: string, company: string): void {
  const p = (b.payments ?? []).find((x) => x.receiptNo === receiptNo);
  if (!p) throw new Error("Receipt not found");
  open(`Receipt ${p.receiptNo}`, `
    <div class="head"><div><h1>${esc(company)}</h1></div><div style="text-align:right"><h1>${p.direction === "OUT" ? "Refund note" : "Payment receipt"}</h1><div>${esc(p.receiptNo)}</div><div class="muted">${esc(formatDate(p.createdAt))}</div></div></div>
    ${row(p.direction === "OUT" ? "Returned to" : "Received from", b.b2bPartner?.legalName ?? "")}${row("Booking", b.reference)}${row("Method", SOURCE[p.source] ?? p.source)}
    ${row(p.direction === "OUT" ? "Amount refunded to wallet" : "Amount received", money(p.amount, p.currency))}${row("Booking total", money(b.netPayable ?? 0))}
    <p class="muted">Computer-generated receipt; no signature required.</p>`);
}

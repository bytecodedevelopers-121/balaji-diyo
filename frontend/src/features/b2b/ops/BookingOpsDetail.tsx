"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Ban, Building2, Check, FileText, MessageSquareWarning, Printer, X } from "lucide-react";
import { staff, useQuery, errorMessage } from "../lib/api";
import { formatDate, formatDateTime, formatMoney, LEDGER_TYPE_LABEL } from "../lib/format";
import { Alert, Badge, Btn, Card, Centered, Panel, Spinner } from "../components/ui";
import { BookingStatusBadge, PaymentStatusBadge } from "../components/badges";
import { useCan } from "../components/session";
import { TRAVELLER_DOC_LABELS, type AnyB2BBooking, type B2BBooking } from "../types";
import { ApproveDialog, AmendmentDialog, CancelDialog, ChangesDialog, RejectDialog, bookingRef } from "./bookingDialogs";
import { Needs } from "./common";

type Action = "approve" | "changes" | "reject" | "amendment" | "cancel" | null;

export function BookingOpsDetail() {
  return <Needs perm="read:b2b_booking"><Inner /></Needs>;
}

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div><dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">{label}</dt><dd className="mt-0.5 text-sm text-neutral-900">{children ?? "—"}</dd></div>
);
const Line = ({ k, children, strong }: { k: string; children: ReactNode; strong?: boolean }) => (
  <div className={`flex items-baseline justify-between gap-4 py-1.5 text-sm ${strong ? "font-semibold text-neutral-900" : "text-neutral-600"}`}><dt>{k}</dt><dd className="text-right tabular-nums text-neutral-900">{children}</dd></div>
);
function Stat({ label, value, sub, tone = "default" }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "default" | "red" | "green" }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${tone === "red" ? "text-red-600" : tone === "green" ? "text-green-700" : "text-neutral-900"}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-neutral-500">{sub}</p>}
    </Card>
  );
}

function Inner() {
  const { id } = useParams<{ id: string }>();
  const canAct = useCan("update:b2b_booking");
  const q = useQuery<AnyB2BBooking>(`ops-booking:${id}`, () => staff.get<AnyB2BBooking>(`bookings/${id}`));
  const [action, setAction] = useState<Action>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const b = q.data;

  if (q.error && !b) return <div className="space-y-4"><Link href="/b2b/ops/bookings" className="text-sm text-neutral-500 hover:text-neutral-800">← Back to bookings</Link><Alert variant="error">{q.error}</Alert></div>;
  if (!b) return <Centered><Spinner /></Centered>;

  const isBooking = b.kind === "BOOKING";
  const full = isBooking ? (b as B2BBooking) : null;
  const pending = b.b2bStatus === "PENDING_APPROVAL";
  const amending = isBooking && b.b2bStatus === "AMENDMENT_REQUESTED";
  const canCancel = isBooking && (b.b2bStatus === "CONFIRMED" || amending);
  const canReject = pending || b.b2bStatus === "CHANGES_REQUESTED";
  const paidPct = full && Number(full.netPayable) > 0 ? Math.min(100, Math.round((Number(full.amountPaid) / Number(full.netPayable)) * 100)) : 0;
  const done = () => { setAction(null); q.reload(); };
  const openDoc = (path: string) => staff.openFile(path).catch((e) => setFileError(errorMessage(e)));
  const pendingAmendment = full?.amendments.find((a) => a.status === "PENDING");

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-neutral-500 print:hidden">
        <Link href="/b2b/ops/bookings" className="hover:text-neutral-800">Bookings</Link><span className="text-neutral-300">/</span><span className="text-neutral-700">{bookingRef(b)}</span>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-semibold tracking-tight text-neutral-900">{bookingRef(b)}</h1>
            <BookingStatusBadge status={b.b2bStatus} />
            {full && <PaymentStatusBadge status={full.paymentStatus} />}
            {!isBooking && <Badge label="Custom request" color="indigo" />}
          </div>
          <p className="mt-1.5 text-sm text-neutral-500">
            {b.package?.title ?? "—"} · {formatDate(b.startDate)} · Created {formatDateTime(b.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Btn variant="outline" size="sm" onClick={() => window.print()}><Printer className="size-4" aria-hidden="true" />Print</Btn>
          {canAct && canCancel && <Btn variant="outline" size="sm" onClick={() => setAction("cancel")}><Ban className="size-4" aria-hidden="true" />Cancel booking</Btn>}
          {canAct && canReject && <Btn variant="outline" size="sm" onClick={() => setAction("reject")}><X className="size-4" aria-hidden="true" />Reject</Btn>}
          {canAct && pending && isBooking && <Btn variant="outline" size="sm" onClick={() => setAction("changes")}><MessageSquareWarning className="size-4" aria-hidden="true" />Request changes</Btn>}
          {canAct && pending && <Btn size="sm" onClick={() => setAction("approve")}><Check className="size-4" aria-hidden="true" />Approve</Btn>}
          {canAct && amending && <Btn size="sm" onClick={() => setAction("amendment")}>Review amendment</Btn>}
        </div>
      </div>

      {fileError && <Alert variant="error" onClose={() => setFileError(null)}>{fileError}</Alert>}
      {b.b2bStatusReason && <Alert variant="info" title="Status note">{b.b2bStatusReason}</Alert>}
      {pendingAmendment && !amending && <Alert variant="warning">An amendment request is pending on this booking.</Alert>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Net payable" value={b.netPayable ? formatMoney(b.netPayable) : "To be agreed"} sub={full ? `Client price ${formatMoney(full.totalPrice)}` : undefined} />
        {full ? (
          <>
            <Stat label="Paid" value={formatMoney(full.amountPaid)} sub={`${paidPct}% of net payable`} tone={paidPct >= 100 ? "green" : "default"} />
            <Stat label="Outstanding" value={formatMoney(full.outstanding)} tone={Number(full.outstanding) > 0 ? "red" : "default"} />
          </>
        ) : (
          <>
            <Stat label="Funding" value={(b as { fundingMethod: string | null }).fundingMethod ?? "—"} />
            <Stat label="Payment" value="—" sub="Charged on approval" />
          </>
        )}
        <Stat label="Travellers" value={b.numberOfTraveller} sub={full?.docsReady ? `${full.docsReady.ready} of ${full.docsReady.total} documents ready` : undefined} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-6">
          <Panel title="Trip">
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Package">{b.package?.title}</Field>
              <Field label="Departure">{formatDate(b.startDate)}</Field>
              <Field label="Return">{b.endDate ? formatDate(b.endDate) : "—"}</Field>
              <Field label="Travellers">{b.numberOfTraveller}</Field>
              {full && <Field label="Lead contact">{full.fullName}<span className="block text-xs text-neutral-500">{full.email}</span></Field>}
              {full?.pickupDetails && <Field label="Pickup">{full.pickupDetails}</Field>}
              {!isBooking && (b as { specialRequirement: string | null }).specialRequirement && <Field label="Special requirements">{(b as { specialRequirement: string | null }).specialRequirement}</Field>}
            </dl>
          </Panel>

          <Panel title={`Travellers (${b.travellers.length})`} description={full?.docsReady ? `${full.docsReady.ready} of ${full.docsReady.total} travellers have every required document` : undefined}>
            <ul className="grid gap-3 lg:grid-cols-2">
              {b.travellers.map((t) => (
                <li key={t.id} className="rounded-xl border border-(--b2b-hairline) p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-neutral-900">{t.fullName}</p>
                      <p className="truncate text-xs text-neutral-500">{t.email}{t.mobileNumber ? ` · ${t.mobileNumber}` : ""}</p>
                    </div>
                    {t.isLead && <Badge label="Lead" color="blue" />}
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                    <div><dt className="text-neutral-500">Nationality</dt><dd className="text-neutral-800">{t.nationality}</dd></div>
                    <div><dt className="text-neutral-500">Passport</dt><dd className="text-neutral-800">{t.passportNo ?? "—"}{t.passportExpiry ? ` · exp ${formatDate(t.passportExpiry)}` : ""}</dd></div>
                    {t.dateOfBirth && <div><dt className="text-neutral-500">Date of birth</dt><dd className="text-neutral-800">{formatDate(t.dateOfBirth)}</dd></div>}
                    {t.emergencyContact && <div><dt className="text-neutral-500">Emergency contact</dt><dd className="text-neutral-800">{t.emergencyContact}</dd></div>}
                    {t.dietary && <div className="col-span-2"><dt className="text-neutral-500">Dietary</dt><dd className="text-neutral-800">{t.dietary}</dd></div>}
                  </dl>
                  {isBooking && (
                    <div className="mt-2.5 border-t border-neutral-100 pt-2.5">
                      {(t.issues ?? []).map((i) => <p key={i.code} className={`mb-1 text-xs ${i.severity === "blocker" ? "text-red-600" : "text-amber-700"}`}>{i.message}</p>)}
                      <div className="flex flex-wrap gap-1.5 text-xs">
                        {(t.requiredDocs ?? []).map((type) => {
                          const d = t.documents?.find((x) => x.docType === type);
                          return d
                            ? <button key={type} type="button" className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-green-800 hover:underline" onClick={() => openDoc(`bookings/${b.id}/travellers/${t.id}/documents/${d.id}/file`)}><FileText className="size-3" aria-hidden="true" />{TRAVELLER_DOC_LABELS[type]}</button>
                            : <span key={type} className="rounded-full bg-neutral-100 px-2 py-0.5 text-neutral-600">{TRAVELLER_DOC_LABELS[type]} — missing</span>;
                        })}
                        {(t.requiredDocs ?? []).length === 0 && <span className="text-neutral-500">No documents required</span>}
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Panel>

          {full && full.amendments.length > 0 && (
            <Panel title="Amendments">
              <ul className="divide-y divide-neutral-100">
                {full.amendments.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0 text-sm">
                      <p className="text-neutral-900">{a.reason ?? "No reason given"}</p>
                      <p className="mt-0.5 text-xs text-neutral-500">
                        {[a.payload.paxCount !== undefined && `Travellers → ${a.payload.paxCount}`, a.payload.departureId && "Different departure", a.payload.travellers && "New traveller details"].filter(Boolean).join(" · ") || "—"}
                        {" · "}{formatDateTime(a.createdAt)}
                      </p>
                      {a.resolutionNote && <p className="mt-1 text-xs text-neutral-600">Staff note: {a.resolutionNote}</p>}
                    </div>
                    <div className="text-right text-xs">
                      <Badge label={a.status.toLowerCase()} color={a.status === "APPROVED" ? "green" : a.status === "REJECTED" ? "red" : "yellow"} />
                      {a.priceDelta && Number(a.priceDelta) !== 0 && <p className="mt-1 tabular-nums text-neutral-600">{Number(a.priceDelta) > 0 ? "+" : "−"}{formatMoney(Math.abs(Number(a.priceDelta)))}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {full?.ledger && full.ledger.length > 0 && (
            <Panel title="Ledger" description="Wallet and credit movements for this booking">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-neutral-100 text-left text-xs uppercase tracking-wide text-neutral-500"><th className="pb-2 font-medium">When</th><th className="pb-2 font-medium">Entry</th><th className="pb-2 font-medium">Account</th><th className="pb-2 text-right font-medium">Amount</th></tr></thead>
                  <tbody className="divide-y divide-neutral-50">
                    {full.ledger.map((e) => (
                      <tr key={e.id}>
                        <td className="py-2 pr-3 text-neutral-500">{formatDateTime(e.createdAt)}</td>
                        <td className="py-2 pr-3 text-neutral-900">{LEDGER_TYPE_LABEL[e.entryType]}{e.description && <span className="block text-xs text-neutral-500">{e.description}</span>}</td>
                        <td className="py-2 pr-3"><Badge label={e.account.toLowerCase()} /></td>
                        <td className={`py-2 text-right tabular-nums ${e.direction === "CREDIT" ? "text-green-700" : "text-neutral-900"}`}>{e.direction === "CREDIT" ? "+" : "−"}{formatMoney(e.amount, e.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}
        </div>

        <aside className="space-y-6">
          <Panel title="Agency">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-neutral-100 text-neutral-600"><Building2 className="size-5" aria-hidden="true" /></span>
              <div className="min-w-0">
                <p className="font-medium text-neutral-900">{b.b2bPartner?.legalName ?? "—"}</p>
                <p className="text-xs text-neutral-500">{b.b2bPartner?.partnerCode}</p>
                {b.b2bPartner && <Link href={`/b2b/ops/contracts`} className="mt-1 inline-block text-xs text-(--b2b-accent) hover:underline">View contracts</Link>}
              </div>
            </div>
          </Panel>

          {full && (
            <Panel title="Pricing & payment">
              <dl className="divide-y divide-neutral-100">
                <Line k="Client price">{formatMoney(full.totalPrice)}</Line>
                {full.commissionAmount && Number(full.commissionAmount) > 0 && <Line k="Commission">−{formatMoney(full.commissionAmount)}</Line>}
                {full.agentMarkup && Number(full.agentMarkup) > 0 && <Line k="Agent markup">{formatMoney(full.agentMarkup)}</Line>}
                <Line k="Net payable" strong>{full.netPayable ? formatMoney(full.netPayable) : "—"}</Line>
                <Line k="Paid">{formatMoney(full.amountPaid)}</Line>
                <Line k="Outstanding" strong>{formatMoney(full.outstanding)}</Line>
              </dl>
              {Number(full.netPayable) > 0 && (
                <div className="mt-3"><div className="h-2 overflow-hidden rounded-full bg-neutral-100" role="img" aria-label={`${paidPct}% paid`}><div className={`h-full rounded-full ${paidPct >= 100 ? "bg-green-500" : "bg-(--b2b-accent)"}`} style={{ width: `${paidPct}%` }} /></div></div>
              )}
            </Panel>
          )}

          {full?.payments && full.payments.length > 0 && (
            <Panel title="Payments">
              <ul className="divide-y divide-neutral-100">
                {full.payments.map((p) => (
                  <li key={p.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-sm">
                    <div className="min-w-0"><p className="font-mono text-xs text-neutral-900">{p.receiptNo}</p><p className="text-xs text-neutral-500">{p.source === "MANUAL" ? "Transfer" : p.source.toLowerCase()}{p.direction === "OUT" ? " · refund" : ""} · {formatDate(p.createdAt)}</p></div>
                    <span className={`tabular-nums ${p.direction === "OUT" ? "text-red-600" : "text-green-700"}`}>{p.direction === "OUT" ? "−" : "+"}{formatMoney(p.amount, p.currency)}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {full?.proofs && full.proofs.length > 0 && (
            <Panel title="Payment proofs" action={<Link href="/b2b/ops/payment-proofs" className="text-xs text-(--b2b-accent) hover:underline">Open queue</Link>}>
              <ul className="divide-y divide-neutral-100">
                {full.proofs.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0 text-sm">
                    <span className="min-w-0 truncate"><span className="text-neutral-900">{p.method.replace(/_/g, " ").toLowerCase()}</span> <span className="text-xs text-neutral-500">· {p.referenceNo}</span></span>
                    <span className="flex items-center gap-2"><span className="tabular-nums">{formatMoney(p.amount, p.currency)}</span><Badge label={p.status.toLowerCase()} color={p.status === "APPROVED" ? "green" : p.status === "REJECTED" ? "red" : "yellow"} /></span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {full?.cancellation && (
            <Panel title="Cancellation">
              <dl className="divide-y divide-neutral-100">
                <Line k="Paid before cancelling">{formatMoney(full.cancellation.amountPaid)}</Line>
                <Line k={`Penalty${full.cancellation.penaltyPct !== null ? ` (${full.cancellation.penaltyPct}%)` : ""}`}>{formatMoney(full.cancellation.penalty)}</Line>
                <Line k="Refund" strong>{formatMoney(full.cancellation.refund)}</Line>
                <Line k="To wallet">{formatMoney(full.cancellation.refundedToWallet)}</Line>
              </dl>
            </Panel>
          )}

          {full?.settlement && (
            <Panel title="Funding split">
              <dl className="divide-y divide-neutral-100">
                <Line k="Paid from wallet">{formatMoney(full.settlement.walletPaid)}</Line>
                <Line k="Refunded">{formatMoney(full.settlement.refunded)}</Line>
              </dl>
            </Panel>
          )}
        </aside>
      </div>

      {action === "approve" && <ApproveDialog booking={b} onDone={done} onClose={() => setAction(null)} />}
      {action === "changes" && <ChangesDialog booking={b} onDone={done} onClose={() => setAction(null)} />}
      {action === "reject" && <RejectDialog booking={b} onDone={done} onClose={() => setAction(null)} />}
      {action === "amendment" && b.kind === "BOOKING" && <AmendmentDialog booking={b} onDone={done} onClose={() => setAction(null)} />}
      {action === "cancel" && <CancelDialog booking={b} onDone={done} onClose={() => setAction(null)} />}
    </div>
  );
}

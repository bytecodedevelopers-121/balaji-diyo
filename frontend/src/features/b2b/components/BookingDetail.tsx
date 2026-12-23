"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { errorMessage, portal, useAction, useQuery } from "../lib/api";
import { formatDate, formatMoney, bookingCurrency } from "../lib/format";
import { BookingStatusBadge, PaymentStatusBadge } from "./badges";
import { TravellerPanel } from "./TravellerPanel";
import { Banknote, Pencil, Wallet as WalletIcon, XCircle } from "lucide-react";
import { BalanceSummary, LinkBtn, PaymentHistory, SubmitProofModal, bookingBalance, fromCents } from "./PaymentProofs";
import { Alert, Badge, Btn, Card, Centered, Input, Modal, PageHeader, Panel, RowActions, Select, Spinner, Textarea } from "./ui";
import { CancelBookingDialog } from "./CancelBookingDialog";
import { isOpenBooking } from "../lib/booking-rules";
import { useCan } from "./session";
import { TravellerFields, cleanTravellers, resizeTravellers, validateTravellers } from "./TravellerFields";
import type { AnyB2BBooking, B2BBooking, CatalogPackageDetail, TravellerInput } from "../types";

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <div className="flex justify-between gap-4 py-1 text-sm"><dt className="text-neutral-600">{label}</dt><dd className={strong ? "font-semibold text-neutral-900" : "text-neutral-900"}>{value}</dd></div>;
}

// Statuses that still owe their unpaid balance (a trip can finish before it is paid for).
const DUE_STATUSES = ["CONFIRMED", "AMENDMENT_REQUESTED", "COMPLETED"];

/** Where the money stands on a booking: balance, every installment and receipt, and paying the rest by transfer. */
function PaymentsCard({ b, canPay, onPaid }: { b: B2BBooking; canPay: boolean; onPaid: () => void }) {
  const [paying, setPaying] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const cur = bookingCurrency(b);
  const balance = bookingBalance(b, b.outstanding);
  const owed = balance.outstanding > 0 && DUE_STATUSES.includes(b.b2bStatus);
  const canSubmit = canPay && owed && balance.payable > 0;

  return (
    <Panel
      title="Payments"
      description={owed ? "Pay in one go or in installments. Each transfer is credited once our finance team verifies the receipt." : undefined}
      action={
        <div className="flex items-center gap-2">
          <PaymentStatusBadge status={b.paymentStatus} />
          {canSubmit && <Btn size="sm" onClick={() => setPaying(true)}><Banknote className="size-4" aria-hidden="true" />{balance.paid > 0 || balance.pending > 0 ? "Pay next installment" : "Pay this booking"}</Btn>}
        </div>
      }
    >
      <div className="space-y-5">
        {b.b2bStatus === "PENDING_APPROVAL" || b.b2bStatus === "CHANGES_REQUESTED"
          ? <Alert variant="info">Payment opens once our team approves this booking. Nothing has been charged yet.</Alert>
          : <BalanceSummary b={balance} cur={cur} amountCents={0} />}

        {owed && balance.payable === 0 && (
          <Alert variant="warning" title="Receipts under verification">
            The {formatMoney(fromCents(balance.pending), cur)} you submitted covers the remaining balance. We&apos;ll update this booking as soon as finance verifies it.
          </Alert>
        )}
        {canPay && owed && balance.payable > 0 && (
          <div className="rounded-xl border border-neutral-200 p-4">
            <div className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-neutral-600"><WalletIcon className="size-4" aria-hidden="true" /></span>
              <div className="text-sm">
                <p className="font-medium text-neutral-900">{formatMoney(fromCents(balance.payable), cur)} left to pay</p>
                <p className="text-neutral-500">Transfer any amount and upload the receipt, or <Link href="/b2b/wallet" className="font-medium text-neutral-900 underline">top up your wallet</Link> — wallet funds pay off dues automatically, soonest departure first.</p>
              </div>
            </div>
          </div>
        )}
        {fileError && <Alert variant="error" onClose={() => setFileError(null)}>{fileError}</Alert>}

        <PaymentHistory
          detail={b}
          cur={cur}
          title="Payment history"
          empty={DUE_STATUSES.includes(b.b2bStatus) ? "No payments yet." : undefined}
          action={(r) => r.kind === "payment"
            ? <LinkBtn href={`/b2b/bookings/${b.id}/documents/receipt?payment=${encodeURIComponent(r.receiptNo)}`}>Download receipt</LinkBtn>
            : <LinkBtn onClick={() => void portal.openFile(`payments/proofs/${r.id}/receipt`).catch((e) => setFileError(errorMessage(e)))}>View uploaded slip</LinkBtn>}
        />
      </div>

      {paying && (
        <SubmitProofModal
          open
          booking={{ id: b.id, reference: b.reference, outstanding: b.outstanding, currency: b.currency }}
          detail={b}
          onClose={() => setPaying(false)}
          onDone={onPaid}
        />
      )}
    </Panel>
  );
}

function AmendModal({ booking, onClose, onDone }: { booking: B2BBooking; onClose: () => void; onDone: () => void }) {
  const pkg = useQuery<CatalogPackageDetail>(booking.packageId ? `amend-pkg:${booking.packageId}` : null, () => portal.get(`packages/${booking.packageId}`));
  const amend = useAction((body: Record<string, unknown>) => portal.send<B2BBooking>("POST", `bookings/${booking.id}/amend`, body), { success: "Amendment requested" });
  const [pax, setPax] = useState(String(booking.numberOfTraveller));
  const [departureId, setDepartureId] = useState(booking.departureId ?? "");
  const [reason, setReason] = useState("");
  const [editTravellers, setEditTravellers] = useState(false);
  const [travellers, setTravellers] = useState<TravellerInput[]>(booking.travellers.map((t) => ({ fullName: t.fullName, email: t.email, gender: t.gender ?? "", nationality: t.nationality, countryCode: t.countryCode, mobileNumber: t.mobileNumber ?? "", passportNo: t.passportNo ?? "", isLead: t.isLead })));
  const [formError, setFormError] = useState<string | null>(null);

  const newPax = Number(pax);
  const paxChanged = newPax !== booking.numberOfTraveller;
  const depChanged = !!departureId && departureId !== booking.departureId;
  const sendTravellers = paxChanged || editTravellers;
  const rows = resizeTravellers(travellers, newPax >= 1 ? newPax : 1);

  const submit = async () => {
    setFormError(null);
    if (reason.trim().length < 3) return setFormError("Tell us why you need this change.");
    if (!Number.isInteger(newPax) || newPax < 1) return setFormError("Travellers must be at least 1.");
    if (!paxChanged && !depChanged && !editTravellers) return setFormError("Change the number of travellers, the departure, or the traveller details.");
    if (sendTravellers) { const p = validateTravellers(rows); if (p) return setFormError(p); }
    const done = await amend.run({ reason: reason.trim(), changes: { ...(paxChanged ? { paxCount: newPax } : {}), ...(depChanged ? { departureId } : {}), ...(sendTravellers ? { travellers: cleanTravellers(rows) } : {}) } });
    if (done) { onDone(); onClose(); }
  };

  return (
    <Modal open onClose={onClose} title="Request an amendment" wide footer={<div className="flex justify-end gap-2"><Btn variant="secondary" onClick={onClose}>Cancel</Btn><Btn onClick={submit} loading={amend.pending}>Submit request</Btn></div>}>
      <div className="space-y-3">
        {(formError ?? amend.error) && <Alert variant="error">{formError ?? amend.error}</Alert>}
        <Alert variant="info">Changes are reviewed by our team. If the price changes, the difference is charged to (or refunded to) your wallet when approved; anything the wallet cannot cover is added to the amount due.</Alert>
        <Textarea label="Reason" required rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Travellers" type="number" min={1} value={pax} onChange={(e) => setPax(e.target.value)} />
          <Select label="Departure" value={departureId} options={(pkg.data?.departures ?? []).map((d) => ({ value: d.id, label: `${formatDate(d.departureDate)}${d.id === booking.departureId ? " (current)" : ""}` }))} onChange={(e) => setDepartureId(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm text-neutral-700"><input type="checkbox" checked={editTravellers || paxChanged} disabled={paxChanged} onChange={(e) => setEditTravellers(e.target.checked)} /> Edit traveller details{paxChanged ? " (required when the count changes)" : ""}</label>
        {sendTravellers && <TravellerFields travellers={rows} onChange={setTravellers} disabled={amend.pending} />}
      </div>
    </Modal>
  );
}

export function BookingDetail() {
  const { id } = useParams<{ id: string }>();
  const canAct = useCan("update:portal_booking");
  const canTravellers = useCan("create:portal_traveller");
  // Same permission the receipt upload endpoint requires.
  const canPay = useCan("create:portal_finance");
  const { data, error, loading, reload } = useQuery<AnyB2BBooking>(`booking:${id}`, () => portal.get(`bookings/${id}`));
  const [showCancel, setShowCancel] = useState(false);
  const [showAmend, setShowAmend] = useState(false);
  const resubmitA = useAction((message?: string) => portal.send<B2BBooking>("POST", `bookings/${id}/resubmit`, { message }), { success: "Booking resubmitted" });
  const [resubmitNote, setResubmitNote] = useState("");
  // The refund breakdown only exists in the cancel response; keep it after the refetch replaces the booking.
  const [cancellation, setCancellation] = useState<B2BBooking["cancellation"]>();

  if (loading) return <Centered><Spinner /></Centered>;
  if (error || !data) return <Alert variant="error">{error ?? "Booking not found."}</Alert>;
  const b = data;
  const cur = bookingCurrency(b);
  const cancelModal = <CancelBookingDialog booking={b} open={showCancel} onClose={() => setShowCancel(false)} onDone={(r) => { setCancellation(r.cancellation); reload(); }} />;

  if (b.kind === "CUSTOM") {
    return (
      <div className="space-y-4">
        <PageHeader title="Custom request" back={{ href: "/b2b/bookings", label: "Bookings" }} crumbs={[{ label: "Bookings", href: "/b2b/bookings" }, { label: "Custom request" }]} action={<BookingStatusBadge status={b.b2bStatus} />} />
        <Card>
          <dl className="divide-y divide-neutral-100">
            <Row label="Package" value={b.package.title} />
            <Row label="Dates" value={`${formatDate(b.startDate)}${b.endDate ? ` – ${formatDate(b.endDate)}` : ""}`} />
            <Row label="Travellers" value={String(b.numberOfTraveller)} />
            {b.netPayable && <Row label="Agreed net price" value={formatMoney(b.netPayable, cur)} strong />}
          </dl>
          {b.specialRequirement && <p className="mt-3 text-sm text-neutral-700">Request: {b.specialRequirement}</p>}
          {b.b2bStatusReason && <div className="mt-3"><Alert variant="info" title="Note from our team">{b.b2bStatusReason}</Alert></div>}
          {canAct && b.b2bStatus === "PENDING_APPROVAL" && <div className="mt-4"><Btn variant="danger" onClick={() => setShowCancel(true)}>Withdraw request</Btn></div>}
        </Card>
        {b.travellers.length > 0 && (
          <Card>
            <h2 className="mb-2 font-semibold text-neutral-900">Clients</h2>
            <ul className="divide-y divide-neutral-100 text-sm">
              {b.travellers.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="font-medium text-neutral-900">{t.fullName}{t.isLead && <span className="ml-2 text-xs font-normal text-neutral-500">Lead</span>}</span>
                  <span className="text-neutral-600">{t.email}{t.mobileNumber ? ` · ${t.mobileNumber}` : ""} · {t.nationality}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {cancelModal}
      </div>
    );
  }

  const pendingAmendment = b.amendments.find((a) => a.status === "PENDING");
  const s = b.settlement;
  return (
    <div className="space-y-6">
      <PageHeader title={b.reference} back={{ href: "/b2b/bookings", label: "Bookings" }} crumbs={[{ label: "Bookings", href: "/b2b/bookings" }, { label: b.reference }]} action={<><BookingStatusBadge status={b.b2bStatus} />{canAct && <RowActions actions={[{ label: "Edit booking", icon: Pencil, href: `/b2b/bookings/${b.id}/edit`, disabled: !isOpenBooking(b.b2bStatus), reason: "This booking is closed" }, { label: "Cancel booking", icon: XCircle, tone: "danger", disabled: !isOpenBooking(b.b2bStatus), reason: "This booking can no longer be cancelled", onClick: () => setShowCancel(true) }]} />}</>} />
      {b.b2bStatus === "CHANGES_REQUESTED" && (
        <Alert variant="warning" title="Changes requested by our team">
          <p className="whitespace-pre-wrap">{b.b2bStatusReason}</p>
          <p className="mt-1 text-xs">Update the pilgrim details below, then resubmit. You can also cancel the booking.</p>
          {canAct && (
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <div className="min-w-60 flex-1"><Textarea label="Note to our team (optional)" rows={2} value={resubmitNote} onChange={(e) => setResubmitNote(e.target.value)} /></div>
              <Btn loading={resubmitA.pending} onClick={async () => { if (await resubmitA.run(resubmitNote.trim() || undefined)) { setResubmitNote(""); reload(); } }}>Resubmit for approval</Btn>
            </div>
          )}
          {resubmitA.error && <p className="mt-2 text-xs text-red-700">{resubmitA.error}</p>}
        </Alert>
      )}
      {b.b2bStatus === "PENDING_APPROVAL" && <Alert variant="info" title="Awaiting approval">Nothing has been charged yet. You&apos;ll be charged when our team approves this request.</Alert>}
      {pendingAmendment && <Alert variant="warning" title="Amendment pending">Requested {formatDate(pendingAmendment.createdAt)}: {pendingAmendment.reason ?? ""}</Alert>}
      {b.b2bStatus === "CANCELLED" && <Alert variant="error" title="Cancelled">{b.b2bStatusReason && b.b2bStatusReason !== "Cancelled" ? b.b2bStatusReason : "This booking was cancelled."}</Alert>}
      {cancellation && <Alert variant="success" title="Cancellation settled">Paid {formatMoney(cancellation.amountPaid, cur)} · penalty {formatMoney(cancellation.penalty, cur)}{cancellation.penaltyPct !== null ? ` (${cancellation.penaltyPct}%)` : ""} · refunded {formatMoney(cancellation.refund, cur)} to your wallet</Alert>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 font-semibold text-neutral-900">Trip</h2>
          <dl className="divide-y divide-neutral-100">
            <Row label="Package" value={b.package?.title ?? "—"} /><Row label="Departure" value={formatDate(b.startDate)} /><Row label="Return" value={formatDate(b.endDate)} />
            <Row label="Travellers" value={String(b.numberOfTraveller)} /><Row label="Lead" value={`${b.fullName} · ${b.email}`} />
          </dl>
        </Card>
        <Card>
          <h2 className="mb-2 font-semibold text-neutral-900">Pricing</h2>
          <dl className="divide-y divide-neutral-100">
            {/* Markup and commission only exist on bookings made before they were removed. */}
            {Number(b.agentMarkup ?? 0) > 0 && <><Row label="Client price" value={formatMoney(b.totalPrice, cur)} /><Row label="Your markup" value={formatMoney(b.agentMarkup ?? 0, cur)} /></>}
            {Number(b.commissionAmount ?? 0) > 0 && <Row label="Commission" value={formatMoney(b.commissionAmount ?? 0, cur)} />}
            <Row label="Net payable" value={formatMoney(b.netPayable ?? 0, cur)} strong />
            {s && <Row label="Paid from wallet" value={formatMoney(s.walletPaid, cur)} />}
            {s && Number(s.refunded) > 0 && <Row label="Refunded" value={formatMoney(s.refunded, cur)} />}
          </dl>
          {b.invoice && <p className="mt-3 text-xs text-neutral-500">Invoice {b.invoice.transactionCode} · {formatMoney(b.invoice.invoiceAmount, cur)} · {b.invoice.invoiceStatus === 1 ? "paid" : "unpaid"}{b.invoice.invoiceNote ? ` · ${b.invoice.invoiceNote}` : ""}</p>}
        </Card>
      </div>

      <PaymentsCard b={b} canPay={canPay} onPaid={reload} />

      {["CONFIRMED", "AMENDMENT_REQUESTED", "COMPLETED"].includes(b.b2bStatus) && (
        <Card>
          <h2 className="mb-2 font-semibold text-neutral-900">Documents</h2>
          <div className="flex flex-wrap gap-2 text-sm">
            {(["CONFIRMED", "COMPLETED"].includes(b.b2bStatus)) && <a className="rounded-lg border border-neutral-300 px-3 py-1.5 font-medium hover:bg-neutral-50" href={`/b2b/bookings/${b.id}/documents/confirmation`} target="_blank" rel="noreferrer">Confirmation (for your client)</a>}
            <a className="rounded-lg border border-neutral-300 px-3 py-1.5 font-medium hover:bg-neutral-50" href={`/b2b/bookings/${b.id}/documents/invoice`} target="_blank" rel="noreferrer">Invoice</a>
            {b.paymentStatus === "PAID" && ["CONFIRMED", "COMPLETED"].includes(b.b2bStatus) && <a className="rounded-lg border border-neutral-300 px-3 py-1.5 font-medium hover:bg-neutral-50" href={`/b2b/bookings/${b.id}/documents/voucher`} target="_blank" rel="noreferrer">Travel voucher</a>}
          </div>
          {(b.payments ?? []).length > 0 && <p className="mt-3 text-xs text-neutral-500">Payment receipts are in the Payments section above.</p>}
        </Card>
      )}

      <TravellerPanel b={b} canEdit={canTravellers && ["PENDING_APPROVAL", "CHANGES_REQUESTED", "CONFIRMED", "AMENDMENT_REQUESTED"].includes(b.b2bStatus)} onChanged={reload} />

      {b.amendments.length > 0 && (
        <Card>
          <h2 className="mb-2 font-semibold text-neutral-900">Amendments</h2>
          <ul className="divide-y divide-neutral-100 text-sm">
            {b.amendments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span>{formatDate(a.createdAt)} · {a.reason}</span>
                <span className="flex items-center gap-2">{a.priceDelta !== null && <span className="text-neutral-600">{Number(a.priceDelta) >= 0 ? "+" : "−"}{formatMoney(Math.abs(Number(a.priceDelta)), cur)}</span>}<Badge label={a.status.toLowerCase()} color={a.status === "APPROVED" ? "green" : a.status === "REJECTED" ? "red" : "yellow"} /></span></li>
            ))}
          </ul>
        </Card>
      )}

      {canAct && (
        <div className="flex flex-wrap gap-2">
          {b.b2bStatus === "CONFIRMED" && <Btn variant="outline" onClick={() => setShowAmend(true)}>Request amendment</Btn>}
        </div>
      )}
      {cancelModal}
      {showAmend && <AmendModal booking={b} onClose={() => setShowAmend(false)} onDone={reload} />}
    </div>
  );
}

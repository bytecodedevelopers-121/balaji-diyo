"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { portal, useAction, useQuery } from "../lib/api";
import { formatDate, formatMoney } from "../lib/format";
import { BookingStatusBadge } from "./badges";
import { Alert, Badge, Btn, Card, Centered, Input, Modal, PageHeader, Select, Spinner, Textarea } from "./ui";
import { useCanBook } from "./session";
import { TravellerFields, cleanTravellers, resizeTravellers, validateTravellers } from "./TravellerFields";
import type { AnyB2BBooking, B2BBooking, CatalogPackageDetail, TravellerInput } from "../types";

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <div className="flex justify-between gap-4 py-1 text-sm"><dt className="text-neutral-600">{label}</dt><dd className={strong ? "font-semibold text-neutral-900" : "text-neutral-900"}>{value}</dd></div>;
}

function AmendModal({ booking, onClose, onDone }: { booking: B2BBooking; onClose: () => void; onDone: () => void }) {
  const pkg = useQuery<CatalogPackageDetail>(booking.packageId ? `amend-pkg:${booking.packageId}` : null, () => portal.get(`packages/${booking.packageId}`));
  const amend = useAction((body: Record<string, unknown>) => portal.send<B2BBooking>("POST", `bookings/${booking.id}/amend`, body), { success: "Amendment requested" });
  const [reason, setReason] = useState("");
  const [pax, setPax] = useState(String(booking.numberOfTraveller));
  const [departureId, setDepartureId] = useState(booking.departureId ?? "");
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
        <Alert variant="info">Changes are reviewed by our team. If the price changes, the difference is charged to (or refunded to) your wallet or credit line when approved.</Alert>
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
  const canAct = useCanBook();
  const { data, error, loading, reload } = useQuery<AnyB2BBooking>(`booking:${id}`, () => portal.get(`bookings/${id}`));
  const cancelA = useAction((reason?: string) => portal.send<B2BBooking>("POST", `bookings/${id}/cancel`, { reason }), { success: "Booking cancelled" });
  const [showCancel, setShowCancel] = useState(false);
  const [showAmend, setShowAmend] = useState(false);
  const [reason, setReason] = useState("");
  // The refund breakdown only exists in the cancel response; keep it after the refetch replaces the booking.
  const [cancellation, setCancellation] = useState<B2BBooking["cancellation"]>();

  if (loading) return <Centered><Spinner /></Centered>;
  if (error || !data) return <Alert variant="error">{error ?? "Booking not found."}</Alert>;
  const b = data;
  const doCancel = async () => {
    const r = await cancelA.run(reason.trim() || undefined);
    if (r) { setCancellation(r.cancellation); setShowCancel(false); reload(); }
  };

  const cancelModal = (
    <Modal open={showCancel} onClose={() => setShowCancel(false)} title={b.kind === "CUSTOM" ? "Withdraw this request?" : "Cancel this booking?"} footer={<div className="flex justify-end gap-2"><Btn variant="secondary" onClick={() => setShowCancel(false)}>Keep</Btn><Btn variant="danger" loading={cancelA.pending} onClick={doCancel}>{b.kind === "CUSTOM" ? "Withdraw" : "Cancel booking"}</Btn></div>}>
      <div className="space-y-3">
        {cancelA.error && <Alert variant="error">{cancelA.error}</Alert>}
        {b.kind === "BOOKING" && b.b2bStatus !== "PENDING_APPROVAL" && <Alert variant="warning">A cancellation penalty may apply, based on how close the departure is: 30+ days free, 15–29 days 25%, 7–14 days 50%, under 7 days 100%. The refund goes back to where you paid from.</Alert>}
        <Textarea label="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  );

  if (b.kind === "CUSTOM") {
    return (
      <div className="space-y-4">
        <PageHeader title="Custom request" back={{ href: "/b2b/bookings", label: "Bookings" }} action={<BookingStatusBadge status={b.b2bStatus} />} />
        <Card>
          <dl className="divide-y divide-neutral-100">
            <Row label="Package" value={b.package.title} />
            <Row label="Dates" value={`${formatDate(b.startDate)}${b.endDate ? ` – ${formatDate(b.endDate)}` : ""}`} />
            <Row label="Travellers" value={String(b.numberOfTraveller)} />
            {b.netPayable && <Row label="Agreed net price" value={formatMoney(b.netPayable)} strong />}
          </dl>
          {b.specialRequirement && <p className="mt-3 text-sm text-neutral-700">Request: {b.specialRequirement}</p>}
          {b.b2bStatusReason && <div className="mt-3"><Alert variant="info" title="Note from our team">{b.b2bStatusReason}</Alert></div>}
          {canAct && b.b2bStatus === "PENDING_APPROVAL" && <div className="mt-4"><Btn variant="danger" onClick={() => setShowCancel(true)}>Withdraw request</Btn></div>}
        </Card>
        {cancelModal}
      </div>
    );
  }

  const pendingAmendment = b.amendments.find((a) => a.status === "PENDING");
  const s = b.settlement;
  return (
    <div className="space-y-6">
      <PageHeader title={b.reference} back={{ href: "/b2b/bookings", label: "Bookings" }} action={<BookingStatusBadge status={b.b2bStatus} />} />
      {b.b2bStatus === "PENDING_APPROVAL" && <Alert variant="info" title="Awaiting approval">Nothing has been charged yet. You&apos;ll be charged when our team approves this request.</Alert>}
      {pendingAmendment && <Alert variant="warning" title="Amendment pending">Requested {formatDate(pendingAmendment.createdAt)}: {pendingAmendment.reason ?? ""}</Alert>}
      {b.b2bStatus === "CANCELLED" && <Alert variant="error" title="Cancelled">{b.b2bStatusReason && b.b2bStatusReason !== "Cancelled" ? b.b2bStatusReason : "This booking was cancelled."}</Alert>}
      {cancellation && <Alert variant="success" title="Cancellation settled">Paid {formatMoney(cancellation.amountPaid)} · penalty {formatMoney(cancellation.penalty)}{cancellation.penaltyPct !== null ? ` (${cancellation.penaltyPct}%)` : ""} · refunded {formatMoney(cancellation.refund)} (wallet {formatMoney(cancellation.refundedToWallet)}, credit {formatMoney(cancellation.refundedToCredit)})</Alert>}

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
            <Row label="Client price" value={formatMoney(b.totalPrice)} /><Row label="Your markup" value={formatMoney(b.agentMarkup ?? 0)} /><Row label="Commission" value={formatMoney(b.commissionAmount ?? 0)} />
            <Row label="Net payable" value={formatMoney(b.netPayable ?? 0)} strong />
            {s && <Row label="Paid from wallet / credit" value={`${formatMoney(s.walletPaid)} / ${formatMoney(s.creditDrawn)}`} />}
            {s && Number(s.refunded) > 0 && <Row label="Refunded" value={formatMoney(s.refunded)} />}
          </dl>
          {b.invoice && <p className="mt-3 text-xs text-neutral-500">Invoice {b.invoice.transactionCode} · {formatMoney(b.invoice.invoiceAmount)} · {b.invoice.invoiceStatus === 1 ? "paid" : "unpaid"}{b.invoice.invoiceNote ? ` · ${b.invoice.invoiceNote}` : ""}</p>}
        </Card>
      </div>

      <Card>
        <h2 className="mb-2 font-semibold text-neutral-900">Travellers</h2>
        <ul className="divide-y divide-neutral-100 text-sm">
          {b.travellers.map((t) => <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span className="font-medium text-neutral-900">{t.fullName} {t.isLead && <Badge label="Lead" color="blue" />}</span><span className="text-neutral-500">{t.email} · {t.nationality}{t.passportNo ? ` · ${t.passportNo}` : ""}</span></li>)}
        </ul>
      </Card>

      {b.amendments.length > 0 && (
        <Card>
          <h2 className="mb-2 font-semibold text-neutral-900">Amendments</h2>
          <ul className="divide-y divide-neutral-100 text-sm">
            {b.amendments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span>{formatDate(a.createdAt)} · {a.reason}</span>
                <span className="flex items-center gap-2">{a.priceDelta !== null && <span className="text-neutral-600">{Number(a.priceDelta) >= 0 ? "+" : "−"}{formatMoney(Math.abs(Number(a.priceDelta)))}</span>}<Badge label={a.status.toLowerCase()} color={a.status === "APPROVED" ? "green" : a.status === "REJECTED" ? "red" : "yellow"} /></span></li>
            ))}
          </ul>
        </Card>
      )}

      {canAct && (
        <div className="flex flex-wrap gap-2">
          {b.b2bStatus === "CONFIRMED" && <Btn variant="outline" onClick={() => setShowAmend(true)}>Request amendment</Btn>}
          {["PENDING_APPROVAL", "CONFIRMED", "AMENDMENT_REQUESTED"].includes(b.b2bStatus) && <Btn variant="danger" onClick={() => setShowCancel(true)}>Cancel booking</Btn>}
        </div>
      )}
      {cancelModal}
      {showAmend && <AmendModal booking={b} onClose={() => setShowAmend(false)} onDone={reload} />}
    </div>
  );
}

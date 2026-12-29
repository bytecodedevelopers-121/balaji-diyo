import { useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/Alert";
import { Input } from "@/components/ui/Input";
import { PageModal as Modal } from "@/components/ui/PageModal";
import { Textarea } from "@/components/ui/Textarea";
import { AdminButton } from "@/components/b2b/admin-kit";
import { bookingCurrency, bookingRef, daysUntil, formatDay, formatMoney, parseAmount } from "@/components/b2b/b2b-helpers";
import type { BookingAction } from "@/components/b2b/booking-actions";
import { useB2BAction, useDepartureById } from "@/hooks/queries/useB2BOps";
import { b2bBookingOps } from "@/services/b2b-ops.service";
import { getDetailedErrorMessage } from "@/lib/apiError";
import type { AnyB2BBooking, B2BBooking } from "@/types/b2b";

interface DialogProps<B extends AnyB2BBooking = AnyB2BBooking> { booking: B; onClose: () => void }

export function BookingActionDialog({ action, booking, onClose }: DialogProps & { action: BookingAction }) {
  if (action === "approve") return <ApproveDialog booking={booking} onClose={onClose} />;
  if (action === "changes") return <ReasonDialog booking={booking} onClose={onClose} kind="changes" />;
  if (action === "reject") return <ReasonDialog booking={booking} onClose={onClose} kind="reject" />;
  if (action === "cancel") return <CancelDialog booking={booking} onClose={onClose} />;
  return booking.kind === "BOOKING" ? <AmendmentDialog booking={booking} onClose={onClose} /> : null;
}

function Shell({ title, booking, error, footer, children, onClose, closeLabel = "Back", busy }: {
  title: string; booking: AnyB2BBooking; error?: string | null; footer: ReactNode; children: ReactNode; onClose: () => void; closeLabel?: string; busy: boolean;
}) {
  return (
    <Modal isOpen onClose={() => { if (!busy) onClose(); }} title={`${title} ${bookingRef(booking)}`} size="sm"
      footer={<div className="flex flex-wrap justify-end gap-2"><AdminButton variant="secondary" onClick={onClose} disabled={busy}>{closeLabel}</AdminButton>{footer}</div>}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          <span className="font-medium text-slate-900">{booking.b2bPartner?.legalName ?? "Agency"}</span> · {booking.package?.title ?? "Package"} · {formatDay(booking.startDate)} · {booking.numberOfTraveller} {booking.numberOfTraveller === 1 ? "traveller" : "travellers"}
        </p>
        {error && <Alert variant="error" message={error} />}
        {children}
      </div>
    </Modal>
  );
}

const errorOf = (m: { error: Error | null }) => (m.error ? getDetailedErrorMessage(m.error) : null);

function ApproveDialog({ booking, onClose }: DialogProps) {
  const custom = booking.kind === "CUSTOM";
  const currency = bookingCurrency(booking);
  const approve = useB2BAction((body: { note?: string; netPayable?: number }) => b2bBookingOps.approve(booking.id, body));
  const [net, setNet] = useState("");
  const [note, setNote] = useState("");
  const [netError, setNetError] = useState<string>();
  const noPassport = booking.travellers.filter((t) => t.identityMissing).map((t) => t.fullName);
  const submit = () => {
    const amount = parseAmount(net);
    if (custom && !amount) return setNetError(`Enter the agreed price in ${currency}, above zero and with at most 2 decimals.`);
    setNetError(undefined);
    approve.mutate({ ...(note.trim() ? { note: note.trim() } : {}), ...(custom && amount ? { netPayable: amount } : {}) }, { onSuccess: onClose });
  };
  return (
    <Shell title="Approve" booking={booking} error={errorOf(approve)} onClose={onClose} busy={approve.isPending} footer={<AdminButton onClick={submit} disabled={noPassport.length > 0} isLoading={approve.isPending}>Approve booking</AdminButton>}>
      {noPassport.length > 0 && <Alert variant="warning" title="Passport missing" message={`The agency must upload the passport for ${noPassport.join(", ")} before this can be approved.`} />}
      <Alert variant="info" message={custom
        ? "The agency sees the agreed price on the request once you approve it."
        : `The seats are taken now, and ${formatMoney(booking.netPayable ?? 0, currency)} becomes due on the booking.`} />
      {custom && <Input label={`Agreed net price (${currency})`} required inputMode="decimal" value={net} error={netError} onChange={(e) => { setNet(e.target.value); setNetError(undefined); }} />}
      <Textarea label="Note to the agency (optional)" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
    </Shell>
  );
}

const REASON = {
  changes: { title: "Request changes on", cta: "Send to agency", label: "What should change?", info: "The agency is emailed and sees this note on the booking. They fix it and resubmit. No seats are held until you approve it.", variant: "primary" },
  reject: { title: "Reject", cta: "Reject booking", label: "Reason (shown to the agency)", info: "The booking is closed and nothing is due. The agency would have to book again.", variant: "danger" },
} as const;

function ReasonDialog({ booking, onClose, kind }: DialogProps & { kind: keyof typeof REASON }) {
  const copy = REASON[kind];
  const send = useB2BAction((text: string) => (kind === "changes" ? b2bBookingOps.requestChanges(booking.id, text) : b2bBookingOps.reject(booking.id, text)));
  const [text, setText] = useState("");
  const tooShort = text.trim().length < 3;
  return (
    <Shell title={copy.title} booking={booking} error={errorOf(send)} onClose={onClose} busy={send.isPending}
      footer={<AdminButton variant={copy.variant} disabled={tooShort} isLoading={send.isPending} onClick={() => send.mutate(text.trim(), { onSuccess: onClose })}>{copy.cta}</AdminButton>}>
      <Alert variant="info" message={copy.info} />
      <Textarea label={copy.label} required rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} hint="At least 3 characters." autoFocus />
    </Shell>
  );
}

function NewDeparture({ id }: { id: string }) {
  const { data } = useDepartureById(id);
  return <>{data ? formatDay(data.departureDate) : "another departure"}</>;
}

function AmendmentDialog({ booking, onClose }: DialogProps<B2BBooking>) {
  const pending = booking.amendments.find((a) => a.status === "PENDING");
  const resolve = useB2BAction((body: { action: "APPROVE" | "REJECT"; note?: string }) => b2bBookingOps.resolveAmendment(booking.id, body));
  const [note, setNote] = useState("");
  const go = (action: "APPROVE" | "REJECT") => resolve.mutate({ action, ...(note.trim() ? { note: note.trim() } : {}) }, { onSuccess: onClose });
  const running = resolve.isPending ? resolve.variables?.action : undefined;
  return (
    <Shell title="Amendment for" booking={booking} error={errorOf(resolve)} onClose={onClose} busy={resolve.isPending}
      footer={pending && (
        <>
          <AdminButton variant="danger-outline" isLoading={running === "REJECT"} disabled={resolve.isPending} onClick={() => go("REJECT")}>Reject amendment</AdminButton>
          <AdminButton isLoading={running === "APPROVE"} disabled={resolve.isPending} onClick={() => go("APPROVE")}>Approve amendment</AdminButton>
        </>
      )}>
      {!pending ? <Alert variant="warning" message="This booking no longer has an open amendment request." /> : (
        <>
          <dl className="space-y-3 rounded-lg border border-slate-200 p-4 text-sm">
            <div><dt className="text-xs text-slate-500">Agency's reason</dt><dd className="mt-0.5 break-words text-slate-900">{pending.reason ?? "No reason given"}</dd></div>
            {pending.payload.paxCount !== undefined && <div><dt className="text-xs text-slate-500">Travellers</dt><dd className="mt-0.5 tabular-nums text-slate-900">{booking.numberOfTraveller} → {pending.payload.paxCount}</dd></div>}
            {pending.payload.departureId && <div><dt className="text-xs text-slate-500">Departure</dt><dd className="mt-0.5 text-slate-900">{formatDay(booking.startDate)} → <NewDeparture id={pending.payload.departureId} /></dd></div>}
            {pending.payload.travellers && <div><dt className="text-xs text-slate-500">Traveller details</dt><dd className="mt-0.5 text-slate-900">Replaced for {pending.payload.travellers.length} {pending.payload.travellers.length === 1 ? "traveller" : "travellers"}</dd></div>}
          </dl>
          <Alert variant="info" message="Approving prices the booking again with today's rules and changes the amount due to match. Payments already received are not refunded. If the seats are gone, nothing changes." />
          <Textarea label="Note to the agency (optional)" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
        </>
      )}
    </Shell>
  );
}

function CancelDialog({ booking, onClose }: DialogProps) {
  const currency = bookingCurrency(booking);
  const cancel = useB2BAction((why: string) => b2bBookingOps.cancel(booking.id, why));
  const [reason, setReason] = useState("");
  const paid = booking.kind === "BOOKING" ? booking.amountPaid : "0";
  const days = daysUntil(booking.startDate);
  return (
    <Shell title="Cancel" booking={booking} error={errorOf(cancel)} onClose={onClose} busy={cancel.isPending}
      footer={<AdminButton variant="danger" disabled={reason.trim().length < 3} isLoading={cancel.isPending} onClick={() => cancel.mutate(reason.trim(), { onSuccess: onClose })}>Cancel booking</AdminButton>}>
      <Alert variant="warning" message={`This releases the seats and can't be undone. ${formatMoney(paid, currency)} has been paid, and travel ${days > 0 ? `starts in ${days} ${days === 1 ? "day" : "days"}` : "has already started"}. Anything still due is cleared. Payments already received stay on the booking and are not refunded.`} />
      <Textarea label="Reason" required rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} hint="At least 3 characters." />
    </Shell>
  );
}

"use client";

import { useState } from "react";
import { staff, useAction } from "../lib/api";
import { formatMoney, bookingCurrency } from "../lib/format";
import { Alert, Btn, Input, Modal, Textarea } from "../components/ui";
import type { AnyB2BBooking } from "../types";

export const bookingRef = (b: AnyB2BBooking) => (b.kind === "BOOKING" ? b.reference : `CUSTOM-${b.id.slice(-6).toUpperCase()}`);
const ref = bookingRef;

export interface DlgProps { booking: AnyB2BBooking; onClose: () => void; onDone: () => void }
const act = (path: string, body: unknown) => staff.send("POST", path, body).then(() => true as const);
const Footer = ({ onClose, back = "Cancel", children }: { onClose: () => void; back?: string; children: React.ReactNode }) => <div className="flex justify-end gap-2"><Btn variant="secondary" onClick={onClose}>{back}</Btn>{children}</div>;

export function ApproveDialog({ booking, onClose, onDone }: DlgProps) {
  const isCustom = booking.kind === "CUSTOM";
  const cur = bookingCurrency(booking);
  const approve = useAction((body: unknown) => act(`bookings/${booking.id}/approve`, body));
  const [net, setNet] = useState("");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const submit = async () => {
    setFormError(null);
    if (isCustom && !(Number(net) > 0)) return setFormError("Enter the agreed net price for this custom booking.");
    if (await approve.run({ note: note || undefined, ...(isCustom ? { netPayable: Number(net) } : {}) })) onDone();
  };
  return (
    <Modal open onClose={onClose} title={`Approve ${ref(booking)}`} footer={<Footer onClose={onClose}><Btn onClick={submit} loading={approve.pending}>Approve &amp; charge</Btn></Footer>}>
      <div className="space-y-3">
        {(formError ?? approve.error) && <Alert variant="error">{formError ?? approve.error}</Alert>}
        <Alert variant="info">{isCustom ? `Approving charges the agreed net price (in ${cur}, the agency's currency) to the partner's wallet.` : `Approving charges ${formatMoney(booking.netPayable ?? 0, cur)} to the partner and locks the seats.`}</Alert>
        {isCustom && <Input label={`Agreed net price (${cur})`} type="number" min={0} step="0.01" value={net} onChange={(e) => setNet(e.target.value)} required />}
        <Textarea label="Note to the partner (optional)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
    </Modal>
  );
}

export function ChangesDialog({ booking, onClose, onDone }: DlgProps) {
  const ask = useAction((message: string) => act(`bookings/${booking.id}/request-changes`, { message }));
  const [message, setMessage] = useState("");
  return (
    <Modal open onClose={onClose} title={`Request changes · ${ref(booking)}`} footer={<Footer onClose={onClose}><Btn loading={ask.pending} disabled={message.trim().length < 3} onClick={async () => { if (await ask.run(message.trim())) onDone(); }}>Send to agency</Btn></Footer>}>
      <div className="space-y-3">
        {ask.error && <Alert variant="error">{ask.error}</Alert>}
        <Alert variant="info">The agency is emailed, sees your note on the booking, updates it and resubmits. No seats are reserved until the booking is approved.</Alert>
        <Textarea label="What should change?" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} />
      </div>
    </Modal>
  );
}

export function RejectDialog({ booking, onClose, onDone }: DlgProps) {
  const reject = useAction((reason: string) => act(`bookings/${booking.id}/reject`, { reason }));
  const [reason, setReason] = useState("");
  return (
    <Modal open onClose={onClose} title={`Reject ${ref(booking)}`} footer={<Footer onClose={onClose}><Btn variant="danger" disabled={reason.trim().length < 3} loading={reject.pending} onClick={async () => { if (await reject.run(reason.trim())) onDone(); }}>Reject</Btn></Footer>}>
      <div className="space-y-3">{reject.error && <Alert variant="error">{reject.error}</Alert>}<Textarea label="Reason (shown to the partner)" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
    </Modal>
  );
}

export function AmendmentDialog({ booking, onClose, onDone }: Omit<DlgProps, "booking"> & { booking: Extract<AnyB2BBooking, { kind: "BOOKING" }> }) {
  const pending = booking.amendments.find((a) => a.status === "PENDING");
  const resolve = useAction((action: "APPROVE" | "REJECT", note: string) => act(`bookings/${booking.id}/amendment/resolve`, { action, note: note || undefined }));
  const [note, setNote] = useState("");
  const go = async (action: "APPROVE" | "REJECT") => { if (await resolve.run(action, note)) onDone(); };
  return (
    <Modal open onClose={onClose} title={`Amendment for ${booking.reference}`} footer={<Footer onClose={onClose} back="Close"><Btn variant="danger" loading={resolve.pending} onClick={() => go("REJECT")}>Reject</Btn><Btn loading={resolve.pending} onClick={() => go("APPROVE")}>Approve</Btn></Footer>}>
      <div className="space-y-3 text-sm">
        {resolve.error && <Alert variant="error">{resolve.error}</Alert>}
        {pending ? (
          <>
            <p><span className="font-medium">Partner&apos;s reason:</span> {pending.reason}</p>
            <ul className="list-inside list-disc">
              {pending.payload.paxCount !== undefined && <li>Travellers: {booking.numberOfTraveller} → {pending.payload.paxCount}</li>}
              {pending.payload.departureId && <li>Move to a different departure</li>}
              {pending.payload.travellers && <li>Replace traveller details ({pending.payload.travellers.length})</li>}
            </ul>
            <Alert variant="info">Approving re-prices the booking with current rules and charges or refunds the difference. If seats are no longer available the approval fails and nothing changes.</Alert>
          </>
        ) : <p>No pending amendment.</p>}
        <Textarea label="Note (optional)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
    </Modal>
  );
}

export function CancelDialog({ booking, onClose, onDone }: DlgProps) {
  const cancel = useAction((body: unknown) => act(`bookings/${booking.id}/cancel`, body));
  const [reason, setReason] = useState("");
  const [penalty, setPenalty] = useState("");
  return (
    <Modal open onClose={onClose} title={`Cancel ${ref(booking)}`} footer={<Footer onClose={onClose} back="Back"><Btn variant="danger" disabled={reason.trim().length < 3} loading={cancel.pending} onClick={async () => { if (await cancel.run({ reason: reason.trim(), ...(penalty !== "" ? { penaltyAmount: Number(penalty) } : {}) })) onDone(); }}>Cancel booking</Btn></Footer>}>
      <div className="space-y-3">
        {cancel.error && <Alert variant="error">{cancel.error}</Alert>}
        <Input label="Penalty override (USD, optional)" type="number" min={0} step="0.01" value={penalty} onChange={(e) => setPenalty(e.target.value)} hint="Blank = standard schedule by days to departure. 0 = full refund." />
        <Textarea label="Reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  );
}

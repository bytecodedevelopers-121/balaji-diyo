import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Input } from "@/components/ui/Input";
import { PageModal as Modal } from "@/components/ui/PageModal";
import { Textarea } from "@/components/ui/Textarea";
import { AdminButton } from "@/components/b2b/admin-kit";
import { BalanceBar, PaymentHistoryList } from "@/components/b2b/BookingPayments";
import { bookingBalance, methodLabel } from "@/components/b2b/booking-money";
import { PROOF_STATUS_LABEL, formatDateTime, formatDay, formatMoney, fromCents, parseAmount, toCents } from "@/components/b2b/b2b-helpers";
import { LoadingBlock, ProofStatusPill, linkClass } from "@/components/b2b/ops-ui";
import { useB2BAction, useB2BBooking, usePaymentProof, useReceiptFile } from "@/hooks/queries/useB2BOps";
import { usePermission } from "@/hooks/usePermission";
import { b2bProofOps } from "@/services/b2b-ops.service";
import { getDetailedErrorMessage, getErrorMessage } from "@/lib/apiError";
import { openPrivateFile } from "@/lib/openFile";
import { toast } from "@/lib/toast";
import { PATHS } from "@/constants/PATHS";
import type { AnyB2BBooking, PaymentProof } from "@/types/b2b";

/** Checks one transfer receipt against the bank statement and approves or rejects it. */
export function ProofReview({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, error } = usePaymentProof(id);
  if (data) return <Review proof={data} onClose={onClose} />;
  return (
    <Modal isOpen onClose={onClose} title="Payment receipt" size="xl">
      {error ? <Alert variant="error" message={getErrorMessage(error, "This receipt could not be loaded.")} /> : <LoadingBlock label="Loading receipt" />}
    </Modal>
  );
}

function ReceiptPreview({ proof }: { proof: PaymentProof }) {
  const { data: blob, error, isLoading } = useReceiptFile(proof.id);
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  // Only the types agencies can upload are shown inline; anything else is left to the browser's own viewer.
  const kind = blob?.type === "application/pdf" ? "pdf" : /^image\/(jpeg|png|webp)$/.test(blob?.type ?? "") ? "image" : null;
  const open = () => { openPrivateFile(b2bProofOps.receiptUrl(proof.id)).catch((e) => toast.error(getErrorMessage(e, "The receipt could not be opened."))); };
  return (
    <section aria-label="Receipt" className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-xs text-slate-500">{proof.fileName}</p>
        <AdminButton variant="ghost" size="sm" onClick={open}><ExternalLink className="h-4 w-4" />Open full size</AdminButton>
      </div>
      <div className="flex min-h-64 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
        {isLoading ? <LoadingBlock label="Loading receipt" />
          : error ? <p className="p-6 text-center text-sm text-red-700">{getErrorMessage(error, "The receipt file could not be loaded.")}</p>
          : url && kind === "image" ? <img src={url} alt={`Receipt ${proof.referenceNo}`} className="max-h-[32rem] w-full object-contain" />
          : url && kind === "pdf" ? <iframe src={url} title={`Receipt ${proof.referenceNo}`} className="h-[32rem] w-full" />
          : <p className="p-6 text-center text-sm text-slate-500">No preview for this file type. Open it full size instead.</p>}
      </div>
    </section>
  );
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid grid-cols-[8.5rem_1fr] gap-3 py-2"><dt className="text-slate-500">{label}</dt><dd className="min-w-0 break-words text-slate-900">{children}</dd></div>
);

function Review({ proof, onClose }: { proof: PaymentProof; onClose: () => void }) {
  const canDecide = usePermission("update:b2b_finance") && proof.status === "PENDING";
  const canSeeBooking = usePermission("read:b2b_booking");
  const approve = useB2BAction((body: { receivedAmount?: number; note?: string }) => b2bProofOps.approve(proof.id, body));
  const reject = useB2BAction((reason: string) => b2bProofOps.reject(proof.id, reason));
  const [received, setReceived] = useState(proof.amount);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [amountError, setAmountError] = useState<string>();

  const bookingQuery = useB2BBooking(canSeeBooking ? proof.bookingId : null);
  const loaded: AnyB2BBooking | undefined = bookingQuery.data;
  const booking = loaded?.kind === "BOOKING" ? loaded : undefined;
  const balance = booking && bookingBalance(booking, proof.id);
  const money = (cents: number) => formatMoney(fromCents(cents), proof.currency);

  const amount = parseAmount(received);
  const applying = canDecide && amount ? toCents(amount) : 0;
  const left = balance ? balance.outstanding - applying : 0;
  const busy = approve.isPending || reject.isPending;
  const failure = approve.error ?? reject.error;

  const submit = () => {
    if (!amount) return setAmountError("Enter the amount you received, with at most 2 decimals.");
    if (toCents(amount) > toCents(proof.amount)) return setAmountError("This is more than the agency submitted. Approve the submitted amount and ask the agency to submit a receipt for the rest.");
    if (balance && toCents(amount) > balance.outstanding) return setAmountError(`Only ${money(balance.outstanding)} is still due on ${proof.bookingRef}. Approve that amount, or reject the receipt.`);
    setAmountError(undefined);
    approve.mutate({ ...(toCents(amount) !== toCents(proof.amount) ? { receivedAmount: amount } : {}), ...(note.trim() ? { note: note.trim() } : {}) }, { onSuccess: onClose });
  };

  return (
    <Modal isOpen onClose={() => { if (!busy) onClose(); }} size="xl" title={`Payment from ${proof.partner?.legalName ?? "agency"}`}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          {!rejecting && <AdminButton variant="secondary" onClick={onClose} disabled={busy}>Close</AdminButton>}
          {canDecide && !rejecting && <AdminButton variant="danger-outline" onClick={() => { approve.reset(); setRejecting(true); }} disabled={busy}>Reject</AdminButton>}
          {canDecide && !rejecting && <AdminButton onClick={submit} isLoading={approve.isPending}>Approve and apply to booking</AdminButton>}
          {canDecide && rejecting && <AdminButton variant="secondary" onClick={() => { reject.reset(); setRejecting(false); }} disabled={busy}>Back</AdminButton>}
          {canDecide && rejecting && <AdminButton variant="danger" disabled={reason.trim().length < 3} isLoading={reject.isPending} onClick={() => reject.mutate(reason.trim(), { onSuccess: onClose })}>Reject receipt</AdminButton>}
        </div>
      }>
      <div className="space-y-5 text-sm">
        {failure && <Alert variant="error" message={getDetailedErrorMessage(failure)} />}
        {!!proof.sameReference?.length && (
          <Alert variant="warning" message={`Reference ${proof.referenceNo} is also on ${proof.sameReference.map((p) => `${p.bookingRef} (${p.agency}, ${methodLabel(p.method)}, ${PROOF_STATUS_LABEL[p.status].toLowerCase()})`).join("; ")}. Check your statement: one transfer may have been claimed more than once.`} />
        )}
        <div className="grid gap-6 lg:grid-cols-2">
          <ReceiptPreview proof={proof} />
          <div className="space-y-5">
            <dl className="divide-y divide-slate-100">
              <Row label="Submitted amount"><span className="text-base font-semibold tabular-nums">{formatMoney(proof.amount, proof.currency)}</span></Row>
              {proof.receivedAmount && <Row label="Verified amount"><span className="font-semibold tabular-nums">{formatMoney(proof.receivedAmount, proof.currency)}</span></Row>}
              <Row label="Status"><ProofStatusPill status={proof.status} /></Row>
              <Row label="Reference"><span className="font-mono text-[13px]">{proof.referenceNo}</span></Row>
              <Row label="Method">{methodLabel(proof.method)}</Row>
              <Row label="Transfer date">{proof.transferredAt ? formatDay(proof.transferredAt) : "Not given"}</Row>
              <Row label="Submitted">{formatDateTime(proof.createdAt)}</Row>
              <Row label="Pays for">{canSeeBooking
                ? <Link to={PATHS.B2B_BOOKING_DETAIL(proof.bookingId)} className={linkClass}>Booking {proof.bookingRef}</Link>
                : `Booking ${proof.bookingRef}`}</Row>
              {proof.note && <Row label="Agency note">{proof.note}</Row>}
              {proof.reviewNote && <Row label="Review note">{proof.reviewNote}</Row>}
            </dl>
            {canDecide && !rejecting && (
              <div className="space-y-4 rounded-lg border border-slate-200 p-4">
                <Input label={`Amount received (${proof.currency})`} required inputMode="decimal" value={received} error={amountError} onChange={(e) => { setReceived(e.target.value); setAmountError(undefined); }} hint="Check this against your bank or remittance statement. Enter less if only part of it arrived." />
                <Input label="Note to the agency (optional)" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
            )}
            {canDecide && rejecting && <Textarea label="Reason (shown to the agency)" required rows={4} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} hint="At least 3 characters." autoFocus />}
          </div>
        </div>

        {canSeeBooking && (
          <section aria-label={`Booking ${proof.bookingRef}`} className="space-y-3 border-t border-slate-100 pt-5">
            <h2 className="text-sm font-semibold text-slate-900">Booking {proof.bookingRef}</h2>
            {bookingQuery.error ? <Alert variant="warning" message={`The booking's balance could not be loaded: ${getErrorMessage(bookingQuery.error)}`} />
              : !booking || !balance ? <LoadingBlock label="Loading booking balance" />
              : (
                <>
                  <BalanceBar balance={balance} currency={proof.currency} applying={applying} />
                  {applying > 0 && (left < 0
                    ? <Alert variant="error" message={`This is ${money(-left)} more than the ${money(balance.outstanding)} still due.`} />
                    : <Alert variant={left === 0 ? "success" : "info"} message={left === 0 ? "Approving this settles the booking in full." : `After approving, ${money(left)} stays due on this booking.`} />)}
                  <PaymentHistoryList booking={booking} currentProofId={proof.id} />
                </>
              )}
          </section>
        )}
      </div>
    </Modal>
  );
}

"use client";

import { useState } from "react";
import { portal, useAction } from "../lib/api";
import { Alert, ConfirmDialog, Textarea } from "./ui";
import type { AnyB2BBooking, B2BBooking } from "../types";

/** Cancel a departure booking, or withdraw a custom request. Shared by the bookings list and the booking page. */
export function CancelBookingDialog({ booking, open, onClose, onDone }: { booking: Pick<AnyB2BBooking, "id" | "kind" | "b2bStatus">; open: boolean; onClose: () => void; onDone: (result: B2BBooking) => void }) {
  const [reason, setReason] = useState("");
  const cancel = useAction((r?: string) => portal.send<B2BBooking>("POST", `bookings/${booking.id}/cancel`, { reason: r }), { success: booking.kind === "CUSTOM" ? "Request withdrawn" : "Booking cancelled" });
  const custom = booking.kind === "CUSTOM";
  const penalty = !custom && booking.b2bStatus !== "PENDING_APPROVAL" && booking.b2bStatus !== "CHANGES_REQUESTED";
  return (
    <ConfirmDialog open={open} onClose={onClose} danger title={custom ? "Withdraw this request?" : "Cancel this booking?"} confirmLabel={custom ? "Withdraw" : "Cancel booking"} loading={cancel.pending} error={cancel.error}
      onConfirm={async () => { const r = await cancel.run(reason.trim() || undefined); if (r) { setReason(""); onDone(r); onClose(); } }}>
      {penalty && <Alert variant="warning">A cancellation penalty may apply, based on how close the departure is: 30+ days free, 15–29 days 25%, 7–14 days 50%, under 7 days 100%. The refund goes back to where you paid from.</Alert>}
      <Textarea label="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
    </ConfirmDialog>
  );
}

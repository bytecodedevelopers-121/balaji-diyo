import { toCents } from "@/components/b2b/b2b-helpers";
import { PAYMENT_METHODS, type B2BBooking } from "@/types/b2b";

export const methodLabel = (m: string): string => PAYMENT_METHODS.find((x) => x.value === m)?.label ?? m;

export interface BookingBalance {
  total: number; paid: number; outstanding: number;
  /** Receipts still being checked. */
  pending: number; pendingCount: number;
  /** Verified payments received so far. */
  installments: number;
}

/** Where a booking stands, in cents. `excludeProofId` leaves out the receipt under review, so staff see the balance before it. */
export function bookingBalance(b: B2BBooking, excludeProofId?: string): BookingBalance {
  const waiting = (b.proofs ?? []).filter((p) => p.status === "PENDING" && p.id !== excludeProofId);
  return {
    total: toCents(b.netPayable), paid: toCents(b.amountPaid), outstanding: toCents(b.outstanding),
    pending: waiting.reduce((s, p) => s + toCents(p.amount), 0), pendingCount: waiting.length,
    installments: (b.payments ?? []).filter((p) => p.direction === "IN").length,
  };
}

export type HistoryRow = {
  key: string; id: string; at: string; title: string; ref: string; amount: string; currency: string; note: string | null;
  kind: "payment" | "refund" | "pending" | "rejected";
};

/** Every money movement on a booking, newest first. Approved receipts appear as the payment they created. */
export function paymentHistory(b: B2BBooking): HistoryRow[] {
  return [
    ...(b.payments ?? []).map((p): HistoryRow => ({
      key: `payment:${p.id}`, id: p.id, at: p.createdAt, ref: p.receiptNo, amount: p.amount, currency: p.currency, note: p.note,
      kind: p.direction === "OUT" ? "refund" : "payment",
      title: p.direction === "OUT" ? "Refund" : p.source === "WALLET" ? "Paid from wallet" : "Verified transfer",
    })),
    ...(b.proofs ?? []).filter((p) => p.status !== "APPROVED").map((p): HistoryRow => ({
      key: `proof:${p.id}`, id: p.id, at: p.createdAt, title: methodLabel(p.method), ref: p.referenceNo, amount: p.amount, currency: p.currency, note: p.reviewNote,
      kind: p.status === "PENDING" ? "pending" : "rejected",
    })),
  ].sort((a, b2) => b2.at.localeCompare(a.at));
}

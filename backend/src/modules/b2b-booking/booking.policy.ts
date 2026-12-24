import type { B2BPaymentStatus, LedgerDirection } from '@prisma/client';
import { Dec, ZERO } from '../b2b-common/b2b-money';

const DAY_MS = 86_400_000;

/**
 * Default cancellation schedule (share of the amount paid that is retained), by whole days
 * between cancellation and departure. Admins can override the penalty per cancellation.
 */
export const CANCELLATION_SCHEDULE: readonly { minDays: number; penaltyPct: number }[] = [
  { minDays: 30, penaltyPct: 0 },
  { minDays: 15, penaltyPct: 25 },
  { minDays: 7, penaltyPct: 50 },
  { minDays: 0, penaltyPct: 100 },
];

export const daysUntil = (start: Date, now: Date): number => Math.floor((start.getTime() - now.getTime()) / DAY_MS);

export const penaltyPctFor = (days: number): number =>
  CANCELLATION_SCHEDULE.find((s) => days >= s.minDays)?.penaltyPct ?? 100;

export interface Settlement {
  /** Net amount currently settled through the wallet (debits minus refunds). */
  wallet: Dec;
  walletPaid: Dec;
  refunded: Dec;
  /** Money held that did not come through the ledger (verified transfer receipts). */
  manual: Dec;
}

interface LedgerRow { direction: LedgerDirection; amount: Dec }

export const summariseSettlement = (rows: LedgerRow[]): Settlement => {
  let wallet = ZERO, walletPaid = ZERO, refunded = ZERO;
  for (const r of rows) {
    const amount = new Dec(r.amount.toString());
    if (r.direction === 'DEBIT') { wallet = wallet.plus(amount); walletPaid = walletPaid.plus(amount); }
    else { wallet = wallet.minus(amount); refunded = refunded.plus(amount); }
  }
  return { wallet, walletPaid, refunded, manual: ZERO };
};

/** Money status from what is owed vs. held. `retained` (cancellation penalty kept) is paid, not refundable. */
export const derivePaymentStatus = (net: Dec, held: Dec, hadRefund: boolean): B2BPaymentStatus => {
  if (held.lte(0)) return hadRefund ? 'REFUNDED' : 'UNPAID';
  if (hadRefund) return 'PARTIALLY_REFUNDED';
  return held.gte(net) ? 'PAID' : 'PARTIALLY_PAID';
};

import type { B2BPaymentStatus, LedgerAccount, LedgerDirection } from '@prisma/client';
import { Dec, ZERO, round2 } from '../b2b-common/b2b-money';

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
  /** Net amounts currently settled through each account (debits minus refunds). */
  wallet: Dec;
  credit: Dec;
  walletPaid: Dec;
  creditDrawn: Dec;
  refunded: Dec;
  /** Money held that did not come through the ledger (verified transfer receipts). */
  manual: Dec;
}

interface LedgerRow { account: LedgerAccount; direction: LedgerDirection; amount: Dec }

export const summariseSettlement = (rows: LedgerRow[]): Settlement => {
  let wallet = ZERO, credit = ZERO, walletPaid = ZERO, creditDrawn = ZERO, refunded = ZERO;
  for (const r of rows) {
    const amount = new Dec(r.amount.toString());
    const signed = r.direction === 'DEBIT' ? amount : amount.negated();
    if (r.account === 'WALLET') wallet = wallet.plus(signed); else credit = credit.plus(signed);
    if (r.direction === 'DEBIT') { if (r.account === 'WALLET') walletPaid = walletPaid.plus(amount); else creditDrawn = creditDrawn.plus(amount); }
    else refunded = refunded.plus(amount);
  }
  return { wallet, credit, walletPaid, creditDrawn, refunded, manual: ZERO };
};

/**
 * Splits a refund back across wallet/credit in proportion to how the booking was settled.
 * The credit share is capped at the credit currently in use (excess goes to the wallet) so a
 * refund can never push creditUsed below zero.
 */
export const allocateRefund = (amount: Dec, settled: Settlement, creditUsedNow: Dec): { wallet: Dec; credit: Dec } => {
  // Money that arrived by transfer goes back to the wallet — it was never on the credit line.
  const walletSide = settled.wallet.plus(settled.manual);
  const total = walletSide.plus(settled.credit);
  if (amount.lte(0)) return { wallet: ZERO, credit: ZERO };
  if (total.lte(0) || settled.credit.lte(0)) return { wallet: amount, credit: ZERO };
  const walletShare = round2(amount.times(walletSide).dividedBy(total));
  const credit = Dec.min(amount.minus(walletShare), creditUsedNow);
  return { wallet: amount.minus(credit), credit };
};


// ── Payment plan (advance + balance) ────────────────────────────────────────

export interface PlanTier { advancePct: Dec; balanceDueDays: number; advanceWindowHours: number }

export interface PaymentPlan {
  advanceRequired: Dec;
  advanceDueAt: Date;
  balanceDueAt: Date;
  /** The departure is too close for instalments: the whole price is due as the "advance". */
  fullUpfront: boolean;
}

/**
 * Splits `net` into an advance (the tier's share, due within its advance window) and a balance due
 * `balanceDueDays` before departure. If that balance date would already be before the advance deadline
 * the departure is too close for instalments, so everything is due up-front.
 */
export const planPayments = (net: Dec, tier: PlanTier, startDate: Date, now: Date): PaymentPlan => {
  const advanceDueAt = new Date(now.getTime() + tier.advanceWindowHours * 3_600_000);
  const balanceDueAt = new Date(startDate.getTime() - tier.balanceDueDays * DAY_MS);
  const share = round2(net.times(tier.advancePct).dividedBy(100));
  const fullUpfront = balanceDueAt.getTime() <= advanceDueAt.getTime() || share.gte(net) || share.lte(0);
  return fullUpfront
    ? { advanceRequired: net, advanceDueAt, balanceDueAt: advanceDueAt, fullUpfront: true }
    : { advanceRequired: share, advanceDueAt, balanceDueAt, fullUpfront: false };
};

/** Money status from what is owed vs. held. `retained` (cancellation penalty kept) is paid, not refundable. */
export const derivePaymentStatus = (net: Dec, held: Dec, hadRefund: boolean): B2BPaymentStatus => {
  if (held.lte(0)) return hadRefund ? 'REFUNDED' : 'UNPAID';
  if (hadRefund) return 'PARTIALLY_REFUNDED';
  return held.gte(net) ? 'PAID' : 'PARTIALLY_PAID';
};

export const isOverdue = (b: { paymentStatus: B2BPaymentStatus | null; b2bStatus: string | null; balanceDueAt: Date | null }, now: Date): boolean =>
  !!b.balanceDueAt && b.balanceDueAt.getTime() < now.getTime() && (b.paymentStatus === 'UNPAID' || b.paymentStatus === 'PARTIALLY_PAID')
  && (b.b2bStatus === 'CONFIRMED' || b.b2bStatus === 'AMENDMENT_REQUESTED' || b.b2bStatus === 'PENDING_PAYMENT');

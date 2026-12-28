import type { B2BPaymentStatus } from '@prisma/client';
import type { Dec } from '../b2b-common/b2b-money';

const DAY_MS = 86_400_000;

export const daysUntil = (start: Date, now: Date): number => Math.floor((start.getTime() - now.getTime()) / DAY_MS);

/** Payment status from what is owed and what has been received. */
export const derivePaymentStatus = (net: Dec, paid: Dec): B2BPaymentStatus => {
  if (paid.lte(0)) return 'UNPAID';
  return paid.gte(net) ? 'PAID' : 'PARTIALLY_PAID';
};

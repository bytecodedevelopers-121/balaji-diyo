import type { Prisma } from '@prisma/client';
import { BASE_CATALOG_CURRENCY, Dec, ZERO } from '../b2b-common/b2b-money';

/** Unpaid bookings of one currency, as grouped by the database. */
export interface DueGroup {
  currency: string | null;
  _count: { _all: number };
  _sum: { netPayable: Prisma.Decimal | null; amountPaid: Prisma.Decimal | null };
}

export interface CurrencyDue { currency: string; amount: Dec; count: number }

export interface PartnerDues {
  /** Owed in the agency's settlement currency (what its wallet can pay). */
  amount: Dec;
  count: number;
  /** Owed in any other currency: bookings made before the agency's currency was changed. Never added to `amount`. */
  other: CurrencyDue[];
}

/** Splits unpaid bookings into the settlement currency and the rest. A booking without a currency is a legacy USD one. */
export const splitDues = (groups: DueGroup[], settlementCurrency: string): PartnerDues => {
  const byCurrency = new Map<string, CurrencyDue>();
  for (const g of groups) {
    const currency = g.currency ?? BASE_CATALOG_CURRENCY;
    const row = byCurrency.get(currency) ?? { currency, amount: ZERO, count: 0 };
    row.amount = row.amount.plus(g._sum.netPayable ?? 0).minus(g._sum.amountPaid ?? 0);
    row.count += g._count._all;
    byCurrency.set(currency, row);
  }
  const own = byCurrency.get(settlementCurrency);
  return {
    amount: own?.amount ?? ZERO,
    count: own?.count ?? 0,
    other: [...byCurrency.values()].filter((d) => d.currency !== settlementCurrency).sort((a, b) => a.currency.localeCompare(b.currency)),
  };
};

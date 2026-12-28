import type { B2BBookingStatus, Prisma } from '@prisma/client';
import { BASE_CATALOG_CURRENCY, Dec, ZERO } from '../b2b-common/b2b-money';

/** A booking with everything that ever changed what is owed on it. */
export interface StatementBooking {
  id: string;
  bookingNumber: number;
  currency: string | null;
  netPayable: Prisma.Decimal | null;
  amountPaid: Prisma.Decimal;
  b2bStatus: B2BBookingStatus | null;
  createdAt: Date;
  updatedAt: Date;
  confirmedAt: Date | null;
  cancelledAt: Date | null;
  package: { title: string } | null;
  amendments: { priceDelta: Prisma.Decimal | null; resolvedAt: Date | null }[];
  b2bPayments: { receiptNo: string; amount: Prisma.Decimal; createdAt: Date }[];
}

export type StatementEntryType = 'BOOKING' | 'PRICE_CHANGE' | 'PAYMENT' | 'CANCELLED' | 'CREDIT_HELD' | 'ADJUSTMENT';

export interface StatementEntry {
  id: string;
  date: Date;
  type: StatementEntryType;
  bookingId: string;
  bookingRef: string;
  receiptNo: string | null;
  details: string;
  charge: Dec;
  credit: Dec;
  balance: Dec;
}

export interface StatementAccount {
  currency: string;
  opening: Dec;
  charged: Dec;
  /** Price changes, cancellations and overpayments moved to credit, netted (negative lowers the balance). */
  adjustments: Dec;
  received: Dec;
  closing: Dec;
  /** Paid above the price of live bookings at the end of the period. Not deducted from other bookings. */
  creditHeld: Dec;
  /** Payments kept on bookings cancelled by the end of the period. */
  retained: Dec;
  entries: StatementEntry[];
}

type Line = Omit<StatementEntry, 'balance'>;
type Event = { at: Date } & (
  | { kind: 'price'; delta: Dec }
  | { kind: 'paid'; amount: Dec; type: 'PAYMENT' | 'ADJUSTMENT'; receiptNo: string | null; details: string }
  | { kind: 'cancel' }
);

const sum = (xs: Dec[]): Dec => xs.reduce((a, b) => a.plus(b), ZERO);
const later = (a: Date, b: Date): Date => (a.getTime() >= b.getTime() ? a : b);

/** Everything that happened to a booking after it became due, in order, or null if it never became due. */
const history = (b: StatementBooking): { start: Date; price: Dec; events: Event[] } | null => {
  const payments = [...b.b2bPayments].sort((x, y) => x.createdAt.getTime() - y.createdAt.getTime());
  const cancelled = b.b2bStatus === 'CANCELLED';
  const confirmed = b.confirmedAt ?? payments[0]?.createdAt ?? (cancelled ? null : b.createdAt);
  if (!confirmed) return null;
  const start = payments[0] && payments[0].createdAt < confirmed ? payments[0].createdAt : confirmed;

  const changes = b.amendments.flatMap((a) => (a.resolvedAt && a.priceDelta && !a.priceDelta.isZero() ? [{ at: a.resolvedAt, delta: a.priceDelta }] : []));
  const events: Event[] = [
    ...changes.map((c) => ({ kind: 'price' as const, ...c })),
    ...payments.map((p) => ({ kind: 'paid' as const, at: p.createdAt, amount: p.amount, type: 'PAYMENT' as const, receiptNo: p.receiptNo, details: 'Payment received' })),
  ].sort((x, y) => x.at.getTime() - y.at.getTime());
  const last = events.reduce((d, e) => later(d, e.at), start);

  // Older bookings can hold a different amount than their payment rows add up to: money recorded before receipts
  // existed, or refunds whose rows were removed with the wallet.
  const unexplained = b.amountPaid.minus(sum(payments.map((p) => p.amount)));
  if (unexplained.gt(0)) events.unshift({ kind: 'paid', at: start, amount: unexplained, type: 'PAYMENT', receiptNo: null, details: 'Earlier payment (no receipt number)' });
  if (unexplained.lt(0)) events.push({ kind: 'paid', at: last, amount: unexplained, type: 'ADJUSTMENT', receiptNo: null, details: 'Earlier refund' });
  if (cancelled) events.push({ kind: 'cancel', at: later(b.cancelledAt ?? b.updatedAt, last) });

  return { start, price: (b.netPayable ?? ZERO).minus(sum(changes.map((c) => c.delta))), events };
};

/**
 * Replays one booking up to `until`. What is owed is never below zero, as everywhere else in the portal: money above
 * the price gets its own CREDIT_HELD line, so the lines always add up to the balance.
 */
const replay = (b: StatementBooking, until: Date): { lines: Line[]; creditHeld: Dec; retained: Dec } => {
  const h = history(b);
  const lines: Line[] = [];
  if (!h || h.start > until) return { lines, creditHeld: ZERO, retained: ZERO };
  const currency = b.currency ?? BASE_CATALOG_CURRENCY;
  const bookingRef = `BA-${b.bookingNumber}`;
  const push = (date: Date, type: StatementEntryType, delta: Dec, details: string, receiptNo: string | null = null): void => {
    lines.push({
      id: `${b.id}:${lines.length}`, date, type, bookingId: b.id, bookingRef, receiptNo, details,
      charge: delta.gt(0) ? delta : ZERO, credit: delta.lt(0) ? delta.negated() : ZERO,
    });
  };

  let price = h.price;
  let paid = ZERO;
  let live = true;
  const owed = (): Dec => (live && price.gt(paid) ? price.minus(paid) : ZERO);

  push(h.start, 'BOOKING', price, b.package ? `Booking approved: ${b.package.title}` : 'Booking approved');
  for (const e of h.events) {
    if (e.at > until) break;
    const before = owed();
    if (e.kind === 'cancel') {
      live = false;
      push(e.at, 'CANCELLED', before.negated(), paid.gt(0) ? `Booking cancelled. Payment retained: ${paid.toFixed(2)} ${currency}` : 'Booking cancelled');
      continue;
    }
    let delta: Dec;
    if (e.kind === 'price') {
      price = price.plus(e.delta);
      delta = e.delta;
      push(e.at, 'PRICE_CHANGE', delta, delta.gt(0) ? 'Price increased after an amendment' : 'Price reduced after an amendment');
    } else {
      paid = paid.plus(e.amount);
      delta = e.amount.negated();
      push(e.at, e.type, delta, e.details, e.receiptNo);
    }
    const held = owed().minus(before).minus(delta);
    if (!held.isZero()) push(e.at, 'CREDIT_HELD', held, held.gt(0) ? 'Overpayment held as credit' : 'Held credit used');
  }
  return { lines, creditHeld: live && paid.gt(price) ? paid.minus(price) : ZERO, retained: live ? ZERO : paid };
};

/** The agency's account for a period, one per currency (never added together); its settlement currency comes first. */
export const buildAccounts = (bookings: StatementBooking[], settlementCurrency: string, from: Date, to: Date): StatementAccount[] => {
  const byCurrency = new Map<string, StatementBooking[]>([[settlementCurrency, []]]);
  for (const b of bookings) {
    const currency = b.currency ?? BASE_CATALOG_CURRENCY;
    byCurrency.set(currency, [...(byCurrency.get(currency) ?? []), b]);
  }
  return [...byCurrency]
    .map(([currency, rows]): StatementAccount => {
      const replayed = rows.map((b) => replay(b, to));
      // Stable sort: lines of one booking at the same instant keep their order.
      const lines = replayed.flatMap((r) => r.lines).sort((a, b) => a.date.getTime() - b.date.getTime());
      const net = (xs: Line[]): Dec => xs.reduce((a, x) => a.plus(x.charge).minus(x.credit), ZERO);
      const opening = net(lines.filter((l) => l.date < from));
      const inPeriod = lines.filter((l) => l.date >= from);
      let balance = opening;
      const entries = inPeriod.map((l) => ({ ...l, balance: (balance = balance.plus(l.charge).minus(l.credit)) }));
      return {
        currency, opening, closing: balance, entries,
        charged: net(inPeriod.filter((l) => l.type === 'BOOKING')),
        received: net(inPeriod.filter((l) => l.type === 'PAYMENT')).negated().plus(0),
        adjustments: net(inPeriod.filter((l) => l.type !== 'BOOKING' && l.type !== 'PAYMENT')),
        creditHeld: sum(replayed.map((r) => r.creditHeld)),
        retained: sum(replayed.map((r) => r.retained)),
      };
    })
    .filter((a) => a.currency === settlementCurrency || a.entries.length > 0 || !a.opening.isZero() || !a.creditHeld.isZero() || !a.retained.isZero())
    .sort((a, b) => (a.currency === settlementCurrency ? -1 : b.currency === settlementCurrency ? 1 : a.currency.localeCompare(b.currency)));
};

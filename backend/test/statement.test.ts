import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Prisma } from '@prisma/client';
import { buildAccounts, type StatementBooking } from '../src/modules/b2b-settlement/statement';

const D = (n: number) => new Prisma.Decimal(n);
const day = (n: number) => new Date(Date.UTC(2026, 11, n));
let n = 0;
const booking = (over: Partial<StatementBooking> = {}): StatementBooking => {
  n += 1;
  return {
    id: `b${n}`, bookingNumber: 1000 + n, currency: 'USD', netPayable: D(100), amountPaid: D(0), b2bStatus: 'CONFIRMED',
    createdAt: day(1), updatedAt: day(1), confirmedAt: day(2), cancelledAt: null, package: null, amendments: [], b2bPayments: [], ...over,
  };
};
const paid = (d: number, amount: number) => ({ receiptNo: `RCT-${d}`, amount: D(amount), createdAt: day(d) });
const run = (rows: StatementBooking[], from = 1, to = 31, currency = 'USD') => buildAccounts(rows, currency, day(from), day(to));
const lines = (a: { entries: { type: string; charge: Prisma.Decimal; credit: Prisma.Decimal; balance: Prisma.Decimal }[] }) =>
  a.entries.map((e) => [e.type, e.charge.minus(e.credit).toNumber(), e.balance.toNumber()]);

test('entries before the period form the opening balance, and the summary adds up', () => {
  const [a] = run([
    booking({ amountPaid: D(30), b2bPayments: [paid(3, 10), paid(12, 20)] }),
    booking({ confirmedAt: day(11), netPayable: D(50) }),
    booking({ confirmedAt: day(20) }),
  ], 10, 15);
  assert.equal(a.opening.toNumber(), 90);
  assert.deepEqual(lines(a), [['BOOKING', 50, 140], ['PAYMENT', -20, 120]]);
  assert.equal(a.closing.toNumber(), 120);
  assert.ok(a.opening.plus(a.charged).plus(a.adjustments).minus(a.received).equals(a.closing));
});

test('a price cut below what was paid is held as credit, not taken off other bookings', () => {
  const cut = booking({ netPayable: D(70), amountPaid: D(100), b2bPayments: [paid(3, 100)], amendments: [{ priceDelta: D(-30), resolvedAt: day(5) }] });
  const [a] = run([cut, booking({ confirmedAt: day(6) })]);
  assert.deepEqual(lines(a), [['BOOKING', 100, 100], ['PAYMENT', -100, 0], ['PRICE_CHANGE', -30, -30], ['CREDIT_HELD', 30, 0], ['BOOKING', 100, 100]]);
  assert.equal(a.creditHeld.toNumber(), 30);
  assert.equal(a.closing.toNumber(), 100);
});

test('held credit is used when the price of the same booking rises again', () => {
  const [a] = run([booking({ netPayable: D(120), amountPaid: D(100), b2bPayments: [paid(3, 100)], amendments: [{ priceDelta: D(-30), resolvedAt: day(5) }, { priceDelta: D(50), resolvedAt: day(7) }] })]);
  assert.deepEqual(lines(a).slice(-2), [['PRICE_CHANGE', 50, 50], ['CREDIT_HELD', -30, 20]]);
  assert.deepEqual([a.creditHeld.toNumber(), a.closing.toNumber()], [0, 20]);
});

test('a cancellation clears the rest and keeps the payment; before its date the booking is still due', () => {
  const b = booking({ b2bStatus: 'CANCELLED', cancelledAt: day(20), amountPaid: D(40), b2bPayments: [paid(3, 40)] });
  assert.deepEqual([run([b], 1, 10)[0].closing.toNumber(), run([b], 1, 10)[0].retained.toNumber()], [60, 0]);
  const [a] = run([b]);
  assert.deepEqual(lines(a).at(-1), ['CANCELLED', -60, 0]);
  assert.equal(a.retained.toNumber(), 40);
});

test('a request rejected before approval never appears', () => {
  assert.deepEqual(run([booking({ b2bStatus: 'CANCELLED', confirmedAt: null, cancelledAt: day(3) })])[0].entries, []);
});

test('older bookings whose payment rows do not match the amount held still reconcile', () => {
  const [more] = run([booking({ amountPaid: D(100) })]);
  assert.deepEqual(lines(more), [['BOOKING', 100, 100], ['PAYMENT', -100, 0]]);
  const [less] = run([booking({ amountPaid: D(20), b2bPayments: [paid(3, 50)] })]);
  assert.deepEqual(lines(less).at(-1), ['ADJUSTMENT', 30, 80]);
});

test('currencies stay apart, settlement currency first, and a missing one is USD', () => {
  const accounts = run([booking({ currency: null }), booking({ currency: 'NPR', netPayable: D(5000) })], 1, 31, 'NPR');
  assert.deepEqual(accounts.map((a) => [a.currency, a.closing.toNumber()]), [['NPR', 5000], ['USD', 100]]);
  assert.deepEqual(run([], 1, 31, 'INR').map((a) => a.currency), ['INR']);
});

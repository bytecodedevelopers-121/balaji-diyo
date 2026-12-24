import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Prisma } from '@prisma/client';
import { splitDues } from '../src/modules/b2b-finance/dues';
import { assertCurrencyFree } from '../src/modules/b2b-admin/b2b-admin.service';

const D = (n: number | string) => new Prisma.Decimal(n);
const group = (currency: string | null, net: number, paid: number, n = 1) => ({ currency, _count: { _all: n }, _sum: { netPayable: D(net), amountPaid: D(paid) } });

test('dues are never added across currencies', () => {
  const dues = splitDues([group('NPR', 50_000, 10_000, 2), group('USD', 300, 0)], 'NPR');
  assert.equal(dues.amount.toString(), '40000');
  assert.equal(dues.count, 2);
  assert.deepEqual(dues.other.map((d) => [d.currency, d.amount.toString(), d.count]), [['USD', '300', 1]]);
});

test('a booking without a currency is a legacy USD one', () => {
  const dues = splitDues([group(null, 100, 0), group('USD', 50.5, 0.25)], 'USD');
  assert.equal(dues.amount.toString(), '150.25');
  assert.equal(dues.count, 2);
  assert.deepEqual(dues.other, []);
});

test('no unpaid bookings means nothing due', () => {
  const dues = splitDues([], 'INR');
  assert.equal(dues.amount.toString(), '0');
  assert.equal(dues.count, 0);
});

test('currency is frozen while any money is open', () => {
  const free = { walletBalance: D(0), unpaidBookings: 0, pendingProofs: 0 };
  assert.doesNotThrow(() => assertCurrencyFree(free));
  assert.throws(() => assertCurrencyFree({ ...free, walletBalance: D('0.01') }), /wallet balance/);
  assert.throws(() => assertCurrencyFree({ ...free, unpaidBookings: 2 }), /unpaid bookings \(2\)/);
  assert.throws(() => assertCurrencyFree({ ...free, pendingProofs: 1 }), /receipts/);
});

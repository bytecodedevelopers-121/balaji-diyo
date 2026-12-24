/**
 * Money rules against a real Postgres. Runs only with TEST_DATABASE_URL (an empty, migrated, disposable database);
 * it never falls back to DATABASE_URL.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: url ? false : 'TEST_DATABASE_URL is not set' };
if (url) {
  process.env.DATABASE_URL = url;
  process.env.JWT_SECRET = process.env.JWT_REFRESH_SECRET = 'test-only';
}

const DAY = 86_400_000;
const days = (n: number) => new Date(Date.now() + n * DAY);
const RUN = Date.now().toString(36);

let prisma: typeof import('../src/config/prisma').default;
let api: Server;
let base = '';
let packageId = '';
let n = 0;
const tokens: Record<string, string> = {};

const partner = (currency = 'USD', walletBalance = 0) =>
  prisma.b2BPartner.create({ data: { partnerCode: `T-${RUN}-${++n}`, legalName: `Agency ${n}`, email: `a${n}@example.test`, country: 'Nepal', currency, walletBalance } });

const booking = (b2bPartnerId: string, over: Record<string, unknown> = {}) =>
  prisma.booking.create({
    data: {
      packageId, startDate: days(20), endDate: days(25), numberOfTraveller: 2, fullName: 'Lead', email: 'lead@example.test', nationality: 'Nepal', countryCode: '+977',
      paymentOptions: 'wallet', totalPrice: 100, netPayable: 100, currency: 'USD', channel: 'B2B', b2bPartnerId, b2bStatus: 'CONFIRMED', paymentStatus: 'UNPAID', ...over,
    } as never,
  });

const custom = (b2bPartnerId: string, fullName: string, over: Record<string, unknown> = {}) =>
  prisma.customBooking.create({
    data: {
      packageId, startDate: days(5), numberOfTraveller: 1, channel: 'B2B', b2bPartnerId, b2bStatus: 'CONFIRMED',
      travellers: { create: { fullName, gender: 'F', email: `${fullName.toLowerCase()}@example.test`, nationality: 'Nepal', countryCode: '+977', isLead: true } }, ...over,
    } as never,
  });

const call = async (who: string, method: string, path: string, body?: unknown) => {
  const res = await fetch(base + path, { method, headers: { authorization: `Bearer ${tokens[who]}`, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const text = await res.text();
  return { status: res.status, headers: res.headers, text, json: text.startsWith('{') ? JSON.parse(text) : null };
};

before(async () => {
  if (!url) return;
  prisma = (await import('../src/config/prisma')).default;
  const { default: express } = await import('express');
  const { default: routes } = await import('../src/routes/index');
  const { errorHandler } = await import('../src/common/middleware/error.middleware');
  const jwt = (await import('jsonwebtoken')).default;

  const category = await prisma.category.create({ data: { title: `Dest ${RUN}`, type: { create: { key: `type-${RUN}`, name: "Destination" } } } as never });
  packageId = (await prisma.package.create({ data: { title: 'Kailash', price: 100, duration: 5, durationType: 'days', destinationId: category.id } as never })).id;

  const staff: Record<string, string[]> = {
    finance: ['read:b2b_partner', 'read:b2b_finance', 'update:b2b_finance', 'update:b2b_partner'],
    ops: ['read:b2b_partner', 'read:b2b_booking', 'update:b2b_booking', 'read:activity-log'],
  };
  for (const [name, perms] of Object.entries(staff)) {
    const links = [];
    for (const p of perms) {
      const [action, subject] = p.split(':') as [string, string];
      links.push(await prisma.permission.upsert({ where: { name: p }, update: {}, create: { action, subject, name: p }, select: { id: true } }));
    }
    const role = await prisma.role.create({ data: { name: `${name}-${RUN}`, permissions: { connect: links } } as never });
    const user = await prisma.user.create({ data: { email: `${name}-${RUN}@example.test`, password: 'x', firstName: name, lastName: 'T', roleId: role.id, isActive: true } as never });
    tokens[name] = jwt.sign({ userId: user.id, email: user.email }, 'test-only', { expiresIn: '10m' });
  }
  const app = express();
  app.use(express.json());
  app.use('/api', routes);
  app.use(errorHandler);
  await new Promise<void>((ok) => { api = app.listen(0, "127.0.0.1", () => ok()); });
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}/api/admin/b2b`;
});

after(async () => {
  if (!url) return;
  api?.close();
  await prisma.$disconnect();
});

const record = (id: string, body: Record<string, unknown>) => call('finance', 'POST', `/partners/${id}/settlements`, { kind: 'ADJUSTMENT', direction: 'CREDIT', description: 'Test credit', ...body });
const wallet = async (id: string) => (await prisma.b2BPartner.findUniqueOrThrow({ where: { id } })).walletBalance.toString();

test('a credit recorded as a settlement pays off unpaid bookings, exactly once', opts, async () => {
  const p = await partner();
  const b = await booking(p.id);
  const first = await record(p.id, { amount: '130', settlementRef: `ref-${p.id}` });
  assert.equal(first.status, 201, first.text);
  assert.equal(await wallet(p.id), '30');
  const paid = await prisma.booking.findUniqueOrThrow({ where: { id: b.id } });
  assert.equal(paid.paymentStatus, 'PAID');
  assert.equal(paid.amountPaid.toString(), '100');

  const again = await record(p.id, { amount: '130', settlementRef: `ref-${p.id}` });
  assert.equal(again.status, 200);
  assert.equal(await wallet(p.id), '30');
  assert.equal(await prisma.b2BLedgerEntry.count({ where: { partnerId: p.id } }), 2);
});

test('a reference already used for something else is refused, not reported as recorded', opts, async () => {
  const [a, b] = [await partner(), await partner()];
  const ref = `shared-${a.id}`;
  assert.equal((await record(a.id, { amount: '10', settlementRef: ref })).status, 201);
  assert.equal((await record(b.id, { amount: '10', settlementRef: ref })).status, 409);
  assert.equal((await record(a.id, { amount: '11', settlementRef: ref })).status, 409);
  assert.equal(await wallet(a.id), '10');
  assert.equal(await wallet(b.id), '0');
});

test('currency cannot change while a booking is unpaid, and can once nothing is open', opts, async () => {
  const p = await partner();
  const b = await booking(p.id, { b2bStatus: 'PENDING_APPROVAL' });
  const change = () => call('finance', 'PATCH', `/partners/${p.id}/decision`, { currency: 'NPR' });
  const blocked = await change();
  assert.equal(blocked.status, 409);
  assert.match(blocked.text, /unpaid bookings/);
  assert.equal((await prisma.b2BPartner.findUniqueOrThrow({ where: { id: p.id } })).currency, 'USD');
  await prisma.booking.update({ where: { id: b.id }, data: { b2bStatus: 'CANCELLED' } });
  const ok = await change();
  assert.equal(ok.status, 200, ok.text);
  assert.equal((await prisma.b2BPartner.findUniqueOrThrow({ where: { id: p.id } })).currency, 'NPR');
});

test('wallet summary and wallet list keep currencies apart', opts, async () => {
  const p = await partner('NPR');
  await booking(p.id, { netPayable: 5000, amountPaid: 1000, paymentStatus: 'PARTIALLY_PAID', currency: 'NPR' });
  await booking(p.id, { netPayable: 300 });
  const one = (await call('finance', 'GET', `/partners/${p.id}/wallet`)).json.data;
  const row = (await call('finance', 'GET', `/wallets?q=${p.partnerCode}`)).json.data.items.find((w: { id: string }) => w.id === p.id);
  for (const w of [one, row]) {
    assert.equal(w.amountDue, '4000');
    assert.equal(w.dueBookings, 1);
    assert.deepEqual(w.otherDues, [{ currency: 'USD', amount: '300', count: 1 }]);
  }
});

test('partner summary: figures, overdue, next departure, and sections hidden by permission', opts, async () => {
  const p = await partner('USD', 25);
  await booking(p.id, { startDate: days(-10), endDate: days(-5), b2bStatus: 'COMPLETED' });
  await booking(p.id, { netPayable: 50 });
  await booking(p.id, { b2bStatus: 'PENDING_APPROVAL' });
  const c1 = await custom(p.id, 'Maya');
  await prisma.b2BPaymentProof.create({ data: { partnerId: p.id, submittedById: 'u', method: 'ESEWA', referenceNo: `R-${p.id}`, amount: 40, currency: 'USD', fileUrl: 'x', fileName: 'x' } as never });

  const fin = (await call('finance', 'GET', `/partners/${p.id}/summary`)).json.data;
  assert.equal(fin.bookings, null);
  assert.equal(fin.finance.walletBalance, '25');
  assert.equal(fin.finance.due.amount, '150');
  assert.equal(fin.finance.due.count, 2);
  assert.equal(fin.finance.overdue.amount, '100');
  assert.deepEqual(fin.finance.proofsPending, { count: 1, amount: [{ currency: 'USD', amount: '40' }] });

  const ops = (await call('ops', 'GET', `/partners/${p.id}/summary`)).json.data;
  assert.equal(ops.finance, null);
  assert.equal(ops.bookings.awaitingApproval, 1);
  assert.equal(ops.bookings.nextDeparture.id, c1.id);
  assert.equal(ops.bookings.nextDeparture.kind, 'CUSTOM');
  assert.equal((await call('ops', 'GET', '/partners/nope/summary')).status, 404);
});

test('statement CSV needs the finance permission and lists only that agency', opts, async () => {
  const [a, b] = [await partner(), await partner()];
  await record(a.id, { amount: '12.5', description: 'Mine' });
  await record(b.id, { amount: '99', description: 'Other agency' });
  assert.equal((await call('ops', 'GET', `/partners/${a.id}/settlements/export`)).status, 403);
  const res = await call('finance', 'GET', `/partners/${a.id}/settlements/export`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /text\/csv/);
  assert.match(res.text, /12\.5.*Mine/);
  assert.doesNotMatch(res.text, /Other agency/);
});

test('statement counts wallet instalments when a paid booking is cancelled', opts, async () => {
  const p = await partner();
  const b = await booking(p.id, { commissionAmount: 10 });
  await record(p.id, { amount: '100' });
  // Cancelled with half refunded: half is kept as penalty and half the commission is reversed.
  await prisma.booking.update({ where: { id: b.id }, data: { b2bStatus: 'CANCELLED' } });
  await prisma.b2BLedgerEntry.create({ data: { partnerId: p.id, direction: 'CREDIT', entryType: 'REFUND_CREDIT', amount: 50, currency: 'USD', balanceAfter: 50, referenceType: 'BOOKING', referenceId: b.id } });
  const s = (await call('finance', 'GET', `/settlements?partnerId=${p.id}`)).json.data;
  assert.equal(s.ledger.cancellationPenaltiesRetained, '50');
  assert.equal(s.commission.reversed, '5');
});

test('custom booking filters: traveller, reference, package, dates, and filters that cannot match', opts, async () => {
  const p = await partner();
  const maya = await custom(p.id, 'Maya');
  await custom(p.id, 'Ravi');
  const list = async (qs: string) => (await call('ops', 'GET', `/bookings?kind=CUSTOM&partnerId=${p.id}&${qs}`)).json.data.items.map((x: { id: string }) => x.id);
  assert.equal((await list('')).length, 2);
  assert.deepEqual(await list('q=maya'), [maya.id]);
  assert.deepEqual(await list(`q=CUSTOM-${maya.id.slice(-6).toUpperCase()}`), [maya.id]);
  assert.equal((await list(`packageId=${packageId}`)).length, 2);
  assert.equal((await list('packageId=other')).length, 0);
  assert.equal((await list('to=2020-01-01')).length, 0);
  assert.equal((await list('due=true')).length, 0);
});

test('overview receivables include completed trips that are still unpaid', opts, async () => {
  const total = async () => Number((await call('finance', 'GET', '/reports/overview')).json.data.money.receivable.find((m: { currency: string }) => m.currency === 'INR')?.amount ?? 0);
  const was = await total();
  const p = await partner('INR');
  await booking(p.id, { currency: 'INR', netPayable: 700, b2bStatus: 'COMPLETED' });
  assert.equal((await total()) - was, 700);
});

test('unpaid bookings are listed by travel date, others newest first', opts, async () => {
  const p = await partner();
  const late = await booking(p.id, { startDate: days(40) });
  const soon = await booking(p.id, { startDate: days(3) });
  const middle = await booking(p.id, { startDate: days(20) });
  const ids = async (q: string) => (await call('ops', 'GET', `/bookings?partnerId=${p.id}${q}`)).json.data.items.map((b: { id: string }) => b.id);
  assert.deepEqual(await ids('&due=true'), [soon.id, middle.id, late.id]);
  assert.deepEqual(await ids(''), [middle.id, soon.id, late.id]);
});

test('booking decisions appear in the agency audit log, including entries written before the fix', opts, async () => {
  const p = await partner();
  const other = await partner();
  const b = await booking(p.id, { b2bStatus: 'PENDING_APPROVAL' });
  assert.equal((await call('ops', 'POST', `/bookings/${b.id}/reject`, { reason: 'No seats left' })).status, 200);
  await prisma.activityLog.create({ data: { loggerType: 'admin', loggerId: 'x', actionKey: 'booking.approved', partnerId: 'an-old-booking-id', actionData: { partnerId: p.id } } });
  const keys = async (id: string) => (await call('ops', 'GET', `/audit-log?partnerId=${id}`)).json.data.items.map((e: { actionKey: string }) => e.actionKey).sort();
  assert.deepEqual(await keys(p.id), ['booking.approved', 'booking.rejected']);
  assert.deepEqual(await keys(other.id), []);
});

test('statement counts completed bookings and bookings sent back for changes', opts, async () => {
  const p = await partner();
  await booking(p.id, { b2bStatus: 'COMPLETED', netPayable: 80, commissionAmount: 20 });
  await booking(p.id, { b2bStatus: 'CHANGES_REQUESTED' });
  const s = (await call('finance', 'GET', `/settlements?partnerId=${p.id}`)).json.data;
  assert.equal(s.bookings.byStatus.COMPLETED.count, 1);
  assert.equal(s.bookings.totals.count, 2);
  assert.equal(s.bookings.totals.netPayable, '80');
  assert.equal(s.commission.earned, '20');
});

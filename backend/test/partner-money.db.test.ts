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

const partner = (currency = 'USD') =>
  prisma.b2BPartner.create({ data: { partnerCode: `T-${RUN}-${++n}`, legalName: `Agency ${n}`, email: `a${n}@example.test`, country: 'Nepal', currency } });

const booking = (b2bPartnerId: string, over: Record<string, unknown> = {}) =>
  prisma.booking.create({
    data: {
      packageId, startDate: days(20), endDate: days(25), numberOfTraveller: 2, fullName: 'Lead', email: 'lead@example.test', nationality: 'Nepal', countryCode: '+977',
      paymentOptions: 'B2B_TRANSFER', totalPrice: 100, netPayable: 100, currency: 'USD', channel: 'B2B', b2bPartnerId, b2bStatus: 'CONFIRMED', paymentStatus: 'UNPAID', ...over,
    } as never,
  });

const custom = (b2bPartnerId: string, fullName: string, over: Record<string, unknown> = {}) =>
  prisma.customBooking.create({
    data: {
      packageId, startDate: days(5), numberOfTraveller: 1, channel: 'B2B', b2bPartnerId, b2bStatus: 'CONFIRMED',
      travellers: { create: { fullName, gender: 'F', email: `${fullName.toLowerCase()}@example.test`, nationality: 'Nepal', countryCode: '+977', isLead: true } }, ...over,
    } as never,
  });

/** Puts the compulsory passport page on file for every traveller of a booking (adding one traveller if it has none) or custom request. */
const passports = async (bookingId: string) => {
  const c = await prisma.customBooking.findUnique({ where: { id: bookingId }, include: { travellers: true } });
  const doc = { bookingId, partnerId: 'x', docType: 'PASSPORT_FRONT' as const, fileUrl: 'x', fileName: 'x' };
  if (c) return prisma.b2BTravellerDocument.createMany({ data: c.travellers.map((t) => ({ ...doc, customTravellerId: t.id })) });
  if (!(await prisma.traveller.count({ where: { bookingId } }))) await prisma.traveller.create({ data: { bookingId, fullName: 'Lead', email: 'l@example.test', nationality: 'Nepal', countryCode: '+977', isLead: true } });
  const rows = await prisma.traveller.findMany({ where: { bookingId } });
  return prisma.b2BTravellerDocument.createMany({ data: rows.map((t) => ({ ...doc, travellerId: t.id })) });
};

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

const proof = (partnerId: string, bookingId: string, amount: number, currency = 'USD') =>
  prisma.b2BPaymentProof.create({ data: { partnerId, bookingId, submittedById: 'u', method: 'ESEWA', referenceNo: `P-${RUN}-${++n}`, amount, currency, fileUrl: 'x', fileName: 'x' } });
const approve = (id: string, body: Record<string, unknown> = {}) => call('finance', 'POST', `/payment-proofs/${id}/approve`, body);
const pay = async (partnerId: string, bookingId: string, amount: number) => {
  const res = await approve((await proof(partnerId, bookingId, amount)).id);
  assert.equal(res.status, 200, res.text);
};
const read = (id: string) => prisma.booking.findUniqueOrThrow({ where: { id }, include: { invoice: true } });

test('verified receipts pay a booking in instalments, each exactly once', opts, async () => {
  const p = await partner();
  const b = await booking(p.id);
  const first = await proof(p.id, b.id, 60);
  assert.equal((await approve(first.id, { receivedAmount: '40' })).status, 200);
  assert.equal((await approve(first.id)).status, 409);
  assert.deepEqual([(await read(b.id)).paymentStatus, (await read(b.id)).amountPaid.toString()], ['PARTIALLY_PAID', '40']);
  assert.equal((await approve((await proof(p.id, b.id, 61)).id)).status, 409); // more than is due
  await pay(p.id, b.id, 60);
  assert.deepEqual([(await read(b.id)).paymentStatus, (await read(b.id)).amountPaid.toString()], ['PAID', '100']);
  assert.equal(await prisma.b2BBookingPayment.count({ where: { bookingId: b.id } }), 2);
});

test('approving a request leaves the full price due', opts, async () => {
  const p = await partner();
  const departure = await prisma.departure.create({ data: { packageId, departureDate: days(20), departureCost: 100, departureStatus: 'available' } as never });
  const b = await booking(p.id, { b2bStatus: 'PENDING_APPROVAL', departureId: departure.id });
  const res = await call('ops', 'POST', `/bookings/${b.id}/approve`, {});
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json.data.outstanding, '100');
  assert.equal(res.json.data.invoice.invoiceStatus, 0);
  await pay(p.id, b.id, 100);
  assert.equal((await read(b.id)).invoice?.invoiceStatus, 1);
});

test('a custom request is approved at the agreed price', opts, async () => {
  const p = await partner();
  const c = await custom(p.id, 'Tara', { b2bStatus: 'PENDING_APPROVAL' });
  assert.equal((await call('ops', 'POST', `/bookings/${c.id}/approve`, {})).status, 400);
  const early = await call('ops', 'POST', `/bookings/${c.id}/approve`, { netPayable: '500' });
  assert.equal(early.status, 409);
  assert.match(early.text, /Passport photo page missing for Tara/);
  await passports(c.id);
  const res = await call('ops', 'POST', `/bookings/${c.id}/approve`, { netPayable: '500' });
  assert.equal(res.status, 200, res.text);
  assert.deepEqual([res.json.data.b2bStatus, res.json.data.netPayable], ['CONFIRMED', '500']);
});

test('cancelling clears what is due and keeps the payment already received', opts, async () => {
  const p = await partner();
  const b = await booking(p.id);
  await pay(p.id, b.id, 30);
  const res = await call('ops', 'POST', `/bookings/${b.id}/cancel`, { reason: 'Client withdrew' });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json.data.outstanding, '0');
  assert.equal(res.json.data.amountPaid, '30');
  assert.equal((await call('finance', 'GET', `/partners/${p.id}/summary`)).json.data.finance.due.amount, '0');
});

test('a booking may be paid above its price after an amendment lowers it, and owes nothing', opts, async () => {
  const p = await partner();
  const b = await booking(p.id, { netPayable: 70, amountPaid: 100, paymentStatus: 'PAID' });
  assert.equal((await call('ops', 'GET', `/bookings/${b.id}`)).json.data.outstanding, '0');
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

test('settlement list and statement keep currencies apart', opts, async () => {
  const p = await partner('NPR');
  await booking(p.id, { netPayable: 5000, amountPaid: 1000, paymentStatus: 'PARTIALLY_PAID', currency: 'NPR' });
  await booking(p.id, { netPayable: 300 });
  const row = (await call('finance', 'GET', '/settlements?perPage=100')).json.data.items.find((w: { id: string }) => w.id === p.id);
  assert.equal(row.amountDue, '4000');
  assert.equal(row.dueBookings, 1);
  assert.deepEqual(row.otherDues, [{ currency: 'USD', amount: '300', count: 1 }]);
  const { due } = (await call('finance', 'GET', `/settlements?partnerId=${p.id}`)).json.data;
  assert.deepEqual([due.amount, due.count, due.other], [row.amountDue, row.dueBookings, row.otherDues]);
});

test('partner summary: figures, overdue, next departure, and sections hidden by permission', opts, async () => {
  const p = await partner('USD');
  await booking(p.id, { startDate: days(-10), endDate: days(-5), b2bStatus: 'COMPLETED' });
  const open = await booking(p.id, { netPayable: 50 });
  await booking(p.id, { b2bStatus: 'PENDING_APPROVAL' });
  const c1 = await custom(p.id, 'Maya');
  await proof(p.id, open.id, 40);

  const fin = (await call('finance', 'GET', `/partners/${p.id}/summary`)).json.data;
  assert.equal(fin.bookings, null);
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
  const [mine, other] = [await booking(a.id), await booking(b.id)];
  await pay(a.id, mine.id, 12.5);
  await pay(b.id, other.id, 99);
  assert.equal((await call('ops', 'GET', `/partners/${a.id}/settlements/export`)).status, 403);
  const res = await call('finance', 'GET', `/partners/${a.id}/settlements/export`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /text\/csv/);
  assert.match(res.text, new RegExp(`PAYMENT,BA-${mine.bookingNumber},RCT-\\d+,Payment received,,12\\.50,87\\.50`));
  assert.doesNotMatch(res.text, new RegExp(`BA-${other.bookingNumber}\\b`));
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

interface Line { type: string; charge: string; credit: string; balance: string }
interface Receipt { status: string; receiptNo: string | null; reviewNote: string | null; reviewedBy?: string }
const statement = async (id: string, qs = '') => (await call('finance', 'GET', `/settlements?partnerId=${id}${qs}`)).json.data;
const lines = (entries: Line[]) => entries.map((e) => [e.type, e.charge, e.credit, e.balance]);

test('statement: approval, part payment and cancellation, with every receipt whatever its outcome', opts, async () => {
  const p = await partner();
  const departure = await prisma.departure.create({ data: { packageId, departureDate: days(20), departureCost: 100, departureStatus: 'available' } as never });
  const b = await booking(p.id, { b2bStatus: 'PENDING_APPROVAL', departureId: departure.id });
  const refused = await booking(p.id, { b2bStatus: 'PENDING_APPROVAL' });
  assert.deepEqual((await statement(p.id)).accounts[0].entries, []);
  assert.equal((await call('ops', 'POST', `/bookings/${refused.id}/reject`, { reason: 'Full' })).status, 200);
  assert.equal((await call('ops', 'POST', `/bookings/${b.id}/approve`, {})).status, 200);
  await pay(p.id, b.id, 40);
  const bad = await proof(p.id, b.id, 10);
  assert.equal((await call('finance', 'POST', `/payment-proofs/${bad.id}/reject`, { reason: 'Not in the bank' })).status, 200);
  await proof(p.id, b.id, 5);

  let s = await statement(p.id);
  assert.deepEqual(lines(s.accounts[0].entries), [['BOOKING', '100', '0', '100'], ['PAYMENT', '0', '40', '60']]);
  assert.equal(s.accounts[0].closing, s.due.amount);
  const receipts: Receipt[] = s.receipts;
  assert.deepEqual(receipts.map((r) => r.status).sort(), ['APPROVED', 'PENDING', 'REJECTED']);
  const rejected = receipts.find((r) => r.status === 'REJECTED');
  assert.deepEqual([rejected?.reviewNote, rejected?.reviewedBy, rejected?.receiptNo], ['Not in the bank', 'finance T', null]);
  assert.match(receipts.find((r) => r.status === 'APPROVED')?.receiptNo ?? '', /^RCT-/);
  assert.equal(JSON.stringify(s).includes('fileUrl'), false);

  assert.equal((await call('ops', 'POST', `/bookings/${b.id}/cancel`, { reason: 'Client withdrew' })).status, 200);
  s = await statement(p.id);
  assert.deepEqual(lines(s.accounts[0].entries).at(-1), ['CANCELLED', '0', '60', '0']);
  assert.deepEqual([s.accounts[0].retained, s.accounts[0].closing, s.due.amount], ['40', '0', '0']);
});

test('the agency sees its own statement, without reviewer names', opts, async () => {
  const jwt = (await import('jsonwebtoken')).default;
  const p = await partner();
  await pay(p.id, (await booking(p.id)).id, 25);
  const permission = await prisma.permission.upsert({ where: { name: 'read:portal_finance' }, update: {}, create: { action: 'read', subject: 'portal_finance', name: 'read:portal_finance' } });
  const role = await prisma.role.create({ data: { name: `payer-${RUN}`, permissions: { connect: { id: permission.id } } } as never });
  const user = await prisma.user.create({ data: { email: `payer-${RUN}@example.test`, password: 'x', firstName: 'P', lastName: 'T', roleId: role.id, isActive: true, b2bPartnerId: p.id } as never });
  tokens.payer = jwt.sign({ userId: user.id, email: user.email }, 'test-only', { expiresIn: '10m' });
  const res = await call('payer', 'GET', '/../../b2b/settlements/summary');
  assert.equal(res.status, 200, res.text);
  assert.deepEqual([res.json.data.accounts[0].closing, res.json.data.receipts.length], ['75', 1]);
  assert.equal('reviewedBy' in res.json.data.receipts[0] || 'reviewedById' in res.json.data.receipts[0], false);
  const csv = await call('payer', 'GET', '/../../b2b/settlements/export');
  assert.equal(csv.status, 200);
  assert.doesNotMatch(csv.text, /reviewed_by|finance T/);
});

test('an agency booking always waits for staff approval, which takes the seats and makes it due', opts, async () => {
  const jwt = (await import('jsonwebtoken')).default;
  const p = await partner();
  await prisma.b2BPartner.update({ where: { id: p.id }, data: { status: 'ACTIVE' } });
  const permission = await prisma.permission.upsert({ where: { name: 'create:portal_booking' }, update: {}, create: { action: 'create', subject: 'portal_booking', name: 'create:portal_booking' } });
  const role = await prisma.role.create({ data: { name: `agent-${RUN}`, permissions: { connect: { id: permission.id } } } as never });
  const user = await prisma.user.create({ data: { email: `agent-${RUN}@example.test`, password: 'x', firstName: 'A', lastName: 'T', roleId: role.id, isActive: true, b2bPartnerId: p.id } as never });
  tokens.agent = jwt.sign({ userId: user.id, email: user.email }, 'test-only', { expiresIn: '10m' });
  await prisma.package.update({ where: { id: packageId }, data: { b2bNetPrice: 100 } as never });
  const departure = await prisma.departure.create({ data: { packageId, departureDate: days(20), departureCost: 100, departureStatus: 'available', totalSeats: 5 } as never });
  const body = { departureId: departure.id, paxCount: 1, travellers: [{ fullName: 'Guest', email: 'g@example.test', nationality: 'Nepal', countryCode: '+977', mobileNumber: '9800000000', passportNo: 'P1234567' }] };

  assert.equal((await call('agent', 'POST', '/../../b2b/bookings/instant', body)).status, 404);
  for (const blank of [{ mobileNumber: undefined }, { mobileNumber: '  ' }, { passportNo: undefined }, { passportNo: '' }])
    assert.equal((await call('agent', 'POST', '/../../b2b/bookings/on-request', { kind: 'DEPARTURE', ...body, travellers: [{ ...body.travellers[0], ...blank }] })).status, 400);
  const made = await call('agent', 'POST', '/../../b2b/bookings/on-request', { kind: 'DEPARTURE', ...body });
  assert.equal(made.status, 201, made.text);
  assert.deepEqual([made.json.data.b2bStatus, made.json.data.outstanding], ['PENDING_APPROVAL', '0']);
  const seats = async () => (await prisma.booking.findUniqueOrThrow({ where: { id: made.json.data.id } })).seatsTaken;
  const before = await seats();
  const early = await call('ops', 'POST', `/bookings/${made.json.data.id}/approve`, {});
  assert.equal(early.status, 409);
  assert.match(early.text, /Passport photo page missing for Guest/);
  assert.equal(await seats() ?? 0, 0);
  await passports(made.json.data.id);
  const approved = await call('ops', 'POST', `/bookings/${made.json.data.id}/approve`, {});
  assert.equal(approved.status, 200, approved.text);
  assert.deepEqual([approved.json.data.b2bStatus, approved.json.data.outstanding], ['CONFIRMED', '100']);
  assert.deepEqual([before ?? 0, await seats()], [0, 1]);
});

test('an amendment saved before mobile and passport were compulsory can still be approved', opts, async () => {
  const p = await partner();
  await prisma.package.update({ where: { id: packageId }, data: { b2bNetPrice: 100 } as never });
  const departure = await prisma.departure.create({ data: { packageId, departureDate: days(20), departureCost: 100, departureStatus: 'available', totalSeats: 5 } as never });
  const b = await booking(p.id, { b2bStatus: 'AMENDMENT_REQUESTED', departureId: departure.id, numberOfTraveller: 1 });
  await prisma.b2BBookingAmendment.create({ data: { bookingId: b.id, payload: { paxCount: 1, travellers: [{ fullName: 'Old', email: 'o@example.test', nationality: 'Nepal', countryCode: '+977' }] } } });
  const res = await call('ops', 'POST', `/bookings/${b.id}/amendment/resolve`, { action: 'APPROVE' });
  assert.equal(res.status, 200, res.text);
});

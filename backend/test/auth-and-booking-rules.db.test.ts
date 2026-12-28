/**
 * Sign-in protection and booking rules against a real Postgres. Runs only with TEST_DATABASE_URL (an empty, migrated,
 * disposable database); it never falls back to DATABASE_URL.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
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
const RUN = `${Date.now().toString(36)}r`;
const PASSWORD = 'Start#1234';

let prisma: typeof import('../src/config/prisma').default;
let api: Server;
let base = '';
let packageId = '';
let partnerId = '';
let passwordHash = '';
let sign: (user: { id: string; email: string }) => string;
let staff = '';
let agent = '';
let n = 0;

const call = async (token: string, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const form = body instanceof FormData;
  const res = await fetch(base + path, {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body && !form ? { 'content-type': 'application/json' } : {}), ...headers },
    ...(body ? { body: form ? body : JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  return { status: res.status, text, cookie: /refreshToken=[^;]+/.exec(res.headers.get('set-cookie') ?? '')?.[0] ?? '', json: text.startsWith('{') ? JSON.parse(text) : null };
};
const login = (email: string, password: string) => call('', 'POST', '/auth/login', { email, password });
const refresh = (cookie: string) => call('', 'POST', '/auth/refresh', undefined, { cookie });

const user = async (perms: string[], over: Record<string, unknown> = {}) => {
  const connect = [];
  for (const p of perms) {
    const [action, subject] = p.split(':') as [string, string];
    connect.push(await prisma.permission.upsert({ where: { name: p }, update: {}, create: { action, subject, name: p }, select: { id: true } }));
  }
  const id = `${++n}-${RUN}`;
  const role = await prisma.role.create({ data: { name: `role-${id}`, permissions: { connect } } as never });
  return prisma.user.create({ data: { email: `u${id}@example.test`, password: passwordHash, firstName: 'U', lastName: 'T', roleId: role.id, isActive: true, ...over } as never });
};
const departure = (over: Record<string, unknown> = {}) =>
  prisma.departure.create({ data: { packageId, departureDate: days(20), departureCost: 100, departureStatus: 'available', ...over } as never });
const booking = (over: Record<string, unknown> = {}) =>
  prisma.booking.create({
    data: {
      packageId, startDate: days(20), endDate: days(25), numberOfTraveller: 1, fullName: 'Lead', email: 'lead@example.test', nationality: 'Nepal', countryCode: '+977',
      paymentOptions: 'B2B_TRANSFER', totalPrice: 100, netPayable: 100, currency: 'USD', channel: 'B2B', b2bPartnerId: partnerId, b2bStatus: 'CONFIRMED', paymentStatus: 'UNPAID', ...over,
    } as never,
  });

before(async () => {
  if (!url) return;
  prisma = (await import('../src/config/prisma')).default;
  const { default: express } = await import('express');
  const { default: cookieParser } = await import('cookie-parser');
  const { default: routes } = await import('../src/routes/index');
  const { errorHandler } = await import('../src/common/middleware/error.middleware');
  const jwt = (await import('jsonwebtoken')).default;
  passwordHash = await (await import('bcrypt')).default.hash(PASSWORD, 4);
  sign = (u) => jwt.sign({ userId: u.id, email: u.email }, 'test-only', { expiresIn: '10m' });

  const category = await prisma.category.create({ data: { title: `Dest ${RUN}`, type: { create: { key: `type-${RUN}`, name: 'Destination' } } } as never });
  packageId = (await prisma.package.create({ data: { title: 'Mustang', price: 100, duration: 5, durationType: 'days', destinationId: category.id } as never })).id;
  partnerId = (await prisma.b2BPartner.create({ data: { partnerCode: `R-${RUN}`, legalName: 'Rules Agency', email: `r-${RUN}@example.test`, country: 'Nepal', currency: 'USD', status: 'ACTIVE' } })).id;
  await prisma.b2BPartnerPackagePrice.create({ data: { partnerId, packageId, priceUsd: 100 } });
  staff = sign(await user(['read:b2b_booking', 'update:b2b_booking', 'update:user']));
  agent = sign(await user(['read:portal_booking', 'create:portal_booking', 'create:portal_finance'], { b2bPartnerId: partnerId }));

  const app = express();
  app.use(cookieParser());
  app.use(express.json());
  app.use('/api', routes);
  app.use(errorHandler);
  await new Promise<void>((ok) => { api = app.listen(0, '127.0.0.1', () => ok()); });
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}/api`;
});

after(async () => {
  if (!url) return;
  api?.close();
  // Receipts saved for this run's agency.
  const { PRIVATE_ROOT } = await import('../src/config/storage');
  if (partnerId) await fs.rm(path.join(PRIVATE_ROOT, 'b2b-payment-proofs', partnerId), { recursive: true, force: true });
  await prisma.$disconnect();
});

test('nobody can create an account anonymously', opts, async () => {
  const role = await prisma.role.findFirstOrThrow();
  const email = `intruder-${RUN}@example.test`;
  const res = await call('', 'POST', '/auth/register', { email, password: PASSWORD, firstName: 'I', lastName: 'N', roleId: role.id, isSuperAdmin: true });
  assert.equal(res.status, 404, res.text);
  assert.equal(await prisma.user.count({ where: { email } }), 0);
});

test('repeated wrong passwords lock that account only', opts, async () => {
  const [a, b] = [await user([]), await user([])];
  for (let i = 0; i < 20; i++) assert.equal((await login(a.email, 'Wrong#1234')).status, 401);
  assert.equal((await login(a.email.toUpperCase(), PASSWORD)).status, 429);
  assert.equal((await login(b.email, PASSWORD)).status, 200);
});

test('changing a password ends other sessions and keeps the current one', opts, async () => {
  const u = await user([]);
  const [here, elsewhere] = [await login(u.email, PASSWORD), await login(u.email, PASSWORD)];
  assert.equal((await refresh(elsewhere.cookie)).status, 200);
  const changed = await call(here.json.data.accessToken, 'PATCH', '/users/me/password', { currentPassword: PASSWORD, newPassword: 'Second#1234' });
  assert.equal(changed.status, 200, changed.text);
  assert.equal((await refresh(changed.cookie)).status, 200);
  assert.equal((await refresh(elsewhere.cookie)).status, 401);
});

test('a role without booking permission cannot read bookings or clients', opts, async () => {
  const b = await booking();
  const none = sign(await user(['read:portal_team'], { b2bPartnerId: partnerId }));
  for (const path of ['/b2b/bookings', `/b2b/bookings/${b.id}`, '/b2b/clients']) {
    assert.equal((await call(none, 'GET', path)).status, 403, path);
    assert.equal((await call(agent, 'GET', path)).status, 200, path);
  }
  const payer = sign(await user(['create:portal_finance'], { b2bPartnerId: partnerId }));
  assert.equal((await call(payer, 'GET', '/b2b/bookings')).status, 200);
  assert.equal((await call(payer, 'GET', '/b2b/clients')).status, 403);
});

test('a request cannot be approved onto a cancelled or departed trip', opts, async () => {
  const approve = async (over: Record<string, unknown>) => {
    const b = await booking({ b2bStatus: 'PENDING_APPROVAL', departureId: (await departure(over)).id });
    return (await call(staff, 'POST', `/admin/b2b/bookings/${b.id}/approve`, {})).status;
  };
  assert.equal(await approve({ departureStatus: 'Cancelled' }), 409);
  assert.equal(await approve({ departureDate: days(-1) }), 409);
  assert.equal(await approve({ departureStatus: 'closed' }), 200); // staff may still fill a closed trip
});

test('moving to a later trip re-checks passports already on the booking', opts, async () => {
  const [soon, later] = [await departure(), await departure({ departureDate: days(200) })];
  const make = async (passportExpiry: Date) => {
    const b = await booking({
      departureId: soon.id, b2bStatus: 'AMENDMENT_REQUESTED',
      travellers: { create: { fullName: 'Tara', gender: 'F', email: 't@example.test', nationality: 'Nepali', countryCode: '+977', mobileNumber: '9800000000', isLead: true, passportNo: 'P1234567', passportExpiry } },
    });
    await prisma.b2BBookingAmendment.create({ data: { bookingId: b.id, reason: 'Later', payload: { departureId: later.id }, requestedById: 'u' } });
    return call(staff, 'POST', `/admin/b2b/bookings/${b.id}/amendment/resolve`, { action: 'APPROVE' });
  };
  const refused = await make(days(300));
  assert.equal(refused.status, 422, refused.text);
  assert.match(refused.json.message, /passport/i);
  const moved = await make(days(900));
  assert.equal(moved.status, 200, moved.text);
});

test('custom requests refuse past dates and passports that expire too soon', opts, async () => {
  const request = (startDate: Date, passportExpiry: Date) => call(agent, 'POST', '/b2b/bookings/on-request', {
    kind: 'CUSTOM', packageId, startDate: startDate.toISOString().slice(0, 10),
    travellers: [{ fullName: 'Tara', gender: 'Female', email: 't@example.test', nationality: 'Nepali', countryCode: '+977', mobileNumber: '9800000000', isLead: true, passportNo: 'P1234567', passportExpiry: passportExpiry.toISOString().slice(0, 10) }],
  });
  const past = await request(days(-3), days(900));
  assert.equal(past.status, 400, past.text);
  const expiring = await request(days(30), days(60));
  assert.equal(expiring.status, 422, expiring.text);
  assert.match(expiring.json.message, /passport/i);
  const ok = await request(days(30), days(900));
  assert.equal(ok.status, 201, ok.text);
});

test('receipts sent at the same moment cannot exceed the balance', opts, async () => {
  const b = await booking();
  const send = (i: number) => {
    const form = new FormData();
    form.set('bookingId', b.id); form.set('method', 'ESEWA'); form.set('referenceNo', `R-${RUN}-${i}`); form.set('amount', '100');
    form.set('receipt', new Blob([Buffer.from('%PDF-1.4\n%%EOF\n')], { type: 'application/pdf' }), 'receipt.pdf');
    return call(agent, 'POST', '/b2b/payments/proofs', form);
  };
  const results = await Promise.all([1, 2, 3, 4].map(send));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409, 409, 409], results.map((r) => r.text).join('\n'));
  assert.equal(await prisma.b2BPaymentProof.count({ where: { bookingId: b.id } }), 1);
});

test('database errors never expose their internals', opts, async () => {
  const res = await call(agent, 'GET', '/b2b/bookings/%00');
  assert.ok(res.status >= 400 && res.status < 500, res.text);
  assert.doesNotMatch(res.json.message, /prisma|invocation|column|\.ts/i);
});

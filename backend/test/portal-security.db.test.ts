/**
 * Sessions, client addresses, sign-in limits and agency scoping against a real Postgres. Runs only with
 * TEST_DATABASE_URL (an empty, migrated, disposable database); it never falls back to DATABASE_URL.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { sessionToken } from './session-token';

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: url ? false : 'TEST_DATABASE_URL is not set' };
if (url)
  Object.assign(process.env, { DATABASE_URL: url, JWT_SECRET: 'test-only', JWT_REFRESH_SECRET: 'test-only', PORTAL_PROXY_SECRET: 'portal-secret', SMTP_HOST: '' });

const RUN = `${Date.now().toString(36)}s`;
const PASSWORD = 'Start#1234';
const portal = (ip: string, secret = 'portal-secret') => ({ 'x-portal-client-ip': ip, 'x-portal-secret': secret });

let prisma: typeof import('../src/config/prisma').default;
let api: Server;
let base = '';
let hash = '';
let packageId = '';
let agencies: string[] = [];
let n = 0;

const call = async (method: string, route: string, o: { token?: string; body?: unknown; headers?: Record<string, string> } = {}) => {
  const form = o.body instanceof FormData;
  const res = await fetch(base + route, {
    method,
    headers: { ...(o.token ? { authorization: `Bearer ${o.token}` } : {}), ...(o.body && !form ? { 'content-type': 'application/json' } : {}), ...o.headers },
    ...(o.body ? { body: form ? (o.body as FormData) : JSON.stringify(o.body) } : {}),
  });
  const text = await res.text();
  return { status: res.status, text, cookie: /refreshToken=[^;]+/.exec(res.headers.get('set-cookie') ?? '')?.[0] ?? '', json: text.startsWith('{') ? JSON.parse(text) : null };
};
const login = (email: string, password: string, headers = {}) => call('POST', '/auth/login', { body: { email, password }, headers });

const agencyUser = async (b2bRole: 'AGENCY_ADMIN' | 'SALES_MARKETING', b2bPartnerId: string, over: Record<string, unknown> = {}) => {
  const { ensurePartnerRole } = await import('../src/modules/b2b-common/b2b-permissions');
  const role = await ensurePartnerRole(prisma, b2bRole);
  return prisma.user.create({ data: { email: `s${++n}-${RUN}@example.test`, password: hash, firstName: 'S', roleId: role.id, b2bPartnerId, b2bRole, ...over } });
};

before(async () => {
  if (!url) return;
  prisma = (await import('../src/config/prisma')).default;
  const { default: app } = await import('../src/app');
  hash = await (await import('bcrypt')).default.hash(PASSWORD, 4);
  for (const k of ['a', 'b'])
    agencies.push((await prisma.b2BPartner.create({ data: { partnerCode: `S${k}-${RUN}`, legalName: `Agency ${k}`, email: `${k}-${RUN}@example.test`, country: 'Nepal', currency: 'USD', status: 'ACTIVE' } })).id);
  const category = await prisma.category.create({ data: { title: `D ${RUN}`, type: { create: { key: `t-${RUN}`, name: 'Destination' } } } as never });
  packageId = (await prisma.package.create({ data: { title: 'Mustang', price: 100, duration: 5, durationType: 'days', destinationId: category.id } as never })).id;
  await new Promise<void>((ok) => { api = app.listen(0, '127.0.0.1', () => ok()); });
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}/api`;
});

after(async () => {
  if (!url) return;
  api?.close();
  const { PRIVATE_ROOT } = await import('../src/config/storage');
  for (const id of agencies) await fs.rm(path.join(PRIVATE_ROOT, 'b2b-payment-proofs', id), { recursive: true, force: true });
  await prisma.$disconnect();
});

test('F-09: signing out ends that session only, for both tokens', opts, async () => {
  const u = await agencyUser('AGENCY_ADMIN', agencies[0]!);
  const [one, two] = [await login(u.email, PASSWORD), await login(u.email, PASSWORD)];
  const token = one.json.data.accessToken;
  assert.equal((await call('GET', '/b2b/dues', { token })).status, 200);
  assert.equal((await call('POST', '/auth/logout', { headers: { cookie: one.cookie } })).status, 200);
  assert.equal((await call('GET', '/b2b/dues', { token })).status, 401);
  assert.equal((await call('POST', '/auth/refresh', { headers: { cookie: one.cookie } })).status, 401);
  assert.equal((await call('GET', '/b2b/dues', { token: two.json.data.accessToken })).status, 200);
  // The access token alone is enough to end a session.
  await call('POST', '/auth/logout', { token: two.json.data.accessToken });
  assert.equal((await call('POST', '/auth/refresh', { headers: { cookie: two.cookie } })).status, 401);
});

test('F-09: a token without a session, or with an expired one, is refused', opts, async () => {
  const u = await agencyUser('AGENCY_ADMIN', agencies[0]!);
  const live = await sessionToken(prisma, u);
  const jwt = (await import('jsonwebtoken')).default;
  assert.equal((await call('GET', '/b2b/dues', { token: jwt.sign({ userId: u.id, email: u.email }, 'test-only') })).status, 401);
  assert.equal((await call('GET', '/b2b/dues', { token: live })).status, 200);
  await prisma.userSession.updateMany({ where: { userId: u.id }, data: { expiresAt: new Date(0) } });
  assert.equal((await call('GET', '/b2b/dues', { token: live })).status, 401);
});

test('F-01: role members are counted within the agency', opts, async () => {
  const [a, b] = [`c-${RUN}`, `d-${RUN}`];
  const mk = (k: string) => prisma.b2BPartner.create({ data: { partnerCode: k, legalName: k, email: `${k}@example.test`, country: 'Nepal', currency: 'USD', status: 'ACTIVE' } });
  const [mine, other] = [(await mk(a)).id, (await mk(b)).id];
  const admin = await agencyUser('AGENCY_ADMIN', mine);
  await agencyUser('AGENCY_ADMIN', mine, { deletedAt: new Date() });
  await agencyUser('AGENCY_ADMIN', other);
  const res = await call('GET', '/b2b/team/roles', { token: await sessionToken(prisma, admin) });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.json.data.roles.find((r: { name: string }) => r.name === 'B2B Agency Admin').members, 1);
});

test('F-10: a sales user sees only their own activity', opts, async () => {
  const [admin, sales] = [await agencyUser('AGENCY_ADMIN', agencies[0]!), await agencyUser('SALES_MARKETING', agencies[0]!)];
  await login(admin.email, PASSWORD);
  const { json } = await login(sales.email, PASSWORD);
  const log = await call('GET', '/b2b/audit-log', { token: json.data.accessToken });
  const text = log.text;
  assert.equal(log.status, 200, text);
  assert.ok(text.includes(sales.id) && !text.includes(admin.id), text);
});

test('F-03/F-02: the visitor address is logged for uploads, and a reference reused under another method is flagged', opts, async () => {
  const [a] = agencies as [string];
  const admin = await agencyUser('AGENCY_ADMIN', a);
  const token = await sessionToken(prisma, admin);
  const png = await (await import('sharp')).default({ create: { width: 8, height: 8, channels: 3, background: 'red' } }).png().toBuffer();
  const pay = async (method: string, headers: Record<string, string>) => {
    const day = (d: number) => new Date(Date.now() + d * 86_400_000);
    const b = await prisma.booking.create({
      data: {
        packageId, startDate: day(20), endDate: day(25), numberOfTraveller: 1, fullName: 'L', email: 'l@example.test', nationality: 'Nepal', countryCode: '+977',
        paymentOptions: 'B2B_TRANSFER', totalPrice: 100, netPayable: 100, currency: 'USD', channel: 'B2B', b2bPartnerId: a, b2bStatus: 'CONFIRMED', paymentStatus: 'UNPAID',
      } as never,
    });
    const body = new FormData();
    for (const [k, v] of Object.entries({ bookingId: b.id, method, referenceNo: `R9999-${RUN}`, amount: '50' })) body.set(k, v);
    body.set('receipt', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'r.png');
    const res = await call('POST', '/b2b/payments/proofs', { token, body, headers });
    return { ...res, bookingRef: `BA-${b.bookingNumber}` };
  };
  const first = await pay('BANK_TRANSFER', portal('203.0.113.7'));
  assert.equal(first.status, 201, first.text);
  const second = await pay('ESEWA', portal('203.0.113.9', 'wrong'));
  assert.equal(second.status, 201, second.text);
  assert.equal((await pay('ESEWA', {})).status, 409); // same method stays blocked

  const logs = await prisma.activityLog.findMany({ where: { loggerId: admin.id, actionKey: 'payment_proof.submitted' }, orderBy: { createdAt: 'asc' } });
  assert.equal(logs[0]?.ipAddress, '203.0.113.7');
  assert.match(logs[1]?.ipAddress ?? '', /127\.0\.0\.1$/); // a forged address is ignored

  const permission = await prisma.permission.upsert({ where: { name: 'read:b2b_finance' }, update: {}, create: { action: 'read', subject: 'b2b_finance', name: 'read:b2b_finance' } });
  const role = await prisma.role.create({ data: { name: `fin-${RUN}`, permissions: { connect: { id: permission.id } } } });
  const staff = await prisma.user.create({ data: { email: `fin-${RUN}@example.test`, password: hash, roleId: role.id } });
  const seen = await call('GET', `/admin/b2b/payment-proofs/${second.json.data.id}`, { token: await sessionToken(prisma, staff) });
  assert.equal(seen.status, 200, seen.text);
  assert.deepEqual(seen.json.data.sameReference, [{ id: first.json.data.id, method: 'BANK_TRANSFER', status: 'PENDING', agency: 'Agency a', bookingRef: first.bookingRef }]);
});

test('F-11: ten failures block an account whatever address they come from', opts, async () => {
  const u = await agencyUser('AGENCY_ADMIN', agencies[0]!);
  for (let i = 1; i <= 10; i++) assert.equal((await login(u.email, 'Wrong#1234', portal(`198.51.100.${i}`))).status, 401);
  assert.equal((await login(u.email, PASSWORD, portal('198.51.100.99'))).status, 429);
});

test('F-11: fifty failures across accounts block that address only, and unknown accounts are logged', opts, async () => {
  const u = await agencyUser('AGENCY_ADMIN', agencies[0]!);
  for (let i = 0; i < 50; i++) assert.equal((await login(`nobody${i}-${RUN}@example.test`, 'Wrong#1234', portal('192.0.2.1'))).status, 401);
  assert.equal((await login(u.email, PASSWORD, portal('192.0.2.1'))).status, 429);
  assert.equal((await login(u.email, PASSWORD, portal('192.0.2.2'))).status, 200);
  assert.equal(await prisma.activityLog.count({ where: { loggerType: 'system', actionKey: 'auth.login_failed', ipAddress: '192.0.2.1' } }), 50);
});

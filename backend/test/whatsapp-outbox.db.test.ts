/**
 * Booking alerts over WhatsApp against a real Postgres. Runs only with TEST_DATABASE_URL (an empty, migrated,
 * disposable database); it never falls back to DATABASE_URL. Nothing is sent: the worker gets a fake transport.
 */
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { WhatsAppTemplateMessage } from '../src/lib/whatsapp';
import { sessionToken } from './session-token';

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: url ? false : 'TEST_DATABASE_URL is not set' };
if (url)
  Object.assign(process.env, {
    DATABASE_URL: url, JWT_SECRET: 'test-only', JWT_REFRESH_SECRET: 'test-only', SMTP_HOST: '',
    WHATSAPP_ENABLED: 'true', WHATSAPP_PHONE_NUMBER_ID: '111', WHATSAPP_ACCESS_TOKEN: 'tok', WHATSAPP_BOOKING_TEMPLATE: 'tpl', WHATSAPP_PAYMENT_TEMPLATE: 'pay',
    WHATSAPP_ADMIN_RECIPIENTS: '+9779800000001,+9779800000002', WHATSAPP_APP_SECRET: 'shh', WHATSAPP_WEBHOOK_VERIFY_TOKEN: 'verify-me',
  });

const RUN = Date.now().toString(36);
let prisma: typeof import('../src/config/prisma').default;
let wa: typeof import('../src/modules/whatsapp');
let lib: typeof import('../src/lib/whatsapp');
let api: Server;
let base = '';
let token = '';
let packageId = '';
let departureId = '';
let partnerId = '';

const traveller = { fullName: 'Guest Secret', gender: 'F', email: 'guest@example.test', nationality: 'Nepal', countryCode: '+977', mobileNumber: '9800000000', passportNo: 'P1234567' };
const submit = async (body: Record<string, unknown>) => {
  const res = await fetch(`${base}/b2b/bookings/on-request`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ travellers: [traveller], specialRequirement: 'Call Guest Secret', ...body }) });
  return { status: res.status, json: (await res.json()) as { data: { id: string } } };
};
const rows = () => prisma.whatsAppMessage.findMany({ orderBy: [{ createdAt: 'asc' }, { recipient: 'asc' }] });
const queue = (n: number, over: Record<string, unknown> = {}) =>
  prisma.whatsAppMessage.createMany({ data: Array.from({ length: n }, (_, i) => ({ template: 'tpl', language: 'en_US', recipient: `97798${i}`, bodyParams: ['a'], buttonParam: 'x', ...over })) });
const worker = (deliver: (m: WhatsAppTemplateMessage) => Promise<string>, isConfigured = true) =>
  new wa.WhatsAppOutboxService(new wa.WhatsAppOutboxRepository(prisma), { isConfigured, deliver });
const hook = async (statuses: unknown[], secret = 'shh') => {
  const body = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ id: '1', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', statuses } }] }] }, null, 1);
  const res = await fetch(`${base}/webhooks/whatsapp`, { method: 'POST', body, headers: { 'content-type': 'application/json', 'x-hub-signature-256': `sha256=${createHmac('sha256', secret).update(body).digest('hex')}` } });
  return res.status;
};
const update = (status: string, over: Record<string, unknown> = {}) => ({ id: 'wamid.1', status, timestamp: '1798700000', recipient_id: '977', ...over });

before(async () => {
  if (!url) return;
  prisma = (await import('../src/config/prisma')).default;
  wa = await import('../src/modules/whatsapp');
  lib = await import('../src/lib/whatsapp');
  const { default: app } = await import('../src/app');

  const category = await prisma.category.create({ data: { title: `WA ${RUN}`, type: { create: { key: `wa-${RUN}`, name: 'Destination' } } } as never });
  packageId = (await prisma.package.create({ data: { title: 'Kailash', price: 100, b2bNetPrice: 100, duration: 5, durationType: 'days', destinationId: category.id } as never })).id;
  departureId = (await prisma.departure.create({ data: { packageId, departureDate: new Date(Date.now() + 20 * 86_400_000), departureCost: 100, departureStatus: 'available', totalSeats: 50 } as never })).id;
  const partner = await prisma.b2BPartner.create({ data: { partnerCode: `W-${RUN}`, legalName: 'Himal & Sons', email: 'wa@example.test', country: 'Nepal', currency: 'USD', status: 'ACTIVE' } });
  partnerId = partner.id;
  const connect = [];
  for (const subject of ['portal_booking', 'portal_finance'])
    connect.push(await prisma.permission.upsert({ where: { name: `create:${subject}` }, update: {}, create: { action: 'create', subject, name: `create:${subject}` }, select: { id: true } }));
  const role = await prisma.role.create({ data: { name: `wa-agent-${RUN}`, permissions: { connect } } as never });
  const user = await prisma.user.create({ data: { email: `wa-${RUN}@example.test`, password: 'x', firstName: 'Asha', lastName: 'Rai', roleId: role.id, isActive: true, b2bPartnerId: partner.id } as never });
  token = await sessionToken(prisma, user);
  await new Promise<void>((ok) => { api = app.listen(0, '127.0.0.1', () => ok()); });
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}/api`;
});
beforeEach(async () => { if (url) await prisma.whatsAppMessage.deleteMany(); });
after(async () => {
  if (!url) return;
  api?.close();
  const { PRIVATE_ROOT } = await import('../src/config/storage');
  if (partnerId) await fs.rm(path.join(PRIVATE_ROOT, 'b2b-payment-proofs', partnerId), { recursive: true, force: true });
  await prisma.$disconnect();
});

test('a booking and a custom request each alert every staff number, without traveller details', opts, async () => {
  const made = await submit({ kind: 'DEPARTURE', departureId, paxCount: 1 });
  assert.equal(made.status, 201);
  const booked = await rows();
  assert.deepEqual(booked.map((r) => r.recipient), ['9779800000001', '9779800000002']);
  assert.deepEqual([booked[0]!.template, booked[0]!.buttonParam, booked[0]!.relatedId], ['tpl', made.json.data.id, made.json.data.id]);
  const [ref, agency, pkg, date, pax, price, ...rest] = booked[0]!.bodyParams;
  assert.deepEqual([agency, pkg, pax, price, rest.length], ['Himal & Sons', 'Kailash', '1', 'USD 100.00', 0]);
  assert.match(date!, /^\d{1,2} [A-Z][a-z]+ \d{4}$/);
  assert.match(ref!, /^BA-\d+$/);

  assert.equal((await submit({ kind: 'CUSTOM', packageId, startDate: new Date(Date.now() + 9 * 86_400_000).toISOString().slice(0, 10) })).status, 201);
  const all = await rows();
  assert.equal(all.length, 4);
  assert.match(all[2]!.bodyParams[0]!, /^CUSTOM-/);
  assert.equal(all[2]!.bodyParams[5], 'To be quoted');
  assert.doesNotMatch(JSON.stringify(all), /Guest Secret|P1234567|guest@example|9800000000/);
});

test('a submitted payment alerts staff once; a refused duplicate does not', opts, async () => {
  const b = await prisma.booking.create({ data: {
    packageId, startDate: new Date(Date.now() + 20 * 86_400_000), endDate: new Date(Date.now() + 25 * 86_400_000), numberOfTraveller: 1, fullName: 'Guest Secret', email: 'guest@example.test', nationality: 'Nepal', countryCode: '+977',
    paymentOptions: 'B2B_TRANSFER', totalPrice: 2800, netPayable: 2800, currency: 'USD', channel: 'B2B', b2bPartnerId: partnerId, b2bStatus: 'CONFIRMED', paymentStatus: 'UNPAID',
  } as never });
  const pay = () => {
    const form = new FormData();
    for (const [k, v] of Object.entries({ bookingId: b.id, method: 'KHALTI', referenceNo: `K-${RUN}`, amount: '1400' })) form.set(k, v);
    form.set('receipt', new Blob([Buffer.from('%PDF-1.4\n%%EOF\n')], { type: 'application/pdf' }), 'receipt.pdf');
    return fetch(`${base}/b2b/payments/proofs`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: form });
  };
  const made = await pay();
  assert.equal(made.status, 201);
  const { id } = ((await made.json()) as { data: { id: string } }).data;
  assert.equal((await pay()).status, 409);
  const queued = await rows();
  assert.deepEqual(queued.map((r) => [r.recipient, r.template, r.buttonParam]), [['9779800000001', 'pay', id], ['9779800000002', 'pay', id]]);
  assert.deepEqual(queued[0]!.bodyParams, ['Himal & Sons', `BA-${b.bookingNumber}`, 'USD 1,400.00', 'Khalti', 'USD 2,800.00']);
});

test('a refused booking and a rolled-back transaction queue nothing', opts, async () => {
  assert.equal((await submit({ kind: 'DEPARTURE', departureId, paxCount: 2 })).status, 400);
  await assert.rejects(prisma.$transaction(async (tx) => {
    assert.equal(await wa.enqueueWhatsApp(tx, { template: 't', language: 'en', recipients: ['1'], bodyParams: [], buttonParam: 'x', relatedId: 'x' }), 1);
    throw new Error('later step failed');
  }));
  assert.equal((await rows()).length, 0);
});

test('two workers at once send every message exactly once; a disabled one sends nothing', opts, async () => {
  await queue(23);
  assert.equal(await worker(async () => assert.fail('must not send'), false).processDue(), 0);
  const sent: string[] = [];
  const deliver = async (m: WhatsAppTemplateMessage) => { await new Promise((ok) => setTimeout(ok, 5)); sent.push(m.reference); return `wamid.${m.reference}`; };
  const counts = await Promise.all([worker(deliver).processDue(), worker(deliver).processDue()]);
  assert.deepEqual([counts[0]! + counts[1]!, sent.length, new Set(sent).size], [23, 23, 23]);
  assert.ok((await rows()).every((r) => r.status === 'SENT' && r.sentAt && r.providerMessageId === `wamid.${r.id}`));
});

test('temporary failures are retried until the limit; permanent ones stop at once', opts, async () => {
  await queue(1);
  const down = worker(async () => { throw new lib.WhatsAppError('token expired', true, 190); });
  for (let i = 1; i <= wa.MAX_ATTEMPTS; i++) {
    await down.processDue();
    await down.processDue(); // not due yet
    const row = (await rows())[0]!;
    assert.deepEqual([row.attemptCount, row.status, row.lastError], [i, i === wa.MAX_ATTEMPTS ? 'FAILED' : 'PENDING', 'token expired']);
    await prisma.whatsAppMessage.updateMany({ data: { nextAttemptAt: new Date(0) } });
  }
  await prisma.whatsAppMessage.deleteMany();
  await queue(1);
  await worker(async () => { throw new lib.WhatsAppError('no such template', false, 132001); }).processDue();
  assert.deepEqual((await rows()).map((r) => [r.status, r.attemptCount]), [['FAILED', 1]]);
});

test('delivery updates only move forward, whatever order they arrive in', opts, async () => {
  await queue(1, { status: 'SENT', providerMessageId: 'wamid.1' });
  assert.equal(await hook([{ nonsense: true }, update('read')]), 200);
  assert.equal(await hook([update('delivered'), update('sent'), update('failed'), update('played')]), 200);
  const row = (await rows())[0]!;
  assert.deepEqual([row.status, row.readAt?.getTime(), row.lastError], ['READ', 1798700000000, null]);
});

test('an update that beats our own record of the send is matched by reference and not overwritten', opts, async () => {
  await queue(1);
  await worker(async (m) => {
    assert.equal(await hook([update('delivered', { id: 'wamid.fast', biz_opaque_callback_data: m.reference })]), 200);
    return 'wamid.fast';
  }).processDue();
  const row = (await rows())[0]!;
  assert.deepEqual([row.status, row.providerMessageId], ['DELIVERED', 'wamid.fast']);
});

test('a failed delivery is recorded with its reason', opts, async () => {
  await queue(1, { status: 'SENT', providerMessageId: 'wamid.1' });
  await hook([update('failed', { errors: [{ code: 131026, title: 'Undeliverable', error_data: { details: 'Not on WhatsApp' } }] })]);
  const row = (await rows())[0]!;
  assert.deepEqual([row.status, row.lastError], ['FAILED', 'WhatsApp error 131026: Undeliverable | Not on WhatsApp']);
});

test('the webhook refuses unsigned calls and wrong verify tokens; other events are accepted and ignored', opts, async () => {
  await queue(1, { status: 'SENT', providerMessageId: 'wamid.1' });
  assert.equal(await hook([update('read')], 'wrong'), 401);
  assert.equal((await fetch(`${base}/webhooks/whatsapp`, { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } })).status, 401);
  assert.equal((await fetch(`${base}/webhooks/whatsapp`, { method: 'POST' })).status, 401);
  assert.equal((await rows())[0]!.status, 'SENT');
  assert.equal(await hook([]), 200);
  const verify = (t: string) => fetch(`${base}/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${t}&hub.challenge=12345`);
  const ok = await verify('verify-me');
  assert.deepEqual([ok.status, await ok.text()], [200, '12345']);
  assert.equal((await verify('nope')).status, 403);
});

test('clean-up gives up on old alerts and deletes 90-day-old rows', opts, async () => {
  const ago = (d: number) => new Date(Date.now() - d * 86_400_000);
  await queue(1, { recipient: '1' });
  await queue(1, { recipient: '2', createdAt: ago(3) });
  await queue(1, { recipient: '3', createdAt: ago(91), status: 'READ' });
  await worker(async () => 'x').cleanUp();
  assert.deepEqual((await rows()).map((r) => [r.recipient, r.status]), [['2', 'FAILED'], ['1', 'PENDING']]);
});

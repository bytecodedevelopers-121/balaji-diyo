/**
 * Booking-approval emails against a real Postgres. Runs only with TEST_DATABASE_URL (an empty, migrated, disposable database);
 * it never falls back to DATABASE_URL. Nothing is sent: the worker gets a fake transport.
 */
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import type { SendMailParams } from '../src/lib/mail';

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: url ? false : 'TEST_DATABASE_URL is not set' };
if (url) {
  process.env.DATABASE_URL = url;
  process.env.JWT_SECRET = process.env.JWT_REFRESH_SECRET = 'test-only';
  process.env.BOOKING_ADMIN_EMAIL = 'fallback@example.test';
  process.env.ADMIN_PANEL_URL = 'https://admin.example.test/';
  process.env.SMTP_HOST = '';
}

const RUN = Date.now().toString(36);
const KEY = 'b2b.booking_submitted';
const PATH = `/email-templates/${KEY}`;

let prisma: typeof import('../src/config/prisma').default;
let outbox: typeof import('../src/modules/email-template/email-outbox.service');
let repos: typeof import('../src/modules/email-template');
let definitions: typeof import('../src/modules/email-template/email-template.definitions');
let api: Server;
let base = '';
let packageId = '';
let departureId = '';
let partnerId = '';
const tokens: Record<string, string> = {};

const call = async (who: string, method: string, path: string, body?: unknown) => {
  const res = await fetch(base + path, { method, headers: { authorization: `Bearer ${tokens[who]}`, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const text = await res.text();
  return { status: res.status, text, json: JSON.parse(text) };
};
const traveller = { fullName: 'Guest Secret', gender: 'F', email: 'guest@example.test', nationality: 'Nepal', countryCode: '+977', mobileNumber: '9800000000', passportNo: 'P1234567' };
const submit = (over: Record<string, unknown> = {}) =>
  call('agent', 'POST', '/b2b/bookings/on-request', { kind: 'DEPARTURE', departureId, paxCount: 1, travellers: [traveller], specialRequirement: 'Veg meals', ...over });
const queued = () => prisma.emailOutbox.findMany({ orderBy: { createdAt: 'asc' } });
const queue = (n: number, over: Record<string, unknown> = {}) =>
  prisma.emailOutbox.createMany({ data: Array.from({ length: n }, (_, i) => ({ templateKey: KEY, recipient: `r${i}@example.test`, variables: definitions.sampleVariables(definitions.EMAIL_TEMPLATES[0]!), ...over })) });
const worker = (deliver: (m: SendMailParams) => Promise<void>, isConfigured = true) =>
  new outbox.EmailOutboxService(new repos.EmailOutboxRepository(prisma), new repos.EmailTemplateRepository(prisma), { isConfigured, deliver });
const wording = (over: Record<string, unknown> = {}) => ({ ...definitions.EMAIL_TEMPLATES[0]!.defaults, recipients: ['a@example.test', 'B@example.test', 'b@example.test'], isActive: true, version: 0, ...over });

before(async () => {
  if (!url) return;
  prisma = (await import('../src/config/prisma')).default;
  outbox = await import('../src/modules/email-template/email-outbox.service');
  repos = await import('../src/modules/email-template');
  definitions = await import('../src/modules/email-template/email-template.definitions');
  const { default: express } = await import('express');
  const { default: routes } = await import('../src/routes/index');
  const { errorHandler } = await import('../src/common/middleware/error.middleware');
  const jwt = (await import('jsonwebtoken')).default;

  const category = await prisma.category.create({ data: { title: `Dest ${RUN}`, type: { create: { key: `type-${RUN}`, name: 'Destination' } } } as never });
  packageId = (await prisma.package.create({ data: { title: 'Kailash', price: 100, b2bNetPrice: 100, duration: 5, durationType: 'days', destinationId: category.id } as never })).id;
  departureId = (await prisma.departure.create({ data: { packageId, departureDate: new Date(Date.now() + 20 * 86_400_000), departureCost: 100, departureStatus: 'available', totalSeats: 50 } as never })).id;
  partnerId = (await prisma.b2BPartner.create({ data: { partnerCode: `T-${RUN}`, legalName: 'Himal & Sons', email: 'a@example.test', country: 'Nepal', currency: 'USD', status: 'ACTIVE' } })).id;
  const people: Record<string, { perms: string[]; b2bPartnerId?: string }> = {
    agent: { perms: ['create:portal_booking', 'update:portal_booking'], b2bPartnerId: partnerId },
    editor: { perms: ['read:email_template', 'update:email_template'] },
    viewer: { perms: ['read:email_template'] },
    ops: { perms: ['read:b2b_booking', 'update:b2b_booking'] },
  };
  for (const [name, { perms, b2bPartnerId }] of Object.entries(people)) {
    const links = [];
    for (const p of perms) {
      const [action, subject] = p.split(':') as [string, string];
      links.push(await prisma.permission.upsert({ where: { name: p }, update: {}, create: { action, subject, name: p }, select: { id: true } }));
    }
    const role = await prisma.role.create({ data: { name: `${name}-${RUN}`, permissions: { connect: links } } as never });
    const user = await prisma.user.create({ data: { email: `${name}-${RUN}@example.test`, password: 'x', firstName: 'Asha', lastName: name, roleId: role.id, isActive: true, b2bPartnerId } as never });
    tokens[name] = jwt.sign({ userId: user.id, email: user.email }, 'test-only', { expiresIn: '10m' });
  }
  const app = express();
  app.use(express.json());
  app.use('/api', routes);
  app.use(errorHandler);
  await new Promise<void>((ok) => { api = app.listen(0, '127.0.0.1', () => ok()); });
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}/api`;
});
beforeEach(async () => {
  if (!url) return;
  await prisma.emailOutbox.deleteMany();
  await prisma.emailTemplate.deleteMany();
});
after(async () => {
  if (!url) return;
  api?.close();
  await prisma.$disconnect();
});

test('a new booking, a custom request and a resubmission each queue one email, without traveller details', opts, async () => {
  const made = await submit();
  assert.equal(made.status, 201, made.text);
  const id = made.json.data.id as string;
  const custom = await call('agent', 'POST', '/b2b/bookings/on-request', { kind: 'CUSTOM', packageId, startDate: new Date(Date.now() + 9 * 86_400_000).toISOString().slice(0, 10), travellers: [traveller] });
  assert.equal(custom.status, 201, custom.text);
  assert.equal((await call('ops', 'POST', `/admin/b2b/bookings/${id}/request-changes`, { message: 'Fix the names', note: 'Fix the names', reason: 'Fix the names' })).status, 200);
  const again = await call('agent', 'POST', `/b2b/bookings/${id}/resubmit`, { message: 'Names fixed' });
  assert.equal(again.status, 200, again.text);
  assert.equal((await call('agent', 'POST', `/b2b/bookings/${id}/resubmit`, {})).status, 409);

  const rows = await queued();
  const vars = rows.map((r) => r.variables as Record<string, string>);
  assert.deepEqual(vars.map((v) => v.submissionType), ['New booking', 'Custom request', 'Resubmitted booking']);
  assert.deepEqual(rows.map((r) => r.recipient), Array(3).fill('fallback@example.test'));
  assert.deepEqual(vars.map((v) => v.totalPrice), ['USD 100.00', 'To be quoted', 'USD 100.00']);
  assert.deepEqual(vars.map((v) => v.agencyMessage), ['Veg meals', '—', 'Names fixed']);
  assert.equal(vars[0]!.reviewUrl, `https://admin.example.test/b2b/bookings/${id}`);
  assert.equal(vars[1]!.bookingRef, `CUSTOM-${(custom.json.data.id as string).slice(-6).toUpperCase()}`);
  assert.deepEqual([vars[0]!.agencyName, vars[0]!.submittedBy, vars[0]!.packageName], ['Himal & Sons', 'Asha agent', 'Kailash']);
  assert.doesNotMatch(JSON.stringify(vars), /Guest Secret|P1234567|guest@example|9800000000/);
});

test('a refused submission and a rolled-back transaction queue nothing', opts, async () => {
  assert.equal((await submit({ paxCount: 2 })).status, 400);
  await assert.rejects(prisma.$transaction(async (tx) => {
    assert.equal(await repos.enqueueEmail(tx, { templateKey: KEY, variables: {}, relatedId: 'x', fallbackRecipients: ['a@example.test'] }), 1);
    throw new Error('later step failed');
  }));
  assert.equal((await queued()).length, 0);
});

test('saved recipients and the off switch are honoured', opts, async () => {
  assert.equal((await call('editor', 'PUT', PATH, wording())).status, 200);
  await submit();
  assert.deepEqual((await queued()).map((r) => r.recipient).sort(), ['a@example.test', 'b@example.test']);
  await prisma.emailOutbox.deleteMany();
  assert.equal((await call('editor', 'PUT', PATH, wording({ version: 1, isActive: false }))).status, 200);
  assert.equal((await submit()).status, 201);
  assert.equal((await queued()).length, 0);
});

test('only staff with the permission can read or change templates', opts, async () => {
  assert.equal((await call('viewer', 'GET', PATH)).status, 200);
  assert.equal((await call('viewer', 'PUT', PATH, wording())).status, 403);
  assert.equal((await call('viewer', 'POST', `${PATH}/test`, wording())).status, 403);
  assert.equal((await call('ops', 'GET', '/email-templates')).status, 403);
  assert.equal((await call('agent', 'GET', '/email-templates')).status, 403);
  assert.equal((await call('viewer', 'GET', '/email-templates/nope')).status, 404);
});

test('a save is sanitized, versioned and logged; stale saves lose; reset keeps the recipients', opts, async () => {
  const saved = await call('editor', 'PUT', PATH, wording({ bodyHtml: '<p>Hi {{agencyName}}<script>1</script></p>' }));
  assert.deepEqual([saved.status, saved.json.data.version, saved.json.data.bodyHtml, saved.json.data.updatedBy], [200, 1, '<p>Hi {{agencyName}}</p>', 'Asha editor']);
  assert.equal((await call('editor', 'PUT', PATH, wording())).status, 409);
  const race = await Promise.all([1, 2].map((n) => call('editor', 'PUT', PATH, wording({ version: 1, subject: `S${n}` }))));
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await call('editor', 'PUT', PATH, wording({ version: 2, subject: '{{passportNo}}' }))).status, 400);
  assert.equal((await call('editor', 'PUT', PATH, wording({ version: 2, bodyHtml: '<p> </p>' }))).status, 400);
  assert.equal((await call('editor', 'PUT', PATH, wording({ version: 2, recipients: ['nope'] }))).status, 400);
  const reset = await call('editor', 'POST', `${PATH}/reset`, { version: 2 });
  assert.deepEqual([reset.status, reset.json.data.subject, reset.json.data.recipients], [200, definitions.EMAIL_TEMPLATES[0]!.defaults.subject, ['a@example.test', 'b@example.test']]);
  const logs = await prisma.activityLog.findMany({ where: { actionCategoryId: KEY }, orderBy: { createdAt: 'asc' }, take: -3 });
  assert.deepEqual(logs.map((l) => l.primaryAction), ['email_template.updated', 'email_template.updated', 'email_template.reset']);
  assert.equal((logs[1]!.actionData as { previous: { bodyHtml: string } }).previous.bodyHtml, '<p>Hi {{agencyName}}</p>');
  const preview = await call('viewer', 'POST', `${PATH}/preview`, wording());
  assert.match(preview.json.data.html, /src="data:image\/png/);
  assert.equal((await call('editor', 'POST', `${PATH}/test`, wording())).status, 503); // no SMTP in tests
});

test('two workers at once send every email exactly once', opts, async () => {
  await queue(23);
  const sent: string[] = [];
  const deliver = async (m: SendMailParams) => { await new Promise((ok) => setTimeout(ok, 5)); sent.push(m.to); };
  const counts = await Promise.all([worker(deliver).processDue(), worker(deliver).processDue()]);
  assert.equal(counts[0]! + counts[1]!, 23);
  assert.equal(new Set(sent).size, 23);
  assert.equal(sent.length, 23);
  assert.ok((await queued()).every((r) => r.status === 'SENT' && r.sentAt && r.subject));
});

test('a failing email is retried later with the same Message-ID, then marked failed, and can be retried by hand', opts, async () => {
  await queue(1);
  const ids = new Set<string | undefined>();
  const down = worker(async (m) => { ids.add(m.messageId); throw new Error('connect ECONNREFUSED'); });
  for (let i = 1; i <= outbox.MAX_ATTEMPTS; i++) {
    await down.processDue();
    const row = (await queued())[0]!;
    assert.deepEqual([row.attemptCount, row.status, row.lastError], [i, i === outbox.MAX_ATTEMPTS ? 'FAILED' : 'PENDING', 'connect ECONNREFUSED']);
    await down.processDue(); // not due yet
    assert.equal((await queued())[0]!.attemptCount, i);
    if (row.status === 'PENDING') assert.ok(row.nextAttemptAt.getTime() > Date.now() + 50_000);
    await prisma.emailOutbox.updateMany({ data: { nextAttemptAt: new Date(0) } });
  }
  assert.equal(ids.size, 1);
  const { id } = (await queued())[0]!;
  assert.equal((await call('viewer', 'POST', `/email-templates/deliveries/${id}/retry`)).status, 403);
  assert.equal((await call('editor', 'POST', `/email-templates/deliveries/${id}/retry`)).status, 200);
  assert.equal((await call('editor', 'POST', `/email-templates/deliveries/${id}/retry`)).status, 409);
  assert.equal(await worker(async () => {}).processDue(), 1);
  const log = await call('viewer', 'GET', `/email-templates/deliveries?status=SENT&templateKey=${KEY}`);
  assert.equal(log.json.data.meta.total, 1);
  assert.equal(log.json.data.items[0].variables, undefined);
});

test('without SMTP the queue waits; a stored template that no longer fits falls back to the default', opts, async () => {
  await queue(1);
  assert.equal(await worker(async () => assert.fail('must not send'), false).processDue(), 0);
  assert.equal((await queued())[0]!.attemptCount, 0);
  await prisma.emailTemplate.create({ data: { key: KEY, subject: '{{gone}}', heading: 'x', bodyHtml: 'x', buttonLabel: 'x' } });
  let subject = '';
  assert.equal(await worker(async (m) => { subject = m.subject; }).processDue(), 1);
  assert.match(subject, /awaiting approval: BA-1450/);
});

test('clean-up gives up on week-old unsent emails and deletes 90-day-old ones', opts, async () => {
  const ago = (d: number) => new Date(Date.now() - d * 86_400_000);
  await queue(1, { recipient: 'new@x.test' });
  await queue(1, { recipient: 'stale@x.test', createdAt: ago(8) });
  await queue(1, { recipient: 'old@x.test', createdAt: ago(91), status: 'SENT' });
  await worker(async () => {}).cleanUp();
  assert.deepEqual((await queued()).map((r) => [r.recipient, r.status]), [['stale@x.test', 'FAILED'], ['new@x.test', 'PENDING']]);
});

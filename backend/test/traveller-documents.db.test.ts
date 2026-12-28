/** Named traveller documents against a real Postgres. Runs only with TEST_DATABASE_URL (empty, migrated, disposable). */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: url ? false : 'TEST_DATABASE_URL is not set' };
if (url) {
  process.env.DATABASE_URL = url;
  process.env.JWT_SECRET = process.env.JWT_REFRESH_SECRET = 'test-only';
}
const RUN = Date.now().toString(36);
const PDF = '%PDF-1.4 test';

let prisma: typeof import('../src/config/prisma').default;
let api: Server;
let docsUrl = '';
let bookingUrl = '';
let travellerId = '';
let savedDir = '';
let partnerId = '';
let packageId = '';
let auth = {};

before(async () => {
  if (!url) return;
  prisma = (await import('../src/config/prisma')).default;
  const { default: express } = await import('express');
  const { default: routes } = await import('../src/routes/index');
  const { errorHandler } = await import('../src/common/middleware/error.middleware');
  const { PRIVATE_ROOT } = await import('../src/config/storage');
  const jwt = (await import('jsonwebtoken')).default;

  const category = await prisma.category.create({ data: { title: `Docs ${RUN}`, type: { create: { key: `docs-${RUN}`, name: 'Destination' } } } as never });
  const pkg = await prisma.package.create({ data: { title: 'Pokhara', price: 100, duration: 5, durationType: 'days', destinationId: category.id } as never });
  const partner = await prisma.b2BPartner.create({ data: { partnerCode: `D-${RUN}`, legalName: 'Docs agency', email: 'd@example.test', country: 'Nepal', status: 'ACTIVE' } });
  partnerId = partner.id;
  packageId = pkg.id;
  savedDir = `${PRIVATE_ROOT}/b2b-traveller-docs/${partner.id}`;
  const links = [];
  for (const name of ['create:portal_traveller', 'read:portal_booking']) {
    const [action, subject] = name.split(':') as [string, string];
    links.push(await prisma.permission.upsert({ where: { name }, update: {}, create: { action, subject, name }, select: { id: true } }));
  }
  const role = await prisma.role.create({ data: { name: `docs-${RUN}`, permissions: { connect: links } } as never });
  const user = await prisma.user.create({ data: { email: `docs-${RUN}@example.test`, password: 'x', firstName: 'D', lastName: 'T', roleId: role.id, isActive: true, b2bPartnerId: partner.id } as never });
  auth = { authorization: `Bearer ${jwt.sign({ userId: user.id, email: user.email }, 'test-only', { expiresIn: '10m' })}` };
  const b = await prisma.booking.create({
    data: {
      packageId: pkg.id, startDate: new Date(Date.now() + 20 * 86_400_000), endDate: new Date(Date.now() + 25 * 86_400_000), numberOfTraveller: 1, fullName: 'Lead', email: 'l@example.test', nationality: 'Nepal', countryCode: '+977',
      paymentOptions: 'B2B_TRANSFER', totalPrice: 100, netPayable: 100, currency: 'USD', channel: 'B2B', b2bPartnerId: partner.id, b2bStatus: 'CONFIRMED', paymentStatus: 'UNPAID',
      travellers: { create: { fullName: 'Lead', email: 'l@example.test', nationality: 'Nepal', countryCode: '+977', isLead: true } },
    } as never,
    include: { travellers: true },
  });
  travellerId = b.travellers[0]!.id;
  const app = express();
  app.use('/api', routes);
  app.use(errorHandler);
  await new Promise<void>((ok) => { api = app.listen(0, '127.0.0.1', () => ok()); });
  bookingUrl = `http://127.0.0.1:${(api.address() as AddressInfo).port}/api/b2b/bookings/${b.id}`;
  docsUrl = `${bookingUrl}/travellers/${travellerId}/documents`;
});

after(async () => {
  if (!url) return;
  api?.close();
  await prisma.$disconnect();
  if (savedDir) await fs.rm(savedDir, { recursive: true, force: true });
});

const upload = async (fields: Record<string, string>, content: string | Uint8Array<ArrayBuffer>, fileName: string, type: string, to = docsUrl) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  form.append('file', new Blob([content], { type }), fileName);
  const res = await fetch(to, { method: 'POST', headers: auth, body: form });
  return { status: res.status, json: await res.json() as { message: string; data: { id: string; name: string | null } } };
};

test('a named document of any type is kept, listed with its name and only ever downloaded', opts, async () => {
  const res = await upload({ docType: 'OTHER', name: '  Travel insurance ' }, '<script>alert(1)</script>', 'policy.html', 'text/html');
  assert.equal(res.status, 201, JSON.stringify(res.json));
  assert.equal(res.json.data.name, 'Travel insurance');

  const booking = await (await fetch(bookingUrl, { headers: auth })).json() as { data: { travellers: { documents: { name: string }[] }[] } };
  assert.deepEqual(booking.data.travellers[0]!.documents.map((d) => d.name), ['Travel insurance']);

  const file = await fetch(`${docsUrl}/${res.json.data.id}/file`, { headers: auth });
  assert.equal(file.headers.get('content-type'), 'application/octet-stream');
  assert.equal(file.headers.get('content-disposition'), 'attachment; filename="policy.html"');
  assert.equal(file.headers.get('x-content-type-options'), 'nosniff');
});

test('a PDF opens inline, and several named documents sit side by side', opts, async () => {
  const a = await upload({ docType: 'OTHER', name: 'Visa' }, PDF, 'visa.pdf', 'application/pdf');
  const b = await upload({ docType: 'OTHER', name: 'Visa' }, PDF, 'visa2.pdf', 'application/pdf');
  assert.deepEqual([a.status, b.status], [201, 201]);
  assert.equal(await prisma.b2BTravellerDocument.count({ where: { travellerId, name: 'Visa' } }), 2);
  const file = await fetch(`${docsUrl}/${a.json.data.id}/file`, { headers: auth });
  assert.match(file.headers.get('content-type') ?? '', /^application\/pdf/);
  assert.match(file.headers.get('content-disposition') ?? '', /^inline/);
});

test('missing name, oversized file and a fake passport scan are refused', opts, async () => {
  assert.equal((await upload({ docType: 'OTHER', name: ' ' }, PDF, 'x.pdf', 'application/pdf')).status, 400);
  const big = await upload({ docType: 'OTHER', name: 'Big' }, new Uint8Array(10 * 1024 * 1024 + 1), 'big.zip', 'application/zip');
  assert.deepEqual([big.status, big.json.message], [400, 'File is too large']);
  assert.equal((await upload({ docType: 'PASSPORT_FRONT' }, 'not a pdf', 'p.pdf', 'application/pdf')).status, 400);
});

test('the passport can be replaced but not removed; other documents can', opts, async () => {
  const first = await upload({ docType: 'PASSPORT_FRONT' }, PDF, 'p.pdf', 'application/pdf');
  const second = await upload({ docType: 'PASSPORT_FRONT' }, PDF, 'p2.pdf', 'application/pdf');
  assert.deepEqual([first.status, second.status], [201, 201]);
  const remove = async (id: string) => (await fetch(`${docsUrl}/${id}`, { method: 'DELETE', headers: auth })).status;
  assert.equal(await remove(first.json.data.id), 404);
  assert.equal(await remove(second.json.data.id), 409);
  const visa = await upload({ docType: 'OTHER', name: 'Permit' }, PDF, 'v.pdf', 'application/pdf');
  assert.equal(await remove(visa.json.data.id), 200);
});

test('a custom request keeps its own documents, and only its agency can reach them', opts, async () => {
  const custom = (over: Record<string, unknown> = {}) => prisma.customBooking.create({
    data: {
      packageId, startDate: new Date(Date.now() + 20 * 86_400_000), numberOfTraveller: 1, channel: 'B2B', b2bPartnerId: partnerId, b2bStatus: 'PENDING_APPROVAL',
      travellers: { create: { fullName: 'Maya', gender: 'F', email: 'm@example.test', nationality: 'India', countryCode: '+91', isLead: true } }, ...over,
    } as never,
    include: { travellers: true },
  });
  const c = await custom();
  const root = bookingUrl.replace(/[^/]+$/, '');
  const read = async () => (await (await fetch(root + c.id, { headers: auth })).json() as { data: { travellers: { identityMissing: boolean; documents: { id: string; travellerId: string }[] }[] } }).data.travellers[0]!;
  const to = `${root}${c.id}/travellers/${c.travellers[0]!.id}/documents`;
  assert.equal((await read()).identityMissing, true);
  const res = await upload({ docType: 'ID_PROOF' }, PDF, 'aadhaar.pdf', 'application/pdf', to); // enough for an Indian national here
  assert.equal(res.status, 201, JSON.stringify(res.json));
  const t = await read();
  assert.deepEqual([t.identityMissing, t.documents.map((d) => d.travellerId)], [false, [c.travellers[0]!.id]]);
  assert.equal((await fetch(`${to}/${res.json.data.id}/file`, { headers: auth })).status, 200);

  const other = await prisma.b2BPartner.create({ data: { partnerCode: `O-${RUN}`, legalName: 'Other', email: 'o@example.test', country: 'Nepal' } });
  const theirs = await custom({ b2bPartnerId: other.id });
  assert.equal((await upload({ docType: 'ID_PROOF' }, PDF, 'a.pdf', 'application/pdf', `${root}${theirs.id}/travellers/${theirs.travellers[0]!.id}/documents`)).status, 404);
  const closed = await custom({ b2bStatus: 'CANCELLED' });
  assert.equal((await upload({ docType: 'ID_PROOF' }, PDF, 'a.pdf', 'application/pdf', `${root}${closed.id}/travellers/${closed.travellers[0]!.id}/documents`)).status, 409);
});

/** Agency documents uploaded from the partner portal, against a real Postgres. Runs only with TEST_DATABASE_URL (empty, migrated, disposable). */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { sessionToken } from './session-token';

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
let root = '';
let kycDir = '';
const ids: string[] = [];

/** A new agency with one user holding `permissions`. */
const agency = async (key: string, permissions: string[]) => {
  const partner = await prisma.b2BPartner.create({ data: { partnerCode: `${key}-${RUN}`, legalName: key, email: `${key}@example.test`, country: 'Nepal', status: 'ACTIVE' } });
  ids.push(partner.id);
  const connect = [];
  for (const name of permissions) {
    const [action, subject] = name.split(':') as [string, string];
    connect.push(await prisma.permission.upsert({ where: { name }, update: {}, create: { action, subject, name }, select: { id: true } }));
  }
  const role = await prisma.role.create({ data: { name: `${key}-${RUN}`, permissions: { connect } } as never });
  const user = await prisma.user.create({ data: { email: `${key}-${RUN}@example.test`, password: 'x', firstName: 'A', lastName: 'D', roleId: role.id, isActive: true, b2bPartnerId: partner.id } as never });
  return { id: partner.id, userId: user.id, auth: { authorization: `Bearer ${await sessionToken(prisma, user)}` } };
};

before(async () => {
  if (!url) return;
  prisma = (await import('../src/config/prisma')).default;
  const { default: express } = await import('express');
  const { default: routes } = await import('../src/routes/index');
  const { errorHandler } = await import('../src/common/middleware/error.middleware');
  kycDir = `${(await import('../src/config/storage')).PRIVATE_ROOT}/b2b-kyc`;
  const app = express();
  app.use('/api', routes);
  app.use(errorHandler);
  await new Promise<void>((ok) => { api = app.listen(0, '127.0.0.1', () => ok()); });
  root = `http://127.0.0.1:${(api.address() as AddressInfo).port}/api/b2b`;
});

after(async () => {
  if (!url) return;
  api?.close();
  await prisma.$disconnect();
  await Promise.all(ids.map((id) => fs.rm(`${kycDir}/${id}`, { recursive: true, force: true })));
});

const upload = async (auth: Record<string, string>, docType: string, content: string | null = PDF) => {
  const form = new FormData();
  form.append('docType', docType);
  if (content !== null) form.append('document', new Blob([content], { type: 'application/pdf' }), 'pan.pdf');
  const res = await fetch(`${root}/kyc-documents`, { method: 'POST', headers: auth, body: form });
  return { status: res.status, json: await res.json() as { message: string; data: { id: string; fileUrl?: string } } };
};

test('an agency admin uploads a document: unverified, listed, audited and private to the agency', opts, async () => {
  const a = await agency('KA', ['update:portal_account']);
  const res = await upload(a.auth, ' PAN certificate ');
  assert.equal(res.status, 201, JSON.stringify(res.json));
  assert.equal(res.json.data.fileUrl, undefined);

  const me = await (await fetch(`${root}/partner/me`, { headers: a.auth })).json() as { data: { kycDocuments: { docType: string; isVerified: boolean }[] } };
  assert.deepEqual(me.data.kycDocuments.map((d) => [d.docType, d.isVerified]), [['PAN certificate', false]]);
  const log = await prisma.activityLog.findFirst({ where: { partnerId: a.id, actionKey: 'partner.kyc_uploaded_by_agency' } });
  assert.equal(log?.loggerId, a.userId);

  const file = `${root}/kyc-documents/${res.json.data.id}/file`;
  assert.equal(await (await fetch(file, { headers: a.auth })).text(), PDF);
  const other = await agency('KB', ['update:portal_account']);
  assert.equal((await fetch(file, { headers: other.auth })).status, 404);
});

test('missing name, missing file and a fake PDF are refused', opts, async () => {
  const a = await agency('KC', ['update:portal_account']);
  assert.equal((await upload(a.auth, ' ')).status, 400);
  assert.equal((await upload(a.auth, 'PAN', null)).status, 400);
  assert.equal((await upload(a.auth, 'PAN', 'not a pdf')).status, 400);
  assert.equal(await prisma.b2BKycDocument.count({ where: { partnerId: a.id } }), 0);
});

test('users without the permission and suspended agencies cannot upload', opts, async () => {
  const agent = await agency('KD', ['read:portal_booking']);
  assert.equal((await upload(agent.auth, 'PAN')).status, 403);
  const a = await agency('KE', ['update:portal_account']);
  await prisma.b2BPartner.update({ where: { id: a.id }, data: { status: 'SUSPENDED' } });
  assert.equal((await upload(a.auth, 'PAN')).status, 403);
});

test('uploads stop at 20 unreviewed documents; reviewed ones do not count', opts, async () => {
  const a = await agency('KF', ['update:portal_account']);
  await prisma.b2BKycDocument.createMany({ data: Array.from({ length: 20 }, (_, i) => ({ partnerId: a.id, docType: `D${i}`, fileUrl: `${a.id}/none-${i}.pdf` })) });
  assert.equal((await upload(a.auth, 'PAN')).status, 409);
  const one = await prisma.b2BKycDocument.findFirstOrThrow({ where: { partnerId: a.id } });
  await prisma.b2BKycDocument.update({ where: { id: one.id }, data: { notes: 'Blurred' } });
  assert.equal((await upload(a.auth, 'PAN')).status, 201);
});

import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { access, mkdtemp, readFile, realpath } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../../src/app.js';

test('private-case PDF intake uses the real worker, governed custody and independent review', {
  skip: process.env.RUN_CASE_PDF_MYSQL !== 'true', timeout: 30_000
}, async t => {
  const url = new URL(process.env.DATABASE_URL!);
  const dbSocket = url.searchParams.get('socket')!;
  assert.match(dbSocket, /^\/tmp\/resq-faculty\.[A-Za-z0-9]+\/mysql\.sock$/);
  assert.equal(url.hostname, 'localhost');
  assert.equal(url.pathname, '/resq_faculty_demo');
  const db = new PrismaClient();
  t.after(() => db.$disconnect());
  const [server] = await db.$queryRaw<{ datadir: string; offline: bigint }[]>
    `SELECT @@datadir AS datadir, @@skip_networking AS offline`;
  assert.equal(Number(server.offline), 1);
  assert.equal(await realpath(server.datadir), await realpath(join(dirname(dbSocket), 'data')));
  const fixture = JSON.parse(await readFile(join(dirname(dbSocket), 'accounts.json'), 'utf8'));
  const python = process.env.RESQ_PDF_TEST_PYTHON!;
  assert.ok(python.startsWith('/'));
  const pdfSocket = join(await mkdtemp('/tmp/resq-pdf.'), 'worker.sock');
  const worker = spawn(python, ['-B', resolve('pdf-worker/server.py'), pdfSocket], { stdio: 'ignore' });
  t.after(() => { worker.kill(); });
  for (let i = 0; i < 50; i++) {
    if (await access(pdfSocket).then(() => true, () => false)) break;
    await delay(25);
  }
  await access(pdfSocket);
  const bytes = execFileSync(python, ['-B', resolve('pdf-worker/test_extract.py'), 'text']);
  const encrypted = execFileSync(python, ['-B', resolve('pdf-worker/test_extract.py'), 'encrypted']);
  const active = execFileSync(python, ['-B', resolve('pdf-worker/test_extract.py'), 'active']);
  const jurisdictionKey = 'p-' + randomUUID();
  process.env.COMMUNICATION_ENABLED = 'true';
  process.env.RESQ_CASE_PDF_SOCKET = pdfSocket;
  process.env.RESQ_CASE_EVIDENCE_KEY = '5d'.repeat(32);
  process.env.RESQ_CASE_POLICY = JSON.stringify({
    version: 'pdf-test-1', currency: 'INR', maxApprovedMinor: 100000,
    areas: [{ key: jurisdictionKey, label: 'PDF intake fixture', south: 28, north: 29, west: 77, east: 78 }],
    scheme: { label: 'PDF intake fixture', documents: [{ key: 'SOURCE', label: 'Source', format: 'PDF', required: true }] }
  });
  const api = request(createApp({ prismaClient: db }));
  const login = async (account: string, surface: string) => (await api.post('/api/v1/auth/login').send({
    email: `${account}@resq-demo.invalid`, password: fixture[account], surface
  }).expect(200)).body.data as { token: string; user: { id: string } };
  const owner = await login('citizen', 'citizen');
  const unrelated = await login('helper', 'citizen');
  const reviewer = await login('admin', 'admin');
  const authority = await login('reviewer', 'admin');
  await db.staffJurisdictionGrant.createMany({ data: [
    ...(['READ', 'ASSIGN', 'REVIEW', 'LOCATION'] as const).map(permission => ({ userId: reviewer.user.id, permission })),
    ...(['READ', 'CASE_DECIDE', 'LOCATION'] as const).map(permission => ({ userId: authority.user.id, permission }))
  ].map(grant => ({ ...grant, role: 'ADMIN', jurisdictionKey, validFrom: new Date(Date.now() - 10000),
    expiresAt: new Date(Date.now() + 3600000) })) });
  const root = '/api/v1/private-cases';
  const base = api.post(root).auth(owner.token, { type: 'bearer' });
  const location = { latitude: 28.5, longitude: 77.2, label: 'Fixture location', provenance: 'REPORTED_COORDINATES' };
  let claim = (await base.send({ requestId: randomUUID(), kind: 'COMPENSATION', details: {
    applicantName: 'Fixture', applicantContact: 'Fixture', propertyReference: randomUUID(), propertyDetails: 'Fixture property',
    disasterType: 'Flood', incidentReference: 'Incident fixture', category: 'PROPERTY', location, description: 'Fixture damage',
    locationAuthorized: true, declaration: true
  } }).expect(201)).body.data.record;
  const evidence = root + '/' + claim.id + '/evidence';
  const requestId = randomUUID();
  const upload = (data: Buffer, account = owner, id = requestId) => api.post(evidence).auth(account.token, { type: 'bearer' }).send({
    requestId: id, mediaType: 'application/pdf', documentKey: 'SOURCE', content: data.toString('base64')
  });
  await upload(bytes, unrelated).expect(404);
  await upload(Buffer.from('%PDF-1.4\nmalformed\n%%EOF')).expect(400);
  await upload(encrypted).expect(400);
  await upload(active).expect(400);
  await upload(Buffer.alloc(600 * 1024 + 1)).expect(400);
  const saved = (await upload(bytes).expect(200)).body.data;
  assert.equal(saved.id, requestId);
  assert.equal(saved.category, 'P_SOURCE_PDF');
  process.env.RESQ_CASE_PDF_SOCKET = pdfSocket + '-unavailable';
  await upload(bytes, owner, randomUUID()).expect(503);
  await upload(bytes).expect(200);
  process.env.RESQ_CASE_PDF_SOCKET = pdfSocket;
  const path = evidence + '/' + saved.id;
  await api.get(path).auth(unrelated.token, { type: 'bearer' }).expect(404);
  const read = (await api.get(path).auth(owner.token, { type: 'bearer' }).expect(200)).body.data;
  assert.equal(read.reviewRequired, true);
  assert.deepEqual(read.extraction.pages, ['Synthetic supporting evidence']);
  assert.equal(read.extraction.sourceSha256, createHash('sha256').update(bytes).digest('hex'));
  const stored = await db.caseDocument.findUniqueOrThrow({ where: { id: saved.id } });
  assert.ok(!Buffer.from(stored.envelope!).includes(Buffer.from(read.extraction.pages[0])));

  const action = (name: string, more: object = {}, actor = reviewer) => api.patch(root + '/' + claim.id)
    .auth(actor.token, { type: 'bearer' }).send({ requestId: randomUUID(), revision: claim.revision,
      action: name, reason: 'Fixture review and source check.', ...more });
  claim = (await action('ASSIGN_REVIEWER', { subjectId: reviewer.user.id }).expect(200)).body.data;
  claim = (await action('OPEN_REVIEW').expect(200)).body.data;
  await api.get(path).auth(reviewer.token, { type: 'bearer' }).expect(200);
  const review = { eligibility: 'ELIGIBLE', checklist: { identity: true, disaster: true, damage: true }, evidenceIds: [saved.id] };
  await action('ASSESS_ELIGIBILITY', review).expect(400);
  claim = (await action('REQUEST_INFORMATION', { documentKeys: ['SOURCE'] }).expect(200)).body.data;
  await action('RESUBMIT', {}, owner).expect(400);
  const replacement = (await upload(bytes, owner, randomUUID()).expect(200)).body.data;
  claim = (await action('RESUBMIT', {}, owner).expect(200)).body.data;
  const confirmation = { pdfSourceConfirmed: true, authorityReference: 'Independent-source-fixture' };
  await action('ASSESS_ELIGIBILITY', { ...review, ...confirmation }).expect(409);
  await action('ASSESS_ELIGIBILITY', { ...review, ...confirmation, evidenceIds: [replacement.id] }).expect(200);
  await api.get(path).auth(authority.token, { type: 'bearer' }).expect(404);
  await upload(bytes, owner, randomUUID()).expect(409);
});

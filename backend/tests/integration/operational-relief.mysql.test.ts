import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { processCommunication } from '../../src/services/communication.service.js';

test('operational relief reserves inventory once, separates receipt and preserves independent recovery review', {
  skip: process.env.RUN_OPERATIONAL_RELIEF_MYSQL !== 'true', timeout: 40_000
}, async t => {
  const url = new URL(process.env.DATABASE_URL!);
  const socket = url.searchParams.get('socket')!;
  assert.match(socket, /^\/tmp\/resq-faculty\.[A-Za-z0-9]+\/mysql\.sock$/);
  assert.equal(url.hostname, 'localhost');
  assert.equal(url.pathname, '/resq_faculty_demo');
  const db = new PrismaClient();
  t.after(() => db.$disconnect());
  const [server] = await db.$queryRaw<{ datadir: string; offline: bigint }[]>
    `SELECT @@datadir AS datadir, @@skip_networking AS offline`;
  assert.equal(Number(server.offline), 1);
  assert.equal(await realpath(server.datadir), await realpath(join(dirname(socket), 'data')));
  const fixture = JSON.parse(await readFile(join(dirname(socket), 'accounts.json'), 'utf8'));
  const jurisdiction = 'r-' + randomUUID();
  const outside = 'r-' + randomUUID();
  process.env.RESQ_RELIEF_POLICY = JSON.stringify({ version: 'fixture-1', jurisdictions: [jurisdiction, outside] });
  process.env.COMMUNICATION_ENABLED = 'true';
  const api = request(createApp({ prismaClient: db }));
  const login = async (account: string, surface: string) => (await api.post('/api/v1/auth/login').send({
    email: `${account}@resq-demo.invalid`, password: fixture[account], surface
  }).expect(200)).body.data as { token: string; user: { id: string } };
  const beneficiary = await login('citizen', 'citizen');
  const other = await login('helper', 'citizen');
  const reviewer = await login('admin', 'admin');
  const distributor = await login('reviewer', 'admin');
  const foreign = await login('operator', 'admin');
  const grant = { validFrom: new Date(Date.now() - 30000), expiresAt: new Date(Date.now() + 3600000) };
  await db.staffJurisdictionGrant.createMany({ data: [
    ...(['READ', 'REVIEW', 'ASSIGN'] as const).map(permission => ({
      userId: reviewer.user.id, role: 'ADMIN' as const, jurisdictionKey: jurisdiction, permission, ...grant
    })),
    ...(['READ', 'REVIEW', 'ASSIGN'] as const).map(permission => ({
      userId: distributor.user.id, role: 'ADMIN' as const, jurisdictionKey: jurisdiction, permission, ...grant
    })),
    { userId: foreign.user.id, role: 'OPERATOR', jurisdictionKey: outside, permission: 'READ', ...grant }
  ] });
  const path = '/api/v1/relief';
  const post = (suffix: string, actor: typeof reviewer, body: object) => api.post(path + suffix).auth(actor.token, { type: 'bearer' }).send(body);
  const get = (suffix: string, actor: typeof reviewer) => api.get(path + suffix).auth(actor.token, { type: 'bearer' });
  const need = { requestId: randomUUID(), jurisdiction, kind: 'RELIEF', category: 'DRINKING_WATER', quantity: 5, declaration: true };
  const stock = { requestId: randomUUID(), jurisdiction, category: 'DRINKING_WATER', quantity: 5, source: 'Exercise warehouse', evidence: 'source-inventory-1' };
  await post('/stock', beneficiary, stock).expect(403);
  const stockId = (await post('/stock', distributor, stock).expect(200)).body.data.id;
  await post('/stock', distributor, stock).expect(200);
  await post('/stock/' + stockId + '/actions', reviewer, { requestId: randomUUID(), revision: 1, delta: 1, evidence: 'count-2' }).expect(403);
  await get('/stock?jurisdiction=' + jurisdiction, foreign).expect(404);
  await post('', beneficiary, { ...need, declaration: false }).expect(400);
  const record = (await post('', beneficiary, need).expect(201)).body.data;
  await post('', beneficiary, need).expect(200);
  await post('', beneficiary, { ...need, requestId: randomUUID() }).expect(409);
  const second = (await post('', other, { ...need, requestId: randomUUID() }).expect(201)).body.data;
  await get('/' + record.id, foreign).expect(404);
  await get('/' + record.id, other).expect(404);
  const write = (record: { id: string; revision: number }, actor: typeof reviewer, action: string, fields = {}, requestId = randomUUID()) =>
    post('/' + record.id + '/actions', actor, { revision: record.revision, action, requestId, evidence: 'fixture-evidence-1', ...fields });
  const approved = (await write(record, reviewer, 'APPROVE_NEED').expect(200)).body.data;
  const otherApproved = (await write(second, reviewer, 'APPROVE_NEED').expect(200)).body.data;
  await write(approved, reviewer, 'ALLOCATE', { stockId }).expect(403);
  const attempts = await Promise.all([approved, otherApproved].map(item => write(item, distributor, 'ALLOCATE', { stockId })));
  assert.deepEqual(attempts.map(item => item.status).sort(), [200, 409]);
  const winner = attempts.find(item => item.status === 200)!.body.data;
  const winnerCitizen = winner.id === record.id ? beneficiary : other;
  const loser = winner.id === record.id ? other : beneficiary;
  assert.equal(winner.status, 'ALLOCATED');
  assert.equal((await db.operationalReliefStock.findUniqueOrThrow({ where: { id: stockId } })).available, 0);
  await write(winner, winnerCitizen, 'CONFIRM_RECEIPT').expect(403);
  const cancelled = (await write(winner, distributor, 'CANCEL_ALLOCATION').expect(200)).body.data;
  assert.equal((await db.operationalReliefStock.findUniqueOrThrow({ where: { id: stockId } })).available, 5);
  const requestId = randomUUID();
  const reserved = (await write(cancelled, distributor, 'ALLOCATE', { stockId }, requestId).expect(200)).body.data;
  await write(cancelled, distributor, 'ALLOCATE', { stockId }, requestId).expect(200);
  const dispatched = (await write(reserved, distributor, 'DISPATCH').expect(200)).body.data;
  assert.equal(dispatched.status, 'DELIVERY_IN_PROGRESS');
  await write(dispatched, distributor, 'CANCEL_ALLOCATION').expect(403);
  const handover = (await write(dispatched, distributor, 'RECORD_HANDOVER').expect(200)).body.data;
  await write(handover, loser, 'CONFIRM_RECEIPT').expect(404);
  const confirmed = (await write(handover, winnerCitizen, 'CONFIRM_RECEIPT').expect(200)).body.data;
  await write(confirmed, reviewer, 'RECONCILE').expect(200);
  const citizenView = (await get('/' + confirmed.id, winnerCitizen).expect(200)).body.data;
  assert.equal(citizenView.status, 'RECONCILED');
  assert.ok(!JSON.stringify(citizenView).includes('fixture-evidence-1'));
  await processCommunication(db);
  const notices = (await api.get('/api/v1/notifications').auth(winnerCitizen.token, { type: 'bearer' }).expect(200)).body.data.items;
  const intended = await db.nearbyNotification.findFirstOrThrow({ where: {
    recipientId: winnerCitizen.user.id, communication: { destinationKind: 'RELIEF', destinationId: winner.id }
  } });
  const reliefNotice = notices.find((notice: { id: string; kind: string }) =>
    notice.id === intended.id && notice.kind === 'RELIEF_STATUS_UPDATED');
  assert.ok(reliefNotice);
  const link = (user: typeof beneficiary) => api.get('/api/v1/notifications/' + reliefNotice.id + '/destination').auth(user.token, { type: 'bearer' });
  assert.equal((await link(winnerCitizen).expect(200)).body.data.kind, 'RELIEF');
  await link(loser).expect(404);
  assert.deepEqual((await get('/stock/' + stockId, distributor).expect(200)).body.data.events.map((event: { delta: number }) => event.delta),
    [-5, 5, -5, 5]);

  const incident = await db.incidentReport.create({ data: { clientSubmissionId: randomUUID(), incidentType: 'FLOOD',
    description: 'Synthetic verified incident', createdAt: new Date(), reporterId: beneficiary.user.id, jurisdictionKey: jurisdiction,
    verificationStatus: 'VERIFIED' } });
  const milestone = { requestId: randomUUID(), kind: 'REHABILITATION', jurisdiction,
    incidentId: incident.id, title: 'Rehabilitation inspection', dueAt: new Date(Date.now() + 86400000).toISOString(), evidence: 'recovery-plan-1' };
  await post('', distributor, { ...milestone, incidentId: randomUUID() }).expect(404);
  const submitted = (await post('', distributor, milestone).expect(201)).body.data;
  await get('/' + submitted.id, beneficiary).expect(200);
  await get('/' + submitted.id, other).expect(404);
  const started = (await write(submitted, distributor, 'START_MILESTONE').expect(200)).body.data;
  const review = (await write(started, distributor, 'SUBMIT_MILESTONE').expect(200)).body.data;
  await write(review, distributor, 'CLOSE_MILESTONE').expect(403);
  await write(review, reviewer, 'CLOSE_MILESTONE').expect(200);
  assert.deepEqual(await db.incidentReport.findUniqueOrThrow({ where: { id: incident.id } }), incident);
});

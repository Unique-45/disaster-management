import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { PrismaClient, type JurisdictionPermission } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { processCommunication } from '../../src/services/communication.service.js';

test('staff grants, disclosure audit and scoped SOS outbox on isolated MySQL', {
  skip: process.env.RUN_JURISDICTION_MYSQL !== 'true', timeout: 45_000
}, async t => {
  const url = new URL(process.env.DATABASE_URL!);
  const socket = url.searchParams.get('socket')!;
  assert.match(socket, /^\/tmp\/resq-faculty\.[A-Za-z0-9]+\/mysql\.sock$/);
  assert.equal(url.hostname, 'localhost');
  assert.equal(url.pathname, '/resq_faculty_demo');
  assert.equal(process.env.RESQ_LOCAL_DEMO, 'false');
  assert.equal(process.env.COMMUNICATION_ENABLED, 'true');
  const db = new PrismaClient();
  t.after(() => db.$disconnect());
  const [server] = await db.$queryRaw<{ datadir: string; offline: bigint }[]>`
    SELECT @@datadir AS datadir, @@skip_networking AS offline
  `;
  assert.equal(Number(server.offline), 1);
  assert.equal(await realpath(server.datadir), await realpath(join(dirname(socket), 'data')));
  const fixture = JSON.parse(await readFile(join(dirname(socket), 'accounts.json'), 'utf8'));
  const api = request(createApp({ prismaClient: db }));
  const base = '/api/v1';
  async function login(account: string, surface: string) {
    const email = account + '@resq-demo.invalid';
    const response = await api.post(base + '/auth/login').send({ email, password: fixture[account], surface }).expect(200);
    return { id: response.body.data.user.id as string, auth: 'Bearer ' + response.body.data.token };
  }
  const owner = await login('citizen', 'citizen');
  const other = await login('helper', 'citizen');
  const admin = await login('admin', 'admin');
  const outside = await login('reviewer', 'admin');
  const operatorAccount = await db.userCredential.findUniqueOrThrow({
    where: { emailLookupKey: Buffer.from('operator@resq-demo.invalid') }, select: { userId: true }
  });
  const responder = await login('rescue', 'rescue');
  const reserve = await login('reserve', 'rescue');
  const get = (path: string, auth: string) => api.get(base + path).set('Authorization', auth);
  const post = (path: string, auth: string, body: unknown) => api.post(base + path).set('Authorization', auth).send(body as object);
  const patch = (path: string, auth: string, body: unknown) => api.patch(base + path).set('Authorization', auth).send(body as object);
  const key = 'north-' + randomUUID();
  const outsideKey = 'south-' + randomUUID();
  const now = Date.now();
  async function allow(userId: string, role: 'ADMIN' | 'OPERATOR', jurisdictionKey: string, permissions: JurisdictionPermission[], expired = false) {
    await db.staffJurisdictionGrant.createMany({ data: permissions.map(permission => ({
      userId, role, jurisdictionKey, permission, validFrom: new Date(now - 60_000),
      expiresAt: new Date(now + (expired ? -1000 : 3_600_000))
    })) });
  }
  await allow(admin.id, 'ADMIN', key, ['READ', 'LOCATION', 'REVIEW', 'ASSIGN', 'NOTIFY']);
  await allow(outside.id, 'ADMIN', outsideKey, ['READ', 'LOCATION', 'REVIEW', 'ASSIGN', 'NOTIFY']);
  await allow(operatorAccount.userId, 'OPERATOR', key, ['READ']);
  await allow(operatorAccount.userId, 'OPERATOR', key, ['REVIEW'], true);

  const operator = await login('operator', 'admin');

  const durations: number[] = [];
  const receipts = await Promise.all(Array.from({ length: 6 }, async () => {
    const started = performance.now();
    const res = await post('/emergencies', owner.auth, {
      clientSubmissionId: randomUUID(), reportKind: 'QUICK_SOS', incidentType: 'FLOOD',
      description: 'Synthetic Task 14 jurisdiction report', latitude: 19.076, longitude: 72.878,
      locationSource: 'USER_PIN', createdAt: new Date().toISOString()
    }).expect(201);
    durations.push(performance.now() - started);
    assert.equal(res.body.data.committed, true);
    return res.body.data.reportId as string;
  }));
  assert.equal(new Set(receipts).size, 6);
  assert.equal(await db.emergencyTriage.count({
    where: { incidentId: { in: receipts }, priority: 'HIGH', assessedAt: null }
  }), 6);
  const [id, foreignId] = receipts;
  const path = '/emergencies/' + id;
  await get(path, admin.auth).expect(404);
  await get(path, owner.auth).expect(200);
  await db.incidentReport.update({ where: { id }, data: { jurisdictionKey: key } });
  await db.incidentReport.update({ where: { id: foreignId }, data: { jurisdictionKey: outsideKey } });
  assert.equal((await get(path, admin.auth).expect(200)).body.data.latitude, 19.076);
  assert.equal((await get('/emergencies', admin.auth).expect(200)).body.data.items[0].latitude, null);
  assert.equal((await get(path, operator.auth).expect(200)).body.data.latitude, null);
  await get(path, outside.auth).expect(404);
  await get(path, other.auth).expect(404);
  await get(path + '/history', outside.auth).expect(404);
  await get(path + '/followups', outside.auth).expect(404);
  await get('/emergency-intelligence/' + id, outside.auth).expect(404);
  await patch(path + '/status', operator.auth, { status: 'UNDER_REVIEW' }).expect(404);
  const audit = await db.incidentLocationAccess.findFirstOrThrow({ where: { incidentId: id } });
  assert.equal(audit.actorId, admin.id);
  await assert.rejects(db.incidentLocationAccess.update({ where: { id: audit.id }, data: { actorId: outside.id } }));

  await processCommunication(db);
  const inbox = async (auth: string) => (await get('/notifications', auth).expect(200)).body.data.items;
  const notice = (await inbox(admin.auth)).find((item: { sourceIncidentId: string }) => item.sourceIncidentId === id);
  assert.ok(notice);
  assert.equal(notice.latitude, undefined);
  assert.equal(notice.attempts.length, 0);
  assert.ok(notice.sourceIncidentId);
  assert.ok(!(await inbox(outside.auth)).some((item: { sourceIncidentId: string }) => item.sourceIncidentId === id));
  await db.staffJurisdictionGrant.updateMany({ where: { userId: admin.id, permission: 'NOTIFY' }, data: { revokedAt: new Date() } });
  await post('/notifications/' + notice.id + '/acknowledge', admin.auth, {}).expect(404);

  for (const status of ['UNDER_REVIEW', 'VERIFIED']) {
    await patch(path + '/status', admin.auth, { status, reason: 'Synthetic scoped review' }).expect(200);
  }
  const responderAccount = await db.user.findUniqueOrThrow({ where: { id: responder.id } });
  const teamId = responderAccount.rescueTeamId!;
  await db.rescueTeam.update({ where: { id: teamId }, data: { jurisdictionKey: outsideKey } });
  await post('/rescue-assignments', admin.auth, { incidentId: id, rescueTeamId: teamId }).expect(404);
  await db.rescueTeam.update({ where: { id: teamId }, data: { jurisdictionKey: key } });
  await post('/rescue-assignments', admin.auth, { incidentId: id, rescueTeamId: teamId }).expect(409);
  const readiness = { teamId, reportedBy: admin.id, available: true, capacity: 1,
    capabilities: ['FLOOD'], latitude: 19.07, longitude: 72.87, reportedAt: new Date() };
  await db.rescueTeamReadiness.upsert({ where: { teamId }, create: readiness, update: readiness });
  const assignment = (await post('/rescue-assignments', admin.auth, { incidentId: id, rescueTeamId: teamId })
    .expect(201)).body.data;
  await get('/rescue-assignments/' + assignment.id, responder.auth).expect(200);
  await get('/rescue-assignments/' + assignment.id, reserve.auth).expect(404);
  await get('/rescue-assignments/' + assignment.id, outside.auth).expect(404);
  const assignmentPath = '/rescue-assignments/' + assignment.id + '/status';
  await patch(assignmentPath, responder.auth, { status: 'ACKNOWLEDGED' }).expect(409);
  await patch(assignmentPath, outside.auth, { status: 'DISPATCHED', notes: 'Out-of-scope evidence' }).expect(404);
  await db.rescueTeamReadiness.update({ where: { teamId }, data: { available: false } });
  await patch(assignmentPath, admin.auth, { status: 'DISPATCHED', notes: 'Synthetic dispatch evidence' }).expect(409);
  await db.rescueTeamReadiness.update({ where: { teamId }, data: { available: true } });
  await patch(assignmentPath, admin.auth, { status: 'DISPATCHED', notes: 'Synthetic dispatch evidence' }).expect(200);
  await patch('/rescue-assignments/' + assignment.id + '/status', responder.auth, { status: 'ACKNOWLEDGED' }).expect(200);

  const assistance = '/assistance-offers';
  const notification = await db.nearbyEmergencyEvent.create({ data: {
    incidentId: foreignId, expiresAt: new Date(now - 1000),
    recipients: { create: { recipientId: other.id, response: 'OFFERED' } }
  }, include: { recipients: true } });
  await post(assistance, other.auth, {
    nearbyNotificationId: notification.recipients[0].id, assistanceType: 'FOOD_WATER'
  }).expect(404);
  const offer = (await post(assistance, owner.auth, {
    incidentId: id, assistanceType: 'FOOD_WATER', message: 'Synthetic mutual aid supplies.'
  }).expect(201)).body.data;
  const scopedOffers = (auth: string) => get(assistance + '?incidentId=' + id, auth).expect(200);
  assert.equal((await scopedOffers(admin.auth)).body.data.items[0].canReview, true);
  assert.equal((await scopedOffers(operator.auth)).body.data.items[0].canReview, false);
  assert.deepEqual((await scopedOffers(outside.auth)).body.data.items, []);
  assert.deepEqual((await scopedOffers(other.auth)).body.data.items, []);
  const decide = (auth: string) => patch(assistance + '/' + offer.id + '/status', auth, { status: 'ACCEPTED' });
  await decide(operator.auth).expect(404);
  await decide(outside.auth).expect(404);
  await decide(owner.auth).expect(403);
  await decide(admin.auth).expect(200);
  const notices = await db.communicationEvent.findMany({ where: { sourceIncidentId: id, kind: 'ASSISTANCE_ACCEPTED' } });
  assert.equal(notices.length, 2);
  assert.ok(notices.every(notice => !notice.synthetic));
  assert.ok(notices.some(notice => notice.assignmentId === assignment.id));


  const old = receipts[2];
  await db.incidentReport.update({ where: { id: old }, data: {
    jurisdictionKey: key, status: 'RESOLVED',
    statusHistory: { create: { newStatus: 'RESOLVED', createdAt: new Date(now - 91 * 86_400_000) } }
  } });
  assert.equal((await get('/emergencies/' + old, owner.auth).expect(200)).body.data.latitude, null);
  assert.notEqual((await db.incidentReport.findUniqueOrThrow({ where: { id: old } })).latitude, null);

  // A new worker connection can replay the durable outbox without producing a second inbox entry.
  const restarted = new PrismaClient();
  try {
    await processCommunication(restarted);
  } finally {
    await restarted.$disconnect();
  }
  assert.equal(await db.nearbyNotification.count({ where: { id: notice.id } }), 1);

  const racing = receipts[3];
  await db.incidentReport.update({ where: { id: racing }, data: { jurisdictionKey: key } });
  let release!: () => void;
  let locked!: () => void;
  const waitForRelease = new Promise<void>(resolve => { release = resolve; });
  const rowLocked = new Promise<void>(resolve => { locked = resolve; });
  const revocation = db.$transaction(async tx => {
    await tx.staffJurisdictionGrant.updateMany({ where: { userId: admin.id, permission: 'REVIEW', jurisdictionKey: key },
      data: { revokedAt: new Date() } });
    locked();
    await waitForRelease;
  });
  await rowLocked;
  const competingReview = patch('/emergencies/' + racing + '/status', admin.auth, { status: 'UNDER_REVIEW' }).then(result => result);
  try {
    assert.equal(await Promise.race([competingReview.then(() => 'returned'),
      new Promise(resolve => setTimeout(() => resolve('waiting'), 100))]), 'waiting');
  } finally {
    release();
    await revocation;
  }
  assert.equal((await competingReview).status, 404);
  assert.equal((await db.incidentReport.findUniqueOrThrow({ where: { id: racing } })).status, 'RECEIVED');

  await db.staffJurisdictionGrant.updateMany({ where: { userId: admin.id, permission: 'READ' }, data: { revokedAt: new Date() } });
  await get(path, admin.auth).expect(404);
  assert.ok((await get('/emergencies', admin.auth).expect(200)).body.data.items.length === 0);
  durations.sort((left, right) => left - right);
  console.log(JSON.stringify({ workload: 'six concurrent authenticated SOS submissions', milliseconds: durations.map(Math.round) }));
});

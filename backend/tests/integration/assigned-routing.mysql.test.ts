import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, realpath, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../../src/app.js';

test('assigned responder routing through real Express, isolated MySQL and private FastAPI', {
  skip: process.env.RUN_ASSIGNED_ROUTING_MYSQL !== 'true', timeout: 45_000
}, async t => {
  const url = new URL(process.env.DATABASE_URL!);
  const socket = url.searchParams.get('socket')!;
  assert.match(socket, /^\/(?:private\/)?tmp\/resq-faculty\.[A-Za-z0-9]+\/mysql\.sock$/);
  assert.equal(url.hostname, 'localhost');
  assert.equal(url.pathname, '/resq_faculty_demo');
  assert.equal(process.env.RESQ_LOCAL_DEMO, 'true');
  const db = new PrismaClient();
  t.after(() => db.$disconnect());
  const [server] = await db.$queryRaw<{ datadir: string; offline: bigint }[]>`
    SELECT @@datadir AS datadir, @@skip_networking AS offline
  `;
  assert.equal(Number(server.offline), 1);
  assert.equal(await realpath(server.datadir), await realpath(join(dirname(socket), 'data')));
  const accounts = JSON.parse(await readFile(join(dirname(socket), 'accounts.json'), 'utf8'));
  const api = request(createApp({ prismaClient: db }));
  const base = '/api/v1';

  async function login(account: string, surface: string) {
    const response = await api.post(base + '/auth/login').send({
      email: account + '@resq-demo.invalid', password: accounts[account], surface
    }).expect(200);
    return { id: response.body.data.user.id as string, auth: 'Bearer ' + response.body.data.token };
  }

  const admin = await login('admin', 'admin');
  const citizen = await login('citizen', 'citizen');
  const responder = await login('rescue', 'rescue');
  const foreign = await login('reserve', 'rescue');
  const team = await db.user.findUniqueOrThrow({ where: { id: responder.id }, select: { rescueTeamId: true } });

  const incident = await db.incidentReport.create({ data: {
    clientSubmissionId: randomUUID(), reporterId: citizen.id, incidentType: 'FLOOD', description: 'Synthetic route fixture',
    latitude: 0, longitude: .002, locationSource: 'USER_PIN', createdAt: new Date(),
    status: 'VERIFIED', verificationStatus: 'VERIFIED'
  } });
  const assigned = (await api.post(base + '/rescue-assignments').set('Authorization', admin.auth)
    .send({ incidentId: incident.id, rescueTeamId: team.rescueTeamId }).expect(201)).body.data;

  const exercise = await api.post(base + '/emergency-intelligence/' + incident.id + '/route-exercise')
    .set('Authorization', responder.auth).send({
      start: 'station', goal: 'hospital', blocked: [], evidenceAt: new Date().toISOString()
    }).expect(200);
  assert.equal(exercise.body.data.chosen, 'rl');
  assert.equal(exercise.body.data.dataMode, 'SIMULATED');

  const path = base + '/rescue-assignments/' + assigned.id + '/route';
  const position = { latitude: 0, longitude: 0, capturedAt: new Date().toISOString(), accuracyMeters: 10 };
  const post = (auth: string, body: object = { position }) => api.post(path).set('Authorization', auth).send(body);
  await api.post(path).send({ position }).expect(401);
  await post(citizen.auth).expect(403);
  await post(admin.auth).expect(403);
  const hidden = await post(foreign.auth).expect(404);
  assert.equal(hidden.body.data, undefined);
  assert.ok(!JSON.stringify(hidden.body).includes('coordinates'));
  await post(responder.auth, { position, destination: { latitude: 1, longitude: 1 } }).expect(400);
  await post(responder.auth, { position: { ...position, capturedAt: new Date(Date.now() - 125_000).toISOString() } }).expect(400);

  const history = (auth: string) => api.get(path + '/history').set('Authorization', auth);
  await api.get(path + '/history').expect(401);
  await history(citizen.auth).expect(403);
  await history(foreign.auth).expect(404);

  process.env.RESQ_ASSIGNED_ROUTING_EXERCISE_RL = 'false';
  const found = await post(responder.auth).expect(200).expect('Cache-Control', 'no-store');
  const route = found.body.data;
  assert.equal(route.dataMode, 'EXERCISE');
  assert.equal(route.status, 'ROUTE_FOUND');
  assert.equal(route.fallbackReason, 'RL_SIMULATION_ONLY');
  assert.equal(route.estimatedDurationSeconds, 20);
  assert.equal(route.alternatives[0].estimatedDurationSeconds, 40);
  assert.deepEqual(route.coordinates, [[0, 0], [.001, 0], [.002, 0]]);
  assert.equal(route.origin.source, 'RESPONDER_DEVICE_REPORTED');
  assert.equal(route.destination.source, 'USER_PIN');
  const audit = await db.incidentLocationAccess.findUniqueOrThrow({ where: { id: route.routeId } });
  assert.equal(audit.actorId, responder.id);
  assert.equal(audit.incidentId, incident.id);

  const unchanged = await post(responder.auth, { position, previousRevision: route.revision }).expect(200);
  assert.deepEqual(unchanged.body.data, { status: 'UNCHANGED', revision: route.revision });
  assert.equal(await db.incidentLocationAccess.count({ where: { actorId: responder.id, incidentId: incident.id } }), 1);

  // A deliberate fixture-only enablement exercises RL on the same assigned route API.
  process.env.RESQ_ASSIGNED_ROUTING_EXERCISE_RL = 'true';
  const rl = (await post(responder.auth, { position, previousRevision: route.revision }).expect(200)).body.data;
  assert.equal(rl.algorithm, 'RL');
  assert.equal(rl.policyVersion, 'synthetic-fixture-policy');
  assert.equal(rl.dataMode, 'EXERCISE');
  assert.equal(rl.fallbackReason, null);
  assert.ok(rl.mapRoads.length);

  const same = (await post(responder.auth).expect(200)).body.data;
  assert.equal(same.routeId, rl.routeId);
  const policyPath = process.env.ROUTING_FROZEN_POLICY_FILE!;
  const rawPolicy = await readFile(policyPath, 'utf8');
  await rename(policyPath, policyPath + '.saved');
  const missingPolicy = (await post(responder.auth, { position, previousRevision: rl.revision }).expect(200)).body.data;
  assert.equal(missingPolicy.algorithm, 'A_STAR');
  assert.equal(missingPolicy.fallbackReason, 'POLICY_MISSING');
  await writeFile(policyPath, 'bad JSON');
  const malformed = (await post(responder.auth, { position, previousRevision: missingPolicy.revision }).expect(200)).body.data;
  assert.equal(malformed.fallbackReason, 'POLICY_INVALID');
  await writeFile(policyPath, rawPolicy);

  const alert = await db.disasterAlert.create({ data: {
    title: 'Synthetic area warning', description: 'Published fixture', severity: 'HIGH', type: 'FLOOD',
    area: 'Fixture destination', latitude: 0, longitude: .002, radiusKm: 1, status: 'PUBLISHED',
    isDemo: true, publishedAt: new Date(), expiresAt: new Date(Date.now() + 300_000)
  } });
  const withContext = (await post(responder.auth, { position, previousRevision: rl.revision }).expect(200)).body.data;
  assert.equal(withContext.algorithm, 'RL');
  assert.equal(withContext.areaAlerts.items[0].id, alert.id);
  assert.notEqual(withContext.routeId, rl.routeId);
  assert.ok(Date.parse(withContext.provenance.validUntil) <= alert.expiresAt.getTime());

  const snapshotPath = process.env.ROUTING_CONDITION_SNAPSHOT_FILE!;
  const snapshot = JSON.parse(await readFile(snapshotPath, 'utf8'));
  async function replaceSnapshot(value: object) {
    await writeFile(snapshotPath + '.new', JSON.stringify(value));
    await rename(snapshotPath + '.new', snapshotPath);
  }
  const condition = { start: 'a', end: 'b', kind: 'CLOSURE', status: 'VERIFIED_PROHIBITED',
    source: 'Synthetic road authority', observedAt: snapshot.observedAt, validUntil: snapshot.validUntil };
  await replaceSnapshot({ ...snapshot, id: 'closure-revision', conditions: [condition] });
  const rerouted = (await post(responder.auth, { position, previousRevision: withContext.revision }).expect(200)).body.data;
  assert.equal(rerouted.estimatedDurationSeconds, 40);
  assert.equal(rerouted.algorithm, 'A_STAR');
  assert.equal(rerouted.fallbackReason, 'POLICY_ROUTE_INVALID');
  assert.equal(rerouted.conditions[0].status, 'VERIFIED_PROHIBITED');
  assert.notEqual(rerouted.routeId, route.routeId);

  await replaceSnapshot({ ...snapshot, id: 'blocked-revision', conditions: [
    condition, { ...condition, end: 'c', kind: 'FLOOD', status: 'REPORTED' }
  ] });
  const unavailable = (await post(responder.auth, { position, previousRevision: rerouted.revision }).expect(200)).body.data;
  assert.equal(unavailable.status, 'NO_ROUTE_FOUND');
  assert.equal(unavailable.conditions[1].status, 'REPORTED');
  assert.deepEqual(unavailable.coordinates, []);

  await replaceSnapshot({ ...snapshot, id: 'invalid-revision', validUntil: snapshot.observedAt });
  await post(responder.auth).expect(503);

  await replaceSnapshot(snapshot);
  // Emulate a destination correction already accepted by the authority and persisted by the incident workflow.
  await db.incidentReport.update({ where: { id: incident.id }, data: { longitude: .001 } });
  const updated = (await post(responder.auth, { position, previousRevision: route.revision }).expect(200)).body.data;
  assert.equal(updated.destination.longitude, .001);
  assert.equal(updated.estimatedDurationSeconds, 10);
  assert.equal(updated.fallbackReason, 'POLICY_DESTINATION_NOT_COVERED');
  const records = (await history(responder.auth).expect(200).expect('Cache-Control', 'no-store')).body.data.items;
  assert.deepEqual(records.map((item: { id: string }) => item.id), [
    updated.routeId, unavailable.routeId, rerouted.routeId, withContext.routeId, malformed.routeId,
    missingPolicy.routeId, rl.routeId, route.routeId
  ]);
  assert.equal(records[0].previousRouteId, unavailable.routeId);
  assert.equal(records[2].evidence.conditions[0].status, 'VERIFIED_PROHIBITED');
  assert.match(records[6].evidence.pathFingerprint, /^[a-f0-9]{64}$/);
  assert.equal(records[6].evidence.policyVersion, 'synthetic-fixture-policy');
  assert.ok(!/coordinates?|latitude|longitude|mapRoads/.test(JSON.stringify(records)));
  const stored = await db.rescueAssignment.findUniqueOrThrow({ where: { id: assigned.id } });
  assert.equal(stored.status, 'ASSIGNED');
  await api.patch(base + '/rescue-assignments/' + assigned.id + '/status').set('Authorization', admin.auth)
    .send({ status: 'CANCELLED', notes: 'Synthetic reassignment check' }).expect(200);
  await post(responder.auth).expect(404);
  await history(responder.auth).expect(404);
});

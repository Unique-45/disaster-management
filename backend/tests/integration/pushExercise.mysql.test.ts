import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { processCommunication, processPush, queueNotice } from '../../src/services/communication.service.js';
import { deliverNearbyInbox } from '../../src/services/nearbyEmergency.service.js';

test('exercise binding, bounded retry and separate receipt evidence on isolated MySQL', {
  skip: process.env.RUN_PUSH_EXERCISE_MYSQL !== 'true', timeout: 30_000
}, async t => {
  const url = new URL(process.env.DATABASE_URL ?? 'invalid:');
  const socket = url.searchParams.get('socket') ?? '';
  assert.match(socket, /^\/(?:private\/)?tmp\/resq-faculty\.[A-Za-z0-9]+\/mysql\.sock$/);
  assert.equal(url.hostname, 'localhost');
  assert.equal(url.pathname, '/resq_faculty_demo');
  assert.equal(process.env.RESQ_LOCAL_DEMO, 'true');
  assert.notEqual(process.env.NODE_ENV, 'production');
  assert.equal(process.env.COMMUNICATION_ENABLED, 'true');
  const db = new PrismaClient();
  t.after(() => db.$disconnect());
  const [server] = await db.$queryRaw<{ datadir: string; networkingOff: bigint }[]>`
    SELECT @@datadir AS datadir, @@skip_networking AS networkingOff
  `;
  assert.equal(Number(server.networkingOff), 1);
  assert.equal(await realpath(server.datadir), await realpath(join(dirname(socket), 'data')));
  const passwords = JSON.parse(await readFile(join(dirname(socket), 'accounts.json'), 'utf8'));
  const app = request(createApp({ prismaClient: db }));
  const root = '/api/v1';
  const post = (token: string, path: string, data: object) =>
    app.post(root + path).set('Authorization', 'Bearer ' + token).send(data);
  const login = async (account: 'citizen' | 'helper') => {
    const response = await app.post(root + '/auth/login').send({
      email: account + '@resq-demo.invalid', password: passwords[account], surface: 'citizen'
    }).expect(200);
    return { token: response.body.data.token as string, id: response.body.data.user.id as string };
  };
  const owner = await login('citizen');
  const other = await login('helper');
  const deviceId = randomUUID();
  const initial = { deviceId, permission: true, token: 'exercise-' + randomUUID() };
  const bind = (data: typeof initial, token = owner.token) => post(token, '/notifications/devices', data);
  const bindingId = (await bind(initial).expect(200)).body.data.id as string;
  assert.equal((await bind(initial).expect(200)).body.data.id, bindingId);

  const entries = async (kind: string, expiresAt?: Date, token = owner.token) => {
    const source = randomUUID();
    await db.$transaction(tx => queueNotice(tx, source, kind, { owner: owner.id }, 2, expiresAt));
    await processCommunication(db);
    const response = await app.get(root + '/notifications').set('Authorization', 'Bearer ' + token).expect(200);
    const item = response.body.data.items.find((row: { kind: string }) => row.kind === kind);
    assert.ok(item, kind);
    return {
      id: item.id as string,
      attempt: (bound: string) => db.pushAttempt.findUniqueOrThrow({
        where: { notificationId_bindingId: { notificationId: item.id, bindingId: bound } }
      })
    };
  };

  const rotatedNotice = await entries('TASK16_ROTATION');
  await bind({ ...initial, deviceId: randomUUID() }, other.token).expect(403);
  await bind({ ...initial, token: 'exercise-' + randomUUID() }, other.token).expect(403);
  assert.equal((await rotatedNotice.attempt(bindingId)).state, 'QUEUED');
  const rotated = (await bind({ ...initial, token: 'exercise-' + randomUUID() }).expect(200)).body.data.id as string;
  assert.notEqual(rotated, bindingId);
  assert.equal((await rotatedNotice.attempt(bindingId)).state, 'CANCELLED');

  const nearExpiry = await entries('TASK16_EXPIRES', new Date(Date.now() + 30_000));
  let accepts = 0;
  await processPush(db, { async accept() { accepts++; return 'TRANSIENT'; } });
  assert.equal(accepts, 1);
  assert.equal((await nearExpiry.attempt(rotated)).state, 'FAILED');
  assert.equal((await nearExpiry.attempt(rotated)).tries, 1);

  const readable = await entries('TASK16_RECEIPTS');
  const provider = { async accept() { accepts++; return 'ACCEPTED' as const; } };
  await Promise.all([processPush(db, provider), processPush(db, provider)]);
  assert.equal(accepts, 2);
  const accepted = await readable.attempt(rotated);
  assert.equal(accepted.state, 'PROVIDER_ACCEPTED');
  assert.ok(accepted.acceptedAt);
  assert.equal(accepted.deliveredAt, null);
  assert.equal((await db.nearbyNotification.findUniqueOrThrow({ where: { id: readable.id } })).acknowledgedAt, null);

  const receiptPath = '/notifications/devices/' + rotated + '/receipts/' + readable.id;
  await post(other.token, receiptPath, {}).expect(404);
  const receipt = (await post(owner.token, receiptPath, {}).expect(200)).body.data;
  assert.deepEqual(receipt, { state: 'DEVICE_REPORTED', synthetic: true });
  const reported = await readable.attempt(rotated);
  assert.ok(reported.deliveredAt);
  assert.equal((await db.nearbyNotification.findUniqueOrThrow({ where: { id: readable.id } })).acknowledgedAt, null);
  await post(owner.token, receiptPath, {}).expect(200);
  assert.deepEqual((await readable.attempt(rotated)).deliveredAt, reported.deliveredAt);
  await post(owner.token, '/notifications/' + readable.id + '/acknowledge', {}).expect(200);
  assert.ok((await db.nearbyNotification.findUniqueOrThrow({ where: { id: readable.id } })).acknowledgedAt);
  const expiring = await entries('TASK16_EXPIRED_PRIVATE_NOTICE');
  const expiredNotice = await db.nearbyNotification.findUniqueOrThrow({ where: { id: expiring.id } });
  await db.communicationEvent.update({ where: { id: expiredNotice.communicationId! },
    data: { expiresAt: new Date(Date.now() - 1000) } });
  await post(owner.token, '/notifications/' + expiring.id + '/open', {}).expect(409);
  await post(owner.token, '/notifications/' + expiring.id + '/acknowledge', {}).expect(409);
  const unchanged = await db.nearbyNotification.findUniqueOrThrow({ where: { id: expiring.id } });
  assert.equal(unchanged.openedAt, null);
  assert.equal(unchanged.acknowledgedAt, null);

  const badTokenNotices = [await entries('TASK16_BAD_TOKEN'), await entries('TASK16_BAD_TOKEN_SIBLING')];
  await processPush(db, { async accept() { accepts++; return 'INVALID_TOKEN'; } });
  assert.equal(accepts, 3);
  const invalidatedStates = (await Promise.all(badTokenNotices.map(notice => notice.attempt(rotated))))
    .map(item => item.state).sort();
  assert.deepEqual(invalidatedStates, ['CANCELLED', 'FAILED']);
  assert.ok((await db.pushBinding.findUniqueOrThrow({ where: { id: rotated } })).revokedAt);

  const logoutBinding = (await bind({ ...initial, token: 'exercise-' + randomUUID() }).expect(200)).body.data.id;
  const logoutNotice = await entries('TASK16_LOGOUT');
  await post(owner.token, '/auth/logout', {}).expect(200);
  await processPush(db, provider);
  assert.equal(accepts, 3);
  assert.equal((await logoutNotice.attempt(logoutBinding)).state, 'CANCELLED');
  await bind(initial).expect(401);

  process.env.ANDROID_FCM_ENABLED = 'true';
  process.env.ANDROID_FCM_TOKEN_KEY = randomUUID().replaceAll('-', '') + randomUUID().replaceAll('-', '');
  process.env.NEARBY_INBOX_ENABLED = 'true';
  const native = (await app.post(root + '/auth/login').send({ email: 'citizen@resq-demo.invalid',
    password: passwords.citizen, surface: 'citizen', sessionTransport: 'NATIVE' }).expect(200)).body.data;
  const android = { deviceId: randomUUID(), platform: 'ANDROID', permission: true, token: 'android-test:' + randomUUID() };
  const register = async (input = android) => (await bind(input, native.token).expect(200)).body.data.id as string;
  const registration = await register();
  assert.equal(await register(), registration);
  const sealed = await db.pushBinding.findUniqueOrThrow({ where: { id: registration } });
  assert.ok(sealed.androidToken && !Buffer.from(sealed.androidToken).includes(android.token));
  await bind({ ...android, deviceId: randomUUID() }, other.token).expect(403);
  await bind({ ...android, token: 'android-test:' + randomUUID() }, other.token).expect(403);

  const fix = { latitude: 19.076, longitude: 72.8777, accuracyMeters: 10, capturedAt: new Date().toISOString() };
  await post(native.token, '/nearby/position', fix).expect(204);
  const submitted = await post(other.token, '/emergencies', { clientSubmissionId: randomUUID(), incidentType: 'FLOOD',
    description: 'Synthetic Android notification test', latitude: 19.078, longitude: fix.longitude,
    severity: 'HIGH', locationSource: 'GPS', locationAccuracyMeters: 10,
    locationCapturedAt: fix.capturedAt, createdAt: fix.capturedAt, reportKind: 'QUICK_SOS' }).expect(201);
  assert.equal(submitted.body.data.committed, true);
  await deliverNearbyInbox(db);
  const sos = await db.nearbyNotification.findFirstOrThrow({ where: { incidentId: submitted.body.data.reportId, recipientId: owner.id } });
  const attempt = () => db.pushAttempt.findUniqueOrThrow({ where: { notificationId_bindingId: { notificationId: sos.id, bindingId: registration } } });
  assert.equal((await attempt()).state, 'QUEUED');
  let sends = 0;
  const acceptAndroid = async () => {
    sends++;
    return { state: 'PROVIDER_ACCEPTED' as const, providerMessageId: 'projects/disaster-management-app1/messages/fixture' };
  };
  await processPush(db, provider, undefined, acceptAndroid);
  await processPush(db, provider, undefined, acceptAndroid);
  assert.equal(sends, 1);
  const providerAccepted = await attempt();
  assert.equal(providerAccepted.state, 'PROVIDER_ACCEPTED');
  assert.ok(providerAccepted.providerMessageId && providerAccepted.acceptedAt);
  assert.equal(providerAccepted.deliveredAt, null);
  const reportReceipt = '/notifications/devices/' + registration + '/receipts/' + sos.id;
  await post(other.token, reportReceipt, { attemptId: providerAccepted.id }).expect(404);
  await post(native.token, reportReceipt, { attemptId: randomUUID() }).expect(404);
  const deviceReceipt = await post(native.token, reportReceipt, { attemptId: providerAccepted.id }).expect(200);
  assert.deepEqual(deviceReceipt.body.data, { state: 'DEVICE_REPORTED', synthetic: false });
  await post(native.token, reportReceipt, { attemptId: providerAccepted.id }).expect(200);
  assert.ok((await attempt()).deliveredAt);
  const readLinked = (token: string, id: string) => app.get(root + '/nearby/inbox/' + id)
    .set('Authorization', 'Bearer ' + token);
  assert.equal((await readLinked(native.token, sos.id).expect(200)).body.data.id, sos.id);
  await readLinked(other.token, sos.id).expect(404);
  await readLinked(native.token, 'invalid').expect(400);
  assert.equal((await db.nearbyNotification.findUniqueOrThrow({ where: { id: sos.id } })).acknowledgedAt, null);
  const patch = (id: string, action: string, token = native.token) => app.patch(root + '/nearby/inbox/' + id + '/' + action)
    .set('Authorization', 'Bearer ' + token);
  await patch(sos.id, 'acknowledge', other.token).expect(404);
  await patch(sos.id, 'acknowledge').expect(409);
  await patch(sos.id, 'open').expect(200);
  const ack = await patch(sos.id, 'acknowledge').expect(200);
  assert.ok(ack.body.data.acknowledgedAt);
  assert.equal((await patch(sos.id, 'acknowledge').expect(200)).body.data.acknowledgedAt, ack.body.data.acknowledgedAt);

  const pending = await entries('ANDROID_PENDING_ROTATION', undefined, native.token);
  const oldAttempt = await pending.attempt(registration);
  const nextAt = new Date(Date.now() + 60_000);
  await db.pushAttempt.update({ where: { id: oldAttempt.id }, data: { nextAt, tries: 2 } });
  const refreshed = { ...android, token: 'android-test:' + randomUUID() };
  const refreshedId = await register(refreshed);
  assert.notEqual(refreshedId, registration);
  assert.equal((await pending.attempt(registration)).state, 'CANCELLED');
  const carried = await pending.attempt(refreshedId);
  assert.equal(carried.state, 'QUEUED');
  assert.equal(carried.tries, 2);
  assert.deepEqual(carried.nextAt, nextAt);
  assert.equal(await db.pushAttempt.count({ where: { bindingId: refreshedId, notificationId: sos.id } }), 0);
  assert.equal((await db.pushBinding.findUniqueOrThrow({ where: { id: registration } })).androidToken, null);
  const enqueue = async (kind: string) => {
    await db.$transaction(tx => queueNotice(tx, randomUUID(), kind, { owner: owner.id }));
    await processCommunication(db);
  };
  await enqueue('ANDROID_INVALID_FIXTURE');
  await processPush(db, provider, undefined, async () => ({ state: 'INVALID_DESTINATION' }));
  const invalid = await db.pushBinding.findUniqueOrThrow({ where: { id: refreshedId } });
  assert.ok(invalid.revokedAt);
  assert.equal(invalid.androidToken, null);
  const revoked = await register({ ...android, token: 'android-test:' + randomUUID() });
  await post(other.token, '/notifications/devices/' + revoked + '/revoke', {}).expect(404);
  await post(native.token, '/notifications/devices/' + revoked + '/revoke', {}).expect(204);
  const logout = await register({ ...android, token: 'android-test:' + randomUUID() });
  await enqueue('ANDROID_LOGOUT_FIXTURE');
  await post(native.token, '/auth/session/end', { token: native.refreshToken }).expect(200);
  assert.equal((await db.pushBinding.findUniqueOrThrow({ where: { id: logout } })).androidToken, null);
  assert.equal(await db.pushAttempt.count({ where: { bindingId: logout, state: 'QUEUED' } }), 0);
});

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { processCommunication, processPush, queueNotice } from '../../src/services/communication.service.js';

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

  const entries = async (kind: string, expiresAt?: Date) => {
    const source = randomUUID();
    await db.$transaction(tx => queueNotice(tx, source, kind, { owner: owner.id }, 2, expiresAt));
    await processCommunication(db);
    const response = await app.get(root + '/notifications').set('Authorization', 'Bearer ' + owner.token).expect(200);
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
});

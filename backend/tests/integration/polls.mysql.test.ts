import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { purgeExpiredPollVotes } from '../../src/routes/polls.routes.js';
import { processCommunication } from '../../src/services/communication.service.js';
import { hashPassword } from '../../src/utils/password.js';

test('polls govern publication, private delivery, ballots, expiry and retention on isolated MySQL', {
  skip: process.env.RUN_POLLS_MYSQL !== 'true', timeout: 30_000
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
  const secret = randomBytes(32).toString('hex');
  process.env.RESQ_POLLS_KEY = secret;
  process.env.COMMUNICATION_ENABLED = 'true';
  const api = request(createApp({ prismaClient: db }));
  const fixture = JSON.parse(await readFile(join(dirname(socket), 'accounts.json'), 'utf8'));
  const token = async (account: string, surface: string) => (await api.post('/api/v1/auth/login').send({
    email: `${account}@resq-demo.invalid`, password: fixture[account], surface
  }).expect(200)).body.data as { token: string; user: { id: string } };
  const author = await token('admin', 'admin');
  const moderator = await token('reviewer', 'admin');
  const citizen = await token('citizen', 'citizen');
  const outsider = await token('helper', 'citizen');
  const jurisdiction = 'polls-' + randomUUID();
  const now = Date.now();
  const validFrom = new Date(now - 30000);
  const expiresAt = new Date(now + 3600000);
  await db.staffJurisdictionGrant.createMany({ data: [author, moderator].map(staff => ({
    userId: staff.user.id, role: 'ADMIN', jurisdictionKey: jurisdiction, permission: 'POLL_MANAGE', validFrom, expiresAt
  })) });
  await db.communityPollEnrollment.create({ data: { jurisdictionKey: jurisdiction, citizenId: citizen.user.id,
    consentedAt: validFrom, expiresAt } });
  const syntheticPassword = 'Poll fixture synthetic password';
  const passwordHash = await hashPassword(syntheticPassword);
  const cohort = await Promise.all(Array.from({ length: 4 }, async () => {
    const mail = `${randomUUID()}@resq-demo.invalid`;
    fixture[mail.split('@')[0]] = syntheticPassword;
    const voter = await db.user.create({ data: { credential: { create: {
      emailAddress: mail, emailLookupKey: Buffer.from(mail), passwordHash, emailVerifiedAt: validFrom
    } } } });
    await db.communityPollEnrollment.create({ data: { jurisdictionKey: jurisdiction, citizenId: voter.id,
      consentedAt: validFrom, expiresAt } });
    return token(mail.split('@')[0], 'citizen');
  }));
  const get = (suffix: string, user = citizen) => api.get('/api/v1' + suffix).auth(user.token, { type: 'bearer' });
  const post = (suffix: string, user: typeof citizen, body: object) =>
    api.post('/api/v1' + suffix).auth(user.token, { type: 'bearer' }).send(body);
  const manage = '/polls/manage';
  const draft = { requestId: randomUUID(), jurisdiction, title: 'Community priorities',
    purpose: 'Prioritize local community needs in the exercise.', options: ['Shelter', 'Water'], durationHours: 24 };
  await post(manage, citizen, draft).expect(403);
  await post(manage, author, { ...draft, options: ['Shelter', 'shelter'] }).expect(400);
  const created = await Promise.all([post(manage, author, draft), post(manage, author, draft)]);
  assert.deepEqual(created.map(item => item.status).sort(), [200, 201]);
  assert.equal(created[0].body.data.id, created[1].body.data.id);
  const id = created[0].body.data.id;
  await post(manage, author, { ...draft, title: 'Changed title' }).expect(409);
  await get('/polls/' + id).expect(404);
  const publish = { action: 'OPEN', reason: 'Independent review confirmed scope and notice.' };
  await post(`${manage}/${id}/actions`, author, publish).expect(403);
  await post(`${manage}/${id}/actions`, moderator, publish).expect(200);
  await post(`${manage}/${id}/actions`, moderator, publish).expect(200);
  assert.equal(await db.communicationEvent.count({ where: { destinationKind: 'POLL', destinationId: id } }), 5);
  await processCommunication(db);
  const notices = (await get('/notifications').expect(200)).body.data.items as { id: string; kind: string }[];
  const intended = await db.nearbyNotification.findFirstOrThrow({ where: {
    recipientId: citizen.user.id, communication: { destinationKind: 'POLL', destinationId: id }
  } });
  const notice = notices.find(item => item.id === intended.id && item.kind === 'COMMUNITY_POLL_OPEN');
  assert.ok(notice);
  assert.equal((await get('/notifications/' + notice.id + '/destination').expect(200)).body.data.id, id);
  await get('/notifications/' + notice.id + '/destination', outsider).expect(404);
  await get('/polls/' + id, outsider).expect(404);
  const path = '/polls/' + id + '/vote';
  await post(path, outsider, { option: 0, consent: true }).expect(404);
  await post(path, citizen, { option: 0, consent: false }).expect(400);
  await post(path, citizen, { option: 2, consent: true }).expect(400);
  await Promise.all([post(path, citizen, { option: 0, consent: true }).expect(200),
    post(path, citizen, { option: 0, consent: true }).expect(200)]);
  await post(path, citizen, { option: 1, consent: true }).expect(409);
  process.env.RESQ_POLLS_KEY = randomBytes(32).toString('hex');
  await post(path, citizen, { option: 0, consent: true }).expect(503);
  process.env.RESQ_POLLS_KEY = secret;
  assert.equal(await db.communityPollVote.count({ where: { pollId: id } }), 1);
  assert.equal((await get('/polls/' + id).expect(200)).body.data.results, null);
  await Promise.all(cohort.map(voter => post(path, voter, { option: 0, consent: true }).expect(200)));

  const closed = { action: 'CLOSE', reason: 'Exercise window has concluded.' };
  await post(`${manage}/${id}/actions`, moderator, closed).expect(200);
  await get('/notifications/' + notice.id + '/destination').expect(404);
  const results = (await get('/polls/' + id).expect(200)).body.data;
  assert.equal(results.voted, true);
  assert.deepEqual(results.results, [[5, 9], null]);
  assert.ok(!JSON.stringify(results).includes(citizen.user.id));
  const history = (await get(manage + '/' + id, author).expect(200)).body.data.history;
  assert.deepEqual(history.map((row: { action: string }) => row.action), ['CREATE', 'OPEN', 'CLOSE']);

  const second = (await post(manage, author, { ...draft, requestId: randomUUID() }).expect(201)).body.data.id;
  await post(`${manage}/${second}/actions`, moderator, publish).expect(200);
  await db.communityPoll.update({ where: { id: second }, data: { closesAt: new Date(now - 30000) } });
  await post('/polls/' + second + '/vote', citizen, { option: 0, consent: true }).expect(409);
  assert.equal((await get('/polls/' + second).expect(200)).body.data.status, 'EXPIRED');
  await db.communityPollEnrollment.updateMany({ where: { jurisdictionKey: jurisdiction }, data: { revokedAt: new Date() } });
  await get('/polls/' + id).expect(404);
  await purgeExpiredPollVotes(db, new Date(now + 31 * 86400000));
  assert.equal(await db.communityPollVote.count({ where: { pollId: id } }), 0);
});

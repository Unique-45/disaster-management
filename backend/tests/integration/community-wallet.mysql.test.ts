import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { processCommunication } from '../../src/services/communication.service.js';

test('community and penalty workflows share the immutable wallet on disposable MySQL', {
  skip: process.env.RUN_COMMUNITY_WALLET_TEST !== 'true', timeout: 60_000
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
  await db.user.updateMany({ where: { credential: { emailAddress: 'operator@resq-demo.invalid' } },
    data: { role: 'ADMIN', demoGroundReviewer: true } });
  const api = request(createApp({ prismaClient: db }));
  const base = '/api/v1';
  const login = async (name: string, surface: string) => {
    const result = (await api.post(base + '/auth/login').send({
      email: name + '@resq-demo.invalid', password: accounts[name], surface
    }).expect(200)).body.data;
    return { auth: 'Bearer ' + result.token, id: result.user.id as string };
  };
  const owner = await login('citizen', 'citizen');
  const helper = await login('helper', 'citizen');
  const finder = await login('admin', 'admin');
  const authorizer = await login('reviewer', 'admin');
  const appealReviewer = await login('operator', 'admin');
  const get = (path: string, auth: string) => api.get(base + path).set('Authorization', auth);
  const post = (path: string, auth: string, body?: object) => api.post(base + path).set('Authorization', auth).send(body);
  process.env.RESQ_COMMUNITY_EXERCISE_RADIUS_KM = '2';
  delete process.env.RESQ_GROUND_PENALTY_EXERCISE;
  const position = async (userId: string, latitude: number) =>
    db.nearbyPosition.upsert({ where: { userId }, create: {
      userId, latitude, longitude: 77.2, capturedAt: new Date(), accuracyMeters: 10, expiresAt: new Date(Date.now() + 120_000)
    }, update: { latitude } });
  await position(owner.id, 28.6);
  await position(helper.id, 28.8);
  const create = { clientSubmissionId: randomUUID(), kind: 'REQUEST', category: 'FOOD',
    description: 'Need sealed food for the exercise', area: 'Fixture area', shareMeetingPoint: true };
  await post('/community/listings', owner.auth, { ...create, quantity: -1 }).expect(400);
  const listing = (await post('/community/listings', owner.auth, create).expect(201)).body.data;
  const repeated = (await post('/community/listings', owner.auth, create).expect(200)).body.data;
  assert.equal(repeated.id, listing.id);
  assert.ok(!JSON.stringify(listing).includes('meetingPoint'));
  const claim = '/community/nearby-requests/' + listing.id + '/accept';
  const nearby = (auth: string) => get('/community/nearby-requests', auth);
  assert.deepEqual((await nearby(helper.auth).expect(200)).body.data.items, []);
  await post(claim, helper.auth).expect(404);
  await position(helper.id, 28.601);
  const eligible = (await nearby(helper.auth).expect(200)).body.data.items;
  assert.equal(eligible[0].id, listing.id);
  assert.ok(!JSON.stringify(eligible).includes('28.6'));
  const accepted = (await post(claim, helper.auth).expect(200)).body.data;
  assert.equal((await post(claim, helper.auth).expect(200)).body.data.id, accepted.id);
  const destination = '/community/matches/' + accepted.id + '/destination';
  await get(destination, owner.auth).expect(404);
  assert.equal((await get(destination, helper.auth).expect(200)).body.data.latitude, 28.6);
  const act = (match: string, actor: string, action: string, extra = {}) => post('/community/matches/' + match + '/actions', actor, {
    action, reason: 'Fixture assistance and review evidence.', ...extra
  });
  await act(accepted.id, helper.auth, 'START', { includeLocationEvidence: true }).expect(200);
  await act(accepted.id, helper.auth, 'SUBMIT_COMPLETION', { includeLocationEvidence: true }).expect(200);
  await act(accepted.id, helper.auth, 'SUBMIT_COMPLETION').expect(200);
  await get(destination, helper.auth).expect(404);
  await act(accepted.id, finder.auth, 'VERIFY').expect(409);
  await act(accepted.id, owner.auth, 'CONFIRM_FULFILLMENT').expect(200);
  await act(accepted.id, helper.auth, 'VERIFY').expect(403);
  const credited = await Promise.all([act(accepted.id, finder.auth, 'VERIFY'), act(accepted.id, finder.auth, 'VERIFY')]);
  assert.deepEqual(credited.map(item => item.status), [200, 200]);
  const wallet = async () => (await get('/community/rewards', helper.auth).expect(200)).body.data;
  assert.equal((await wallet()).availablePoints, 25);
  const history = (await get('/community/matches/' + accepted.id + '/history', finder.auth).expect(200)).body.data.items;
  assert.ok(history.some((event: { locationEvidence?: { meters: number } }) => event.locationEvidence?.meters));
  await get('/community/rewards?cursor=' + (await wallet()).items[0].id, owner.auth).expect(404);

  async function extraMatch() {
    const extra = (await post('/community/listings', owner.auth, { ...create, clientSubmissionId: randomUUID() }).expect(201)).body.data;
    return (await post('/community/nearby-requests/' + extra.id + '/accept', helper.auth).expect(200)).body.data.id as string;
  }
  const another = (await post('/community/listings', owner.auth, { ...create, clientSubmissionId: randomUUID() }).expect(201)).body.data;
  await post('/community/nearby-requests/' + another.id + '/decline', helper.auth).expect(200);
  await post('/community/nearby-requests/' + another.id + '/decline', helper.auth).expect(200);
  assert.ok(!(await nearby(helper.auth).expect(200)).body.data.items.some((item: { id: string }) => item.id === another.id));
  await post('/community/nearby-requests/' + another.id + '/accept', helper.auth).expect(404);
  await post('/community/listings/' + another.id + '/cancel', owner.auth).expect(200);
  assert.equal((await get('/community/listings/' + another.id + '/history', owner.auth).expect(200)).body.data.items[1].status, 'CANCELLED');
  const withdrawn = await extraMatch();
  await act(withdrawn, helper.auth, 'WITHDRAW').expect(200);
  await get('/community/matches/' + withdrawn + '/destination', helper.auth).expect(404);
  const disputed = await extraMatch();
  await act(disputed, helper.auth, 'START').expect(200);
  await act(disputed, helper.auth, 'SUBMIT_COMPLETION').expect(200);
  await act(disputed, owner.auth, 'DISPUTE').expect(200);
  await act(disputed, finder.auth, 'REJECT').expect(200);
  const alternative = await extraMatch();
  await act(alternative, helper.auth, 'START').expect(200);
  await act(alternative, helper.auth, 'SUBMIT_COMPLETION').expect(200);
  await act(alternative, finder.auth, 'RECORD_ALTERNATIVE_EVIDENCE', { reviewerId: authorizer.id }).expect(200);
  await act(alternative, authorizer.auth, 'VERIFY').expect(200);
  assert.equal(await db.communityReward.count({ where: { matchId: alternative } }), 0);

  const startPolicy = new Date();
  const proposed = { action: 'PROPOSE', revision: 2, deliberateMisuse: true,
    reason: 'Documented synthetic deliberate misuse.', noticeReason: 'The finding identifies deliberate misuse in the exercise.' };
  async function falseReport(reporterId = helper.id) {
    const report = await db.groundReport.create({ data: {
      reporterId, clientSubmissionId: randomUUID(), submissionDigest: 'b'.repeat(64),
      type: 'FLOOD', description: 'Fixture assessed report.'
    } });
    await db.groundAssessmentRun.create({ data: { id: randomUUID(), reportId: report.id, generation: 1,
      attempt: 1, outcome: 'ASSESSED', result: { classification: 'FAKE' } } });
    return report.id;
  }
  const adminPath = (id: string) => '/operations/ground-reports/' + id + '/penalty';
  const ownerPath = (id: string) => '/ground-reports/' + id + '/penalty';
  async function recordFinding(id: string) {
    await api.patch(base + '/operations/ground-reports/' + id + '/review').set('Authorization', finder.auth)
      .send({ revision: 1, status: 'CONFIRMED_FALSE', notes: 'Independent synthetic source evidence examined.',
        citizenReason: 'A discrepancy was independently established.', incidentId: null, relatedId: null }).expect(200);
  }
  const id = await falseReport();
  await post(adminPath(id), authorizer.auth, proposed).expect(403);
  await db.groundPenaltyPolicy.create({ data: { version: 'fixture-v1', active: true, effectiveAt: startPolicy,
    rules: { points: 7, appealSeconds: 3, balanceRule: 'DECLINE_IN_FULL', approvalRef: 'local fixture only',
      termsRef: 'local fixture terms', authorizers: [authorizer.id, finder.id], appealReviewers: [appealReviewer.id] } } });
  await post(adminPath(id), authorizer.auth, proposed).expect(403);
  process.env.RESQ_GROUND_PENALTY_EXERCISE = 'true';
  await post(adminPath(id), authorizer.auth, proposed).expect(409); // AI alone
  await recordFinding(id);
  await post(adminPath(id), finder.auth, proposed).expect(409); // self-authorization
  await post(adminPath(id), authorizer.auth, proposed).expect(200);
  await post(adminPath(id), authorizer.auth, { action: 'POST', reason: 'Attempt before notice.' }).expect(409);
  for (let batch = 0; batch < 3; batch++) await processCommunication(db);
  assert.ok(await db.nearbyNotification.count({ where: { recipientId: helper.id, communication: { kind: 'GROUND_PENALTY_NOTICE' } } }));
  await get(ownerPath(id), owner.auth).expect(404);
  await post(ownerPath(id), helper.auth, { action: 'ACKNOWLEDGE_NOTICE' }).expect(200);
  await post(ownerPath(id), helper.auth, { action: 'APPEAL', reason: 'Independent evidence challenges the finding.' }).expect(200);
  await post(adminPath(id), authorizer.auth, { action: 'OVERTURN', reason: 'Attempt a conflicted adjudication.' }).expect(403);
  await post(adminPath(id), appealReviewer.auth, { action: 'OVERTURN', reason: 'The independent appeal succeeds.' }).expect(200);
  assert.equal((await wallet()).availablePoints, 25);

  const enforce = await falseReport();
  await recordFinding(enforce);
  await post(adminPath(enforce), authorizer.auth, proposed).expect(200);
  const open = (await post(ownerPath(enforce), helper.auth, { action: 'ACKNOWLEDGE_NOTICE' }).expect(200)).body.data.case;
  await setTimeout(Math.max(0, Date.parse(open.appealDeadline) - Date.now()) + 100);
  const postDebit = { action: 'POST', reason: 'Final authorized fixture deduction.' };
  const fixtureSql = (sql: string) => execFileSync('mysql',
    ['--no-defaults', '--socket=' + socket, '-uroot', '--delimiter=//', 'resq_faculty_demo', '-e', sql + '//']);
  fixtureSql(`CREATE TRIGGER fixture_reject_penalty_outbox BEFORE INSERT ON communication_events
    FOR EACH ROW BEGIN
      IF NEW.kind = 'GROUND_PENALTY_POSTED' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Fixture outbox failure'; END IF;
    END`);
  try {
    await post(adminPath(enforce), authorizer.auth, postDebit).expect(500);
    assert.equal(await db.communityReward.count({ where: { groundReportId: enforce } }), 0);
    assert.equal((await db.groundPenaltyCase.findUniqueOrThrow({ where: { reportId: enforce } })).status, 'RESPONSE_OPEN');
  } finally {
    fixtureSql('DROP TRIGGER fixture_reject_penalty_outbox');
  }

  const repeatedDebits = await Promise.all([post(adminPath(enforce), authorizer.auth, postDebit),
    post(adminPath(enforce), authorizer.auth, postDebit)]);
  assert.deepEqual(repeatedDebits.map(result => result.status), [200, 200]);
  const debited = await wallet();
  assert.equal(debited.availablePoints, 18);
  assert.equal(debited.deducted, 7);
  assert.equal(debited.verifiedContributions, 1);
  const debit = debited.items.find((entry: { kind: string }) => entry.kind === 'PENALTY_DEBIT');
  await assert.rejects(db.communityReward.update({ where: { id: debit.id }, data: { points: 0 } }));
  const correct = { action: 'CORRECT', reason: 'A later independent correction restores the debit.' };
  await Promise.all([post(adminPath(enforce), appealReviewer.auth, correct).expect(200),
    post(adminPath(enforce), appealReviewer.auth, correct).expect(200)]);
  const restored = await wallet();
  assert.equal(restored.availablePoints, 25);
  assert.equal(restored.items.find((entry: { kind: string }) => entry.kind === 'PENALTY_CORRECTION').originalId, debit.id);

  const upheld = await falseReport();
  await recordFinding(upheld);
  await post(adminPath(upheld), authorizer.auth, proposed).expect(200);
  await post(ownerPath(upheld), helper.auth, { action: 'ACKNOWLEDGE_NOTICE' }).expect(200);
  await post(ownerPath(upheld), helper.auth, { action: 'APPEAL', reason: 'An appeal pending independent review.' }).expect(200);
  await post(adminPath(upheld), authorizer.auth, postDebit).expect(409);
  const rejected = (await post(adminPath(upheld), appealReviewer.auth, { action: 'UPHOLD', reason: 'The appeal did not displace the finding.' }).expect(200)).body.data;
  assert.equal(rejected.case.status, 'UPHELD');
  assert.equal(rejected.case.entries.length, 0);

  const short = await falseReport(owner.id);
  await recordFinding(short);
  await post(adminPath(short), authorizer.auth, proposed).expect(200);
  const shortNotice = (await post(ownerPath(short), owner.auth, { action: 'ACKNOWLEDGE_NOTICE' }).expect(200)).body.data.case;
  await setTimeout(Math.max(0, Date.parse(shortNotice.appealDeadline) - Date.now()) + 100);
  const declined = (await post(adminPath(short), authorizer.auth, postDebit).expect(200)).body.data.case;
  assert.equal(declined.status, 'SHORTFALL');
  assert.equal(declined.entries.length, 0);
});

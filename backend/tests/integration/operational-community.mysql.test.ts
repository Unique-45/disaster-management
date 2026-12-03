import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import sharp from 'sharp';
import { createApp } from '../../src/app.js';
import { activateCommunityPolicy } from '../../src/services/communityPolicyActivation.js';
import { processCommunication } from '../../src/services/communication.service.js';

test('owner-approved community activation enforces non-demo scoping and the documented policies', {
  skip: process.env.RUN_COMMUNITY_WALLET_TEST !== 'true', timeout: 60_000
}, async t => {
  const url = new URL(process.env.DATABASE_URL!);
  const socket = url.searchParams.get('socket')!;
  assert.match(socket, /^\/(?:private\/)?tmp\/resq-faculty\.[A-Za-z0-9]+\/mysql\.sock$/);
  assert.equal(url.hostname, 'localhost');
  assert.equal(url.pathname, '/resq_faculty_demo');
  const db = new PrismaClient();
  t.after(() => db.$disconnect());
  const [server] = await db.$queryRaw<{ datadir: string; offline: bigint }[]>`
    SELECT @@datadir AS datadir, @@skip_networking AS offline
  `;
  assert.equal(Number(server.offline), 1);
  assert.equal(await realpath(server.datadir), await realpath(join(dirname(socket), 'data')));
  const accounts = JSON.parse(await readFile(join(dirname(socket), 'accounts.json'), 'utf8'));

  process.env.RESQ_LOCAL_DEMO = 'false';
  process.env.RESQ_COMMUNITY_ENABLED = 'true';
  process.env.RESQ_COMMUNITY_AREA = JSON.stringify({
    jurisdictionKey: 'fixture-north', south: 28, north: 29, west: 77, east: 78
  });
  process.env.RESQ_COMMUNITY_EVIDENCE_KEY = randomBytes(32).toString('hex');
  process.env.RESQ_GROUND_EVIDENCE_KEY = randomBytes(32).toString('hex');
  delete process.env.COMMUNICATION_ENABLED;
  delete process.env.NEARBY_INBOX_ENABLED;

  await db.user.updateMany({ where: { credential: { emailAddress: { in: ['operator@resq-demo.invalid', 'reserve@resq-demo.invalid'] } } },
    data: { role: 'ADMIN', demoGroundReviewer: false } });
  const api = request(createApp({ prismaClient: db }));
  await api.get('/api/ready').expect(200);
  const base = '/api/v1';
  async function login(alias: string, surface: string) {
    const { body } = await api.post(base + '/auth/login').send({
      email: alias + '@resq-demo.invalid', password: accounts[alias], surface
    }).expect(200);
    return { id: body.data.user.id as string, auth: 'Bearer ' + body.data.token };
  }
  const [finder, authorizer, appellate, outsider, owner, helper] = await Promise.all([
    login('admin', 'admin'), login('reviewer', 'admin'), login('operator', 'admin'), login('reserve', 'admin'),
    login('citizen', 'citizen'), login('helper', 'citizen')
  ]);
  const get = (path: string, token: string) => api.get(base + path).set('Authorization', token);
  const post = (path: string, token: string, body?: object) => api.post(base + path).set('Authorization', token).send(body);
  const manifest = {
    policyVersion: 'owner-fixture-v1', ownerApprovalRef: 'synthetic-owner-approval',
    termsRef: 'fixture-terms', reconciliationRef: 'fixture-reconciliation', appealRef: 'fixture-appeal',
    factFinders: [finder.id], authorizers: [authorizer.id], appealReviewers: [appellate.id],
    grantExpiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString()
  };
  await get('/operations/ground-reports', finder.auth).expect(403);
  await assert.rejects(activateCommunityPolicy(db, { ...manifest, appealReviewers: [finder.id] }));
  assert.equal((await activateCommunityPolicy(db, manifest)).replay, false);
  assert.equal((await activateCommunityPolicy(db, manifest)).replay, true);
  await assert.rejects(activateCommunityPolicy(db, { ...manifest, termsRef: 'changed-terms' }));
  const policy = await db.groundPenaltyPolicy.findUniqueOrThrow({ where: { version: manifest.policyVersion } });
  assert.equal(policy.jurisdictionKey, 'fixture-north');
  assert.deepEqual((policy.rules as Record<string, unknown>).points, 25);
  assert.deepEqual((policy.rules as Record<string, unknown>).appealSeconds, 30 * 86400);
  await get('/operations/ground-reports', outsider.auth).expect(403);
  await get('/community/rewards', outsider.auth).expect(403);

  const fix = (latitude: number) => ({ latitude, longitude: 77.2, accuracyMeters: 12, capturedAt: new Date().toISOString() });
  await post('/nearby/position', owner.auth, fix(28.5)).expect(204);
  await post('/nearby/position', helper.auth, fix(28.51)).expect(204);
  await get('/nearby/inbox', helper.auth).expect(503);
  const listing = (await post('/community/listings', owner.auth, { clientSubmissionId: randomUUID(),
    kind: 'REQUEST', category: 'FOOD', description: 'Synthetic field workflow assistance', area: 'Fixture',
    shareMeetingPoint: true }).expect(201)).body.data;
  const discovery = (await get('/community/nearby-requests', helper.auth).expect(200)).body.data;
  assert.ok(discovery.items.some((item: { id: string }) => item.id === listing.id));
  const accepted = (await post('/community/nearby-requests/' + listing.id + '/accept', helper.auth).expect(200)).body.data;
  const match = '/community/matches/' + accepted.id;
  assert.equal((await get(match + '/destination', helper.auth).expect(200)).body.data.latitude, 28.5);
  for (const [action, actor] of [['START', helper.auth], ['SUBMIT_COMPLETION', helper.auth],
    ['CONFIRM_FULFILLMENT', owner.auth], ['VERIFY', finder.auth]]) {
    await post(match + '/actions', actor, { action, reason: 'Fixture recorded evidence.' }).expect(200);
  }

  const image = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#224466' } }).jpeg().toBuffer();
  const submit = async () => (await post('/ground-reports', helper.auth, {
    clientSubmissionId: randomUUID(), type: 'FLOOD', description: 'Controlled operational-mode observation.',
    imagesBase64: [image.toString('base64')], location: fix(28.5)
  }).expect(201)).body.data.id as string;
  const evidence = { revision: 1, notes: 'Independent controlled evidence review.', citizenReason: 'Reviewed evidence.',
    incidentId: null, relatedId: null };
  const staff = (id: string) => '/operations/ground-reports/' + id;
  const review = (id: string, token: string, body: object) =>
    api.patch(base + staff(id) + '/review').set('Authorization', token).send(body);
  const genuine = await submit();
  await get(staff(genuine) + '/photos/1', finder.auth).expect(200);
  await review(genuine, finder.auth, { ...evidence, status: 'VERIFIED', useful: true,
    rewardEvidence: 'CORROBORATED_UNIQUE' }).expect(200);
  await post(staff(genuine) + '/reward', authorizer.auth, { action: 'CREDIT', revision: 2,
    reason: 'Verified eligibility.', citizenReason: 'Genuine report approved.' }).expect(200);
  assert.equal((await get('/community/rewards', helper.auth).expect(200)).body.data.availablePoints, 30);

  const foreign = await db.groundReport.create({ data: { type: 'FLOOD', description: 'Different jurisdiction fixture',
    reporterId: helper.id, clientSubmissionId: randomUUID(), submissionDigest: 'a'.repeat(64), communityJurisdiction: 'other-scope' } });
  await get(staff(foreign.id) + '/photos', finder.auth).expect(404);
  const falseId = await submit();
  await db.groundAssessmentRun.create({ data: { id: randomUUID(), reportId: falseId, generation: 1,
    attempt: 1, outcome: 'ASSESSED', result: { classification: 'FAKE' } } });
  await review(falseId, authorizer.auth, { ...evidence, status: 'CONFIRMED_FALSE' }).expect(403);
  await review(falseId, finder.auth, { ...evidence, status: 'CONFIRMED_FALSE' }).expect(200);
  const proposal = { action: 'PROPOSE', revision: 2, deliberateMisuse: true, reason: 'Controlled evidence of misuse.',
    noticeReason: 'Independent evidence of deliberate false reporting.' };
  await post(staff(falseId) + '/penalty', finder.auth, proposal).expect(403);
  await post(staff(falseId) + '/penalty', authorizer.auth, proposal).expect(200);
  await processCommunication(db);
  assert.ok(await db.nearbyNotification.count({
    where: { recipientId: helper.id, communication: { synthetic: false, kind: 'GROUND_PENALTY_NOTICE' } }
  }));
  const address = '/ground-reports/' + falseId + '/penalty';
  const view = (await post(address, helper.auth, { action: 'ACKNOWLEDGE_NOTICE' }).expect(200)).body.data;
  assert.equal(view.mode, 'OPERATIONAL');
  assert.equal(Date.parse(view.case.appealDeadline) - Date.parse(view.case.acknowledgedAt), 30 * 86400_000);
  await post(staff(falseId) + '/penalty', authorizer.auth, { action: 'POST', reason: 'Attempted before expiry.' }).expect(409);
  await post(address, helper.auth, { action: 'APPEAL', reason: 'Additional fixture evidence for my appeal.' }).expect(200);
  await post(staff(falseId) + '/penalty', authorizer.auth, { action: 'OVERTURN', reason: 'Conflicted appeal attempt.' }).expect(403);
  await post(staff(falseId) + '/penalty', appellate.auth, { action: 'OVERTURN', reason: 'Independent fixture disposition.' }).expect(200);
  assert.equal((await get('/community/rewards', helper.auth).expect(200)).body.data.availablePoints, 30);
  const finalId = await submit();
  await db.groundAssessmentRun.create({ data: { id: randomUUID(), reportId: finalId, generation: 1,
    attempt: 1, outcome: 'ASSESSED', result: { classification: 'FAKE' } } });
  await review(finalId, finder.auth, { ...evidence, status: 'CONFIRMED_FALSE' }).expect(200);
  const finalPath = staff(finalId) + '/penalty';
  await post(finalPath, authorizer.auth, proposal).expect(200);
  await post('/ground-reports/' + finalId + '/penalty', helper.auth, { action: 'ACKNOWLEDGE_NOTICE' }).expect(200);
  // Backdate only the synthetic case clock to exercise the documented 30-day policy without a real wait.
  const elapsedDeadline = new Date(Date.now() - 1000);
  await db.groundPenaltyCase.update({ where: { reportId: finalId }, data: {
    appealDeadline: elapsedDeadline, acknowledgedAt: new Date(elapsedDeadline.getTime() - 30 * 86400_000)
  } });
  const debit = { action: 'POST', reason: 'Authorized fixture disposition after the response window.' };
  await post(finalPath, authorizer.auth, debit).expect(200);
  await post(finalPath, authorizer.auth, debit).expect(200);
  const deducted = (await get('/community/rewards', helper.auth).expect(200)).body.data;
  assert.equal(deducted.availablePoints, 5);
  assert.equal(deducted.items.filter((item: {kind: string}) => item.kind === 'PENALTY_DEBIT').length, 1);
  await post(finalPath, appellate.auth, { action: 'CORRECT', reason: 'Independent post-debit fixture correction.' }).expect(200);
  assert.equal((await get('/community/rewards', helper.auth).expect(200)).body.data.availablePoints, 30);
  await db.staffJurisdictionGrant.updateMany({ where: { userId: finder.id, permission: 'REVIEW' }, data: { revokedAt: new Date() } });
  await get('/operations/ground-reports', finder.auth).expect(403);
});

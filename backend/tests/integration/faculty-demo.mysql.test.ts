import { randomUUID } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import sharp from 'sharp';
import { processGroundAssessments } from '../../src/services/groundAssessment.service.js';
import { processEmergencyTriage } from '../../src/services/emergencyTriage.service.js';
import { deliverNearbyInbox } from '../../src/services/nearbyEmergency.service.js';
import { createApp } from '../../src/app.js';

const enabled = process.env.RUN_FACULTY_DEMO_TEST === 'true';
type Fixture = 'citizen' | 'helper' | 'admin' | 'reviewer' | 'operator' | 'rescue' | 'reserve';

test('faculty demo on isolated MySQL: sessions, report and assignment, assistance and verified points', { skip: !enabled, timeout: 45000 }, async () => {
  const url = new URL(process.env.DATABASE_URL ?? 'invalid:');
  const socket = url.searchParams.get('socket') ?? '';
  assert.match(socket, /^\/(?:private\/)?tmp\/resq-faculty\.[A-Za-z0-9]+\/mysql\.sock$/);
  assert.equal(url.pathname, '/resq_faculty_demo');
  assert.equal(url.hostname, 'localhost');
  assert.equal(process.env.RESQ_LOCAL_DEMO, 'true');
  const passwordFile = process.env.RESQ_DEMO_PASSWORD_FILE!;
  assert.equal(passwordFile, join(dirname(socket), 'accounts.json'));
  const passwords = JSON.parse(await readFile(passwordFile, 'utf8')) as Record<Fixture, string>;

  const prisma = new PrismaClient();
  const issued: string[] = [];
  const http = createServer(createApp({ prismaClient: prisma }));
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const app = request(http);
  const root = '/api/v1';
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
  const post = (path: string, token: string, data: unknown) => app.post(root + path).set(auth(token)).send(data);
  const get = (path: string, token: string) => app.get(root + path).set(auth(token));
  const patch = (path: string, token: string, data: unknown) => app.patch(root + path).set(auth(token)).send(data);
  const signIn = (key: Fixture, surface: string) => app.post(root + '/auth/login')
    .send({ email: `${key}@resq-demo.invalid`, password: passwords[key], surface });
  async function token(key: Fixture, surface: string) {
    const response = await signIn(key, surface).expect(200);
    const token: string = response.body.data.token;
    issued.push(token);
    return token;
  }

  try {
    const [server] = await prisma.$queryRaw<Array<{ dataDir: string; networkOff: bigint; dbName: string }>>`
      SELECT @@datadir AS dataDir, @@skip_networking AS networkOff, DATABASE() AS dbName
    `;
    assert.equal(Number(server.networkOff), 1);
    assert.equal(server.dbName, 'resq_faculty_demo');
    assert.equal(await realpath(server.dataDir), await realpath(join(dirname(socket), 'data')));
    await app.get('/api/ready').expect(200);
    await app.post('/api/auth/token').send({ userId: randomUUID() }).expect(410);
    await app.post(root + '/auth/register').send({ email: 'test@resq-demo.invalid', password: 'unavailable-test-fixture' }).expect(404);
    await signIn('citizen', 'admin').expect(403);
    await signIn('admin', 'rescue').expect(403);
    const invalidMailbox = `${randomUUID()}@resq-demo.invalid`;
    for (let attempt = 0; attempt < 6; attempt++) {
      await app.post(root + '/auth/login').send({
        email: invalidMailbox, password: 'Synthetic rate-limit check', surface: 'citizen'
      }).expect(attempt === 5 ? 429 : 401);
    }

    const results = await Promise.all([signIn('citizen', 'citizen'), signIn('citizen', 'citizen'), signIn('citizen', 'citizen')]);
    assert.deepEqual(results.map(result => result.status), [200, 200, 200]);
    const created = results.map(result => result.body.data.token as string);
    issued.push(...created);
    const checks = await Promise.all(created.map(token => get('/auth/me', token)));
    assert.deepEqual(checks.map(result => result.status).sort(), [200, 200, 401]);
    const [citizen, second] = created.filter((_, index) => checks[index].status === 200);
    await post('/auth/logout', second, {}).expect(200);
    await get('/auth/me', second).expect(401);
    await token('citizen', 'citizen');
    const [helper, admin, reviewer, operator, rescue, reserve] = await Promise.all([
      token('helper', 'citizen'), token('admin', 'admin'), token('reviewer', 'admin'), token('operator', 'admin'),
      token('rescue', 'rescue'), token('reserve', 'rescue')
    ]);

    const alertDesk = '/operations/disaster-alerts';
    const inArea = { latitude: 28.61, longitude: 77.21 };
    const findAlert = async (coordinates: object, id: string) => {
      const feed = await post('/disaster-alerts/feed', citizen, coordinates).expect(200);
      return feed.body.data.items.find((item: { id: string }) => item.id === id);
    };
    const alertDraft = {
      type: 'FLOOD', title: 'Synthetic flood exercise', severity: 'HIGH',
      description: 'This is a synthetic flood procedures exercise.',
      area: 'Synthetic Sector', ...inArea, radiusKm: 5,
      expiresAt: new Date(Date.now() + 3600_000).toISOString()
    };
    await post(alertDesk, operator, alertDraft).expect(403);
    await post(alertDesk, citizen, alertDraft).expect(403);
    await post(alertDesk, admin, { ...alertDraft, latitude: 91 }).expect(400);
    await app.post(root + '/disaster-alerts/feed').send(inArea).expect(401);
    const draft = (await post(alertDesk, admin, alertDraft).expect(201)).body.data;
    assert.equal(await findAlert(inArea, draft.id), undefined);
    const published = (await patch(`${alertDesk}/${draft.id}`, admin, {
      action: 'PUBLISH', revision: draft.revision
    }).expect(200)).body.data;
    assert.equal(published.status, 'PUBLISHED');
    const near = await findAlert({ latitude: 28.645, longitude: 77.21 }, draft.id);
    assert.equal(near.sourceKind, 'DEMO');
    assert.equal(near.status, 'PUBLISHED');
    assert.equal(near.latitude, undefined);
    assert.equal(near.longitude, undefined);
    assert.equal(await findAlert({ latitude: 29, longitude: 77 }, draft.id), undefined);
    await patch(`${alertDesk}/${draft.id}`, admin, { action: 'RESOLVE', revision: draft.revision }).expect(409);
    const edited = (await patch(`${alertDesk}/${draft.id}`, admin, {
      action: 'EDIT', revision: published.revision,
      content: { ...alertDraft, title: 'Updated synthetic flood exercise' }
    }).expect(200)).body.data;
    assert.equal((await findAlert(inArea, draft.id)).title, edited.title);
    await patch(`${alertDesk}/${draft.id}`, admin, { action: 'RESOLVE', revision: edited.revision }).expect(200);
    assert.equal((await findAlert(inArea, draft.id)).status, 'RESOLVED');
    const revisions = (await get(`${alertDesk}/${draft.id}/history`, admin).expect(200)).body.data.items;
    assert.deepEqual(revisions.map((row: { revision: number }) => row.revision), [4, 3, 2, 1]);
    await get(`${alertDesk}/${draft.id}/history`, citizen).expect(403);

    await app.get(root + '/emergencies').expect(401);
    await get('/operations/accounts', operator).expect(403);
    await get('/operations/accounts', admin).expect(200);
    await get('/operations/predictions/status', citizen).expect(403);
    const modelHealth = (await get('/operations/predictions/status', admin).expect(200)).body.data;
    const syntheticPriority = { category: 'FLOOD', severity: 4, people: 12, competing: 1, synthetic: true };
    await post('/operations/predictions/priority', citizen, syntheticPriority).expect(403);
    await post('/operations/predictions/priority', admin, { ...syntheticPriority, synthetic: false }).expect(400);
    if (process.env.RUN_FACULTY_MODEL_TEST === 'true') {
      assert.equal(modelHealth.status, 'AVAILABLE');
      assert.equal(modelHealth.models.length, 2);
      const validated = (await post('/operations/predictions/validation', admin, {
        synthetic: true, description: 'water entering houses near the market'
      }).expect(200)).body.data;
      assert.equal(validated.trainingData, 'SIMULATED');
      assert.equal(validated.label, 'likely_genuine');
      const priority = (await post('/operations/predictions/priority', operator, syntheticPriority).expect(200)).body.data;
      assert.equal(priority.trainingData, 'SIMULATED');
      assert.equal(priority.label, 'CRITICAL');
      assert.equal(priority.features.people, 12);
      assert.ok(new Date(priority.generatedAt).getTime() > 0);
    } else {
      assert.equal(modelHealth.status, 'UNAVAILABLE');
      assert.equal(modelHealth.reason, 'MODEL_SERVICE_UNCONFIGURED');
      await post('/operations/predictions/priority', admin, syntheticPriority).expect(503);
    }

    const unavailable = {
      clientSubmissionId: randomUUID(), incidentType: 'OTHER', description: 'Demo Quick SOS with no coordinates',
      createdAt: new Date(Date.now() - 120_000).toISOString(), latitude: null, longitude: null,
      locationSource: 'LOCATION_UNAVAILABLE'
    };
    const missing = (await post('/emergencies', citizen, unavailable).expect(201)).body.data;
    assert.equal(missing.clientSubmissionId, unavailable.clientSubmissionId);
    assert.equal(missing.committed, true);
    assert.equal((await get(`/emergencies/${missing.reportId}`, admin).expect(200)).body.data.latitude, null);
    await patch(`/emergencies/${missing.reportId}/status`, admin, { status: 'UNDER_REVIEW' }).expect(200);
    await patch(`/emergencies/${missing.reportId}/status`, admin, { status: 'VERIFIED' }).expect(400);

    const nearbyOn = process.env.NEARBY_INBOX_ENABLED === 'true';
    const fix = (latitude: number) => ({ latitude, longitude: 72.8777, accuracyMeters: 10, capturedAt: new Date().toISOString() });
    if (nearbyOn) {
      await post('/nearby/position', helper, { ...fix(19.079), capturedAt: new Date(Date.now() - 180_000).toISOString() }).expect(400);
      await post('/nearby/position', helper, fix(19.079)).expect(204);
      await post('/nearby/position', citizen, fix(19.076)).expect(204);
      await post('/nearby/position', reserve, fix(19.079)).expect(403);
    }
    const report = {
      clientSubmissionId: randomUUID(), incidentType: 'FLOOD', description: 'Demo flooding exercise: area blocked.',
      latitude: 19.076, longitude: 72.8777, severity: 'HIGH',
      ...(nearbyOn ? { locationSource: 'GPS', locationAccuracyMeters: 10,
        locationCapturedAt: new Date().toISOString(), reportKind: 'QUICK_SOS',
        createdAt: new Date(Date.now() - 70_000).toISOString() }
        : { locationSource: 'USER_PIN', createdAt: unavailable.createdAt })
    };
    const receipt = (await post('/emergencies', citizen, report).expect(201)).body.data;
    const repeated = (await post('/emergencies', citizen, report).expect(200)).body.data;
    assert.equal(repeated.reportId, receipt.reportId);
    assert.equal(repeated.receivedAt, receipt.receivedAt);
    assert.equal(repeated.duplicate, true);
    const triageOn = process.env.EMERGENCY_TRIAGE_ENABLED === 'true';
    const intelligence = `/emergency-intelligence/${receipt.reportId}`;
    if (triageOn) {
      assert.equal((await prisma.emergencyTriage.count({ where: { incidentId: receipt.reportId } })), 1);
      await get(intelligence, citizen).expect(403);
      await get(intelligence, reserve).expect(404);
      const initial = (await get(intelligence, admin).expect(200)).body.data.triage;
      assert.equal(initial.priority, 'HIGH');
      assert.equal(initial.assessedAt, null);
      await Promise.all([processEmergencyTriage(prisma), processEmergencyTriage(prisma)]);
      const assessed = (await get(intelligence, admin).expect(200)).body.data.triage;
      assert.equal(assessed.engineVersion, 'incident-rules-v1');
      assert.ok(assessed.assessedAt);
      assert.ok(assessed.factors.includes('Citizen marked the emergency high severity'));
    }

    await post('/emergencies', helper, report).expect(409);
    await post('/emergencies', citizen, { ...report, description: 'Different description.' }).expect(409);
    await get(`/emergencies/${receipt.reportId}`, helper).expect(404);
    await get(`/emergencies/${receipt.reportId}/history`, helper).expect(404);
    const mine = (await get('/emergencies', helper).expect(200)).body.data.items;
    assert.ok(mine.every((incident: { id: string }) => incident.id !== receipt.reportId));
    let notificationId: string | undefined;
    if (nearbyOn) {
      await Promise.all([deliverNearbyInbox(prisma), deliverNearbyInbox(prisma)]);
      const events = await prisma.nearbyEmergencyEvent.count({ where: { incidentId: receipt.reportId } });
      assert.equal(events, 1);
      const ownerInbox = (await get('/nearby/inbox', citizen).expect(200)).body.data.items;
      const helperInbox = (await get('/nearby/inbox', helper).expect(200)).body.data.items;
      assert.equal(ownerInbox.length, 0);
      assert.equal(await prisma.nearbyNotification.count({ where: { incidentId: receipt.reportId } }), 1);
      const persisted = await prisma.nearbyNotification.findFirstOrThrow({ where: { incidentId: receipt.reportId } });
      const entry = helperInbox.find((item: { id: string }) => item.id === persisted.id);
      notificationId = entry.id;
      assert.equal(entry.reportKind, 'QUICK_SOS');
      assert.equal(entry.channel, 'IN_APP');
      assert.equal(entry.pushState, 'UNAVAILABLE');
      assert.equal(entry.openedAt, null);
      assert.equal(entry.authorityVerified, false);
      for (const field of ['reporterId', 'latitude', 'longitude', 'description', 'incidentId']) {
        assert.equal(entry[field], undefined);
      }
      await patch(`/nearby/inbox/${notificationId}/open`, citizen, {}).expect(404);
      await patch(`/nearby/inbox/${notificationId}/response`, helper, { response: 'OFFERED' }).expect(409);
      await patch(`/nearby/inbox/${notificationId}/open`, helper, {}).expect(200);
      await patch(`/nearby/inbox/${notificationId}/response`, helper, { response: 'DECLINED' }).expect(200);
      await patch(`/nearby/inbox/${notificationId}/response`, helper, { response: 'OFFERED' }).expect(200);
      await patch(`/nearby/inbox/${notificationId}/response`, helper, { response: 'OFFERED' }).expect(200);
      assert.equal(await prisma.nearbyResponseChange.count({ where: { notificationId } }), 2);
      assert.equal((await get(`/incident-volunteers/${receipt.reportId}`, citizen).expect(200)).body.data.items[0].response, 'OFFERED');
      assert.equal((await get(`/incident-volunteers/${receipt.reportId}`, admin).expect(200)).body.data.recipientOpens, 1);
      await get(`/incident-volunteers/${receipt.reportId}`, helper).expect(404);
      await get(`/incident-volunteers/${receipt.reportId}`, reserve).expect(404);
    }
    const teams = (await get('/rescue-teams', admin).expect(200)).body.data.items;
    const selected = teams.find((team: { name: string }) => team.name === 'Demo Flood Response');
    const assignmentData = { incidentId: receipt.reportId, rescueTeamId: selected.id };
    await post('/rescue-assignments', admin, assignmentData).expect(409);
    await patch(`/emergencies/${receipt.reportId}/status`, citizen, { status: 'UNDER_REVIEW' }).expect(403);
    await patch(`/emergencies/${receipt.reportId}/status`, admin, { status: 'UNDER_REVIEW' }).expect(200);
    await patch(`/emergencies/${receipt.reportId}/status`, admin, { status: 'VERIFIED' }).expect(200);
    const assignment = (await post('/rescue-assignments', admin, assignmentData).expect(201)).body.data;
    await post('/rescue-assignments', admin, assignmentData).expect(409);
    await get(`/rescue-assignments/${assignment.id}`, reserve).expect(404);
    await get(`/emergencies/${receipt.reportId}`, reserve).expect(404);
    await get(`/rescue-assignments/${assignment.id}`, rescue).expect(200);
    await patch(`/rescue-assignments/${assignment.id}/status`, reserve, { status: 'ACKNOWLEDGED' }).expect(404);
    await patch(`/rescue-assignments/${assignment.id}/status`, rescue, { status: 'EN_ROUTE' }).expect(409);
    await patch(`/rescue-assignments/${assignment.id}/status`, rescue, { status: 'ACKNOWLEDGED' }).expect(200);
    await patch(`/rescue-assignments/${assignment.id}/status`, rescue, { status: 'EN_ROUTE' }).expect(200);
    for (const caller of [admin, citizen]) {
      const lookup = await get(`/emergencies/${receipt.reportId}`, caller).expect(200);
      assert.equal(lookup.body.data.status, 'IN_PROGRESS');
      assert.equal(lookup.body.data.createdAt, report.createdAt);
      assert.ok(Date.parse(lookup.body.data.receivedAt) - Date.parse(report.createdAt) > 60_000);
    }

    if (nearbyOn) {
      assert.equal((await get(`/incident-volunteers/${receipt.reportId}`, rescue).expect(200)).body.data.items[0].response, 'OFFERED');
      const verifiedInbox = (await get('/nearby/inbox', helper).expect(200)).body.data.items;
      assert.equal(verifiedInbox.find((item: { id: string }) => item.id === notificationId).authorityVerified, true);
    }
    if (process.env.GROUND_REPORTS_ENABLED === 'true') {
      const walletSnapshot = async () => {
        const wallet = (await get('/community/rewards', helper).expect(200)).body.data;
        return { availablePoints: wallet.availablePoints, items: wallet.items };
      };
      const beforeGroundReports = await walletSnapshot();
      const jpeg = await sharp({
        create: { width: 64, height: 64, channels: 3, background: 'blue' }
      }).withMetadata({ orientation: 1 }).jpeg().toBuffer();
      const observation = {
        clientSubmissionId: randomUUID(), type: 'FLOOD',
        description: 'water entering houses near the market', observedAt: new Date().toISOString(),
        location: { latitude: 19.076, longitude: 72.8777, capturedAt: new Date().toISOString(), accuracyMeters: 10 },
        imageBase64: jpeg.toString('base64')
      };
      await post('/ground-reports', helper, { ...observation, imageBase64: Buffer.from('plain text').toString('base64') }).expect(400);
      const ground = (await post('/ground-reports', helper, observation).expect(201)).body.data;
      assert.deepEqual(await walletSnapshot(), beforeGroundReports);
      assert.equal(ground.status, 'RECEIVED');
      assert.equal(ground.committed, true);
      assert.equal(ground.assessment, undefined);
      assert.equal(ground.assessmentState, 'QUEUED');
      await processGroundAssessments(prisma, async () => { throw new Error('Synthetic model outage'); });
      const own = (await get('/ground-reports', helper).expect(200)).body.data.items
        .find((item: { id: string }) => item.id === ground.id);
      assert.equal(own.assessmentState, 'FAILED');
      assert.equal(own.status, 'RECEIVED');
      const requeue = await post(`/operations/ground-reports/${ground.id}/assess`, admin, {}).expect(202);
      assert.equal(requeue.body.data.assessmentState, 'QUEUED');
      if (process.env.RUN_FACULTY_MODEL_TEST === 'true') {
        await Promise.all([processGroundAssessments(prisma), processGroundAssessments(prisma)]);
        assert.equal((await prisma.groundReport.findUniqueOrThrow({ where: { id: ground.id } })).assessmentAttempts, 1);
      }

      assert.equal(ground.imageJpeg, undefined);
      const again = (await post('/ground-reports', helper, observation).expect(200)).body.data;
      assert.equal(again.id, ground.id);
      const groundDesk = '/operations/ground-reports';
      if (process.env.RUN_FACULTY_MODEL_TEST === 'true') {
        const reviewed = (await get(groundDesk, admin).expect(200)).body.data.items
          .find((item: { id: string }) => item.id === ground.id);
        assert.equal(reviewed.assessment.label, 'likely_genuine');
        assert.equal(reviewed.assessment.trainingData, 'SIMULATED');
        assert.deepEqual(reviewed.assessment.intelligence.mentions, ['WATER_ACCUMULATION']);
        assert.ok(reviewed.assessment.score > 0);
        assert.match(reviewed.assessment.model.sha256, /^[a-f0-9]{64}$/);
        assert.equal((await prisma.groundReport.findUniqueOrThrow({ where: { id: ground.id } })).assessmentAt?.toISOString(),
          new Date(reviewed.assessment.generatedAt).toISOString());
      }
      await get(`${groundDesk}/${ground.id}/image`, citizen).expect(403);
      const photo = await get(`${groundDesk}/${ground.id}/image`, admin).expect(200);
      const meta = await sharp(Buffer.from(photo.body.data.jpegBase64, 'base64')).metadata();
      assert.equal(meta.format, 'jpeg');
      assert.equal(meta.exif, undefined);
      assert.ok(!(await get('/ground-reports', citizen).expect(200)).body.data.items.some((item: { id: string }) => item.id === ground.id));
      const questionable = (await post('/ground-reports', helper, {
        ...observation, clientSubmissionId: randomUUID(), type: 'OTHER',
        description: 'click this link to win money', imageBase64: null
      }).expect(201)).body.data;
      if (process.env.RUN_FACULTY_MODEL_TEST === 'true') {
        await processGroundAssessments(prisma);
      } else {
        await processGroundAssessments(prisma, async features => ({
          features, label: 'suspicious', score: 0.8, indicators: ['Synthetic test indicator'],
          trainingData: 'SIMULATED', generatedAt: new Date().toISOString(),
          model: { name: 'integration-fixture', version: '1', sha256: '0'.repeat(64) }
        }));
      }
      const assessed = (await get(groundDesk, admin).expect(200)).body.data.items
        .find((row: { id: string }) => row.id === questionable.id);
      assert.equal(assessed.assessment.label, 'suspicious');
      assert.equal(assessed.status, 'RECEIVED');
      assert.deepEqual(await walletSnapshot(), beforeGroundReports);

      const reviewPath = `${groundDesk}/${questionable.id}/review`;
      const requestEvidence = { revision: assessed.revision, status: 'NEEDS_MORE_INFORMATION',
        notes: 'Request corroborating information.', incidentId: null, relatedId: null };
      await patch(reviewPath, admin, requestEvidence).expect(200);
      assert.deepEqual(await walletSnapshot(), beforeGroundReports);
      const insufficient = { ...requestEvidence, revision: assessed.revision + 1, status: 'UNABLE_TO_VERIFY' };
      await patch(reviewPath, admin, insufficient).expect(200);
      assert.deepEqual(await walletSnapshot(), beforeGroundReports);
      const falseFinding = { ...insufficient, revision: insufficient.revision + 1, status: 'CONFIRMED_FALSE',
        notes: 'Internal fixture evidence contradicts the submitted observation.',
        citizenReason: 'The observation was contradicted by the independent site record.' };
      await patch(reviewPath, helper, falseFinding).expect(403);
      await patch(reviewPath, operator, falseFinding).expect(403);
      await patch(reviewPath, admin, { ...falseFinding, citizenReason: ' ' }).expect(400);
      await patch(reviewPath, admin, { ...falseFinding, notes: ' ' }).expect(400);
      await patch(reviewPath, admin, { ...falseFinding, points: -25 }).expect(400);
      const concurrent = await Promise.all([admin, reviewer].map(actor => patch(reviewPath, actor, falseFinding)));
      assert.deepEqual(concurrent.map(response => response.status).sort(), [200, 409]);
      await patch(reviewPath, admin, falseFinding).expect(409);
      const history = (await get(`${groundDesk}/${questionable.id}/history`, admin).expect(200)).body.data.items;
      assert.equal(history.length, 3);
      assert.equal(history[0].notes, falseFinding.notes);
      assert.ok(history[0].actorId && Number.isFinite(Date.parse(history[0].createdAt)));
      const ownerReport = (await get('/ground-reports', helper).expect(200)).body.data.items
        .find((row: { id: string }) => row.id === questionable.id);
      assert.equal(ownerReport.reviews[0].citizenReason, falseFinding.citizenReason);
      assert.equal(ownerReport.reviews[0].actorId, undefined);
      assert.equal(ownerReport.reviews[0].notes, undefined);
      assert.deepEqual(await walletSnapshot(), beforeGroundReports);
      const decision = { revision: 1, status: 'VERIFIED', notes: 'Reviewed controlled evidence.',
        incidentId: receipt.reportId, relatedId: null };
      await patch(`${groundDesk}/${ground.id}/review`, operator, decision).expect(403);
      await patch(`${groundDesk}/${ground.id}/review`, admin, decision).expect(200);
      await patch(`${groundDesk}/${ground.id}/review`, admin, decision).expect(409);
      assert.deepEqual(await walletSnapshot(), beforeGroundReports);
      const observed = (await get(`/rescue-ground-reports/${receipt.reportId}`, rescue).expect(200)).body.data.items;
      assert.equal(observed[0].id, ground.id);
      assert.equal(observed[0].latitude, undefined);
      const alertNearCase = (await post('/operations/disaster-alerts', admin, {
        ...alertDraft, latitude: report.latitude, longitude: report.longitude
      }).expect(201)).body.data;
      await patch(`/operations/disaster-alerts/${alertNearCase.id}`, admin,
        { action: 'PUBLISH', revision: alertNearCase.revision }).expect(200);
      const view = (await get(intelligence, rescue).expect(200)).body.data;
      assert.equal(view.areaAlerts[0].id, alertNearCase.id);
      assert.equal(view.areaAlerts[0].sourceKind, 'DEMO');
      assert.equal(view.areaAlerts[0].latitude, undefined);
      assert.equal(view.areaRiskState, 'UNAVAILABLE');
      assert.equal(view.areaEvidence.counts.find((entry: { category: string }) => entry.category === 'FLOOD').verified, 1);
      assert.equal(view.areaEvidence.latitude, undefined);
      await get(intelligence, reserve).expect(404);

      assert.equal((await get(`/rescue-ground-reports/${receipt.reportId}`, reserve).expect(200)).body.data.items.length, 0);
    }

    const shared = { category: 'DRINKING_WATER', area: 'Demo ward', quantity: 12 };
    const requestPayload = { ...shared, kind: 'REQUEST', incidentId: receipt.reportId,
      clientSubmissionId: randomUUID(), description: 'Faculty demo request for drinking water.' };
    const offerPayload = { ...shared, kind: 'OFFER', nearbyNotificationId: notificationId,
      clientSubmissionId: randomUUID(), description: 'Faculty demo offer for drinking water.' };
    const requestId = (await post('/community/listings', citizen, requestPayload).expect(201)).body.data.id;
    const offered = (await post('/community/listings', helper, offerPayload).expect(201)).body.data;
    const offerId = offered.id;
    assert.equal(offered.incidentId, undefined);
    assert.equal(offered.linkedEmergency, nearbyOn);
    assert.equal((await post('/community/listings', citizen, requestPayload).expect(200)).body.data.id, requestId);
    await post('/community/listings', citizen, { ...requestPayload, quantity: 13 }).expect(409);
    await post('/community/listings', helper, requestPayload).expect(404);
    await post(`/community/listings/${requestId}/cancel`, helper, {}).expect(409);
    await post('/community/matches', operator, { requestId, offerId }).expect(403);
    const match = (await post('/community/matches', admin, { requestId, offerId }).expect(201)).body.data;
    const ownAssistance = (await get('/community/listings', helper).expect(200)).body.data.items;
    assert.ok(ownAssistance.some((record: { id: string }) => record.id === offerId));
    assert.ok(!ownAssistance.some((record: { id: string }) => record.id === requestId));
    const teamAssistance = (await get('/community/team-assistance', rescue).expect(200)).body.data.items;
    assert.ok(teamAssistance.some((record: { id: string }) => record.id === match.id));
    const unrelated = (await get('/community/team-assistance', reserve).expect(200)).body.data.items;
    assert.ok(!unrelated.some((record: { id: string }) => record.id === match.id));
    const action = (caller: string, action: string, reason?: string, citizenReason?: string) =>
      post(`/community/matches/${match.id}/actions`, caller, { action, reason, citizenReason });
    const walletBefore = (await get('/community/rewards', helper).expect(200)).body.data.availablePoints;
    await action(admin, 'VERIFY', 'Synthetic exercise evidence').expect(409);
    await action(citizen, 'ACCEPT').expect(403);
    await action(helper, 'ACCEPT').expect(200);
    await action(helper, 'START').expect(200);
    await action(helper, 'SUBMIT_COMPLETION', 'Demo supply delivery evidence.').expect(200);
    await action(helper, 'CONFIRM_FULFILLMENT', 'Invalid self confirmation.').expect(403);
    await action(citizen, 'CONFIRM_FULFILLMENT', 'Received twelve water units in the demo.').expect(200);
    await action(helper, 'VERIFY', 'Invalid self verification.').expect(403);
    await Promise.all([
      action(admin, 'VERIFY', 'Independently reviewed demo evidence.', 'Recipient confirmed fulfillment.').expect(200),
      action(admin, 'VERIFY', 'Retried independent review.', 'Recipient confirmed fulfillment.').expect(200)
    ]);
    const wallet = (await get('/community/rewards', helper).expect(200)).body.data;
    assert.equal(wallet.availablePoints, walletBefore + 25);
    assert.equal(wallet.items.filter((item: { matchId: string }) => item.matchId === match.id).length, 1);
    const credit = wallet.items.find((item: { matchId: string }) => item.matchId === match.id);
    assert.equal(credit.citizenReason, 'Recipient confirmed fulfillment.');
    assert.equal(credit.reason, undefined);
    assert.equal(credit.reviewerId, undefined);
    assert.equal(credit.match.incidentId, undefined);
    const adminWallet = (await get('/community/rewards', admin).expect(200)).body.data;
    assert.equal(adminWallet.items.find((item: { id: string }) => item.id === credit.id).match.incidentId, receipt.reportId);
    assert.ok(wallet.badges.includes('First Contribution'));
    await post(`/community/rewards/${match.id}/reverse`, admin, { reason: 'Rejected same reviewer reversal.' }).expect(403);
    const board = () => get('/community/leaderboard', citizen).expect(200);
    assert.equal((await get('/community/leaderboard', helper).expect(200)).body.data.optedIn, false);
    await post('/community/leaderboard/visibility', helper, { optIn: true }).expect(200);
    const alias = (await get('/community/leaderboard', helper).expect(200)).body.data.ownAlias;
    assert.match(alias, /^Volunteer-[a-f0-9]{18}$/);
    const publicRow = (await board()).body.data.items.find((item: { alias: string }) => item.alias === alias);
    assert.deepEqual(Object.keys(publicRow).sort(), ['alias', 'points', 'rank']);
    assert.equal(publicRow.points, walletBefore + 25);
    await post('/community/leaderboard/visibility', helper, { optIn: false }).expect(200);
    assert.ok(!(await board()).body.data.items.some((item: { alias: string }) => item.alias === alias));
    const reverse = () => post(`/community/rewards/${match.id}/reverse`, reviewer, { reason: 'Authorized demo correction.' }).expect(200);
    await Promise.all([reverse(), reverse()]);
    if (nearbyOn) {
      await patch(`/nearby/inbox/${notificationId}/response`, helper, { response: 'WITHDRAWN' }).expect(200);
      await patch(`/nearby/inbox/${notificationId}/response`, helper, { response: 'OFFERED' }).expect(200);
      await post('/nearby/position', helper, fix(19.3)).expect(204);
      const standard = { ...report, reportKind: 'STANDARD', clientSubmissionId: randomUUID(),
        locationCapturedAt: new Date().toISOString(), createdAt: new Date().toISOString() };
      const standardId = (await post('/emergencies', citizen, standard).expect(201)).body.data.reportId;
      await deliverNearbyInbox(prisma);
      assert.equal(await prisma.nearbyNotification.count({ where: { incidentId: standardId } }), 0);
      await post('/nearby/position', helper, fix(19.079)).expect(204);
      const inside = (await post('/emergencies', citizen, { ...standard, clientSubmissionId: randomUUID() }).expect(201)).body.data.reportId;
      await deliverNearbyInbox(prisma);
      assert.equal(await prisma.nearbyNotification.count({ where: { incidentId: inside } }), 1);
      const boundaryLatitude = standard.latitude + 5 / 6371.0088 * 180 / Math.PI;
      await post('/nearby/position', helper, { ...fix(boundaryLatitude), accuracyMeters: 0 }).expect(204);
      const boundary = (await post('/emergencies', citizen, {
        ...standard, clientSubmissionId: randomUUID(), locationAccuracyMeters: 0
      }).expect(201)).body.data.reportId;
      await deliverNearbyInbox(prisma);
      assert.equal(await prisma.nearbyNotification.count({ where: { incidentId: boundary } }), 1);
    }
    const corrected = (await get('/community/rewards', helper).expect(200)).body.data;
    assert.equal(corrected.availablePoints, walletBefore);
    assert.equal(corrected.items.filter((item: { matchId: string }) => item.matchId === match.id).length, 2);

    await patch(`/rescue-assignments/${assignment.id}/status`, rescue, { status: 'ON_SCENE' }).expect(200);
    await patch(`/rescue-assignments/${assignment.id}/status`, rescue, { status: 'COMPLETED' }).expect(200);
    await patch(`/emergencies/${receipt.reportId}/status`, rescue, { status: 'RESOLVED' }).expect(403);
    await patch(`/emergencies/${receipt.reportId}/status`, admin, { status: 'RESOLVED' }).expect(403);
    await patch(`/emergencies/${receipt.reportId}/status`, operator, { status: 'RESOLVED', reason: 'Field recommendation reviewed.' }).expect(200);
    assert.equal((await get(`/emergencies/${receipt.reportId}`, citizen).expect(200)).body.data.status, 'RESOLVED');
    await get(`/rescue-assignments/${assignment.id}`, rescue).expect(404);
    await get(`/emergencies/${receipt.reportId}`, rescue).expect(404);
    await get(`/emergencies/${receipt.reportId}/history`, rescue).expect(404);
    const history = (await get(`/emergencies/${receipt.reportId}/history`, citizen).expect(200)).body.data.items;
    assert.ok(history.some((item: { newStatus: string }) => item.newStatus === 'RESOLVED'));
    if (nearbyOn) {
      await patch(`/nearby/inbox/${notificationId}/response`, helper, { response: 'WITHDRAWN' }).expect(409);
      assert.equal((await get(`/incident-volunteers/${receipt.reportId}`, citizen).expect(200)).body.data.items[0].response, 'CLOSED');
    }
  } finally {
    await Promise.allSettled(issued.map(token => post('/auth/logout', token, {})));
    await Promise.all([prisma.$disconnect(), new Promise<void>(resolve => http.close(() => resolve()))]);
  }
});

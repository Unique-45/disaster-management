import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import sharp from 'sharp';
import { createApp } from '../../src/app.js';
import { processLocalizedWeather } from '../../src/services/localizedWeather.service.js';
import { processGroundAssessments } from '../../src/services/groundAssessment.service.js';
import { processEmergencyTriage } from '../../src/services/emergencyTriage.service.js';
import { deliverNearbyInbox } from '../../src/services/nearbyEmergency.service.js';
import { processCommunication, processPush } from '../../src/services/communication.service.js';
import { hashPassword } from '../../src/utils/password.js';

test('Phase 5 linked ground evidence, authorized area inbox, independent SOS, assigned triage and RL exercise', {
  skip: process.env.RUN_PHASE5_MODELS_TEST !== 'true', timeout: 65000
}, async () => {
  const { hostname, pathname, searchParams } = new URL(process.env.DATABASE_URL!);
  const socket = searchParams.get('socket') ?? '';
  assert.equal(hostname, 'localhost');
  assert.equal(pathname, '/resq_faculty_demo');
  assert.match(socket, /^\/(?:private\/)?tmp\/resq-faculty\.[A-Za-z0-9]+\/mysql\.sock$/);
  assert.equal(process.env.RESQ_LOCAL_DEMO, 'true');
  const passwords = JSON.parse(await readFile(join(dirname(socket), 'accounts.json'), 'utf8'));
  const db = new PrismaClient();
  try {
    const [server] = await db.$queryRaw<{networkOff: bigint; dataDir: string}[]>`
      SELECT @@skip_networking AS networkOff, @@datadir AS dataDir`;
    assert.equal(Number(server.networkOff), 1);
    assert.equal(await realpath(server.dataDir), await realpath(join(dirname(socket), 'data')));
    const app = request(createApp({ prismaClient: db }));
    await app.get('/api/ready').expect(200);
    const api = '/api/v1';
    const auth = (token: string) => ({ Authorization: 'Bearer ' + token });
    const post = (path: string, token: string, body: unknown = {}) => app.post(api + path).set(auth(token)).send(body);
    const patch = (path: string, token: string, body: unknown) => app.patch(api + path).set(auth(token)).send(body);
    const get = (path: string, token: string) => app.get(api + path).set(auth(token));
    async function signIn(key: string, surface: string, password = passwords[key]) {
      const response = await app.post(api + '/auth/login').send({
        email: key + '@resq-demo.invalid', password, surface
      }).expect(200);
      return response.body.data.token as string;
    }
    const [citizen, helper, admin, reviewer, rescue, reserve] = await Promise.all([
      signIn('citizen', 'citizen'), signIn('helper', 'citizen'), signIn('admin', 'admin'),
      signIn('reviewer', 'admin'), signIn('rescue', 'rescue'), signIn('reserve', 'rescue')
    ]);
    const coords = { latitude: 19.076, longitude: 72.8777 };
    const locate = () => ({ ...coords, accuracyMeters: 7, capturedAt: new Date().toISOString() });
    await post('/nearby/position', helper, locate()).expect(204);
    const now = new Date().toISOString();
    const { body: { data: receipt } } = await post('/emergencies', citizen, {
      ...coords, clientSubmissionId: randomUUID(), incidentType: 'FLOOD', severity: 'HIGH', reportKind: 'QUICK_SOS',
      description: 'Synthetic exercise with people trapped during flooding', locationSource: 'GPS',
      locationAccuracyMeters: 7, locationCapturedAt: now, createdAt: now
    }).expect(201);
    const incidentId = receipt.reportId;
    const incident = '/emergencies/' + incidentId;
    const intelligence = '/emergency-intelligence/' + incidentId;
    await deliverNearbyInbox(db);
    const nearby = (await get('/nearby/inbox', helper).expect(200)).body.data.items[0];
    assert.ok(nearby);
    assert.equal(nearby.latitude, undefined);
    assert.equal(nearby.longitude, undefined);
    assert.equal(nearby.pushState, 'UNAVAILABLE');
    const nearbyPath = '/nearby/inbox/' + nearby.id;
    await patch(nearbyPath + '/acknowledge', helper, {}).expect(409);
    await patch(nearbyPath + '/open', helper, {}).expect(200);
    const acknowledged = await patch(nearbyPath + '/acknowledge', helper, {}).expect(200);
    const replay = await patch(nearbyPath + '/acknowledge', helper, {}).expect(200);
    assert.equal(replay.body.data.acknowledgedAt, acknowledged.body.data.acknowledgedAt);
    await patch(nearbyPath + '/response', citizen, { response: 'OFFERED' }).expect(404);
    await patch(nearbyPath + '/response', helper, { response: 'WITHDRAWN' }).expect(409);
    await patch(nearbyPath + '/response', helper, { response: 'OFFERED' }).expect(200);
    await patch(nearbyPath + '/response', helper, { response: 'OFFERED' }).expect(200);
    assert.equal(await db.nearbyResponseChange.count({ where: { notificationId: nearby.id } }), 1);
    const responders = (await get('/incident-volunteers/' + incidentId, citizen).expect(200)).body.data;
    assert.equal(responders.recipientAcknowledgements, 1);
    assert.equal(responders.items[0].response, 'OFFERED');

    await processCommunication(db);
    assert.ok((await get('/notifications', admin).expect(200)).body.data.items.some((row: {kind: string}) => row.kind === 'SOS_RECEIVED'));
    assert.equal((await get(intelligence, admin).expect(200)).body.data.triage.assessedAt, null);
    const ownerNotices = (await get('/notifications', citizen).expect(200)).body.data.items;
    assert.equal(ownerNotices.filter((row: {kind: string}) => row.kind === 'NEARBY_HELP_OFFERED').length, 1);
    await processEmergencyTriage(db, new Date(), async () => { throw new Error('fixture inference outage'); });
    assert.equal((await get(intelligence, admin).expect(200)).body.data.triage.priority, 'HIGH');
    assert.equal((await get(intelligence + '/triage-history', admin).expect(200)).body.data.items[0].state, 'RETRY_PENDING');

    await patch(incident + '/status', admin, { status: 'UNDER_REVIEW' }).expect(200);
    await patch(incident + '/status', admin, { status: 'VERIFIED' }).expect(200);
    const team = await db.rescueTeam.findUniqueOrThrow({ where: { name: 'Exercise Flood Response' } });
    // The fixture supplies tested scope and verified A* contract inputs, not field assets.
    await db.incidentReport.update({ where: { id: incidentId }, data: { jurisdictionKey: 'phase5-fixture' } });
    await db.rescueTeam.update({ where: { id: team.id }, data: { jurisdictionKey: 'phase5-fixture' } });
    const readiness = { ...coords, capacity: 2, capabilities: ['FLOOD'], available: true };
    const readinessPath = api + '/rescue-teams/' + team.id + '/readiness';
    await app.put(readinessPath).set(auth(citizen)).send(readiness).expect(403);
    await app.put(readinessPath).set(auth(admin)).send(readiness).expect(200);
    await db.emergencyTriageRun.update({ where: { incidentId_attempt: { incidentId, attempt: 1 } },
      data: { createdAt: new Date(Date.now() - 35_000) } });
    const invalidTeam = await db.rescueTeam.findUniqueOrThrow({ where: { name: 'Exercise Reserve Response' } });
    await db.rescueTeam.update({ where: { id: invalidTeam.id }, data: { jurisdictionKey: 'phase5-fixture' } });
    const invalidLatitude = coords.latitude + 0.001;
    await app.put(api + '/rescue-teams/' + invalidTeam.id + '/readiness').set(auth(admin))
      .send({ ...readiness, latitude: invalidLatitude }).expect(200);
    const later = new Date();
    await processEmergencyTriage(db, later, undefined, async (routeInput) => ({
      status: 'ROUTE_FOUND', algorithm: 'A_STAR', coordinates: [], distanceMeters: 900,
      calculatedAt: later.toISOString(), warnings: [], estimatedDurationSeconds: 90,
      provenance: { graphSha256: process.env.ROUTING_APPROVED_GRAPH_SHA256!,
        closureSnapshotId: 'exercise', validUntil: routeInput.start.latitude === invalidLatitude
          ? 'malformed-expiry' : new Date(later.getTime() + 60_000).toISOString() }
    }));
    await processCommunication(db);
    const priorityNotices = (await get('/notifications', citizen).expect(200)).body.data.items;
    assert.equal(priorityNotices.filter((row: {kind: string}) => row.kind === 'SOS_PRIORITY_CRITICAL').length, 1);
    const history = (await get(intelligence + '/triage-history', admin).expect(200)).body.data.items;
    assert.deepEqual(history.map((row: {state: string}) => row.state), ['SIMULATED_ADVISORY', 'RETRY_PENDING']);
    assert.deepEqual(history[0].result.candidates.map((candidate: {teamId: string}) => candidate.teamId), [team.id]);
    assert.equal(await db.rescueAssignment.count({ where: { incidentId } }), 0);
    await post('/rescue-assignments', admin, { incidentId, rescueTeamId: team.id }).expect(201);
    assert.equal((await get('/rescue-assignments', rescue).expect(200)).body.data.items[0].triage.priority, 'CRITICAL');
    const ownAdvice = (await get(intelligence, rescue).expect(200)).body.data.assignedRecommendation;
    assert.equal(ownAdvice.etaSeconds, 90);
    assert.ok(ownAdvice.reasons.length);
    assert.equal(ownAdvice.teamId, undefined);
    assert.equal(ownAdvice.candidates, undefined);
    const approvedGraph = process.env.ROUTING_APPROVED_GRAPH_SHA256!;
    try {
      process.env.ROUTING_APPROVED_GRAPH_SHA256 = approvedGraph === 'f'.repeat(64) ? 'e'.repeat(64) : 'f'.repeat(64);
      assert.equal((await get(intelligence, rescue).expect(200)).body.data.assignedRecommendation, null);
      const retained = (await get(intelligence + '/triage-history', admin).expect(200)).body.data.items;
      assert.equal(retained[0].result.candidateProvenance[0].graphSha256, approvedGraph);
    } finally {
      process.env.ROUTING_APPROVED_GRAPH_SHA256 = approvedGraph;
    }
    await get(intelligence, reserve).expect(404);
    await db.rescueTeamReadiness.update({ where: { teamId: team.id }, data: { available: false } });
    assert.equal((await get(intelligence, rescue).expect(200)).body.data.assignedRecommendation, null);
    await get(intelligence + '/triage-history', rescue).expect(403);
    const route = { start: 'station', goal: 'hospital', blocked: [], evidenceAt: new Date().toISOString() };
    await post(intelligence + '/route-exercise', reserve, route).expect(404);
    const found = (await post(intelligence + '/route-exercise', rescue, route).expect(200)).body.data;
    assert.equal(found.experimental, true);
    assert.equal(found.chosen, 'rl');
    const closed = (await post(intelligence + '/route-exercise', rescue, {
      ...route, blocked: [['station', 'market'], ['station', 'bridge']]
    }).expect(200)).body.data;
    assert.equal(closed.chosen, 'none');
    const stale = (await post(intelligence + '/route-exercise', rescue, {
      ...route, evidenceAt: new Date(Date.now() - 16 * 60_000).toISOString()
    }).expect(200)).body.data;
    assert.match(stale.reason, /stale/);
    const invalid = (await post(intelligence + '/route-exercise', rescue, { ...route, goal: 'unknown' }).expect(200)).body.data;
    assert.equal(invalid.chosen, 'none');
    assert.match(invalid.reason, /unknown/);

    const fixturePassword = 'Only synthetic ' + randomUUID();
    const passwordHash = await hashPassword(fixturePassword);
    const reporters = [helper, citizen];
    for (const index of [2, 3, 4, 5, 6]) {
      const key = 'phase5-' + index;
      const email = key + '@resq-demo.invalid';
      await db.user.create({ data: { displayName: key, role: 'CITIZEN',
        credential: { create: { emailAddress: email, emailLookupKey: Buffer.from(email),
          passwordHash, emailVerifiedAt: new Date() } } } });
      reporters.push(await signIn(key, 'citizen', fixturePassword));
    }
    await post('/nearby/position', reporters[5], { ...locate(), latitude: 20 }).expect(204);
    const queued: { id: string; revision: number }[] = [];
    for (const [index, token] of reporters.entries()) {
      const image = await sharp({ create: { width: 320, height: 320, channels: 3,
        background: { r: 25 + index * 27, g: 85, b: 137 } } }).jpeg().toBuffer();
      const report = await post('/ground-reports', token, {
        clientSubmissionId: randomUUID(), type: 'FLOOD', description: index === 6 ? 'Synthetic uncertain weather description' : 'Synthetic heavy rain and flood evidence',
        location: locate(), observedAt: index === 5 ? new Date(Date.now() - 3 * 3600_000).toISOString() : new Date().toISOString(),
        imagesBase64: [image.toString('base64')]
      }).expect(201);
      queued.push(report.body.data);
    }
    for (let batch = 0; batch < 2; batch++) {
      await processGroundAssessments(db, async features => {
        const generatedAt = new Date().toISOString();
        const model = { name: 'Controlled exercise', version: 'phase5-fixture-v1', sha256: 'a'.repeat(64) };
        return { features: { description: features.description }, textGeneratedAt: generatedAt, generatedAt, model,
          imageModel: { ...model, prompts: 'fixture' }, trainingData: 'SIMULATED', schemaVersion: 'ground-model-1/v1',
          label: features.description.includes('uncertain') ? 'uncertain' : 'likely_genuine',
          indicators: [], score: 0.9, needsHumanReview: true, limitations: ['Synthetic eligibility fixture'],
          explanation: 'Controlled synthetic inference result', consistency: 'CONSISTENT', textObservations: ['heavy_rain'],
          images: features.photos.map(p => ({ position: p.position, sha256: p.sha256, status: 'classified',
            quality: 'acceptable', condition: 'heavy_rain', score: 0.9 })),
          combinedObservations: [{ condition: 'heavy_rain', mentionedInText: true, photoPositions: [1] }] };
      });
    }
    for (const report of queued) {
      const path = '/operations/ground-reports/' + report.id;
      await get(path + '/photos/1', admin).expect(200);
      await patch(path + '/review', admin, { revision: report.revision, status: 'VERIFIED', useful: true,
        notes: 'Independent synthetic review', incidentId, relatedId: null }).expect(200);
    }
    const warm = process.env.RUN_PHASE5_WARM_MODEL1_TEST === 'true';
    if (warm) {
      const photo = execFileSync('python3', ['-B', '-c',
        'import base64; from evaluate_ground_task19 import scene; print(base64.b64encode(scene("fire", 2)).decode())'
      ], { cwd: new URL('../../../resq_ai_demo/', import.meta.url), encoding: 'utf8' }).trim();
      const fire = (await post('/ground-reports', reporters[6], {
        clientSubmissionId: randomUUID(), type: 'FIRE',
        description: 'Dark smoke and flames are visible at the storage shed',
        observedAt: new Date().toISOString(), location: locate(), imagesBase64: [photo]
      }).expect(201)).body.data;
      await processGroundAssessments(db);
      const trainedRun = await db.groundAssessmentRun.findFirstOrThrow({ where: { reportId: fire.id } });
      const trainedResult = trainedRun.result as {classification: string; imageModel: {sha256: string}};
      assert.equal(trainedResult.classification, 'CORRECT');
      assert.match(trainedResult.imageModel.sha256, /^[a-f0-9]{64}$/);
      const path = '/operations/ground-reports/' + fire.id;
      await get(path + '/photos/1', admin).expect(200);
      await patch(path + '/review', admin, { revision: fire.revision, status: 'VERIFIED', useful: true,
        notes: 'Controlled end-to-end test with a locally generated fire scene', incidentId, relatedId: null }).expect(200);
    }
    const areaPath = intelligence + '/area-assessments';
    const origin = process.env.RESQ_AI_ORIGIN;
    process.env.RESQ_AI_ORIGIN = '';
    try {
      const failed = (await post(areaPath, admin, { requestKey: randomUUID() }).expect(200)).body.data;
      assert.equal(failed.state, 'RETRYABLE');
    } finally { process.env.RESQ_AI_ORIGIN = origin; }
    const input = { requestKey: randomUUID() };
    await post(areaPath, citizen, input).expect(403);
    const simultaneous = await Promise.all([post(areaPath, admin, input).expect(200), post(areaPath, admin, input).expect(200)]);
    assert.equal(simultaneous[0].body.data.id, simultaneous[1].body.data.id);
    const area = (await post(areaPath, admin, input).expect(200)).body.data;
    assert.equal(area.state, 'EXERCISE_CANDIDATE');
    assert.equal(area.result.acceptedReportsUsed, warm ? 6 : 5);
    assert.equal(area.result.sourceEvidence.length, 2);
    assert.equal((await post(areaPath, admin, input).expect(200)).body.data.id, area.id);
    assert.equal(await db.areaIntelligenceAssessment.count({ where: { incidentId } }), 2);

    const alerts = '/operations/disaster-alerts';
    const draftEndpoint = alerts + '/area-candidates/' + area.id;
    await post(draftEndpoint, helper).expect(403);
    const draft = (await post(draftEndpoint, admin).expect(200)).body.data;
    assert.equal(draft.status, 'DRAFT');
    assert.equal((await post(draftEndpoint, admin).expect(200)).body.data.id, draft.id);
    const publication = { action: 'PUBLISH', revision: draft.revision };
    await patch(alerts + '/' + draft.id, admin, publication).expect(409);
    assert.equal(await db.communicationEvent.count({ where: { warningId: draft.id } }), 0);
    await patch(alerts + '/' + draft.id, reviewer, publication).expect(200);
    await Promise.all([processCommunication(db), processCommunication(db)]);
    const events = await db.communicationEvent.findMany({ where: { warningId: draft.id }, include: { entries: true } });
    assert.equal(events.length, 1);
    assert.equal(events[0].synthetic, true);
    assert.equal(events[0].entries.length, 1);
    assert.equal(await db.pushAttempt.count({ where: { notificationId: events[0].entries[0].id } }), 0);
    const citizenFeed = (await post('/disaster-alerts/feed', helper, coords).expect(200)).body.data.items;
    assert.equal(citizenFeed.find((row: {id: string}) => row.id === draft.id).sourceKind, 'DEMO');

    const cancelledArea = (await post(areaPath, admin, { requestKey: randomUUID() }).expect(200)).body.data;
    const cancelledDraft = (await post(alerts + '/area-candidates/' + cancelledArea.id, admin).expect(200)).body.data;
    await patch(alerts + '/' + cancelledDraft.id, reviewer, { action: 'PUBLISH', revision: cancelledDraft.revision }).expect(200);
    await patch(alerts + '/' + cancelledDraft.id, reviewer, { action: 'CANCEL', revision: cancelledDraft.revision + 1 }).expect(200);
    await processCommunication(db);
    assert.equal(await db.nearbyNotification.count({
      where: { communication: { warningId: cancelledDraft.id } }
    }), 0);

    const local = '/weather/local-intelligence';
    const verifyLocal = process.env.RESQ_LOCALIZED_WEATHER === 'true';
    const alertsBeforeLocal = await db.disasterAlert.count();
    if (verifyLocal) {
      await app.post(api + local).send(coords).expect(401);
      await post(local, admin, coords).expect(403);
      const open = (await get('/ground-reports', reporters[6]).expect(200)).body.data.items;
      assert.equal(open.find((entry: {id: string}) => entry.id === queued[6].id).advisory, 'UNCERTAIN');
      assert.equal(open[0].assessment, undefined);
      const image = await sharp({ create: { width: 320, height: 320, channels: 3,
        background: { r: 20, g: 145, b: 55 } } }).jpeg().toBuffer();
      const report = (await post('/ground-reports', reporters[5], {
        clientSubmissionId: randomUUID(), type: 'FLOOD', description: 'Heavy rain and flood fixture without an incident link',
        location: locate(), observedAt: new Date().toISOString(), imagesBase64: [image.toString('base64')]
      }).expect(201)).body.data;
      const job = await db.groundReport.findUniqueOrThrow({ where: { id: report.id } });
      assert.equal(job.assessmentAt, null);
      // Copy a controlled inferred result to target this test's new evidence
      // revision through the same worker, using the new image's actual digest.
      const seed = (await db.groundAssessmentRun.findFirstOrThrow({ where: { reportId: queued[0].id } })).result as Record<string, unknown>;
      await processGroundAssessments(db, async features => ({
        ...seed, features: { description: features.description }, generatedAt: new Date().toISOString(),
        images: features.photos.map(photo => ({ position: photo.position, sha256: photo.sha256, status: 'classified',
          quality: 'acceptable', condition: 'heavy_rain', score: 0.9 }))
      }) as Awaited<ReturnType<typeof import('../../src/integrations/facultyModel.js').assessSyntheticGround>>);
      const localFirst = (await post(local, citizen, coords).expect(200)).body.data;
      assert.equal(localFirst.state, 'QUEUED');
      await post(local, helper, coords).expect(200);
      assert.equal(await db.localizedWeatherAssessment.count(), 1);
      await processLocalizedWeather(db, async () => { throw new Error('Fixture model outage'); });
      const outage = (await post(local, citizen, coords).expect(200)).body.data;
      assert.equal(outage.state, 'RETRY_REQUIRED');
      assert.equal(outage.result.forecast, null);
      assert.equal(outage.result.acceptedReports, warm ? 6 : 5);
      await db.localizedWeatherAssessment.updateMany({ data: { retryAt: new Date(Date.now() - 1000) } });
      await Promise.all([processLocalizedWeather(db), processLocalizedWeather(db)]);
      const restored = (await post(local, helper, coords).expect(200)).body.data;
      assert.equal(restored.state, 'READY');
      assert.equal(restored.result.mode, 'SIMULATED');
      assert.equal(restored.result.acceptedReports, warm ? 6 : 5);
      assert.equal(restored.result.sources.length, 2);
      assert.equal(restored.result.verifiedIncidents[0].kind, 'FLOOD');
      assert.ok(!JSON.stringify(restored).includes(queued[0].id));
      assert.equal(await db.localizedWeatherAssessment.count(), 1);
      const stored = await db.localizedWeatherAssessment.findFirstOrThrow();
      assert.equal(stored.attempts, 2);
      assert.ok(JSON.stringify(stored.evidence).includes(queued[0].id));
      assert.equal(restored.evidence, undefined);
      await get('/operations/ground-reports/' + report.id + '/photos/1', admin).expect(200);
      await patch('/operations/ground-reports/' + report.id + '/review', admin, {
        revision: report.revision, status: 'VERIFIED', useful: true, notes: 'Independent unlinked fixture review',
        incidentId: null, relatedId: null,
      }).expect(200);
      assert.equal((await post(local, citizen, coords).expect(200)).body.data.state, 'QUEUED');
      await processLocalizedWeather(db);
      const refined = (await post(local, citizen, coords).expect(200)).body.data;
      assert.equal(refined.state, 'READY');
      assert.equal(refined.result.acceptedReports, warm ? 7 : 6);
      assert.equal(await db.disasterAlert.count(), alertsBeforeLocal);
    }

    const fresh = (await post(areaPath, admin, { requestKey: randomUUID() }).expect(200)).body.data;
    const draftAfter = (await post(alerts + '/area-candidates/' + fresh.id, admin).expect(200)).body.data;
    await patch('/operations/ground-reports/' + queued[0].id + '/review', admin,
      { revision: queued[0].revision + 1, status: 'UNABLE_TO_VERIFY', notes: 'Fixture evidence withdrawn',
        incidentId: null, relatedId: null }).expect(200);
    await patch(alerts + '/' + draftAfter.id, reviewer, { action: 'PUBLISH', revision: draftAfter.revision }).expect(409);
    if (verifyLocal) {
      const withdrawn = (await post(local, citizen, coords).expect(200)).body.data;
      assert.equal(withdrawn.state, 'QUEUED');
      assert.equal(withdrawn.result, null);
      await processLocalizedWeather(db);
      const revised = (await post(local, citizen, coords).expect(200)).body.data;
      assert.equal(revised.state, 'READY');
      assert.equal(revised.result.acceptedReports, warm ? 6 : 5);
      const current = await db.localizedWeatherAssessment.findFirstOrThrow({
        where: { state: 'READY' }, orderBy: { assessedAt: 'desc' }
      });
      await db.localizedWeatherAssessment.update({
        where: { id: current.id }, data: { validUntil: new Date(Date.now() - 1) }
      });
      const expiredEstimate = (await post(local, citizen, coords).expect(200)).body.data;
      assert.equal(expiredEstimate.state, 'UNAVAILABLE');
      assert.equal(expiredEstimate.freshness, 'STALE');
      assert.equal(expiredEstimate.result, null);
    }
    assert.equal(await db.communicationEvent.count({ where: { warningId: draftAfter.id } }), 0);

    const { body: { data: binding } } = await post('/notifications/devices', helper, {
      deviceId: randomUUID(), token: 'exercise-' + randomUUID(), permission: true
    }).expect(200);
    const expiry = new Date(Date.now() + 600_000);
    const manual = (await post(alerts, admin, { ...coords, type: 'FLOOD', title: 'Simulation retry check',
      description: 'Manual exercise to check retry cancellation.', area: 'Fixture area',
      severity: 'HIGH', radiusKm: 5, expiresAt: expiry.toISOString() }).expect(201)).body.data;
    await patch(alerts + '/' + manual.id, admin, { action: 'PUBLISH', revision: manual.revision }).expect(200);
    await processCommunication(db);
    const attempt = await db.pushAttempt.findFirstOrThrow({ where: {
      bindingId: binding.id, notification: { communication: { warningId: manual.id, kind: 'AREA_WARNING_PUBLISHED' } }
    } });
    let sent = 0;
    await processPush(db, { async accept({ idempotencyKey }) {
      if (idempotencyKey !== attempt.id) return 'ACCEPTED';
      sent++;
      return 'TRANSIENT';
    } });
    assert.equal(sent, 1);
    const pending = await db.pushAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    assert.equal(pending.state, 'QUEUED');
    assert.equal(pending.tries, 1);
    await patch(alerts + '/' + manual.id, admin, { action: 'CANCEL', revision: manual.revision + 1 }).expect(200);
    await processPush(db, { async accept({ idempotencyKey }) {
      if (idempotencyKey === attempt.id) sent++;
      return 'ACCEPTED';
    } }, pending.nextAt);
    assert.equal(sent, 1);
    assert.equal((await db.pushAttempt.findUniqueOrThrow({ where: { id: attempt.id } })).state, 'CANCELLED');
  } finally { await db.$disconnect(); }
});

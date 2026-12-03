import { createHash, randomUUID } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import sharp from 'sharp';
import { openEvidence } from '../../src/services/exerciseEvidence.js';
import { processGroundAssessments } from '../../src/services/groundAssessment.service.js';
import { processCommunication, processPush, queueNotice } from '../../src/services/communication.service.js';
import { processEmergencyTriage } from '../../src/services/emergencyTriage.service.js';
import { deliverNearbyInbox } from '../../src/services/nearbyEmergency.service.js';
import { requestPasswordReset, resetCitizenPassword } from '../../src/services/passwordRecovery.service.js';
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

    const avatarPath = '/auth/profile/photo';
    const sourcePhoto = await sharp({
      create: { width: 512, height: 512, channels: 3, background: '#3169be' }
    }).png().withMetadata().toBuffer();
    const photoInput = { photoBase64: sourcePhoto.toString('base64') };
    await app.patch(root + avatarPath).send(photoInput).expect(401);
    await patch(avatarPath, admin, photoInput).expect(403);
    await patch(avatarPath, citizen, { ...photoInput, userId: randomUUID() }).expect(400);
    await patch(avatarPath, citizen, { photoBase64: 'bm90IGEgcGhvdG8=' }).expect(400);
    const savedPhoto = (await patch(avatarPath, citizen, photoInput).expect(200)).body.data.photoBase64;
    const photoMetadata = await sharp(Buffer.from(savedPhoto, 'base64')).metadata();
    assert.equal(photoMetadata.format, 'jpeg');
    assert.equal(photoMetadata.width, 384);
    assert.equal(photoMetadata.exif, undefined);
    const profile = await get('/auth/profile', citizen).expect(200);
    assert.equal(profile.headers['cache-control'], 'no-store');
    assert.equal(profile.body.data.photoBase64, savedPhoto);
    assert.equal((await get('/auth/profile', helper).expect(200)).body.data.photoBase64, null);
    await patch(avatarPath, citizen, { photoBase64: null }).expect(200);
    await patch(avatarPath, citizen, { photoBase64: null }).expect(200);
    assert.equal((await get('/auth/profile', citizen).expect(200)).body.data.photoBase64, null);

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
    const communications = process.env.COMMUNICATION_ENABLED === 'true';
    const device = {deviceId:randomUUID(),token:'exercise-'+randomUUID(),permission:true};
    const binding = communications ? (await post('/notifications/devices',admin,device).expect(200)).body.data.id : null;
    const receipt = (await post('/emergencies', citizen, report).expect(201)).body.data;
    const repeated = (await post('/emergencies', citizen, report).expect(200)).body.data;
    assert.equal(repeated.reportId, receipt.reportId);
    assert.equal(repeated.receivedAt, receipt.receivedAt);
    assert.equal(repeated.duplicate, true);
    if (communications) {
      // FR-SOS-02/03, FR-NOTIF-01, NFR-NOTIF-01: fan-out must survive provider failure and worker replay.
      await Promise.all([processCommunication(prisma),processCommunication(prisma)]);
      const notices = async (actor:string) => (await get('/notifications',actor).expect(200)).body.data.items;
      const messages = (await notices(admin)).filter((e:{kind:string})=>e.kind==='SOS_RECEIVED');
      assert.equal(messages.length,1);
      const row = messages[0];
      assert.equal(row.state,'INBOX_AVAILABLE');
      assert.equal(row.synthetic,true);
      assert.equal(row.attempts[0].state,'QUEUED');
      assert.equal(row.latitude,undefined);
      assert.ok(!(await notices(operator)).some((e:{id:string})=>e.id===row.id));
      await post('/notifications/'+row.id+'/open',helper,{}).expect(404);
      const now = new Date();
      await processPush(prisma,{async accept(){throw new Error('fixture outage');}},now);
      const attempt = () => prisma.pushAttempt.findFirstOrThrow({where:{notificationId:row.id,bindingId:binding}});
      assert.equal((await attempt()).tries,1);
      await processPush(prisma,undefined,now);
      assert.equal((await attempt()).tries,1);
      await processPush(prisma,undefined,new Date(now.getTime()+61000));
      assert.equal((await attempt()).state,'PROVIDER_ACCEPTED');
      assert.equal((await attempt()).deliveredAt,null);
      await post('/notifications/devices/'+binding+'/receipts/'+row.id,admin,{}).expect(200);
      const first = (await post('/notifications/'+row.id+'/acknowledge',admin,{}).expect(200)).body.data;
      assert.equal((await post('/notifications/'+row.id+'/acknowledge',admin,{}).expect(200)).body.data.acknowledgedAt,first.acknowledgedAt);
      await processCommunication(prisma);
      assert.equal((await notices(citizen)).filter((e:{kind:string})=>e.kind==='AUTHORITY_ACKNOWLEDGED_SOS_NOTICE').length,1);
      assert.equal((await get('/emergencies/'+receipt.reportId,citizen).expect(200)).body.data.status,'RECEIVED');
    }
    const triageOn = process.env.EMERGENCY_TRIAGE_ENABLED === 'true';
    const intelligence = `/emergency-intelligence/${receipt.reportId}`;
    if (triageOn) {
      assert.equal((await prisma.emergencyTriage.count({ where: { incidentId: receipt.reportId } })), 1);
      await get(intelligence, citizen).expect(403);
      await get(intelligence, reserve).expect(404);
      const initial = (await get(intelligence, admin).expect(200)).body.data.triage;
      assert.equal(initial.priority, 'HIGH');
      assert.equal(initial.assessedAt, null);
      await prisma.emergencyTriage.update({ where: { incidentId: receipt.reportId },
        data: { queuedAt: new Date(Date.now() - 61_000) } });
      const delayed = (await get(intelligence, admin).expect(200)).body.data.triage;
      assert.equal(delayed.assessmentDelayed, true);
      assert.ok(delayed.queueAgeSeconds >= 60);
      assert.equal(delayed.priority, 'HIGH');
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
    const selected = teams.find((team: { name: string }) => team.name === 'Exercise Flood Response');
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
    const assignedItems = (await get('/rescue-assignments', rescue).expect(200)).body.data.items;
    const listed = assignedItems.find((item: { id: string }) => item.id === assignment.id);
    assert.deepEqual(listed.triage, process.env.EMERGENCY_TRIAGE_ENABLED === 'true'
      ? { priority: 'HIGH', assessedAt: (await prisma.emergencyTriage.findUniqueOrThrow({
          where: { incidentId: receipt.reportId }
        })).assessedAt?.toISOString() } : null);
    assert.ok(!(await get('/rescue-assignments', reserve).expect(200)).body.data.items
      .some((item: { id: string }) => item.id === assignment.id));

    await patch(`/rescue-assignments/${assignment.id}/status`, reserve, { status: 'ACKNOWLEDGED' }).expect(404);
    await patch(`/rescue-assignments/${assignment.id}/status`, rescue, { status: 'EN_ROUTE' }).expect(409);
    await patch(`/rescue-assignments/${assignment.id}/status`, rescue, { status: 'ACKNOWLEDGED' }).expect(409);
    await patch(`/rescue-assignments/${assignment.id}/status`, admin,
      { status: 'DISPATCHED', notes: 'Simulated dispatch confirmation' }).expect(200);
    await patch(`/rescue-assignments/${assignment.id}/status`, rescue, { status: 'ACKNOWLEDGED' }).expect(200);
    if (communications) {
      await processCommunication(prisma);
      const inbox = async (actor:string) => (await get('/notifications',actor).expect(200)).body.data.items;
      assert.ok((await inbox(rescue)).some((e:{kind:string})=>e.kind==='RESCUE_ASSIGNMENT'));
      assert.equal((await inbox(reserve)).length,0);
      assert.ok((await inbox(citizen)).some((e:{kind:string})=>e.kind==='TEAM_ACKNOWLEDGED'));
      await processPush(prisma,{async accept(){return 'INVALID_TOKEN';}});
      assert.ok((await prisma.pushBinding.findUniqueOrThrow({where:{id:binding}})).revokedAt);
    }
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
        imagesBase64: [jpeg.toString('base64')]
      };
      const image = jpeg.toString('base64');
      const oversizedPixels = await sharp({
        create: { width: 4001, height: 3000, channels: 3, background: 'red' }
      }).png().toBuffer();
      const gif = await sharp(jpeg).gif().toBuffer();
      const invalid = [
        { description: '   ' }, { description: 'short' }, { description: 'x'.repeat(2001) },
        { imagesBase64: [] }, { imagesBase64: Array(6).fill(image) },
        { imagesBase64: [gif.toString('base64')] },
        { imagesBase64: [image, jpeg.subarray(0, 50).toString('base64')] },
        { imagesBase64: [Buffer.alloc(600001).toString('base64')] },
        { imagesBase64: [oversizedPixels.toString('base64')] }
      ];
      for (const fields of invalid) {
        await post('/ground-reports', helper, { ...observation, ...fields }).expect(400);
        assert.equal(await prisma.groundReport.count({ where: { clientSubmissionId: observation.clientSubmissionId } }), 0);
      }
      await post('/ground-reports', helper, { ...observation, imagesBase64: Array(5).fill('A'.repeat(810000)) }).expect(413);
      const rowsBefore = await prisma.groundReportPhoto.count();
      await prisma.$executeRawUnsafe("ALTER TABLE ground_report_photos ADD CONSTRAINT fixture_fail_second_photo CHECK (position <> 2)");
      const interrupted = {...observation, imagesBase64: [image, image]};
      try {
        const result = await post('/ground-reports', helper, interrupted);
        assert.ok(result.status >= 500);
        assert.equal(result.body.data?.committed, undefined);
        assert.equal(await prisma.groundReport.count({where:{clientSubmissionId: observation.clientSubmissionId}}), 0);
        assert.equal(await prisma.groundReportPhoto.count(), rowsBefore);
      } finally {
        await prisma.$executeRawUnsafe('ALTER TABLE ground_report_photos DROP CHECK fixture_fail_second_photo');
      }
      const ground = (await post('/ground-reports', helper, observation).expect(201)).body.data;
      assert.deepEqual(await walletSnapshot(), beforeGroundReports);
      assert.equal(ground.status, 'RECEIVED');
      assert.equal(ground.committed, true);
      assert.equal(ground.evidenceComplete, true);
      assert.equal(ground.photoCount, 1);
      // JPEG comment segments fill the valid transfer boundary without changing its pixels.
      const padding = [];
      for (let remaining = 600000 - jpeg.length; remaining > 0;) {
        const length = Math.min(64000, remaining);
        const segment = Buffer.alloc(length);
        segment.writeUInt16BE(0xfffe);
        segment.writeUInt16BE(length - 2, 2);
        padding.push(segment);
        remaining -= length;
      }
      const boundary = Buffer.concat([jpeg.subarray(0, 2), ...padding, jpeg.subarray(2)]);
      assert.equal(boundary.length, 600000);
      const five = { ...observation, clientSubmissionId: randomUUID(), imagesBase64: Array(5).fill(boundary.toString('base64')),
        location: null, observedAt: null };
      const simultaneous = await Promise.all([post('/ground-reports', helper, five), post('/ground-reports', helper, five)]);
      assert.deepEqual(simultaneous.map(response => response.status).sort(), [200, 201]);
      const completed = simultaneous[0].body.data;
      assert.equal(completed.photoCount, 5);
      assert.equal(completed.id, simultaneous[1].body.data.id);
      assert.equal(completed.observedAt, null);
      const ownerPhotos = '/ground-reports/' + completed.id + '/photos';
      const ownerManifest = await get(ownerPhotos, helper).expect(200);
      assert.deepEqual(ownerManifest.body.data.items, [1, 2, 3, 4, 5].map(position => ({position})));
      const ownerPhoto = (await get(ownerPhotos + '/5', helper).expect(200)).body.data;
      assert.deepEqual(Object.keys(ownerPhoto), ['jpegBase64']);
      assert.equal(Buffer.from(ownerPhoto.jpegBase64, 'base64').readUInt16BE(), 0xffd8);
      await get(ownerPhotos, citizen).expect(404);
      await get(ownerPhotos + '/5', citizen).expect(404);
      await get(ownerPhotos + '/5', admin).expect(403);
      await app.get(root + ownerPhotos + '/5').expect(401);
      const manifestPath = '/operations/ground-reports/' + completed.id + '/photos';
      const manifest = (await get(manifestPath, admin).expect(200)).body.data;
      assert.equal(manifest.evidenceComplete, true);
      assert.equal(manifest.items.length, 5);
      assert.deepEqual(manifest.items.map((photo: {position: number}) => photo.position), [1, 2, 3, 4, 5]);
      assert.ok(manifest.items.every((photo: {reportId: string}) => photo.reportId === completed.id));
      const original = await prisma.groundReportPhoto.findUniqueOrThrow({
        where: {reportId_position: {reportId: completed.id, position: 5}}
      });
      const source = openEvidence(original.sealedOriginal!, 'ground-photo/' + completed.id + '/5/original/' + original.sourceSha256, 'ground');
      assert.deepEqual(Buffer.from(source, 'base64'), boundary);
      const reviewerGrant = await prisma.user.findFirstOrThrow({where: {credential: {emailAddress: 'reviewer@resq-demo.invalid'}}});
      await prisma.user.update({where: {id: reviewerGrant.id}, data: {demoGroundReviewer:false}});
      try {
        await get(manifestPath, reviewer).expect(403);
        await get(manifestPath + '/5', reviewer).expect(403);
        await get('/operations/ground-reports', reviewer).expect(403);
      } finally {
        await prisma.user.update({where: {id: reviewerGrant.id}, data: {demoGroundReviewer:true}});
      }
      await get(manifestPath, rescue).expect(403);
      await get(manifestPath + '/1', helper).expect(403);
      await get(manifestPath + '/5', operator).expect(403);
      const fetched = (await get(manifestPath + '/5', admin).expect(200)).body.data;
      assert.equal(fetched.integrityVerified, true);
      await post('/ground-reports', helper, { ...five, imagesBase64: [image] }).expect(409);
      assert.equal(await prisma.groundReportPhoto.count({ where: { reportId: completed.id } }), 5);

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
      const {imagesBase64, ...legacyWire} = observation;
      const aliasReplay = (await post('/ground-reports', helper, {...legacyWire, imageBase64:imagesBase64[0]}).expect(200)).body.data;
      assert.equal(aliasReplay.evidenceRevision, ground.evidenceRevision);
      assert.equal(aliasReplay.evidenceReportId, ground.id);
      assert.equal(aliasReplay.createdAt, ground.createdAt);
      const groundDesk = '/operations/ground-reports';
      if (process.env.RUN_FACULTY_MODEL_TEST === 'true') {
        const reviewed = (await get(groundDesk, admin).expect(200)).body.data.items
          .find((item: { id: string }) => item.id === ground.id);
        const runsPath = groundDesk + '/' + ground.id + '/assessments';
        await get(runsPath, helper).expect(403);
        await get(runsPath, rescue).expect(403);
        const firstRuns = (await get(runsPath, admin).expect(200)).body.data;
        assert.deepEqual(firstRuns.items.map((run: {outcome:string}) => run.outcome), ['ASSESSED','SERVICE_UNAVAILABLE']);
        assert.equal(firstRuns.items[0].result.images[0].status, 'classified');
        const expected = {generation:firstRuns.generation, submissionId:ground.id};
        const concurrentRequests = await Promise.all([post(groundDesk+'/'+ground.id+'/assess',admin,expected),
          post(groundDesk+'/'+ground.id+'/assess',admin,expected)]);
        assert.deepEqual(concurrentRequests.map(r=>r.status).sort(),[202,409]);
        assert.equal(await prisma.groundAssessmentRun.count({where:{reportId:completed.id}}),1);
        const retryTime = new Date(Date.now()+61_000);
        await Promise.all([processGroundAssessments(prisma,undefined,retryTime),processGroundAssessments(prisma,undefined,retryTime)]);
        const fiveRuns = (await get(groundDesk+'/'+completed.id+'/assessments',admin).expect(200)).body.data;
        assert.equal(fiveRuns.items[0].generation,1);
        assert.equal(fiveRuns.items[0].attempt,2);
        assert.equal(fiveRuns.items[1].outcome,'SERVICE_UNAVAILABLE');
        assert.deepEqual(fiveRuns.items[0].result.images.map((row:{position:number})=>row.position),[1,2,3,4,5]);
        assert.ok(fiveRuns.items[0].result.duplicateIndicators.length >= 4);
        assert.equal(fiveRuns.items[0].result.consistency,'INSUFFICIENT_EVIDENCE');
        const after = (await get(runsPath,admin).expect(200)).body.data;
        assert.equal(after.items.length,3);
        assert.deepEqual(after.items[1],firstRuns.items[0]);
        assert.equal(after.items[0].result.submissionId, ground.id);
        assert.equal(reviewed.assessment.label, 'likely_genuine');
        assert.equal(reviewed.assessment.trainingData, 'SIMULATED');
        assert.deepEqual(reviewed.assessment.intelligence.mentions, ['WATER_ACCUMULATION']);
        assert.ok(reviewed.assessment.score > 0);
        assert.match(reviewed.assessment.model.sha256, /^[a-f0-9]{64}$/);
        assert.equal((await prisma.groundReport.findUniqueOrThrow({ where: { id: ground.id } })).assessmentAt?.toISOString(),
          new Date(after.items[0].result.generatedAt).toISOString());
      }
      await get(`${groundDesk}/${ground.id}/image`, citizen).expect(403);
      const photo = await get(`${groundDesk}/${ground.id}/image`, admin).expect(200);
      const meta = await sharp(Buffer.from(photo.body.data.jpegBase64, 'base64')).metadata();
      assert.equal(meta.format, 'jpeg');
      assert.equal(meta.exif, undefined);
      assert.ok(!(await get('/ground-reports', citizen).expect(200)).body.data.items.some((item: { id: string }) => item.id === ground.id));
      const questionable = (await post('/ground-reports', helper, {
        ...observation, clientSubmissionId: randomUUID(), type: 'OTHER',
        description: 'click this link to win money'
      }).expect(201)).body.data;
      if (process.env.RUN_FACULTY_MODEL_TEST === 'true') {
        await processGroundAssessments(prisma);
      } else {
        await processGroundAssessments(prisma, async features => ({
          features:{description:features.description}, textGeneratedAt:new Date().toISOString(), combinedObservations:[], schemaVersion:'ground-model-1/v1',
          textObservations:[], images:features.photos.map(p => ({position:p.position,sha256:p.sha256,status:'no_image' as const})),
          imageModel:{name:'fixture',version:'1',sha256:null,prompts:'fixture'},consistency:'IMAGE_UNAVAILABLE',
          explanation:'Synthetic model fixture',limitations:['Synthetic'],needsHumanReview:true,label: 'suspicious', score: 0.8, indicators: ['Synthetic test indicator'],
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
        notes: 'Private corroboration review.', citizenReason: 'Send a photo or update of the reported hazard.', incidentId: null, relatedId: null };
      await patch(reviewPath, admin, requestEvidence).expect(200);
      const evidence = { ...observation, type: 'OTHER', clientSubmissionId: randomUUID(), responseToId: questionable.id,
        responseToRevision: assessed.revision + 1, imagesBase64: [] };
      await post('/ground-reports', citizen, evidence).expect(404);
      const supplement = (await post('/ground-reports', helper, evidence).expect(201)).body.data;
      assert.equal((await prisma.groundReport.findUniqueOrThrow({ where: { id: supplement.id } })).relatedId, questionable.id);
      if (process.env.RUN_FACULTY_MODEL_TEST === 'true') {
        await processGroundAssessments(prisma);
        const current = (await get(groundDesk+'/'+questionable.id+'/assessments',admin).expect(200)).body.data;
        assert.equal(current.submissionId,supplement.id);
        assert.equal(current.items[0].result.photoSetId,questionable.id);
        assert.equal(current.items[0].result.evidenceRevision,current.evidenceRevision);
      }
      const ownerView = (await get('/ground-reports', helper).expect(200)).body.data.items
        .find((row: { id: string }) => row.id === questionable.id);
      assert.equal(ownerView.reviews[0].citizenReason, requestEvidence.citizenReason);
      assert.equal(ownerView.reviews[0].notes, undefined);
      assert.deepEqual(await walletSnapshot(), beforeGroundReports);
      const insufficient = { ...requestEvidence, revision: assessed.revision + 2, status: 'UNABLE_TO_VERIFY' };
      await patch(reviewPath, admin, insufficient).expect(200);
      assert.equal((await post('/ground-reports', helper, evidence).expect(200)).body.data.id, supplement.id);
      await post('/ground-reports', helper, { ...evidence, clientSubmissionId: randomUUID() }).expect(409);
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
      const decision = { revision: 1, status: 'VERIFIED', useful: true, notes: 'Reviewed controlled evidence.',
        incidentId: receipt.reportId, relatedId: null };
      await patch(`${groundDesk}/${ground.id}/review`, operator, decision).expect(403);
      await patch(`${groundDesk}/${ground.id}/review`, reviewer, decision).expect(409);
      await patch(`${groundDesk}/${ground.id}/review`, admin, decision).expect(200);
      await patch(`${groundDesk}/${ground.id}/review`, admin, decision).expect(409);
      assert.deepEqual(await walletSnapshot(), beforeGroundReports);
      const verifiedHistory = (await get(`${groundDesk}/${ground.id}/history`, admin).expect(200)).body.data.items;
      assert.equal(verifiedHistory[0].useful, true);
      if (communications) {
        await processCommunication(prisma);
        const inbox = async (actor: string) =>
          (await get('/notifications', actor).expect(200)).body.data.items as { kind: string; id: string }[];
        const ownerNotices = await inbox(helper);
        for (const kind of ['GROUND_NEEDS_MORE_INFORMATION', 'GROUND_CONFIRMED_FALSE', 'GROUND_VERIFIED']) {
          assert.equal(ownerNotices.filter(notice => notice.kind === kind).length, 1);
          assert.ok(!(await inbox(citizen)).some(notice => notice.kind === kind));
        }
        const assigned = (await inbox(rescue)).filter(notice => notice.kind === 'AREA_EVIDENCE_VERIFIED');
        assert.equal(assigned.length, 1);
        assert.ok(!(await inbox(reserve)).some(notice => notice.kind === 'AREA_EVIDENCE_VERIFIED'));
        await post('/notifications/' + assigned[0].id + '/acknowledge', reserve, {}).expect(404);
      }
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
    await action(helper, 'ACCEPT').expect(200);
    await action(helper, 'START').expect(200);
    if (communications) {
      const kinds = ['ASSISTANCE_ACCEPTED', 'ASSISTANCE_STARTED'];
      const events = await prisma.communicationEvent.findMany({
        where: { sourceIncidentId: receipt.reportId, kind: { in: kinds } },
      });
      assert.equal(events.length, 4);
      for (const kind of kinds) {
        assert.equal(events.filter(event => event.kind === kind && event.audience === 'ADMIN').length, 1);
        assert.equal(events.filter(event => event.kind === kind && event.assignmentId === assignment.id).length, 1);
      }
      for (let batch = 0; batch < 4; batch++) await processCommunication(prisma);
      const assistanceNotices = async (actor: string) =>
        ((await get('/notifications', actor).expect(200)).body.data.items as { kind: string }[])
          .filter(entry => kinds.includes(entry.kind)).map(entry => entry.kind).sort();
      assert.deepEqual(await assistanceNotices(admin), kinds);
      assert.deepEqual(await assistanceNotices(rescue), kinds);
      assert.deepEqual(await assistanceNotices(reserve), []);
    }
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
    const monthlyBoard = () => get('/community/leaderboard?period=month', citizen).expect(200);
    await get('/community/leaderboard?period=day', citizen).expect(400);
    const monthView = (await monthlyBoard()).body.data;
    assert.equal(monthView.period, 'month');
    assert.ok(monthView.periodStart < credit.createdAt && credit.createdAt < monthView.periodEnd);
    const earnedThisMonth = monthView.items.find((item: { alias: string }) => item.alias === alias).points;
    assert.ok(earnedThisMonth >= 25);
    await post('/community/leaderboard/visibility', helper, { optIn: false }).expect(200);
    assert.ok(!(await board()).body.data.items.some((item: { alias: string }) => item.alias === alias));
    const reverse = () => post(`/community/rewards/${match.id}/reverse`, reviewer, { reason: 'Authorized demo correction.' }).expect(200);
    await Promise.all([reverse(), reverse()]);
    const reversal = await prisma.communityReward.findFirstOrThrow({
      where: { matchId: match.id, kind: 'REVERSAL' }
    });
    assert.equal(reversal.originalId, credit.id);
    await post('/community/leaderboard/visibility', helper, { optIn: true }).expect(200);
    const newAlias = (await get('/community/leaderboard', helper).expect(200)).body.data.ownAlias;
    assert.notEqual(newAlias, alias);
    const afterReversal = (await monthlyBoard()).body.data.items.find((item: { alias: string }) => item.alias === newAlias);
    assert.equal(afterReversal?.points ?? 0, earnedThisMonth - 25);
    await post('/community/leaderboard/visibility', helper, { optIn: false }).expect(200);
    await assert.rejects(prisma.communityReward.update({
      where: { id: credit.id }, data: { reason: 'Attempted overwrite' }
    }));
    await assert.rejects(prisma.communityReward.delete({ where: { id: reversal.id } }));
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
    if (communications) {
      const owner = (await get('/auth/me', helper).expect(200)).body.data.user.id;
      const rewardKinds = ['ASSISTANCE_REWARD_CREDITED', 'ASSISTANCE_REWARD_REVERSED'];
      const notices = await prisma.communicationEvent.findMany({
        where: { ownerId: owner, kind: { in: rewardKinds } },
        select: { kind: true, audience: true }
      });
      assert.deepEqual(notices.map(notice => notice.kind).sort(), rewardKinds);
      assert.ok(notices.every(notice => notice.audience === 'OWNER'));
      for (let batch = 0; batch < 4; batch++) await processCommunication(prisma);
      const inbox = async (actor: string) => ((await get('/notifications', actor).expect(200))
        .body.data.items as { kind: string }[]).filter(item => rewardKinds.includes(item.kind));
      assert.deepEqual((await inbox(helper)).map(item => item.kind).sort(), rewardKinds);
      assert.deepEqual(await inbox(citizen), []);
    }

    const reliefPath = '/relief-exercises';
    if (process.env.RELIEF_EXERCISES_ENABLED === 'true') {
      const base = { synthetic: true, area: 'exercise-sector-west' };
      const reference = 'exercise-test-evidence';
      const ids = new Map(await Promise.all([admin, reviewer, operator, citizen].map(async actor =>
        [actor, (await get('/auth/me', actor).expect(200)).body.data.user.id as string] as const)));
      const custody = (id: string) => reliefPath + '/' + id + '/custody';
      const assign = (id: string, grantor: string, subject: string, duty = 'REVIEWER', stockId?: string) =>
        post(custody(id) + '/grants', grantor, { subjectId: ids.get(subject), duty, purpose: 'exercise-case-review',
          expiresAt: new Date(Date.now() + 60000).toISOString(), ...(stockId && { stockId }) });
      const revoke = (id: string, grantor: string, grant: string) =>
        post(custody(id) + '/grants/' + grant + '/revoke', grantor, {});
      const stockPath = reliefPath + '/stock';
      const supply = { ...base, category: 'FOOD', unit: 'exercise-box', quantity: 7 };
      await post(stockPath, citizen, { ...supply, agency: 'exercise-agency' }).expect(403);
      const stock = (await post(stockPath, admin, { ...supply, agency: 'exercise-agency' }).expect(201)).body.data;
      const requestNeed = (suffix: string) => ({ ...supply, id: randomUUID(), kind: 'RELIEF',
        reference: 'exercise-need-' + suffix, quantity: 5 });
      const needA = requestNeed('a');
      const needB = requestNeed('b');
      await post(reliefPath, citizen, needA).expect(201);
      await post(reliefPath, citizen, needA).expect(200);
      await post(reliefPath, citizen, { ...needA, quantity: 6 }).expect(409);
      await post(reliefPath, helper, needB).expect(201);
      await get(reliefPath + '/' + needA.id, helper).expect(404);
      await get(reliefPath, operator).expect(403);
      const act = (id: string, actor: string, revision: number, action: string, stockId?: string) =>
        patch(reliefPath + '/' + id, actor, { reference, revision, action,
          ...(['REQUEST_EVIDENCE','REJECT_APPLICATION','APPROVE_APPLICATION','UPHOLD','REVERSE'].includes(action) && { citizenReason: 'exercise-applicant-reason' }),
          ...(stockId && { stockId }) });
      await act(needA.id, citizen, 1, 'APPROVE_NEED').expect(403);
      await act(needA.id, admin, 1, 'APPROVE_NEED').expect(403);
      await assign(needA.id, admin, reviewer).expect(201);
      await assign(needB.id, admin, reviewer).expect(201);
      await act(needA.id, reviewer, 1, 'APPROVE_NEED').expect(200);
      await act(needB.id, reviewer, 1, 'APPROVE_NEED').expect(200);
      await act(needA.id, reviewer, 2, 'RESERVE', stock.id).expect(403);
      const reserved = await Promise.all([
        act(needA.id, admin, 2, 'RESERVE', stock.id), act(needB.id, admin, 2, 'RESERVE', stock.id)
      ]);
      assert.deepEqual(reserved.map(r => r.status).sort(), [200, 409]);
      const [winner, owner] = reserved[0].status === 200 ? [needA, citizen] : [needB, helper];
      assert.equal((await prisma.reliefExerciseStock.findUniqueOrThrow({ where: { id: stock.id } })).available, 2);
      await act(winner.id, owner, 3, 'CONFIRM_RECEIPT').expect(409);
      await act(winner.id, admin, 3, 'HANDOVER').expect(200);
      await act(winner.id, admin, 4, 'RECONCILE').expect(409);
      await act(winner.id, owner, 4, 'CONFIRM_RECEIPT').expect(200);
      await act(winner.id, admin, 5, 'RECONCILE').expect(200);
      const history = (await get(reliefPath + '/' + winner.id, owner).expect(200)).body.data;
      assert.equal(history.status, 'RECONCILED');
      assert.equal(history.events.length, 6);
      assert.equal(history.events[0].actorId, undefined);
      const rejectedNeed = requestNeed('rejected');
      await post(reliefPath, citizen, rejectedNeed).expect(201);
      await assign(rejectedNeed.id, admin, reviewer).expect(201);
      await act(rejectedNeed.id, reviewer, 1, 'REJECT_NEED').expect(200);
      // FR-REC-02/03: the stock owner delegates a single need and inventory record.
      const delegatedNeed = { ...requestNeed('custody'), quantity: 2 };
      await post(reliefPath, citizen, delegatedNeed).expect(201);
      const grant = (await assign(delegatedNeed.id, admin, reviewer, 'CUSTODIAN', stock.id).expect(201)).body.data;
      await assign(delegatedNeed.id, admin, reviewer).expect(403);
      await get(custody(delegatedNeed.id) + '/documents', reviewer).expect(200);
      await act(delegatedNeed.id, reviewer, 1, 'APPROVE_NEED').expect(403);
      await assign(delegatedNeed.id, reviewer, admin).expect(201);
      await act(delegatedNeed.id, admin, 1, 'APPROVE_NEED').expect(200);
      await act(delegatedNeed.id, reviewer, 2, 'RESERVE', stock.id).expect(200);
      await post(custody(delegatedNeed.id) + '/documents', reviewer, {
        previousVersion: 0, category: 'HANDOVER', mediaType: 'text/plain', content: 'exercise-handover'
      }).expect(201);
      await act(delegatedNeed.id, reviewer, 3, 'HANDOVER').expect(200);
      await revoke(delegatedNeed.id, reviewer, grant.id).expect(403);
      await revoke(delegatedNeed.id, admin, grant.id).expect(200);
      await get(custody(delegatedNeed.id) + '/documents', reviewer).expect(403);

      const claim = { ...base, id: randomUUID(), kind: 'COMPENSATION', reference: 'exercise-application' };
      await post(reliefPath, citizen, { ...claim, amount: 500 }).expect(400);
      await post(reliefPath, citizen, claim).expect(201);
      // FR-COMP-01/03/04/05, NFR-AUD-03: document lineage and case-level human review.
      await assign(claim.id, admin, admin).expect(403);
      await assign(claim.id, admin, operator).expect(403);
      await assign(claim.id, citizen, admin).expect(403);
      const firstReview = (await assign(claim.id, reviewer, admin).expect(201)).body.data;
      await assign(claim.id, reviewer, admin).expect(409);
      const docs = custody(claim.id) + '/documents';
      const upload = { category: 'APPLICATION', previousVersion: 0, content: 'exercise-initial', mediaType: 'text/plain' };
      const firstDoc = (await post(docs, citizen, upload).expect(201)).body.data;
      await post(docs, admin, upload).expect(403);
      await post(docs, helper, upload).expect(403);
      await post(docs, citizen, { ...upload, mediaType: 'application/pdf' }).expect(400);
      await post(docs, citizen, { ...upload, content: 'exercise-' + 'x'.repeat(8192) }).expect(400);
      await post(docs, citizen, { ...upload, content: '<html>' }).expect(400);
      const readDoc = docs + '/' + firstDoc.id;
      await get(readDoc, helper).expect(403);
      await get(readDoc, reviewer).expect(403);
      await get(readDoc, rescue).expect(403);
      await get(custody(needA.id) + '/documents/' + firstDoc.id, citizen).expect(404);
      await app.delete(root + readDoc).set(auth(citizen)).expect(404);
      assert.equal((await get(readDoc, admin).expect(200)).body.data.content, upload.content);
      await act(claim.id, admin, 1, 'REQUEST_EVIDENCE').expect(200);
      await act(claim.id, helper, 2, 'RESUBMIT').expect(404);
      await act(claim.id, citizen, 2, 'RESUBMIT').expect(409);
      const nextDoc = (await post(docs, citizen, { ...upload, previousVersion: 1, content: 'exercise-revision' }).expect(201)).body.data;
      await post(docs, citizen, upload).expect(409);
      assert.equal((await get(readDoc, citizen).expect(200)).body.data.version, 1);
      const stored = await prisma.caseDocument.findUniqueOrThrow({ where: { id: nextDoc.id } });
      assert.equal(Buffer.from(stored.envelope).includes(Buffer.from('exercise-revision')), false);
      await prisma.caseDocument.update({ where: { id: nextDoc.id }, data: { digest: '0'.repeat(64) } });
      await get(docs + '/' + nextDoc.id, citizen).expect(503);
      await prisma.caseDocument.update({ where: { id: nextDoc.id }, data: { digest: stored.digest } });
      await act(claim.id, citizen, 2, 'RESUBMIT').expect(200);
      await act(claim.id, citizen, 2, 'RESUBMIT').expect(409);
      await act(claim.id, admin, 3, 'REJECT_APPLICATION').expect(200);
      await act(claim.id, citizen, 4, 'APPEAL').expect(200);
      await act(claim.id, admin, 5, 'REVERSE').expect(403);
      await revoke(claim.id, reviewer, firstReview.id).expect(200);
      await get(readDoc, admin).expect(403);
      const appeal = (await assign(claim.id, admin, reviewer).expect(201)).body.data;
      const race = await Promise.all([act(claim.id, reviewer, 5, 'REVERSE'), act(claim.id, reviewer, 5, 'UPHOLD')]);
      assert.deepEqual(race.map(r => r.status).sort(), [200, 409]);
      await prisma.caseDelegation.update({ where: { id: appeal.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
      await get(readDoc, reviewer).expect(403);
      const events = (await get(custody(claim.id) + '/grants', admin).expect(200)).body.data.history;
      for (const action of ['ASSIGN_REVIEWER','UPLOAD','APPEND_VERSION','RETRIEVE','REVOKE','ACCESS_DENIED','EXPIRY_OBSERVED','EVIDENCE_REV_3'])
        assert.ok(events.some((e: { action: string }) => e.action === action));
      await act(claim.id, reviewer, 6, 'MARK_PAID').expect(400);
      const approved = (await get(reliefPath + '/' + claim.id, citizen).expect(200)).body.data;
      assert.equal(approved.status, race[0].status === 200 ? 'EXERCISE_APPROVED' : 'APPEAL_UPHELD');
      assert.equal(approved.paid, undefined);
      assert.equal(approved.events[0].citizenReason, 'exercise-applicant-reason');
      assert.equal(approved.events[0].reference, undefined);
      await get(reliefPath + '/' + claim.id, rescue).expect(404);

      const milestone = { ...base, id: randomUUID(), kind: 'RECOVERY', reference: 'exercise-rebuild',
        incidentId: receipt.reportId, dueAt: new Date(Date.now() - 30_000).toISOString() };
      await post(reliefPath, citizen, milestone).expect(403);
      await post(reliefPath, admin, milestone).expect(201);
      await get(reliefPath + '/' + milestone.id, reserve).expect(404);
      assert.ok((await get(reliefPath + '/' + milestone.id, rescue).expect(200)).body.data.events
        .every((event: { reference?: string }) => event.reference === undefined));
      const teamDocs = custody(milestone.id) + '/documents';
      const teamDoc = (await post(teamDocs, admin, { ...upload, category: 'TEAM_MILESTONE' }).expect(201)).body.data;
      await get(teamDocs + '/' + teamDoc.id, rescue).expect(200);
      await get(teamDocs + '/' + teamDoc.id, reserve).expect(403);
      await get(teamDocs + '/' + firstDoc.id, rescue).expect(404);
      await assign(milestone.id, admin, reviewer).expect(201);
      await act(milestone.id, admin, 1, 'START_MILESTONE').expect(200);
      await act(milestone.id, admin, 2, 'SUBMIT_MILESTONE').expect(200);
      await act(milestone.id, admin, 3, 'CLOSE_MILESTONE').expect(403);
      await act(milestone.id, reviewer, 3, 'CLOSE_MILESTONE').expect(200);

      const listing = (tokenValue: string, kind: string) => post('/community/listings', tokenValue, {
        clientSubmissionId: randomUUID(), kind, category: 'FOOD', description: 'Synthetic alternative evidence check',
        area: 'Exercise sector', quantity: 1
      }).expect(201);
      const request = (await listing(citizen, 'REQUEST')).body.data.id;
      const offer = (await listing(helper, 'OFFER')).body.data.id;
      const matchId = (await post('/community/matches', admin, { requestId: request, offerId: offer }).expect(201)).body.data.id;
      const transition = (tokenValue: string, action: string) => post('/community/matches/' + matchId + '/actions', tokenValue, {
        action, ...(action === 'RECORD_ALTERNATIVE_EVIDENCE' && { reviewerId: ids.get(reviewer) }), reason: 'Synthetic independent handover evidence.', citizenReason: 'Exercise evidence reviewed.'
      });
      for (const state of ['ACCEPT', 'START', 'SUBMIT_COMPLETION']) await transition(helper, state).expect(200);
      await transition(helper, 'RECORD_ALTERNATIVE_EVIDENCE').expect(403);
      await transition(admin, 'RECORD_ALTERNATIVE_EVIDENCE').expect(200);
      await transition(admin, 'VERIFY').expect(403);
      await transition(admin, 'REJECT').expect(403);
      const alternative = await prisma.communityMatchEvent.findFirstOrThrow({ where: { matchId, status: 'ALTERNATIVE_EVIDENCE_REVIEW' } });
      assert.equal(alternative.reason, null);
      assert.ok(alternative.protectedEvidence);
      assert.equal((await get('/community/matches/' + matchId + '/history', reviewer).expect(200)).body.data.items[0].reason,
        'Synthetic independent handover evidence.');
      const active = await Promise.all([transition(reviewer, 'VERIFY'), transition(reviewer, 'VERIFY')]);
      assert.deepEqual(active.map(r => r.status), [200, 200]);
      assert.equal(await prisma.communityReward.count({ where: { matchId, kind: 'CREDIT' } }), 0);
      await get('/community/matches/' + matchId + '/history', reserve).expect(403);
      const citizenHistory = (await get('/community/matches/' + matchId + '/history', helper).expect(200)).body.data.items;
      assert.ok(citizenHistory.some((event: { status: string }) => event.status === 'ALTERNATIVE_EVIDENCE_REVIEW'));
      assert.ok(citizenHistory.every((event: { actorId?: string }) => event.actorId === undefined));
      const first = (await get('/community/rewards?limit=1', helper).expect(200)).body.data;
      assert.equal(first.items.length, 1);
      assert.ok(first.nextCursor);
      const next = (await get('/community/rewards?limit=1&cursor=' + first.nextCursor, helper).expect(200)).body.data;
      assert.notEqual(first.items[0].id, next.items[0].id);
      await get('/community/rewards?cursor=' + first.nextCursor, citizen).expect(404);
    } else {
      await get(reliefPath, admin).expect(503);
    }

    // The separate legacy offer API must preserve role boundaries, event history and the ledger.
    if (nearbyOn) {
      const legacy = '/assistance-offers';
      const legacyPayload = {
        id: randomUUID(), nearbyNotificationId: notificationId,
        assistanceType: 'FOOD_WATER', message: 'Sealed drinking water for the exercise.'
      };
      const beforeLegacy = await prisma.communityReward.count();
      await post(legacy, citizen, legacyPayload).expect(404);
      const submissions = await Promise.all([post(legacy, helper, legacyPayload), post(legacy, helper, legacyPayload)]);
      assert.deepEqual(submissions.map(result => result.status).sort(), [200, 201]);
      assert.ok(submissions.every(result => result.body.data.committed && result.body.data.id === legacyPayload.id));
      await post(legacy, helper, { ...legacyPayload, message: 'Changed receipt payload' }).expect(409);
      await post(legacy, helper, { ...legacyPayload, assistanceType: 'TRANSPORT' }).expect(400);
      await post(legacy, rescue, { ...legacyPayload, id: randomUUID() }).expect(403);
      const detail = `${legacy}/${legacyPayload.id}`;
      const update = (actor: string, status: string) => patch(detail + '/status', actor, { status });
      await get(detail, reserve).expect(404);
      await get(detail, rescue).expect(200);
      await update(rescue, 'ACCEPTED').expect(403);
      await update(helper, 'ACCEPTED').expect(403);
      assert.equal((await get(legacy + '?incidentId=' + receipt.reportId, citizen).expect(200)).body.data.items[0].canReview, true);
      assert.equal((await get(legacy + '?mine=true', helper).expect(200)).body.data.items[0].canReview, false);
      const accepts = await Promise.all([update(citizen, 'ACCEPTED'), update(citizen, 'ACCEPTED')]);
      assert.ok(accepts.every(result => result.status === 200));
      assert.equal(accepts[0].body.data.updatedAt, accepts[1].body.data.updatedAt);
      await update(citizen, 'IN_PROGRESS').expect(403);
      await update(helper, 'IN_PROGRESS').expect(200);
      await update(helper, 'COMPLETED').expect(200);
      await update(helper, 'CANCELLED').expect(400);
      const history = (await get(detail, citizen).expect(200)).body.data.history;
      assert.deepEqual(history.map((event: { status: string }) => event.status), ['OFFERED', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED']);
      assert.ok(history.every((event: { actorId?: string }) => event.actorId === undefined));
      const audit = (await get(detail, admin).expect(200)).body.data.history;
      assert.equal(audit[1].actorRole, 'CITIZEN');
      assert.notEqual(audit[1].actorId, audit[0].actorId);
      assert.equal(await prisma.communityReward.count(), beforeLegacy);
      assert.equal((await prisma.rescueAssignment.findUniqueOrThrow({ where: { id: assignment.id } })).status, 'EN_ROUTE');
      if (communications) {
        const count = await prisma.communicationEvent.count({
          where: { sourceIncidentId: receipt.reportId, kind: { in: ['ASSISTANCE_ACCEPTED', 'ASSISTANCE_STARTED'] } }
        });
        assert.equal(count, 8);
      }
    }

    await patch(`/rescue-assignments/${assignment.id}/status`, rescue, { status: 'ON_SCENE' }).expect(200);
    const fieldPath = `/rescue-assignments/${assignment.id}/status`;
    const decisionPath = `/emergencies/${receipt.reportId}/status`;
    await patch(decisionPath, operator, { status: 'UNDER_REVIEW' }).expect(400);
    await patch(fieldPath, rescue, { status: 'COMPLETED' }).expect(400);
    const firstProposal = (await patch(fieldPath, rescue, { status: 'COMPLETED', notes: 'Team counted evacuees at the exercise assembly point.' }).expect(200)).body.data;
    const firstReview = { assignmentId: assignment.id, completedAt: firstProposal.completedAt };
    await patch(decisionPath, operator, { status: 'RESOLVED', recommendation: firstReview }).expect(400);
    await patch(decisionPath, operator, { status: 'IN_PROGRESS', recommendation: firstReview, reason: 'Reconcile the exercise count before closure.' }).expect(200);
    assert.equal((await get(`/rescue-assignments/${assignment.id}`, rescue).expect(200)).body.data.status, 'ON_SCENE');
    const finalProposal = (await patch(fieldPath, rescue, { status: 'COMPLETED', notes: 'Field count matches the exercise register.' }).expect(200)).body.data;
    const finalReview = { assignmentId: assignment.id, completedAt: finalProposal.completedAt };
    await patch(decisionPath, operator, { status: 'RESOLVED', recommendation: firstReview, reason: 'Stale review.' }).expect(409);
    await patch(`/emergencies/${receipt.reportId}/status`, rescue, { status: 'RESOLVED' }).expect(403);
    await patch(`/emergencies/${receipt.reportId}/status`, admin, { status: 'RESOLVED' }).expect(403);
    await patch(`/emergencies/${receipt.reportId}/status`, operator, { status: 'RESOLVED', recommendation: finalReview, reason: 'Field recommendation reviewed.' }).expect(200);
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

    const exercise = '/operations/intelligence-exercises';
    const stamp = new Date().toISOString();
    const cell = 'exercise-grid:0:0';
    const fixture = {
      synthetic: true, cell, coverage: 'COMPLETE',
      observations: Array.from({ length: 5 }, (_, i) => ({
        record: `exercise-observation-${i}`, contributor: `exercise-source-${i}`,
        cell, observedAt: stamp, review: 'VERIFIED', duplicate: false, hazard: 'FLOOD'
      })),
      forecast: { cell, sourceVersion: 'fixture-weather-hazard-v1', issuedAt: stamp, validFrom: stamp,
        validUntil: new Date(Date.now() + 7 * 3600_000).toISOString(), hazard: 'FLOOD', hazardPresent: true }
    };
    if (process.env.AREA_EXERCISES_ENABLED === 'true') {
      await post(exercise + '/area', citizen, fixture).expect(403);
      await post(exercise + '/area', operator, fixture).expect(403);
      const area = (await post(exercise + '/area', admin, fixture).expect(201)).body.data;
      assert.equal(area.result.state, 'ELEVATED');
      assert.equal(area.result.eligibleContributors, 5);
      assert.equal(JSON.stringify(area).includes('exercise-source-'), false);
      assert.ok((await get(exercise + '/area', admin).expect(200)).body.data.items.some((item: { id: string }) => item.id === area.id));
      assert.equal((await post(exercise + '/area', admin, { ...fixture, coverage: 'TRUNCATED' })
        .expect(201)).body.data.result.state, 'UNAVAILABLE');
      const matching = { synthetic: true,
        incidents: [{ id: 'exercise-flood', jurisdiction: 'exercise-west', category: 'FLOOD',
          reviewedUrgency: 'HIGH', waitingSince: stamp, requiredCapacity: 2 }],
        teams: [{ id: 'exercise-team', jurisdiction: 'exercise-west', teamType: 'EVACUATION',
          updatedAt: stamp, available: true, totalCapacity: 4, activeLoad: 0 }],
        routes: [{ incidentId: 'exercise-flood', teamId: 'exercise-team', generatedAt: stamp,
          feasible: true, etaMinutes: 12, distanceKm: 3 }]
      };
      await post(exercise + '/matching', reserve, matching).expect(403);
      const before = await prisma.rescueAssignment.count();
      const matchResult = (await post(exercise + '/matching', admin, matching).expect(200)).body.data;
      assert.equal(matchResult.items[0].candidate.teamId, 'exercise-team');
      assert.equal((await post(exercise + '/matching', admin, { ...matching, routes: [] })
        .expect(200)).body.data.items[0].candidate, null);
      assert.equal(await prisma.rescueAssignment.count(), before);
    } else {
      await post(exercise + '/area', admin, fixture).expect(503);
    }

    if (communications) {
      // FR-NOTIF-01 / DD-08: bounded work batches, missed-page recovery, duplicate and expiry checks.
      const owner = (await get('/auth/me',helper).expect(200)).body.data.user.id;
      const started = Date.now();
      await prisma.$transaction(async tx => {
        for (let index=0; index<110; index++) await queueNotice(tx,'fixture-burst-'+index,'TEST_RECOVERY',{owner});
        await queueNotice(tx,'fixture-burst-0','TEST_RECOVERY',{owner});
      });
      for (let pass=0;pass<12;pass++) await processCommunication(prisma);
      const seen = new Set<string>();
      let before = '';
      do {
        const page = (await get('/notifications'+(before?'?before='+before:''),helper).expect(200)).body.data;
        for (const row of page.items.filter((r:{kind:string})=>r.kind==='TEST_RECOVERY')) {
          assert.ok(!seen.has(row.id));
          seen.add(row.id);
        }
        before = page.nextCursor;
      } while(before);
      assert.equal(seen.size,110);
      console.log('Exercise notification batch and history elapsed milliseconds',Date.now()-started);
      await get('/notifications?before='+[...seen][0],citizen).expect(404);
      await get('/notifications/summary',operator).expect(403);
      await get('/notifications/summary',admin).expect(200);
    }
    const missingPath = '/missing-person-exercises';
    if (process.env.MISSING_PERSON_EXERCISES_ENABLED === 'true') {
      const submitted = { synthetic: true, id: randomUUID(), alias: 'exercise-traveler', area: 'exercise-grid-west' };
      await app.post(root + missingPath).send(submitted).expect(401);
      await post(missingPath, citizen, { ...submitted, photo: 'private-data' }).expect(400);
      const created = (await post(missingPath, citizen, submitted).expect(201)).body.data.record;
      await post(missingPath, citizen, submitted).expect(200);
      await get(missingPath + '/' + created.id, helper).expect(404);
      await get(missingPath, operator).expect(403);
      const path = missingPath + '/' + created.id;
      const transition = (actor: string, revision: number, action: string, teamId?: string) => patch(path, actor, {
        revision, action, exerciseReference: 'exercise-reviewed-evidence', ...(teamId && { teamId })
      });
      await transition(admin, 1, 'CLOSE').expect(409);
      await transition(admin, 1, 'ASSIGN', selected.id).expect(200);
      await get(path, reserve).expect(404);
      await get(path, rescue).expect(200);
      await transition(reserve, 2, 'SIGHTING').expect(404);
      await transition(rescue, 2, 'CONFIRM_MATCH').expect(400);
      await transition(rescue, 2, 'SIGHTING').expect(200);
      // FR-MP-01/03/04: only the assigned reviewing Admin sees the sighting reference.
      const ownRead = (await get(path, admin).expect(200)).body.data.events[0];
      assert.equal(ownRead.exerciseReference, 'exercise-reviewed-evidence');
      assert.equal(ownRead.protectedReference, undefined);
      assert.equal((await get(path, reviewer).expect(200)).body.data.events[0].exerciseReference, undefined);
      await transition(reviewer, 3, 'CONFIRM_MATCH').expect(404);
      await transition(admin, 3, 'CLOSE').expect(409);
      await transition(admin, 3, 'CONFIRM_MATCH').expect(200);
      await get(path, rescue).expect(404);
      await transition(admin, 4, 'CLOSE').expect(200);
      const citizenCase = (await get(path, citizen).expect(200)).body.data;
      assert.equal(citizenCase.status, 'CLOSED');
      assert.deepEqual(citizenCase.events.map((event: { action: string }) => event.action),
        ['CLOSE', 'CONFIRM_MATCH', 'SIGHTING', 'ASSIGN', 'SUBMIT']);
      assert.ok(citizenCase.events.every((event: object) =>
        Object.keys(event).sort().join(',') === 'action,createdAt,revision'));
      const caseOwner = (await get('/auth/me', citizen).expect(200)).body.data.user.id;
      assert.equal(await prisma.caseCustodyEvent.count({
        where: { missingPersonId: created.id, actorId: caseOwner, action: 'READ_SCOPED_HISTORY' }
      }), 1);
      assert.equal(citizenCase.events[0].exerciseReference, undefined);
      assert.equal(citizenCase.events[0].actorId, undefined);
      assert.equal((await get(path, admin).expect(200)).body.data.events.length, 5);
      await transition(admin, 5, 'REOPEN').expect(200);
      await get(path, rescue).expect(404);
    } else {
      await get(missingPath, admin).expect(503);
    }

    const resetEmail = `${randomUUID()}@resq-demo.invalid`;
    const resetUser = await prisma.user.create({ data: {
      role: 'CITIZEN', isActive: true, credential: { create: {
        emailAddress: resetEmail, emailLookupKey: Buffer.from(resetEmail), emailVerifiedAt: new Date()
      } }
    } });
    const expired = await requestPasswordReset(prisma, resetEmail);
    assert.ok(expired);
    const stored = await prisma.citizenPasswordRecovery.update({
      where: { userId: resetUser.id }, data: { expiresAt: new Date(Date.now() - 1) }
    });
    assert.deepEqual(Buffer.from(stored.tokenDigest!), createHash('sha256').update(expired.token).digest());
    assert.equal(await resetCitizenPassword(prisma, expired.token, 'Fresh test password value'), false);
    const next = await requestPasswordReset(prisma, resetEmail);
    assert.ok(next);
    const completions = await Promise.all([
      resetCitizenPassword(prisma, next.token, 'Fresh test password value'),
      resetCitizenPassword(prisma, next.token, 'Other test password value')
    ]);
    assert.deepEqual([...completions].sort(), [false, true]);

    const winningPassword = completions[0] ? 'Fresh test password value' : 'Other test password value';
    const native = (await app.post(root + '/auth/login').send({
      email: resetEmail, password: winningPassword, surface: 'citizen'
    }).expect(200)).body.data;
    assert.ok(native.refreshToken);
    const claims = JSON.parse(Buffer.from(native.token.split('.')[1], 'base64url').toString());
    assert.equal(claims.exp - claims.iat, 900);
    assert.ok(Math.abs(Date.parse(native.expiresAt) - Date.now() - 7 * 86400_000) < 5000);
    const refresh = (token: string) => app.post(root + '/auth/refresh').send({ token });
    const race = await Promise.all([refresh(native.refreshToken), refresh(native.refreshToken)]);
    assert.deepEqual(race.map(result => result.status).sort(), [200, 401]);
    assert.equal(race.find(result => result.status === 401)!.body.error.code, 'REFRESH_REUSED');
    const rotated = race.find(result => result.status === 200)!.body.data;
    assert.notEqual(rotated.refreshToken, native.refreshToken);
    assert.equal(rotated.expiresAt, native.expiresAt);
    await app.post(root + '/auth/session/end').send({ token: native.refreshToken }).expect(401);
    const competingEnd = await Promise.all([
      refresh(rotated.refreshToken),
      app.post(root + '/auth/session/end').set(auth(rotated.token)).send({ token: rotated.refreshToken }).expect(200)
    ]);
    if (competingEnd[0].status === 200) await refresh(competingEnd[0].body.data.refreshToken).expect(401);
    else assert.equal(competingEnd[0].status, 401);
    await refresh(rotated.refreshToken).expect(401);

    const origin = `http://127.0.0.1:${process.env.RESQ_CITIZEN_PORT ?? 3003}`;
    const payload = { email: resetEmail, password: winningPassword, surface: 'citizen', sessionTransport: 'WEB' };
    await app.post(root + '/auth/login').set('Origin', origin).send(payload).expect(403);
    const webPost = (path: string) => app.post(root + '/auth/' + path)
      .set('Origin', origin).set('X-ResQ-Session', 'web');
    const web = await webPost('login').send(payload).expect(200);
    assert.equal(web.body.data.refreshToken, undefined);
    const cookie = (web.headers['set-cookie'] as unknown as string[])[0];
    assert.match(cookie, /^__Host-resq_refresh=/);
    for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) assert.ok(cookie.includes(flag));
    const pair = cookie.split(';')[0];
    await app.post(root + '/auth/refresh').set('Origin', 'https://untrusted.invalid')
      .set('X-ResQ-Session', 'web').set('Cookie', pair).send({}).expect(403);
    await refresh(pair.split('=')[1]).expect(401);
    await webPost('refresh').set('Cookie', pair).set('X-ResQ-Session-Id', randomUUID()).send({}).expect(401);
    const webRotated = await webPost('refresh').set('Cookie', pair).send({}).expect(200);
    assert.equal(webRotated.body.data.refreshToken, undefined);
    await prisma.authSession.update({ where: { id: web.body.data.sessionId }, data: { expiresAt: new Date(0) } });
    await webPost('refresh').set('Cookie', (webRotated.headers['set-cookie'] as unknown as string[])[0].split(';')[0])
      .send({}).expect(401);

    const loginNative = async () => (await app.post(root + '/auth/login').send({
      email: resetEmail, password: winningPassword, surface: 'citizen'
    }).expect(200)).body.data;
    const first = await loginNative();
    const secondSession = await loginNative();
    const third = await loginNative();
    await refresh(first.refreshToken).expect(401);
    await post('/auth/sessions/' + secondSession.sessionId + '/revoke', third.token, {}).expect(200);
    await refresh(secondSession.refreshToken).expect(401);
    const resetForRevocation = await requestPasswordReset(prisma, resetEmail);
    assert.ok(resetForRevocation);
    assert.equal(await resetCitizenPassword(prisma, resetForRevocation.token, 'Replacement test password value'), true);
    await refresh(third.refreshToken).expect(401);

    const beforeDisabledSession = (await app.post(root + '/auth/login').send({
      email: resetEmail, password: 'Replacement test password value', surface: 'citizen'
    }).expect(200)).body.data;
    await prisma.citizenPasswordRecovery.update({ where: { userId: resetUser.id }, data: { requests: [] } });
    const beforeDeactivation = await requestPasswordReset(prisma, resetEmail);
    assert.ok(beforeDeactivation);
    await prisma.user.update({ where: { id: resetUser.id }, data: { isActive: false, accountLifecycleState: 'ADMIN_DEACTIVATED' } });
    await refresh(beforeDisabledSession.refreshToken).expect(401);
    assert.equal(await resetCitizenPassword(prisma, beforeDeactivation.token, 'Fresh test password value'), false);
    assert.equal(await requestPasswordReset(prisma, resetEmail), null);
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: resetUser.id } })).accountLifecycleState, 'ADMIN_DEACTIVATED');
  } finally {
    await Promise.allSettled(issued.map(token => post('/auth/logout', token, {})));
    await Promise.all([prisma.$disconnect(), new Promise<void>(resolve => http.close(() => resolve()))]);
  }
});

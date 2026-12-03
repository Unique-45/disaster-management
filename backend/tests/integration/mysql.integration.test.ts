import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { getPrismaClient, disconnectDatabase } from '../../src/db/client.js';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

test('MySQL Integration: authenticated report and sync on a private fixture', {
  skip: process.env.RUN_REPORT_SYNC_MYSQL !== 'true'
}, async (t) => {
  const url = new URL(process.env.DATABASE_URL!);
  const socket = url.searchParams.get('socket') ?? '';
  assert.match(socket, /^\/tmp\/resq-faculty\.[A-Za-z0-9]+\/mysql\.sock$/);
  assert.equal(url.hostname, 'localhost');
  assert.equal(url.pathname, '/resq_faculty_demo');
  assert.equal(process.env.RESQ_LOCAL_DEMO, 'true');
  const prisma = getPrismaClient();
  t.after(disconnectDatabase);
  const [server] = await prisma.$queryRaw<Array<{ dataDir: string; offline: bigint; dbName: string }>>`
    SELECT @@datadir AS dataDir, @@skip_networking AS offline, DATABASE() AS dbName`;
  assert.equal(Number(server.offline), 1);
  assert.equal(server.dbName, 'resq_faculty_demo');
  assert.equal(await realpath(server.dataDir), await realpath(join(dirname(socket), 'data')));
  const passwords = JSON.parse(await readFile(join(dirname(socket), 'accounts.json'), 'utf8'));
  const app = createApp({ prismaClient: prisma });
  async function signIn(account: string) {
    const result = await request(app).post('/api/v1/auth/login').send({
      email: account + '@resq-demo.invalid', password: passwords[account], surface: 'citizen'
    }).expect(200);
    return 'Bearer ' + result.body.data.token;
  }

  const citizen = await signIn('citizen');
  const other = await signIn('helper');
  const testSubmissionId = randomUUID();
  const testReportId = randomUUID();
  // A. Incident Creation against actual MySQL
  const createPayload = {
    id: testReportId,
    clientSubmissionId: testSubmissionId,
    incidentType: 'FLOOD',
    description: 'Live MySQL integration test flood report',
    latitude: 28.6139,
    longitude: 77.2090,
    severity: 'HIGH',
    createdAt: new Date().toISOString()
  };

  const createRes = await request(app)
    .post('/api/reports').set('Authorization', citizen)
    .send(createPayload);

  assert.equal(createRes.status, 201);
  assert.equal(createRes.body.success, true);
  assert.equal(createRes.body.data.reportId, testReportId);
  assert.equal(createRes.body.data.status, 'RECEIVED');
  assert.equal(createRes.body.data.duplicate, false);

  // Verify record actually exists in MySQL table
  const dbRecord = await prisma.incidentReport.findUnique({
    where: { id: testReportId }
  });
  assert.ok(dbRecord, 'Incident record must exist in MySQL incident_reports table');
  assert.equal(dbRecord.clientSubmissionId, testSubmissionId);

  // Verify initial RECEIVED status history exists in MySQL table
  const dbHistory = await prisma.incidentStatusHistory.findFirst({
    where: { incidentId: testReportId }
  });
  assert.ok(dbHistory, 'Initial status history must exist in MySQL incident_status_history table');
  assert.equal(dbHistory.newStatus, 'RECEIVED');

  // B. Incident Retrieval from actual MySQL
  const getRes = await request(app).get(`/api/reports/${testReportId}`).set('Authorization', citizen);
  assert.equal(getRes.status, 200);
  assert.equal(getRes.body.success, true);
  assert.equal(getRes.body.data.id, testReportId);
  assert.equal(getRes.body.data.description, createPayload.description);

  await t.test('standard photograph has an independent owner-scoped and idempotent receipt', async () => {
    const photoPath = `/api/v1/emergencies/${testReportId}/photo`;
    const bytes = await sharp({ create: { width: 16, height: 16, channels: 3, background: '#147abb' } }).png().toBuffer();
    const imageBase64 = bytes.toString('base64');
    await request(app).post(photoPath).set('Authorization', other).send({ imageBase64 }).expect(404);
    await request(app).post(photoPath).set('Authorization', citizen).send({ imageBase64: 'AAAA' }).expect(400);
    assert.equal(await prisma.incidentPhoto.count({ where: { incidentId: testReportId } }), 0);
    assert.equal(await prisma.incidentReport.count({ where: { id: testReportId } }), 1);
    const upload = () => request(app).post(photoPath).set('Authorization', citizen).send({ imageBase64 });
    const results = await Promise.all([upload(), upload()]);
    assert.deepEqual(results.map(result => result.status).sort(), [200, 201]);
    assert.equal(results[0].body.data.receivedAt, results[1].body.data.receivedAt);
    const saved = await prisma.incidentPhoto.findUniqueOrThrow({ where: { incidentId: testReportId } });
    assert.equal(results[0].body.data.sourceSha256, saved.sourceSha256);
    const different = (await sharp(bytes).negate().png().toBuffer()).toString('base64');
    await request(app).post(photoPath).set('Authorization', citizen).send({ imageBase64: different }).expect(409);
    await request(app).get(photoPath).set('Authorization', other).expect(404);
    const read = await request(app).get(photoPath).set('Authorization', citizen).expect('Cache-Control', 'no-store').expect(200);
    assert.equal((await sharp(Buffer.from(read.body.data.jpegBase64, 'base64')).metadata()).format, 'jpeg');
    assert.notEqual(Buffer.from(saved.sealedJpeg).toString('utf8'), read.body.data.jpegBase64);
    const report = await request(app).get(`/api/reports/${testReportId}`).set('Authorization', citizen).expect(200);
    assert.equal(report.body.data.hasPhoto, true);
    assert.equal(report.body.data.status, 'RECEIVED');
  });

  // C. Idempotency against actual MySQL
  const retryRes = await request(app)
    .post('/api/reports').set('Authorization', citizen)
    .send(createPayload);

  assert.equal(retryRes.status, 200);
  assert.equal(retryRes.body.success, true);
  assert.equal(retryRes.body.data.duplicate, true);
  assert.equal(retryRes.body.data.reportId, testReportId);

  // Count records in DB to guarantee exactly 1 row
  const count = await prisma.incidentReport.count({
    where: { clientSubmissionId: testSubmissionId }
  });
  assert.equal(count, 1, 'Database must contain exactly 1 row for this clientSubmissionId');

  // D. Conflict Detection against actual MySQL
  const conflictPayload = {
    id: testReportId,
    clientSubmissionId: testSubmissionId,
    incidentType: 'EARTHQUAKE', // Materially conflicting type
    description: 'Conflicting description',
    latitude: 28.6139,
    longitude: 77.2090,
    severity: 'HIGH',
    createdAt: new Date().toISOString()
  };

  const conflictRes = await request(app)
    .post('/api/reports').set('Authorization', citizen)
    .send(conflictPayload);

  assert.equal(conflictRes.status, 409);
  assert.equal(conflictRes.body.success, false);
  assert.equal(conflictRes.body.error.code, 'CONFLICT');

  // Verify DB was not overwritten
  const unchanged = await prisma.incidentReport.findUnique({
    where: { id: testReportId }
  });
  assert.equal(unchanged?.incidentType, 'FLOOD', 'Database record must remain FLOOD and not overwritten');

  // E. Listing and Pagination against actual MySQL
  const listRes = await request(app).get('/api/reports?limit=5').set('Authorization', citizen);
  assert.equal(listRes.status, 200);
  assert.ok(Array.isArray(listRes.body.data.items));

  // F. Privacy check
  await request(app).get(`/api/reports/${testReportId}`).set('Authorization', other).expect(404);
  await request(app).get(`/api/reports/${testReportId}`).expect(401);

  // G. Batch Sync against actual MySQL
  const syncReportId = randomUUID();
  const syncRes = await request(app)
    .post('/api/sync/reports')
    .set('Authorization', citizen)
    .send({
      reports: [
        {
          id: syncReportId,
          incidentType: 'ROAD_BLOCKAGE',
          description: 'Live MySQL integration batch sync report',
          latitude: 28.6140,
          longitude: 77.2100,
          severity: 'MEDIUM',
          createdAt: new Date().toISOString()
        }
      ]
    });

  assert.equal(syncRes.status, 200);
  assert.equal(syncRes.body.success, true);
  assert.equal(syncRes.body.data.synced, 1);
  assert.equal(syncRes.body.data.items[0].syncStatus, 'SYNCED');
  assert.equal(syncRes.body.data.items[0].reportId, syncReportId);

  // Verify sync record exists in MySQL
  const syncedDbRecord = await prisma.incidentReport.findUnique({
    where: { id: syncReportId }
  });
  assert.ok(syncedDbRecord, 'Synced report must exist in MySQL incident_reports table');

  // No authorized alert adapter is configured in this fixture.
  await request(app).get('/api/weather/alerts').expect(503);
});

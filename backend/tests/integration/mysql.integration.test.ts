import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { checkDatabaseConnection, getPrismaClient, disconnectDatabase } from '../../src/db/client.js';
import { generateToken } from '../../src/utils/token.js';
import { UserRole } from '@prisma/client';

test('MySQL Integration: Full lifecycle verification against actual database', async (t) => {
  const isConnected = await checkDatabaseConnection();

  if (!isConnected) {
    t.skip('Skipping live MySQL integration test: Database is not reachable with current environment configuration.');
    return;
  }

  const prisma = getPrismaClient();
  const app = createApp();

  const testSubmissionId = `integ-sub-${Date.now()}`;
  const testReportId = `90000000-0000-0000-0000-${String(Date.now()).slice(-12)}`;

  try {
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
      .post('/api/reports')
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
    const getRes = await request(app).get(`/api/reports/${testReportId}`);
    assert.equal(getRes.status, 200);
    assert.equal(getRes.body.success, true);
    assert.equal(getRes.body.data.id, testReportId);
    assert.equal(getRes.body.data.description, createPayload.description);

    // C. Idempotency against actual MySQL
    const retryRes = await request(app)
      .post('/api/reports')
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
      .post('/api/reports')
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
    const listRes = await request(app).get('/api/reports?limit=5');
    assert.equal(listRes.status, 200);
    assert.ok(Array.isArray(listRes.body.data.items));

    // F. Privacy check
    const citizenToken = generateToken({
      id: '00000000-0000-0000-0000-000000000004',
      role: UserRole.CITIZEN
    });
    const privacyRes = await request(app)
      .get(`/api/reports/${testReportId}`)
      .set('Authorization', `Bearer ${citizenToken}`);
    assert.equal(privacyRes.body.data.reporter, null, 'Reporter personal info must be null for unprivileged caller');

    // G. Batch Sync against actual MySQL
    const syncReportId = `90000000-0000-0000-0000-${String(Date.now() + 1).slice(-12)}`;
    const syncRes = await request(app)
      .post('/api/sync/reports')
      .set('Authorization', `Bearer ${citizenToken}`)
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

    // Cleanup sync record
    await prisma.incidentStatusHistory.deleteMany({ where: { incidentId: syncReportId } }).catch(() => {});
    await prisma.incidentReport.deleteMany({ where: { id: syncReportId } }).catch(() => {});

    // H. Weather Alerts against actual MySQL
    const weatherAlertSourceId = `integ-weather-${Date.now()}`;
    await prisma.weatherAlert.upsert({
      where: {
        source_sourceAlertId: {
          source: 'IMD',
          sourceAlertId: weatherAlertSourceId
        }
      },
      create: {
        source: 'IMD',
        sourceAlertId: weatherAlertSourceId,
        alertType: 'CYCLONE',
        severity: 'CRITICAL',
        issuedAt: new Date(),
        validFrom: new Date(),
        expiresAt: new Date(Date.now() + 86400000),
        coverage: 'Coastal Region',
        status: 'ACTIVE'
      },
      update: {}
    });

    const weatherRes = await request(app).get('/api/weather/alerts');
    assert.equal(weatherRes.status, 200);
    assert.equal(weatherRes.body.success, true);
    assert.ok(Array.isArray(weatherRes.body.data.items));

    // Cleanup weather test alert
    await prisma.weatherAlert.deleteMany({ where: { sourceAlertId: weatherAlertSourceId } }).catch(() => {});

  } finally {
    // Non-destructive cleanup of only the synthetic test record created in this run
    await prisma.incidentStatusHistory.deleteMany({ where: { incidentId: testReportId } }).catch(() => {});
    await prisma.incidentReport.deleteMany({ where: { id: testReportId } }).catch(() => {});
    await disconnectDatabase();
  }
});

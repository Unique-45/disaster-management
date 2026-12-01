import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { IncidentStatus, VerificationStatus, IncidentType, SeverityLevel } from '@prisma/client';
import { createTestApp as createApp, reportFixture } from './helpers/sessions.js';
import { IncidentService } from '../src/services/incident.service.js';

function createMockPrisma() {
  const store: any[] = [];
  const historyStore: any[] = [];

  const mockPrisma: any = {
    $queryRaw: async () => [],
    incidentReport: {
      count: async () => 0,
      findUnique: async ({ where }: any) => {
        return store.find(r => r.clientSubmissionId === where.clientSubmissionId || r.id === where.id) || null;
      },
      findFirst: async ({ where }: any) => {
        if (where.OR) {
          return store.find(r => where.OR.some((cond: any) => cond.id === r.id || cond.clientSubmissionId === r.clientSubmissionId)) || null;
        }
        return store[0] || null;
      },
      findMany: async ({ where, take }: any) => {
        let results = [...store];
        if (where?.status) {
          results = results.filter(r => r.status === where.status);
        }
        if (where?.incidentType) {
          results = results.filter(r => r.incidentType === where.incidentType);
        }
        if (take) {
          results = results.slice(0, take);
        }
        return results;
      },
      create: async ({ data }: any) => {
        const item = {
          id: data.id || 'mock-generated-uuid',
          clientSubmissionId: data.clientSubmissionId,
          reporterId: data.reporterId || null,
          incidentType: data.incidentType,
          description: data.description,
          latitude: data.latitude,
          longitude: data.longitude,
          locationAccuracyMeters: data.locationAccuracyMeters ?? null,
          severity: data.severity || SeverityLevel.UNKNOWN,
          status: data.status || IncidentStatus.RECEIVED,
          verificationStatus: data.verificationStatus || VerificationStatus.UNVERIFIED,
          createdAt: data.createdAt,
          receivedAt: new Date(),
          updatedAt: new Date(),
          locationCapturedAt: data.locationCapturedAt || null,
          locationSource: data.locationSource || null,
          photoReference: data.photoReference || null
        };
        store.push(item);
        return item;
      }
    },
    incidentStatusHistory: {
      create: async ({ data }: any) => {
        const hist = { id: 'hist-uuid', ...data, createdAt: new Date() };
        historyStore.push(hist);
        return hist;
      }
    },
    $transaction: async (fn: any) => {
      return fn(mockPrisma);
    }
  };

  return { mockPrisma, store, historyStore };
}

test('Incident API: Successfully creates new report (POST /api/reports)', async () => {
  const { mockPrisma } = createMockPrisma();
  const service = new IncidentService(mockPrisma);
  const app = createApp({ incidentService: service });

  const payload = {
    id: '11111111-1111-1111-1111-111111111111',
    incidentType: 'FLOOD',
    description: 'River water overflowing on road',
    latitude: 28.6139,
    longitude: 77.209,
    severity: 'HIGH',
    createdAt: '2026-10-31T10:00:00Z',
    locationSource: 'GPS'
  };

  const response = await request(app)
    .post('/api/reports').set('Authorization', `Bearer ${reportFixture}`)
    .send(payload);

  assert.equal(response.status, 201);
  assert.equal(response.body.success, true);
  assert.equal(response.body.data.reportId, payload.id);
  assert.equal(response.body.data.status, 'RECEIVED');
  assert.equal(response.body.data.duplicate, false);
  assert.ok(response.body.data.receivedAt);
  assert.ok(response.body.requestId);
});

test('Incident API: Idempotent duplicate retry with identical ID returns 200 with duplicate: true', async () => {
  const { mockPrisma } = createMockPrisma();
  const service = new IncidentService(mockPrisma);
  const app = createApp({ incidentService: service });

  const payload = {
    id: '22222222-2222-2222-2222-222222222222',
    incidentType: 'EARTHQUAKE',
    description: 'Ground tremors felt in area',
    latitude: 28.5,
    longitude: 77.1,
    severity: 'CRITICAL',
    createdAt: '2026-10-31T10:00:00Z'
  };

  // First request: creates report
  const first = await request(app).post('/api/reports').send(payload).set('Authorization', `Bearer ${reportFixture}`);
  assert.equal(first.status, 201);
  assert.equal(first.body.data.duplicate, false);

  // Second request: retry with exact same ID and content
  const second = await request(app).post('/api/reports').send(payload).set('Authorization', `Bearer ${reportFixture}`);
  assert.equal(second.status, 200);
  assert.equal(second.body.success, true);
  assert.equal(second.body.data.reportId, payload.id);
  assert.equal(second.body.data.duplicate, true);
});

test('Incident API: Conflicting report with same ID but different data returns 409 CONFLICT', async () => {
  const { mockPrisma } = createMockPrisma();
  const service = new IncidentService(mockPrisma);
  const app = createApp({ incidentService: service });

  const originalPayload = {
    id: '33333333-3333-3333-3333-333333333333',
    incidentType: 'FIRE',
    description: 'Factory fire',
    latitude: 28.7,
    longitude: 77.3,
    severity: 'HIGH',
    createdAt: '2026-10-31T10:00:00Z'
  };

  const conflictingPayload = {
    id: '33333333-3333-3333-3333-333333333333',
    incidentType: 'FLOOD', // Different type!
    description: 'Water surge',
    latitude: 28.7,
    longitude: 77.3,
    severity: 'HIGH',
    createdAt: '2026-10-31T10:00:00Z'
  };

  await request(app).post('/api/reports').send(originalPayload).set('Authorization', `Bearer ${reportFixture}`);
  const conflictRes = await request(app).post('/api/reports').send(conflictingPayload).set('Authorization', `Bearer ${reportFixture}`);

  assert.equal(conflictRes.status, 409);
  assert.equal(conflictRes.body.success, false);
  assert.equal(conflictRes.body.error.code, 'CONFLICT');
  assert.match(conflictRes.body.error.message, /Submission ID conflict/);
});

test('Incident API: Retrieve incident by ID (GET /api/reports/:id)', async () => {
  const { mockPrisma } = createMockPrisma();
  const service = new IncidentService(mockPrisma);
  const app = createApp({ incidentService: service });

  const payload = {
    id: '44444444-4444-4444-4444-444444444444',
    incidentType: 'ROAD_BLOCKAGE',
    description: 'Bridge collapsed',
    latitude: 28.62,
    longitude: 77.22,
    severity: 'HIGH',
    createdAt: '2026-10-31T10:00:00Z'
  };

  await request(app).post('/api/reports').send(payload).set('Authorization', `Bearer ${reportFixture}`);

  const getRes = await request(app).get(`/api/reports/${payload.id}`).set('Authorization', `Bearer ${reportFixture}`);
  assert.equal(getRes.status, 200);
  assert.equal(getRes.body.success, true);
  assert.equal(getRes.body.data.id, payload.id);
  assert.equal(getRes.body.data.incidentType, 'ROAD_BLOCKAGE');
  assert.equal(getRes.body.data.status, 'RECEIVED');
});

test('Incident API: Retrieve non-existent incident returns 404 NOT_FOUND', async () => {
  const { mockPrisma } = createMockPrisma();
  const service = new IncidentService(mockPrisma);
  const app = createApp({ incidentService: service });

  const getRes = await request(app).get('/api/reports/non-existent-id-000').set('Authorization', `Bearer ${reportFixture}`);
  assert.equal(getRes.status, 404);
  assert.equal(getRes.body.success, false);
  assert.equal(getRes.body.error.code, 'NOT_FOUND');
});

test('Incident API: List incidents (GET /api/reports) with pagination envelope', async () => {
  const { mockPrisma } = createMockPrisma();
  const service = new IncidentService(mockPrisma);
  const app = createApp({ incidentService: service });

  await request(app).post('/api/reports').set('Authorization', `Bearer ${reportFixture}`).send({
    id: '55555555-5555-5555-5555-555555555551',
    incidentType: 'MEDICAL',
    description: 'Medical emergency',
    latitude: 28.6,
    longitude: 77.2,
    createdAt: '2026-10-31T10:00:00Z'
  });

  const listRes = await request(app).get('/api/reports?limit=10').set('Authorization', `Bearer ${reportFixture}`);
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.success, true);
  assert.ok(Array.isArray(listRes.body.data.items));
  assert.equal(listRes.body.data.items.length, 1);
  assert.equal(listRes.body.data.nextCursor, null);
});

test('Incident API: /api/incidents alias route works identically to /api/reports', async () => {
  const { mockPrisma } = createMockPrisma();
  const service = new IncidentService(mockPrisma);
  const app = createApp({ incidentService: service });

  const payload = {
    id: '66666666-6666-6666-6666-666666666666',
    incidentType: 'LANDSLIDE',
    description: 'Rocks on highway',
    latitude: 28.65,
    longitude: 77.25,
    createdAt: '2026-10-31T10:00:00Z'
  };

  const createRes = await request(app).post('/api/incidents').send(payload).set('Authorization', `Bearer ${reportFixture}`);
  assert.equal(createRes.status, 201);
  assert.equal(createRes.body.data.reportId, payload.id);

  const getRes = await request(app).get(`/api/incidents/${payload.id}`).set('Authorization', `Bearer ${reportFixture}`);
  assert.equal(getRes.status, 200);
  assert.equal(getRes.body.data.incidentType, 'LANDSLIDE');
});

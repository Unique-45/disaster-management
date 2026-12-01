import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { IncidentStatus, VerificationStatus, IncidentType, SeverityLevel, UserRole } from '@prisma/client';
import { createTestApp as createApp } from './helpers/sessions.js';
import { IncidentService } from '../src/services/incident.service.js';
import { SyncService } from '../src/services/sync.service.js';
import { sessionToken as generateToken } from './helpers/sessions.js';

function createMockSyncPrisma() {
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
      update: async ({ where, data }: any) => {
        const item = store.find(r => r.id === where.id);
        if (!item) return null;
        if (data.status) item.status = data.status;
        if (data.verificationStatus) item.verificationStatus = data.verificationStatus;
        item.updatedAt = new Date();
        return item;
      },
      create: async ({ data }: any) => {
        // Enforce unique constraint simulation on clientSubmissionId
        const existing = store.find(r => r.clientSubmissionId === data.clientSubmissionId);
        if (existing) {
          const p2002Err: any = new Error('Unique constraint failed on clientSubmissionId');
          p2002Err.code = 'P2002';
          p2002Err.name = 'PrismaClientKnownRequestError';
          throw p2002Err;
        }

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
        const hist = { id: `hist-${historyStore.length + 1}`, ...data, createdAt: new Date() };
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

const citizenUser = {
  id: '00000000-0000-0000-0000-000000000001',
  role: UserRole.CITIZEN,
  displayName: 'Citizen Jane'
};

const operatorUser = {
  id: '00000000-0000-0000-0000-000000000002',
  role: UserRole.OPERATOR,
  displayName: 'Operator John'
};

const citizenToken = generateToken(citizenUser);
const operatorToken = generateToken(operatorUser);

// 1. Successful batch synchronization
test('Sync: 1. Successful batch synchronization', async () => {
  const { mockPrisma, store } = createMockSyncPrisma();
  const incidentService = new IncidentService(mockPrisma);
  const syncService = new SyncService(incidentService, mockPrisma);
  const app = createApp({ syncService, incidentService, prismaClient: mockPrisma });

  const batch = {
    reports: [
      {
        id: '20000000-0000-0000-0000-000000000001',
        incidentType: 'FLOOD',
        description: 'First offline report - Water rising rapidly',
        latitude: 28.6139,
        longitude: 77.209,
        severity: 'HIGH',
        createdAt: '2026-10-31T09:00:00Z'
      },
      {
        id: '20000000-0000-0000-0000-000000000002',
        incidentType: 'ROAD_BLOCKAGE',
        description: 'Second offline report - Tree fallen on road',
        latitude: 28.615,
        longitude: 77.21,
        severity: 'MEDIUM',
        createdAt: '2026-10-31T09:15:00Z'
      }
    ]
  };

  const res = await request(app)
    .post('/api/sync/reports')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send(batch);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.processed, 2);
  assert.equal(res.body.data.synced, 2);
  assert.equal(res.body.data.failed, 0);
  assert.equal(res.body.data.items.length, 2);
  assert.equal(res.body.data.items[0].syncStatus, 'SYNCED');
  assert.equal(res.body.data.items[0].duplicate, false);
  assert.equal(res.body.data.items[0].reportId, batch.reports[0].id);
  assert.equal(res.body.data.items[1].syncStatus, 'SYNCED');
  assert.equal(res.body.data.items[1].reportId, batch.reports[1].id);
  assert.equal(store.length, 2);
});

// 2. Empty batch
test('Sync: 2. Empty batch returns 200 with 0 processed items', async () => {
  const { mockPrisma } = createMockSyncPrisma();
  const incidentService = new IncidentService(mockPrisma);
  const syncService = new SyncService(incidentService, mockPrisma);
  const app = createApp({ syncService, incidentService });

  const res = await request(app)
    .post('/api/sync/reports')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({ reports: [] });

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.processed, 0);
  assert.equal(res.body.data.synced, 0);
  assert.equal(res.body.data.failed, 0);
  assert.deepEqual(res.body.data.items, []);
});

// 3. Invalid batch structure
test('Sync: 3. Invalid batch structure rejected with 400 VALIDATION_ERROR', async () => {
  const { mockPrisma } = createMockSyncPrisma();
  const incidentService = new IncidentService(mockPrisma);
  const syncService = new SyncService(incidentService, mockPrisma);
  const app = createApp({ syncService, incidentService });

  // reports is not an array
  const res1 = await request(app)
    .post('/api/sync/reports')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({ reports: 'not-an-array' });

  assert.equal(res1.status, 400);
  assert.equal(res1.body.success, false);
  assert.equal(res1.body.error.code, 'VALIDATION_ERROR');

  // reports exceeds batch limit of 50
  const oversizedBatch = {
    reports: Array.from({ length: 51 }, (_, i) => ({
      id: `20000000-0000-0000-0000-${String(i).padStart(12, '0')}`,
      incidentType: 'FLOOD',
      description: `Report ${i}`,
      latitude: 28.0,
      longitude: 77.0,
      createdAt: '2026-10-31T10:00:00Z'
    }))
  };

  const res2 = await request(app)
    .post('/api/sync/reports')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send(oversizedBatch);

  assert.equal(res2.status, 400);
  assert.equal(res2.body.error.code, 'VALIDATION_ERROR');
});

// 4. Invalid individual report (partial failure policy)
test('Sync: 4. Invalid individual report follows partial-failure policy', async () => {
  const { mockPrisma, store } = createMockSyncPrisma();
  const incidentService = new IncidentService(mockPrisma);
  const syncService = new SyncService(incidentService, mockPrisma);
  const app = createApp({ syncService, incidentService });

  const batch = {
    reports: [
      {
        id: '20000000-0000-0000-0000-000000000003',
        incidentType: 'FLOOD',
        description: 'Valid report in mixed batch',
        latitude: 28.6,
        longitude: 77.2,
        createdAt: '2026-10-31T09:00:00Z'
      },
      {
        id: '20000000-0000-0000-0000-000000000004',
        incidentType: 'FLOOD',
        description: '', // Missing description (invalid)
        latitude: 28.6,
        longitude: 77.2,
        createdAt: '2026-10-31T09:00:00Z'
      }
    ]
  };

  const res = await request(app)
    .post('/api/sync/reports')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send(batch);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.processed, 2);
  assert.equal(res.body.data.synced, 1);
  assert.equal(res.body.data.failed, 1);

  // Valid item succeeded
  assert.equal(res.body.data.items[0].syncStatus, 'SYNCED');
  assert.equal(res.body.data.items[0].reportId, batch.reports[0].id);

  // Invalid item rejected with error details
  assert.equal(res.body.data.items[1].syncStatus, 'REJECTED');
  assert.equal(res.body.data.items[1].reportId, null);
  assert.ok(res.body.data.items[1].error);

  // Only the valid report was saved in the database
  assert.equal(store.length, 1);
});

// 5. Duplicate retry
test('Sync: 5. Duplicate retry returns duplicate: true and creates no extra rows', async () => {
  const { mockPrisma, store } = createMockSyncPrisma();
  const incidentService = new IncidentService(mockPrisma);
  const syncService = new SyncService(incidentService, mockPrisma);
  const app = createApp({ syncService, incidentService });

  const batch = {
    reports: [
      {
        id: '20000000-0000-0000-0000-000000000005',
        incidentType: 'FIRE',
        description: 'Fire spotted in forest',
        latitude: 28.65,
        longitude: 77.25,
        createdAt: '2026-10-31T10:00:00Z'
      }
    ]
  };

  // First sync
  const res1 = await request(app)
    .post('/api/sync/reports')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send(batch);

  assert.equal(res1.body.data.items[0].duplicate, false);
  assert.equal(store.length, 1);

  // Second sync (identical retry)
  const res2 = await request(app)
    .post('/api/sync/reports')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send(batch);

  assert.equal(res2.status, 200);
  assert.equal(res2.body.data.synced, 1);
  assert.equal(res2.body.data.items[0].syncStatus, 'SYNCED');
  assert.equal(res2.body.data.items[0].duplicate, true);
  assert.equal(res2.body.data.items[0].reportId, batch.reports[0].id);
  assert.equal(store.length, 1, 'No duplicate record created in database');
});

// 6. Partial retry
test('Sync: 6. Partial retry of previously submitted batch', async () => {
  const { mockPrisma, store } = createMockSyncPrisma();
  const incidentService = new IncidentService(mockPrisma);
  const syncService = new SyncService(incidentService, mockPrisma);
  const app = createApp({ syncService, incidentService });

  const itemA = {
    id: '20000000-0000-0000-0000-000000000006',
    incidentType: 'FIRE',
    description: 'Item A',
    latitude: 28.6,
    longitude: 77.2,
    createdAt: '2026-10-31T10:00:00Z'
  };

  const itemB = {
    id: '20000000-0000-0000-0000-000000000007',
    incidentType: 'FLOOD',
    description: 'Item B',
    latitude: 28.62,
    longitude: 77.22,
    createdAt: '2026-10-31T10:05:00Z'
  };

  // Upload item A first
  await request(app)
    .post('/api/sync/reports')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({ reports: [itemA] });

  assert.equal(store.length, 1);

  // Upload batch containing item A (retry) and item B (new)
  const res = await request(app)
    .post('/api/sync/reports')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({ reports: [itemA, itemB] });

  assert.equal(res.status, 200);
  assert.equal(res.body.data.processed, 2);
  assert.equal(res.body.data.synced, 2);
  assert.equal(res.body.data.items[0].duplicate, true);
  assert.equal(res.body.data.items[1].duplicate, false);
  assert.equal(store.length, 2, 'Total store count is 2 (no duplicate for item A)');
});

// 7. Duplicate IDs within a batch
test('Sync: 7. Duplicate IDs inside the same batch handled safely', async () => {
  const { mockPrisma, store } = createMockSyncPrisma();
  const incidentService = new IncidentService(mockPrisma);
  const syncService = new SyncService(incidentService, mockPrisma);
  const app = createApp({ syncService, incidentService });

  const item = {
    id: '20000000-0000-0000-0000-000000000008',
    incidentType: 'MEDICAL',
    description: 'Patient needs ambulance',
    latitude: 28.6,
    longitude: 77.2,
    createdAt: '2026-10-31T10:00:00Z'
  };

  // Batch contains duplicate of the same item
  const res = await request(app)
    .post('/api/sync/reports')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({ reports: [item, item] });

  assert.equal(res.status, 200);
  assert.equal(res.body.data.processed, 2);
  assert.equal(res.body.data.synced, 2);
  assert.equal(res.body.data.items[0].duplicate, false);
  assert.equal(res.body.data.items[1].duplicate, true);
  assert.equal(res.body.data.items[0].reportId, item.id);
  assert.equal(res.body.data.items[1].reportId, item.id);
  assert.equal(store.length, 1, 'Only one record created for duplicate within batch');
});

// 8. Conflicting submission IDs
test('Sync: 8. Conflicting submission IDs detected and reported as CONFLICT', async () => {
  const { mockPrisma, store } = createMockSyncPrisma();
  const incidentService = new IncidentService(mockPrisma);
  const syncService = new SyncService(incidentService, mockPrisma);
  const app = createApp({ syncService, incidentService });

  const id = '20000000-0000-0000-0000-000000000009';

  // First submission: FLOOD
  await request(app)
    .post('/api/sync/reports')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      reports: [
        {
          id,
          incidentType: 'FLOOD',
          description: 'Original flood description',
          latitude: 28.6,
          longitude: 77.2,
          createdAt: '2026-10-31T10:00:00Z'
        }
      ]
    });

  // Second submission: FIRE (material parameter conflict)
  const res = await request(app)
    .post('/api/sync/reports')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      reports: [
        {
          id,
          incidentType: 'FIRE',
          description: 'Conflicting fire description',
          latitude: 28.6,
          longitude: 77.2,
          createdAt: '2026-10-31T10:00:00Z'
        }
      ]
    });

  assert.equal(res.status, 200);
  assert.equal(res.body.data.synced, 0);
  assert.equal(res.body.data.failed, 1);
  assert.equal(res.body.data.items[0].syncStatus, 'CONFLICT');
  assert.match(res.body.data.items[0].error, /conflict/i);
  assert.equal(store[0].incidentType, 'FLOOD', 'Original incident was not overwritten');
});

// 9. Concurrent duplicate submissions
test('Sync: 9. Concurrent duplicate submissions handled safely without duplicate rows', async () => {
  const { mockPrisma, store } = createMockSyncPrisma();
  const incidentService = new IncidentService(mockPrisma);
  const syncService = new SyncService(incidentService, mockPrisma);
  const app = createApp({ syncService, incidentService });

  const payload = {
    reports: [
      {
        id: '20000000-0000-0000-0000-000000000010',
        incidentType: 'LANDSLIDE',
        description: 'Road covered in mud',
        latitude: 28.6,
        longitude: 77.2,
        createdAt: '2026-10-31T10:00:00Z'
      }
    ]
  };

  // Run two requests concurrently
  const [res1, res2] = await Promise.all([
    request(app).post('/api/sync/reports').set('Authorization', `Bearer ${citizenToken}`).send(payload),
    request(app).post('/api/sync/reports').set('Authorization', `Bearer ${citizenToken}`).send(payload)
  ]);

  assert.equal(res1.status, 200);
  assert.equal(res2.status, 200);
  assert.equal(store.length, 1, 'Exactly one row created under concurrency');
  assert.equal(res1.body.data.items[0].reportId, payload.reports[0].id);
  assert.equal(res2.body.data.items[0].reportId, payload.reports[0].id);
});

// 10. Status reconciliation
test('Sync: 10. Status reconciliation enforces authority and RBAC', async () => {
  const { mockPrisma, store } = createMockSyncPrisma();
  const incidentService = new IncidentService(mockPrisma);
  const syncService = new SyncService(incidentService, mockPrisma);
  const app = createApp({ syncService, incidentService });

  const incidentId = '20000000-0000-0000-0000-000000000011';

  // Seed incident in RECEIVED state
  store.push({
    id: incidentId,
    clientSubmissionId: incidentId,
    status: IncidentStatus.RECEIVED,
    verificationStatus: VerificationStatus.UNVERIFIED,
    incidentType: 'FLOOD',
    description: 'Initial',
    latitude: 28.6,
    longitude: 77.2,
    createdAt: new Date(),
    receivedAt: new Date(),
    updatedAt: new Date()
  });

  // Operator reconciles offline status transition to UNDER_REVIEW
  const opRes = await request(app)
    .post('/api/sync/reports')
    .set('Authorization', `Bearer ${operatorToken}`)
    .send({
      reports: [
        {
          id: incidentId,
          status: 'UNDER_REVIEW',
          reason: 'Operator reviewing offline notes'
        }
      ]
    });

  assert.equal(opRes.status, 200);
  assert.equal(opRes.body.data.items[0].syncStatus, 'SYNCED');
  assert.equal(opRes.body.data.items[0].status, 'UNDER_REVIEW');
  assert.equal(store[0].status, IncidentStatus.UNDER_REVIEW);

  // Stale/illegal transition from UNDER_REVIEW back to non-allowed state (or invalid transition)
  const invalidRes = await request(app)
    .post('/api/sync/reports')
    .set('Authorization', `Bearer ${operatorToken}`)
    .send({
      reports: [
        {
          id: incidentId,
          status: 'RESOLVED', // Invalid directly from UNDER_REVIEW
          reason: 'Illegal skip'
        }
      ]
    });

  assert.equal(invalidRes.status, 200);
  assert.equal(invalidRes.body.data.items[0].syncStatus, 'REJECTED');
  assert.match(invalidRes.body.data.items[0].error, /Invalid status transition/);
  assert.equal(store[0].status, IncidentStatus.UNDER_REVIEW, 'Server-owned status preserved');
});

// 11. Unauthorized sync request
test('Sync: 11. Unauthorized sync request returns 401 UNAUTHORIZED', async () => {
  const { mockPrisma } = createMockSyncPrisma();
  const incidentService = new IncidentService(mockPrisma);
  const syncService = new SyncService(incidentService, mockPrisma);
  const app = createApp({ syncService, incidentService });

  const res = await request(app)
    .post('/api/sync/reports')
    .send({ reports: [] });

  assert.equal(res.status, 401);
  assert.equal(res.body.success, false);
  assert.equal(res.body.error.code, 'UNAUTHORIZED');
});

// 12. Forbidden sync request
test('Sync: 12. Forbidden sync request returns 403 FORBIDDEN', async () => {
  const { mockPrisma } = createMockSyncPrisma();
  const incidentService = new IncidentService(mockPrisma);
  const syncService = new SyncService(incidentService, mockPrisma);
  const app = createApp({ syncService, incidentService });

  // Citizen attempting privileged status change in sync
  const res = await request(app)
    .post('/api/sync/reports')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      reports: [
        {
          id: '20000000-0000-0000-0000-000000000012',
          status: 'VERIFIED',
          reason: 'Citizen claiming verified'
        }
      ]
    });

  assert.equal(res.status, 403);
  assert.equal(res.body.success, false);
  assert.equal(res.body.error.code, 'FORBIDDEN');
});

// 13. Database failure handling
test('Sync: 13. Database failure on item handled gracefully', async () => {
  const { mockPrisma } = createMockSyncPrisma();

  // Create a mock incident service that throws an unhandled database error
  const failingService = {
    createReport: async () => {
      throw new Error('Database connection pool exhausted');
    },
    updateIncidentStatus: async () => {
      throw new Error('Database connection pool exhausted');
    }
  } as any;

  const syncService = new SyncService(failingService, mockPrisma);
  const app = createApp({ syncService });

  const res = await request(app)
    .post('/api/sync/reports')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      reports: [
        {
          id: '20000000-0000-0000-0000-000000000013',
          incidentType: 'FLOOD',
          description: 'Failing DB test',
          latitude: 28.6,
          longitude: 77.2,
          createdAt: '2026-10-31T10:00:00Z'
        }
      ]
    });

  assert.equal(res.status, 200);
  assert.equal(res.body.data.synced, 0);
  assert.equal(res.body.data.failed, 1);
  assert.equal(res.body.data.items[0].syncStatus, 'FAILED');
  assert.match(res.body.data.items[0].error, /Retry with the same submission ID/);
  assert.doesNotMatch(JSON.stringify(res.body), /connection pool/);
});

// 14. Correct response envelopes
test('Sync: 14. Response follows standard envelope format', async () => {
  const { mockPrisma } = createMockSyncPrisma();
  const incidentService = new IncidentService(mockPrisma);
  const syncService = new SyncService(incidentService, mockPrisma);
  const app = createApp({ syncService, incidentService });

  const res = await request(app)
    .post('/api/sync/reports')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({ reports: [] });

  assert.equal(res.body.success, true);
  assert.ok(res.body.data);
  assert.ok(res.body.requestId);
  assert.equal(typeof res.body.requestId, 'string');
});

// 15. Correct canonical incident IDs
test('Sync: 15. Returns canonical incident IDs matching server records', async () => {
  const { mockPrisma } = createMockSyncPrisma();
  const incidentService = new IncidentService(mockPrisma);
  const syncService = new SyncService(incidentService, mockPrisma);
  const app = createApp({ syncService, incidentService });

  const clientUUID = '20000000-0000-0000-0000-000000000015';

  const res = await request(app)
    .post('/api/sync/reports')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      reports: [
        {
          id: clientUUID,
          incidentType: 'OTHER',
          description: 'Canonical ID verification',
          latitude: 28.6,
          longitude: 77.2,
          createdAt: '2026-10-31T10:00:00Z'
        }
      ]
    });

  assert.equal(res.body.data.items[0].clientSubmissionId, clientUUID);
  assert.equal(res.body.data.items[0].reportId, clientUUID);
  assert.equal(res.body.data.items[0].status, 'RECEIVED');
});

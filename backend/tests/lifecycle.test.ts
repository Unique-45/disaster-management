import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { IncidentStatus, VerificationStatus, UserRole, Prisma } from '@prisma/client';
import { createTestApp as createApp } from './helpers/sessions.js';
import { IncidentService } from '../src/services/incident.service.js';
import { sessionToken as generateToken } from './helpers/sessions.js';

function createMockLifecyclePrisma() {
  const incidents = [
    {
      id: '10000000-0000-0000-0000-000000000001',
      clientSubmissionId: 'sub-rec-001',
      status: IncidentStatus.RECEIVED,
      verificationStatus: VerificationStatus.UNVERIFIED,
      incidentType: 'FLOOD',
      description: 'Test incident',
      latitude: 28.6,
      longitude: 77.2,
      createdAt: new Date('2026-10-31T10:00:00Z'),
      receivedAt: new Date('2026-10-31T10:00:05Z'),
      updatedAt: new Date('2026-10-31T10:00:05Z')
    },
    {
      id: '10000000-0000-0000-0000-000000000002',
      clientSubmissionId: 'sub-res-002',
      status: IncidentStatus.RESOLVED,
      verificationStatus: VerificationStatus.VERIFIED,
      incidentType: 'FIRE',
      description: 'Resolved incident',
      latitude: 28.6,
      longitude: 77.2,
      createdAt: new Date('2026-10-31T08:00:00Z'),
      receivedAt: new Date('2026-10-31T08:00:05Z'),
      updatedAt: new Date('2026-10-31T09:00:00Z')
    }
  ];

  const history: any[] = [
    {
      id: 'hist-001',
      incidentId: '10000000-0000-0000-0000-000000000001',
      previousStatus: null,
      newStatus: IncidentStatus.RECEIVED,
      changedByUserId: null,
      reason: 'Initial submission',
      requestId: 'req-init',
      createdAt: new Date('2026-10-31T10:00:05Z')
    }
  ];

  const mockPrisma: any = {
    incidentReport: {
      findFirst: async ({ where }: any) => {
        if (where.OR) {
          return incidents.find(i => where.OR.some((cond: any) => cond.id === i.id || cond.clientSubmissionId === i.clientSubmissionId)) || null;
        }
        return incidents.find(i => i.id === where.id) || null;
      },
      update: async ({ where, data }: any) => {
        const item = incidents.find(i => i.id === where.id);
        if (!item) throw new Error('Not found');
        Object.assign(item, data, { updatedAt: new Date() });
        return item;
      }
    },
    incidentStatusHistory: {
      create: async ({ data }: any) => {
        const h = { id: `hist-${Date.now()}`, ...data, createdAt: new Date() };
        history.push(h);
        return h;
      },
      findMany: async ({ where }: any) => {
        return history.filter(h => h.incidentId === where.incidentId);
      }
    },
    $transaction: async (fn: any) => fn(mockPrisma)
  };

  return { mockPrisma, incidents, history };
}

test('Lifecycle: Operator transitions RECEIVED -> UNDER_REVIEW (200 OK)', async () => {
  const { mockPrisma, history } = createMockLifecyclePrisma();
  const service = new IncidentService(mockPrisma);
  const app = createApp({ incidentService: service });

  const operatorToken = generateToken({
    id: '00000000-0000-0000-0000-000000000002',
    role: UserRole.OPERATOR,
    displayName: 'Operator Dan'
  });

  const response = await request(app)
    .patch('/api/reports/10000000-0000-0000-0000-000000000001/status')
    .set('Authorization', `Bearer ${operatorToken}`)
    .send({
      status: 'UNDER_REVIEW',
      reason: 'Operator assessing emergency severity'
    });

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.data.status, 'UNDER_REVIEW');
  assert.equal(response.body.data.previousStatus, 'RECEIVED');

  // Verify status history row was created
  const lastHistory = history[history.length - 1];
  assert.equal(lastHistory.newStatus, 'UNDER_REVIEW');
  assert.equal(lastHistory.previousStatus, 'RECEIVED');
  assert.equal(lastHistory.changedByUserId, '00000000-0000-0000-0000-000000000002');
});

test('Lifecycle: Citizen role is forbidden from updating incident status (403 FORBIDDEN)', async () => {
  const { mockPrisma } = createMockLifecyclePrisma();
  const service = new IncidentService(mockPrisma);
  const app = createApp({ incidentService: service });

  const citizenToken = generateToken({
    id: '00000000-0000-0000-0000-000000000003',
    role: UserRole.CITIZEN
  });

  const response = await request(app)
    .patch('/api/reports/10000000-0000-0000-0000-000000000001/status')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({ status: 'RESOLVED' });

  assert.equal(response.status, 403);
  assert.equal(response.body.success, false);
  assert.equal(response.body.error.code, 'FORBIDDEN');
});

test('Lifecycle: Unauthenticated status update returns 401 UNAUTHORIZED', async () => {
  const { mockPrisma } = createMockLifecyclePrisma();
  const service = new IncidentService(mockPrisma);
  const app = createApp({ incidentService: service });

  const response = await request(app)
    .patch('/api/reports/10000000-0000-0000-0000-000000000001/status')
    .send({ status: 'UNDER_REVIEW' });

  assert.equal(response.status, 401);
  assert.equal(response.body.success, false);
  assert.equal(response.body.error.code, 'UNAUTHORIZED');
});

test('Lifecycle: Illegal transition (RECEIVED -> RESOLVED) rejected with 400 VALIDATION_ERROR', async () => {
  const { mockPrisma } = createMockLifecyclePrisma();
  const service = new IncidentService(mockPrisma);
  const app = createApp({ incidentService: service });

  const operatorToken = generateToken({
    id: '00000000-0000-0000-0000-000000000002',
    role: UserRole.OPERATOR
  });

  const response = await request(app)
    .patch('/api/reports/10000000-0000-0000-0000-000000000001/status')
    .set('Authorization', `Bearer ${operatorToken}`)
    .send({ status: 'RESOLVED' });

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
  assert.match(response.body.error.message, /Invalid status transition/);
});

test('Lifecycle: Non-existent incident returns 404 NOT_FOUND', async () => {
  const { mockPrisma } = createMockLifecyclePrisma();
  const service = new IncidentService(mockPrisma);
  const app = createApp({ incidentService: service });

  const operatorToken = generateToken({
    id: '00000000-0000-0000-0000-000000000002',
    role: UserRole.OPERATOR
  });

  const response = await request(app)
    .patch('/api/reports/99999999-9999-9999-9999-999999999999/status')
    .set('Authorization', `Bearer ${operatorToken}`)
    .send({ status: 'UNDER_REVIEW' });

  assert.equal(response.status, 404);
  assert.equal(response.body.success, false);
  assert.equal(response.body.error.code, 'NOT_FOUND');
});

test('Lifecycle: Reopening RESOLVED incident forbidden for OPERATOR, allowed for ADMIN', async () => {
  const { mockPrisma } = createMockLifecyclePrisma();
  const service = new IncidentService(mockPrisma);
  const app = createApp({ incidentService: service });

  const operatorToken = generateToken({
    id: '00000000-0000-0000-0000-000000000002',
    role: UserRole.OPERATOR
  });

  const adminToken = generateToken({
    id: '00000000-0000-0000-0000-000000000001',
    role: UserRole.ADMIN
  });

  // Operator attempt -> 403 Forbidden
  const opRes = await request(app)
    .patch('/api/reports/10000000-0000-0000-0000-000000000002/status')
    .set('Authorization', `Bearer ${operatorToken}`)
    .send({ status: 'UNDER_REVIEW', reason: 'Attempting reopen' });

  assert.equal(opRes.status, 403);
  assert.match(opRes.body.error.message, /Only an Administrator can reopen/);

  // Admin attempt -> 200 OK
  const adminRes = await request(app)
    .patch('/api/reports/10000000-0000-0000-0000-000000000002/status')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ status: 'UNDER_REVIEW', reason: 'Admin approved reopening for further investigation' });

  assert.equal(adminRes.status, 200);
  assert.equal(adminRes.body.data.status, 'UNDER_REVIEW');
});

test('Lifecycle: Audit history retrieval (GET /api/reports/:id/history)', async () => {
  const { mockPrisma } = createMockLifecyclePrisma();
  const service = new IncidentService(mockPrisma);
  const app = createApp({ incidentService: service });

  const operatorToken = generateToken({
    id: '00000000-0000-0000-0000-000000000002',
    role: UserRole.OPERATOR
  });

  const response = await request(app)
    .get('/api/reports/10000000-0000-0000-0000-000000000001/history')
    .set('Authorization', `Bearer ${operatorToken}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.ok(Array.isArray(response.body.data.items));
  assert.ok(response.body.data.items.length >= 1);
});

test('Competing incident transition returns a conflict and creates no audit row', async () => {
  const { mockPrisma, incidents, history } = createMockLifecyclePrisma();
  mockPrisma.incidentReport.update = async () => {
    throw new Prisma.PrismaClientKnownRequestError('Internal database detail', {
      code: 'P2025', clientVersion: 'test'
    });
  };
  const app = createApp({ incidentService: new IncidentService(mockPrisma) });
  const token = generateToken({ id: '00000000-0000-0000-0000-000000000002',
    role: UserRole.OPERATOR, displayName: 'Operator Dan' });
  const result = await request(app).patch(`/api/reports/${incidents[0].id}/status`)
    .set('Authorization', `Bearer ${token}`)
    .send({ status: 'UNDER_REVIEW', reason: 'Reviewed case.' });
  assert.equal(result.status, 409);
  assert.equal(result.body.error.code, 'CONFLICT');
  assert.equal(incidents[0].status, 'RECEIVED');
  assert.equal(history.length, 1);
  assert.doesNotMatch(result.text, /Internal database detail/);
});

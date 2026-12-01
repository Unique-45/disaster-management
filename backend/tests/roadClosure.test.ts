import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { RoadConditionStatus, VerificationStatus, UserRole } from '@prisma/client';
import { createTestApp as createApp } from './helpers/sessions.js';
import { RoadClosureService } from '../src/services/roadClosure.service.js';
import { sessionToken as generateToken } from './helpers/sessions.js';

function createMockRoadClosurePrisma() {
  const closures: any[] = [];

  const mockPrisma: any = {
    roadClosure: {
      create: async ({ data }: any) => {
        const item = {
          id: data.id || `rc-${Date.now()}`,
          reportedByUserId: data.reportedByUserId || null,
          description: data.description,
          latitude: data.latitude,
          longitude: data.longitude,
          source: data.source,
          status: data.status || RoadConditionStatus.ACTIVE,
          verificationStatus: data.verificationStatus || VerificationStatus.UNVERIFIED,
          reportedAt: data.reportedAt,
          expiresAt: data.expiresAt || null,
          receivedAt: new Date(),
          updatedAt: new Date()
        };
        closures.push(item);
        return item;
      },
      findUnique: async ({ where }: any) => {
        return closures.find(c => c.id === where.id) || null;
      },
      findMany: async ({ where }: any) => {
        return closures.filter(c => !where.status || c.status === where.status);
      },
      update: async ({ where, data }: any) => {
        const item = closures.find(c => c.id === where.id);
        if (!item) throw new Error('Not found');
        Object.assign(item, data, { updatedAt: new Date() });
        return item;
      }
    }
  };

  return { mockPrisma, closures };
}

test('Road Conditions: Submit road closure report (POST /api/road-closures)', async () => {
  const { mockPrisma } = createMockRoadClosurePrisma();
  const service = new RoadClosureService(mockPrisma);
  const app = createApp({ roadClosureService: service });

  const citizenToken = generateToken({
    id: '00000000-0000-0000-0000-000000000003',
    role: UserRole.CITIZEN
  });

  const payload = {
    id: '70000000-0000-0000-0000-000000000001',
    description: 'Bridge submerged in flood water',
    latitude: 28.6139,
    longitude: 77.2090,
    source: 'CITIZEN_OBSERVATION',
    reportedAt: '2026-10-31T10:00:00Z'
  };

  const response = await request(app)
    .post('/api/road-closures')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send(payload);

  assert.equal(response.status, 201);
  assert.equal(response.body.success, true);
  assert.equal(response.body.data.id, payload.id);
  assert.equal(response.body.data.status, 'ACTIVE');
  assert.equal(response.body.data.verificationStatus, 'UNVERIFIED');
});

test('Road Conditions: Operator submission defaults to VERIFIED', async () => {
  const { mockPrisma } = createMockRoadClosurePrisma();
  const service = new RoadClosureService(mockPrisma);
  const app = createApp({ roadClosureService: service });

  const operatorToken = generateToken({
    id: '00000000-0000-0000-0000-000000000002',
    role: UserRole.OPERATOR
  });

  const response = await request(app)
    .post('/api/road-closures')
    .set('Authorization', `Bearer ${operatorToken}`)
    .send({
      id: '70000000-0000-0000-0000-000000000002',
      description: 'Official municipal barrier erected',
      latitude: 28.62,
      longitude: 77.21,
      source: 'MUNICIPAL_TRAFFIC_POLICE',
      reportedAt: '2026-10-31T10:00:00Z'
    });

  assert.equal(response.status, 201);
  assert.equal(response.body.data.verificationStatus, 'VERIFIED');
});

test('Road Conditions: List road closures (GET /api/road-closures)', async () => {
  const { mockPrisma } = createMockRoadClosurePrisma();
  const service = new RoadClosureService(mockPrisma);
  const app = createApp({ roadClosureService: service });

  await service.createClosure({
    id: '70000000-0000-0000-0000-000000000003',
    description: 'Tree blocking lane',
    latitude: 28.6,
    longitude: 77.2,
    source: 'DISPATCH',
    reportedAt: '2026-10-31T10:00:00Z'
  });

  const response = await request(app).get('/api/road-closures');
  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.ok(Array.isArray(response.body.data.items));
  assert.equal(response.body.data.items.length, 1);
});

test('Road Conditions: Update road closure status (PATCH /api/road-closures/:id/status)', async () => {
  const { mockPrisma } = createMockRoadClosurePrisma();
  const service = new RoadClosureService(mockPrisma);
  const app = createApp({ roadClosureService: service });

  const operatorToken = generateToken({
    id: '00000000-0000-0000-0000-000000000002',
    role: UserRole.OPERATOR
  });

  await service.createClosure({
    id: '70000000-0000-0000-0000-000000000004',
    description: 'Blocked road',
    latitude: 28.6,
    longitude: 77.2,
    source: 'DISPATCH',
    reportedAt: '2026-10-31T10:00:00Z'
  });

  const response = await request(app)
    .patch('/api/road-closures/70000000-0000-0000-0000-000000000004/status')
    .set('Authorization', `Bearer ${operatorToken}`)
    .send({ status: 'CLEARED' });

  assert.equal(response.status, 200);
  assert.equal(response.body.data.status, 'CLEARED');
});

test('Road Conditions: /api/road-conditions alias works identically', async () => {
  const { mockPrisma } = createMockRoadClosurePrisma();
  const service = new RoadClosureService(mockPrisma);
  const app = createApp({ roadClosureService: service });

  const response = await request(app).get('/api/road-conditions');
  assert.equal(response.status, 200);
  assert.ok(Array.isArray(response.body.data.items));
});

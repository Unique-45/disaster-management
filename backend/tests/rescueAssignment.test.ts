import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { RescueTeamType, RescueAssignmentStatus, IncidentStatus, UserRole } from '@prisma/client';
import { createTestApp as createApp } from './helpers/sessions.js';
import { RescueAssignmentService } from '../src/services/rescueAssignment.service.js';
import { sessionToken as generateToken } from './helpers/sessions.js';

function createMockRescuePrisma() {
  const teams = [
    {
      id: '30000000-0000-0000-0000-000000000001',
      name: 'NDRF Relief Squad',
      teamType: RescueTeamType.GENERAL_RELIEF,
      isActive: true
    }
  ];

  const incidents = [
    {
      id: '10000000-0000-0000-0000-000000000001',
      status: IncidentStatus.VERIFIED,
      verificationStatus: 'VERIFIED', latitude: 28.4, longitude: 77.0, locationSource: 'GPS'
    }
  ];

  const assignments: any[] = [];
  const history: any[] = [];

  const mockPrisma: any = {
    $queryRaw: async () => [],
    rescueTeam: {
      create: async ({ data }: any) => {
        const item = { id: data.id || `team-${Date.now()}`, ...data };
        teams.push(item);
        return item;
      },
      findUnique: async ({ where }: any) => teams.find(t => t.id === where.id) || null,
      findMany: async () => teams
    },
    incidentReport: {
      findUnique: async ({ where }: any) => incidents.find(i => i.id === where.id) || null,
      update: async ({ where, data }: any) => {
        const inc = incidents.find(i => i.id === where.id);
        if (inc) Object.assign(inc, data);
        return inc;
      }
    },
    incidentStatusHistory: {
      create: async ({ data }: any) => {
        history.push(data);
        return data;
      }
    },
    rescueAssignment: {
      create: async ({ data, include }: any) => {
        const team = teams.find(t => t.id === data.rescueTeamId);
        const item = {
          id: data.id || `assign-${Date.now()}`,
          ...data,
          assignedAt: new Date(),
          updatedAt: new Date(),
          completedAt: null,
          rescueTeam: team
        };
        assignments.push(item);
        return item;
      },
      findFirst: async ({ where }: any) => {
        const a = assignments.find(item => item.id === where.id && (!where.rescueTeamId || item.rescueTeamId === where.rescueTeamId));
        if (!a) return null;
        return {
          ...a,
          rescueTeam: teams.find(t => t.id === a.rescueTeamId),
          incident: incidents.find(i => i.id === a.incidentId)
        };
      },
      findMany: async () => assignments,
      update: async ({ where, data }: any) => {
        const a = assignments.find(item => item.id === where.id);
        if (!a) throw new Error('Not found');
        Object.assign(a, data, { updatedAt: new Date() });
        return a;
      }
    },
    $transaction: async (fn: any) => fn(mockPrisma)
  };

  return { mockPrisma, teams, incidents, assignments };
}

test('Rescue Teams: Admin creates team (POST /api/rescue-teams)', async () => {
  const { mockPrisma } = createMockRescuePrisma();
  const service = new RescueAssignmentService(mockPrisma);
  const app = createApp({ rescueAssignmentService: service });

  const adminToken = generateToken({
    id: '00000000-0000-0000-0000-000000000002',
    role: UserRole.ADMIN
  });

  const response = await request(app)
    .post('/api/rescue-teams')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      name: 'Rapid Medical Unit 5',
      teamType: 'MEDICAL'
    });

  assert.equal(response.status, 201);
  assert.equal(response.body.data.name, 'Rapid Medical Unit 5');
});

test('Rescue Teams: Citizen forbidden from creating teams (403 FORBIDDEN)', async () => {
  const { mockPrisma } = createMockRescuePrisma();
  const service = new RescueAssignmentService(mockPrisma);
  const app = createApp({ rescueAssignmentService: service });

  const citizenToken = generateToken({
    id: '00000000-0000-0000-0000-000000000003',
    role: UserRole.CITIZEN
  });

  const response = await request(app)
    .post('/api/rescue-teams')
    .set('Authorization', `Bearer ${citizenToken}`)
    .send({
      name: 'Unapproved Squad',
      teamType: 'EVACUATION'
    });

  assert.equal(response.status, 403);
});

test('Rescue Assignments: Operator assigns team to VERIFIED incident', async () => {
  const { mockPrisma, incidents } = createMockRescuePrisma();
  const service = new RescueAssignmentService(mockPrisma);
  const app = createApp({ rescueAssignmentService: service });

  const operatorToken = generateToken({
    id: '00000000-0000-0000-0000-000000000002',
    role: UserRole.OPERATOR
  });

  const response = await request(app)
    .post('/api/reports/10000000-0000-0000-0000-000000000001/assignments')
    .set('Authorization', `Bearer ${operatorToken}`)
    .send({
      rescueTeamId: '30000000-0000-0000-0000-000000000001',
      notes: 'Deploy inflatable rafts immediately'
    });

  assert.equal(response.status, 201);
  assert.equal(response.body.data.status, 'ASSIGNED');
  assert.equal(response.body.data.rescueTeam.name, 'NDRF Relief Squad');

  // Verify incident auto-advanced to ASSIGNED
  const inc = incidents.find(i => i.id === '10000000-0000-0000-0000-000000000001');
  assert.equal(inc?.status, 'ASSIGNED');
});

test('Rescue Assignments: Progress transition to COMPLETED (PATCH /api/rescue-assignments/:id/status)', async () => {
  const { mockPrisma } = createMockRescuePrisma();
  const service = new RescueAssignmentService(mockPrisma);
  const app = createApp({ rescueAssignmentService: service });

  const operator = { id: '00000000-0000-0000-0000-000000000002', role: UserRole.OPERATOR };
  const assignment = await service.createAssignment('10000000-0000-0000-0000-000000000001', {
    id: 'assign-001',
    rescueTeamId: '30000000-0000-0000-0000-000000000001'
  }, operator);

  const responderToken = generateToken({
    id: '00000000-0000-0000-0000-000000000006',
    role: UserRole.RESPONDER, rescueTeamId: '30000000-0000-0000-0000-000000000001'
  });

  const statusPath = `/api/rescue-assignments/${assignment.id}/status`;
  const responder = request(app);
  await responder.patch(statusPath).set('Authorization', `Bearer ${responderToken}`)
    .send({ status: 'ACKNOWLEDGED' }).expect(409);
  await responder.patch(statusPath).set('Authorization', `Bearer ${responderToken}`)
    .send({ status: 'DISPATCHED', notes: 'Fixture dispatch' }).expect(403);
  await assert.rejects(service.updateAssignmentStatus(assignment.id, { status: 'DISPATCHED' }, operator),
    /Record dispatch evidence/);
  const dispatch = await service.updateAssignmentStatus(assignment.id,
    { status: 'DISPATCHED', notes: 'Fixture dispatch confirmed by the coordinator' }, operator);
  assert.equal(dispatch.status, 'DISPATCHED');

  // Step 1: ACKNOWLEDGED
  const ackRes = await request(app)
    .patch(`/api/rescue-assignments/${assignment.id}/status`)
    .set('Authorization', `Bearer ${responderToken}`)
    .send({ status: 'ACKNOWLEDGED' });
  assert.equal(ackRes.status, 200);
  assert.equal(ackRes.body.data.status, 'ACKNOWLEDGED');

  // Step 2: EN_ROUTE
  const enRouteRes = await request(app)
    .patch(`/api/rescue-assignments/${assignment.id}/status`)
    .set('Authorization', `Bearer ${responderToken}`)
    .send({ status: 'EN_ROUTE' });
  assert.equal(enRouteRes.status, 200);
  assert.equal(enRouteRes.body.data.status, 'EN_ROUTE');

  // Step 3: ON_SCENE
  const onSceneRes = await request(app)
    .patch(`/api/rescue-assignments/${assignment.id}/status`)
    .set('Authorization', `Bearer ${responderToken}`)
    .send({ status: 'ON_SCENE' });
  assert.equal(onSceneRes.status, 200);
  assert.equal(onSceneRes.body.data.status, 'ON_SCENE');

  // Step 4: COMPLETED
  const compRes = await request(app)
    .patch(`/api/rescue-assignments/${assignment.id}/status`)
    .set('Authorization', `Bearer ${responderToken}`)
    .send({ status: 'COMPLETED', notes: 'All citizens safely evacuated.' });
  assert.equal(compRes.status, 200);
  assert.equal(compRes.body.data.status, 'COMPLETED');
  assert.ok(compRes.body.data.completedAt);
});

test('Rescue Assignments: Invalid status transition (ASSIGNED -> COMPLETED) rejected with 409', async () => {
  const { mockPrisma } = createMockRescuePrisma();
  const service = new RescueAssignmentService(mockPrisma);
  const app = createApp({ rescueAssignmentService: service });

  const operator = { id: '00000000-0000-0000-0000-000000000002', role: UserRole.OPERATOR };
  const assignment = await service.createAssignment('10000000-0000-0000-0000-000000000001', {
    id: 'assign-002',
    rescueTeamId: '30000000-0000-0000-0000-000000000001'
  }, operator);

  const responderToken = generateToken({
    id: '00000000-0000-0000-0000-000000000006',
    role: UserRole.RESPONDER, rescueTeamId: '30000000-0000-0000-0000-000000000001'
  });

  const response = await request(app)
    .patch(`/api/rescue-assignments/${assignment.id}/status`)
    .set('Authorization', `Bearer ${responderToken}`)
    .send({ status: 'COMPLETED' });

  assert.equal(response.status, 409);
  assert.match(response.body.error.message, /available status transition/);
});

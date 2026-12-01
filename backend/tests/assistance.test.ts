import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { AssistanceType, AssistanceOfferStatus, UserRole } from '@prisma/client';
import { createTestApp as createApp } from './helpers/sessions.js';
import { AssistanceService } from '../src/services/assistance.service.js';
import { sessionToken as generateToken } from './helpers/sessions.js';

function createMockAssistancePrisma() {
  const incidents = [
    {
      id: '10000000-0000-0000-0000-000000000001',
      reporterId: '00000000-0000-0000-0000-000000000003' // Citizen Jane
    }
  ];

  const offers: any[] = [];

  const mockPrisma: any = {
    incidentReport: {
      findUnique: async ({ where }: any) => {
        return incidents.find(i => i.id === where.id) || null;
      }
    },
    assistanceOffer: {
      create: async ({ data }: any) => {
        const item = {
          id: data.id || `offer-${Date.now()}`,
          incidentId: data.incidentId,
          offeredByUserId: data.offeredByUserId,
          assistanceType: data.assistanceType,
          message: data.message || null,
          status: data.status || AssistanceOfferStatus.OFFERED,
          expiresAt: data.expiresAt || null,
          createdAt: new Date(),
          updatedAt: new Date(),
          offeredByUser: {
            id: data.offeredByUserId,
            displayName: 'Volunteer Joe',
            role: UserRole.CITIZEN
          }
        };
        offers.push(item);
        return item;
      },
      findUnique: async ({ where }: any) => {
        const offer = offers.find(o => o.id === where.id);
        if (!offer) return null;
        const incident = incidents.find(i => i.id === offer.incidentId);
        return { ...offer, incident };
      },
      findMany: async ({ where }: any) => {
        return offers.filter(o => !where.incidentId || o.incidentId === where.incidentId);
      },
      update: async ({ where, data }: any) => {
        const item = offers.find(o => o.id === where.id);
        if (!item) throw new Error('Not found');
        Object.assign(item, data, { updatedAt: new Date() });
        return item;
      }
    }
  };

  return { mockPrisma, offers };
}

test('Assistance Offers: Submit offer of help (POST /api/assistance-offers)', async () => {
  const { mockPrisma } = createMockAssistancePrisma();
  const service = new AssistanceService(mockPrisma);
  const app = createApp({ assistanceService: service });

  const volunteerToken = generateToken({
    id: '00000000-0000-0000-0000-000000000005',
    role: UserRole.CITIZEN,
    displayName: 'Volunteer Joe'
  });

  const payload = {
    incidentId: '10000000-0000-0000-0000-000000000001',
    assistanceType: 'FIRST_AID',
    message: 'Certified paramedic with trauma kit available.'
  };

  const response = await request(app)
    .post('/api/assistance-offers')
    .set('Authorization', `Bearer ${volunteerToken}`)
    .send(payload);

  assert.equal(response.status, 201);
  assert.equal(response.body.success, true);
  assert.equal(response.body.data.assistanceType, 'FIRST_AID');
  assert.equal(response.body.data.status, 'OFFERED');
});

test('Assistance Offers: Reject unauthenticated offer creation (401 UNAUTHORIZED)', async () => {
  const { mockPrisma } = createMockAssistancePrisma();
  const service = new AssistanceService(mockPrisma);
  const app = createApp({ assistanceService: service });

  const response = await request(app)
    .post('/api/assistance-offers')
    .send({
      incidentId: '10000000-0000-0000-0000-000000000001',
      assistanceType: 'TRANSPORT'
    });

  assert.equal(response.status, 401);
});

test('Assistance Offers: Offerer can cancel own offer (OFFERED -> CANCELLED)', async () => {
  const { mockPrisma } = createMockAssistancePrisma();
  const service = new AssistanceService(mockPrisma);
  const app = createApp({ assistanceService: service });

  const volunteer = {
    id: '00000000-0000-0000-0000-000000000005',
    role: UserRole.CITIZEN
  };
  const volunteerToken = generateToken(volunteer);

  const offer = await service.createOffer('10000000-0000-0000-0000-000000000001', {
    id: '80000000-0000-0000-0000-000000000001',
    assistanceType: AssistanceType.TRANSPORT,
    message: 'Have 4x4 vehicle'
  }, volunteer);

  const response = await request(app)
    .patch(`/api/assistance-offers/${offer.id}/status`)
    .set('Authorization', `Bearer ${volunteerToken}`)
    .send({ status: 'CANCELLED' });

  assert.equal(response.status, 200);
  assert.equal(response.body.data.status, 'CANCELLED');
});

test('Assistance Offers: Invalid transition (OFFERED -> COMPLETED) returns 400 VALIDATION_ERROR', async () => {
  const { mockPrisma } = createMockAssistancePrisma();
  const service = new AssistanceService(mockPrisma);
  const app = createApp({ assistanceService: service });

  const operatorToken = generateToken({
    id: '00000000-0000-0000-0000-000000000002',
    role: UserRole.OPERATOR
  });

  const offer = await service.createOffer('10000000-0000-0000-0000-000000000001', {
    id: '80000000-0000-0000-0000-000000000002',
    assistanceType: AssistanceType.FOOD_WATER
  }, { id: '00000000-0000-0000-0000-000000000005', role: UserRole.CITIZEN });

  const response = await request(app)
    .patch(`/api/assistance-offers/${offer.id}/status`)
    .set('Authorization', `Bearer ${operatorToken}`)
    .send({ status: 'COMPLETED' });

  assert.equal(response.status, 400);
  assert.match(response.body.error.message, /Invalid assistance transition/);
});

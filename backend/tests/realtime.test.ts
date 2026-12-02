import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import test from 'node:test';
import { UserRole } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createReportSchema } from '../src/validators/incident.validator.js';
import { IncidentService } from '../src/services/incident.service.js';
import { attachRealtimeWebSocket, canDeliverRealtimeEvent, realtimeHub } from '../src/services/realtime.service.js';
import { generateToken } from '../src/utils/token.js';

test('createReportSchema rejects default (0, 0) coordinates while preserving LOCATION_UNAVAILABLE', () => {
  const zeroCoords = createReportSchema.safeParse({
    clientSubmissionId: randomUUID(),
    incidentType: 'FLOOD',
    description: 'Attempt with default zero coordinates',
    latitude: 0,
    longitude: 0,
    severity: 'HIGH',
    createdAt: new Date().toISOString(),
    locationSource: 'GPS'
  });
  assert.equal(zeroCoords.success, false);

  const unavailable = createReportSchema.safeParse({
    clientSubmissionId: randomUUID(),
    incidentType: 'FLOOD',
    description: 'Location genuinely unavailable indoors',
    latitude: null,
    longitude: null,
    severity: 'HIGH',
    createdAt: new Date().toISOString(),
    locationSource: 'LOCATION_UNAVAILABLE'
  });
  assert.equal(unavailable.success, true);
});

test('IncidentService.listReports redacts locations by default and discloses only with LOCATION grant when includeLocations=true', async () => {
  const auditWrites: Array<{ actorId: string; incidentId: string }> = [];
  const incidentRow = {
    id: '20000000-0000-0000-0000-000000000099',
    clientSubmissionId: 'sub-99',
    reporterId: '00000000-0000-0000-0000-000000000004',
    incidentType: 'FLOOD',
    reportKind: 'QUICK_SOS',
    description: 'Live SOS in LOCAL_DEV',
    latitude: 28.6139,
    longitude: 77.209,
    severity: 'CRITICAL',
    createdAt: new Date('2026-12-02T08:00:00Z'),
    receivedAt: new Date('2026-12-02T08:00:02Z'),
    updatedAt: new Date('2026-12-02T08:00:02Z'),
    locationAccuracyMeters: 12,
    locationCapturedAt: new Date('2026-12-02T07:59:59Z'),
    locationSource: 'GPS',
    photoReference: null,
    status: 'RECEIVED',
    verificationStatus: 'UNVERIFIED',
    jurisdictionKey: 'LOCAL_DEV',
    statusHistory: [],
    reporter: { id: '00000000-0000-0000-0000-000000000004', displayName: 'Citizen', role: 'CITIZEN' }
  };

  let grantsToReturn: Array<{ jurisdictionKey: string }> = [{ jurisdictionKey: 'LOCAL_DEV' }];
  const mockPrisma = {
    staffJurisdictionGrant: {
      async findMany({ where }: { where: { permission: string } }) {
        if (where.permission === 'READ') return [{ jurisdictionKey: 'LOCAL_DEV' }];
        if (where.permission === 'LOCATION') return grantsToReturn;
        return [];
      }
    },
    incidentReport: {
      async findMany() {
        return [incidentRow];
      }
    },
    incidentLocationAccess: {
      async createMany({ data }: { data: Array<{ actorId: string; incidentId: string }> }) {
        auditWrites.push(...data);
        return { count: data.length };
      }
    }
  };

  const service = new IncidentService(mockPrisma as never);
  const adminUser = { id: 'admin-1', role: UserRole.ADMIN, sessionId: 'sess-1' };

  const redacted = await service.listReports({ limit: 20 }, adminUser);
  assert.equal(redacted.items[0].latitude, null);
  assert.equal(redacted.items[0].longitude, null);
  assert.equal(auditWrites.length, 0);

  const disclosed = await service.listReports({ limit: 20, includeLocations: 'true' }, adminUser);
  assert.equal(disclosed.items[0].latitude, 28.6139);
  assert.equal(disclosed.items[0].longitude, 77.209);
  assert.deepEqual(auditWrites, [{ actorId: 'admin-1', incidentId: incidentRow.id }]);

  grantsToReturn = [];
  const noLocGrant = await service.listReports({ limit: 20, includeLocations: 'true' }, adminUser);
  assert.equal(noLocGrant.items[0].latitude, null);
});

test('realtimeHub enforces jurisdiction and rescue team isolation', async () => {
  realtimeHub.resetForTests();
  const mockDb = {
    staffJurisdictionGrant: {
      async findMany({ where }: { where: { userId: string } }) {
        return where.userId === 'admin-local' ? [{ jurisdictionKey: 'LOCAL_DEV' }] : [];
      }
    }
  };

  const localEvent = {
    type: 'incident.created' as const,
    timestamp: new Date().toISOString(),
    jurisdictionKey: 'LOCAL_DEV',
    payload: { id: 'inc-1' }
  };
  const foreignEvent = {
    type: 'incident.created' as const,
    timestamp: new Date().toISOString(),
    jurisdictionKey: 'OTHER_ZONE',
    payload: { id: 'inc-2' }
  };
  const teamEvent = {
    type: 'assignment.created' as const,
    timestamp: new Date().toISOString(),
    jurisdictionKey: 'LOCAL_DEV',
    rescueTeamId: 'team-alpha',
    payload: { id: 'assign-1' }
  };

  assert.equal(await canDeliverRealtimeEvent(mockDb as never, { id: 'admin-local', role: UserRole.ADMIN }, localEvent), true);
  assert.equal(await canDeliverRealtimeEvent(mockDb as never, { id: 'admin-local', role: UserRole.ADMIN }, foreignEvent), false);
  assert.equal(await canDeliverRealtimeEvent(mockDb as never, { id: 'admin-none', role: UserRole.ADMIN }, localEvent), false);
  assert.equal(await canDeliverRealtimeEvent(mockDb as never, { id: 'resp-1', role: UserRole.RESPONDER, rescueTeamId: 'team-alpha' }, teamEvent), true);
  assert.equal(await canDeliverRealtimeEvent(mockDb as never, { id: 'resp-2', role: UserRole.RESPONDER, rescueTeamId: 'team-beta' }, teamEvent), false);
});

test('SSE realtime stream requires auth & staff role and WebSocket upgrade authenticates & delivers events', async () => {
  const sessionId = randomUUID();
  const adminId = randomUUID();
  const mockPrisma = {
    authSession: {
      async findFirst({ where }: { where: { id: string } }) {
        if (where.id !== sessionId) return null;
        return {
          id: sessionId,
          userId: adminId,
          role: UserRole.ADMIN,
          user: {
            id: adminId,
            role: UserRole.ADMIN,
            displayName: 'Admin',
            isActive: true,
            accountLifecycleState: null,
            rescueTeamId: null,
            credential: { emailVerifiedAt: new Date() },
            rescueTeam: null
          }
        };
      }
    },
    staffJurisdictionGrant: {
      async findMany() {
        return [{ jurisdictionKey: 'LOCAL_DEV' }];
      }
    }
  };

  const app = createApp({ prismaClient: mockPrisma as never });
  await request(app).get('/api/v1/realtime/stream').expect(401);

  const token = generateToken({ id: adminId, role: UserRole.ADMIN, displayName: 'Admin' }, 300, sessionId);
  const server = http.createServer(app);
  attachRealtimeWebSocket(server, mockPrisma as never);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));

  try {
    const addr = server.address() as net.AddressInfo;
    const key = randomBytes(16).toString('base64');
    const expectedAccept = createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');

    const frames = await new Promise<string>((resolve, reject) => {
      const sock = net.connect(addr.port, '127.0.0.1', () => {
        sock.write(
          `GET /api/v1/realtime/ws HTTP/1.1\r\n` +
          `Host: 127.0.0.1:${addr.port}\r\n` +
          `Upgrade: websocket\r\n` +
          `Connection: Upgrade\r\n` +
          `Sec-WebSocket-Key: ${key}\r\n` +
          `Sec-WebSocket-Version: 13\r\n` +
          `Authorization: Bearer ${token}\r\n\r\n`
        );
      });
      let data = Buffer.alloc(0);
      sock.on('data', chunk => {
        data = Buffer.concat([data, chunk]);
        const text = data.toString('utf8');
        if (text.includes('101 Switching Protocols') && text.includes(expectedAccept)) {
          realtimeHub.publish({
            type: 'incident.created',
            jurisdictionKey: 'LOCAL_DEV',
            payload: { id: 'ws-test-inc' }
          });
        }
        if (text.includes('ws-test-inc')) {
          sock.destroy();
          resolve(text);
        }
      });
      sock.on('error', reject);
      setTimeout(() => { sock.destroy(); reject(new Error('WebSocket timeout')); }, 3000);
    });

    assert.match(frames, /101 Switching Protocols/);
    assert.match(frames, /ws-test-inc/);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});

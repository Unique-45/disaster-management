import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import test from 'node:test';
import { UserRole } from '@prisma/client';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { attachRealtimeWebSocket, realtimeHub } from '../src/services/realtime.service.js';
import { generateToken } from '../src/utils/token.js';

function createStatefulE2EPrisma() {
  const incidents: any[] = [];
  const history: any[] = [];
  const assignments: any[] = [];
  const nearbyPositions: any[] = [];
  const locationAudits: any[] = [];

  const users: Record<string, any> = {
    '00000000-0000-0000-0000-000000000001': {
      id: '00000000-0000-0000-0000-000000000001',
      email: 'admin@gmail.com',
      displayName: 'Admin',
      role: UserRole.ADMIN,
      isActive: true,
      accountLifecycleState: null,
      rescueTeamId: null,
      credential: { emailVerifiedAt: new Date() },
      rescueTeam: null,
    },
    '00000000-0000-0000-0000-000000000002': {
      id: '00000000-0000-0000-0000-000000000002',
      email: 'operator@gmail.com',
      displayName: 'Operator',
      role: UserRole.OPERATOR,
      isActive: true,
      accountLifecycleState: null,
      rescueTeamId: null,
      credential: { emailVerifiedAt: new Date() },
      rescueTeam: null,
    },
    '00000000-0000-0000-0000-000000000003': {
      id: '00000000-0000-0000-0000-000000000003',
      email: 'responder@gmail.com',
      displayName: 'Responder',
      role: UserRole.RESPONDER,
      isActive: true,
      accountLifecycleState: null,
      rescueTeamId: '10000000-0000-0000-0000-000000000001',
      credential: { emailVerifiedAt: new Date() },
      rescueTeam: {
        id: '10000000-0000-0000-0000-000000000001',
        name: 'NDRF Quick Response Team Alpha',
        teamType: 'GENERAL',
        isActive: true,
        jurisdictionKey: 'LOCAL_DEV',
      },
    },
    '00000000-0000-0000-0000-000000000004': {
      id: '00000000-0000-0000-0000-000000000004',
      email: 'citizen@gmail.com',
      displayName: 'Citizen',
      role: UserRole.CITIZEN,
      isActive: true,
      accountLifecycleState: null,
      rescueTeamId: null,
      credential: { emailVerifiedAt: new Date() },
      rescueTeam: null,
    },
  };

  const teams = [
    {
      id: '10000000-0000-0000-0000-000000000001',
      name: 'NDRF Quick Response Team Alpha',
      teamType: 'GENERAL',
      baseLocation: 'Sector 1 Command',
      contactInfo: null,
      isActive: true,
      jurisdictionKey: 'LOCAL_DEV',
    },
  ];

  const sessIds = {
    admin: '90000000-0000-0000-0000-000000000001',
    operator: '90000000-0000-0000-0000-000000000002',
    responder: '90000000-0000-0000-0000-000000000003',
    citizen: '90000000-0000-0000-0000-000000000004',
  };
  const sessions: Record<string, any> = {
    [sessIds.admin]: { id: sessIds.admin, userId: '00000000-0000-0000-0000-000000000001', role: UserRole.ADMIN, kind: 'STAFF', surface: 'ADMIN', expiresAt: new Date(Date.now() + 3600_000), revokedAt: null },
    [sessIds.operator]: { id: sessIds.operator, userId: '00000000-0000-0000-0000-000000000002', role: UserRole.OPERATOR, kind: 'STAFF', surface: 'ADMIN', expiresAt: new Date(Date.now() + 3600_000), revokedAt: null },
    [sessIds.responder]: { id: sessIds.responder, userId: '00000000-0000-0000-0000-000000000003', role: UserRole.RESPONDER, kind: 'STAFF', surface: 'RESCUE', expiresAt: new Date(Date.now() + 3600_000), revokedAt: null },
    [sessIds.citizen]: { id: sessIds.citizen, userId: '00000000-0000-0000-0000-000000000004', role: UserRole.CITIZEN, kind: 'CITIZEN', surface: 'NATIVE', expiresAt: new Date(Date.now() + 3600_000), revokedAt: null },
  };

  const tx: any = {
    $executeRaw: async (strings: TemplateStringsArray, ...values: any[]) => {
      const sql = strings.join(' ');
      if (sql.includes('INSERT INTO "nearby_positions"') || sql.includes('INSERT INTO nearby_positions')) {
        const [userId, latitude, longitude, accuracyMeters, capturedAt, expiresAt] = values;
        const existing = nearbyPositions.find(p => p.userId === userId);
        const row = {
          userId,
          latitude,
          longitude,
          accuracyMeters,
          capturedAt: capturedAt instanceof Date ? capturedAt : new Date(capturedAt),
          expiresAt: expiresAt instanceof Date ? expiresAt : new Date(expiresAt),
          user: { displayName: users[userId]?.displayName ?? 'Citizen' },
        };
        if (existing) Object.assign(existing, row);
        else nearbyPositions.push(row);
        return 1;
      }
      return 1;
    },
    $queryRaw: async (strings: TemplateStringsArray, ...values: any[]) => {
      const sql = strings.join(' ');
      if (sql.includes('staff_jurisdiction_grants')) {
        return [{ userId: String(values[0] ?? '00000000-0000-0000-0000-000000000002') }];
      }
      if (sql.includes('incident_reports')) {
        return [{ id: incidents[0]?.id, jurisdictionKey: 'LOCAL_DEV' }];
      }
      return [{ ok: 1 }];
    },
    staffJurisdictionGrant: {
      findMany: async ({ where }: any) => {
        if (where?.userId === '00000000-0000-0000-0000-000000000001' || where?.userId === '00000000-0000-0000-0000-000000000002') {
          return [{ id: 'grant-1', jurisdictionKey: 'LOCAL_DEV', permission: where.permission, expiresAt: new Date(Date.now() + 86400_000) }];
        }
        return [];
      },
      findFirst: async ({ where }: any) => {
        if (where?.userId === '00000000-0000-0000-0000-000000000001' || where?.userId === '00000000-0000-0000-0000-000000000002') {
          return { id: 'grant-1', jurisdictionKey: 'LOCAL_DEV', permission: where.permission, expiresAt: new Date(Date.now() + 86400_000) };
        }
        return null;
      },
    },
    incidentReport: {
      findUnique: async ({ where, include }: any) => {
        const found = incidents.find(i => (where.id && i.id === where.id) || (where.clientSubmissionId && i.clientSubmissionId === where.clientSubmissionId));
        if (!found) return null;
        return {
          ...found,
          ...(include?.reporter ? { reporter: users[found.reporterId] ?? null } : {}),
          ...(include?.statusHistory ? { statusHistory: history.filter(h => h.incidentId === found.id) } : {}),
        };
      },
      findFirst: async ({ where, include }: any) => {
        const found = incidents.find(i => !where?.id || i.id === where.id);
        if (!found) return null;
        return {
          ...found,
          ...(include?.reporter ? { reporter: users[found.reporterId] ?? null } : {}),
          ...(include?.statusHistory ? { statusHistory: history.filter(h => h.incidentId === found.id) } : {}),
        };
      },
      findMany: async ({ where }: any) => {
        return incidents
          .filter(i => !where?.reporterId || i.reporterId === where.reporterId)
          .map(i => ({ ...i, reporter: users[i.reporterId] ?? null }));
      },
      count: async () => incidents.length,
      create: async ({ data }: any) => {
        const now = new Date();
        const row = {
          ...data,
          id: data.id || randomUUID(),
          createdAt: data.createdAt instanceof Date ? data.createdAt : new Date(data.createdAt || now),
          receivedAt: now,
          updatedAt: now,
        };
        incidents.unshift(row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = incidents.find(i => i.id === where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
    },
    incidentStatusHistory: {
      create: async ({ data }: any) => {
        const row = { id: randomUUID(), createdAt: new Date(), ...data };
        history.push(row);
        return row;
      },
      findFirst: async ({ where }: any) => {
        const found = history.find(h =>
          (!where?.incidentId || h.incidentId === where.incidentId) &&
          (!where?.reason || h.reason === where.reason)
        );
        return found ? { ...found, changedByUser: users[found.changedByUserId] ?? null } : null;
      },
      findMany: async ({ where }: any) =>
        history.filter(h => h.incidentId === where?.incidentId).map(h => ({ ...h, changedByUser: users[h.changedByUserId] ?? null })),
    },
    notificationOutbox: {
      create: async ({ data }: any) => ({ id: randomUUID(), ...data }),
    },
    communicationEvent: {
      upsert: async ({ create }: any) => ({ id: randomUUID(), ...create }),
    },
    nearbyEmergencyEvent: {
      create: async ({ data }: any) => ({ id: randomUUID(), ...data }),
    },
    emergencyTriage: {
      create: async ({ data }: any) => ({ id: randomUUID(), ...data }),
      findUnique: async () => null,
    },
    incidentTriageAssessment: {
      findUnique: async () => null,
    },
    incidentLocationAccess: {
      createMany: async ({ data }: any) => {
        locationAudits.push(...data);
        return { count: data.length };
      },
      create: async ({ data }: any) => {
        locationAudits.push(data);
        return data;
      },
    },
    rescueTeam: {
      findUnique: async ({ where }: any) => teams.find(t => t.id === where?.id) ?? null,
      findMany: async () => teams,
      update: async ({ where, data }: any) => {
        const team = teams.find(t => t.id === where?.id);
        if (!team) throw new Error('Rescue team not found');
        Object.assign(team, data);
        return team;
      },
    },
    rescueAssignment: {
      findFirst: async ({ where, include }: any) => {
        const found = assignments.find(a =>
          (!where?.id || a.id === where.id) &&
          (!where?.incidentId || a.incidentId === where.incidentId) &&
          (!where?.rescueTeamId || a.rescueTeamId === where.rescueTeamId)
        );
        if (!found) return null;
        return {
          ...found,
          ...(include?.incident ? { incident: incidents.find(i => i.id === found.incidentId) } : {}),
          ...(include?.rescueTeam ? { rescueTeam: teams.find(t => t.id === found.rescueTeamId) } : {}),
        };
      },
      findMany: async ({ where, include }: any) => {
        return assignments
          .filter(a => !where?.rescueTeamId || a.rescueTeamId === where.rescueTeamId)
          .map(a => ({
            ...a,
            ...(include?.incident ? { incident: incidents.find(i => i.id === a.incidentId) } : {}),
            ...(include?.rescueTeam ? { rescueTeam: teams.find(t => t.id === a.rescueTeamId) } : {}),
          }));
      },
      create: async ({ data }: any) => {
        const row = {
          assignedAt: new Date(),
          updatedAt: new Date(),
          completedAt: null,
          ...data,
          id: data.id || randomUUID(),
        };
        assignments.push(row);
        return {
          ...row,
          rescueTeam: teams.find(t => t.id === row.rescueTeamId),
        };
      },
      update: async ({ where, data }: any) => {
        const row = assignments.find(a => a.id === where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
      updateMany: async () => ({ count: 0 }),
    },
    nearbyPosition: {
      upsert: async ({ where, create, update }: any) => {
        const existing = nearbyPositions.find(p => p.userId === where.userId);
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const row = { ...create, user: { displayName: users[create.userId]?.displayName ?? 'Citizen' } };
        nearbyPositions.push(row);
        return row;
      },
      findMany: async () => nearbyPositions,
    },
  };

  return {
    ...tx,
    $transaction: async (fn: any) => fn(tx),
    authSession: {
      findFirst: async ({ where }: any) => {
        const sess = sessions[where?.id];
        if (!sess) return null;
        return { ...sess, user: users[sess.userId] };
      },
      findUnique: async ({ where }: any) => {
        const sess = sessions[where?.id];
        if (!sess) return null;
        return { ...sess, user: users[sess.userId] };
      },
      updateMany: async () => ({ count: 1 }),
    },
    user: {
      findUnique: async ({ where }: any) => users[where.id] ?? null,
    },
    _state: { incidents, assignments, locationAudits, nearbyPositions },
  };
}

test('End-to-End Rescue Coordination: Mobile SOS -> WebSocket/SSE -> Admin Location Map -> Rescue GPS & Acceptance -> Resolution', async (t) => {
  const prevDefaultJur = process.env.DEFAULT_INCIDENT_JURISDICTION_KEY;
  const prevNearby = process.env.NEARBY_INBOX_ENABLED;
  process.env.DEFAULT_INCIDENT_JURISDICTION_KEY = 'LOCAL_DEV';
  process.env.NEARBY_INBOX_ENABLED = 'true';
  const prisma = createStatefulE2EPrisma();
  const app = createApp({ prismaClient: prisma as never });
  const server = http.createServer(app);
  attachRealtimeWebSocket(server, prisma as never);

  let wsSocket: net.Socket | null = null;
  t.after(async () => {
    realtimeHub.resetForTests();
    if (prevDefaultJur === undefined) delete process.env.DEFAULT_INCIDENT_JURISDICTION_KEY;
    else process.env.DEFAULT_INCIDENT_JURISDICTION_KEY = prevDefaultJur;
    if (prevNearby === undefined) delete process.env.NEARBY_INBOX_ENABLED;
    else process.env.NEARBY_INBOX_ENABLED = prevNearby;
    wsSocket?.end();
    wsSocket?.destroy();
    server.close();
    server.closeAllConnections?.();
    server.unref();
  });

  server.keepAliveTimeout = 0;
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as net.AddressInfo;

  const citizenToken = generateToken({ id: '00000000-0000-0000-0000-000000000004', role: UserRole.CITIZEN, displayName: 'Citizen' }, 300, '90000000-0000-0000-0000-000000000004');
  const adminToken = generateToken({ id: '00000000-0000-0000-0000-000000000001', role: UserRole.ADMIN, displayName: 'Admin' }, 300, '90000000-0000-0000-0000-000000000001');
  const operatorToken = generateToken({ id: '00000000-0000-0000-0000-000000000002', role: UserRole.OPERATOR, displayName: 'Operator' }, 300, '90000000-0000-0000-0000-000000000002');
  const responderToken = generateToken({ id: '00000000-0000-0000-0000-000000000003', role: UserRole.RESPONDER, displayName: 'Responder' }, 300, '90000000-0000-0000-0000-000000000003');

  const wsEvents: any[] = [];
  wsSocket = net.createConnection(addr.port, '127.0.0.1');
  const key = randomBytes(16).toString('base64');
  const expectedAccept = createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
  let handshakeDone = false;
  let buffer = Buffer.alloc(0);

  function drainFrames() {
    while (buffer.length >= 2) {
      const firstLen = buffer[1] & 0x7f;
      let offset = 2;
      let len = firstLen;
      if (firstLen === 126) {
        if (buffer.length < 4) return;
        len = buffer.readUInt16BE(2);
        offset = 4;
      }
      if (buffer.length < offset + len) return;
      const text = buffer.subarray(offset, offset + len).toString('utf8');
      buffer = buffer.subarray(offset + len);
      try {
        wsEvents.push(JSON.parse(text));
      } catch {
        // Skip ping/non-json frames
      }
    }
  }

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('WS handshake timeout')), 3000);
    wsSocket!.on('connect', () => {
      wsSocket!.write(
        `GET /api/v1/realtime/ws HTTP/1.1\r\n` +
        `Host: 127.0.0.1:${addr.port}\r\n` +
        `Upgrade: websocket\r\nConnection: Upgrade\r\n` +
        `Sec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n` +
        `Authorization: Bearer ${adminToken}\r\n\r\n`
      );
    });
    wsSocket!.on('data', chunk => {
      buffer = Buffer.concat([buffer, chunk]);
      if (!handshakeDone) {
        const headerEnd = buffer.indexOf('\r\n\r\n');
        if (headerEnd === -1) return;
        const headerText = buffer.subarray(0, headerEnd).toString('utf8');
        buffer = buffer.subarray(headerEnd + 4);
        handshakeDone = true;
        clearTimeout(timer);
        assert.match(headerText, new RegExp(expectedAccept.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
        drainFrames();
        resolve();
        return;
      }
      drainFrames();
    });
  });

    async function apiCall(method: string, path: string, token: string, body?: unknown, expectedStatus = 200) {
      const response = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
        method,
        headers: {
          Connection: 'close',
          Authorization: `Bearer ${token}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const json = response.status === 204 ? {} : await response.json().catch(() => ({}));
      assert.equal(response.status, expectedStatus, `${method} ${path} expected ${expectedStatus}, got ${response.status}: ${JSON.stringify(json)}`);
      return json;
    }

    // 1. Mobile citizen triggers Quick SOS with valid GPS coordinates (POST /api/v1/emergencies with reportKind: QUICK_SOS)
    const sosId = randomUUID();
    const sosRes = await apiCall('POST', '/api/v1/emergencies', citizenToken, {
      id: sosId,
      clientSubmissionId: randomUUID(),
      incidentType: 'FLOOD',
      reportKind: 'QUICK_SOS',
      description: 'Quick SOS triggered from mobile app near riverbank',
      latitude: 28.6139,
      longitude: 77.2090,
      locationAccuracyMeters: 10,
      locationCapturedAt: new Date().toISOString(),
      locationSource: 'GPS',
      severity: 'CRITICAL',
      createdAt: new Date().toISOString(),
    }, 201);

    assert.equal(sosRes.data.status, 'RECEIVED');

    // 2. Citizen shares foreground live presence (returns 204 No Content)
    await apiCall('POST', '/api/v1/nearby/position', citizenToken, {
      latitude: 28.6145,
      longitude: 77.2095,
      accuracyMeters: 15,
      capturedAt: new Date().toISOString(),
    }, 204);

    // 3. Admin Dashboard queries incidents WITH includeLocations=true -> receives unredacted coords!
    const listRes = await apiCall('GET', '/api/v1/emergencies?limit=100&includeLocations=true', adminToken, undefined, 200);

    assert.equal(listRes.data.items.length, 1);
    assert.equal(listRes.data.items[0].latitude, 28.6139);
    assert.equal(listRes.data.items[0].longitude, 77.2090);
    assert.equal(prisma._state.locationAudits.length, 1);

    // 4. Operator verifies -> assigns NDRF team
    await apiCall('PATCH', `/api/v1/emergencies/${sosId}/status`, operatorToken, { status: 'UNDER_REVIEW' }, 200);
    await apiCall('PATCH', `/api/v1/emergencies/${sosId}/status`, operatorToken, { status: 'VERIFIED' }, 200);

    const assignRes = await apiCall('POST', '/api/v1/rescue-assignments', operatorToken, {
      incidentId: sosId,
      rescueTeamId: '10000000-0000-0000-0000-000000000001',
      notes: 'Dispatch boat crew immediately',
    }, 201);
    const assignmentId = assignRes.data.id;

    // 5. Responder sets availability BUSY, shares live team GPS, accepts -> en route -> on scene -> recommends resolution
    await apiCall('PATCH', '/api/v1/rescue-teams/me/availability', responderToken, { availability: 'BUSY' }, 200);
    await apiCall('POST', '/api/v1/rescue-teams/me/location', responderToken, {
      latitude: 28.6201,
      longitude: 77.2112,
      accuracyMeters: 8,
    }, 200);

    let completedAt: string | null = null;
    for (const [status, notes] of [
      ['ACKNOWLEDGED', undefined],
      ['EN_ROUTE', undefined],
      ['ON_SCENE', undefined],
      ['COMPLETED', 'Evacuation completed safely and residents moved to shelter.'],
    ] as const) {
      const stepRes = await apiCall('PATCH', `/api/v1/rescue-assignments/${assignmentId}/status`, responderToken, {
        status,
        ...(notes ? { notes } : {}),
      }, 200);
      if (status === 'COMPLETED') completedAt = stepRes.data.completedAt;
    }

    // 6. Operator resolves incident after team recommendation
    await apiCall('PATCH', `/api/v1/emergencies/${sosId}/status`, operatorToken, {
      status: 'RESOLVED',
      reason: 'Confirmed team evacuation completion',
      recommendation: { assignmentId, completedAt },
    }, 200);

    // 7. Admin fetches live-locations endpoint -> sees Rescue Team GPS & Citizen GPS
    const liveLocRes = await apiCall('GET', '/api/v1/operations/live-locations', adminToken, undefined, 200);
    assert.equal(liveLocRes.data.rescueTeams[0].availability, 'BUSY');
    assert.equal(liveLocRes.data.rescueTeams[0].latitude, 28.6201);
    assert.equal(liveLocRes.data.citizens.length, 1);

    // Give WebSocket loop a brief tick to drain final frames
    await new Promise(resolve => setTimeout(resolve, 60));
    drainFrames();
    const types = wsEvents.map(e => e.type);
    assert.ok(types.includes('connected'));
    assert.ok(types.includes('incident.created'));
    assert.ok(types.includes('location.citizen'));
    assert.ok(types.includes('location.rescue_team'));
    assert.ok(types.includes('assignment.updated'));
    assert.ok(types.includes('incident.updated'));
});

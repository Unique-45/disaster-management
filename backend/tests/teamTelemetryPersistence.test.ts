import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import test from 'node:test';
import { UserRole } from '@prisma/client';
import { createApp } from '../src/app.js';
import { generateToken } from '../src/utils/token.js';

function createPersistentStoreDouble() {
  const row: any = {
    id: '10000000-0000-0000-0000-000000000001',
    name: 'NDRF Quick Response Team Alpha',
    teamType: 'GENERAL_RELIEF',
    isActive: true,
    jurisdictionKey: 'LOCAL_DEV',
    availability: 'AVAILABLE',
    lastLatitude: null,
    lastLongitude: null,
    locationAccuracyMeters: null,
    locationUpdatedAt: null,
    availabilityUpdatedAt: null,
  };

  const responderId = '00000000-0000-0000-0000-000000000003';
  const adminId = '00000000-0000-0000-0000-000000000001';
  const responderSession = randomUUID();
  const adminSession = randomUUID();

  const makePrisma = () => ({
    staffJurisdictionGrant: {
      findMany: async ({ where }: any) =>
        where.userId === adminId ? [{ jurisdictionKey: 'LOCAL_DEV' }] : [],
    },
    nearbyPosition: {
      findMany: async () => [],
    },
    rescueTeam: {
      findUnique: async ({ where }: any) => (where.id === row.id ? { ...row } : null),
      findMany: async () => [{ ...row }],
      update: async ({ where, data }: any) => {
        assert.equal(where.id, row.id);
        Object.assign(row, data);
        return { ...row };
      },
    },
    authSession: {
      findFirst: async ({ where }: any) => {
        if (where.id === responderSession) {
          return {
            id: responderSession,
            userId: responderId,
            role: UserRole.RESPONDER,
            user: {
              id: responderId,
              role: UserRole.RESPONDER,
              displayName: 'Responder Alpha',
              isActive: true,
              accountLifecycleState: null,
              rescueTeamId: row.id,
              credential: { emailVerifiedAt: new Date() },
              rescueTeam: { id: row.id, isActive: true },
            },
          };
        }
        if (where.id === adminSession) {
          return {
            id: adminSession,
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
              rescueTeam: null,
            },
          };
        }
        return null;
      },
    },
  });

  return { makePrisma, responderId, adminId, responderSession, adminSession };
}

test('Rescue team availability and GPS telemetry persist across backend app restarts and reject (0, 0)', async () => {
  const store = createPersistentStoreDouble();
  const responderToken = generateToken(
    { id: store.responderId, role: UserRole.RESPONDER, displayName: 'Responder Alpha' },
    300,
    store.responderSession
  );
  const adminToken = generateToken(
    { id: store.adminId, role: UserRole.ADMIN, displayName: 'Admin' },
    300,
    store.adminSession
  );

  // Instance 1 (before restart): update availability and GPS location
  const app1 = createApp({ prismaClient: store.makePrisma() as never });
  const server1 = http.createServer(app1);
  server1.keepAliveTimeout = 0;
  await new Promise<void>(resolve => server1.listen(0, '127.0.0.1', resolve));
  const port1 = (server1.address() as net.AddressInfo).port;

  try {
    const availRes = await fetch(`http://127.0.0.1:${port1}/api/v1/rescue-teams/me/availability`, {
      method: 'PATCH',
      headers: {
        Connection: 'close',
        Authorization: `Bearer ${responderToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ availability: 'BUSY' }),
    });
    assert.equal(availRes.status, 200);

    const locRes = await fetch(`http://127.0.0.1:${port1}/api/v1/rescue-teams/me/location`, {
      method: 'POST',
      headers: {
        Connection: 'close',
        Authorization: `Bearer ${responderToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ latitude: 28.6255, longitude: 77.2199, accuracyMeters: 6.5 }),
    });
    assert.equal(locRes.status, 200);

    // Reject (0, 0) without clobbering stored GPS
    const zeroRes = await fetch(`http://127.0.0.1:${port1}/api/v1/rescue-teams/me/location`, {
      method: 'POST',
      headers: {
        Connection: 'close',
        Authorization: `Bearer ${responderToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ latitude: 0, longitude: 0 }),
    });
    assert.equal(zeroRes.status, 400);
  } finally {
    server1.close();
    server1.closeAllConnections?.();
    server1.unref();
  }

  // Instance 2 (fresh Express app & services simulating backend process restart)
  const app2 = createApp({ prismaClient: store.makePrisma() as never });
  const server2 = http.createServer(app2);
  server2.keepAliveTimeout = 0;
  await new Promise<void>(resolve => server2.listen(0, '127.0.0.1', resolve));
  const port2 = (server2.address() as net.AddressInfo).port;

  try {
    const meRes = await fetch(`http://127.0.0.1:${port2}/api/v1/rescue-teams/me`, {
      headers: { Connection: 'close', Authorization: `Bearer ${responderToken}` },
    });
    assert.equal(meRes.status, 200);
    const meBody = await meRes.json();
    assert.equal(meBody.data.availability, 'BUSY');
    assert.equal(meBody.data.latitude, 28.6255);
    assert.equal(meBody.data.longitude, 77.2199);
    assert.equal(meBody.data.accuracyMeters, 6.5);
    assert.ok(meBody.data.locationUpdatedAt);
    assert.ok(meBody.data.availabilityUpdatedAt);

    const liveRes = await fetch(`http://127.0.0.1:${port2}/api/v1/operations/live-locations`, {
      headers: { Connection: 'close', Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(liveRes.status, 200);
    const liveBody = await liveRes.json();
    assert.equal(liveBody.data.rescueTeams[0].availability, 'BUSY');
    assert.equal(liveBody.data.rescueTeams[0].latitude, 28.6255);
    assert.equal(liveBody.data.rescueTeams[0].longitude, 77.2199);
  } finally {
    server2.close();
    server2.closeAllConnections?.();
    server2.unref();
  }
});

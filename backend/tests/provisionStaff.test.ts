import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyPassword } from '../src/utils/password.js';
import { applyProvisionSpec, provisionSpecSchema } from '../scripts/provision-staff.js';

const validPassword = 'Valid-Staff-Passphrase-2026!';

test('provisionSpecSchema rejects passwords shorter than 15 characters and unlinked RESPONDER', () => {
  const shortPass = provisionSpecSchema.safeParse({
    staff: [{
      userId: '00000000-0000-0000-0000-000000000001',
      role: 'ADMIN',
      email: 'admin@example.org',
      password: 'too-short-14c!'
    }]
  });
  assert.equal(shortPass.success, false);

  const missingTeam = provisionSpecSchema.safeParse({
    staff: [{
      userId: '00000000-0000-0000-0000-000000000003',
      role: 'RESPONDER',
      email: 'responder@example.org',
      password: validPassword
    }]
  });
  assert.equal(missingTeam.success, false);
});

test('applyProvisionSpec hashes passwords with Argon2id, verifies email, links RESPONDER team, and grants explicit jurisdiction', async () => {
  const upsertedCreds: Array<{ userId: string; emailAddress: string; passwordHash: string; emailVerifiedAt: Date }> = [];
  const updatedUsers: Array<{ id: string; rescueTeamId: string }> = [];
  const upsertedGrants: Array<{ userId: string; role: string; jurisdictionKey: string; permission: string }> = [];
  let incidentsScoped = 0;

  const mockTx = {
    user: {
      async findUnique({ where }: { where: { id: string } }) {
        if (where.id === '00000000-0000-0000-0000-000000000001') {
          return { id: where.id, role: 'ADMIN', isActive: true, accountLifecycleState: null, rescueTeamId: null, credential: null };
        }
        if (where.id === '00000000-0000-0000-0000-000000000003') {
          return { id: where.id, role: 'RESPONDER', isActive: true, accountLifecycleState: null, rescueTeamId: null, credential: null };
        }
        return null;
      },
      async update({ where, data }: { where: { id: string }; data: { rescueTeamId: string } }) {
        updatedUsers.push({ id: where.id, rescueTeamId: data.rescueTeamId });
        return { id: where.id, rescueTeamId: data.rescueTeamId };
      }
    },
    rescueTeam: {
      async findUnique({ where }: { where: { id: string } }) {
        return where.id === '10000000-0000-0000-0000-000000000001'
          ? { id: where.id, name: 'Team Alpha', isActive: true }
          : null;
      },
      async updateMany() {
        return { count: 1 };
      }
    },
    userCredential: {
      async findUnique() {
        return null;
      },
      async upsert({ create }: { create: { userId: string; emailAddress: string; passwordHash: string; emailVerifiedAt: Date } }) {
        upsertedCreds.push(create);
        return create;
      }
    },
    staffJurisdictionGrant: {
      async upsert({ create }: { create: { userId: string; role: string; jurisdictionKey: string; permission: string } }) {
        upsertedGrants.push(create);
        return create;
      }
    },
    incidentReport: {
      async updateMany({ data }: { data: { jurisdictionKey: string } }) {
        assert.equal(data.jurisdictionKey, 'delhi-ncr');
        incidentsScoped = 48;
        return { count: 48 };
      }
    }
  };

  const mockPrisma = {
    async $transaction<T>(fn: (tx: typeof mockTx) => Promise<T>) {
      return fn(mockTx);
    }
  };

  const result = await applyProvisionSpec(mockPrisma as never, {
    staff: [
      {
        userId: '00000000-0000-0000-0000-000000000001',
        role: 'ADMIN',
        email: 'admin@ORG.EXAMPLE',
        password: validPassword,
        grants: [{ jurisdictionKey: 'delhi-ncr', permissions: ['READ', 'LOCATION'], expiresInDays: 30 }]
      },
      {
        userId: '00000000-0000-0000-0000-000000000003',
        role: 'RESPONDER',
        email: 'responder@org.example',
        password: validPassword,
        rescueTeamId: '10000000-0000-0000-0000-000000000001'
      }
    ],
    scope: {
      jurisdictionKey: 'delhi-ncr',
      assignNullIncidents: true,
      rescueTeamIds: ['10000000-0000-0000-0000-000000000001']
    }
  });

  assert.equal(upsertedCreds.length, 2);
  assert.equal(upsertedCreds[0].emailAddress, 'admin@org.example');
  assert.ok(upsertedCreds[0].emailVerifiedAt instanceof Date);
  assert.equal(await verifyPassword(validPassword, upsertedCreds[0].passwordHash), true);
  assert.deepEqual(updatedUsers, [{ id: '00000000-0000-0000-0000-000000000003', rescueTeamId: '10000000-0000-0000-0000-000000000001' }]);
  assert.equal(upsertedGrants.length, 2);
  assert.equal(result.scopedIncidents, incidentsScoped);
  assert.equal(result.scopedTeams, 1);

  const scopeOnlyResult = await applyProvisionSpec(mockPrisma as never, {
    responderTeamLinks: [{
      userId: '00000000-0000-0000-0000-000000000003',
      rescueTeamId: '10000000-0000-0000-0000-000000000001'
    }],
    grantAssignments: [{
      userId: '00000000-0000-0000-0000-000000000001',
      role: 'ADMIN',
      jurisdictionKey: 'delhi-ncr',
      permissions: ['READ', 'LOCATION', 'REVIEW', 'ASSIGN', 'NOTIFY'],
      expiresInDays: 365
    }],
    scope: {
      jurisdictionKey: 'delhi-ncr',
      assignNullIncidents: true,
      rescueTeamIds: ['10000000-0000-0000-0000-000000000001']
    }
  });
  assert.equal(scopeOnlyResult.provisionedUsers.length, 0);
  assert.equal(scopeOnlyResult.responderLinks.length, 1);
  assert.equal(scopeOnlyResult.directGrantCount, 5);
});

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import type { Prisma } from '@prisma/client';

function isMySqlError(code: string) {
  return (error: unknown) => {
    const prismaError = error as { code?: string; meta?: { code?: string } } | null;
    return prismaError?.code === 'P2010' && prismaError.meta?.code === code;
  };
}

async function assertCredentialConstraints(tx: Prisma.TransactionClient) {
  const userId = randomUUID();
  const otherUserId = randomUUID();
  const unknownId = randomUUID();
  await tx.$executeRaw`
    INSERT INTO users (id, updatedAt) VALUES (${userId}, NOW(3)), (${otherUserId}, NOW(3))
  `;

  const insertCredential = (id: string, email: string) => tx.$executeRaw`
    INSERT INTO user_credentials (userId, emailAddress, emailLookupKey, updatedAt)
    VALUES (${id}, ${email}, ${Buffer.from(email.toLowerCase(), 'ascii')}, NOW(3))
  `;
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1_000);
  const insertChallenge = (id: string, digest: Buffer) => tx.$executeRaw`
    INSERT INTO email_verification_challenges (userId, tokenDigest, expiresAt)
    VALUES (${id}, ${digest}, ${expiresAt})
  `;

  const address = `${userId}@example.invalid`;
  const otherAddress = `${otherUserId}@example.invalid`;
  const digest = Buffer.alloc(32, 1);
  const otherDigest = Buffer.alloc(32, 2);
  await assert.rejects(insertCredential(unknownId, `${unknownId}@example.invalid`), isMySqlError('1452'));
  await insertCredential(userId, address.toUpperCase());
  await assert.rejects(insertCredential(otherUserId, address), isMySqlError('1062'));
  await assert.rejects(insertCredential(userId, otherAddress), isMySqlError('1062'));
  await assert.rejects(insertChallenge(otherUserId, otherDigest), isMySqlError('1452'));
  await insertCredential(otherUserId, otherAddress);

  const credentials = await tx.$queryRaw<{ userId: string; passwordHash: string | null; emailVerifiedAt: Date | null }[]>`
    SELECT userId, passwordHash, emailVerifiedAt FROM user_credentials
    WHERE emailLookupKey = ${Buffer.from(address, 'ascii')}
  `;
  assert.deepEqual(credentials, [{ userId, passwordHash: null, emailVerifiedAt: null }]);

  await insertChallenge(userId, digest);
  await assert.rejects(insertChallenge(userId, otherDigest), isMySqlError('1062'));
  await assert.rejects(insertChallenge(otherUserId, digest), isMySqlError('1062'));
  assert.deepEqual(await tx.$queryRaw<{ digestHex: string; expiresAt: Date }[]>`
    SELECT HEX(tokenDigest) AS digestHex, expiresAt FROM email_verification_challenges WHERE userId = ${userId}
  `, [{ digestHex: digest.toString('hex'), expiresAt }]);

  await assert.rejects(tx.$executeRaw`DELETE FROM users WHERE id = ${userId}`, isMySqlError('1451'));
  assert.equal(await tx.$executeRaw`DELETE FROM user_credentials WHERE userId = ${userId}`, 1);
  assert.deepEqual(await tx.$queryRaw`SELECT userId FROM email_verification_challenges WHERE userId = ${userId}`, []);
}

test('MySQL credential migrations and relationships on an approved disposable fixture', {
  skip: process.env.P1B02_RUN_LIVE_MYSQL !== '1' && 'Requires explicit P1B-02 live verification opt-in'
}, async () => {
  // Both fixture paths are prepared externally: migrate an empty schema, or upgrade 0_init with a legacy fixture.
  const { NODE_ENV, DATABASE_URL, P1B02_APPROVED_MYSQL_TARGET, P1B02_APPROVED_MYSQL_SERVER_UUID,
    P1B02_CREDENTIAL_FIXTURE, P1B02_LEGACY_USER_ID, P1B02_LEGACY_INCIDENT_ID } = process.env;
  const target = DATABASE_URL && URL.canParse(DATABASE_URL) ? new URL(DATABASE_URL) : undefined;
  const database = target?.pathname.slice(1);
  const serverUuid = P1B02_APPROVED_MYSQL_SERVER_UUID?.toLowerCase();
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
  assert.ok(NODE_ENV === 'test' && target?.protocol === 'mysql:' && target.hostname === '127.0.0.1'
    && target.href === DATABASE_URL && target.port && Number(target.port) > 0 && !target.search && !target.hash
    && /^resqsafe_cred_[a-z0-9_]{1,16}$/.test(target.username) && target.password
    && database && /^resqsafe_credential_test_[a-z0-9_]+$/.test(database)
    && P1B02_APPROVED_MYSQL_TARGET === `${target.host}/${database}` && serverUuid && uuid.test(serverUuid)
    && (P1B02_CREDENTIAL_FIXTURE === 'fresh' || P1B02_CREDENTIAL_FIXTURE === 'upgraded'),
  'Credentials tests require an approved loopback disposable database, dedicated login, server UUID and fixture');

  if (P1B02_CREDENTIAL_FIXTURE === 'upgraded') {
    assert.ok(P1B02_LEGACY_USER_ID && uuid.test(P1B02_LEGACY_USER_ID)
      && P1B02_LEGACY_INCIDENT_ID && uuid.test(P1B02_LEGACY_INCIDENT_ID), 'Provide the pre-upgrade synthetic user and incident IDs');
  }

  const { getPrismaClient, disconnectDatabase } = await import('../../src/db/client.js');
  const { createReadinessCheck } = await import('../../src/db/readiness.js');
  const prisma = getPrismaClient();
  try {
    const [identity] = await prisma.$queryRaw<{ database: string; serverUuid: string }[]>`
      SELECT DATABASE() AS \`database\`, @@server_uuid AS serverUuid
    `.catch(() => { throw new Error('Unable to verify the approved disposable MySQL identity'); });
    assert.equal(identity?.database, database);
    assert.equal(identity?.serverUuid?.toLowerCase(), serverUuid);

    assert.deepEqual(await prisma.$queryRaw<{ migrationName: string }[]>`
      SELECT migration_name AS migrationName FROM _prisma_migrations ORDER BY migration_name
    `, [{ migrationName: '0_init' }, { migrationName: '1_add_user_credentials' }]);
    assert.equal(await createReadinessCheck(() => prisma)(), true);

    const rollback = new Error('Rollback credential fixture writes');
    await assert.rejects(prisma.$transaction(async tx => {
      const [counts] = await tx.$queryRaw<{ credentials: bigint; challenges: bigint }[]>`
        SELECT (SELECT COUNT(*) FROM user_credentials) AS credentials,
          (SELECT COUNT(*) FROM email_verification_challenges) AS challenges
      `;
      assert.deepEqual(counts, { credentials: 0n, challenges: 0n });

      if (P1B02_CREDENTIAL_FIXTURE === 'fresh') {
        assert.equal(await tx.user.count(), 0);
        assert.equal(await tx.incidentReport.count(), 0);
      } else {
        // The disabled OPERATOR is both the reporter and a status-history actor before the upgrade.
        const user = await tx.user.findUnique({ where: { id: P1B02_LEGACY_USER_ID }, select: { id: true, role: true, isActive: true } });
        assert.deepEqual(user, { id: P1B02_LEGACY_USER_ID, role: 'OPERATOR', isActive: false });
        const incident = await tx.incidentReport.findUnique({
          where: { id: P1B02_LEGACY_INCIDENT_ID },
          select: { id: true, reporterId: true, statusHistory: { select: { changedByUserId: true } } }
        });
        assert.equal(incident?.id, P1B02_LEGACY_INCIDENT_ID);
        assert.equal(incident?.reporterId, P1B02_LEGACY_USER_ID);
        assert.ok(incident?.statusHistory.some(history => history.changedByUserId === P1B02_LEGACY_USER_ID));
      }

      await assertCredentialConstraints(tx);
      throw rollback;
    }, { timeout: 10_000 }), error => error === rollback);
  } finally {
    await disconnectDatabase();
  }
});

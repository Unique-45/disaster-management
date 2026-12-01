import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import test from 'node:test';

test('MySQL readiness against an approved disposable fixture', {
  skip: process.env.P1B01_RUN_LIVE_MYSQL !== '1' && 'Requires explicit P1B-01 live verification opt-in'
}, async () => {
  // Check explicit process settings before importing modules that load .env.
  const { NODE_ENV, DATABASE_URL, P1B01_APPROVED_MYSQL_TARGET, P1B01_APPROVED_MYSQL_SERVER_UUID,
    P1B01_EXPECTED_READY_STATUS, P1B02_READINESS_FIXTURE } = process.env;
  const target = DATABASE_URL && URL.canParse(DATABASE_URL) ? new URL(DATABASE_URL) : undefined;
  const port = Number(target?.port);
  const database = target?.pathname.slice(1);
  const expectedServerUuid = P1B01_APPROVED_MYSQL_SERVER_UUID?.toLowerCase();
  assert.ok(NODE_ENV === 'test' && target?.protocol === 'mysql:' && target.hostname === '127.0.0.1'
    && target.href === DATABASE_URL
    && target.port && port >= 1 && port <= 65535 && !target.search && !target.hash
    && /^resqsafe_readiness_[a-z0-9_]{1,13}$/.test(target.username) && target.password
    && database && /^resqsafe_readiness_test_[a-z0-9_]+$/.test(database)
    && P1B01_APPROVED_MYSQL_TARGET === `${target.host}/${database}`
    && expectedServerUuid && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(expectedServerUuid)
    && (P1B01_EXPECTED_READY_STATUS === '200' || P1B01_EXPECTED_READY_STATUS === '503'),
  'Live readiness requires test mode, an explicitly approved loopback disposable target and server UUID, '
    + 'dedicated credentials, and the expected readiness status');
  if (P1B02_READINESS_FIXTURE !== undefined) {
    const statuses = new Map([
      ['initial', '200'], ['migrated', '200'], ['missing-credential-index', '503'], ['wrong-challenge-fk', '503']
    ]);
    assert.equal(statuses.get(P1B02_READINESS_FIXTURE), P1B01_EXPECTED_READY_STATUS,
      'Select the expected status for the externally prepared readiness fixture');
  }

  const { disconnectDatabase, getPrismaClient } = await import('../../src/db/client.js');
  try {
    const prisma = getPrismaClient();
    const identity = await prisma.$transaction(tx =>
      tx.$queryRaw<{ databaseName: string; serverUuid: string }[]>`
        SELECT /*+ MAX_EXECUTION_TIME(250) */ DATABASE() AS databaseName, @@server_uuid AS serverUuid
      `, { maxWait: 500, timeout: 1_500 }).catch(() => {
      throw new Error('Unable to verify the approved disposable MySQL identity');
    });
    assert.ok(identity.length === 1 && identity[0].databaseName === database
      && identity[0].serverUuid?.toLowerCase() === expectedServerUuid,
    'MySQL identity differs from the approved disposable fixture');

    if (P1B02_READINESS_FIXTURE !== undefined) {
      const migrationNames = ['0_init'];
      if (P1B02_READINESS_FIXTURE !== 'initial') {
        migrationNames.push('1_add_user_credentials');
      }
      const expectedHistory = migrationNames.map(migrationName => ({
        migrationName,
        checksum: createHash('sha256').update(readFileSync(
          new URL(`../../prisma/migrations/${migrationName}/migration.sql`, import.meta.url)
        )).digest('hex')
      }));
      const history = await prisma.$queryRaw<{ migrationName: string; checksum: string }[]>`
        SELECT migration_name AS migrationName, checksum FROM _prisma_migrations
        WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name
      `;
      assert.deepEqual(history, expectedHistory);

      if (P1B02_READINESS_FIXTURE === 'missing-credential-index') {
        const indexes = await prisma.$queryRaw<unknown[]>`
          SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_credentials'
          GROUP BY INDEX_NAME
          HAVING COUNT(*) = 1 AND MAX(NON_UNIQUE) = 0 AND MAX(SUB_PART) IS NULL
            AND MIN(COLUMN_NAME) = 'emailLookupKey'
        `;
        assert.deepEqual(indexes, [], 'Fixture must lack full-column email uniqueness');
      }
      if (P1B02_READINESS_FIXTURE === 'wrong-challenge-fk') {
        const [rule] = await prisma.$queryRaw<{ deleteRule: string }[]>`
          SELECT DELETE_RULE AS deleteRule FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS
          WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'email_verification_challenges'
            AND CONSTRAINT_NAME = 'email_verification_challenges_userId_fkey'
        `;
        assert.equal(rule?.deleteRule, 'RESTRICT', 'Fixture must have the wrong challenge deletion rule');
      }
    }

    const { createApp } = await import('../../src/app.js');
    const server = createServer(createApp());
    const requestId = 'readiness-live-mysql';
    const listening = once(server, 'listening');
    server.listen(0, '127.0.0.1');
    await listening;
    try {
      const address = server.address();
      assert.ok(address && typeof address !== 'string');
      const baseUrl = `http://127.0.0.1:${address.port}`;
      const headers = { 'x-request-id': requestId };
      const liveness = await fetch(`${baseUrl}/api/health`, { headers });
      const readiness = await fetch(`${baseUrl}/api/ready`, { headers });

      assert.equal(liveness.status, 200);
      assert.equal(liveness.headers.get('x-request-id'), requestId);
      assert.deepEqual(await liveness.json(), { success: true, data: { status: 'ok' }, requestId });
      assert.equal(readiness.status, Number(P1B01_EXPECTED_READY_STATUS));
      assert.equal(readiness.headers.get('cache-control'), 'no-store');
      assert.equal(readiness.headers.get('x-request-id'), requestId);
      const expected = P1B01_EXPECTED_READY_STATUS === '200'
        ? { success: true, data: { status: 'ready' }, requestId }
        : {
          success: false,
          error: { code: 'SERVICE_UNAVAILABLE', message: 'Service temporarily unavailable', details: [] },
          requestId
        };
      assert.deepEqual(await readiness.json(), expected);
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  } finally {
    // The suite only reads. Cleanup consists of disconnecting the shared client.
    await disconnectDatabase().catch(() => {
      throw new Error('Unable to disconnect the readiness test client');
    });
  }
});

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import test, { after } from 'node:test';
import type { Prisma, PrismaClient } from '@prisma/client';
import { createApp } from '../src/app.js';
import { checkDatabaseConnection, getPrismaClient } from '../src/db/client.js';
import { loadConfig } from '../src/config/env.js';
import { createReadinessCheck } from '../src/db/readiness.js';

const isolatedFlags = [
  'STAFF_JURISDICTION_STAGING',
  'NEARBY_INBOX_ENABLED',
  'GROUND_REPORTS_ENABLED',
  'COMMUNICATION_ENABLED',
  'RELIEF_EXERCISES_ENABLED',
  'MISSING_PERSON_EXERCISES_ENABLED',
  'AREA_EXERCISES_ENABLED',
  'EMERGENCY_TRIAGE_ENABLED',
  'RESQ_LOCAL_DEMO'
] as const;
const savedFlags = Object.fromEntries(isolatedFlags.map(k => [k, process.env[k]]));
for (const k of isolatedFlags) delete process.env[k];
after(() => {
  for (const k of isolatedFlags) {
    if (savedFlags[k] !== undefined) process.env[k] = savedFlags[k];
    else delete process.env[k];
  }
});

test('Database configuration loads default or configured DATABASE_URL in test mode', () => {
  const config = loadConfig({ NODE_ENV: 'test', PORT: '3000' });
  assert.equal(typeof config.databaseUrl, 'string');
  assert.match(config.databaseUrl, /^mysql:\/\//);
});

test('Database configuration enforces DATABASE_URL in production mode', () => {
  assert.throws(
    () => loadConfig({ NODE_ENV: 'production', PORT: '3000', DATABASE_URL: '' }),
    /DATABASE_URL is required in production mode/
  );
});

test('Prisma Client initializes with all 8 core models from DATABASE_SCHEMA.md', () => {
  const prisma = getPrismaClient();

  assert.ok(prisma.user, 'User model delegate must exist');
  assert.ok(prisma.incidentReport, 'IncidentReport model delegate must exist');
  assert.ok(prisma.incidentStatusHistory, 'IncidentStatusHistory model delegate must exist');
  assert.ok(prisma.roadClosure, 'RoadClosure model delegate must exist');
  assert.ok(prisma.assistanceOffer, 'AssistanceOffer model delegate must exist');
  assert.ok(prisma.rescueTeam, 'RescueTeam model delegate must exist');
  assert.ok(prisma.rescueAssignment, 'RescueAssignment model delegate must exist');
  assert.ok(prisma.weatherAlert, 'WeatherAlert model delegate must exist');
});

test('Background database failures are logged once without an HTTP request ID or raw details', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const query = t.mock.fn(async () => {
    throw new Error('mysql://test-user:private-password@private-host/db; sample@example.invalid; SELECT private_column');
  });
  const prisma = { $queryRaw: query } as unknown as Pick<PrismaClient, '$queryRaw'>;

  assert.equal(await checkDatabaseConnection(prisma), false);
  assert.equal(query.mock.callCount(), 1);
  assert.equal(log.mock.callCount(), 1);
  assert.equal(log.mock.calls[0].arguments.length, 1);
  assert.deepEqual(JSON.parse(String(log.mock.calls[0].arguments[0])), {
    event: 'database_failure',
    operation: 'connection_check',
    code: 'DATABASE_CONNECTION_CHECK_FAILED',
    context: 'background'
  });
});

function migrationFixture(migrationName: string) {
  const sql = readFileSync(new URL(`../prisma/migrations/${migrationName}/migration.sql`, import.meta.url), 'utf8');
  return {
    sql,
    record: {
      migrationName,
      checksum: createHash('sha256').update(sql).digest('hex'),
      finishedAt: new Date('2026-10-26T12:00:00Z'),
      rolledBackAt: null
    }
  };
}

const initialMigration = migrationFixture('0_init');
const credentialMigration = migrationFixture('1_add_user_credentials');
const a4Migration = migrationFixture('2_add_registration_state_and_auth_abuse');
const appliedMigration = initialMigration.record;
const migratedHistory = [appliedMigration, credentialMigration.record];

function columnsFromMigration(sql: string) {
  return [...sql.matchAll(/CREATE TABLE `(\w+)` \(\n([\s\S]*?)\n\)/g)]
    .flatMap(([, tableName, definition]) => [...definition.matchAll(/^    `(\w+)` ([A-Z]+)(?:\((\d+)\))?[^\n]*/gm)]
      .map(([line, columnName, type, length]) => ({
        tableName,
        columnName,
        dataType: type.toLowerCase(),
        columnType: length ? `${type.toLowerCase()}(${length})` : type.toLowerCase(),
        characterLength: type === 'VARCHAR' ? BigInt(length) : null,
        characterSet: type === 'VARCHAR' ? 'utf8mb4' : null,
        nullable: line.includes('NOT NULL') ? 'NO' : 'YES'
      })));
}

const schemaColumns = columnsFromMigration(initialMigration.sql);
const migratedColumns = [...schemaColumns, ...columnsFromMigration(credentialMigration.sql)];
const credentialIndexes = [
  { tableName: 'user_credentials', columnName: 'userId', indexName: 'PRIMARY' },
  { tableName: 'user_credentials', columnName: 'emailLookupKey', indexName: 'email_key' },
  { tableName: 'email_verification_challenges', columnName: 'userId', indexName: 'PRIMARY' },
  { tableName: 'email_verification_challenges', columnName: 'tokenDigest', indexName: 'digest_key' }
];
const credentialForeignKeys = [
  { tableName: 'user_credentials', columnName: 'userId', referencedTable: 'users', referencedColumn: 'id', deleteRule: 'RESTRICT' },
  { tableName: 'email_verification_challenges', columnName: 'userId', referencedTable: 'user_credentials', referencedColumn: 'userId', deleteRule: 'CASCADE' }
];

type Probe = 'connection' | 'migrations' | 'columns' | 'unique' | 'foreignKey' | 'credentialIndexes' | 'credentialForeignKeys' | 'a4Indexes' | 'a4Checks';

function readinessFixture(overrides: Partial<Record<Probe, () => unknown[] | Promise<unknown[]>>> = {}) {
  const calls: string[] = [];
  const responses = {
    connection: () => [{ reachable: 1n }],
    migrations: () => [appliedMigration],
    columns: () => schemaColumns,
    unique: () => [{ INDEX_NAME: 'incident_reports_clientSubmissionId_key' }],
    foreignKey: () => [{ CONSTRAINT_NAME: 'incident_status_history_incidentId_fkey' }],
    credentialIndexes: () => credentialIndexes,
    credentialForeignKeys: () => credentialForeignKeys,
    a4Indexes: () => [
      { indexName: 'PRIMARY', columnsInOrder: 'scope,keyDigest', nonUnique: 0 },
      { indexName: 'expiry', columnsInOrder: 'expiresAt', nonUnique: 1 }
    ],
    a4Checks: () => [
      { tableName: 'users', checkName: 'users_account_lifecycle_check' },
      { tableName: 'auth_abuse_buckets', checkName: 'auth_abuse_buckets_events_check' }
    ],
    ...overrides
  };
  const queryNames = [
    ['AS reachable', 'connection'],
    ['FROM _prisma_migrations', 'migrations'],
    ['FROM INFORMATION_SCHEMA.COLUMNS', 'columns'],
    ['MIN(COLUMN_NAME)', 'credentialIndexes'],
    ['MIN(k.REFERENCED_TABLE_NAME)', 'credentialForeignKeys'],
    ['AS columnsInOrder', 'a4Indexes'],
    ['AS checkName', 'a4Checks'],
    ['FROM INFORMATION_SCHEMA.STATISTICS', 'unique'],
    ['FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE', 'foreignKey']
  ] as const;
  const prisma = {
    async $transaction(callback: (db: Prisma.TransactionClient) => Promise<boolean>, options: unknown) {
      assert.deepEqual(options, { maxWait: 500, timeout: 1_500 });
      return callback({
        async $queryRaw(sql: TemplateStringsArray) {
          const query = sql.join('');
          assert.match(query, /MAX_EXECUTION_TIME\(250\)/);
          const match = queryNames.find(([signature]) => query.includes(signature));
          assert.ok(match, 'unexpected readiness query');
          const [, name] = match;
          calls.push(name);
          return responses[name]();
        }
      } as unknown as Prisma.TransactionClient);
    }
  } as unknown as Pick<PrismaClient, '$transaction'>;
  return { calls, prisma };
}

test('Readiness requires connectivity, the repository checksum, the schema and the required constraints', async () => {
  const { calls, prisma } = readinessFixture();
  assert.equal(await createReadinessCheck(() => prisma)(), true);
  assert.deepEqual(calls, ['connection', 'migrations', 'columns', 'unique', 'foreignKey']);
});

const migrated = { migrations: () => migratedHistory, columns: () => migratedColumns };

test('Readiness requires the exact A4 migration and abuse controls when A4 is requested', async () => {
  const columns = [...migratedColumns, ...columnsFromMigration(a4Migration.sql).map(column => column.columnName === 'scope'
    ? { ...column, columnType: "enum('REGISTRATION_SOURCE','VERIFICATION_MAILBOX')" } : column),
    { tableName: 'users', columnName: 'accountLifecycleState', dataType: 'enum', nullable: 'YES',
      columnType: "enum('PENDING_EMAIL_VERIFICATION','VERIFIED_AWAITING_ACTIVATION','ADMIN_DEACTIVATED')" }];
  const a4 = { migrations: () => [...migratedHistory, a4Migration.record],
    columns: () => columns.map(column => ({ ...column, engine: 'InnoDB' })) };
  const probe = (overrides: Parameters<typeof readinessFixture>[0]) =>
    createReadinessCheck(() => readinessFixture(overrides).prisma, undefined, true)();
  assert.equal(await probe(a4), true);
  assert.equal(await probe(migrated), false);
  assert.equal(await probe({ ...a4, migrations: () => [...migratedHistory, { ...a4Migration.record, checksum: '0'.repeat(64) }] }), false);
  assert.equal(await probe({ ...a4, a4Indexes: () => [] }), false);
  assert.equal(await probe({ ...a4, a4Checks: () => [] }), false);
  assert.equal(await probe({ ...a4, columns: () => a4.columns().map(column => column.tableName === 'auth_abuse_buckets'
    ? { ...column, engine: 'MyISAM' } : column) }), false);
});

test('Readiness accepts the credential migration and checks both credential table constraints', async () => {
  const { calls, prisma } = readinessFixture({ ...migrated, migrations: () => [...migratedHistory].reverse() });
  assert.equal(await createReadinessCheck(() => prisma)(), true);
  assert.deepEqual(calls, ['connection', 'migrations', 'columns', 'unique', 'foreignKey', 'credentialIndexes', 'credentialForeignKeys']);
});

const failureCases: {
  name: string;
  overrides: Parameters<typeof readinessFixture>[0];
  lastQuery: string;
}[] = [
  {
    name: 'connection fails with a raw database error',
    overrides: { connection: () => { throw new Error('mysql://synthetic:private@example.invalid'); } },
    lastQuery: 'connection'
  },
  {
    name: 'migration metadata cannot be read',
    overrides: { migrations: () => { throw new Error('synthetic missing or denied migration table'); } },
    lastQuery: 'migrations'
  },
  { name: 'migration record is missing', overrides: { migrations: () => [] }, lastQuery: 'migrations' },
  {
    name: 'migration is incomplete',
    overrides: { migrations: () => [{ ...appliedMigration, finishedAt: null }] },
    lastQuery: 'migrations'
  },
  {
    name: 'migration was rolled back',
    overrides: { migrations: () => [{ ...appliedMigration, rolledBackAt: appliedMigration.finishedAt }] },
    lastQuery: 'migrations'
  },
  {
    name: 'migration checksum differs',
    overrides: { migrations: () => [{ ...appliedMigration, checksum: '0'.repeat(64) }] },
    lastQuery: 'migrations'
  },
  {
    name: 'migration history contains an unexpected record',
    overrides: { migrations: () => [appliedMigration, { ...appliedMigration, migrationName: 'another_release' }] },
    lastQuery: 'migrations'
  },
  {
    name: 'a third migration record is present',
    overrides: { migrations: () => [...migratedHistory, appliedMigration] },
    lastQuery: 'migrations'
  },
  {
    name: 'the credential migration is present without 0_init',
    overrides: { migrations: () => [credentialMigration.record] },
    lastQuery: 'migrations'
  },
  {
    name: 'the credential migration checksum differs',
    overrides: { migrations: () => [appliedMigration, { ...credentialMigration.record, checksum: 'f'.repeat(64) }] },
    lastQuery: 'migrations'
  },
  {
    name: 'the credential migration is unfinished',
    overrides: { migrations: () => [appliedMigration, { ...credentialMigration.record, finishedAt: null }] },
    lastQuery: 'migrations'
  },
  {
    name: 'the credential migration record is rolled back',
    overrides: { migrations: () => [appliedMigration, { ...credentialMigration.record, rolledBackAt: new Date() }] },
    lastQuery: 'migrations'
  },
  {
    name: 'required table is missing',
    overrides: { columns: () => schemaColumns.filter(column => column.tableName !== 'incident_status_history') },
    lastQuery: 'columns'
  },
  {
    name: 'required column is missing',
    overrides: { columns: () => schemaColumns.filter(column => column.columnName !== 'receivedAt') },
    lastQuery: 'columns'
  },
  {
    name: 'photoReference cannot store the supported length',
    overrides: { columns: () => schemaColumns.map(column =>
      column.columnName === 'photoReference' ? { ...column, characterLength: 190n } : column) },
    lastQuery: 'columns'
  },
  {
    name: 'photoReference cannot store supplementary Unicode code points',
    overrides: { columns: () => schemaColumns.map(column =>
      column.columnName === 'photoReference' ? { ...column, characterSet: 'utf8mb3' } : column) },
    lastQuery: 'columns'
  },
  { name: 'submission ID uniqueness is missing', overrides: { unique: () => [] }, lastQuery: 'unique' },
  { name: 'incident history foreign key is missing', overrides: { foreignKey: () => [] }, lastQuery: 'foreignKey' },
  {
    name: 'the initial state contains unrecorded credential tables',
    overrides: { columns: () => migratedColumns }, lastQuery: 'columns'
  },
  {
    name: 'a migrated credential table is missing',
    overrides: { ...migrated, columns: () => migratedColumns.filter(column => column.tableName !== 'user_credentials') },
    lastQuery: 'columns'
  },
  {
    name: 'the migrated token digest is not fixed-width binary',
    overrides: { ...migrated, columns: () => migratedColumns.map(column =>
      column.columnName === 'tokenDigest' ? { ...column, columnType: 'varbinary(32)' } : column) },
    lastQuery: 'columns'
  },
  {
    name: 'the migrated password hash is not nullable',
    overrides: { ...migrated, columns: () => migratedColumns.map(column =>
      column.columnName === 'passwordHash' ? { ...column, nullable: 'NO' } : column) },
    lastQuery: 'columns'
  },
  {
    name: 'the migrated schema is missing unique email lookup',
    overrides: { ...migrated, credentialIndexes: () => credentialIndexes.filter(index => index.columnName !== 'emailLookupKey') },
    lastQuery: 'credentialIndexes'
  },
  {
    name: 'the migrated challenge table lacks a userId primary key',
    overrides: { ...migrated, credentialIndexes: () => credentialIndexes.filter(index =>
      index.tableName !== 'email_verification_challenges' || index.indexName !== 'PRIMARY') },
    lastQuery: 'credentialIndexes'
  },
  {
    name: 'the migrated credential foreign key is missing',
    overrides: { ...migrated, credentialForeignKeys: () => credentialForeignKeys.slice(1) },
    lastQuery: 'credentialForeignKeys'
  },
  {
    name: 'the migrated challenge foreign key has the wrong delete rule',
    overrides: { ...migrated, credentialForeignKeys: () => credentialForeignKeys.map(key =>
      ({ ...key, deleteRule: 'RESTRICT' })) }, lastQuery: 'credentialForeignKeys'
  },
  {
    name: 'the migrated schema lacks the existing incident submission constraint',
    overrides: { ...migrated, unique: () => [] }, lastQuery: 'unique'
  }
];

for (const { name, overrides, lastQuery } of failureCases) {
  test(`Readiness fails closed when ${name}`, async () => {
    const { calls, prisma } = readinessFixture(overrides);
    assert.equal(await createReadinessCheck(() => prisma)(), false);
    assert.equal(calls.at(-1), lastQuery);
  });
}

test('HTTP readiness sanitizes credential inspection errors and recovers without affecting liveness', { timeout: 3_000 }, async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  let recovered = false;
  const { calls, prisma } = readinessFixture({
    ...migrated,
    credentialForeignKeys: () => {
      if (!recovered) {
        throw new Error('private credential inspection detail');
      }
      return credentialForeignKeys;
    }
  });
  const app = createApp({ readinessCheck: createReadinessCheck(() => prisma) });
  const requestId = 'credential-readiness-test';
  const get = (url: string) => new Promise<{ status: number; cache: unknown; body: unknown }>(resolve => {
    const req = new IncomingMessage(new Socket());
    req.method = 'GET';
    req.url = url;
    req.headers['x-request-id'] = requestId;
    const res = new ServerResponse(req);
    // Exercise Express's request pipeline without binding a port.
    Object.defineProperty(res, 'end', {
      value(chunk: Buffer) {
        resolve({ status: res.statusCode, cache: res.getHeader('Cache-Control'), body: JSON.parse(chunk.toString()) });
        return res;
      }
    });
    app(req, res);
  });

  assert.deepEqual((await get('/api/health')).body, { success: true, data: { status: 'ok' }, requestId });
  assert.deepEqual(calls, []);
  assert.equal(log.mock.callCount(), 0);
  assert.deepEqual(await get('/api/ready'), {
    status: 503,
    cache: 'no-store',
    body: {
      success: false,
      error: { code: 'SERVICE_UNAVAILABLE', message: 'Service temporarily unavailable', details: [] },
      requestId
    }
  });
  assert.equal(calls.at(-1), 'credentialForeignKeys');
  recovered = true;
  assert.deepEqual(await get('/api/ready'), {
    status: 200, cache: 'no-store', body: { success: true, data: { status: 'ready' }, requestId }
  });
  assert.equal(log.mock.callCount(), 1);
  assert.equal(log.mock.calls[0].arguments.length, 1);
  assert.deepEqual(JSON.parse(String(log.mock.calls[0].arguments[0])), {
    event: 'database_failure',
    operation: 'readiness_probe',
    code: 'DATABASE_NOT_READY',
    context: 'http',
    requestIdSha256: createHash('sha256').update(requestId).digest('hex')
  });
});

test('Readiness coalesces probes through timeout and detects recovery after the query settles', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let rejectQuery!: (error: Error) => void;
  const stalled = new Promise<never>((_, reject) => {
    rejectQuery = reject;
  });
  let recovering = false;
  const { calls, prisma } = readinessFixture({
    connection: () => recovering ? [{ reachable: 1n }] : stalled
  });
  const check = createReadinessCheck(() => prisma);

  const first = check();
  assert.equal(check(), first);
  await Promise.resolve();
  assert.deepEqual(calls, ['connection']);
  t.mock.timers.tick(1_999);
  assert.equal(check(), first);
  t.mock.timers.tick(1);
  assert.equal(await first, false);
  assert.equal(await check(), false);
  assert.deepEqual(calls, ['connection']);

  rejectQuery(new Error('late private database error'));
  await new Promise<void>(resolve => setImmediate(resolve));
  recovering = true;
  assert.equal(await check(), true);
  assert.deepEqual(calls, ['connection', 'connection', 'migrations', 'columns', 'unique', 'foreignKey']);
});

test('production configuration rejects synthetic exercise mode', () => {
  assert.throws(
    () => loadConfig({ NODE_ENV: 'production', RESQ_LOCAL_DEMO: 'true' }),
    /RESQ_LOCAL_DEMO is unavailable in production/
  );
});

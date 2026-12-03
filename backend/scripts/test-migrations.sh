#!/usr/bin/env bash
# Exercises the full chain after a committed legacy record on socket-only MySQL.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
fixture="$(mktemp -d /tmp/resq-migrations.XXXXXXXX)"
sql() { mysql --no-defaults --socket="$fixture/mysql.sock" -uroot "$@"; }
cleanup() {
  mysqladmin --no-defaults --socket="$fixture/mysql.sock" -uroot shutdown >/dev/null 2>&1 || true
  if [ ! -S "$fixture/mysql.sock" ] && [ ! -e "$fixture/mysql.pid" ]; then rm -r -- "$fixture"; fi
}
trap cleanup EXIT
mkdir "$fixture/data" "$fixture/historical" "$fixture/historical/migrations"
mysqld --no-defaults --initialize-insecure --datadir="$fixture/data" >"$fixture/init.log" 2>&1
mysqld --no-defaults --daemonize --datadir="$fixture/data" --pid-file="$fixture/mysql.pid" \
  --socket="$fixture/mysql.sock" --log-error="$fixture/mysql.log" --skip-networking --mysqlx=OFF
[ "$(sql -Nse 'SELECT @@skip_networking')" = 1 ]
sql -e 'CREATE DATABASE resq_migration_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'
export NODE_ENV=test DOTENV_CONFIG_PATH=/dev/null
export DATABASE_URL="mysql://root@localhost/resq_migration_test?socket=$fixture/mysql.sock"
cp prisma/schema.prisma "$fixture/historical/schema.prisma"
cp prisma/migrations/migration_lock.toml "$fixture/historical/migrations/"
cp -R prisma/migrations/0_init "$fixture/historical/migrations/"
./node_modules/.bin/prisma validate
./node_modules/.bin/prisma migrate deploy --schema "$fixture/historical/schema.prisma"
sql resq_migration_test <<'SQL'
INSERT INTO users (id, role, isActive, updatedAt)
  VALUES ('00000000-0000-4000-8000-000000000001', 'OPERATOR', false, UTC_TIMESTAMP(3));
INSERT INTO incident_reports (id, clientSubmissionId, reporterId, incidentType, description, latitude, longitude, createdAt, updatedAt)
  VALUES ('00000000-0000-4000-8000-000000000002', 'legacy-fixture', '00000000-0000-4000-8000-000000000001',
    'FLOOD', 'Synthetic migration fixture', 28, 77, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3));
INSERT INTO incident_status_history (id, incidentId, newStatus, changedByUserId)
  VALUES ('legacy-history', '00000000-0000-4000-8000-000000000002', 'RECEIVED', '00000000-0000-4000-8000-000000000001');
SQL
./node_modules/.bin/prisma migrate deploy
./node_modules/.bin/prisma migrate deploy
./node_modules/.bin/prisma migrate status
mysqldump --no-defaults --socket="$fixture/mysql.sock" -uroot --single-transaction \
  --no-tablespaces --set-gtid-purged=OFF --skip-add-drop-table resq_migration_test >"$fixture/backup.sql"
# MySQL 8.4 can retain a trigger's terminal semicolon inside a versioned
# comment. Keep the external delimiter and leave internal statements intact.
sed -E 's/; (\*\/;;)$/ \1/' \
  "$fixture/backup.sql" >"$fixture/restore.sql"
sql -e 'CREATE DATABASE resq_migration_restore CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'
sql --binary-mode resq_migration_restore <"$fixture/restore.sql"
export RESQ_MIGRATION_RESTORE_URL="mysql://root@localhost/resq_migration_restore?socket=$fixture/mysql.sock"
node --import tsx --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
import { createReadinessCheck } from './src/db/readiness.ts';

const db = new PrismaClient();
const restored = new PrismaClient({ datasourceUrl: process.env.RESQ_MIGRATION_RESTORE_URL });
try {
  const migrations = (await readdir('prisma/migrations', { withFileTypes: true }))
    .filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
  const expected = await Promise.all(migrations.map(async migrationName => ({ migrationName,
    checksum: createHash('sha256').update(await readFile(`prisma/migrations/${migrationName}/migration.sql`)).digest('hex') })));
  const applied = await db.$queryRaw`SELECT migration_name AS migrationName, checksum FROM _prisma_migrations
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name`;
  assert.deepEqual(applied, expected);
  assert.equal(await createReadinessCheck(() => db, undefined, true)(), true);
  const legacy = await db.incidentReport.findUniqueOrThrow({ where: { clientSubmissionId: 'legacy-fixture' },
    include: { reporter: true, statusHistory: true } });
  assert.equal(legacy.reporter?.isActive, false);
  assert.equal(legacy.reporter?.role, 'OPERATOR');
  assert.equal(legacy.statusHistory[0]?.changedByUserId, legacy.reporter?.id);
  assert.equal(legacy.latitude, 28);
  assert.equal(legacy.longitude, 77);
  assert.equal(await createReadinessCheck(() => restored, undefined, true)(), true);
  assert.deepEqual(await restored.incidentReport.findUniqueOrThrow({ where: { clientSubmissionId: 'legacy-fixture' },
    include: { reporter: true, statusHistory: true } }), legacy);
  const triggers = client => client.$queryRaw`SELECT TRIGGER_NAME AS name, EVENT_OBJECT_TABLE AS subject,
    ACTION_TIMING AS timing, EVENT_MANIPULATION AS event, TRIM(TRAILING ';' FROM ACTION_STATEMENT) AS body
    FROM INFORMATION_SCHEMA.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE() ORDER BY TRIGGER_NAME`;
  const originalTriggers = await triggers(db);
  assert.ok(originalTriggers.length > 0);
  assert.deepEqual(await triggers(restored), originalTriggers);
  const indexes = await db.$queryRaw`SELECT INDEX_NAME AS name, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS fields
    FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'operational_case_settlements'
      AND NON_UNIQUE = 0 GROUP BY INDEX_NAME ORDER BY INDEX_NAME`;
  assert.deepEqual(indexes, [{ name: 'case_settlement_event_key', fields: 'source,eventId' },
    { name: 'case_settlement_reference_key', fields: 'source,reference' }, { name: 'PRIMARY', fields: 'caseId' }]);
  await assert.rejects(db.operationalCaseSettlement.create({ data: { caseId: 'missing-case', source: 'fixture',
    eventId: 'fixture', reference: 'fixture', digest: 'a'.repeat(64), amountMinor: 1, currency: 'INR', settledAt: new Date() } }),
  { code: 'P2003' });
  console.log(`${applied.length} migration checksums matched. Legacy history, repeated deploy, backup restore, readiness, settlement indexes and FK passed.`);
} finally {
  await Promise.all([db.$disconnect(), restored.$disconnect()]);
}
JS

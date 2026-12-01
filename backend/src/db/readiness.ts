import type { Prisma, PrismaClient } from '@prisma/client';
import { getPrismaClient } from './client.js';

export type ReadinessCheck = () => Promise<boolean>;

const READINESS_DEADLINE_MS = 2_000;
// SHA-256 of the LF bytes in the corresponding migration.sql files.
const INITIAL_MIGRATION_CHECKSUM = '73ef981fe72b9e1f67c77af8dfa2bcc578234728de790dbd5b1957722aa84129';
const CREDENTIAL_MIGRATION_CHECKSUM = '85b4ff3a908f2e8dedd0cad2cc9a3306cece293d89e71a1e454877ac956805f1';
const A4_MIGRATION_CHECKSUM = '9ab12fed034bd058634e401a397680078722e93d68810bb16e52cf1f519dc50c';

const additiveMigrations = [
  ['3_add_auth_sessions_and_team_scope', 'f6aa9bd075fe69b2ed9ed73979fb3a9aa10fc5fdea98a59faf15f21691bdb161'],
  ['4_add_explicit_unavailable_location', '8fbc03cb2855fd828e7957fd9f67ec98d7cdce3ea1f9148c05d390d78b1d7269'],
  ['5_add_demo_community_ledger', 'b89e2fd0df889aaf99706c47eef8166aec2ff081da63c0ddc3620cc07cecedc1'],
  ['6_add_demo_recognition_alias', '6bc3a438db603e647477de75ab6eb206fc61b4b0f0090bb8485438221b78ba1c'],
  ['7_enforce_login_attempt_window', '4b0e6fa25e09000b81791b6d2975d57ecac8d85b694f25d7996318a74cf47b29'],
  ['8_add_disaster_alerts', 'ed82740a89601c9a6f264ce16e8008e6209ba14653d907218f2e18946e536d4b'],
  ['9_add_ground_reports', 'd4e9b47fda1f889fdba837ad73f5689d6c752fcd5ed442b54ad4e87106b351cf'],
  ['9b_add_nearby_inbox', '4a2748e66d4b35ea4983b77cf7c406e0eeed430af8f6da1daebe82d2191360e7'],
  ['9c_link_community_listings', 'a6caae89f1aa6eae59f6635441338929a03a10958ae1a722b7604409582f53ae'],
  ['9d_add_intelligence_jobs', 'c8505d59e5caef17d9a42768f20aa89921766f12930f4640e87d6bd900083f60'],
  ['9e_add_report_review_outcomes', '96bf9156e129ee95305cbbf4242836fc1755a798615b834381338424ec96e560'],
  ['9f_add_citizen_activation', '70d001b5d6d01e69aa12882db6e95d93995d717099b8125360b759b998fe06e7']
] as const;

const requiredColumns = {
  users: {
    id: 'varchar', displayName: 'varchar', role: 'enum'
  },
  incident_reports: {
    id: 'varchar', clientSubmissionId: 'varchar', reporterId: 'varchar', incidentType: 'enum',
    description: 'text', latitude: 'double', longitude: 'double', severity: 'enum',
    createdAt: 'datetime', receivedAt: 'datetime', locationCapturedAt: 'datetime',
    locationSource: 'enum', photoReference: 'varchar', status: 'enum', verificationStatus: 'enum',
    updatedAt: 'datetime'
  },
  incident_status_history: {
    id: 'varchar', incidentId: 'varchar', previousStatus: 'enum', newStatus: 'enum',
    changedByUserId: 'varchar', reason: 'text', requestId: 'varchar', createdAt: 'datetime'
  }
};

const credentialColumns = {
  user_credentials: {
    userId: 'varchar(191)', emailAddress: 'varchar(254)', emailLookupKey: 'varbinary(254)',
    passwordHash: 'varchar(255)', emailVerifiedAt: 'datetime(3)', createdAt: 'datetime(3)',
    updatedAt: 'datetime(3)'
  },
  email_verification_challenges: {
    userId: 'varchar(191)', tokenDigest: 'binary(32)', expiresAt: 'datetime(3)'
  }
};

interface MigrationRow {
  migrationName: string;
  checksum: string;
  finishedAt: Date | null;
  rolledBackAt: Date | null;
}

interface ColumnRow {
  tableName: string;
  columnName: string;
  dataType: string;
  columnType: string;
  characterLength: bigint | number | null;
  characterSet: string | null;
  nullable: 'YES' | 'NO';
  engine: string;
}

function isAppliedMigration(row: MigrationRow | undefined, checksum: string): boolean {
  return row?.checksum === checksum
    && row.finishedAt instanceof Date && Number.isFinite(row.finishedAt.getTime())
    && row.rolledBackAt === null;
}

async function hasCredentialConstraints(db: Prisma.TransactionClient): Promise<boolean> {
  // Only whole-column, single-column unique indexes can establish these keys.
  const indexes = await db.$queryRaw<{ tableName: string; indexName: string; columnName: string }[]>`
    SELECT /*+ MAX_EXECUTION_TIME(250) */ TABLE_NAME AS tableName, INDEX_NAME AS indexName,
      MIN(COLUMN_NAME) AS columnName
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME IN ('user_credentials', 'email_verification_challenges')
    GROUP BY TABLE_NAME, INDEX_NAME
    HAVING COUNT(*) = 1 AND MAX(NON_UNIQUE) = 0 AND MAX(SUB_PART) IS NULL
  `;
  const hasUniqueKey = (tableName: string, columnName: string, primary: boolean) => indexes.some(index =>
    index.tableName === tableName && index.columnName === columnName
    && (!primary || index.indexName === 'PRIMARY')
  );
  if (!hasUniqueKey('user_credentials', 'userId', true)
    || !hasUniqueKey('user_credentials', 'emailLookupKey', false)
    || !hasUniqueKey('email_verification_challenges', 'userId', true)
    || !hasUniqueKey('email_verification_challenges', 'tokenDigest', false)) {
    return false;
  }

  const foreignKeys = await db.$queryRaw<{
    tableName: string; columnName: string; referencedTable: string; referencedColumn: string; deleteRule: string;
  }[]>`
    SELECT /*+ MAX_EXECUTION_TIME(250) */ k.TABLE_NAME AS tableName, MIN(k.COLUMN_NAME) AS columnName,
      MIN(k.REFERENCED_TABLE_NAME) AS referencedTable, MIN(k.REFERENCED_COLUMN_NAME) AS referencedColumn,
      r.DELETE_RULE AS deleteRule
    FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k
    JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r
      ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
        AND r.TABLE_NAME = k.TABLE_NAME
    WHERE k.TABLE_SCHEMA = DATABASE() AND k.REFERENCED_TABLE_SCHEMA = DATABASE()
      AND k.TABLE_NAME IN ('user_credentials', 'email_verification_challenges')
      AND r.UPDATE_RULE = 'CASCADE'
    GROUP BY k.TABLE_NAME, k.CONSTRAINT_NAME, r.DELETE_RULE
    HAVING COUNT(*) = 1
  `;
  const hasForeignKey = (tableName: string, referencedTable: string, referencedColumn: string, deleteRule: string) =>
    foreignKeys.some(key => key.tableName === tableName && key.columnName === 'userId'
      && key.referencedTable === referencedTable && key.referencedColumn === referencedColumn
      && key.deleteRule === deleteRule);
  return hasForeignKey('user_credentials', 'users', 'id', 'RESTRICT')
    && hasForeignKey('email_verification_challenges', 'user_credentials', 'userId', 'CASCADE');
}

async function hasA4Constraints(db: Prisma.TransactionClient): Promise<boolean> {
  const indexes = await db.$queryRaw<{ indexName: string; columnsInOrder: string; nonUnique: number | bigint }[]>`
    SELECT /*+ MAX_EXECUTION_TIME(250) */ INDEX_NAME AS indexName,
      GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS columnsInOrder, MAX(NON_UNIQUE) AS nonUnique
    FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'auth_abuse_buckets'
    GROUP BY INDEX_NAME HAVING MAX(SUB_PART) IS NULL
  `;
  const checks = await db.$queryRaw<{ tableName: string; checkName: string }[]>`
    SELECT /*+ MAX_EXECUTION_TIME(250) */ TABLE_NAME AS tableName, CONSTRAINT_NAME AS checkName
    FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND CONSTRAINT_TYPE = 'CHECK' AND ENFORCED = 'YES'
      AND (TABLE_NAME = 'users' OR TABLE_NAME = 'auth_abuse_buckets')
  `;
  return indexes.some(i => i.indexName === 'PRIMARY' && i.columnsInOrder === 'scope,keyDigest' && Number(i.nonUnique) === 0)
    && indexes.some(i => i.columnsInOrder === 'expiresAt')
    && checks.some(c => c.tableName === 'users' && c.checkName === 'users_account_lifecycle_check')
    && checks.some(c => c.tableName === 'auth_abuse_buckets' && c.checkName === 'auth_abuse_buckets_events_check');
}

async function inspectDatabase(db: Prisma.TransactionClient, requireA4: boolean): Promise<boolean> {
  const [connection] = await db.$queryRaw<{ reachable: number | bigint }[]>`
    SELECT /*+ MAX_EXECUTION_TIME(250) */ 1 AS reachable
  `;
  if (connection?.reachable !== 1 && connection?.reachable !== 1n) {
    return false;
  }

  const migrations = await db.$queryRaw<MigrationRow[]>`
    SELECT /*+ MAX_EXECUTION_TIME(250) */ migration_name AS migrationName, checksum,
      finished_at AS finishedAt, rolled_back_at AS rolledBackAt
    FROM _prisma_migrations
    LIMIT 16
  `;
  const initial = migrations.find(row => row.migrationName === '0_init');
  const credentials = migrations.find(row => row.migrationName === '1_add_user_credentials');
  const a4 = migrations.find(row => row.migrationName === '2_add_registration_state_and_auth_abuse');
  const credentialSchemaApplied = isAppliedMigration(credentials, CREDENTIAL_MIGRATION_CHECKSUM);
  const a4SchemaApplied = isAppliedMigration(a4, A4_MIGRATION_CHECKSUM);
  const appliedAdditions = additiveMigrations.map(([name, checksum]) =>
    isAppliedMigration(migrations.find(row => row.migrationName === name), checksum));
  const [sessionSchema, locationSchema, communitySchema, recognitionSchema, loginLimitSchema, disasterAlertSchema, groundReportSchema, nearbySchema, communityLinkSchema, intelligenceSchema, reviewOutcomeSchema, activationSchema] = appliedAdditions;
  if (!isAppliedMigration(initial, INITIAL_MIGRATION_CHECKSUM)
    || migrations.length !== 1 + Number(credentialSchemaApplied) + Number(a4SchemaApplied) + appliedAdditions.filter(Boolean).length
    || (sessionSchema && !a4SchemaApplied) || (locationSchema && !sessionSchema) || (communitySchema && !locationSchema)
    || (disasterAlertSchema && !loginLimitSchema) || (groundReportSchema && !disasterAlertSchema)
    || (activationSchema && !reviewOutcomeSchema)
    || (process.env.RESQ_DEMO_MAIL_DIR && !activationSchema)
    || (reviewOutcomeSchema && !intelligenceSchema)
    || (process.env.RESQ_LOCAL_DEMO === 'true' && !reviewOutcomeSchema)
    || (communityLinkSchema && !nearbySchema) || (intelligenceSchema && !communityLinkSchema)
    || ((process.env.EMERGENCY_TRIAGE_ENABLED === 'true' || process.env.GROUND_REPORTS_ENABLED === 'true') && !intelligenceSchema)
    || (nearbySchema && !groundReportSchema) || (process.env.NEARBY_INBOX_ENABLED === 'true' && !nearbySchema)
    || (process.env.GROUND_REPORTS_ENABLED === 'true' && !groundReportSchema)
    || (recognitionSchema && !communitySchema) || (loginLimitSchema && !recognitionSchema) || (process.env.RESQ_LOCAL_DEMO === 'true' && !loginLimitSchema)
    || (a4SchemaApplied && !credentialSchemaApplied) || (requireA4 && !a4SchemaApplied)) {
    return false;
  }

  const columns = await db.$queryRaw<ColumnRow[]>`
    SELECT /*+ MAX_EXECUTION_TIME(250) */ c.TABLE_NAME AS tableName, c.COLUMN_NAME AS columnName,
      c.DATA_TYPE AS dataType, c.COLUMN_TYPE AS columnType, c.CHARACTER_MAXIMUM_LENGTH AS characterLength,
      c.CHARACTER_SET_NAME AS characterSet, c.IS_NULLABLE AS nullable, t.ENGINE AS engine
    FROM INFORMATION_SCHEMA.COLUMNS c
    JOIN INFORMATION_SCHEMA.TABLES t
      ON t.TABLE_SCHEMA = c.TABLE_SCHEMA AND t.TABLE_NAME = c.TABLE_NAME
    WHERE c.TABLE_SCHEMA = DATABASE() AND t.TABLE_TYPE = 'BASE TABLE'
      AND c.TABLE_NAME IN ('users', 'incident_reports', 'incident_status_history',
        'user_credentials', 'email_verification_challenges', 'auth_abuse_buckets',
        'auth_sessions', 'community_rewards', 'citizen_activations')
  `;
  const columnsByName = new Map(columns.map(column => [`${column.tableName}.${column.columnName}`, column]));
  const hasRequiredColumns = Object.entries(requiredColumns).every(([table, fields]) =>
    Object.entries(fields).every(([field, type]) => {
      const column = columnsByName.get(`${table}.${field}`);
      return column?.dataType === type
        && (type !== 'varchar' || (Number(column.characterLength) >= 191 && column.characterSet === 'utf8mb4'));
    })
  );
  if (activationSchema && ['adminId', 'userId', 'requestId', 'activatedAt'].some(
    name => !columnsByName.has(`citizen_activations.${name}`)
  )) return false;
  if ((sessionSchema && (columnsByName.get('auth_sessions.id')?.dataType !== 'varchar' ||
      columnsByName.get('users.rescueTeamId')?.nullable !== 'YES')) ||
      (locationSchema && (columnsByName.get('incident_reports.latitude')?.nullable !== 'YES' ||
        columnsByName.get('incident_reports.longitude')?.nullable !== 'YES' ||
        columnsByName.get('incident_reports.locationAccuracyMeters')?.dataType !== 'double')) ||
      (communitySchema && columnsByName.get('community_rewards.points')?.dataType !== 'int') ||
      (recognitionSchema && columnsByName.get('users.recognitionAlias')?.nullable !== 'YES')) return false;
  if (!hasRequiredColumns
    || columnsByName.get('incident_reports.clientSubmissionId')?.nullable !== 'NO'
    || columnsByName.get('incident_reports.photoReference')?.nullable !== 'YES'
    || columnsByName.get('incident_status_history.incidentId')?.nullable !== 'NO') {
    return false;
  }

  if (credentialSchemaApplied) {
    const hasCredentialColumns = Object.entries(credentialColumns).every(([table, fields]) =>
      Object.entries(fields).every(([field, type]) => {
        const column = columnsByName.get(`${table}.${field}`);
        const nullable = field === 'passwordHash' || field === 'emailVerifiedAt';
        return column?.columnType === type && column.nullable === (nullable ? 'YES' : 'NO')
          && (!type.startsWith('varchar(') || column.characterSet === 'utf8mb4');
      })
    );
    if (!hasCredentialColumns) {
      return false;
    }
  } else if (columns.some(column => Object.hasOwn(credentialColumns, column.tableName))) {
    // A partial or manually applied credential schema is not the initial state.
    return false;
  }

  const lifecycle = columnsByName.get('users.accountLifecycleState');
  const abuseColumns = {
    scope: sessionSchema
      ? "enum('REGISTRATION_SOURCE','VERIFICATION_MAILBOX','LOGIN_MAILBOX')"
      : "enum('REGISTRATION_SOURCE','VERIFICATION_MAILBOX')",
    keyDigest: 'binary(32)', events: 'json', expiresAt: 'datetime(3)'
  };
  if (a4SchemaApplied) {
    if (lifecycle?.columnType !== "enum('PENDING_EMAIL_VERIFICATION','VERIFIED_AWAITING_ACTIVATION','ADMIN_DEACTIVATED')"
      || lifecycle.nullable !== 'YES' || ['users.id', 'user_credentials.userId', 'email_verification_challenges.userId',
        'auth_abuse_buckets.scope'].some(key => columnsByName.get(key)?.engine !== 'InnoDB')
      || !Object.entries(abuseColumns).every(([field, type]) => {
        const column = columnsByName.get(`auth_abuse_buckets.${field}`);
        return column?.columnType === type && column.nullable === 'NO';
      }) || !await hasA4Constraints(db)) return false;
  } else if (lifecycle || columns.some(column => column.tableName === 'auth_abuse_buckets')) {
    return false;
  }

  // A composite or prefix index does not enforce uniqueness of the whole submission ID.
  const uniqueIndexes = await db.$queryRaw<unknown[]>`
    SELECT /*+ MAX_EXECUTION_TIME(250) */ INDEX_NAME
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'incident_reports'
    GROUP BY INDEX_NAME
    HAVING MAX(NON_UNIQUE) = 0 AND COUNT(*) = 1
      AND MAX(CASE WHEN COLUMN_NAME = 'clientSubmissionId' AND SUB_PART IS NULL THEN 1 ELSE 0 END) = 1
    LIMIT 1
  `;
  if (uniqueIndexes.length !== 1) {
    return false;
  }

  const historyForeignKeys = await db.$queryRaw<unknown[]>`
    SELECT /*+ MAX_EXECUTION_TIME(250) */ k.CONSTRAINT_NAME
    FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k
    JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r
      ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
        AND r.TABLE_NAME = k.TABLE_NAME
    WHERE k.TABLE_SCHEMA = DATABASE() AND k.TABLE_NAME = 'incident_status_history'
      AND r.UPDATE_RULE = 'CASCADE' AND r.DELETE_RULE = 'CASCADE'
    GROUP BY k.CONSTRAINT_NAME
    HAVING COUNT(*) = 1 AND MAX(CASE WHEN k.COLUMN_NAME = 'incidentId'
      AND k.REFERENCED_TABLE_SCHEMA = DATABASE() AND k.REFERENCED_TABLE_NAME = 'incident_reports'
      AND k.REFERENCED_COLUMN_NAME = 'id' THEN 1 ELSE 0 END) = 1
    LIMIT 1
  `;
  return historyForeignKeys.length === 1 && (!credentialSchemaApplied || await hasCredentialConstraints(db));
}

export function createReadinessCheck(
  getClient: () => Pick<PrismaClient, '$transaction'> = getPrismaClient,
  deadlineMs = READINESS_DEADLINE_MS,
  requireA4 = false
): ReadinessCheck {
  let inFlight: Promise<boolean> | undefined;

  return () => {
    if (inFlight) {
      return inFlight;
    }

    const operation = Promise.resolve()
      .then(() => getClient().$transaction(db => inspectDatabase(db, requireA4), { maxWait: 500, timeout: 1_500 }))
      .catch(() => false);

    let timer: ReturnType<typeof setTimeout>;
    const deadline = new Promise<boolean>(resolve => {
      timer = setTimeout(() => resolve(false), deadlineMs);
    });
    inFlight = Promise.race([operation, deadline]);

    // The HTTP deadline does not cancel Prisma work. Release the slot only on settlement.
    void operation.then(() => {
      clearTimeout(timer);
      inFlight = undefined;
    });

    return inFlight;
  };
}

export const checkReadiness = createReadinessCheck();

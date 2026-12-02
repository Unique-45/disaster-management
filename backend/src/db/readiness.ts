import type { Prisma, PrismaClient } from '@prisma/client';
import { getPrismaClient } from './client.js';

export type ReadinessCheck = () => Promise<boolean>;

const READINESS_DEADLINE_MS = 2_000;
// SHA-256 of the LF bytes in the corresponding migration.sql files.
const INITIAL_MIGRATION_CHECKSUM = 'b2b9346f421a29262c85fe13ebb4f53f8c9e50c01d6c25b0c8e747a5fb3d0be7';
const CREDENTIAL_MIGRATION_CHECKSUM = '28bdf5d76c75f87a7c56732afbc996a58189def525fee801cab800d924f3cff5';
const A4_MIGRATION_CHECKSUM = '8cff6112ed3ec0e5345fc17f3a7680ecfc760784f00d6f0da9b00f4a12b834b3';

const additiveMigrations = [
  ['3_add_auth_sessions_and_team_scope', '8e7b65736ce8ea956fa4f0a16e06352a0bff23d8b6b5b646918e0e8c21ec5aad'],
  ['4_add_explicit_unavailable_location', 'd174d36077c999765202b8919f8ccc34bda52d5e19888837ebe5b39cb7186dac'],
  ['5_add_demo_community_ledger', '42f697973354c9572f825c76630f240600de031b3516aad1847c65bef98db595'],
  ['6_add_demo_recognition_alias', '2b0a8eebc67b198dd0f578fbe1bcc7a315282dbe3004de472b4845e4ff4ca849'],
  ['7_enforce_login_attempt_window', '4dfea5810ef9374cd0bb4d795469dd21ba49af95512a2f2a0ee4ac0e8a677c4cf'],
  ['8_add_disaster_alerts', 'f8a64614f77b6a112e2a639cb62baf93ffdc74ae80b4bc51cb84986257148bf9'],
  ['9_add_ground_reports', '0680e0b7b408a5bf0239df5f5d896bbbd7ecba1f533f168ca16bab76161a9afe'],
  ['9b_add_nearby_inbox', '32ae45340d8633f1dc8999584ffc2596e3f61a4b866982905d389158124e31d2'],
  ['9c_link_community_listings', '861ed7b9c08faebf9a928f2719c0d13e7f5681fb6772ccb7b06d3e2012bc972b'],
  ['9d_add_intelligence_jobs', '68e6061f9173ac1061ec62a62d29521c6b768d157b9e3d9ba62fe3613f3a1893'],
  ['9e_add_report_review_outcomes', '9c6e37439eebe1b641b2535d7c9e69fd86ef4325373278500e131b122d4ef884'],
  ['9f_add_citizen_activation', '145309dd9c45736116b2535d7c9e69fd86ef4325373278500e131b122d4ef884'],
  ['9g_add_citizen_password_recovery', 'f7aa80b2991701af13987bbb5ff24e76426b39d0e8dc2773bd0e58d83b33baec'],
  ['9h_add_citizen_refresh_tokens', '1c676ad3e9d71778bdfe93dc7a3e391034df049de4c34998a49e0233c3949b8e'],
  ['9i_add_area_risk_exercises', '9dfeca7105fa25f494598a9aa8ee08b2d4ee71800320cb046ef395de3028bea5'],
  ['9j_add_missing_person_exercises', '4595de26daee019b274ad99fe1871494ffd95dedd2ca8f5c119aabeca6e1365e'],
  ['9k_add_relief_and_assistance_review', 'b9994d95b358b8e710339e55403d7342f535efb6a5ec7d2439ca8feda5994c8a'],
  ['9l_add_case_custody', '0cca55413e1191b1e5d044380a7a8a0a45019231136dff588354eb7470e89fb7'],
  ['9m_assign_assistance_evidence_reviewer', 'd34cb3075af2b877030f1dc8752a28d57182a66f1f22c5ddec1140ec0ef14cd7'],
  ['9n_scope_sensitive_evidence_reads', '0ab7033dbfe58fedd5bd25374c5978a6be33dcae03dd4a54a08918a73ef4ff17'],
  ['9o_add_citizen_review_reason', '0f6fc737568790be4f619bab872d6f22054e30ca7723e4c19e42350f107e9981'],
  ['9p_add_communication_delivery', 'ef00cc2ab47e6b56a69fb2dac88437b2ad84316d37e92757fb6091795ef16b63'],
  ['9q_link_sos_communication', 'fa37b9845ff0c5415e1e7d101e7a371971daf37861d54d527de3ea02bdb53a3d'],
  ['9r_add_ground_photo_custody', 'a06a3aad9c6ffaac475b95dfba2ad2266ac16522efaff55a393205fb950ca03c'],
  ['9s_ground_original_and_demo_review_scope', 'eb45512e7adb9f269a9e07a7e63252853949f814a089566823d793ecd4adb6e1'],
  ['9t_ground_read_audit', '63b208e8852c3be3f6ca6139bb7b5397969f62b9e737e308a70a276b603941c0'],
  ['9u_ground_assessment_history', 'c787b89b451103348a2890f69cfc5d234664b33e66a7f8d98133dcd31830a0d7'],
  ['9v_ground_rewards', '97c597bec31ac5d6aa3bfb7431ee936b18960719003393686f0275705ae63095'],
  ['9w_incident_followups', '0502e55267e3aa08d18357d6c39507b562f187980137a532672110eee67c997b'],
  ['9x_staff_jurisdiction', '7a5ecac0fbae9d554220f11e1f3b00eb70864686d5ae30a08a96f004a6139d7b'],
  ['9y_rescue_team_telemetry', '33826fdfc05ed78488bf78f09a08618cc0d083992644c9059971de773bef41a3']
] as const;

const requiredColumns = {
  users: {
    id: 'character varying', displayName: 'character varying', role: 'USER-DEFINED'
  },
  incident_reports: {
    id: 'character varying', clientSubmissionId: 'character varying', reporterId: 'character varying',
    incidentType: 'USER-DEFINED', description: 'text', latitude: 'double precision', longitude: 'double precision',
    severity: 'USER-DEFINED', createdAt: 'timestamp without time zone', receivedAt: 'timestamp without time zone',
    locationCapturedAt: 'timestamp without time zone', locationSource: 'USER-DEFINED',
    photoReference: 'character varying', status: 'USER-DEFINED', verificationStatus: 'USER-DEFINED',
    updatedAt: 'timestamp without time zone'
  },
  incident_status_history: {
    id: 'character varying', incidentId: 'character varying', previousStatus: 'USER-DEFINED',
    newStatus: 'USER-DEFINED', changedByUserId: 'character varying', reason: 'text',
    requestId: 'character varying', createdAt: 'timestamp without time zone'
  }
};

const credentialColumns: Record<string, Record<string, { dataType: string; length?: number; nullable: 'YES' | 'NO' }>> = {
  user_credentials: {
    userId: { dataType: 'character varying', length: 191, nullable: 'NO' },
    emailAddress: { dataType: 'character varying', length: 254, nullable: 'NO' },
    emailLookupKey: { dataType: 'bytea', nullable: 'NO' },
    passwordHash: { dataType: 'character varying', length: 255, nullable: 'YES' },
    emailVerifiedAt: { dataType: 'timestamp with time zone', nullable: 'YES' },
    createdAt: { dataType: 'timestamp with time zone', nullable: 'NO' },
    updatedAt: { dataType: 'timestamp with time zone', nullable: 'NO' }
  },
  email_verification_challenges: {
    userId: { dataType: 'character varying', length: 191, nullable: 'NO' },
    tokenDigest: { dataType: 'bytea', nullable: 'NO' },
    expiresAt: { dataType: 'timestamp with time zone', nullable: 'NO' }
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
  udtName: string;
  characterLength: bigint | number | null;
  nullable: 'YES' | 'NO';
}

function isAppliedMigration(row: MigrationRow | undefined, checksum: string): boolean {
  return row?.checksum === checksum
    && row.finishedAt instanceof Date && Number.isFinite(row.finishedAt.getTime())
    && row.rolledBackAt === null;
}

async function hasCredentialConstraints(db: Prisma.TransactionClient): Promise<boolean> {
  // Only whole-column, single-column unique indexes can establish these keys.
  const indexes = await db.$queryRaw<{ tableName: string; indexName: string; columnName: string; isPrimary: boolean }[]>`
    SELECT
      t.relname AS "tableName",
      i.relname AS "indexName",
      MIN(a.attname) AS "columnName",
      bool_or(ix.indisprimary) AS "isPrimary"
    FROM pg_index ix
    JOIN pg_class i ON i.oid = ix.indexrelid
    JOIN pg_class t ON t.oid = ix.indrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(ix.indkey::int2[]) AND a.attnum > 0
    WHERE n.nspname = current_schema()
      AND t.relname IN ('user_credentials', 'email_verification_challenges')
      AND ix.indisunique = true
      AND ix.indisvalid = true
      AND ix.indpred IS NULL
      AND ix.indexprs IS NULL
      AND ix.indnkeyatts = 1
      AND array_length(ix.indkey::int2[], 1) = 1
    GROUP BY t.relname, i.relname
  `;
  const hasUniqueKey = (tableName: string, columnName: string, primary: boolean) => indexes.some(index =>
    index.tableName === tableName && index.columnName === columnName
    && (!primary || index.isPrimary)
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
    SELECT
      cl.relname AS "tableName",
      MIN(fk_att.attname) AS "columnName",
      rf.relname AS "referencedTable",
      MIN(ref_att.attname) AS "referencedColumn",
      CASE c.confdeltype
        WHEN 'a' THEN 'NO ACTION'
        WHEN 'r' THEN 'RESTRICT'
        WHEN 'c' THEN 'CASCADE'
        WHEN 'n' THEN 'SET NULL'
        WHEN 'd' THEN 'SET DEFAULT'
      END AS "deleteRule"
    FROM pg_constraint c
    JOIN pg_class cl ON cl.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = cl.relnamespace
    JOIN pg_class rf ON rf.oid = c.confrelid
    JOIN pg_namespace rn ON rn.oid = rf.relnamespace
    JOIN pg_attribute fk_att ON fk_att.attrelid = cl.oid AND fk_att.attnum = ANY(c.conkey)
    JOIN pg_attribute ref_att ON ref_att.attrelid = rf.oid AND ref_att.attnum = ANY(c.confkey)
    WHERE c.contype = 'f'
      AND c.convalidated = true
      AND n.nspname = current_schema()
      AND rn.nspname = current_schema()
      AND cl.relname IN ('user_credentials', 'email_verification_challenges')
      AND c.confupdtype = 'c'
      AND array_length(c.conkey, 1) = 1
      AND array_length(c.confkey, 1) = 1
    GROUP BY cl.oid, cl.relname, c.oid, rf.relname, c.confdeltype
  `;
  const hasForeignKey = (tableName: string, referencedTable: string, referencedColumn: string, deleteRule: string) =>
    foreignKeys.some(key => key.tableName === tableName && key.columnName === 'userId'
      && key.referencedTable === referencedTable && key.referencedColumn === referencedColumn
      && key.deleteRule === deleteRule);
  return hasForeignKey('user_credentials', 'users', 'id', 'RESTRICT')
    && hasForeignKey('email_verification_challenges', 'user_credentials', 'userId', 'CASCADE');
}

async function hasA4Constraints(db: Prisma.TransactionClient): Promise<boolean> {
  const indexes = await db.$queryRaw<{ indexName: string; isPrimary: boolean; columnsInOrder: string; nonUnique: boolean }[]>`
    SELECT
      i.relname AS "indexName",
      ix.indisprimary AS "isPrimary",
      NOT ix.indisunique AS "nonUnique",
      string_agg(a.attname, ',' ORDER BY k.ord) AS "columnsInOrder"
    FROM pg_index ix
    JOIN pg_class i ON i.oid = ix.indexrelid
    JOIN pg_class t ON t.oid = ix.indrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    CROSS JOIN LATERAL unnest(ix.indkey::int2[]) WITH ORDINALITY AS k(attnum, ord)
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.attnum AND a.attnum > 0
    WHERE n.nspname = current_schema()
      AND t.relname = 'auth_abuse_buckets'
      AND ix.indisvalid = true
      AND ix.indpred IS NULL
      AND ix.indexprs IS NULL
      AND k.ord <= ix.indnkeyatts
    GROUP BY i.relname, ix.indisprimary, ix.indisunique
  `;
  const checks = await db.$queryRaw<{ tableName: string; checkName: string }[]>`
    SELECT t.relname AS "tableName", c.conname AS "checkName"
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = current_schema()
      AND c.contype = 'c'
      AND c.convalidated = true
      AND t.relname IN ('users', 'auth_abuse_buckets')
  `;
  return indexes.some(i => i.isPrimary && i.columnsInOrder === 'scope,keyDigest' && !i.nonUnique)
    && indexes.some(i => i.columnsInOrder === 'expiresAt')
    && checks.some(c => c.tableName === 'users' && c.checkName === 'users_account_lifecycle_check')
    && checks.some(c => c.tableName === 'auth_abuse_buckets' && c.checkName === 'auth_abuse_buckets_keyDigest_len_check')
    && checks.some(c => c.tableName === 'auth_abuse_buckets' && c.checkName === 'auth_abuse_buckets_events_check');
}

function fail(stage: string): false {
  console.warn(JSON.stringify({ event: 'readiness_stage_failed', stage }));
  return false;
}

async function inspectDatabase(db: Prisma.TransactionClient, requireA4: boolean): Promise<boolean> {
  const [connection] = await db.$queryRaw<{ reachable: number | bigint }[]>`
    SELECT 1 AS reachable, set_config('statement_timeout', '1000ms', true)
  `;
  if (connection?.reachable !== 1 && connection?.reachable !== 1n) {
    return fail('connection');
  }

  const migrations = await db.$queryRaw<MigrationRow[]>`
    SELECT migration_name AS "migrationName", checksum,
      finished_at AS "finishedAt", rolled_back_at AS "rolledBackAt"
    FROM "_prisma_migrations"
    LIMIT ${additiveMigrations.length + 4}
  `;
  const initial = migrations.find(row => row.migrationName === '0_init');
  const credentials = migrations.find(row => row.migrationName === '1_add_user_credentials');
  const a4 = migrations.find(row => row.migrationName === '2_add_registration_state_and_auth_abuse');
  const credentialSchemaApplied = isAppliedMigration(credentials, CREDENTIAL_MIGRATION_CHECKSUM);
  const a4SchemaApplied = isAppliedMigration(a4, A4_MIGRATION_CHECKSUM);
  const appliedAdditions = additiveMigrations.map(([name, checksum]) =>
    isAppliedMigration(migrations.find(row => row.migrationName === name), checksum));
  const [sessionSchema, locationSchema, communitySchema, recognitionSchema, loginLimitSchema, disasterAlertSchema, groundReportSchema, nearbySchema, communityLinkSchema, intelligenceSchema, reviewOutcomeSchema, activationSchema, recoverySchema, refreshSchema, areaRiskExerciseSchema, missingPersonExerciseSchema, reliefExerciseSchema, custodySchema, evidenceReviewerSchema, sensitiveReadsSchema, citizenReasonSchema, communicationSchema, noticeLinksSchema, groundPhotoSchema] = appliedAdditions;
  if (!isAppliedMigration(initial, INITIAL_MIGRATION_CHECKSUM)
    || migrations.length !== 1 + Number(credentialSchemaApplied) + Number(a4SchemaApplied) + appliedAdditions.filter(Boolean).length
    || (sessionSchema && !a4SchemaApplied) || (locationSchema && !sessionSchema) || (communitySchema && !locationSchema)
    || (disasterAlertSchema && !loginLimitSchema) || (groundReportSchema && !disasterAlertSchema)
    || (reliefExerciseSchema && !missingPersonExerciseSchema)
    || (groundPhotoSchema && !noticeLinksSchema)
    || (process.env.GROUND_REPORTS_ENABLED === 'true' && !groundPhotoSchema)
    || (noticeLinksSchema && !communicationSchema)
    || (communicationSchema && !citizenReasonSchema)
    || (process.env.COMMUNICATION_ENABLED === 'true' && !noticeLinksSchema)
    || (citizenReasonSchema && !sensitiveReadsSchema)
    || (sensitiveReadsSchema && !evidenceReviewerSchema)
    || (evidenceReviewerSchema && !custodySchema)
    || (custodySchema && !reliefExerciseSchema)
    || (process.env.RELIEF_EXERCISES_ENABLED === 'true' && !citizenReasonSchema)
    || (missingPersonExerciseSchema && !areaRiskExerciseSchema)
    || (process.env.MISSING_PERSON_EXERCISES_ENABLED === 'true' && !sensitiveReadsSchema)
    || (areaRiskExerciseSchema && !refreshSchema)
    || (process.env.AREA_EXERCISES_ENABLED === 'true' && !areaRiskExerciseSchema)
    || (refreshSchema && !recoverySchema)
    || ((process.env.RESQ_LOCAL_DEMO === 'true' || process.env.RESQ_CITIZEN_WEB_ORIGIN) && !refreshSchema)
    || (recoverySchema && !sessionSchema)
    || (process.env.RESQ_DEMO_MAIL_DIR && !recoverySchema)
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
    return fail('migrations_order');
  }

  const jurisdictionSchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9x_staff_jurisdiction')];
  const telemetrySchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9y_rescue_team_telemetry')];
  if (telemetrySchema && !jurisdictionSchema) {
    return fail('telemetry_without_jurisdiction');
  }
  if ((process.env.NODE_ENV === 'production' || process.env.STAFF_JURISDICTION_STAGING === 'true') && !jurisdictionSchema) {
    return fail('production_missing_jurisdiction');
  }

  const columns = await db.$queryRaw<ColumnRow[]>`
    SELECT
      c.table_name AS "tableName",
      c.column_name AS "columnName",
      c.data_type AS "dataType",
      c.udt_name AS "udtName",
      c.character_maximum_length AS "characterLength",
      c.is_nullable AS "nullable"
    FROM information_schema.columns c
    JOIN information_schema.tables t
      ON t.table_schema = c.table_schema AND t.table_name = c.table_name
    WHERE c.table_schema = current_schema() AND t.table_type = 'BASE TABLE'
      AND c.table_name IN ('users', 'incident_reports', 'incident_status_history', 'rescue_teams',
        'user_credentials', 'email_verification_challenges', 'auth_abuse_buckets',
        'auth_sessions', 'community_rewards', 'citizen_activations', 'citizen_password_recovery', 'citizen_refresh_tokens', 'area_risk_exercises', 'missing_person_exercises', 'missing_person_exercise_events', 'relief_exercise_stock', 'relief_exercise_cases', 'relief_exercise_events','case_delegations','case_documents','case_custody_events','ground_reports','ground_report_photos','ground_report_reviews')
  `;
  const columnsByName = new Map(columns.map(column => [`${column.tableName}.${column.columnName}`, column]));
  if (telemetrySchema && (
    columnsByName.get('rescue_teams.availability')?.dataType !== 'USER-DEFINED' ||
    columnsByName.get('rescue_teams.lastLatitude')?.dataType !== 'double precision' ||
    columnsByName.get('rescue_teams.lastLongitude')?.dataType !== 'double precision' ||
    columnsByName.get('rescue_teams.locationAccuracyMeters')?.dataType !== 'double precision' ||
    columnsByName.get('rescue_teams.locationUpdatedAt')?.dataType !== 'timestamp without time zone' ||
    columnsByName.get('rescue_teams.availabilityUpdatedAt')?.dataType !== 'timestamp without time zone'
  )) return fail('telemetry_columns');
  const hasRequiredColumns = Object.entries(requiredColumns).every(([table, fields]) =>
    Object.entries(fields).every(([field, type]) => {
      const column = columnsByName.get(`${table}.${field}`);
      return column?.dataType === type
        && (type !== 'character varying' || Number(column.characterLength) >= 191);
    })
  );
  if (groundPhotoSchema && (
    columnsByName.get('ground_reports.observedAt')?.nullable !== 'YES' ||
    !columnsByName.has('ground_reports.submittedPhotoCount') ||
    !columnsByName.has('ground_reports.responseToRevision') ||
    columnsByName.get('ground_report_photos.sealedJpeg')?.dataType !== 'bytea' ||
    !columnsByName.has('ground_report_photos.derivativeSha256') ||
    !columnsByName.has('ground_report_reviews.useful')
  )) return fail('ground_photo_columns');
  if (custodySchema && ['case_documents.envelope','case_delegations.expiresAt','case_custody_events.resourceId']
    .some(name => !columnsByName.has(name))) return false;
  if (reliefExerciseSchema && (!columnsByName.has('relief_exercise_stock.available') ||
      !columnsByName.has('relief_exercise_cases.revision') || !columnsByName.has('relief_exercise_events.actorId'))) return false;
  if (missingPersonExerciseSchema && (!columnsByName.has('missing_person_exercises.teamId') ||
      !columnsByName.has('missing_person_exercise_events.exerciseReference'))) return false;
  if (areaRiskExerciseSchema && ['id', 'assessedById', 'createdAt', 'result'].some(
    name => !columnsByName.has(`area_risk_exercises.${name}`)
  )) return false;
  if (refreshSchema && ['digest', 'sessionId', 'transport', 'consumedAt'].some(
    name => !columnsByName.has(`citizen_refresh_tokens.${name}`)
  )) return false;
  if (recoverySchema && ['userId', 'tokenDigest', 'expiresAt', 'requests'].some(
    name => !columnsByName.has(`citizen_password_recovery.${name}`)
  )) return false;
  if (activationSchema && ['adminId', 'userId', 'requestId', 'activatedAt'].some(
    name => !columnsByName.has(`citizen_activations.${name}`)
  )) return false;
  if ((sessionSchema && (columnsByName.get('auth_sessions.id')?.dataType !== 'character varying' ||
      columnsByName.get('users.rescueTeamId')?.nullable !== 'YES')) ||
      (locationSchema && (columnsByName.get('incident_reports.latitude')?.nullable !== 'YES' ||
        columnsByName.get('incident_reports.longitude')?.nullable !== 'YES' ||
        columnsByName.get('incident_reports.locationAccuracyMeters')?.dataType !== 'double precision')) ||
      (communitySchema && columnsByName.get('community_rewards.points')?.dataType !== 'integer') ||
      (recognitionSchema && columnsByName.get('users.recognitionAlias')?.nullable !== 'YES')) return false;
  if (!hasRequiredColumns
    || columnsByName.get('incident_reports.clientSubmissionId')?.nullable !== 'NO'
    || columnsByName.get('incident_reports.photoReference')?.nullable !== 'YES'
    || columnsByName.get('incident_status_history.incidentId')?.nullable !== 'NO') {
    return fail('required_columns');
  }

  if (credentialSchemaApplied) {
    const hasCredentialColumns = Object.entries(credentialColumns).every(([table, fields]) =>
      Object.entries(fields).every(([field, spec]) => {
        const column = columnsByName.get(`${table}.${field}`);
        return column?.dataType === spec.dataType
          && column.nullable === spec.nullable
          && (!spec.length || Number(column.characterLength) === spec.length);
      })
    );
    if (!hasCredentialColumns) {
      return fail('credential_columns');
    }
  } else if (columns.some(column => Object.hasOwn(credentialColumns, column.tableName))) {
    // A partial or manually applied credential schema is not the initial state.
    return fail('unexpected_credential_columns');
  }

  const lifecycle = columnsByName.get('users.accountLifecycleState');
  if (a4SchemaApplied) {
    if (lifecycle?.dataType !== 'USER-DEFINED'
      || lifecycle.udtName !== 'AccountLifecycleState'
      || lifecycle.nullable !== 'YES'
      || columnsByName.get('auth_abuse_buckets.scope')?.dataType !== 'USER-DEFINED'
      || columnsByName.get('auth_abuse_buckets.scope')?.udtName !== 'AuthAbuseScope'
      || columnsByName.get('auth_abuse_buckets.scope')?.nullable !== 'NO'
      || columnsByName.get('auth_abuse_buckets.keyDigest')?.dataType !== 'bytea'
      || columnsByName.get('auth_abuse_buckets.keyDigest')?.nullable !== 'NO'
      || columnsByName.get('auth_abuse_buckets.events')?.dataType !== 'jsonb'
      || columnsByName.get('auth_abuse_buckets.events')?.nullable !== 'NO'
      || columnsByName.get('auth_abuse_buckets.expiresAt')?.dataType !== 'timestamp with time zone'
      || columnsByName.get('auth_abuse_buckets.expiresAt')?.nullable !== 'NO'
      || !await hasA4Constraints(db)) return fail('a4_schema_or_constraints');
  } else if (lifecycle || columns.some(column => column.tableName === 'auth_abuse_buckets')) {
    return fail('unexpected_a4_columns');
  }

  // A composite or prefix index does not enforce uniqueness of the whole submission ID.
  const uniqueIndexes = await db.$queryRaw<unknown[]>`
    SELECT i.relname AS "indexName"
    FROM pg_index ix
    JOIN pg_class i ON i.oid = ix.indexrelid
    JOIN pg_class t ON t.oid = ix.indrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(ix.indkey::int2[]) AND a.attnum > 0
    WHERE n.nspname = current_schema()
      AND t.relname = 'incident_reports'
      AND ix.indisunique = true
      AND ix.indisvalid = true
      AND ix.indpred IS NULL
      AND ix.indexprs IS NULL
      AND ix.indnkeyatts = 1
      AND array_length(ix.indkey::int2[], 1) = 1
    GROUP BY i.relname
    HAVING bool_or(a.attname = 'clientSubmissionId')
    LIMIT 1
  `;
  if (uniqueIndexes.length !== 1) {
    return fail('incident_unique_index');
  }

  const historyForeignKeys = await db.$queryRaw<unknown[]>`
    SELECT c.conname AS "constraintName"
    FROM pg_constraint c
    JOIN pg_class cl ON cl.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = cl.relnamespace
    JOIN pg_class rf ON rf.oid = c.confrelid
    JOIN pg_namespace rn ON rn.oid = rf.relnamespace
    JOIN pg_attribute fk_att ON fk_att.attrelid = cl.oid AND fk_att.attnum = ANY(c.conkey)
    JOIN pg_attribute ref_att ON ref_att.attrelid = rf.oid AND ref_att.attnum = ANY(c.confkey)
    WHERE c.contype = 'f'
      AND c.convalidated = true
      AND n.nspname = current_schema()
      AND rn.nspname = current_schema()
      AND cl.relname = 'incident_status_history'
      AND rf.relname = 'incident_reports'
      AND c.confupdtype = 'c'
      AND c.confdeltype = 'c'
      AND array_length(c.conkey, 1) = 1
      AND array_length(c.confkey, 1) = 1
    GROUP BY c.oid, c.conname
    HAVING bool_or(fk_att.attname = 'incidentId' AND ref_att.attname = 'id')
    LIMIT 1
  `;
  if (historyForeignKeys.length !== 1) return fail('incident_history_fk');
  if (credentialSchemaApplied && !await hasCredentialConstraints(db)) return fail('credential_constraints');
  return true;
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
      .catch((error: unknown) => {
        const prismaError = error as { code?: string; meta?: { code?: string } } | null;
        console.warn(JSON.stringify({
          event: 'readiness_inspection_error',
          code: prismaError?.code ?? 'UNKNOWN',
          dbCode: prismaError?.meta?.code ?? null
        }));
        return false;
      });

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

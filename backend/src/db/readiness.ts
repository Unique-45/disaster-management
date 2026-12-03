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
  ['9f_add_citizen_activation', '70d001b5d6d01e69aa12882db6e95d93995d717099b8125360b759b998fe06e7'],
  ['9g_add_citizen_password_recovery', '6fa454cefb9921ca5e0882fc503c5ab5394b1d6fa84f67b10b15308ae7fe1eef'],
  ['9h_add_citizen_refresh_tokens', '1a5593ac6457320b8740323307ba62b3ad98047ed35f657a1bcda868bae250a2'],
  ['9i_add_area_risk_exercises', '29f8b40c5b6250a8a77c0a4c8152f719292cd24d4258facda3c677a6a5349481'],
  ['9j_add_missing_person_exercises', 'ba3aa19469c720e7e2f0b26373f1902fde4738af3fc08d6a2528984c37d3ec07'],
  ['9k_add_relief_and_assistance_review', '1aec838d46f0a406c2e71e5526dca407b81808a0228dd86ed66bd6ef527369fa'],
  ['9l_add_case_custody', 'cd6b4e852ec52d9f3ffd146c2ad3dda1224ae3bde33510c75e755780497b872b'],
  ['9m_assign_assistance_evidence_reviewer', '969ca25c350e4d392397c686af0937f08641fd80168a606abad21e2e53c42f52'],
  ['9n_scope_sensitive_evidence_reads', '956e2da2a8dba077b22dee2562547fc19f56960689b8d4f59161bdf5de028275'],
  ['9o_add_citizen_review_reason', 'f7909a8f42fbc8530da7d56cc9e2947d6df1a2e6b2fcc438b25bebf15dcc0a1c'],
  ['9p_add_communication_delivery', 'b5ad199dfdcd00f41254b16b03cf83f2cbc4e686eb53bc74d642fd92924fe8f6'],
  ['9q_link_sos_communication', 'a6b42c515ca3e480207e3c51d872fab9ea1ad492c83c56b2af43dc38bbfa5c59'],
  ['9r_add_ground_photo_custody', '2a0366da3fcf3b64b8ae4587bb660c43c17b79537d7f8c160466ab3ca01eb0c4'],
  ['9s_ground_original_and_demo_review_scope', '21b01b9848ba1ed305089206931a75a6e46181b4eb5d58df352ab5afc5829895'],
  ['9t_ground_read_audit', '6a642e5e18e38184c572ee7ba71def0f3c5695b924ac6e32745be0ee20e0280c'],
  ['9u_ground_assessment_history', '33bdfa73218f17910db216cf572ecb723ef6912afe96cc8d49db3af9d8722289'],
  ['9v_ground_rewards', '2abdebd662aaffefe9ebb2c462985b27bee5c3087448685e738f2115f465f685'],
  ['9w_incident_followups', '4bba20d319ff21057dcc6c50679af71236c858ad4326d8bb7f0c31cfb2314374'],
  ['9x_staff_jurisdiction', 'd188c7d3b21aa49d1a53af24cd9f5ff51b1a3d742050b473bba8b5a0b3f58fc8'],
  ['9y_standard_incident_photo', '8cf0eeab4add46d525607bda6c126d3ed0fe73feb7064906edba99ad4c9e7582'],
  ['9z_legacy_assistance_history', '7c7a7f980eb1687f962791620b913208f948038dcf384b7954ac0ec9a04664e9'],
  ['9zz_android_fcm', '3aeec680d9229c05f20ca96a87cf171d5c94767738d47df1a7775d9966502610'],
  ['9zzz_phase5_assessments', '72fe59d2565448cf77cf7238ed7ea7fe9d8943faf0c42b1b1f81bef33eff3ac1'],
  ['9zzzz_sos_dispatch', 'cec19a8d87ed5c03d724f5626239277f9ab82f826b663d04d3448500c9589a34'],
  ['9zzzzz_localized_weather', '3c32ba97b4473f1d019a8098463d5fcf76ee675eb9e8e9c1c19ed0c26631339d'],
  ['9zzzzzz_assigned_route_history', '36c0bf107f78c178460eea9293dd2d051f6805ae3a31d86feb4951675f5c56c5'],
  ['9zzzzzzz_community_penalty_workflow', '0d98949894c3a407667702bbcb042867ec996640b7bb70ae92d5cdd920dbc8e0'],
  ['9zzzzzzzz_operational_community_scope', '3ad2ba01de9341e9fdb365d674520175dd4f7a74d87b188a999946adf71b921c'],
  ['9zzzzzzzzz_operational_cases', '2465f3be0559515bcd2aadcef06d326623a9b161f59426a2c66c95e11afdbf21'],
  ['9zzzzzzzzzz_case_settlement', '59db5c72525fd8faed3bdab3d85435a29ea2c7d22b9d0ebafe63db6e1296567e'],
  ['9zzzzzzzzzzz_privileged_access', '0a07fead93475ff8bc6371719b5a9d5e9712f5edb0837a29329f176dcb68ef7e'],
  ['9zzzzzzzzzzzz_notice_destinations', '42bc767e76cb52b10346bbce63684cbf1a4a8c38d3b066cebc275bec29e4b93f'],
  ['9zzzzzzzzzzzzz_governed_analytics', '8fdef047fcdef6e7384ccd34d21d18f2a031896e7618889dd3c9739aadd853d0'],
  ['9zzzzzzzzzzzzzz_community_polls', 'c9c37710fb22cffefa6a25a597014f23d0ed26398f5a3cab0c422eae23d1b470'],
  ['9zzzzzzzzzzzzzzz_operational_relief', 'c49fead4708ffd622b15cdbe2b14f9c4b567df164b9d3032299643c3feb42133'],
  ['9zzzzzzzzzzzzzzzz_analytics_retention', '95cab6d9628d79f35aa847d8bd261fe354f6f821ff1d8568cc663f1739883d52'],
  ['9zzzzzzzzzzzzzzzzz_privileged_activity_scope', '8f74399a58ebb26670d5449b12551d6afde4d877ffac27fcb61b0cb85d1f2262'],
  ['9zzzzzzzzzzzzzzzzzz_citizen_profile_photo', 'b0d6895861c95562fa0885822844283f369e4c7a7f71b928e2bb34576fb69013']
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
    return false;
  }

  const jurisdictionSchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9x_staff_jurisdiction')];
  const incidentPhotoSchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9y_standard_incident_photo')];
  const assistanceHistorySchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9z_legacy_assistance_history')];
  const androidFcmSchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9zz_android_fcm')];
  const phase5Schema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9zzz_phase5_assessments')];
  const dispatchSchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9zzzz_sos_dispatch')];
  const localizedWeatherSchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9zzzzz_localized_weather')];
  const routeHistorySchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9zzzzzz_assigned_route_history')];
  const communityPenaltySchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9zzzzzzz_community_penalty_workflow')];
  const operationalCommunitySchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9zzzzzzzz_operational_community_scope')];
  const operationalCaseSchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9zzzzzzzzz_operational_cases')];
  const caseSettlementSchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9zzzzzzzzzz_case_settlement')];
  const privilegedSchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9zzzzzzzzzzz_privileged_access')];
  const noticeDestinationsSchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9zzzzzzzzzzzz_notice_destinations')];
  const analyticsSchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9zzzzzzzzzzzzz_governed_analytics')];
  const pollsSchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9zzzzzzzzzzzzzz_community_polls')];
  const reliefSchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9zzzzzzzzzzzzzzz_operational_relief')];
  const analyticsRetentionSchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9zzzzzzzzzzzzzzzz_analytics_retention')];
  const privilegedActivitySchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9zzzzzzzzzzzzzzzzz_privileged_activity_scope')];
  const profilePhotoSchema = appliedAdditions[additiveMigrations.findIndex(([name]) => name === '9zzzzzzzzzzzzzzzzzz_citizen_profile_photo')];
  if (profilePhotoSchema && !privilegedActivitySchema) return false;
  if ((privilegedActivitySchema && !analyticsRetentionSchema) ||
      ((process.env.NODE_ENV === 'production' || process.env.STAFF_MFA_ENFORCED === 'true') && !privilegedActivitySchema)) return false;
  if ((analyticsRetentionSchema && !reliefSchema) || (process.env.RESQ_ANALYTICS_POLICY && !analyticsRetentionSchema)) return false;
  if ((reliefSchema && !pollsSchema) || (process.env.RESQ_RELIEF_POLICY && !reliefSchema)) return false;
  if ((analyticsSchema && !noticeDestinationsSchema) || (process.env.RESQ_ANALYTICS_POLICY && !analyticsSchema)
    || (pollsSchema && !analyticsSchema) || (process.env.RESQ_POLLS_KEY && !pollsSchema)) return false;
  if ((noticeDestinationsSchema && !privilegedSchema) ||
      ((process.env.NODE_ENV === 'production' || process.env.COMMUNICATION_ENABLED === 'true' ||
        process.env.RESQ_COMMUNITY_ENABLED === 'true') && !noticeDestinationsSchema)) return false;
  if ((privilegedSchema && !caseSettlementSchema) ||
      ((process.env.NODE_ENV === 'production' || process.env.STAFF_MFA_ENFORCED === 'true') &&
        (!privilegedSchema || !/^[a-f0-9]{64}$/i.test(process.env.STAFF_MFA_KEY ?? '') ||
          process.env.STAFF_MFA_KEY?.toLowerCase() === process.env.JWT_SECRET?.toLowerCase()))) return false;
  if ((caseSettlementSchema && !operationalCaseSchema) ||
      (process.env.RESQ_CASE_SETTLEMENT_SOURCE && !caseSettlementSchema)) return false;
  if ((operationalCaseSchema && !operationalCommunitySchema) ||
      (process.env.RESQ_CASE_POLICY && !operationalCaseSchema)) return false;
  if ((operationalCommunitySchema && !communityPenaltySchema) ||
      (process.env.RESQ_COMMUNITY_ENABLED === 'true' && !operationalCommunitySchema)) return false;
  if ((communityPenaltySchema && !routeHistorySchema) || (routeHistorySchema && !localizedWeatherSchema) ||
      ((process.env.RESQ_GROUND_PENALTY_EXERCISE === 'true' || process.env.RESQ_COMMUNITY_EXERCISE_RADIUS_KM) && !communityPenaltySchema)) return false;
  if ((localizedWeatherSchema && !dispatchSchema) ||
      (process.env.RESQ_LOCALIZED_WEATHER === 'true' && !localizedWeatherSchema)) return false;
  if ((dispatchSchema && !phase5Schema) || (process.env.NODE_ENV === 'production' && !dispatchSchema)) return false;
  if ((phase5Schema && !androidFcmSchema) ||
      (!phase5Schema && (process.env.RESQ_PHASE5_MODEL3 === 'true' || process.env.RESQ_PHASE5_AREA === 'true' ||
        process.env.EMERGENCY_TRIAGE_ENABLED === 'true' || process.env.COMMUNICATION_ENABLED === 'true' ||
        process.env.NODE_ENV === 'production' || process.env.RESQ_LOCAL_DEMO === 'true'))) return false;
  if ((androidFcmSchema && !assistanceHistorySchema) || (process.env.ANDROID_FCM_ENABLED === 'true' && !androidFcmSchema)) return false;
  if ((assistanceHistorySchema && !incidentPhotoSchema) ||
      (!assistanceHistorySchema && (process.env.NODE_ENV === 'production' || process.env.RESQ_LOCAL_DEMO === 'true'))) return false;
  if ((!jurisdictionSchema && incidentPhotoSchema) ||
      (!incidentPhotoSchema && (process.env.NODE_ENV === 'production' || process.env.RESQ_LOCAL_DEMO === 'true'))) {
    return false;
  }
  if ((process.env.NODE_ENV === 'production' || process.env.STAFF_JURISDICTION_STAGING === 'true') && !jurisdictionSchema) {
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
      AND c.TABLE_NAME IN ('users', 'citizen_profile_photos', 'incident_reports', 'incident_status_history', 'incident_photos', 'assistance_offer_events',
        'user_credentials', 'email_verification_challenges', 'auth_abuse_buckets', 'operational_case_settlements',
        'privileged_access', 'privileged_access_events', 'communication_events', 'analytics_access', 'analytics_retention_runs',
        'community_polls', 'community_poll_votes', 'community_poll_enrollments', 'community_poll_changes',
        'operational_relief_records', 'operational_relief_stock', 'operational_relief_events', 'operational_relief_stock_events',
        'auth_sessions', 'community_rewards', 'citizen_activations', 'citizen_password_recovery', 'citizen_refresh_tokens', 'area_risk_exercises', 'missing_person_exercises', 'missing_person_exercise_events', 'relief_exercise_stock', 'relief_exercise_cases', 'relief_exercise_events','case_delegations','case_documents','case_custody_events','area_intelligence_assessments','rescue_team_readiness','emergency_triage_runs','ground_reports','ground_report_photos','ground_report_reviews','localized_weather_assessments')
  `;
  const columnsByName = new Map(columns.map(column => [`${column.tableName}.${column.columnName}`, column]));
  if (profilePhotoSchema && (columnsByName.get('citizen_profile_photos.userId')?.dataType !== 'varchar' ||
    columnsByName.get('citizen_profile_photos.jpeg')?.dataType !== 'mediumblob')) return false;
  if (privilegedActivitySchema && !columnsByName.has('privileged_access_events.jurisdictionKey')) return false;
  if (analyticsRetentionSchema && (!columnsByName.has('analytics_access.expiresAt') ||
    columnsByName.get('analytics_retention_runs.lastPurgedAt')?.nullable !== 'NO')) return false;
  if (reliefSchema && ['operational_relief_stock.available', 'operational_relief_records.revision',
    'operational_relief_events.status', 'operational_relief_stock_events.delta']
    .some(field => columnsByName.get(field)?.nullable !== 'NO')) return false;
  if (analyticsSchema && ['analytics_access.actorId', 'analytics_access.periodStart', 'analytics_access.action']
    .some(field => columnsByName.get(field)?.nullable !== 'NO')) return false;
  if (pollsSchema && ['community_polls.status', 'community_poll_votes.voterToken',
    'community_poll_enrollments.consentedAt', 'community_poll_changes.revision']
    .some(field => columnsByName.get(field)?.nullable !== 'NO')) return false;
  if (noticeDestinationsSchema && ['communication_events.destinationKind', 'communication_events.destinationId']
    .some(field => !columnsByName.has(field))) return false;
  if (privilegedSchema && ['auth_sessions.mfaVerifiedAt', 'privileged_access.factor', 'privileged_access.invitationDigest',
    'privileged_access.lastStep', 'privileged_access_events.action'].some(field => columnsByName.get(field)?.engine !== 'InnoDB')) return false;
  if (caseSettlementSchema && ['caseId', 'source', 'eventId', 'reference', 'digest', 'amountMinor', 'currency', 'settledAt', 'receivedAt']
    .some(field => columnsByName.get(`operational_case_settlements.${field}`)?.nullable !== 'NO')) return false;
  if (localizedWeatherSchema && ['leaseToken', 'evidenceKey', 'result', 'evidence']
    .some(field => columnsByName.get(`localized_weather_assessments.${field}`)?.engine !== 'InnoDB')) return false;
  if (phase5Schema && ['area_intelligence_assessments.leaseToken', 'area_intelligence_assessments.evidence',
    'rescue_team_readiness.reportedAt', 'emergency_triage_runs.result']
    .some(field => columnsByName.get(field)?.engine !== 'InnoDB')) return false;
  if (assistanceHistorySchema && ['sequence', 'offerId', 'actorId', 'actorRole', 'status', 'createdAt']
    .some(field => columnsByName.get(`assistance_offer_events.${field}`)?.nullable !== 'NO')) return false;
  if (incidentPhotoSchema && (
    columnsByName.get('incident_photos.sealedJpeg')?.dataType !== 'longblob' ||
    ['incidentId', 'sourceSha256', 'derivativeSha256', 'receivedAt']
      .some(field => columnsByName.get(`incident_photos.${field}`)?.nullable !== 'NO')
  )) return false;
  const hasRequiredColumns = Object.entries(requiredColumns).every(([table, fields]) =>
    Object.entries(fields).every(([field, type]) => {
      const column = columnsByName.get(`${table}.${field}`);
      return column?.dataType === type
        && (type !== 'varchar' || (Number(column.characterLength) >= 191 && column.characterSet === 'utf8mb4'));
    })
  );
  if (groundPhotoSchema && (
    columnsByName.get('ground_reports.observedAt')?.nullable !== 'YES' ||
    !columnsByName.has('ground_reports.submittedPhotoCount') ||
    !columnsByName.has('ground_reports.responseToRevision') ||
    columnsByName.get('ground_report_photos.sealedJpeg')?.dataType !== 'mediumblob' ||
    !columnsByName.has('ground_report_photos.derivativeSha256') ||
    !columnsByName.has('ground_report_reviews.useful')
  )) return false;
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

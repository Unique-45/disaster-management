# Database Documentation

## 1. Scope and evidence

This document describes the database implementation in `origin/feature/backend` at `809cb67467e4c52a555cd888ecec0dd77cad986e`. The comparison uses `origin/feature/dashboard` at `46d7cb7c8550cd2658a778771cc6086b2782e6a1`. Both remote refs were already present locally; no branch switch or fetch was performed. The Prisma schema and initial migration SQL are byte-for-byte identical in those two revisions.

The primary evidence is `backend/prisma/schema.prisma`, `backend/prisma/migrations/0_init/migration.sql`, `backend/src/db/client.ts`, `backend/src/config/env.ts`, `backend/package.json`, and backend service, controller, and validator source at the backend revision. Source inspection describes implementation, not live deployment state.

## 2. Technology and configuration

| Concern | Source-verified implementation |
|---|---|
| Database | MySQL, declared by `datasource db { provider = "mysql" }`. |
| ORM/client | Prisma ORM and Prisma Client. `backend/package.json` requests `@prisma/client` and `prisma` at `^6.19.3`; the inspected `backend/package-lock.json` resolves the Prisma packages to 6.19.3. |
| Datasource URL | Prisma schema reads `env("DATABASE_URL")`; backend config passes its `databaseUrl` into `PrismaClient` datasource configuration. |
| Environment loading | `src/config/env.ts` imports `dotenv/config` and reads process environment. |
| Development fallback | If unset, `DATABASE_URL` defaults in source to a local MySQL URL. This documented fallback is not a production credential or deployment setting. |
| Production requirement | `loadConfig` throws if `NODE_ENV=production` and `DATABASE_URL` is absent. The source does not establish the actual production URL or server. |
| Client initialization | `getPrismaClient()` lazily constructs and caches one `PrismaClient` singleton. Development logs queries, errors, and warnings; other environments log errors. |
| Connection check | `checkDatabaseConnection()` runs `SELECT 1`, returns a boolean, and logs an error on failure. This is source behavior, not evidence that a live check was run. |
| Shutdown | `disconnectDatabase()` calls `$disconnect()` if initialized, then clears the singleton. The checked source provides this lifecycle function; deployment wiring/invocation is not established here. |
| Service access | Database-backed services obtain the client through `getPrismaClient()` by default. Constructors also accept a `PrismaClient` for injection. |

The schema, package manifest, and config establish MySQL, Prisma, and environment-driven configuration. They do not establish a deployed MySQL version, host, TLS mode, network location, pool settings, or production secret management. Never put actual credentials or full private connection URLs in documentation.

## 3. Models

The schema contains eight models. Prisma scalar types are shown as declared; `String` maps to `VARCHAR(191)` unless the migration uses `TEXT`, `Float` maps to `DOUBLE`, `Boolean` to `BOOLEAN`, and `DateTime` to `DATETIME(3)` in the inspected MySQL migration. `?` means nullable and `[]` denotes the relation collection on the Prisma side. Default and `@updatedAt` behavior are called out separately. All IDs are `String @id @default(uuid())` unless otherwise stated.

### 3.1 `User` — table `users`

Purpose: account identity and role referenced by report, history, road-closure, assistance, and assignment records.

| Field | Prisma type | Nullability / default / constraint |
|---|---|---|
| `id` | `String` | Required; primary key; `uuid()` default. |
| `displayName` | `String?` | Optional; no default. |
| `role` | `UserRole` | Required; default `CITIZEN`. |
| `isActive` | `Boolean` | Required; default `true`. |
| `createdAt` | `DateTime` | Required; default `now()`. |
| `updatedAt` | `DateTime` | Required; Prisma `@updatedAt`; no SQL default in initial migration. |
| `reportedIncidents` | `IncidentReport[]` | Relation collection `ReportedIncidents`; no scalar column. |
| `statusChanges` | `IncidentStatusHistory[]` | Relation collection `StatusChanges`; no scalar column. |
| `roadClosures` | `RoadClosure[]` | Relation collection `ReportedRoadClosures`; no scalar column. |
| `assistanceOffers` | `AssistanceOffer[]` | Relation collection `UserAssistanceOffers`; no scalar column. |
| `rescueAssignmentsGiven` | `RescueAssignment[]` | Relation collection `UserAssignments`; no scalar column. |

Indexes beyond the primary key: none declared.

### 3.2 `IncidentReport` — table `incident_reports`

Purpose: submitted incident/emergency report and current operational/verification state. `clientSubmissionId` is the unique client retry identity used by incident creation logic.

| Field | Prisma type | Nullability / default / constraint |
|---|---|---|
| `id` | `String` | Required; primary key; `uuid()` default. |
| `clientSubmissionId` | `String` | Required; unique. No schema default. |
| `reporterId` | `String?` | Optional foreign key to `User.id`. |
| `reporter` | `User?` | Optional relation `ReportedIncidents`; FK is `reporterId`; delete sets null. |
| `incidentType` | `IncidentType` | Required; no default. |
| `description` | `String` (`@db.Text`) | Required; SQL `TEXT`. |
| `latitude` | `Float` | Required; no default. |
| `longitude` | `Float` | Required; no default. |
| `severity` | `SeverityLevel` | Required; default `UNKNOWN`. |
| `createdAt` | `DateTime` | Required; no default. |
| `receivedAt` | `DateTime` | Required; default `now()`. |
| `locationCapturedAt` | `DateTime?` | Optional; no default. |
| `locationSource` | `LocationSource?` | Optional; no default. |
| `photoReference` | `String?` | Optional; no default. |
| `status` | `IncidentStatus` | Required; default `RECEIVED`. |
| `verificationStatus` | `VerificationStatus` | Required; default `UNVERIFIED`. |
| `updatedAt` | `DateTime` | Required; Prisma `@updatedAt`; no SQL default in initial migration. |
| `statusHistory` | `IncidentStatusHistory[]` | Relation collection; no scalar column. |
| `assistanceOffers` | `AssistanceOffer[]` | Relation collection; no scalar column. |
| `rescueAssignments` | `RescueAssignment[]` | Relation collection; no scalar column. |

Indexes: unique `clientSubmissionId`; individual indexes on `status`, `incidentType`, `severity`, and `createdAt`; composite index on `(latitude, longitude)`; primary key on `id`.

### 3.3 `IncidentStatusHistory` — table `incident_status_history`

Purpose: audit records for incident status transitions, including the initial `RECEIVED` state.

| Field | Prisma type | Nullability / default / constraint |
|---|---|---|
| `id` | `String` | Required; primary key; `uuid()` default. |
| `incidentId` | `String` | Required foreign key to `IncidentReport.id`. |
| `incident` | `IncidentReport` | Required relation; delete cascades. |
| `previousStatus` | `IncidentStatus?` | Optional; null for initial history record. |
| `newStatus` | `IncidentStatus` | Required; no default. |
| `changedByUserId` | `String?` | Optional foreign key to `User.id`. |
| `changedByUser` | `User?` | Optional relation `StatusChanges`; delete sets null. |
| `reason` | `String?` (`@db.Text`) | Optional SQL `TEXT`. |
| `requestId` | `String?` | Optional; no default. |
| `createdAt` | `DateTime` | Required; default `now()`. |

Indexes: individual indexes on `incidentId` and `createdAt`; primary key on `id`.

### 3.4 `RoadClosure` — table `road_closures`

Purpose: reported road condition/closure with location, verification, and expiry information.

| Field | Prisma type | Nullability / default / constraint |
|---|---|---|
| `id` | `String` | Required; primary key; `uuid()` default. |
| `reportedByUserId` | `String?` | Optional foreign key to `User.id`. |
| `reportedByUser` | `User?` | Optional relation `ReportedRoadClosures`; delete sets null. |
| `description` | `String` (`@db.Text`) | Required SQL `TEXT`. |
| `latitude` | `Float` | Required; no default. |
| `longitude` | `Float` | Required; no default. |
| `source` | `String` | Required; no default. |
| `reportedAt` | `DateTime` | Required; no default. |
| `receivedAt` | `DateTime` | Required; default `now()`. |
| `expiresAt` | `DateTime?` | Optional; no default. |
| `verificationStatus` | `VerificationStatus` | Required; default `UNVERIFIED`. |
| `status` | `RoadConditionStatus` | Required; default `ACTIVE`. |
| `createdAt` | `DateTime` | Required; default `now()`. |
| `updatedAt` | `DateTime` | Required; Prisma `@updatedAt`; no SQL default in initial migration. |

Indexes: individual indexes on `status` and `verificationStatus`; composite index on `(latitude, longitude)`; primary key on `id`.

### 3.5 `AssistanceOffer` — table `assistance_offers`

Purpose: a user's offer of a type of assistance for an incident.

| Field | Prisma type | Nullability / default / constraint |
|---|---|---|
| `id` | `String` | Required; primary key; `uuid()` default. |
| `incidentId` | `String` | Required foreign key to `IncidentReport.id`. |
| `incident` | `IncidentReport` | Required relation; delete cascades. |
| `offeredByUserId` | `String` | Required foreign key to `User.id`. |
| `offeredByUser` | `User` | Required relation `UserAssistanceOffers`; delete cascades. |
| `assistanceType` | `AssistanceType` | Required; no default. |
| `message` | `String?` (`@db.Text`) | Optional SQL `TEXT`. |
| `status` | `AssistanceOfferStatus` | Required; default `OFFERED`. |
| `expiresAt` | `DateTime?` | Optional; no default. |
| `createdAt` | `DateTime` | Required; default `now()`. |
| `updatedAt` | `DateTime` | Required; Prisma `@updatedAt`; no SQL default in initial migration. |

Indexes: individual indexes on `incidentId`, `offeredByUserId`, and `status`; primary key on `id`.

### 3.6 `RescueTeam` — table `rescue_teams`

Purpose: named response team that may receive incident assignments.

| Field | Prisma type | Nullability / default / constraint |
|---|---|---|
| `id` | `String` | Required; primary key; `uuid()` default. |
| `name` | `String` | Required; unique. |
| `teamType` | `RescueTeamType` | Required; no default. |
| `isActive` | `Boolean` | Required; default `true`. |
| `createdAt` | `DateTime` | Required; default `now()`. |
| `updatedAt` | `DateTime` | Required; Prisma `@updatedAt`; no SQL default in initial migration. |
| `assignments` | `RescueAssignment[]` | Relation collection; no scalar column. |

Indexes: unique constraint on `name`; individual indexes on `teamType` and `isActive`; primary key on `id`.

### 3.7 `RescueAssignment` — table `rescue_assignments`

Purpose: assignment of a rescue team to an incident, with current assignment status and optional assigning user.

| Field | Prisma type | Nullability / default / constraint |
|---|---|---|
| `id` | `String` | Required; primary key; `uuid()` default. |
| `incidentId` | `String` | Required foreign key to `IncidentReport.id`. |
| `incident` | `IncidentReport` | Required relation; delete cascades. |
| `rescueTeamId` | `String` | Required foreign key to `RescueTeam.id`. |
| `rescueTeam` | `RescueTeam` | Required relation; delete cascades. |
| `status` | `RescueAssignmentStatus` | Required; default `ASSIGNED`. |
| `assignedByUserId` | `String?` | Optional foreign key to `User.id`. |
| `assignedByUser` | `User?` | Optional relation `UserAssignments`; delete sets null. |
| `assignedAt` | `DateTime` | Required; default `now()`. |
| `updatedAt` | `DateTime` | Required; Prisma `@updatedAt`; no SQL default in initial migration. |
| `completedAt` | `DateTime?` | Optional; no default. |
| `notes` | `String?` (`@db.Text`) | Optional SQL `TEXT`. |

Indexes: individual indexes on `incidentId`, `rescueTeamId`, and `status`; primary key on `id`.

### 3.8 `WeatherAlert` — table `weather_alerts`

Purpose: normalized weather alert cache keyed by provider and provider alert identifier. It has no relation to another model.

| Field | Prisma type | Nullability / default / constraint |
|---|---|---|
| `id` | `String` | Required; primary key; `uuid()` default. |
| `source` | `String` | Required; no default. |
| `sourceAlertId` | `String` | Required; no default. |
| `alertType` | `String` | Required; no default. |
| `severity` | `String` | Required; no default. |
| `issuedAt` | `DateTime` | Required; no default. |
| `validFrom` | `DateTime?` | Optional; no default. |
| `expiresAt` | `DateTime?` | Optional; no default. |
| `coverage` | `String?` (`@db.Text`) | Optional SQL `TEXT`. |
| `sourceReference` | `String?` | Optional; no default. |
| `retrievedAt` | `DateTime` | Required; default `now()`. |
| `status` | `WeatherAlertStatus` | Required; default `ACTIVE`. |
| `createdAt` | `DateTime` | Required; default `now()`. |
| `updatedAt` | `DateTime` | Required; Prisma `@updatedAt`; no SQL default in initial migration. |

Indexes: composite unique constraint on `(source, sourceAlertId)`; individual indexes on `status`, `issuedAt`, and `expiresAt`; primary key on `id`.

## 4. Enums

These are the exact Prisma enum names and values from the inspected schema. The migration represents them as MySQL `ENUM` columns rather than standalone PostgreSQL-style enum types.

| Enum | Allowed values | Used by / purpose |
|---|---|---|
| `UserRole` | `CITIZEN`, `RESPONDER`, `OPERATOR`, `ADMIN` | `User.role`; account authorization role. |
| `IncidentType` | `FLOOD`, `FIRE`, `EARTHQUAKE`, `LANDSLIDE`, `ROAD_BLOCKAGE`, `MEDICAL`, `OTHER` | `IncidentReport.incidentType`; report category. |
| `SeverityLevel` | `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`, `UNKNOWN` | `IncidentReport.severity`; report severity. |
| `LocationSource` | `GPS`, `USER_PIN`, `LAST_KNOWN` | `IncidentReport.locationSource`; origin of location capture. |
| `IncidentStatus` | `RECEIVED`, `UNDER_REVIEW`, `VERIFIED`, `ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, `REJECTED`, `DUPLICATE` | `IncidentReport.status`; `IncidentStatusHistory.previousStatus` and `.newStatus`; incident lifecycle. |
| `VerificationStatus` | `UNVERIFIED`, `VERIFIED`, `REJECTED`, `NEEDS_MORE_INFORMATION`, `UNKNOWN` | `IncidentReport.verificationStatus`, `RoadClosure.verificationStatus`; verification outcome. |
| `RoadConditionStatus` | `ACTIVE`, `CLEARED`, `EXPIRED` | `RoadClosure.status`; road-condition lifecycle. |
| `AssistanceType` | `FIRST_AID`, `TRANSPORT`, `FOOD_WATER`, `SHELTER`, `PHYSICAL_LABOR`, `EQUIPMENT`, `OTHER` | `AssistanceOffer.assistanceType`; offered help category. |
| `AssistanceOfferStatus` | `OFFERED`, `ACCEPTED`, `DECLINED`, `CANCELLED`, `IN_PROGRESS`, `COMPLETED`, `EXPIRED` | `AssistanceOffer.status`; offer lifecycle. |
| `RescueTeamType` | `MEDICAL`, `EVACUATION`, `FIRE_RESCUE`, `GENERAL_RELIEF`, `LOGISTICS` | `RescueTeam.teamType`; team category. |
| `RescueAssignmentStatus` | `UNASSIGNED`, `ASSIGNED`, `ACKNOWLEDGED`, `EN_ROUTE`, `ON_SCENE`, `COMPLETED`, `CANCELLED`, `UNABLE_TO_RESPOND` | `RescueAssignment.status`; assignment lifecycle. |
| `WeatherAlertStatus` | `ACTIVE`, `UPCOMING`, `EXPIRED`, `STALE`, `UNKNOWN` | `WeatherAlert.status`; cache freshness/validity classification. |

## 5. Relationships

The schema and initial SQL migration define nine foreign-key relationships. All foreign keys use `ON UPDATE CASCADE`. Deletion behavior is stated from the SQL migration and matching Prisma `onDelete` declarations. Parent-to-child is one-to-many in every relationship; the child-side foreign key nullability determines whether each child must have a parent.

| Parent → child | Foreign key | Cardinality and nullability | On parent delete | On referenced key update |
|---|---|---|---|---|
| `User` → `IncidentReport` | `IncidentReport.reporterId` | One user to zero or many reports; optional reporter on each report. | `SET NULL` | `CASCADE` |
| `IncidentReport` → `IncidentStatusHistory` | `IncidentStatusHistory.incidentId` | One report to zero or many history rows; required incident on each history row. | `CASCADE` | `CASCADE` |
| `User` → `IncidentStatusHistory` | `IncidentStatusHistory.changedByUserId` | One user to zero or many history rows; optional actor on each row. | `SET NULL` | `CASCADE` |
| `User` → `RoadClosure` | `RoadClosure.reportedByUserId` | One user to zero or many road closures; optional reporter on each closure. | `SET NULL` | `CASCADE` |
| `IncidentReport` → `AssistanceOffer` | `AssistanceOffer.incidentId` | One report to zero or many offers; required incident on each offer. | `CASCADE` | `CASCADE` |
| `User` → `AssistanceOffer` | `AssistanceOffer.offeredByUserId` | One user to zero or many offers; required offerer on each offer. | `CASCADE` | `CASCADE` |
| `IncidentReport` → `RescueAssignment` | `RescueAssignment.incidentId` | One report to zero or many assignments; required incident on each assignment. | `CASCADE` | `CASCADE` |
| `RescueTeam` → `RescueAssignment` | `RescueAssignment.rescueTeamId` | One team to zero or many assignments; required team on each assignment. | `CASCADE` | `CASCADE` |
| `User` → `RescueAssignment` | `RescueAssignment.assignedByUserId` | One user to zero or many assignments; optional assigning user on each assignment. | `SET NULL` | `CASCADE` |

There is no declared road-closure reporter requirement, no WeatherAlert foreign key, and no direct `User`-to-`RescueTeam` relation. Referential actions are database foreign-key behavior; API authorization and validation remain separate controls.

## 6. Entity relationship diagram

The diagram captures all eight models and nine declared relationships. `PK` marks primary keys and `FK` marks foreign keys. The diagram represents the inspected source schema; it does not prove that the migration has been executed against any running database.

```mermaid
erDiagram
    User {
        String id PK
        String displayName
        UserRole role
        Boolean isActive
        DateTime createdAt
        DateTime updatedAt
    }
    IncidentReport {
        String id PK
        String clientSubmissionId UK
        String reporterId FK
        IncidentType incidentType
        String description
        Float latitude
        Float longitude
        SeverityLevel severity
        DateTime createdAt
        DateTime receivedAt
        IncidentStatus status
        VerificationStatus verificationStatus
        DateTime updatedAt
    }
    IncidentStatusHistory {
        String id PK
        String incidentId FK
        IncidentStatus previousStatus
        IncidentStatus newStatus
        String changedByUserId FK
        DateTime createdAt
    }
    RoadClosure {
        String id PK
        String reportedByUserId FK
        String description
        Float latitude
        Float longitude
        RoadConditionStatus status
        VerificationStatus verificationStatus
    }
    AssistanceOffer {
        String id PK
        String incidentId FK
        String offeredByUserId FK
        AssistanceType assistanceType
        AssistanceOfferStatus status
    }
    RescueTeam {
        String id PK
        String name UK
        RescueTeamType teamType
        Boolean isActive
    }
    RescueAssignment {
        String id PK
        String incidentId FK
        String rescueTeamId FK
        String assignedByUserId FK
        RescueAssignmentStatus status
    }
    WeatherAlert {
        String id PK
        String source
        String sourceAlertId
        String alertType
        String severity
        WeatherAlertStatus status
    }
    User o|--o{ IncidentReport : reports
    IncidentReport ||--o{ IncidentStatusHistory : history
    User o|--o{ IncidentStatusHistory : changes
    User o|--o{ RoadClosure : reports
    IncidentReport ||--o{ AssistanceOffer : receives
    User ||--o{ AssistanceOffer : offers
    IncidentReport ||--o{ RescueAssignment : assigned
    RescueTeam ||--o{ RescueAssignment : receives
    User o|--o{ RescueAssignment : assigns
```

The relationship markers adjacent to the parent entity indicate how many parent records each child record may reference: `o|` means zero or one parent, while `||` means exactly one parent. The marker adjacent to the child entity, `o{`, indicates that a parent may have zero or many related child records. The detailed model tables provide field-level nullability information.

## 7. Constraints, indexes, and data integrity

### 7.1 Database-enforced rules

- Each model has a primary key on `id`.
- Unique constraints: `IncidentReport.clientSubmissionId`, `RescueTeam.name`, and the composite `(WeatherAlert.source, WeatherAlert.sourceAlertId)`.
- The nine foreign keys and their delete/update actions are listed in Section 5.
- The migration marks fields without Prisma `?` as `NOT NULL` and nullable fields as `NULL`.
- Enum columns constrain stored values to their listed enum members. MySQL `ENUM` behavior applies at the database layer.
- Indexes are exactly those listed under each model. No other composite uniqueness or spatial index is declared.
- SQL stores coordinates as `DOUBLE`; the migration does not define geographic/spatial columns or database `CHECK` constraints for coordinate ranges.
- `@updatedAt` is Prisma-managed timestamp behavior; the initial migration declares those columns `NOT NULL` without a SQL default.

### 7.2 Application validation versus database constraints

The API validators use Zod for request-shape and value checks. Examples in the inspected validators include UUID and enum checks, required fields, string lengths, numeric coordinate ranges, and rejection of unknown fields. These request checks are not all database constraints. Prisma Client also provides typed query construction and performs client-side input handling, but it does not replace the database's primary, unique, nullability, enum, or foreign-key enforcement.

`clientSubmissionId` is required and unique in the schema. Incident creation first looks up the submission ID. If an existing report matches the submitted incident type and coordinates within the service's tolerance, the service returns that existing report as a duplicate; materially different type or location is reported as a conflict. The database unique key closes the concurrent insert race: on Prisma `P2002`, the service rereads by submission ID and returns the concurrent record if found. This supports retry deduplication for this path; it is not a general exactly-once guarantee.

## 8. Migration

The inspected migration directory is `backend/prisma/migrations/0_init/`, containing `migration.sql`. The SQL is the initial schema migration: it creates all eight tables with the MySQL `utf8mb4` character set and `utf8mb4_unicode_ci` collation, creates the enum-valued columns, primary/unique/index constraints, and then adds the nine foreign keys.

Migration details verified against the SQL:

- Tables: `users`, `incident_reports`, `incident_status_history`, `road_closures`, `assistance_offers`, `rescue_teams`, `rescue_assignments`, and `weather_alerts`.
- Unique keys: report `clientSubmissionId`, team `name`, and weather alert `(source, sourceAlertId)`.
- Foreign keys and referential actions: as listed in Section 5.
- All declared Prisma indexes are present in the migration, including the two coordinate composites and the weather alert composite unique index.

The schema and migration at the backend revision agree on model fields, mapped table names, enum values, indexes, uniqueness, nullability, and referential actions. The dashboard revision has byte-identical schema and initial migration files. Prisma migration files in the repository describe intended database changes; their presence does not establish that migration deployment succeeded or that any live database currently matches them. The package scripts define `prisma:migrate` (`prisma migrate dev`) and `prisma:deploy` (`prisma migrate deploy`); neither was executed for this documentation task.

## 9. Database operations in backend services

The descriptions below reflect service source behavior and do not assert runtime success.

| Operation | Source-observed database behavior |
|---|---|
| Create incident | `IncidentService.createReport` inserts an `IncidentReport` and initial `IncidentStatusHistory` row in one interactive Prisma transaction. The report starts `RECEIVED` and `UNVERIFIED`; a missing authenticated user is stored as a null reporter/actor. |
| Retry incident creation | Reads by unique `clientSubmissionId`, compares incident type and coordinates, then returns the existing record as duplicate or raises a conflict. On `P2002`, it re-reads to handle a concurrent create. |
| Read/list incidents | Uses Prisma `findFirst`, `findUnique`, and `findMany`; list filters may include status, type, and updated time, and use cursor pagination. Reporter identity is selected then sanitized before output. |
| Update incident status | Reads the report, applies role and transition checks in service code, then updates the report and inserts history in one transaction. Same-status requests without a verification change return without a write. |
| Create rescue team | Inserts one `RescueTeam`; team name uniqueness is enforced by the database. |
| Create rescue assignment | Checks incident and active team, then transactionally inserts the assignment. If incident status was `VERIFIED`, the transaction also advances it to `ASSIGNED` and writes status history. |
| Update rescue assignment | Reads current assignment, validates a status transition and updates status, optional notes, and `completedAt` when completed. This update is not wrapped in a multi-record transaction. |
| Create/update assistance offer | Reads incident before creation and inserts the offer. Status update reads offer and incident, checks lifecycle and identity/role, then updates the offer. These operations are not wrapped in a multi-record transaction. |
| Create/update road closure | Creates closure with optional reporter, source fields, and computed initial verification status. Update reads closure, checks reporter/coordinator authorization, and updates status (and verification for coordinators). No transaction spans multiple records. |
| Refresh weather alerts | Fetches through the configured service provider, normalizes each alert, and individually `upsert`s by the composite unique `(source, sourceAlertId)`. A per-item database error is swallowed and processing continues. Reads query cached rows and recompute freshness in application memory; read-time recomputation is not written back. |
| Batch report sync | `SyncService` processes reports one by one and delegates create requests to `IncidentService`; each report creation has its own transaction. The batch as a whole is not one atomic transaction. |

The inspected source does not show a transaction spanning unrelated requests or external provider calls. Multi-record incident writes described above are atomic within their Prisma transaction. Other service writes are single operations or sequences without an enclosing transaction, so their broader atomicity is not established.

## 10. Transaction and consistency behavior

Two relevant multi-record workflows use Prisma interactive transactions:

1. Initial incident creation writes the incident and its first status-history event together.
2. Status changes write the report state and corresponding history event together. Assignment creation may also update a verified incident and create the history event in the same transaction as the assignment.

The unique `clientSubmissionId` constraint plus pre-read and `P2002` recovery supports idempotent responses for retries reaching incident creation. A conflicting retry can be rejected when incident type or coordinates differ by more than the implementation's tolerance. Other fields are not included in that material-difference comparison. Batch sync is sequential per item and can partially succeed; no all-or-nothing batch transaction is shown. No exactly-once delivery, distributed transaction, or external-system consistency guarantee is claimed.

## 11. Security and privacy

Evidence-backed controls include environment-based `DATABASE_URL` configuration, parameterized Prisma Client operations in services, API authentication/authorization checks for protected operations, and selected reporter fields in incident queries. `IncidentService.sanitizeReport` returns reporter details only to an ADMIN/OPERATOR or the report's own authenticated user; otherwise it sets `reporter` to null. Assistance and assignment services also select or shape some related user/team data for responses.

These controls do not establish encrypted database transport/storage, production credential rotation or secret-manager use, network isolation, least-privilege database accounts, automated backups, retention/deletion workflows, or incident-response procedures. Sensitive-data classification and comprehensive privacy controls remain unverified. Development Prisma logging includes query logs, so logging configuration and handling should be considered in deployment; no production logging destination or retention policy is established by the inspected source.

## 12. Limitations and pending decisions

The repository evidence does not determine:

- Which MySQL server/version and database URL are used in a deployed environment.
- Whether the initial migration has been applied to any target database.
- The production migration deployment and rollback procedure.
- Connection pooling and production connection limits.
- Backup frequency, restore testing, recovery objectives, and disaster recovery ownership.
- Data retention, deletion, export, and privacy requirements.
- Production database access policies, encryption, network boundaries, or monitoring/alerting.
- Whether current indexes are sufficient under measured production workloads; no query-plan or load evaluation is included here.

These are unresolved operational or product decisions, not implemented capabilities documented by the schema.

**Related-document discrepancy — pending reconciliation:** `docs/project-overview/PROJECT_SCOPE.md` still labels MySQL/Prisma as proposed pending repository verification and SQLite as proposed pending storage verification. This source inspection verifies Prisma/MySQL for the backend and JSON-file storage on native mobile plus in-memory storage on web; SQLite is not evidenced. The scope document was not changed in this task.

## 13. Proposed Future Data Model and Legacy Proposal Reconciliation

`docs/DATABASE_SCHEMA.md` is a proposal, not implementation evidence. Most of its entity concepts now correspond to the eight source-verified Prisma models above. The following distinctions preserve its useful design guidance without adding proposed fields or entities to the implemented schema:

| Legacy concept or proposal | Current implementation boundary | Pending design question |
|---|---|---|
| User identity, role, active state, and display name | These fields are represented by `User`; `displayName` is nullable. The schema does not define password storage or an external identity-provider model. | Confirm identity/authentication approach, anonymous-report policy, and minimum profile data. The legacy recommendation never to store plaintext passwords remains a security principle, not a schema claim. |
| Incident report, stable IDs, and time/status distinctions | `IncidentReport` has a Prisma UUID default for `id`, required unique `clientSubmissionId`, client `createdAt`, server-defaulted `receivedAt`, separate incident and verification statuses, and optional location capture metadata. Local synchronization state is not a Prisma field. | Reconcile client/server ID and timestamp semantics with API contracts; define how local sync state is represented outside the server schema. |
| Incident status history and audit data | `IncidentStatusHistory` stores status transitions, optional actor/reason/request ID, and creation time; initial report and history writes are transactionally paired in inspected service code. | Audit completeness and retention policy remain operational decisions; the model alone does not establish a complete audit system. |
| Road closure location | `RoadClosure` stores required latitude/longitude values, source and report/receipt/expiry times. The migration uses `DOUBLE` and a regular composite index, not a spatial type/index. | The legacy point-versus-road-segment/geometry choice is unresolved. Segment IDs, geometry, or spatial columns are not present and must not be inferred. |
| Assistance and rescue resources | `AssistanceOffer`, `RescueTeam`, and `RescueAssignment` represent offers, teams, and incident-team assignments. Multiple assignment rows per incident are structurally possible. There is no separate resource inventory or assignment-history model. | Define whether reassignment needs a distinct history/audit record, and whether inventory, availability, or delivery records belong in scope. |
| Weather alert coverage and source | `WeatherAlert` includes provider/source IDs, optional text `coverage`, validity/freshness timestamps, and a compound unique source key; it has no incident foreign key. | Define coverage representation, provider terms, retention, and any future relationship only through a reviewed design. |

These implemented models remain the current MySQL baseline. The proposal does not justify adding columns, relations, constraints, or indexes without requirements and source changes reviewed separately.

### 13.1 Proposed offline/local data and data-governance guidance

The root proposal mentions local SQLite tables such as `local_reports` and `sync_queue`, plus minimal cached data. These are **Proposed — not implemented in the inspected database or mobile source**. The inspected app instead uses JSON file storage on native platforms and an in-memory store on web; this local report storage is separate from the Prisma/MySQL server database. There are no Prisma models or server tables for the proposed local queue/cache. A local `SYNCED`/server-acknowledged state indicates a backend response in the current mobile flow, but does not mean the incident was verified or dispatched.

The legacy design principles remain useful for future decisions: use stable retry identifiers; retain client creation time separately from server receipt/update time; keep local synchronization, incident, and verification states distinct; validate coordinates and required fields; and choose indexes from actual query needs. The current schema already has several related controls, but these principles do not imply additional implemented fields or constraints.

### 13.2 Location, privacy, and retention considerations

Location handling currently uses latitude/longitude scalar fields for reports and closures, with application validation on API inputs and non-spatial composite indexes in MySQL. Required geographic precision, last-known/current-location semantics, photo/evidence storage, consent, location access, data retention/deletion, and the MVP entity boundary require product/privacy review. No retention schedule or local SQLite schema is established by source.

The legacy document's named ownership of Prisma migrations is not confirmed by source evidence; schema ownership and migration approval remain project decisions. Existing Prisma enum values are documented as implemented above; any future enum changes must be reconciled with API and lifecycle contracts rather than assumed from the proposal.

## 14. AI/ML database status

The inspected Prisma schema defines no dedicated persistence models for any of the four documented AI/ML modules:

1. Reinforcement Learning (RL).
2. User Data Analysis and Report.
3. Rescue Prioritisation.
4. Central AI Integration.

No hypothetical AI/ML tables are included in the schema or ER diagram. This statement concerns dedicated models in the inspected Prisma schema; it does not assert anything about uninspected external systems.

## SRS target-model boundary — pending approval

The eight Prisma models and initial migration described above are **source-snapshot facts**. The [master SRS](../project-overview/SRS.md) §19 lists candidate LocationSnapshot/Evidence, NotificationAttempt, SyncReceipt, reward wallet/ledger, penalty/appeal, AI and relief entities. None of those candidate rows is represented as an applied migration by this document. FR-LOC-01–04 conflicts with current required non-null incident coordinates; OD-03 and OD-16 must resolve the data contract, historical provenance, additive migration/backfill and rollback before schema work. OD-04 concerns device-local storage separately; a future native SQLite queue is not a MySQL table. Keep exact fields in this reference and the relationship diagram in [ER_DIAGRAM.md](../architecture/ER_DIAGRAM.md).

## 15. Related documentation

- [Project Overview](../project-overview/PROJECT_OVERVIEW.md)
- [Software Requirements Specification](../project-overview/SRS.md)
- [System Architecture](../architecture/SYSTEM_ARCHITECTURE.md)
- [Software Design Specification](../architecture/SDS.md)
- [Component Diagram](../architecture/COMPONENT_DIAGRAM.md)
- [ER Diagram](../architecture/ER_DIAGRAM.md)
- [API Documentation](API_DOCUMENTATION.md)
- [Security Documentation](SECURITY.md)
- [Routing and Reinforcement Learning](ROUTING_RL.md)

# Entity Relationship Diagram (ERD)

## 1. Purpose

This document describes the database models evidenced in the audited Prisma schema and the initial MySQL migration. It records fields, enum values, keys, relationships, referential actions, indexes, defaults, and schema-to-migration comparisons. It does not claim that the database is running, populated, deployed, or migration-applied.

## 2. Source of Truth and Inspection Scope

**Source-verified:** The primary schema inspected is `backend/prisma/schema.prisma` at `origin/feature/backend`, commit `809cb67467e4c52a555cd888ecec0dd77cad986e` (2026-11-01, `fix(backend): preserve routing closure and duration fields`). The migration inspected is `backend/prisma/migrations/0_init/migration.sql`, the only migration directory/file present on that branch.

The schema and initial migration have the same Git blob IDs on `origin/feature/backend` and `origin/feature/dashboard` (`8f996d3b0f78aa7d9acc447f935c68a200b58c72` for the schema; `a97d0a2206c3104926023bc9052fd8827a5029db` for the SQL). No different schema copy was found in the other available remote-tracking branches; `origin/main` has no `backend/prisma/schema.prisma`. The inspected schema/migration pair is therefore internally consistent across the two branches that contain it; no branch discrepancy was found.

**Migration-verified:** The initial SQL creates eight tables and nine foreign-key constraints. The presence of this file does not establish that it has been applied. Schema and migration inspection was read-only; no database connection or migration command was run.

## 3. Database Technology and ORM

**Source-verified:** The schema declares `provider = "mysql"` and reads its datasource URL from `DATABASE_URL`. It uses the `prisma-client-js` generator. The backend constructs a Prisma Client in `backend/src/db/client.ts` and supplies the configured database URL. The backend configuration contains a development fallback URL and requires `DATABASE_URL` in production; neither setting establishes a live connection.

Prisma model names are the ORM-facing names. Each `@@map` below maps the model to a snake_case MySQL table; fields without a field-level mapping keep their Prisma field names as SQL column names. Prisma Client is the backend ORM access layer, not a separate database. MySQL is the only database provider evidenced in this schema.

## 4. Database Model Overview

There are eight source-defined models and twelve source-defined enums. The schema contains no tables for Bluetooth transport, advanced offline synchronization, disaster intelligence, recovery workflows, or the four AI/ML modules.

| Prisma model | MySQL table | Responsibility indicated by fields and relations |
| --- | --- | --- |
| `User` | `users` | User identity, role, active state, and inverse relations to reports, histories, closures, offers, and assignments. |
| `IncidentReport` | `incident_reports` | Incident details, location, status, verification, receipt and creation timestamps, and optional reporter. |
| `IncidentStatusHistory` | `incident_status_history` | Incident status transitions, optional actor, reason, request ID, and creation time. |
| `RoadClosure` | `road_closures` | Reported road condition, location, source, verification, status, and timestamps. |
| `AssistanceOffer` | `assistance_offers` | Assistance offered for an incident by a user, with type, status, and optional message/expiry. |
| `RescueTeam` | `rescue_teams` | Named team, team type, active state, and assignments. |
| `RescueAssignment` | `rescue_assignments` | Assignment linking an incident and rescue team, with status, optional assigning user, and timestamps/notes. |
| `WeatherAlert` | `weather_alerts` | Source alert identity, content, validity/freshness fields, and status. |

## 5. Complete Model Field Reference

Types, nullability, relation fields, and defaults below follow the Prisma schema. A `?` on a scalar or singular relation means optional/nullable. Relation-list fields (`[]`) are Prisma relation fields, not stored columns. “No default” means the schema declares no default for that field.

### `User` → `users`

| Field | Prisma type | Nullability/default and notes |
| --- | --- | --- |
| `id` | `String` | Required; primary key; `@default(uuid())`. |
| `displayName` | `String?` | Optional; no default. |
| `role` | `UserRole` | Required; `@default(CITIZEN)`. |
| `isActive` | `Boolean` | Required; `@default(true)`. |
| `createdAt` | `DateTime` | Required; `@default(now())`. |
| `updatedAt` | `DateTime` | Required; `@updatedAt`; no SQL default in initial migration. |
| `reportedIncidents` | `IncidentReport[]` | Inverse of `IncidentReport.reporter`; relation `ReportedIncidents`. |
| `statusChanges` | `IncidentStatusHistory[]` | Inverse of `IncidentStatusHistory.changedByUser`; relation `StatusChanges`. |
| `roadClosures` | `RoadClosure[]` | Inverse of `RoadClosure.reportedByUser`; relation `ReportedRoadClosures`. |
| `assistanceOffers` | `AssistanceOffer[]` | Inverse of `AssistanceOffer.offeredByUser`; relation `UserAssistanceOffers`. |
| `rescueAssignmentsGiven` | `RescueAssignment[]` | Inverse of `RescueAssignment.assignedByUser`; relation `UserAssignments`. |

### `IncidentReport` → `incident_reports`

| Field | Prisma type | Nullability/default and notes |
| --- | --- | --- |
| `id` | `String` | Required; primary key; `@default(uuid())`. |
| `clientSubmissionId` | `String` | Required; unique; no default. |
| `reporterId` | `String?` | Optional foreign key to `User.id`; no default. |
| `reporter` | `User?` | Optional relation `ReportedIncidents`; `onDelete: SetNull`. |
| `incidentType` | `IncidentType` | Required; no default. |
| `description` | `String` | Required; `@db.Text`; no default. |
| `latitude` | `Float` | Required; no default. |
| `longitude` | `Float` | Required; no default. |
| `severity` | `SeverityLevel` | Required; `@default(UNKNOWN)`. |
| `createdAt` | `DateTime` | Required; no default. |
| `receivedAt` | `DateTime` | Required; `@default(now())`. |
| `locationCapturedAt` | `DateTime?` | Optional; no default. |
| `locationSource` | `LocationSource?` | Optional; no default. |
| `photoReference` | `String?` | Optional; no default. |
| `status` | `IncidentStatus` | Required; `@default(RECEIVED)`. |
| `verificationStatus` | `VerificationStatus` | Required; `@default(UNVERIFIED)`. |
| `updatedAt` | `DateTime` | Required; `@updatedAt`; no SQL default in initial migration. |
| `statusHistory` | `IncidentStatusHistory[]` | Inverse of `IncidentStatusHistory.incident`. |
| `assistanceOffers` | `AssistanceOffer[]` | Inverse of `AssistanceOffer.incident`. |
| `rescueAssignments` | `RescueAssignment[]` | Inverse of `RescueAssignment.incident`. |

### `IncidentStatusHistory` → `incident_status_history`

| Field | Prisma type | Nullability/default and notes |
| --- | --- | --- |
| `id` | `String` | Required; primary key; `@default(uuid())`. |
| `incidentId` | `String` | Required foreign key to `IncidentReport.id`; no default. |
| `incident` | `IncidentReport` | Required relation; `onDelete: Cascade`. |
| `previousStatus` | `IncidentStatus?` | Optional; no default. |
| `newStatus` | `IncidentStatus` | Required; no default. |
| `changedByUserId` | `String?` | Optional foreign key to `User.id`; no default. |
| `changedByUser` | `User?` | Optional relation `StatusChanges`; `onDelete: SetNull`. |
| `reason` | `String?` | Optional; `@db.Text`; no default. |
| `requestId` | `String?` | Optional; no default. |
| `createdAt` | `DateTime` | Required; `@default(now())`. |

### `RoadClosure` → `road_closures`

| Field | Prisma type | Nullability/default and notes |
| --- | --- | --- |
| `id` | `String` | Required; primary key; `@default(uuid())`. |
| `reportedByUserId` | `String?` | Optional foreign key to `User.id`; no default. |
| `reportedByUser` | `User?` | Optional relation `ReportedRoadClosures`; `onDelete: SetNull`. |
| `description` | `String` | Required; `@db.Text`; no default. |
| `latitude` | `Float` | Required; no default. |
| `longitude` | `Float` | Required; no default. |
| `source` | `String` | Required; no default. |
| `reportedAt` | `DateTime` | Required; no default. |
| `receivedAt` | `DateTime` | Required; `@default(now())`. |
| `expiresAt` | `DateTime?` | Optional; no default. |
| `verificationStatus` | `VerificationStatus` | Required; `@default(UNVERIFIED)`. |
| `status` | `RoadConditionStatus` | Required; `@default(ACTIVE)`. |
| `createdAt` | `DateTime` | Required; `@default(now())`. |
| `updatedAt` | `DateTime` | Required; `@updatedAt`; no SQL default in initial migration. |

### `AssistanceOffer` → `assistance_offers`

| Field | Prisma type | Nullability/default and notes |
| --- | --- | --- |
| `id` | `String` | Required; primary key; `@default(uuid())`. |
| `incidentId` | `String` | Required foreign key to `IncidentReport.id`; no default. |
| `incident` | `IncidentReport` | Required relation; `onDelete: Cascade`. |
| `offeredByUserId` | `String` | Required foreign key to `User.id`; no default. |
| `offeredByUser` | `User` | Required relation `UserAssistanceOffers`; `onDelete: Cascade`. |
| `assistanceType` | `AssistanceType` | Required; no default. |
| `message` | `String?` | Optional; `@db.Text`; no default. |
| `status` | `AssistanceOfferStatus` | Required; `@default(OFFERED)`. |
| `expiresAt` | `DateTime?` | Optional; no default. |
| `createdAt` | `DateTime` | Required; `@default(now())`. |
| `updatedAt` | `DateTime` | Required; `@updatedAt`; no SQL default in initial migration. |

### `RescueTeam` → `rescue_teams`

| Field | Prisma type | Nullability/default and notes |
| --- | --- | --- |
| `id` | `String` | Required; primary key; `@default(uuid())`. |
| `name` | `String` | Required; unique; no default. |
| `teamType` | `RescueTeamType` | Required; no default. |
| `isActive` | `Boolean` | Required; `@default(true)`. |
| `createdAt` | `DateTime` | Required; `@default(now())`. |
| `updatedAt` | `DateTime` | Required; `@updatedAt`; no SQL default in initial migration. |
| `assignments` | `RescueAssignment[]` | Inverse of `RescueAssignment.rescueTeam`. |

### `RescueAssignment` → `rescue_assignments`

| Field | Prisma type | Nullability/default and notes |
| --- | --- | --- |
| `id` | `String` | Required; primary key; `@default(uuid())`. |
| `incidentId` | `String` | Required foreign key to `IncidentReport.id`; no default. |
| `incident` | `IncidentReport` | Required relation; `onDelete: Cascade`. |
| `rescueTeamId` | `String` | Required foreign key to `RescueTeam.id`; no default. |
| `rescueTeam` | `RescueTeam` | Required relation; `onDelete: Cascade`. |
| `status` | `RescueAssignmentStatus` | Required; `@default(ASSIGNED)`. |
| `assignedByUserId` | `String?` | Optional foreign key to `User.id`; no default. |
| `assignedByUser` | `User?` | Optional relation `UserAssignments`; `onDelete: SetNull`. |
| `assignedAt` | `DateTime` | Required; `@default(now())`. |
| `updatedAt` | `DateTime` | Required; `@updatedAt`; no SQL default in initial migration. |
| `completedAt` | `DateTime?` | Optional; no default. |
| `notes` | `String?` | Optional; `@db.Text`; no default. |

### `WeatherAlert` → `weather_alerts`

| Field | Prisma type | Nullability/default and notes |
| --- | --- | --- |
| `id` | `String` | Required; primary key; `@default(uuid())`. |
| `source` | `String` | Required; no default. |
| `sourceAlertId` | `String` | Required; part of compound unique constraint; no default. |
| `alertType` | `String` | Required; no default. |
| `severity` | `String` | Required; no default. |
| `issuedAt` | `DateTime` | Required; no default. |
| `validFrom` | `DateTime?` | Optional; no default. |
| `expiresAt` | `DateTime?` | Optional; no default. |
| `coverage` | `String?` | Optional; `@db.Text`; no default. |
| `sourceReference` | `String?` | Optional; no default. |
| `retrievedAt` | `DateTime` | Required; `@default(now())`. |
| `status` | `WeatherAlertStatus` | Required; `@default(ACTIVE)`. |
| `createdAt` | `DateTime` | Required; `@default(now())`. |
| `updatedAt` | `DateTime` | Required; `@updatedAt`; no SQL default in initial migration. |

## 6. Enum Reference

All enum names, values, and field uses below are **Source-verified** from `schema.prisma`; the migration SQL also declares the corresponding MySQL `ENUM` values.

| Enum | Allowed values | Model fields |
| --- | --- | --- |
| `UserRole` | `CITIZEN`, `RESPONDER`, `OPERATOR`, `ADMIN` | `User.role` |
| `IncidentType` | `FLOOD`, `FIRE`, `EARTHQUAKE`, `LANDSLIDE`, `ROAD_BLOCKAGE`, `MEDICAL`, `OTHER` | `IncidentReport.incidentType` |
| `SeverityLevel` | `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`, `UNKNOWN` | `IncidentReport.severity` |
| `LocationSource` | `GPS`, `USER_PIN`, `LAST_KNOWN` | `IncidentReport.locationSource` |
| `IncidentStatus` | `RECEIVED`, `UNDER_REVIEW`, `VERIFIED`, `ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, `REJECTED`, `DUPLICATE` | `IncidentReport.status`; `IncidentStatusHistory.previousStatus`, `IncidentStatusHistory.newStatus` |
| `VerificationStatus` | `UNVERIFIED`, `VERIFIED`, `REJECTED`, `NEEDS_MORE_INFORMATION`, `UNKNOWN` | `IncidentReport.verificationStatus`; `RoadClosure.verificationStatus` |
| `RoadConditionStatus` | `ACTIVE`, `CLEARED`, `EXPIRED` | `RoadClosure.status` |
| `AssistanceType` | `FIRST_AID`, `TRANSPORT`, `FOOD_WATER`, `SHELTER`, `PHYSICAL_LABOR`, `EQUIPMENT`, `OTHER` | `AssistanceOffer.assistanceType` |
| `AssistanceOfferStatus` | `OFFERED`, `ACCEPTED`, `DECLINED`, `CANCELLED`, `IN_PROGRESS`, `COMPLETED`, `EXPIRED` | `AssistanceOffer.status` |
| `RescueTeamType` | `MEDICAL`, `EVACUATION`, `FIRE_RESCUE`, `GENERAL_RELIEF`, `LOGISTICS` | `RescueTeam.teamType` |
| `RescueAssignmentStatus` | `UNASSIGNED`, `ASSIGNED`, `ACKNOWLEDGED`, `EN_ROUTE`, `ON_SCENE`, `COMPLETED`, `CANCELLED`, `UNABLE_TO_RESPOND` | `RescueAssignment.status` |
| `WeatherAlertStatus` | `ACTIVE`, `UPCOMING`, `EXPIRED`, `STALE`, `UNKNOWN` | `WeatherAlert.status` |

## 7. Entity Relationships

Each relation below is **Source-verified** in Prisma. The foreign-key column and migration enforcement are also migration-verified. “Parent to child” cardinality is shown from the parent perspective; optional child references are called out explicitly. The schema omits explicit `onUpdate` arguments; the repository-locked Prisma version, MySQL datasource, and implicit `foreignKeys` relation mode make Prisma's default `onUpdate: Cascade` applicable to both optional and mandatory relations. The migration writes the same action explicitly, so these declarations represent equivalent behavior.

| Parent → child | Foreign key and optionality | Cardinality | `onDelete` in Prisma / SQL | Effective `onUpdate` (Prisma default / SQL) |
| --- | --- | --- | --- | --- |
| `User` → `IncidentReport` | `IncidentReport.reporterId` is nullable; each report has zero or one reporter. | One user to zero or many reports. | `SetNull` / `SET NULL` | `Cascade` / `CASCADE` |
| `IncidentReport` → `IncidentStatusHistory` | `IncidentStatusHistory.incidentId` is required. | One report to zero or many history rows; each history row has one report. | `Cascade` / `CASCADE` | `Cascade` / `CASCADE` |
| `User` → `IncidentStatusHistory` | `IncidentStatusHistory.changedByUserId` is nullable. | One user to zero or many history rows; each row has zero or one user. | `SetNull` / `SET NULL` | `Cascade` / `CASCADE` |
| `User` → `RoadClosure` | `RoadClosure.reportedByUserId` is nullable. | One user to zero or many closures; each closure has zero or one reporting user. | `SetNull` / `SET NULL` | `Cascade` / `CASCADE` |
| `IncidentReport` → `AssistanceOffer` | `AssistanceOffer.incidentId` is required. | One report to zero or many offers; each offer has one report. | `Cascade` / `CASCADE` | `Cascade` / `CASCADE` |
| `User` → `AssistanceOffer` | `AssistanceOffer.offeredByUserId` is required. | One user to zero or many offers; each offer has one offering user. | `Cascade` / `CASCADE` | `Cascade` / `CASCADE` |
| `IncidentReport` → `RescueAssignment` | `RescueAssignment.incidentId` is required. | One report to zero or many assignments; each assignment has one report. | `Cascade` / `CASCADE` | `Cascade` / `CASCADE` |
| `RescueTeam` → `RescueAssignment` | `RescueAssignment.rescueTeamId` is required. | One team to zero or many assignments; each assignment has one team. | `Cascade` / `CASCADE` | `Cascade` / `CASCADE` |
| `User` → `RescueAssignment` | `RescueAssignment.assignedByUserId` is nullable. | One user to zero or many assignments; each assignment has zero or one assigning user. | `SetNull` / `SET NULL` | `Cascade` / `CASCADE` |

`RescueAssignment` is the explicit association model between `IncidentReport` and `RescueTeam`; it carries assignment status and other assignment fields. There is no implicit many-to-many relation. `WeatherAlert` has no Prisma relation or foreign key in the audited schema.

## 8. Mermaid ER Diagram

The diagram includes all eight existing models and every scalar field. Relation-list and singular relation fields are represented by the verified relationship edges rather than repeated as database columns. Mermaid does not encode nullable scalar markers here; use the complete field reference above for nullability and defaults. Optional child-side parent references are represented with `o|`; mandatory references with `||`.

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
        DateTime locationCapturedAt
        LocationSource locationSource
        String photoReference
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
        String reason
        String requestId
        DateTime createdAt
    }
    RoadClosure {
        String id PK
        String reportedByUserId FK
        String description
        Float latitude
        Float longitude
        String source
        DateTime reportedAt
        DateTime receivedAt
        DateTime expiresAt
        VerificationStatus verificationStatus
        RoadConditionStatus status
        DateTime createdAt
        DateTime updatedAt
    }
    AssistanceOffer {
        String id PK
        String incidentId FK
        String offeredByUserId FK
        AssistanceType assistanceType
        String message
        AssistanceOfferStatus status
        DateTime expiresAt
        DateTime createdAt
        DateTime updatedAt
    }
    RescueTeam {
        String id PK
        String name UK
        RescueTeamType teamType
        Boolean isActive
        DateTime createdAt
        DateTime updatedAt
    }
    RescueAssignment {
        String id PK
        String incidentId FK
        String rescueTeamId FK
        RescueAssignmentStatus status
        String assignedByUserId FK
        DateTime assignedAt
        DateTime updatedAt
        DateTime completedAt
        String notes
    }
    WeatherAlert {
        String id PK
        String source
        String sourceAlertId
        String alertType
        String severity
        DateTime issuedAt
        DateTime validFrom
        DateTime expiresAt
        String coverage
        String sourceReference
        DateTime retrievedAt
        WeatherAlertStatus status
        DateTime createdAt
        DateTime updatedAt
    }

    User o|--o{ IncidentReport : reporter
    IncidentReport ||--o{ IncidentStatusHistory : statusHistory
    User o|--o{ IncidentStatusHistory : changedByUser
    User o|--o{ RoadClosure : reportedByUser
    IncidentReport ||--o{ AssistanceOffer : incident
    User ||--o{ AssistanceOffer : offeredByUser
    IncidentReport ||--o{ RescueAssignment : incident
    RescueTeam ||--o{ RescueAssignment : rescueTeam
    User o|--o{ RescueAssignment : assignedByUser
```

The ERD lists scalar SQL-backed fields; e.g. `@db.Text` is represented as Prisma `String` in the diagram and described in the field reference. Compound unique constraints and referential actions are documented in Sections 9–13 because Mermaid ER syntax does not express them fully.

## 9. Primary Keys, Foreign Keys, and Constraints

**Primary keys:** All eight models define `id String @id @default(uuid())`.

**Foreign keys:** The nine relation scalar fields are `IncidentReport.reporterId`, `IncidentStatusHistory.incidentId`, `IncidentStatusHistory.changedByUserId`, `RoadClosure.reportedByUserId`, `AssistanceOffer.incidentId`, `AssistanceOffer.offeredByUserId`, `RescueAssignment.incidentId`, `RescueAssignment.rescueTeamId`, and `RescueAssignment.assignedByUserId`. All nine are represented as foreign-key constraints in the initial migration.

**Unique constraints:** `IncidentReport.clientSubmissionId`, `RescueTeam.name`, and the compound pair `WeatherAlert(source, sourceAlertId)`. Each model also has its `id` primary-key constraint. No other unique constraints are declared in the schema.

## 10. Indexes and Unique Constraints

Indexes below are declared in Prisma and found in the initial SQL migration. Primary-key indexes are listed in Section 9.

| Model/table | Secondary indexes and unique indexes |
| --- | --- |
| `User` / `users` | No secondary indexes declared. |
| `IncidentReport` / `incident_reports` | Unique `clientSubmissionId`; indexes on `status`, `incidentType`, `severity`, `createdAt`, and compound `(latitude, longitude)`. |
| `IncidentStatusHistory` / `incident_status_history` | Indexes on `incidentId` and `createdAt`. |
| `RoadClosure` / `road_closures` | Indexes on `status`, `verificationStatus`, and compound `(latitude, longitude)`. |
| `AssistanceOffer` / `assistance_offers` | Indexes on `incidentId`, `offeredByUserId`, and `status`. |
| `RescueTeam` / `rescue_teams` | Unique `name`; indexes on `teamType` and `isActive`. |
| `RescueAssignment` / `rescue_assignments` | Indexes on `incidentId`, `rescueTeamId`, and `status`. |
| `WeatherAlert` / `weather_alerts` | Unique compound `(source, sourceAlertId)`; indexes on `status`, `issuedAt`, and `expiresAt`. |

## 11. Defaults and Timestamp Behaviour

**UUID fields:** Every model's `id` has the Prisma declaration `@default(uuid())`, an ORM-level default. The initial SQL declares each corresponding `VARCHAR(191) NOT NULL` primary key without a SQL `DEFAULT`; database-side UUID generation is not evidenced by that migration.

**Declared defaults:** `User.role=CITIZEN`, `User.isActive=true`, `User.createdAt=now()`; `IncidentReport.severity=UNKNOWN`, `receivedAt=now()`, `status=RECEIVED`, and `verificationStatus=UNVERIFIED`; `IncidentStatusHistory.createdAt=now()`; `RoadClosure.receivedAt=now()`, `verificationStatus=UNVERIFIED`, `status=ACTIVE`, and `createdAt=now()`; `AssistanceOffer.status=OFFERED` and `createdAt=now()`; `RescueTeam.isActive=true` and `createdAt=now()`; `RescueAssignment.status=ASSIGNED` and `assignedAt=now()`; and `WeatherAlert.retrievedAt=now()`, `status=ACTIVE`, and `createdAt=now()`.

The initial SQL represents `now()` defaults with `CURRENT_TIMESTAMP(3)`. Fields marked `@updatedAt` are `User.updatedAt`, `IncidentReport.updatedAt`, `RoadClosure.updatedAt`, `AssistanceOffer.updatedAt`, `RescueTeam.updatedAt`, `RescueAssignment.updatedAt`, and `WeatherAlert.updatedAt`. The migration declares these columns `NOT NULL` without a SQL default; the schema marks their update behavior at the Prisma ORM layer. `IncidentStatusHistory` has no `updatedAt` field. `IncidentReport.createdAt` and `RoadClosure.reportedAt` are required but have no schema default.

## 12. Prisma Schema vs Migration SQL

**Migration-verified:** The only migration is `0_init/migration.sql`. It creates all eight mapped tables, declares the schema enums as MySQL `ENUM` columns, and adds all nine foreign keys. The SQL uses `VARCHAR(191)` for ordinary Prisma strings, `TEXT` for fields marked `@db.Text`, `DOUBLE` for Prisma `Float`, and `DATETIME(3)` for `DateTime`. It uses `utf8mb4` with `utf8mb4_unicode_ci` table defaults.

| Check | Prisma schema | Initial migration | Finding |
| --- | --- | --- | --- |
| Models/tables | Eight models with `@@map` names. | Eight matching `CREATE TABLE` statements. | Match. |
| Scalar columns and enum values | Declared in each model and enum. | Matching columns and MySQL enum declarations. | Match on inspection. |
| UUID defaults | `id @default(uuid())` on all models. | No SQL default on ID columns. | ORM schema default; no database-side UUID default shown. |
| `now()` defaults | Declared on timestamp fields listed in Section 11. | `CURRENT_TIMESTAMP(3)` on corresponding columns. | Match. |
| `@updatedAt` | Declared on seven models. | Corresponding columns are `NOT NULL`, with no SQL default. | Prisma update behavior is not encoded as a SQL default. |
| Foreign keys | Nine relations with `onDelete` actions; `onUpdate` is omitted. Package lock resolves Prisma and Prisma Client to `6.19.3`; MySQL is the datasource, with no `relationMode` override. | Nine corresponding constraints; all state `ON UPDATE CASCADE`. | Prisma v6 defaults `onUpdate` to `Cascade` for optional and mandatory relations, and relational connectors default to `foreignKeys`; SQL's explicit `CASCADE` is equivalent, not a behavioral conflict. See [Prisma v6 referential-action defaults](https://www.prisma.io/docs/orm/v6/prisma-schema/data-model/relations/referential-actions#referential-action-defaults) and [relation-mode defaults](https://www.prisma.io/docs/orm/v6/prisma-schema/data-model/relations/relation-mode#handle-relations-in-your-relational-database-with-the-foreignkeys-relation-mode). |
| Unique constraints/indexes | Three non-primary unique declarations plus indexes. | Corresponding unique indexes and indexes are present. | Match on inspection. |

The migration file establishes the DDL represented in source control only. Whether it has been executed, and whether a live database has drifted from it, is **Pending confirmation**.

## 13. Data Integrity and Referential Actions

**Source-verified and Migration-verified:** `IncidentReport.reporter`, `IncidentStatusHistory.changedByUser`, `RoadClosure.reportedByUser`, and `RescueAssignment.assignedByUser` are optional relations whose user reference is set to null on user deletion. Deleting a referenced `IncidentReport` cascades to its status history, assistance offers, and rescue assignments. Deleting a referenced `User` cascades to their assistance offers. Deleting a referenced `RescueTeam` cascades to its rescue assignments. These actions are also present in the initial SQL. All nine foreign keys use `ON UPDATE CASCADE` in that SQL. Although the Prisma schema omits an explicit `onUpdate` attribute, Prisma ORM `6.19.3` defaults `onUpdate` to `Cascade` for both optional and mandatory relations; with this MySQL datasource and the default `foreignKeys` relation mode, the Prisma default and migration SQL represent equivalent behavior, not a behavioral conflict.

The schema does not express additional checks for coordinate ranges, date ordering, business status transitions, or cross-field consistency. No such constraints are added to this ERD.

## 14. Proposed Future Database Extensions (Not Implemented)

The audited schema contains no tables for the following separate concepts. They are not part of the ERD above and no proposed table names or columns are asserted here:

1. **Reinforcement Learning (RL)** — no implementation evidence.
2. **User Data Analysis and Report** — no implementation evidence.
3. **Rescue Prioritisation** — no implementation evidence.
4. **Central AI Integration** — no implementation evidence.

Production Bluetooth, advanced offline synchronization, disaster intelligence, and recovery capabilities also have no additional database tables in the audited schema. Any future persistence design is **Proposed** and requires separate requirements, privacy, lifecycle, and ownership decisions.

## 15. Known Gaps and Pending Confirmations

- **Pending confirmation:** Whether the initial migration has been applied to any database and whether deployed schemas match it.
- **Pending confirmation:** Runtime database connectivity, database contents, retention/backup behavior, and production deployment are not established by the inspected schema or migration.
- The Prisma schema omits explicit `onUpdate` values; Prisma ORM `6.19.3` defaults them to `Cascade` for this MySQL datasource's default `foreignKeys` relation mode, matching the migration's explicit `ON UPDATE CASCADE`. No explicit `onUpdate` attribute is added to the schema.
- The MySQL datasource and Prisma Client configuration are source-evidenced; no live connection check was performed.
- No future AI/ML, production Bluetooth, disaster intelligence, or recovery entities are included as existing schema objects.

## 16. Related Documentation

- [Project Overview](../project-overview/PROJECT_OVERVIEW.md)
- [Software Requirements Specification](../project-overview/SRS.md)
- [Project Scope](../project-overview/PROJECT_SCOPE.md)
- [System Architecture](SYSTEM_ARCHITECTURE.md)
- [Software Design Specification](SDS.md)
- [Component Diagram](COMPONENT_DIAGRAM.md)
- [Sequence Diagrams](SEQUENCE_DIAGRAMS.md)
- [Database Documentation](../technical/DATABASE_DOCUMENTATION.md)
- [API Documentation](../technical/API_DOCUMENTATION.md)

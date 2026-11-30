# Database Schema — Disaster Management System

**Documentation role (30 November 2026):** Preserved candidate data model, not the physical database schema. [Database Documentation](technical/DATABASE_DOCUMENTATION.md) owns the audited Prisma/MySQL model; [ER Diagram](architecture/ER_DIAGRAM.md) owns relationships. The SQLite local-store text and Member 2 assignments below are historical proposals. SRS §19 and OD-04/OD-16 govern future decisions.

**Status:** Historical proposed design. Member 2 was the original proposed owner; current development responsibility and migration approval follow SRS §§19 and 21.

## Principles
- Use stable IDs, preferably UUIDs for client-created offline records.
- Keep client creation time separate from server receipt/update times.
- Keep incident status, verification status, and local sync status separate.
- Do not treat a report as verified merely because it was received.
- Minimize personal data, use foreign keys/indexes as appropriate, and version schema changes through Prisma migrations.
- Never commit credentials or real personal data.

## Proposed entities

### User
`id`, `displayName` (if needed), `role`, `isActive`, `createdAt`, `updatedAt`. Never store plaintext passwords. If using an external identity provider, store only required identifiers/profile fields.

### IncidentReport
`id`, `reporterId` (nullable only if anonymous reports are supported), `incidentType`, `description`, `latitude`, `longitude`, `severity`, `createdAt` (client time), `receivedAt` (server time), `locationCapturedAt`, `locationSource`, `photoReference`, `status`, `verificationStatus`, `updatedAt`.

Use enum values agreed in `API.md` and `STATUS_LIFECYCLE.md`.

### IncidentStatusHistory
`id`, `incidentId`, `previousStatus`, `newStatus`, `changedByUserId`, `reason`, `createdAt`, `requestId`.

### RoadClosure
`id`, `reportedByUserId`, `description`, agreed location representation (point OR road-segment ID/geometry), `source`, `reportedAt`, `receivedAt`, `expiresAt`, `verificationStatus`, `createdAt`, `updatedAt`.

### AssistanceOffer
`id`, `incidentId`, `offeredByUserId`, `assistanceType`, `message`, `status`, `createdAt`, `updatedAt`, `expiresAt`.

### RescueTeam
`id`, `name`, `teamType`, `isActive`, `createdAt`, `updatedAt`.

### RescueAssignment
`id`, `incidentId`, `rescueTeamId`, `status`, `assignedByUserId`, `assignedAt`, `updatedAt`, `completedAt`, `notes`.

### WeatherAlert
`id`, `source`, `sourceAlertId`, `alertType`, `severity`, `issuedAt`, `validFrom`, `expiresAt`, `coverage`, `sourceReference`, `retrievedAt`, `createdAt`, `updatedAt`.

## Relationships
- One user may submit many reports.
- One report may have many status-history records and assistance offers.
- A report may have multiple assignments if reassignment history is supported.
- One rescue team may receive many assignments over time.
- Weather alerts retain source IDs and geographic coverage; do not invent incident relationships.

## Mobile local storage
SQLite is separate from the server database. It may contain `local_reports`, `sync_queue`, and minimal cached data. A local record can be `SYNCED` while its server incident is still `RECEIVED` and `UNVERIFIED`.

## Constraints to evaluate
- Unique stable report ID.
- Index foreign keys and frequently queried fields.
- Unique `(source, sourceAlertId)` where source IDs are stable.
- Validate coordinates and required fields.
- Use transactions for status changes plus audit history.
- Add indexes based on actual query patterns, not blindly.

## Privacy and decisions
Agree on authentication/roles, anonymous reporting, enum values, road-closure representation, photo storage, data retention, location access, and which entities are included in the MVP.

Historical proposed workflow: Member 2 would implement migrations. Current work follows SRS §§19 and 21; no migration is authorized by this document. Schema changes require review, data-preserving rollout, and approval where required.

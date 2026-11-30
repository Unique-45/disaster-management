# Offline Storage and Synchronization — Disaster Management System

**Documentation role (30 November 2026):** Initial local-state and user-experience proposal. [Offline and Bluetooth technical reference](technical/BLUETOOTH_OFFLINE.md) owns inspected behavior: native JSON file, web memory and explicit per-report retries; automatic durable sync is not established. SRS §20 recommends a future storage strategy under pending OD-04 approval.

**Status:** Initial design. Coordinate with Members 1, 2 and 3.

## Purpose
Preserve emergency reports when internet is unavailable and retry synchronization when connectivity returns. Local storage does not mean a server or responder received the report.

## Local storage
The original plan assigned Member 1 a Flutter SQLite database. This is a proposed target only; audited mobile source uses native JSON-file storage and web in-memory storage, and OD-04 remains pending. Store only what is needed for offline operation. Potential local records: `local_reports`, `sync_queue`, minimal cached alerts/incidents, and eligible Bluetooth messages in coordination with Member 3.

## Stable IDs
Generate a stable report ID when the report is created, before upload. Reuse it for the local record, every retry, backend deduplication, and related Bluetooth sync where applicable. Never generate a new ID for each retry.

## Proposed local report fields
`id`, `incidentType`, `description`, `latitude`, `longitude`, `severity`, `createdAt`, `locationCapturedAt`, `locationSource`, `photoLocalPath` (local only), `syncStatus`, `lastSyncAttemptAt`, `syncErrorCode` (non-sensitive), `serverReceivedAt` (nullable). Member 1 owns the local schema; overlapping fields must match the API contract.

## Workflow
```text
Create -> Save locally -> PENDING_SYNC -> Upload attempt
                                      |-> valid server ACK -> SYNCED
                                      |-> error/uncertain timeout -> SYNC_FAILED -> retry
```

Rules:
- Persist before attempting upload.
- Pending records survive app restart.
- Retry transient failures with bounded backoff.
- Reuse the same ID.
- Do not retry permanent validation/authentication failures forever; ask the user to correct the issue or sign in.
- Mark `SYNCED` only after a valid server acknowledgement.
- A timeout is uncertain: the server may have stored the record.
- Backend idempotency is required.

## UI states
Use clear labels such as “Saved on this device”, “Waiting to sync”, “Uploading”, “Received by server”, “Could not sync; will retry”, or “Needs your attention”. Do not say “Help is on the way” without actual authorized response confirmation.

## Conflicts and server-owned fields
A stale offline client must not overwrite server-owned verification, incident, assignment or resolution status. The initial version should upload new client-created reports; offline edits to existing reports require a separately documented conflict policy.

## Photos
Keep local paths separate from server references. Define file-size limits, upload retries and permissions. Report metadata may sync even if the photo upload fails, so show separate photo state if needed. Do not send photos over Bluetooth in the initial prototype unless explicitly approved.

## Last-known location
If no new fix is available, explain the limitation. If using last-known location, record capture time and source, label it as last-known, and never fabricate coordinates. Respect permissions and consent.

## Tests
- Create report in airplane mode and restart app.
- Restore connectivity and verify eventual upload.
- Simulate timeout after server storage; retry and confirm no duplicate.
- Test invalid data, expired authentication, multiple pending reports, denied GPS permission, stale location, and photo upload failure if supported.
- Confirm UI never claims server receipt without acknowledgement.

## Decisions required
Local DB package/schema, retry/backoff, permanent/transient error handling, photo strategy, cache expiry/retention, and whether offline editing of existing incidents is in scope.

# Backend API Contract — Disaster Management System

**Documentation role (30 November 2026):** Preserved initial API proposal, not the active source contract or an approved target API. [API Documentation](technical/API_DOCUMENTATION.md) owns inspected endpoints and mismatches; [master SRS](project-overview/SRS.md) §18 owns proposed requirements. OD-02, OD-03 and OD-15 remain pending. Example payloads here must not be used as production contracts.

**Document status:** Initial proposed contract  
**Audience:** All five members, especially Members 1, 2 and 5  
**Purpose:** Define how the mobile app, backend, dashboard and routing service exchange data.

> The endpoints and schemas in this document are proposed for the initial version. The team must agree on them before implementation. Do not independently rename endpoints, fields or status values. Update this document through a reviewed pull request whenever an interface changes.

## 1. General API Rules

### 1.1 Base URL

The backend must use a configurable base URL.

Examples:

- Local development: `http://localhost:<port>`
- Physical mobile device: the development computer's reachable LAN address, or another configured development endpoint.
- Production: HTTPS.

**Important:** `localhost` on a physical phone refers to the phone itself, not the developer's computer.

Do not hard-code the production server address into application code.

### 1.2 API prefix

All public application API endpoints use:

`/api`

### 1.3 Data format

- Request and response bodies use JSON unless an endpoint explicitly supports file uploads.
- JSON field names use `camelCase`.
- Timestamps use ISO 8601 in UTC, such as `2026-10-26T12:00:00Z`.
- Named coordinate fields use `latitude` and `longitude`.
- Latitude must be between -90 and 90.
- Longitude must be between -180 and 180.
- The backend must validate incoming data.
- A received report is not automatically verified.

### 1.4 Authentication and authorization

The backend must enforce authentication and role-based permissions for protected operations.

The team must select and document the authentication mechanism before releasing protected endpoints.

Never trust a role supplied only in a request body. A user must not gain administrator permissions simply by sending `"role": "ADMIN"`.

If public report submission is allowed, it must still have suitable validation and abuse-prevention controls.

### 1.5 IDs and duplicate requests

- Each client-created report must have a stable unique ID.
- The ID must be created before the first upload attempt.
- Every retry must reuse the same ID.
- The backend must prevent duplicate records caused by retrying the same request.
- A timeout does not prove that the server failed to store the report.
- Server acknowledgement does not mean the incident is verified or resolved.

## 2. Standard Response Format

Use a consistent response structure.

### Successful response

```json
{
  "success": true,
  "data": {},
  "requestId": "server-request-id"
}
```

### Error response

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "A human-readable explanation",
    "details": []
  },
  "requestId": "server-request-id"
}
```

The team may refine this format before implementation, but all modules must follow the final agreed convention.

### HTTP status codes

| Code | Meaning |
|---|---|
| `200` | Request succeeded |
| `201` | A resource was created |
| `202` | Request was accepted for later processing, if supported |
| `400` | Invalid request format |
| `401` | Authentication missing or invalid |
| `403` | Caller lacks permission |
| `404` | Resource does not exist or is not visible to the caller |
| `409` | Conflict or incompatible duplicate |
| `422` | Request fields failed validation, if adopted consistently |
| `429` | Rate limit exceeded |
| `500` | Unexpected server error |
| `503` | Service temporarily unavailable |

Do not send private stack traces, passwords, tokens or other sensitive internal information to clients.

## 3. Emergency Report Data Model

The following fields are proposed for a new emergency report.

| Field | Type | Required? | Meaning |
|---|---|---|---|
| `id` | String/UUID | Yes | Stable client-generated report ID |
| `incidentType` | String enum | Yes | Category of incident |
| `description` | String | Yes | Description of the emergency |
| `latitude` | Number | Required for a location-based report | Latitude in decimal degrees |
| `longitude` | Number | Required for a location-based report | Longitude in decimal degrees |
| `severity` | String enum | Yes | Reported severity |
| `createdAt` | ISO 8601 timestamp | Yes | Time the client created the report |
| `locationCapturedAt` | Timestamp or null | Recommended | Time the location fix was obtained |
| `locationSource` | String enum | Recommended | `GPS`, `USER_PIN` or `LAST_KNOWN` |
| `photoReference` | String or null | No | Secure reference to an uploaded photo |
| `clientSyncId` | String or null | No | Optional synchronization correlation ID |

The backend manages additional fields such as:

- `receivedAt`
- `updatedAt`
- `status`
- `verificationStatus`
- Audit information

Clients must not be allowed to set server verification or resolution status arbitrarily.

### Proposed incident types

- `FLOOD`
- `FIRE`
- `EARTHQUAKE`
- `LANDSLIDE`
- `ROAD_BLOCKAGE`
- `MEDICAL`
- `OTHER`

### Proposed severity values

- `LOW`
- `MEDIUM`
- `HIGH`
- `CRITICAL`
- `UNKNOWN`

The team must agree on the final allowed values and validation rules.

## 4. Proposed API Endpoints

### 4.1 Create an emergency report

**Method:** `POST`  
**Endpoint:** `/api/reports`

Purpose: Submit a new emergency report.

Example request:

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "incidentType": "FLOOD",
  "description": "Water is entering houses",
  "latitude": 28.6139,
  "longitude": 77.209,
  "severity": "HIGH",
  "createdAt": "2026-10-26T12:00:00Z",
  "locationCapturedAt": "2026-10-26T11:59:50Z",
  "locationSource": "GPS"
}
```

Example response:

```json
{
  "success": true,
  "data": {
    "reportId": "550e8400-e29b-41d4-a716-446655440000",
    "status": "RECEIVED",
    "receivedAt": "2026-10-26T12:00:03Z",
    "duplicate": false
  },
  "requestId": "request-123"
}
```

The response confirms that the server received and stored the report. It does not mean that the report is verified, help has been dispatched or the emergency is resolved.

If the same report ID is submitted again, the backend must avoid creating another report.

### 4.2 List emergency reports

**Method:** `GET`  
**Endpoint:** `/api/reports`

Purpose: Retrieve reports that the caller is authorized to see.

Proposed query parameters:

- `status`: filter by incident status.
- `incidentType`: filter by incident type.
- `since`: retrieve changes after a timestamp, if supported.
- `limit`: page size, subject to a server-defined maximum.
- `cursor`: pagination cursor, if pagination is implemented.

Example response:

```json
{
  "success": true,
  "data": {
    "items": [],
    "nextCursor": null
  },
  "requestId": "request-124"
}
```

The backend must enforce permissions and avoid exposing personal information to unauthorized callers.

### 4.3 Get one report

**Method:** `GET`  
**Endpoint:** `/api/reports/:id`

Purpose: Retrieve one report by ID.

The response should include the current incident status, timestamps, verification state and location details the caller is permitted to access.

### 4.4 Update report status

**Method:** `PATCH`  
**Endpoint:** `/api/reports/:id/status`

Purpose: Allow an authorized operator to update an incident's status.

Example request:

```json
{
  "status": "UNDER_REVIEW",
  "reason": "Operator is reviewing the report"
}
```

The backend must:
- Authenticate the caller.
- Verify that the caller has permission to make the change.
- Validate the transition against `STATUS_LIFECYCLE.md`.
- Record who changed the status and when.
- Reject invalid transitions.
- Preserve an audit trail for important changes.

A citizen must not be able to mark their report as verified, assigned or resolved just by sending a request.

### 4.5 Submit a road closure

**Method:** `POST`  
**Endpoint:** `/api/road-closures`

Purpose: Submit a report that a road may be blocked.

Proposed fields:

- `id`: stable unique ID.
- `description`: explanation of the blockage.
- `reportedAt`: report timestamp.
- `source`: origin of the information.
- `expiresAt`: optional expiry time.
- A location or road-segment identifier, using the representation agreed by the team.

The team must decide whether the first version represents a closure by a point, a road-segment ID or a line geometry. Document the selected representation.

A user-submitted closure is not automatically verified.

### 4.6 List road closures

**Method:** `GET`  
**Endpoint:** `/api/road-closures`

Purpose: Retrieve permitted road-closure reports for map display and routing.

The backend must define how expired closures are excluded or labelled. The routing service must not treat stale or unverified closure information as certain without an explicit policy.

### 4.7 Submit an assistance offer

**Method:** `POST`  
**Endpoint:** `/api/assistance-offers`

Purpose: Allow a user to offer help for an incident.

Proposed fields:

- `id`
- `incidentId`
- `assistanceType`
- `message`
- `createdAt`
- Optional location, only with appropriate consent and access control

The backend must validate the incident and the caller's permissions.

An offer is not the same as an accepted assignment or completed rescue.

### 4.8 Retrieve weather alerts

**Method:** `GET`  
**Endpoint:** `/api/weather/alerts`

Purpose: Return normalized weather alerts from the approved source.

Each alert should include, when available:

- Source and source alert ID.
- Alert type and severity.
- Issue time.
- Validity start and expiry times.
- Geographic coverage.
- Source reference.
- Last retrieval/update time.
- Freshness or status information.

Do not invent alerts or present stale data as current. The team must confirm the source, access method and usage terms before implementing the integration.

### 4.9 Request a route

**Method:** `POST`  
**Endpoint:** `/api/routes`

Purpose: Request a route through the backend's routing adapter.

Example request:

```json
{
  "start": {
    "latitude": 28.6139,
    "longitude": 77.209
  },
  "destination": {
    "latitude": 28.62,
    "longitude": 77.215
  },
  "avoidRoadClosureIds": ["closure-123"]
}
```

Example response:

```json
{
  "success": true,
  "data": {
    "status": "ROUTE_FOUND",
    "algorithm": "A_STAR",
    "coordinates": [
      [77.209, 28.6139],
      [77.211, 28.616],
      [77.215, 28.62]
    ],
    "distanceMeters": 1200,
    "calculatedAt": "2026-10-26T12:05:00Z",
    "warnings": []
  },
  "requestId": "request-125"
}
```

**Coordinate convention:** The route coordinate arrays use `[longitude, latitude]`. Named request fields use `latitude` and `longitude`.

The service must return a clear `NO_ROUTE_FOUND` result when no valid route can be calculated. It must also report invalid input and service failures appropriately.

A calculated route is not a guarantee of safety. The UI should show relevant closure freshness and uncertainty.

## 5. Routing Service Interface

Member 2 and Member 4 must agree how the backend calls the Python routing service.

If using an internal HTTP service:
- Configure its base URL outside source code.
- Do not expose internal credentials to the mobile app.
- Define timeout and error behaviour.
- Validate inputs and outputs.
- Return a controlled service-unavailable response if the routing service cannot be reached.

The public API should remain stable even if the internal routing algorithm changes.

## 6. Offline Synchronization Requirements

- The mobile app creates a stable report ID before upload.
- Every retry uses the same ID.
- The backend prevents duplicate records.
- The app marks a report `SYNCED` only after a valid server acknowledgement.
- A timeout does not prove the server failed to store the report; retry safely.
- Client creation time and server receipt time are different fields.
- The backend must prevent stale offline clients from overwriting server-managed verification or resolution status.
- Define pagination and incremental-sync rules before the dataset becomes large.

## 7. Photo Uploads

If photo uploads are implemented:
- Agree on a dedicated upload endpoint or multipart request format.
- Enforce file-size and file-type limits.
- Validate uploaded content on the server.
- Store files in controlled storage and return a safe reference.
- Do not store arbitrary local filesystem paths as server references.
- Restrict access to private photos.
- Do not include photos in Bluetooth messages unless size, consent and security constraints are explicitly addressed.

## 8. Security and Logging

- Do not log passwords, access tokens, private keys or unnecessary precise location data.
- Use request IDs to diagnose failures.
- Restrict access to logs and audit records.
- Use HTTPS in deployed environments.
- Keep credentials in environment variables or an approved secret manager.
- Document data retention and deletion rules.
- Apply authorization to every protected read and write endpoint.

## 9. Contract Change Process

If a developer needs to change an endpoint, field, status or response:

1. Explain the reason in a GitHub Issue or pull request.
2. Notify every affected module owner.
3. Agree on the new contract and migration plan.
4. Update this file.
5. Update affected code and tests.
6. Merge only when dependent modules can be updated safely.

## 10. Pre-Integration Checklist

- [ ] Endpoint names and methods are agreed.
- [ ] Request and response examples match implementation.
- [ ] Status values match `STATUS_LIFECYCLE.md`.
- [ ] Authentication and permissions are defined.
- [ ] Duplicate submissions are handled safely.
- [ ] Timestamp and coordinate conventions are consistent.
- [ ] Errors and service-unavailable cases are tested.
- [ ] Approved contract changes are documented.
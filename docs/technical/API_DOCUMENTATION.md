# API Documentation

## 1. Purpose

This document records the API contracts visible in the inspected source branches for ResQ-Safe 360. It separates the Express API, the internal Python routing API, and the mobile and dashboard client behavior. Source inspection establishes what code declares and calls; no endpoint or cross-service integration is claimed to have been runtime-tested.

Evidence labels used below:

- **Source-verified:** Present in backend or routing source.
- **Client-verified:** Present in mobile or dashboard source.
- **Cross-source comparison:** Compared request/response behavior across those sources.
- **Pending confirmation:** Not established by inspected source.
- **Not implemented in audited source:** No implementation evidence found in the inspected branches.

## 2. Source Inspection Scope and Evidence

The current working branch is `feature/documentation`. Application source was inspected read-only from these remote-tracking branches and exact revisions:

| Source | Branch | Commit |
|---|---|---|
| Express backend | `origin/feature/backend` | `809cb67467e4c52a555cd888ecec0dd77cad986e` |
| Flutter mobile app | `origin/feature/mobile-app` | `edf3d49e24a1fe811ded6373ab8e1870dc9e4c4a` |
| Next.js dashboard | `origin/feature/dashboard` | `46d7cb7c8550cd2658a778771cc6086b2782e6a1` |
| Python routing service | `origin/feature/routing-rl` | `188463866b4bea77da2e218d10a19df2a4c3e451` |

Primary inspected paths include `backend/src/{app.ts,server.ts,routes/,controllers/,services/,validators/,middleware/,integrations/,config/}`, `backend/package.json`, `mobile-app/lib/data/{remote/,local/,repositories/}`, `mobile-app/lib/core/constants/`, `mobile-app/pubspec.yaml`, `dashboard/src/lib/api.ts`, `dashboard/src/types/index.ts`, `dashboard/package.json`, and `routing/{app.py,models.py,astar.py,closure_manager.py,graph.py,config.py}`. Source references below name the relevant files. No tests, builds, migrations, or services were run.

## 3. API Architecture Overview

**Source-verified:** `backend/src/app.ts` installs request-ID middleware and JSON parsing (1 MB limit), then mounts nine routers under `/api`, followed by 404 and centralized error handlers. Authentication is applied per route; there is no app-wide authentication middleware. The Express application is started by `backend/src/server.ts`.

The backend package declares Node.js/TypeScript, Express `^5.1.0`, Prisma Client `^6.19.3`, Zod `^3.25.76`, and `jsonwebtoken` `^9.0.3` (`backend/package.json`). Prisma accesses MySQL through the backend database client and schema. The separate routing process is Python/FastAPI with NetworkX and A*; Express calls it over HTTP. The standard `WeatherService` constructor uses `MockWeatherProvider` unless a provider is explicitly supplied.

**Source-verified database model associations:** The inspected services use `User`, `IncidentReport`, `IncidentStatusHistory`, `RoadClosure`, `RescueTeam`, `RescueAssignment`, `AssistanceOffer`, and `WeatherAlert` through Prisma. The affected model for each API group follows its resource name; report status/history and assignment-triggered report changes additionally use `IncidentStatusHistory`.

### 3.1 Registered Express endpoint inventory

All paths below are prefixed by `/api`. Grouped paths on one row are route aliases registered to the same controller behavior. The inventory contains **56 registered Express method/path combinations**. Optional authentication means a request may omit the token. However, if a token is supplied, it must be valid.

| Method | Endpoint(s) | Purpose | Authentication / authorization | Source status |
|---|---|---|---|---|
| GET | `/health` | Express liveness | Public | Source-verified |
| GET | `/ready` | MySQL and schema readiness | Public | Live MySQL verification pending |
| POST | `/auth/token` | Issue a JWT from a user ID | Public endpoint; controller checks an active database user | Source-verified |
| GET | `/auth/me` | Return authenticated user claims | Required | Source-verified |
| POST, GET | `/reports`, `/incidents`, `/emergencies` | Create/list reports | Optional | Source-verified; `/emergencies` is a mobile alias |
| GET | `/reports/:id`, `/incidents/:id`, `/emergencies/:id` | Read report | Optional | Source-verified |
| PATCH | `/reports/:id/status`, `/incidents/:id/status`, `/emergencies/:id/status` | Change incident status | Required; CITIZEN blocked in service; RESPONDER target restrictions | Source-verified |
| GET | `/reports/:id/history`, `/incidents/:id/history`, `/emergencies/:id/history` | Read status history | Required | Source-verified |
| POST | `/road-closures`, `/road-conditions` | Submit road closure | Optional | Source-verified; `/road-conditions` alias |
| GET | `/road-closures`, `/road-conditions` | List closures | Public | Source-verified |
| GET | `/road-closures/:id`, `/road-conditions/:id` | Read closure | Public | Source-verified |
| PATCH | `/road-closures/:id/status`, `/road-conditions/:id/status` | Update closure status | Required; reporter or ADMIN/OPERATOR in service | Source-verified |
| GET | `/rescue-teams` | List teams | Public | Source-verified |
| POST | `/rescue-teams` | Create team | Required; ADMIN/OPERATOR | Source-verified |
| POST | `/rescue-assignments`, `/reports/:id/assignments`, `/incidents/:id/assignments` | Create assignment | Required; ADMIN/OPERATOR | Source-verified |
| GET | `/rescue-assignments`, `/reports/:id/assignments`, `/incidents/:id/assignments` | List assignments | Optional | Source-verified |
| GET | `/rescue-assignments/:id` | Read assignment | Optional | Source-verified |
| PATCH | `/rescue-assignments/:id/status` | Update assignment state | Required; CITIZEN blocked in service | Source-verified |
| POST | `/assistance-offers`, `/reports/:id/assistance`, `/incidents/:id/assistance`, `/emergencies/:id/assistance`, `/emergencies/:id/assistance-offers` | Create assistance offer | Required; no route role restriction | Source-verified |
| GET | `/assistance-offers`, `/reports/:id/assistance`, `/incidents/:id/assistance`, `/emergencies/:id/assistance`, `/emergencies/:id/assistance-offers` | List offers | Optional | Source-verified |
| GET | `/assistance-offers/:id` | Read offer | Public/optional | Source-verified |
| PATCH | `/assistance-offers/:id/status` | Update offer status | Required; identity/coordinator authorization in service | Source-verified |
| GET | `/weather/alerts`, `/weather-alerts` | Read cached alerts; optional refresh | Public | Source-verified; compatibility alias |
| POST | `/sync/reports`, `/reports/sync`, `/sync` | Batch report synchronization | Required | Source-verified; aliases |
| POST | `/routes`, `/route` | Calculate route | Required; no role restriction | Source-verified; alias |

Route definitions are in `backend/src/routes/*.routes.ts`. The count includes each alias separately and describes the source inventory.

## 4. Base URLs and Configuration

**Source-verified:** Express defaults to port `3000` (`PORT`) and prints `http://localhost:<port>` in `backend/src/server.ts`; `backend/src/config/env.ts` defaults `ROUTING_SERVICE_URL` to `http://localhost:5001` and routing timeout to 5000 ms. Express routes are under `/api`.

**Client-verified:** The dashboard defaults to `http://localhost:3000/api` in `dashboard/src/lib/api.ts`. Mobile receives `baseUrl` when constructing `ApiClient`; its `ApiPaths` values begin with `/api` and it avoids duplicating `/api` if the configured base already ends in `/api`. A single deployment-wide mobile URL is **Pending confirmation**.

**Source-verified:** The Python routing app defaults to host `0.0.0.0`, port `5001` (`routing/config.py`). Deployment URLs, TLS termination, and production proxy configuration are **Pending confirmation**.

## 5. Express Backend API

### 5.1 Common request and response behavior

Send JSON request bodies with `Content-Type: application/json` where a body is used. `backend/src/app.ts` parses JSON up to 1 MB. `backend/src/middleware/requestId.ts` uses a trimmed incoming `X-Request-Id` or generates a UUID, echoes it in the response header, and adds it to `res.locals.requestId`; controllers generally include it in the JSON envelope.

Most successful controllers return `{ "success": true, "data": ..., "requestId": "..." }`. Health uses this envelope. Python routing is a separate API and returns its own model without this envelope. Errors are not necessarily uniform at the client boundary: Express central errors use the common error shape in Section 19; FastAPI validation uses its own structure.

### 5.2 Endpoint-specific request and response contracts

| Endpoint group | Request/query contract | Success response |
|---|---|---|
| `GET /health` | No parameters | HTTP 200: `{success:true,data:{status:"ok"},requestId}` |
| `GET /ready` | No parameters | HTTP 200: `{success:true,data:{status:"ready"},requestId}` |
| `POST /auth/token` | Strict JSON `{userId: UUID}` | HTTP 200; `data` contains `token` and `user:{id,displayName,role}` |
| `GET /auth/me` | Bearer token | HTTP 200; `data:{user:{id,role,displayName}}` from verified JWT claims |
| Report create/list/read/status/history | See Sections 7–8 | Envelopes and exact create fields described below |
| Road closure, team, assignment, assistance APIs | See Sections 9–11 | HTTP 200 for reads/updates; HTTP 201 for creation; `data` is controller/service result |
| `GET /weather/alerts` | Optional `status`, `severity`; `refresh` accepts `true` or `1` | HTTP 200; `data:{items,total,lastRefreshedAt}` |
| Batch sync | See Section 13 | HTTP 200; `data:{processed,synced,failed,items}` |
| Route calculation | See Section 15 | HTTP 200; `data` has `status`, `algorithm`, `coordinates`, `distanceMeters`, `calculatedAt`, `warnings`, and optional `estimatedDurationSeconds` |

The endpoint rows and examples in this document describe source-declared behavior only. They are not live API observations.

### 5.3 Liveness and readiness

`GET /api/health` returns HTTP 200 when Express can respond, independently of MySQL. Use it for process liveness.

```json
{"success":true,"data":{"status":"ok"},"requestId":"probe-123"}
```

`GET /api/ready` returns HTTP 200 when the application Prisma client can reach MySQL, the sole migration record is the completed and unrolled-back `0_init` with the release checksum, and required report-path schema checks pass. The check covers selected column properties for the `users`, `incident_reports` and `incident_status_history` base tables, full-column uniqueness for the report submission ID, and the cascading incident-history foreign key. It uses read-only queries. Full drift and write acceptance require separate verification.

```json
{"success":true,"data":{"status":"ready"},"requestId":"probe-123"}
```

An unavailable database, unreadable metadata, incompatible schema, or probe timeout returns HTTP 503.

```json
{"success":false,"error":{"code":"SERVICE_UNAVAILABLE","message":"Service temporarily unavailable","details":[]},"requestId":"probe-123"}
```

Both endpoints return an `x-request-id` header matching the body. Readiness responses include `Cache-Control: no-store` and omit database diagnostics. The readiness response has a two-second deadline, with Prisma transaction bounds and MySQL statement timeout hints. A response timeout does not guarantee cancellation. Overlapping probes share an operation until it settles, and later probes can observe recovery.

Live MySQL verification remains pending owner confirmation of the disposable target and access. The dedicated read-only suite requires explicit opt-in, test mode, matching approved loopback target and server UUID, dedicated credentials, and an expected status for the prepared fixture.

## 6. Authentication and Authorization

### 6.1 Token issuance and verification

**Source-verified** (`backend/src/controllers/auth.controller.ts`, `backend/src/validators/auth.validator.ts`, `backend/src/utils/token.ts`): `POST /api/auth/token` accepts only `{ "userId": "<UUID>" }`. The controller queries `User`, rejects missing or inactive accounts, and issues a token with user ID, role, and display name. The inspected flow contains no password or other credential verification; it should not be described as credential-based login. A valid user ID is sufficient for the visible controller flow, subject to the database active-user check.

Tokens are signed and verified as JWT HS256. The default lifetime passed to `generateToken` is 24 hours. Signing uses configured `JWT_SECRET`; development defaults to a literal development secret. In production, config requires an explicitly supplied secret of at least 32 characters and rejects the default. Verification restricts accepted algorithms to HS256. Token claims in source are `userId`, `role`, and nullable `displayName`, plus JWT standard time claims. Bearer tokens are extracted from `Authorization: Bearer <token>`.

`optionalAuthenticate` permits a missing header but rejects malformed, missing-after-Bearer, invalid, or expired tokens with 401. `requireAuth` rejects anonymous requests with 401. `authorize` returns 401 without a user and 403 for an unlisted role. Route-level use and additional service-level rules are detailed in the endpoint inventory and sections below (`backend/src/middleware/authenticate.ts`).

### 6.2 Client token flows

**Client-verified:** Dashboard `loginAsRole()` calls `/auth/token` using one of three hard-coded demo user IDs for OPERATOR, ADMIN, or CITIZEN. It stores a received token in `localStorage`; if token issuance fails or yields no token, it creates a local session with `simulated-demo-operator-token`. That string is not a backend-issued JWT and is not established as usable against protected backend endpoints (`dashboard/src/lib/api.ts`).

**Client-verified:** Mobile `ApiClient` can attach a bearer token after `setAuthToken()`, but the inspected mobile repository does not establish a token acquisition/login flow. Mobile authentication wiring is **Pending confirmation** (`mobile-app/lib/data/remote/api_client.dart`).

## 7. Incident and Emergency APIs

The canonical paths are `/api/reports`; `/api/incidents` and `/api/emergencies` are aliases mapped to the same handlers. All three support `POST`, `GET`, and `GET /:id`. Creation, list, and detail use optional authentication. Report creation and details are implemented in `backend/src/routes/incidents.routes.ts`, `backend/src/controllers/incident.controller.ts`, `backend/src/validators/incident.validator.ts`, and `backend/src/services/incident.service.ts`.

Related Prisma models: `IncidentReport`, `IncidentStatusHistory`, and `User` (reporter relation and selected reporter identity).

### 7.1 Create a report

`POST /api/reports` (also `/api/incidents`, `/api/emergencies`) accepts a strict JSON body:

| Field | Rule |
|---|---|
| `id` | Optional UUID; can serve as the submission identifier |
| `clientSubmissionId` | Optional non-empty string; at least one of `id` or this field is required |
| `incidentType` | Required backend `IncidentType` enum |
| `description` | Required string, 1–2000 characters |
| `latitude`, `longitude` | Required numbers; latitude −90..90, longitude −180..180 |
| `severity` | Backend `SeverityLevel`; defaults to `UNKNOWN` |
| `createdAt` | Required parseable date string (validator message specifies ISO 8601) |
| `locationCapturedAt` | Optional nullable parseable date string |
| `locationSource` | Optional backend `LocationSource` enum |
| `photoReference` | Optional nullable string with a maximum of 191 Unicode code points. Rejects `..`, a leading `/`, and backslashes. |
| `clientSyncId` | Optional nullable string up to 100 characters |

The `photoReference` limit counts Unicode code points independently of UTF-16 code units and UTF-8 bytes. On all three report-create routes, an oversized reference returns HTTP 400 with `error.code: VALIDATION_ERROR` and an error detail whose `field` is `photoReference`. The API rejects the request before report creation and returns the request ID in the response header and body.

Unknown body fields are rejected. Illustrative request:

```json
{
  "clientSubmissionId": "b805a050-4e72-4e4b-80f2-21b76429f3d0",
  "incidentType": "FLOOD",
  "description": "Water entered the ground floor.",
  "latitude": 28.6139,
  "longitude": 77.209,
  "severity": "HIGH",
  "createdAt": "2026-11-29T10:00:00.000Z",
  "locationCapturedAt": "2026-11-29T10:00:00.000Z",
  "locationSource": "GPS",
  "photoReference": null
}
```

New reports are created with status `RECEIVED` and verification status `UNVERIFIED`; the service creates the `IncidentReport` and initial `IncidentStatusHistory` record in one Prisma transaction. The response for both new and duplicate submissions contains these exact source fields:

```json
{
  "success": true,
  "data": {
    "reportId": "b805a050-4e72-4e4b-80f2-21b76429f3d0",
    "incident_id": "b805a050-4e72-4e4b-80f2-21b76429f3d0",
    "status": "RECEIVED",
    "receivedAt": "2026-11-29T10:00:02.000Z",
    "duplicate": false
  },
  "requestId": "6f9eb1ef-b68a-4fb2-899d-2ebda2b7e341"
}
```

The controller returns HTTP 201 for a new record and HTTP 200 when the service reports a duplicate. `clientSubmissionId` (or `id` if it is the only identifier) is used for idempotency. Existing submissions with a materially different incident type or latitude/longitude difference greater than `0.001` produce HTTP 409; the implementation does not establish exactly-once delivery across every failure scenario. Concurrent unique-key collisions are re-read and returned as duplicates. The initial history record stores the request ID. **Source-verified** in `backend/src/controllers/incident.controller.ts` and `backend/src/services/incident.service.ts`.

### 7.2 List and read reports

`GET /api/reports` (aliases `/api/incidents`, `/api/emergencies`) accepts `status`, `incidentType`, parseable `since`, `limit` (integer 1–100, default 20), and UUID `cursor`. `since` filters by `updatedAt`; ordering is by `createdAt` descending. Response data is `{items:[...],nextCursor}`. Each sanitized item includes report ID/submission ID, incident type, description, coordinates, severity, status, verification status, created/received times, location capture/source, photo reference, and `reporter` (possibly `null`). Reporter detail is returned only to ADMIN/OPERATOR or the report's own authenticated caller. Unauthenticated callers receive `reporter:null`.

`GET /api/reports/:id` (same aliases) accepts database ID or client submission ID and returns `{success:true,data:<sanitized report>,requestId}`. A missing record returns 404. List/detail do not require authentication, but invalid supplied bearer tokens still fail at optional authentication.

## 8. Incident Status and History APIs

### 8.1 Update status

`PATCH /api/reports/:id/status` (aliases `/api/incidents/:id/status`, `/api/emergencies/:id/status`) requires authentication and accepts strict JSON `{status, reason?, verificationStatus?}`. `status` and `verificationStatus` must be Prisma enum values; `reason` is optional up to 1000 characters. Response HTTP 200 data is `{id,status,previousStatus,updatedAt}`.

**Source-verified authorization:** CITIZEN cannot change incident operational status. RESPONDER may only target `IN_PROGRESS` or `RESOLVED`, in addition to allowed transition checks. Only ADMIN may reopen a `RESOLVED` incident to `UNDER_REVIEW`. Other roles are not given a route-level role list; they remain subject to the service transition map. A valid transition and history insert are in one transaction. Same-status requests without verification change return idempotently without writing another history event. Source: `backend/src/services/incident.service.ts`, `backend/src/validators/lifecycle.validator.ts`.

The service transition map is `RECEIVED` → `UNDER_REVIEW`, `REJECTED`, or `DUPLICATE`; `UNDER_REVIEW` → `VERIFIED`, `REJECTED`, or `DUPLICATE`; `VERIFIED` → `ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, or `UNDER_REVIEW`; `ASSIGNED` → `IN_PROGRESS`, `RESOLVED`, or `UNDER_REVIEW`; `IN_PROGRESS` → `RESOLVED`, `ASSIGNED`, or `UNDER_REVIEW`; `RESOLVED` → `UNDER_REVIEW` (ADMIN only); `REJECTED` and `DUPLICATE` have no outgoing transitions.

### 8.2 Read status history

`GET /api/reports/:id/history` (same aliases) requires authentication. HTTP 200 data is `{items:[...]}`; each history item includes `id`, `incidentId`, `previousStatus`, `newStatus`, `changedByUserId`, selected `changedByUser` identity, `reason`, `requestId`, and `createdAt`. A missing report returns 404. Source: incident controller/service and route definitions.

## 9. Road Closure APIs

Related Prisma model: `RoadClosure`.

Canonical `/api/road-closures` paths have `/api/road-conditions` aliases. `POST` is optional-auth; list and detail are public; status update requires authentication. Source: `backend/src/routes/roadClosure.routes.ts`, `backend/src/validators/roadClosure.validator.ts`, `backend/src/controllers/roadClosure.controller.ts`, `backend/src/services/roadClosure.service.ts`.

- `POST` body is strict: optional UUID `id`; required `description` (1–2000 chars), `latitude` (−90..90), `longitude` (−180..180), `source` (1–200 chars), parseable `reportedAt`; optional nullable parseable `expiresAt`; optional `verificationStatus`. Returns HTTP 201 and closure fields `id`, description, coordinates, source, status, verification status, reported/expiry/received times. Status starts `ACTIVE`. Anonymous and ordinary-user submissions default to `UNVERIFIED`; ADMIN/OPERATOR default to `VERIFIED` unless input specifies otherwise.
- `GET` collection accepts `status` (default `ACTIVE`), `verificationStatus`, `limit` (1–100, default 20), and UUID `cursor`; response data `{items,nextCursor}`. `GET /:id` returns one closure or 404.
- `PATCH /:id/status` body is strict `{status,verificationStatus?}`. Only the reporter or ADMIN/OPERATOR may update. A non-coordinator cannot change `verificationStatus`; response HTTP 200 data `{id,status,verificationStatus,updatedAt}`.

## 10. Rescue Team and Assignment APIs

Related Prisma models: `RescueTeam`, `RescueAssignment`, `IncidentReport`, `IncidentStatusHistory`, and `User` (assignment actor).

Source: `backend/src/routes/rescueAssignment.routes.ts`, `backend/src/controllers/rescueAssignment.controller.ts`, `backend/src/validators/rescueAssignment.validator.ts`, and `backend/src/services/rescueAssignment.service.ts`.

| Method and path | Contract and authorization |
|---|---|
| `GET /api/rescue-teams` | Optional query `teamType`; `isActive` accepts `true` or `false`; public; HTTP 200 `data:{items:[teams]}`. |
| `POST /api/rescue-teams` | Required ADMIN/OPERATOR; strict body `{name,teamType,id?,isActive?}`; name 1–100 chars, `isActive` defaults true; HTTP 201 team record. |
| `POST /api/rescue-assignments` | Required ADMIN/OPERATOR; strict `{incidentId?,rescueTeamId,id?,notes?}`; incident ID required either in body or nested path; IDs UUIDs, notes max 2000. HTTP 201 with assignment ID, incident ID, team summary, status, assigned time, notes. |
| `GET /api/rescue-assignments` | Optional `incidentId`, `rescueTeamId`, `status`, `limit` 1–100 default 20, UUID `cursor`; HTTP 200 `data:{items,nextCursor}`. |
| `GET /api/rescue-assignments/:id` | Public/optional; HTTP 200 assignment with incident/team summaries or 404. |
| `PATCH /api/rescue-assignments/:id/status` | Requires authentication; body `{status,notes?}` (notes max 2000); CITIZEN forbidden, service validates assignment transition; HTTP 200 `{id,status,completedAt,updatedAt}`. |
| `POST /api/reports/:id/assignments`, `/api/incidents/:id/assignments` | Required ADMIN/OPERATOR; nested incident ID is used; same create contract. |
| `GET /api/reports/:id/assignments`, `/api/incidents/:id/assignments` | Optional auth; same list response, nested ID supplies `incidentId`. |

Team creation and assignment creation are coordinator-only at both route and service layers. Creating an assignment sets it to `ASSIGNED`; when the incident is `VERIFIED`, the service also advances the incident to `ASSIGNED` and records status history in a transaction. Assignment status updates are not restricted to a particular non-citizen role in the inspected service; the allowed state transition is enforced. No claim is made that responders can update only their assigned teams.

## 11. Assistance APIs

Related Prisma models: `AssistanceOffer`, `IncidentReport`, and `User` (offerer and incident reporter).

Source: `backend/src/routes/assistance.routes.ts`, `backend/src/controllers/assistance.controller.ts`, `backend/src/validators/assistance.validator.ts`, and `backend/src/services/assistance.service.ts`.

- `POST /api/assistance-offers` and nested `POST /api/{reports,incidents,emergencies}/:id/assistance` or `/assistance-offers` require authentication. Strict body: optional UUID `id`, optional UUID `incidentId`, required enum `assistanceType`, optional `message` up to 2000 characters, and optional nullable parseable `expiresAt`. Incident ID must be present in path or body. Response HTTP 201 data contains `id`, `incidentId`, `assistanceType`, `message`, `status`, `offeredByUser`, `expiresAt`, and `createdAt`.
- `GET /api/assistance-offers`, `GET /:id`, and the nested collection paths are public/optional-auth. List accepts `incidentId`, `status`, `limit` 1–100 (default 20), and UUID `cursor`; collection data is `{items,nextCursor}`. Detail returns one offer or 404.
- `PATCH /api/assistance-offers/:id/status` requires authentication with strict `{status}`. The offerer or ADMIN/OPERATOR may cancel. The affected incident reporter or ADMIN/OPERATOR may accept, decline, or complete, subject to the service transition map. Response HTTP 200 is `{id,status,updatedAt}`; invalid transitions return 400 and unauthorized identities 403.

## 12. Weather Alert APIs

Related Prisma model: `WeatherAlert`.

`GET /api/weather/alerts` and alias `/api/weather-alerts` are public. Query supports enum `status`, string `severity`, and `refresh=true` or `refresh=1`. Response HTTP 200 data is `{items,total,lastRefreshedAt}`. The service reads persisted weather alerts and recalculates freshness status at read time. `refresh` asks the configured provider to refresh; provider failures preserve existing cache and do not fail the read. The standard service default is a mock provider with no seeded alerts; an HTTP weather provider exists, but its selection in a production runtime is **Pending confirmation**.

Source: `backend/src/routes/weather.routes.ts`, `backend/src/controllers/weather.controller.ts`, `backend/src/services/weather.service.ts`, and `backend/src/integrations/weather/`.

## 13. Offline Synchronisation APIs

### 13.1 Backend batch endpoint

Related Prisma models: `IncidentReport` and `IncidentStatusHistory`, via `IncidentService` for report creation/status changes.

`POST /api/sync/reports`, aliases `/api/reports/sync` and `/api/sync`, requires authentication. Canonical body is strict `{ "reports": [...] }`, at most 50 items. The controller also normalizes a direct array or `{ "items": [...] }` into the same schema. Each strict item requires either UUID `id` or non-empty `clientSubmissionId`; the remaining create fields are optional in schema but must include `incidentType`, `description`, numeric `latitude`/`longitude`, and `createdAt` for creation. Batch items use a separate validator with a 500-character maximum `reason` and optional `status`. The 191-code-point `photoReference` limit in §7.1 applies to report-create routes only. The batch validator retains its existing 500 UTF-16 code unit limit for this field.

The service processes records one at a time and returns HTTP 200 with `{processed,synced,failed,items}`. Each result includes `clientSubmissionId`, nullable `reportId`, nullable `status`, `syncStatus` (`SYNCED`, `CONFLICT`, `REJECTED`, `FAILED`), nullable `receivedAt`, `duplicate`, and optional `error`. Item-level errors are represented in the result rather than necessarily failing the batch. Non-`RECEIVED` status synchronization is blocked for CITIZEN; normal authorization/transition checks also apply. Duplicate handling delegates to incident creation. Source: sync routes/controller/validator/service.

### 13.2 Mobile local queue and integration

**Client-verified:** `RemoteEmergencyRepository` sends each online report individually to `/api/emergencies`. If offline, or an `AppException`/other exception occurs, it marks the report pending and upserts the local repository. `retrySyncReport()` retries one report through the same normal endpoint. `syncPendingReports()` loops pending items and retries individually; it does **not** call the backend batch endpoint in inspected source. No background sync scheduler is evidenced in the inspected repository.

`FileReportStore` uses JSON file storage on native platforms, choosing an Android app-files path when available and otherwise a system temp path. Flutter Web uses `InMemoryReportStore`. File read/write/delete exceptions are caught; writes can therefore fail without surfacing an error to the repository caller. Persistence/delivery is not guaranteed. Source: `mobile-app/lib/data/local/local_report_store.dart` and `mobile-app/lib/data/remote/remote_emergency_repository.dart`.

## 14. Python Routing Service API

The separate Python service is registered in `routing/app.py`; models are in `routing/models.py`.

| Method/path | Request | Response and behavior |
|---|---|---|
| `GET /health` | None | Health model: `status`, `service`, `algorithm`, `nodesCount`, `edgesCount`. |
| `POST /routes` | `start` and `destination` coordinate objects required; optional `avoidRoadClosureIds`, `closures`, `algorithm`, `costObjective` (`DISTANCE` or `TRAVEL_TIME`), `avoidUnverified`. Coordinates validate latitude −90..90 and longitude −180..180. | `RouteResult`: status `ROUTE_FOUND` or `NO_ROUTE_FOUND`, algorithm, `coordinates` as `[longitude,latitude]` pairs, `distanceMeters`, `estimatedDurationSeconds`, `calculatedAt`, `warnings`. |

**Source-verified sequence:** `routing/app.py` first snaps start and destination to nearest graph nodes using `find_nearest_node` from `routing/graph.py`. It then passes the provided closure objects to `identify_blocked_edges` in `routing/closure_manager.py`; blocked incoming/outgoing edges for nearby nodes, nearby edge midpoints, and matching explicit closure IDs are returned. The service then calls `a_star_search` with the excluded edge set. Thus this sequence is supported for the Python implementation. A* also skips graph edges marked `is_closed`. The New Delhi network is a deterministic synthetic graph centered on Connaught Place (`routing/graph.py`), not a live road network. The algorithm is A*, not reinforcement learning.

For `NO_ROUTE_FOUND`, the service returns HTTP 200 with an empty coordinates list and zero distance/duration plus warnings. Request model validation is converted by a custom handler to HTTP 400 with `status: INVALID_REQUEST`, empty coordinates, zero distance, timestamp, and validation warnings. A coordinate snapping error is raised as HTTP 400. These responses are not the Express envelope. Routing closure policies and configuration are source code behavior, not field-tested safety guarantees (`routing/closure_manager.py`, `routing/config.py`).

## 15. Express-to-Python Routing Integration

The application-facing endpoint is authenticated `POST /api/routes` (alias `/api/route`); there is no route-level role restriction. The Express body is strict and contains `start:{latitude,longitude}`, `destination:{latitude,longitude}`, optional `avoidRoadClosureIds:string[]`, and optional `algorithm:string` (`backend/src/validators/routing.validator.ts`).

When closure IDs are provided, `RoutingService` queries matching `RoadClosure` rows and maps available fields into the Python `closures` payload. On database lookup failure it continues with raw IDs and no closure objects. It then POSTs JSON to `<ROUTING_SERVICE_URL>/routes` using configured timeout (default 5 seconds), content negotiation headers, and no backend-user bearer token (`backend/src/services/routing.service.ts`, `backend/src/integrations/routing/httpRoutingClient.ts`). The Python request model accepts those fields and supplies its own defaults for additional fields.

The Express client accepts either direct route data or `{success:true,data:...}`. It requires `status` (`ROUTE_FOUND`/`NO_ROUTE_FOUND`), `coordinates` array of numeric `[longitude,latitude]` tuples, and numeric `distanceMeters`; optional fields receive defaults, including a backend-generated `calculatedAt` if absent. Express wraps the normalized result in its success envelope. Timeout maps to 504, unavailable service to 503, malformed response to 502, and a 4xx response from Python to Express validation error (400). Python no-route status remains a successful HTTP response. No routing result is runtime-verified.

**Cross-source comparison — mobile routing mismatch:** Mobile calls `/api/routes`, but sends `origin`, `destination`, `vehicleType`, and `avoidUnverified`; the strict Express schema expects `start` and `destination` and rejects unknown fields, so this request shape does not match. Mobile also reads `route`, `distance`, `duration`, and `blockedSegmentsExcluded`, while Express returns `coordinates`, `distanceMeters`, and `estimatedDurationSeconds`. The mobile catches errors and returns a local straight-line preview; this preview is not a backend route.

## 16. Mobile API Integration

**Client-verified:** The mobile client uses Dart `package:http`, JSON headers, a default request timeout of 15 seconds, and optional `Authorization: Bearer ...` header. GET/POST/PATCH response bodies are decoded as JSON maps; 400 responses map to `ValidationException`, other non-2xx responses to `ServerException`, socket/client failures to network exceptions, and timeouts to timeout exceptions. The base URL is injected into `ApiClient`, not fixed by `ApiPaths`.

| Feature | Mobile call and source behavior | Backend comparison |
|---|---|---|
| Report create/list/detail | `/api/emergencies`, `/api/emergencies/:id`; online create sends `id` and `clientSubmissionId` with the same client UUID, mapped incident type/severity, description, coordinates, and created time; parses `incident_id`/`reportId`, `status`, `receivedAt`. | Compatible at source level for create/list response envelope; selected enum mappings translate building collapse/severe weather to `OTHER`. This is not runtime-tested. |
| Status/history | Paths exist in `ApiPaths`, but inspected remote emergency repository does not issue these calls. | Not integrated in inspected mobile repository. |
| Assistance | Calls nested `/api/emergencies/:id/assistance-offers`, sends `offerType`, `clientActionId`, and `createdAt`. | Mismatch: backend requires `assistanceType`, rejects unknown strict body fields, and has no `clientActionId`/`createdAt` request fields. |
| Weather | Calls `/api/weather-alerts`, parses `data.items`. | Endpoint and collection envelope align at source level. |
| Routing | Calls `/api/routes` with a different request shape and expects different result fields (Section 15). | Mismatch identified. |
| Authentication | Optional bearer support only; no token acquisition flow established. | Pending confirmation. |
| Batch sync | Individual retry through `/api/emergencies`; local pending list; no batch call found. | Backend batch API is not integrated in inspected client. |

Sources: `mobile-app/lib/data/remote/api_client.dart`, remote repositories, `mobile-app/lib/core/constants/api_paths.dart`, and local report store. Network absence and local fallback are caught in repository code; they do not guarantee server delivery.

## 17. Dashboard API Integration

**Client-verified:** `dashboard/src/lib/api.ts` uses `fetch`, default base URL `http://localhost:3000/api`, and a 6-second browser timeout. It adds a bearer header when a token is stored, parses successful `json.data`, and converts non-2xx or network failures into an error result. Several read functions fall back to mock data and expose `isLive:false`; this must not be interpreted as live backend content. Auth/session tokens are stored in browser `localStorage`.

The API module calls report list/detail, status, and history; weather alerts; road closures; rescue team/assignment reads; rescue assignment creation; and token issuance. The inspected helper does not expose road-closure write calls or assistance/routing calls. Client methods alone do not prove those capabilities are used in a deployed dashboard.

**Cross-source comparisons:**

- Incident list query sends `status`, `severity`, `type`, and `limit`; backend accepts `status`, `incidentType`, `since`, `limit`, `cursor`. `severity` and `type` are not backend filter fields; `type` does not map to `incidentType`. Backend query object is not strict, so unknown query keys are not expressly rejected by its validator. Filtering those dimensions against live data is therefore not established.
- Dashboard role type declares `CITIZEN`, `VOLUNTEER`, `RESPONDER`, `OPERATOR`, `DISPATCHER`, `ADMIN`; backend Prisma roles are `CITIZEN`, `RESPONDER`, `OPERATOR`, `ADMIN`. `VOLUNTEER` and `DISPATCHER` have no matching backend role in the inspected backend schema/client source and must not be treated as authorized backend identities.
- The dashboard demo fallback token is a local simulated string, not a signed backend token; protected API calls using it will not represent successful backend authentication.
- Dashboard list/detail/history and weather/closure/team/assignment calls use response parsing compatible in part with the backend's `data.items` or `data` envelopes. The dashboard's expected fallback fields (such as closure/team statuses) can be synthesized by client mapping and are not necessarily backend fields.

Sources: `dashboard/src/lib/api.ts`, `dashboard/src/types/index.ts`, backend route/controller/service/validator files, and backend Prisma role enum.

## 18. API Contract Compatibility Matrix

Compatibility labels describe source-level shapes only, never runtime test results.

| Feature | Backend contract | Mobile client | Dashboard client | Compatibility |
|---|---|---|---|---|
| Authentication | User-ID token issuance; bearer on protected paths | Can attach token; acquisition not established | Requests token; local simulated fallback | Partially compatible; credential flow pending |
| Incident creation | Optional-auth POST; strict validated report body; report response fields | Calls emergency alias, sends required fields and parses ack | No create call found | Mobile compatible at source level; dashboard not integrated |
| Incident listing | `incidentType`, `status`, `since`, `limit`, `cursor` | Calls emergency alias with limit; parses `data.items` | Sends extra/mismatched `type` and `severity` filters | Mobile compatible at source level; dashboard partial/mismatch |
| Incident status update | Required auth; role and transition checks | No call found in inspected remote repository | Calls PATCH; actual authorization depends on real token | Dashboard compatible at request shape level; identity/role pending |
| Incident history | Required auth; `data.items` | No call found | Calls and maps `data.items` | Dashboard compatible at source level; mobile not integrated |
| Road closures | Public GET; optional-auth create; protected update | No call found | Public GET; no write helper found | Dashboard read compatible at source level; mobile not integrated |
| Weather alerts | Public GET, `data:{items,total,lastRefreshedAt}` | Calls alias, reads `data.items` | Calls canonical route, reads items | Compatible at source level |
| Rescue teams | Public GET; create admin/operator only | No call found | Public GET | Dashboard read compatible at source level; mobile not integrated |
| Rescue assignments | Read public/optional; create coordinator; update protected | No call found | GET and create methods | Partially compatible; live create requires real backend token |
| Assistance | Backend requires `assistanceType`; strict body | Sends `offerType` and extra client fields | No call found | Mobile mismatch; dashboard not integrated |
| Offline sync | Authenticated batch endpoint, max 50 | Retries individually via report endpoint | No call found | Backend batch not integrated |
| Routing | Express requires `start`, `destination`; returns coordinates/distance fields | Sends origin/destination and reads different response fields | No call found | Mobile mismatch; dashboard not integrated |

### 18.1 Pending target-contract decisions from the master SRS

The compatibility matrix above describes audited source only. [Master SRS](../project-overview/SRS.md) §18 gives proposed target behavior; no target path, DTO, role or enum below is approved by this document. OD-02, OD-03 and OD-15 remain open. Treat each mismatch as a contract item for consumer-driven review:

| Boundary | Source snapshot | Proposed reconciliation and release gate |
|---|---|---|
| Identity | POST /api/auth/token accepts userId and issues a token for an active database user, without evidenced user-held credential proof. | Require approved proof, expiry/revocation and least-privilege scope before protected operational use (NFR-SEC-05, B-02). |
| Report/location | Backend requires numeric latitude/longitude; audited mobile substitutes fixed coordinates if location is absent. | Explicit unavailable/provenance state and schema/API change under FR-LOC-01–04, OD-03/16; do not call the current endpoint location-safe (B-01). |
| Routing | Mobile origin/extra fields and parser differ from strict Express start/destination and wrapped FastAPI result. | Approve one versioned client/backend/service mapping; expose no-route/error/fallback provenance, never a safe-route guarantee (B-03, OD-08/15). |
| Assistance | Mobile offerType and extra fields differ from strict backend assistanceType contract. | Approve DTO mapping and role/verification semantics before claiming end-to-end assistance (OD-15). |
| Dashboard | type/severity filters and VOLUNTEER/DISPATCHER role names differ from backend filter and role enums. | Align names and server authorization; mock data and demo token must not appear as live authority data (B-02/03). |
| Sync and receipt | Backend batch endpoint exists, mobile retries normal report creation individually. | Decide per-item receipt/idempotency and approved client integration; peer/gateway/recipient ACK never equals backend receipt (OD-04/05/15). |

No aliases or existing consumers are removed by this documentation correction. Proposed schemas need owner review, migration/rollout plan and tests before implementation.

## 19. Validation and Error Handling

### 19.1 Express errors

`backend/src/utils/errors.ts` defines these source status mappings: validation 400 (`VALIDATION_ERROR`), unauthorized 401 (`UNAUTHORIZED`), forbidden 403 (`FORBIDDEN`), not found 404 (`NOT_FOUND`), conflict 409 (`CONFLICT`), bad gateway 502, service unavailable 503, and gateway timeout 504. `backend/src/middleware/errorHandler.ts` serializes application errors as:

```json
{
  "success": false,
  "error": { "code": "VALIDATION_ERROR", "message": "Validation failed", "details": [] },
  "requestId": "<request-id>"
}
```

Unknown routes return 404 `NOT_FOUND` with method/path in message. Invalid JSON syntax returns 400 `INVALID_JSON`. Other uncaught errors return 500 `INTERNAL_SERVER_ERROR` with a generic message. Authentication middleware has direct 401/403 envelopes with the same outer error pattern.

Zod request bodies marked `.strict()` reject unknown fields; several list query schemas are not strict. Query integers such as limits are coerced and bounded by their specific schemas. Validator failures from controllers include field/message entries in `error.details`. Do not infer validation rules beyond the validator for a given endpoint.

### 19.2 Request IDs and client errors

`X-Request-Id` is accepted as a caller-supplied identifier after trimming, otherwise generated as UUID; it is returned as a response header and usually in the body. Incident status history and initial incident history persist the request ID. The mobile client maps HTTP 400 to validation exceptions and other HTTP errors to server exceptions; dashboard converts responses to an error result and can use mock fallbacks. Client-side network/timeout/parsing failures are distinct from backend HTTP responses.

### 19.3 Python routing errors

FastAPI request model validation returns 400 `INVALID_REQUEST` with warning details and an empty result-shaped payload (Section 14). Python errors do not use the Express error envelope. The backend translates service connectivity/timeouts and malformed results as described in Section 15.

## 20. API Security and Operational Limitations

- **JWT:** Source verifies HS256 and environment-sensitive secret requirements. The token endpoint accepts a user ID and checks only database existence/active state in the visible controller; credential proof is not evidenced. Treat it as a prototype token issuance flow, not production login evidence.
- **Authorization:** Role checks are route- or endpoint-specific. Rescue-team and assignment creation restrict to ADMIN/OPERATOR; CITIZEN is denied incident-status and rescue-assignment status changes; other per-record rules are specified above. Do not infer a global role policy.
- **Validation:** Express request JSON is limited to 1 MB; Zod validates the documented route inputs. Reporter identity in incident responses is limited to privileged roles or the report owner by service sanitization.
- **Transport/configuration:** Development URLs use HTTP. HTTPS/TLS configuration is not evidenced in the inspected application source; deployment termination requires confirmation.
- **CORS, rate limiting, and request logging:** Not evidenced in the inspected backend app/middleware paths; confirm in deployment or infrastructure configuration before making system-wide claims.
- **Internal routing call:** Express uses HTTP by default for local routing service URL and sends no bearer credentials in this internal request. Network isolation, TLS, and service authentication are not evidenced in the inspected client/config files; confirm deployment controls.
- **Token storage:** Dashboard stores tokens/session data in browser `localStorage`; mobile client has an in-memory token field in `ApiClient`. Secure platform persistence is not established by this API client inspection.
- **Sensitive data:** Source sanitizes reporter details according to caller identity/role. This does not alone establish comprehensive privacy controls, transport security, or logging policy.

## 21. AI/ML API Status — Not Implemented in Audited Source

No API endpoints or implementation evidence for the following four separate modules were found in the inspected backend, mobile, dashboard, or routing branch source. The names below identify intended project areas only; their detailed inputs, outputs, model interfaces, and ownership remain pending specification.

| Separate module | Intended responsibility (high level) | API endpoint in inspected source | Status and pending decisions |
|---|---|---|---|
| Reinforcement Learning (RL) | A separately specified learning/optimization module; A* route calculation is not RL. | None found | Not implemented in audited source. State/action/reward/environment, data, API, evaluation, and integration decisions pending. |
| User Data Analysis and Report | A separately specified analysis and reporting module; incident CRUD is not this module. | None found | Not implemented in audited source. Inputs, privacy rules, outputs, and API decisions pending. |
| Rescue Prioritisation | A separately specified prioritization module; CRUD assignment is not AI prioritization. | None found | Not implemented in audited source. Signals, ranking output, authorization, and API decisions pending. |
| Central AI Integration | A separately specified integration/orchestration module; modular code alone does not establish it. | None found | Not implemented in audited source. Ownership, interfaces, data flow, and API decisions pending. |

## 22. Known Gaps and Pending Confirmations

1. **Pending confirmation:** Mobile production API base URL, authentication acquisition, and secure token storage.
2. **Cross-source mismatch:** Mobile assistance request fields differ from the strict backend validator.
3. **Cross-source mismatch:** Mobile routing request and response fields differ from the Express contract; its local straight-line fallback is not a server result.
4. **Cross-source mismatch:** Dashboard `type`/`severity` report filters differ from backend query schema; the dashboard's `VOLUNTEER`/`DISPATCHER` roles do not exist in the inspected backend role enum.
5. **Pending confirmation:** Which weather provider is configured in a deployed runtime; ordinary service construction defaults to the mock provider.
6. **Pending confirmation:** TLS, CORS, rate limiting, request logging, and internal routing network controls in deployment.
7. **Integration gap:** The backend batch-sync API is implemented in inspected source, but the inspected mobile app does not call it; pending reports are retried individually through the normal report endpoint. Also not implemented in audited source: mobile calls to status/history, dashboard assistance/routing calls, and all four AI/ML APIs.
8. Source inspection did not establish end-to-end runtime behavior, deployment wiring, or successful integration. No tests are represented as passed.

## 23. Proposed API Improvements from the Root Proposal

This section preserves useful proposal material from [`docs/API.md`](../API.md) without treating it as an implemented backend contract. Every design item below is **Proposed — not verified as implemented** unless a separate source-evidence note explicitly describes current behavior. Sections 3–22 remain the source of truth for inspected backend behavior and client integration observations. Differences are left for owner confirmation; this section does not add endpoints, fields, or behavior.

### 23.1 Stable client identifiers and retry safety

The root proposal recommends that a client create a stable report identifier before its first upload and reuse it on every retry, and that the backend avoid duplicate logical reports. The inspected backend accepts `id` and/or `clientSubmissionId`, requires at least one, and uses the unique `clientSubmissionId` for duplicate handling; the inspected mobile repository reuses its `clientReportId` as both fields. The service's duplicate comparison covers incident type and coordinate tolerance, with conflict handling for material differences; this is retry support, not an exactly-once guarantee. See Sections 7.1 and 13.

The proposal also distinguishes client creation time from server receipt time, cautions that a timeout does not prove the server failed to store the report, and says a server acknowledgement does not mean verification, dispatch, or resolution. These are useful contract and UI requirements; they do not add fields or guarantee delivery beyond the behavior documented in Sections 7 and 13.

### 23.2 Proposed response conventions and report model

The root proposal suggests a common success envelope (`success`, `data`, `requestId`) and an error envelope (`success`, `error.code`, `error.message`, `error.details`, `requestId`). The inspected Express controllers commonly use the success envelope, and the centralized error handler uses the documented error structure (Section 19). The proposal's HTTP status-code table includes conditional or general conventions; only status codes documented in the source-verified endpoint sections should be treated as current behavior. It does not establish that every endpoint returns the same status or shape.

The following are the root proposal's envelope examples, retained as **Proposed — not verified as implemented** examples. They illustrate the suggested shape; use Section 19 for actual Express errors and endpoint sections for actual success responses.

Proposed success example:

```json
{
  "success": true,
  "data": {},
  "requestId": "server-request-id"
}
```

Proposed error example:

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

The root status-code table also lists `202` for accepted/deferred work and `422` if adopted consistently. Those are conditional conventions in the proposal, not additional source-verified response codes for these APIs.

The root report example proposes a required client-generated `id`, `incidentType`, description, coordinates, severity, and creation timestamp, with optional location metadata, photo reference, and sync identifier. This is not the implemented request schema: source accepts optional UUID `id` and optional non-empty `clientSubmissionId`, requires at least one of those identifiers, requires the report fields and `createdAt` shown in Section 7.1, and rejects unknown body fields. The source response uses `reportId`, `incident_id`, `status`, `receivedAt`, and `duplicate` inside the success envelope; it is not the proposed `reportId/status/receivedAt/duplicate` example alone. Use Section 7.1 for the actual contract.

For reference, this is the root proposal's illustrative report request, retained as a **proposed example**, not an alternative request contract:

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

### 23.3 Proposed resource guidance and current differences

| Root proposal topic | Proposed content to retain | Inspected implementation or unresolved difference |
|---|---|---|
| Road closures | Submit/list closure information with source, report time, optional expiry, and an explicit policy for stale or unverified data. The proposal asks owners to choose a point, segment ID, or line representation. | `POST /api/road-closures` and its `/api/road-conditions` alias are implemented with required latitude/longitude point fields, `source`, `reportedAt`, and optional `expiresAt`; see Section 9. A line or segment contract is not implemented by these fields. Closure trust/freshness policy remains an owner decision. |
| Assistance offers | Proposed offer ID, incident, assistance type, message, creation time, and optional location with consent/access controls; distinguish an offer from an accepted assignment or completed rescue. | The backend exposes the documented offer endpoints, but strict create validation accepts `id?`, `incidentId?`, required `assistanceType`, `message?`, and `expiresAt?`; an incident ID is required in the body or nested path. It does not accept proposal fields `createdAt` or location. Protected creation requires authentication. Mobile sends `offerType` and extra fields, which does not match the backend validator (Section 16). |
| Weather alerts | Preserve source identity, severity/type, issue and validity times, geographic coverage, reference, retrieval time, and freshness; confirm provider and usage terms. | The implemented read endpoint returns cached source-defined alert records and uses a mock provider by default. The proposal is guidance for provider/schema decisions, not evidence of an approved live source (Section 12). |
| Routing | Keep named request coordinates, `[longitude, latitude]` route coordinate order, explicit no-route/error handling, and warnings that a calculated route is not a safety guarantee. | Express and Python source contracts are documented in Sections 14–15. The mobile request/response shape differs from Express, as recorded there; the proposal does not resolve this mismatch. |
| Photos | Define a controlled upload/reference mechanism, file limits, validation, private access, and separation of local paths from server references. | The report API accepts a constrained `photoReference`; a production upload/storage flow is not established by the inspected source. Keep upload format and storage policy pending confirmation. |

The following route request and response are also retained from the root proposal as **proposed examples**; the source-verified contracts and mobile mismatch remain as documented in Sections 14–16.

```json
{
  "start": { "latitude": 28.6139, "longitude": 77.209 },
  "destination": { "latitude": 28.62, "longitude": 77.215 },
  "avoidRoadClosureIds": ["closure-123"]
}
```

```json
{
  "success": true,
  "data": {
    "status": "ROUTE_FOUND",
    "algorithm": "A_STAR",
    "coordinates": [[77.209, 28.6139], [77.211, 28.616], [77.215, 28.62]],
    "distanceMeters": 1200,
    "calculatedAt": "2026-10-26T12:05:00Z",
    "warnings": []
  },
  "requestId": "request-125"
}
```

The root proposal's general guidance on validating input, permissions, private error handling, request IDs, HTTPS in deployed environments, secret management, and retention remains useful as proposed requirements. It must not be read as proof that a control is implemented or configured in deployment. See Section 20 for inspected security and operational evidence.

### 23.4 Contract change process and open decisions

The root proposal recommends documenting the reason for a contract change, notifying affected module owners, agreeing on the contract and migration implications, updating documentation and dependent code/tests, and merging only when affected modules can be updated safely. This is retained as a proposed governance checklist; no formal owner approval workflow is established by source inspection.

Its proposed integration checklist is also retained: agree on endpoint names and methods; compare examples against implementation; align status values with the lifecycle; define authentication and permissions; handle duplicate submissions safely; keep timestamp and coordinate conventions consistent; cover errors and service-unavailable cases; and document approved contract changes. These are review criteria, not evidence that integration tests passed.

The root proposal also recommends a configurable base URL and warns that `localhost` on a physical mobile device refers to that device rather than the development computer. Production addresses should not be hard-coded. The inspected dashboard and routing defaults are described in Section 4; the production mobile URL and deployment configuration remain pending confirmation.

Owner confirmation is still needed for the canonical public paths and versioning policy; the approved response convention and status-code use; client identifier requirements and conflict policy; authentication/token acquisition and role policy; road-closure geometry and verification/freshness rules; assistance offer fields and authorization; weather provider and data terms; photo upload/storage; offline retry and batch-sync integration; and the routing contract shared by mobile, Express, and Python. Until decisions are recorded, source behavior and proposed improvements must remain clearly separated.

The root proposal does not define endpoints for the four AI/ML modules, and this document adds none. Reinforcement Learning, User Data Analysis and Report, Rescue Prioritisation, and Central AI Integration remain separate and not implemented in the audited source (Section 21).

## 24. Related Documentation

The following relative links were checked from `docs/technical/API_DOCUMENTATION.md` against files present in the current working tree. All nine targets exist.

- [Project Overview](../project-overview/PROJECT_OVERVIEW.md)
- [Software Requirements Specification](../project-overview/SRS.md)
- [Project Scope](../project-overview/PROJECT_SCOPE.md)
- [System Architecture](../architecture/SYSTEM_ARCHITECTURE.md)
- [Software Design Specification](../architecture/SDS.md)
- [Component Diagram](../architecture/COMPONENT_DIAGRAM.md)
- [Sequence Diagrams](../architecture/SEQUENCE_DIAGRAMS.md)
- [ER Diagram](../architecture/ER_DIAGRAM.md)
- [Database Documentation](DATABASE_DOCUMENTATION.md)

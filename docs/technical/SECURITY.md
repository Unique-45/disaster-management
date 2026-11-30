# Security Documentation

## 1. Purpose and scope

This document records the security posture evidenced by source inspection of the following revisions:

| Component | Inspected revision |
|---|---|
| Backend | `origin/feature/backend` — `809cb67467e4c52a555cd888ecec0dd77cad986e` |
| Mobile | `origin/feature/mobile-app` — `edf3d49e24a1fe811ded6373ab8e1870dc9e4c4a` |
| Dashboard | `origin/feature/dashboard` — `46d7cb7c8550cd2658a778771cc6086b2782e6a1` |
| Routing | `origin/feature/routing-rl` — `188463866b4bea77da2e218d10a19df2a4c3e451` |

The review covers source-level authentication, authorization, validation, data handling, database access, mobile and browser behavior, routing communication, offline storage, Bluetooth implementation, and logging evidence. It does not establish runtime behavior, deployment topology, production configuration, or the security of a deployed system. Feature implementation and security maturity are separate assessments; an implemented feature is not by itself evidence that it is safe for real emergency use.

## 2. Security architecture and trust boundaries

The source shows browser and mobile clients calling an Express API, backend services accessing MySQL through Prisma, and the routing backend client making HTTP requests to a separate FastAPI service. The backend also has an HTTP weather-provider implementation and a mock weather provider; the default `WeatherService` constructor selects the mock provider, so a live provider connection is not established by default wiring. Deployment boundaries and controls are not inferred.

```mermaid
flowchart LR
    M[Citizen mobile app]
    D[Authority dashboard in browser]
    B[Express backend API]
    P[(MySQL through Prisma)]
    R[Python FastAPI routing service]
    W[External weather provider]

    M -->|HTTP API client; configured URL| B
    D -->|HTTP API client; configured URL| B
    B -->|Prisma Client / DATABASE_URL| P
    B -->|HTTP POST /routes; configured URL| R
    B -.->|HTTP provider implementation exists; active wiring not established| W
```

The diagram describes source-level connections only. It does not represent private subnets, firewalls, TLS termination, service gateways, or other deployment controls. The routing service can be configured to bind `0.0.0.0` (`routing/config.py`); source does not prove whether it is reachable beyond a trusted host or network. The dashboard is a browser client and stores session/token values in browser `localStorage`. Mobile clients use a configured API URL and may keep pending incident data in a local file on native platforms.

## 3. Authentication

### 3.1 Backend token implementation

The backend uses JWTs signed with HS256 (`backend/src/utils/token.ts`). The default token lifetime passed to `generateToken` is 24 hours. `JWT_SECRET` is read in `backend/src/config/env.ts`; development/test source falls back to a hard-coded development secret. Production configuration rejects a missing secret, a secret shorter than 32 characters, or that default value. This validation does not establish production secret storage, rotation, or deployment configuration.

`POST /api/auth/token` accepts a strict JSON body containing only a UUID `userId` (`backend/src/validators/auth.validator.ts`). `AuthController.issueToken` looks up that user and rejects missing or inactive records, then issues a JWT containing the database user's ID, role, and display name (`backend/src/controllers/auth.controller.ts`). The inspected flow verifies no password, one-time code, or other user-held credential. A caller who knows or can guess an active user ID can request a token for that account. This is a **critical authentication weakness**; the endpoint is not production-grade login.

`optionalAuthenticate` parses an `Authorization: Bearer <token>` header and calls `verifyToken`. Missing headers proceed anonymously; malformed headers, a missing bearer value, invalid signatures, and expired tokens return 401. `requireAuth` rejects anonymous requests with 401. Token verification restricts accepted algorithms to HS256. No token revocation, refresh-token, account-state recheck per request, or logout invalidation mechanism was found in the inspected token code.

Report create/list/read and road-closure create use optional authentication. Invalid supplied tokens still fail. Other route requirements are summarized in Section 4 and detailed in `API_DOCUMENTATION.md`.

### 3.2 Mobile authentication

The inspected mobile `ApiClient` can attach a bearer token after `setAuthToken()`, but `mobile-app/lib/main.dart` constructs it without a token, and the inspected app wiring contains no login or token acquisition flow. No secure token persistence or refresh flow was established. The API client can therefore send unauthenticated requests for routes that permit them, while required-auth operations lack a source-evidenced user token flow.

### 3.3 Dashboard authentication

`dashboard/src/lib/api.ts` implements `loginAsRole`, which calls `/auth/token` with one of hard-coded demo user IDs. On failure it creates a local session using the literal token `simulated-demo-operator-token` and a caller-selected demo role. This value is not a backend-issued JWT and cannot establish backend authentication. The dashboard saves session and bearer token in `localStorage`. It must not be treated as a real authenticated session, and this demo flow inherits the backend token endpoint's missing credential verification when that endpoint succeeds.

## 4. Authorization and role-based access control

The backend Prisma enum defines exactly four roles: `CITIZEN`, `RESPONDER`, `OPERATOR`, and `ADMIN`. Authorization is enforced through route middleware and, for some operations, additional service-level checks (`backend/src/middleware/authenticate.ts`, route files, and services).

| Operation | Source-evidenced route/service restriction |
|---|---|
| Issue JWT | Public `POST /auth/token`; only account existence and active state are checked. |
| Read current claims | `GET /auth/me` requires a valid token. |
| Incident status/history | Requires authentication. Service blocks CITIZEN status changes; RESPONDER can target only `IN_PROGRESS` or `RESOLVED`; reopening `RESOLVED` requires ADMIN, plus transition checks. |
| Rescue team creation and assignment creation | Route and service require ADMIN or OPERATOR. |
| Rescue assignment status update | Requires authentication; service blocks CITIZEN and checks status transitions. Other roles are not restricted by a specific allow-list in that method. |
| Assistance offer creation/update | Requires authentication. Service checks offerer, incident reporter, or coordinator identity/role according to requested status. |
| Road closure status update | Requires authentication; service permits the reporter or ADMIN/OPERATOR. Only coordinators can change verification status. |
| Route calculation and batch report sync | Require authentication; no narrower route role list is configured. |
| Report create/list/read and road-closure create | Optional authentication; anonymous access is allowed. Invalid supplied token rejected. |
| Rescue team list, road closure list/detail, weather alerts | No authentication middleware on the inspected route. |
| Assignment and assistance reads | Optional authentication on the inspected routes. |

The dashboard's `UserRole` types include `VOLUNTEER` and `DISPATCHER` in addition to some backend role names (`dashboard/src/types/index.ts`). The backend enum does not include those roles. The dashboard also conditionally hides/disables some actions based on its local role value; such UI behavior does not replace server authorization. The dashboard's login selector currently maps `OPERATOR`, `ADMIN`, and `CITIZEN`, while additional role names remain in dashboard types and UI conditions.

The dashboard sends report list query filters including `type` and `severity`; backend `listReportsQuerySchema` defines `status`, `incidentType`, `since`, `limit`, and `cursor`. Its expected incident-type key is `incidentType`, not the dashboard's `type`, and it has no severity filter. Contract mismatch can cause filter expectations to diverge. It is not evidence of an access-control bypass by itself, but client-side filtering must not be relied on for authorization.

## 5. API and input security

### Implemented in inspected source

- Express JSON parsing has a 1 MB body limit (`backend/src/app.ts`).
- Backend Zod validators enforce request object shapes and, where defined, reject unknown fields. They validate UUIDs, enum values, string lengths, coordinate ranges, timestamps, query limits, and other route-specific fields. For example, incident report submissions require a type, description, coordinates, and timestamp, and list pagination limits are 1–100 (`backend/src/validators/incident.validator.ts`).
- Invalid JSON and application errors receive structured responses through `backend/src/middleware/errorHandler.ts`. Unexpected errors are returned as a generic 500 response rather than raw stack details.
- The routing FastAPI service uses Pydantic models for coordinate bounds and request shape (`routing/models.py`). Its validation exception handler returns a 400 with structured response fields (`routing/app.py`). The model does not define a configured maximum list size for closures or closure identifier list.
- The backend uses Prisma Client model operations rather than string-built SQL in the inspected services. This supports parameterized query handling for those operations; it is not a claim about every dependency or every possible injection class.
- Incident response sanitization selects reporter identity fields and only exposes reporter details to ADMIN/OPERATOR or the report's own caller (`backend/src/services/incident.service.ts`). Other response shapes also select specific related fields in services.

### Not established by inspected source

`backend/src/app.ts` contains no CORS middleware. CORS is a browser cross-origin policy; its absence in this Express app does not by itself prove that the API is exposed or insecure, and it is not authentication or authorization. A reverse proxy, hosting platform, or another deployment layer may provide a policy, but that was not verified. No Express-level rate limiter, request throttling, anti-automation control, CSRF protection, general HTML output encoding, or SSRF defense was found in the inspected files. JSON validation and parameterized Prisma queries do not establish XSS protection or protection against all injection classes. The routing service's caller input is Pydantic-validated, but it has no authentication dependency in its route. Deployment proxy, CORS, TLS, and edge request controls remain unverified.

## 6. Data protection and privacy

The source models and API handle user display names, roles, active state, incident descriptions, incident coordinates and capture metadata, photo references, road closure descriptions/coordinates, assistance offers, rescue assignments, and weather alerts. A mobile report may include coordinates, location source/capture time, description, incident type/severity, and a `photoReference` identifier. The inspected mobile photo service is `MockPhotoService`; it returns a local sample path. No production media upload or photo encryption flow was established.

`DeviceLocationService` checks location-service availability and runtime permission through Geolocator and requests permission when needed. A location snapshot includes coordinates, accuracy, timestamp, source, and whether it is current. The report can be created with location metadata and sent to the backend. Permission handling does not itself establish minimization, retention limits, or user consent policy beyond OS permission prompts.

The backend sanitizes reporter identity in incident responses as described above. No general data retention, deletion, or export workflow was found in the inspected source. The dashboard stores its token and session in `localStorage`, which is accessible to scripts running in that browser origin; no HttpOnly-cookie session mechanism is evidenced. The backend config and services do not establish encryption at rest or comprehensive sensitive-data redaction in logs. Development Prisma configuration enables query/error/warning logs; exact emitted data and log destinations in deployed operation are not established.

## 7. Database security

The backend uses MySQL through Prisma (`backend/prisma/schema.prisma`, `backend/src/db/client.ts`). Prisma's datasource reads `DATABASE_URL`; `loadConfig` uses that environment variable and throws in production if it is absent. Source includes a local development fallback URL with development credentials embedded in the string; this is a source-defined local default, not evidence of production credentials. Production must provide a configured URL. No credentials are reproduced here. The backend services access data through Prisma Client; the inspected use of Prisma model APIs supports parameterized database operations.

The inspected schema/migration include primary and unique constraints, nine foreign-key relationships, nullable reporter/actor/assigner links, and delete actions (`SET NULL` or `CASCADE`) with `ON UPDATE CASCADE`. The unique `IncidentReport.clientSubmissionId` supports idempotent report retries; service code checks for existing submissions and handles Prisma unique-constraint error `P2002` by re-reading the report. These mechanisms protect consistency, not authentication or confidentiality.

The inspected source does not establish least-privilege database accounts, database TLS, encryption at rest, network restrictions, backups, restore tests, secret-manager integration, or a production database access policy. `DATABASE_URL` configuration alone does not prove those controls.

## 8. Mobile application security

| Area | Source-evidenced behavior and limitation |
|---|---|
| Location | Native `DeviceLocationService` checks OS location permission and service availability, and requests high-accuracy location with a timeout. It caches a last-known snapshot in process memory. Coordinates, accuracy, timestamp, and location source can be included in incident data. |
| Local pending reports | `FileReportStore` serializes reports as JSON. On Android it attempts an app files path and falls back to `Directory.systemTemp`; no encryption is implemented in this store. Web uses `InMemoryReportStore`, so pending records are not durable across page reloads. Read/write errors are swallowed and reads may return an empty list. |
| Retry behavior | `RemoteEmergencyRepository` retries pending reports one at a time through `createReport`, not the backend batch endpoint. Stable client submission IDs and backend uniqueness/idempotency support duplicate retry handling, but do not guarantee delivery or prevent local exposure. |
| Authentication | `ApiClient` stores a bearer token only in its in-memory `_authToken` and can attach it to requests. No login/token acquisition or secure persistent token storage was found in app composition. |
| Transport | Development configuration uses a plain HTTP backend URL by default. Production configuration accepts a caller-supplied URL, but source does not enforce HTTPS. No certificate pinning was found. |
| Media | Main app wiring uses `MockPhotoService`; a production photo-picker/upload and secure media-storage path was not established. |
| Error/debug handling | Location service uses `debugPrint` on errors; API client maps network/timeouts to app exceptions. No central redaction policy or secure log sink was established. |
| Bluetooth | The inspected gateway implementation is mock-only and is not wired as a production transport in `main.dart`; details are in Section 11. |

The presence of offline storage does not guarantee persistence, confidentiality, successful synchronization, or eventual delivery. Native path behavior and protections can differ by platform and deployment build.

## 9. Dashboard and browser security

`dashboard/src/lib/api.ts` stores `dashboard_auth_token` and serialized `dashboard_session` in `localStorage` and attaches the token as a bearer header on API requests. Browser script execution in the origin can access this storage. The code uses a simulated token/session fallback when `/auth/token` fails; the resulting local UI session does not represent backend authentication, and protected server requests should be rejected by the backend.

Data request wrappers catch network/API errors and use mock data for incidents, history, weather, road closures, rescue teams, and assignments. Responses carry an `isLive`/mock indicator, and the page code tracks source indicators, but the existence of a populated view after an error can still be mistaken for live data if that indication is overlooked. Operators need a clear distinction between demo/mock content and server-confirmed content.

The dashboard maps role-driven controls to local state. These controls are usability restrictions only; backend checks are authoritative. Its role definitions and some filters differ from backend contracts (Section 4). The source config uses `NEXT_PUBLIC_API_BASE_URL` or `http://localhost:3000/api` as fallback. CORS middleware is absent from the inspected Express app, but that alone does not establish API exposure or insecurity; no deployed browser proxy or CORS policy was verified. No CSP, security-header middleware, or CSRF control was identified in the inspected API client and backend app files; this focused source review does not establish their deployment presence.

## 10. Routing-service security

The Express routes `/api/routes` and `/api/route` require a valid backend bearer token (`backend/src/routes/routing.routes.ts`). `RoutingService` calls a routing client using configurable `ROUTING_SERVICE_URL` (default `http://localhost:5001`) and a configured timeout (default 5 seconds). The HTTP client does not enforce HTTPS and does not attach service credentials; a deployment may configure another URL scheme, but that configuration was not verified. It sends route coordinates and optional selected road closure data. The client validates response shape and translates timeout, unavailable, malformed, and rejected responses into backend errors (`backend/src/integrations/routing/httpRoutingClient.ts`, `backend/src/services/routing.service.ts`).

The FastAPI endpoint `POST /routes` validates payload fields with Pydantic and validates coordinate ranges (`routing/models.py`). It defines no authentication dependency, token check, or service identity. `routing/config.py` defaults the host to `0.0.0.0`; source does not prove whether callers can reach it directly or whether deployment network policy restricts it. If reachable by an untrusted caller, the missing service authentication could permit unauthenticated route requests; actual impact depends on reachability and deployment controls. Route closure details received by the Python service are treated as input for closure matching; source validation checks basic model types but does not prove the closure data is authoritative. Do not assume the routing service is externally reachable or isolated based only on the backend requiring auth.

## 11. Offline and Bluetooth security

### Offline reports

Mobile report records have client-side identifiers and pending/retry states. Native JSON storage is not encrypted in the inspected `FileReportStore`; web storage is in-memory. Reports are retried individually using the normal report creation endpoint. The backend unique `clientSubmissionId` and idempotency path reduce duplicate creation for a repeated identifier, but local data can be lost, read/write errors can be hidden, and transmission is not guaranteed. No report-payload encryption at rest, background delivery guarantee, or retention/deletion policy was found.

### Bluetooth

`mobile-app/lib/services/bluetooth_gateway.dart` defines the gateway interface and `MockBluetoothGateway`, which simulates a device and reports send success after a delay. The inspected app composition does not wire a production Bluetooth transport. No production BLE discovery/transfer, secure pairing, encryption, authentication, replay protection, acknowledgements, hop limits, or store-and-forward guarantee was established. None of these proposed safeguards should be represented as implemented.

## 12. Logging, auditing, and monitoring

The Express backend attaches a request ID (accepting `x-request-id` or generating a UUID) and returns it in responses. `IncidentStatusHistory` records incident status transitions, including actor where available, reason, request ID, and timestamp. This is operational incident history, not a complete security audit log: token issuance, failed logins, role denials, data reads, and administrative actions are not shown as comprehensive security events.

Backend unexpected errors are returned with generic messages. Database connection failure is logged with `console.error`; development Prisma logs queries, errors, and warnings. The mobile location service uses `debugPrint` for errors. No centralized logging, log redaction policy, SIEM integration, intrusion detection, security alerting, or monitoring coverage was verified.

## 13. Security findings and risk register

Risk levels describe source-level concern and are not the result of penetration testing. “Unverified” denotes a control that source review cannot establish rather than a confirmed deployed weakness.

| ID | Finding | Evidence / source path | Risk | Status |
|---|---|---|---|---|
| SEC-01 | Token issuance accepts a user UUID without checking a password or other credential; active account lookup alone precedes token minting. | `backend/src/controllers/auth.controller.ts`, `backend/src/validators/auth.validator.ts`, `backend/src/routes/auth.routes.ts` | Critical | Confirmed source weakness |
| SEC-02 | Dashboard creates a simulated local session if token issuance fails; it is not a backend-issued JWT and does not authenticate protected backend requests. Risk is that operators may mistake demo state or mock content for a live authenticated system. | `dashboard/src/lib/api.ts` (`loginAsRole`) | High, conditional on demo mode being exposed or mistaken for production operation | Confirmed demo behavior; no authentication bypass established |
| SEC-03 | Dashboard stores bearer token and session in `localStorage`, which same-origin browser scripts can read. No XSS vulnerability was identified in this review. | `dashboard/src/lib/api.ts` (`setAuthToken`, `getAuthToken`, `setCurrentSession`) | Medium | Confirmed source behavior; script access is a conditional browser-side exposure risk |
| SEC-04 | Mobile login/token acquisition and secure persistent token storage are not established; the inspected client only supports an in-memory token setter. Protected workflows may therefore be unusable through this mobile flow. | `mobile-app/lib/data/remote/api_client.dart`, `mobile-app/lib/main.dart` | Medium | Missing inspected flow; operational limitation, not evidence of account compromise |
| SEC-05 | Dashboard role names include `VOLUNTEER`/`DISPATCHER`, which are absent from backend `UserRole`; UI checks are not server authorization. | `dashboard/src/types/index.ts`; `backend/prisma/schema.prisma`; backend route/service files | Medium | Confirmed contract mismatch |
| SEC-06 | Dashboard sends `type`/`severity` report filters; backend list validation defines `incidentType` instead of `type` and has no `severity` filter field. | `dashboard/src/lib/api.ts`; `backend/src/validators/incident.validator.ts` | Medium | Confirmed contract mismatch; access-control impact not established |
| SEC-07 | No CORS middleware was found in the inspected Express app. This alone does not prove API exposure or insecurity; a proxy or hosting layer may apply a policy. | `backend/src/app.ts`; no deployment evidence inspected | Unverified | Application observation confirmed; deployed CORS/proxy policy unknown |
| SEC-08 | Database TLS, encryption at rest, network restriction, backup/recovery, secret manager, and least-privilege account are not established by inspected source. | `backend/src/db/client.ts`, `backend/src/config/env.ts`, `backend/prisma/schema.prisma`, migration; no deployment evidence inspected | Unverified | Production database configuration and deployment review required to determine actual risk |
| SEC-09 | Native pending-report JSON has no encryption in its storage implementation; Android fallback can use the system temp directory. | `mobile-app/lib/data/local/local_report_store.dart` | High | Confirmed source limitation |
| SEC-10 | Production Bluetooth transport and associated security controls are absent from inspected mobile wiring; gateway is mock-only. | `mobile-app/lib/services/bluetooth_gateway.dart`, `mobile-app/lib/main.dart` | Medium | Not implemented in inspected source |
| SEC-11 | FastAPI route has no authentication dependency and its configured host defaults to `0.0.0.0`; unauthenticated route use is a concern only if network-reachable by an untrusted caller. | `routing/app.py`, `routing/config.py`; backend client `backend/src/integrations/routing/httpRoutingClient.ts` | High, conditional on network reachability and deployment configuration | Source behavior confirmed; actual exposure boundary unverified |
| SEC-12 | Backend routing client accepts a configurable URL, does not enforce HTTPS, and does not attach service credentials. The default is local HTTP; impact depends on the configured destination and network path. | `backend/src/integrations/routing/httpRoutingClient.ts`, `backend/src/config/env.ts` | Medium, conditional on URL and deployment configuration | Source behavior confirmed; actual configured URL and transport protection unverified |
| SEC-13 | No comprehensive security audit event stream or security monitoring integration was found. | `backend/src/middleware/requestId.ts`, `backend/src/services/incident.service.ts`, `backend/src/db/client.ts` | Medium | Not found in inspected source |
| SEC-14 | Development/test configuration has a source-defined fallback JWT secret. Production configuration rejects that default and requires a configured secret of at least 32 characters; production secret storage and rotation are not established. | `backend/src/config/env.ts`, `backend/src/utils/token.ts` | Unverified | Development fallback confirmed; no evidence that production uses it |
| SEC-15 | API body-size limit is 1 MB and several route validators bound types/values, but no rate limiting was found. | `backend/src/app.ts`, `backend/src/validators/*.validator.ts` | Medium | Partial input controls; throttling not found |

No finding represents a claim that exploitation occurred. No penetration test or production configuration audit was performed.

## 14. Security recommendations and remediation priorities

These are recommendations, not implemented controls.

### Priority 0 — Before real emergency operations

- Replace user-ID-only token issuance with an approved identity-verification flow that verifies user-held credentials before issuing tokens. Review account provisioning and role assignment as part of that design.
- Prevent the dashboard's simulated session from being treated as authenticated access outside an explicitly isolated demo mode. Make authentication failure unmistakable to users.
- Define and implement the intended mobile authentication and token lifecycle before requiring protected workflows.
- Decide and enforce routing-service reachability and caller authentication at the service boundary; use authenticated and protected service communication appropriate to deployment.
- Verify and document the deployed CORS/proxy policy; CORS alone is not authentication. Require protected transport for client, backend, routing, and database connections where those connections cross trust boundaries.

### Priority 1 — Identity, data, and operations

- Define token expiry, revocation, refresh, logout, and key rotation behavior. Review the 24-hour token lifetime against operational needs.
- Align role names and authorization policy across backend and dashboard. Keep all security decisions enforced server-side.
- Review browser token storage against the dashboard threat model and reduce exposure to script compromise; use an appropriately protected session design.
- Establish least-privilege database credentials, secret distribution/rotation, backup and restore procedures, monitoring, and production access controls.
- Define mobile offline-data encryption, storage locations, retention/deletion, and error reporting; review temporary-directory fallback.
- Define security requirements before implementing real Bluetooth peer transfer, including identity, confidentiality, integrity, replay controls, acknowledgements, and limits.

### Priority 2 — Detection and assurance

- Add structured security audit events for authentication outcomes, authorization failures, sensitive administrative changes, and relevant data access, with redaction and retention rules.
- Add monitoring and alerting for authentication abuse, backend errors, database connectivity, and routing-service availability.
- Perform security-focused contract review of dashboard filters and roles, request validation, dependency configuration, and deployment controls before real use.
- Clearly label mock and stale data states in every operational interface and confirm that users can distinguish them from live server data.

### Privacy, communication, and demo handling guidance

The following guidance is carried forward from the root security checklist. It is recommended practice, not evidence that the controls are implemented:

- Request location permission only when needed, explain its purpose to the user, and distinguish current from last-known location. Restrict precise location history and private photos to authorized viewers; minimize collected metadata and define retention and deletion before production. OS permission handling alone does not establish an informed-consent policy.
- Keep API keys and other service secrets on the backend rather than in mobile code or public dashboard bundles. Review external-service terms, rate limits, and data freshness; preserve source and retrieval timestamps and plan for provider outages.
- Treat Bluetooth messages as untrusted. Before relying on peer communication, define message size/schema/version/expiry validation, deduplication, storage/retry/relay limits, and message integrity/authenticity. Never send backend secrets or execute received commands. Production Bluetooth security remains proposed because the inspected gateway is mock-only.
- For offline devices, store only necessary data, define sign-out and local-data behavior, and establish a retention/deletion policy. Platform secure storage for secrets is a recommendation; the inspected native JSON report store does not encrypt reports, and no secure-deletion behavior was established.
- For important changes, record actor, time, previous and new values, and reason where appropriate; restrict audit access and define handling for exposed credentials, unauthorized access, malicious reports, corrections/deletions, and compromised accounts or devices. The existing incident status history is not a comprehensive security audit trail (Section 12).

Before a demonstration, verify that source control contains no credentials or real personal data; protected operations rely on server-side permission checks; invalid input is rejected; precise location access is appropriately restricted; Bluetooth and offline/stale data are clearly identified as unverified or non-live; any implemented photo flow has access and size limits; errors do not reveal secrets; and demo accounts/sample data are explicitly labeled. These are checklist recommendations, not claims that each condition has been verified or that a photo upload implementation exists.

### Master SRS control delta — proposed, not implemented

The master SRS adds NFR-SEC-05 (credential proof, expiry/revocation), NFR-SEC-06 (evidence-upload protection), NFR-SEC-07 (abuse/resource/jurisdiction limits) and NFR-OBSERV-01 (privacy-safe correlation and failure signals). These are **requirements proposals**, not controls verified in the audited branches. OD-02, OD-14 and OD-17 determine identity, sensitive-data policy and operational targets. Existing source findings, especially user-ID token issuance and mock dashboard fallback, remain open until a selected integrated revision is tested. The root [Security and Privacy](../SECURITY_AND_PRIVACY.md) checklist retains policy ideas but is not implementation evidence.

## 15. Security maturity summary

| Area | Source-evidenced status | Remaining gap | Verification needed |
|---|---|---|---|
| Authentication | HS256 JWT verification, active-user lookup, route middleware | Token issue endpoint has no credential verification; no revocation/refresh; development secret fallback | Identity design, production secret/key lifecycle, deployed settings |
| Authorization | Four backend roles; route and service checks for selected operations | Optional/public reads and some operations; dashboard UI roles differ; authorization policy not comprehensive in source | Role contract and authorization review on deployed API |
| API validation | Zod validators, 1 MB JSON limit, structured error handling | No rate limiter found; not every route control establishes abuse resistance | Edge/API behavior, quotas, CORS and proxy controls |
| Database | MySQL/Prisma, constraints, unique idempotency key | TLS, encryption, least privilege, backups, network controls unverified | Production database configuration and recovery review |
| Mobile | Runtime location permission checks; API timeouts/errors; local report queue | No token acquisition flow, encrypted local store, proven HTTPS enforcement, or delivery guarantee | Platform builds, storage policy, auth and transport configuration |
| Dashboard | Bearer API client and live/mock indicators | localStorage token exposure is conditional on same-origin script execution; simulated fallback may be mistaken for live authentication; role/filter mismatches | Browser threat model, demo-mode policy, UI data labeling |
| Routing | Authenticated Express route, Pydantic validation, timeout/response checks | FastAPI route lacks auth; impact is conditional on network reachability; client does not enforce HTTPS or service credentials | Deployment network, configured URL, and service authentication controls |
| Offline | Individual retry and backend idempotency support | Native JSON is unencrypted; web persistence is in-memory; retention unclear | Device storage, retry policy, data lifecycle |
| Bluetooth | Mock gateway interface only | No production transport or BLE security | Future protocol and implementation review |
| Logging/auditing | Request IDs, incident status history, generic error responses | No comprehensive security audit or monitoring evidence; development query logging | Production logging, redaction, monitoring and retention |
| Deployment | Environment config includes production checks for database URL and JWT secret | TLS, CORS, network boundaries, secrets, backups, and operational hardening unknown | Deployment review and security assessment |

## 16. Open questions and owner confirmations

- What real user authentication method should be used before token issuance?
- Who owns user provisioning, role assignment, JWT signing, key rotation, revocation, and token lifecycle?
- What is the final mapping between backend and dashboard roles, including any volunteer or dispatcher capabilities?
- How will mobile users obtain and refresh tokens, and how will tokens be stored on each platform?
- Is dashboard demo mode allowed outside local development, and how must it be isolated and labeled?
- What CORS, reverse-proxy, and TLS configuration will production provide?
- Which database security controls will deployment provide for transport, encryption, credentials, access, backup, and recovery?
- What local offline data retention, deletion, and encryption policy is required?
- What security protocol and threat model must be met before production BLE transfer?
- How will the routing service be authenticated and restricted in deployment?
- What logging, monitoring, incident response, and security review are required before real emergency use?
- Which operational data is considered sensitive, and what are its retention and deletion requirements?

No owner or answer is assigned because none is established by the inspected source.

## 17. Related documentation

- [Project Overview](../project-overview/PROJECT_OVERVIEW.md)
- [Software Requirements Specification](../project-overview/SRS.md)
- [System Architecture](../architecture/SYSTEM_ARCHITECTURE.md)
- [Software Design Specification](../architecture/SDS.md)
- [Component Diagram](../architecture/COMPONENT_DIAGRAM.md)
- [Sequence Diagrams](../architecture/SEQUENCE_DIAGRAMS.md)
- [ER Diagram](../architecture/ER_DIAGRAM.md)
- [API Documentation](API_DOCUMENTATION.md)
- [Database Documentation](DATABASE_DOCUMENTATION.md)
- [Bluetooth Offline Documentation](BLUETOOTH_OFFLINE.md)
- [Routing and Reinforcement Learning](ROUTING_RL.md)

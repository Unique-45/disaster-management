# Software Design Specification (SDS)

## 1. Document Information

| Field | Value |
|---|---|
| Document title | Software Design Specification |
| Project | ResQ-Safe 360 Disaster Management System |
| Purpose | Describe source-evidenced software structure and distinguish it from target design. |
| Version/status | 1.0 — source-audited design specification; not runtime-verified |
| Scope | Mobile, backend, persistence, dashboard, routing, offline/sync, Bluetooth and planned AI/ML modules. |
| Evidence limitation | Implementations are distributed across audited feature branch snapshots. Source presence does not establish runtime behavior, tests, deployment, production readiness, or integration in one release. |

## 2. Introduction

### 2.1 Purpose

This SDS records the design evidenced in the audited ResQ-Safe 360 branches and identifies planned capabilities and unresolved design decisions. It is intended to guide implementation and integration without treating separate branch snapshots as a verified release.

### 2.2 Relationship to requirements and architecture

The [Software Requirements Specification](../project-overview/SRS.md) describes required system behavior. The [System Architecture](SYSTEM_ARCHITECTURE.md) records system boundaries, source evidence, data flows, and limitations. This document adds design detail for the modules and interfaces evidenced by source. Where code, requirements, and architecture differ, the discrepancy is recorded for resolution rather than silently reconciled.

### 2.3 Audience

The intended readers are project developers, module owners, reviewers, QA personnel preparing later integration verification, and academic assessors.

### 2.4 Design objectives and constraints

The design aims to support emergency reporting, authority review, responder coordination, alerts, route guidance, and operation under intermittent connectivity. It retains the audited technology baseline: Flutter/Dart; TypeScript, Node.js, and Express 5; Prisma with MySQL; Next.js 14, React 18, and TypeScript; and a separate Python/FastAPI service using NetworkX and A*.

The source is distributed across branches. Authentication credentials, some client/server contracts, deployment topology, and cross-branch compatibility remain unresolved. The design must not imply that a proposed feature is implemented or that emergency advice, routing, or offline delivery is guaranteed.

## 3. Software Design Overview

The system is organized as mobile and web clients communicating with an Express API. The backend owns application API behavior and accesses MySQL through Prisma. Route calculations are delegated by the backend to a separate FastAPI service. Disaster intelligence and four AI/ML modules are proposed capabilities without implementation evidence in the audited branches.

| Component | Responsibility and evidence status |
|---|---|
| Flutter mobile application | Citizen-facing reports and other app flows, repository abstractions, location access, HTTP client, and local report store are source-evidenced in `origin/feature/mobile-app`. Runtime behavior is unverified. |
| Express backend API | API routes, controllers, validation, services, authentication middleware, persistence access, and integrations are source-evidenced in `origin/feature/backend`. |
| Prisma and MySQL | Backend persistence schema and initial migration are present in the backend branch. Migration execution and database provisioning are unverified. |
| Next.js dashboard | Operator-facing pages and components, API client, Leaflet map, and mock fallback are source-evidenced in `origin/feature/dashboard`. Live operation is unverified. |
| Python routing service | Separate FastAPI service with Pydantic models, synthetic NetworkX graph, closure processing, and A* is source-evidenced in `origin/feature/routing-rl`. |
| Disaster intelligence and AI/ML | Target capabilities only; no implementation evidence for the four modules in the audited branches. |

Source-level connections between components are not proof of a working integrated deployment.

### 3.1 Design Traceability to SRS

The table maps SRS requirement groups to the relevant design sections. These mappings support design traceability only; the SRS requirements are proposed, implementation is not implied, and no verification was performed for this SDS.

| SRS Requirement Group | Related Software Component | SDS Section | Verification Status |
|---|---|---|---|
| FR-CIT-01–FR-CIT-13 | Mobile application, backend API, and database | 5–7, 13, 14 | Design mapped; implementation and requirement verification not established. |
| FR-RES-01–FR-RES-08 | Backend API and dashboard | 6, 8, 14 | Design mapped; role and workflow acceptance pending. |
| FR-ADM-01–FR-ADM-11 | Dashboard and backend API | 6, 8, 13, 14 | Design mapped; filter/role compatibility pending; not verified. |
| FR-OFF-01–FR-OFF-12 | Mobile local store and backend sync | 5, 10, 13, 15 | Partial source implementation; requirements not verified. |
| FR-BT-01–FR-BT-12 | Mobile Bluetooth gateway | 11 | Mock-only source; requirements not implemented or verified. |
| FR-INT-01–FR-INT-06 | Mobile, backend, dashboard, data/provider interfaces | 3, 6, 8, 13 | Source evidence varies by interface; no end-to-end verification. |
| FR-ROUTE-01–FR-ROUTE-08 | FastAPI routing service and backend routing client | 6, 9, 13 | Source-evidenced design; runtime and safety requirements not verified. |
| FR-AI-RL-01–FR-AI-RL-03 | Reinforcement Learning Module | 12.1, 12.5 | Planned/experimental; no implementation evidence or verification. |
| FR-AI-UDR-01–FR-AI-UDR-03 | User Data Analysis and Report Module | 12.2, 12.5 | Planned; no implementation evidence or verification. |
| FR-AI-RP-01–FR-AI-RP-03 | Rescue Prioritisation Module | 12.3, 12.5 | Planned; no implementation evidence or verification. |
| FR-AI-CORE-01–FR-AI-CORE-03 | Central AI Integration Module | 12.4, 12.5 | Planned; no implementation evidence or verification. |
| FR-REC-01–FR-REC-04 | Future relief and recovery workflows | 3, 16–18 | Planned/pending confirmation; no complete workflow established. |
| FR-INTG-01–FR-INTG-04 | Cross-module interfaces | 3, 4, 13, 15–18 | Design principles mapped; integrated behavior not verified. |
| NFR-SAFE-01–NFR-SAFE-03; NFR-DATA-01–NFR-DATA-02; NFR-USE-01–NFR-USE-02 | Mobile and dashboard presentation, reporting, routing | 4, 5, 8–10, 15 | Design goals mapped; acceptance criteria and verification pending. |
| NFR-SEC-01–NFR-SEC-03; NFR-PRIV-01–NFR-PRIV-03; NFR-AUD-01 | Client, backend, database, and operational controls | 4–8, 14–18 | Partially source-evidenced controls; policy and verification pending. |
| NFR-RES-01–NFR-RES-02; NFR-INTEROP-01; NFR-MAINT-01 | Offline flow and component interfaces | 4–6, 10, 13, 15, 18 | Partial source evidence; requirements not verified. |
| NFR-AI-01–NFR-AI-03 | Four separate AI/ML modules | 12 | Proposed; no module implementation or verification. |
| NFR-PERF-01; NFR-AVAIL-01 | Deployment and operations | 15–18 | Pending confirmation; no measured targets or verification. |
| FR-SOS-01–06; FR-LOC-01–04; FR-API-01–03 | Mobile, backend, dashboard and contract boundaries | 5–8, 13–15 | Proposed safety/compatibility requirements; B-01–B-03 and OD-02/03/15 pending. |
| FR-WAL-04–13; FR-PEN-01–04; FR-LB-01–02 | Proposed verification, ledger, appeals and optional recognition | 12, 13, 17–18 | Logical design only; no implemented ledger or approval. |
| NFR-SEC-04–07; NFR-PRIV-04; NFR-AUD-02; NFR-OBSERV-01 | Identity, least privilege, media, logs and monitoring | 14–18 | Proposed controls; source findings do not establish compliance. |
| NFR-AI-04–05; NFR-AVAIL-02; NFR-INTEROP-02 | AI governance, recovery and compatibility | 12, 13, 16–18 | Proposed; decision thresholds and runtime evidence pending. |

The master SRS §16 controls phase order: connected MVP in phases 1–2, offline/nearby phase 3, A* and intelligence phase 4, four AI workstreams phase 5, community/ledger phase 6, relief/recovery phase 7, and integration/release phase 8. This SDS is design traceability, not a release or implementation certificate. OD-01–18 remain open.

## 4. Architectural Design Principles

| Principle | Design application and current status |
|---|---|
| Modular architecture | Mobile repositories/controllers, backend routes/controllers/services, and the separate routing service are visible in source. Broader module boundaries remain subject to integration. |
| Separation of concerns | API routing, request validation, business services, persistence, and external clients are distinct backend layers. This structure is source-evidenced. |
| API-based communication | Mobile and dashboard use HTTP/JSON client code; Express calls the routing service over HTTP/JSON. Cross-branch runtime compatibility is not established. |
| Offline-first goals | Reports can be stored locally and retried individually. Durable cross-platform queuing and background synchronization are not established. |
| Data validation | Backend request schemas use Zod; routing request models use Pydantic. The schemas do not establish complete validation of every system boundary. |
| Security and access control | JWT verification and role middleware exist. The token issuance flow lacks visible password/credential verification and needs security review. |
| Reliability and graceful degradation | API error handling, local pending states, retries, routing errors, and dashboard mock fallback exist in source. They do not establish availability or delivery guarantees. |
| Human oversight | Verification, status changes, assignment, and future AI-supported decisions should remain subject to human authority. This is a design constraint, not a guarantee enforced throughout the product. |
| Traceability and auditability | Incident status history and request IDs are modeled and written by services. Operational audit completeness has not been established. |

## 5. Mobile Application Design

### 5.1 Composition and navigation

The Flutter entry point is `origin/feature/mobile-app:mobile-app/lib/main.dart`, which initializes Flutter, selects mock or remote repositories from configuration, and registers repositories, services, and controllers through Provider. `DisasterApp` is the app root in `lib/app.dart`. The source includes home, emergency reporting, my reports, incident details, nearby incidents, map, assistance, alerts, and profile feature/controller areas. Exact runtime navigation behavior has not been verified.

### 5.2 State, repository, and service boundaries

Feature controllers hold UI-facing state and depend on repository/service abstractions. The emergency repository has mock and remote implementations; corresponding alert, route, and assistance abstractions are also wired from the application entry point. This permits mock-backed and remote-backed compositions in source, but does not establish that both configurations work end to end.

`ApiClient` uses Flutter's `http` package, JSON request/response handling, optional bearer-token headers, timeouts, and application exception mapping. `LocationService` is selected as mock or device-backed according to app configuration. The photo service selected by the audited entry point is `MockPhotoService`; real photo upload is not established.

### 5.3 Local reporting and submission flow

`RemoteEmergencyRepository` builds a report payload with the client report ID/submission ID, incident type, description, coordinates, severity, and creation time, and includes optional location metadata and a photo reference where available. If offline, it marks the report pending and attempts local persistence. When online, it posts to the `/api/emergencies` alias and maps the backend acknowledgement into a locally stored server-acknowledged report. On request exceptions it marks the report pending and attempts local persistence; this state does not prove the write succeeded.

```mermaid
sequenceDiagram
    actor Citizen
    participant UI as Flutter feature controller
    participant Repo as Emergency repository
    participant Store as LocalReportStore
    participant API as Express API
    Citizen->>UI: Submit report
    UI->>Repo: createReport(report)
    alt Offline or request fails
        Repo->>Store: Save pending report
        Store-->>Repo: Local result
        Repo-->>UI: Pending/local state
    else Request succeeds
        Repo->>API: POST /api/emergencies
        API-->>Repo: Acknowledgement response
        Repo->>Store: Save server-acknowledged report
        Repo-->>UI: Acknowledged report
    end
```

Native local report storage is JSON file-based; web storage is in-memory. This is not evidence of durable storage on every platform. Individual pending reports can be retried through `retrySyncReport` and `syncPendingReports`; those methods call `createReport` again when online. The audited mobile flow retries reports individually and does not call the backend batch synchronization endpoint. Background synchronization is not established. Mobile login/token acquisition is also not established, although the HTTP client can attach a bearer token.

The API client maps HTTP 400 responses to validation exceptions, other non-2xx responses to server exceptions, and socket/client failures to network exceptions. The repository catches application exceptions and other exceptions in the online submission path and marks the report pending in either case; it does not reserve pending state only for transient network failures. The file store catches and ignores local read/write errors, so persistence is best-effort.

## 6. Backend Software Design

### 6.1 Application and layers

`origin/feature/backend:backend/src/server.ts` loads configuration, creates the Express app, and starts a listener. `app.ts` installs request ID and JSON parsing middleware, mounts API routers under `/api`, then registers not-found and centralized error handling.

| Layer | Responsibility |
|---|---|
| Routes | Map HTTP methods and paths to middleware and controller handlers. Authentication varies by route. |
| Controllers | Parse/validate request input, call services, and shape HTTP status and JSON responses. |
| Validators | Zod schemas validate request bodies, query parameters, and lifecycle inputs. |
| Services | Apply business rules, coordinate persistence and integrations, and raise application errors. |
| Middleware | Request IDs, optional/required authentication, role authorization, and error handling. |
| Database client | Provides Prisma Client access to configured MySQL. |
| Integrations | HTTP clients/adapters for routing and weather provider interfaces. Live provider use is unverified. |

### 6.2 Source-evidenced capabilities

The backend branch contains route/service modules for authentication, incidents/reports, road closures, rescue teams and assignments, assistance offers, weather alerts, synchronization, and routing. Route registration establishes available handlers, not successful runtime operation. In the incident router, create/list/read operations use optional authentication while status updates and history require authentication. `POST /api/routes` and its `/api/route` alias require authentication. Rescue-team listing has no authentication middleware in its route; team and assignment creation, including nested report/incident assignment creation, requires authentication plus ADMIN or OPERATOR. Assignment listing/detail uses optional authentication, while assignment status updates require authentication. These are route-level findings and do not establish a complete global permission policy.

Incident creation validates input, uses `clientSubmissionId` for idempotency, and creates the incident and initial status-history row in a transaction. Status changes validate a transition map and write history transactionally. On incident status updates, CITIZEN callers are blocked; RESPONDER callers may request only `IN_PROGRESS` or `RESOLVED` targets, subject to the transition map; reopening a `RESOLVED` incident to `UNDER_REVIEW` is limited to ADMIN. The route requires authentication for status updates; the service does not add a general OPERATOR-only or ADMIN-only rule for other status transitions. Rescue-team and assignment creation routes specifically require ADMIN or OPERATOR. These permissions are endpoint/service-specific, not a complete global role matrix.

The synchronization routes include authenticated batch endpoints, but mobile currently retries individual reports. Road closure, assistance, weather, and assignment operations are represented by their own route/service modules. Routing requests are delegated to the separate Python service. The routing/weather integrations and sync routes are not evidence of live external services or a completed cross-branch integration.

## 7. Database Design

The Prisma schema at `origin/feature/backend:backend/prisma/schema.prisma` configures Prisma Client for MySQL. It defines `User`, `IncidentReport`, `IncidentStatusHistory`, `RoadClosure`, `AssistanceOffer`, `RescueTeam`, `RescueAssignment`, and `WeatherAlert`, along with role, incident, severity, verification, road, assistance, assignment, and alert enums.

### 7.1 Verified relationships and constraints

- `IncidentReport.reporterId` optionally references `User`; deletion sets the reference to null. `clientSubmissionId` is unique and supports idempotent report submission. The report has related status-history, assistance-offer, and rescue-assignment collections.
- `IncidentStatusHistory.incidentId` references an incident and cascades on incident deletion. `changedByUserId` optionally references a user and is set null on user deletion.
- `RoadClosure.reportedByUserId` optionally references a user and is set null on user deletion.
- `AssistanceOffer.incidentId` references an incident and `offeredByUserId` references a user; both cascade on deletion.
- `RescueAssignment.incidentId` references an incident and `rescueTeamId` references a rescue team; both cascade on deletion. `assignedByUserId` optionally references a user and is set null on user deletion.
- `RescueTeam.name` is unique. `WeatherAlert` has a compound unique constraint on `(source, sourceAlertId)`.
- The schema declares indexes for selected status, type, severity, time, coordinate, and foreign-key fields. See the schema for exact definitions.

Each model's primary ID is a string with `@default(uuid())` in the Prisma schema. The initial SQL migration declares these columns as primary keys without SQL-side UUID default expressions; the UUID default is declared at the Prisma layer. `origin/feature/backend:backend/prisma/migrations/0_init/migration.sql` provides an initial migration. Whether it has been applied to any database is unverified; no migration was run for this specification.

## 8. Dashboard Software Design

The dashboard source uses Next.js 14, React 18, and TypeScript. Pages/components provide incident views and details, map display through Leaflet, and views for alerts, road conditions, rescue teams, and assignments. The API client handles HTTP calls and stores dashboard token/session values in browser `localStorage`. The client can return mock data after a failed or unavailable live request, so a populated interface does not prove that live API data was received.

Known compatibility issues remain unresolved:

- Dashboard incident filters send `type` and `severity`; the backend query validator accepts `incidentType`, `status`, `since`, `limit`, and `cursor`.
- Dashboard role types include `VOLUNTEER` and `DISPATCHER`; backend Prisma roles are `CITIZEN`, `RESPONDER`, `OPERATOR`, and `ADMIN`.
- CORS or same-origin proxy configuration is not established in the inspected backend app.

These discrepancies require an agreed contract and role mapping; this SDS does not silently translate them.

## 9. Routing Service Design

The routing service is a separate Python/FastAPI application with Pydantic request and response models. The current source builds a deterministic synthetic New Delhi road graph using NetworkX. Its verified processing order is:

1. Snap start and destination coordinates to nearest graph nodes.
2. Identify blocked edges from supplied closure information.
3. Pass the excluded-edge set to A*.
4. Search while skipping excluded or otherwise closed edges.

The A* implementation supports distance and travel-time cost objectives and returns a route or no-path result. The API includes route status, coordinate geometry, distance, estimated duration, timestamp, and warnings. Closure handling produces warnings and can exclude edges based on closure proximity or matching closure metadata. The backend routing service conditionally loads requested closure IDs and forwards the route payload; its HTTP client validates required response fields and coordinate tuple shape.

No live road-network provider or live traffic feed is established. The synthetic graph does not represent verified current road conditions. A* is a search algorithm, not reinforcement learning, and generated routes are not a guarantee of physical safety.

## 10. Offline and Synchronization Design

The mobile repository classifies local reports as pending/local-only/retry-required and as server-acknowledged after a successful response. It uses a client submission ID, allowing backend duplicate detection and idempotent acknowledgement. Native persistence is JSON file-based; web persistence is only in-memory. Individual retries call report creation again. The backend's batch synchronization routes are separate and are not currently called by the audited mobile sync flow.

The design distinguishes the following states without assuming every state has a dedicated UI indicator:

| State | Meaning in the audited flow |
|---|---|
| Locally saved | Report data has been written to the configured local store, if available. |
| Pending synchronization | A report was queued locally because the app was offline or a request failed. |
| Submitted | The client sent an HTTP request; this alone is not acknowledgement. |
| Server acknowledged | A successful response was processed and the report saved locally with server state. |

Persistent web storage, background retry, conflict resolution, retry/backoff reliability, and reconciliation with batch sync remain unresolved. Local save or peer receipt must not be represented as server receipt.

## 11. Bluetooth Communication Design

The audited Flutter `BluetoothGateway` interface and `MockBluetoothGateway` simulate availability, discovery, state changes, sending, and received-message events. The selected application composition does not establish wiring of this gateway to the report repositories. There is no evidence of production Bluetooth transport or real-device communication.

Future store-and-forward behavior is a design proposal, not implemented behavior. A protocol specification would need to define device discovery, message format and identifiers, deduplication, expiry, delivery acknowledgements, replay protection, hop limits, authorization, encryption, and platform support. Peer delivery would remain distinct from backend receipt and authority review.

## 12. AI and Machine Learning Design

No implementation evidence for the four modules below was found in the audited branches. All descriptions in this section are designed/planned, not current capabilities.

### 12.1 Reinforcement Learning Module

The documented direction is a rescue-allocation simulation. A proposed state could represent incidents, available teams, capabilities, locations, and resource constraints; actions could represent candidate allocations. A reward concept could balance response time, coverage, urgency, and resource use while respecting hard safety constraints. PPO is a proposed algorithm only. Evaluation should compare against transparent baselines and report appropriate allocation, latency, constraint-violation, and robustness metrics. No RL environment, trained policy, or RL implementation was found. A* routing is separate from this module.

### 12.2 User Data Analysis and Report Module

The proposed responsibility is to process submitted information, potentially classify reports, identify possible duplicates or information gaps, and produce structured summaries. Inputs, output schema, validation, human review, and evaluation criteria require confirmation. No dedicated implementation was found in the audited branches.

### 12.3 Rescue Prioritisation Module

The proposed responsibility is to support human urgency assessment using incident age, reported severity, available evidence, resource requirements, and rescue-team capability and availability. It must not autonomously dispatch or override authorities. No dedicated AI prioritisation implementation was found.

### 12.4 Central AI Integration Module

The proposed responsibility is to coordinate defined interfaces between the separate AI/ML modules, route results to appropriate application services, handle module errors, and maintain traceability. No orchestration architecture, model registry, or API is established or approved; none is specified here. No dedicated implementation was found.

### 12.5 AI Module Separation

| Module | Responsibility | Inputs (proposed) | Outputs (proposed) | Dependencies | Status and pending decisions |
|---|---|---|---|---|---|
| Reinforcement Learning | Simulated rescue-allocation policy research | Simulation state and constraints | Candidate allocation/action | Defined environment, baseline, evaluation data | Not implemented. Confirm state, action, reward, safety limits, PPO suitability, and evaluation. |
| User Data Analysis and Report | Analyze submissions and prepare structured reports | User reports and approved reference data | Classification, gap indicators, summary | Data policy, labels, report schema, human review | Not implemented. Confirm scope, input governance, outputs, and accuracy criteria. |
| Rescue Prioritisation | Support urgency ordering for human decision-makers | Incident age, severity/evidence, resource and team information | Priority support with rationale | Trusted data, policy, operator review | Not implemented. Confirm criteria, explanations, override, and evaluation. |
| Central AI Integration | Coordinate module interfaces and trace outcomes | Versioned module inputs/results and errors | Routed results and trace records | Separately specified modules and approved interfaces | Not implemented. Ownership, interfaces, error handling, and trace policy are pending; no orchestration design is approved. |

The four modules remain separate concepts. No API, model integration, or runtime connection among them was evidenced.

## 13. API and Inter-Service Communication Design

Mobile and dashboard clients use HTTP/JSON code to communicate with Express endpoints. The mobile API client can attach a `Bearer` token when one has been provided; mobile token acquisition is not established. Express applies route-level optional or required authentication and validates inputs. The backend routing client sends JSON to the separate FastAPI service and validates essential response fields. These are source-level interfaces, not verified runtime integration.

The incident controller returns a response envelope with `success`, `data`, and `requestId`. The report-creation service result inside `data` includes `reportId`, `incident_id`, `status`, `receivedAt`, and `duplicate`. The controller returns HTTP 201 for a new report and HTTP 200 for a duplicate. This describes the inspected backend snapshot; client/server contract compatibility across branches has not been tested. This SDS does not define complete schemas for unrelated endpoints.

## 14. Authentication and Security Design

The backend source signs and verifies JWTs using HS256 and provides optional authentication, required authentication, and role authorization middleware. Selected routes require authentication; others use optional authentication or have no authentication middleware. Zod request validation and Prisma-backed service access provide application and database boundaries. These controls are source-evidenced, not a completed security audit.

The inspected `/auth/token` controller validates a submitted user ID, loads an active database user, and issues a token. Password or other credential verification was not visible in that controller; this is an unresolved security concern and must not be treated as production-ready authentication. Mobile bearer-token support exists, but token acquisition is pending confirmation. The dashboard stores its token and session in `localStorage`. Production token lifecycle, credential verification, TLS, CORS/proxy, secret management, encryption, retention, and threat review require confirmation.

## 15. Error Handling and Reliability

Source-evidenced handling includes Zod validation errors, authentication/authorization errors, centralized backend error formatting, mobile HTTP/network/timeout exceptions, local pending fallback, duplicate submission responses, routing timeout/unavailable/malformed-response translation, and explicit no-route results. The dashboard API client can use mock fallback data after failed live requests.

These mechanisms do not establish service availability, successful delivery, durable queues, background retries, recovery objectives, or safe routing. Proposed reliability work includes integration-level verification, clear differentiation of live and mock data, operational monitoring, retry policy and reconciliation, and documented recovery behavior. Such work remains pending; no tests were run for this SDS.

## 16. Deployment Design Constraints

The backend and routing service are separate services in source. MySQL is the configured backend database. Mobile and dashboard clients contain HTTP communication with the backend. Development configuration and environment-variable handling are present in source.

Production topology, hosting, DNS, TLS, secrets management, network boundaries, database provisioning and migration execution, monitoring, backup/recovery, and scaling remain pending confirmation. No deployment or production readiness is asserted.

## 17. Design Limitations

- Bluetooth has a mock gateway only; no production transport or demonstrated app wiring exists.
- No implementation evidence exists for RL, User Data Analysis and Report, Rescue Prioritisation, or Central AI Integration.
- Routing uses a synthetic New Delhi graph; live road data and live traffic are not established.
- Offline behavior is partial: web storage is in-memory, background synchronization is unestablished, and mobile retries individual reports rather than using the backend batch endpoint.
- Dashboard filter names and role types differ from backend contracts; CORS/proxy behavior is pending.
- Mobile token acquisition is not established; backend token issuance lacks visible credential verification.
- Source components span separate branches and revisions. Runtime, integration, deployment, and test verification are absent from this specification.

## 18. Pending Design Decisions

- Select the canonical integration branch and revisions for each component.
- Define secure credential verification, mobile login, and token lifecycle.
- Reconcile dashboard filter names and role mappings with backend contracts.
- Confirm CORS or same-origin proxy configuration.
- Define offline persistence, retry/backoff, background behavior, conflict resolution, and batch versus individual synchronization.
- Select and validate a routing data source; define how current road and traffic information is obtained.
- Specify Bluetooth protocol, platform support, security, acknowledgement, expiry, deduplication, and hop limits.
- Assign owners and approve separate specifications, data requirements, interfaces, and evaluation criteria for all four AI/ML modules.
- Define production deployment, security operations, monitoring, backups, and recovery.

## 19. References

- [Project overview](../project-overview/PROJECT_OVERVIEW.md)
- [Software Requirements Specification](../project-overview/SRS.md)
- [Project scope](../project-overview/PROJECT_SCOPE.md)
- [System Architecture](SYSTEM_ARCHITECTURE.md)
- [Component Diagram](COMPONENT_DIAGRAM.md)
- [Sequence Diagrams](SEQUENCE_DIAGRAMS.md)
- [Entity-Relationship Diagram](ER_DIAGRAM.md)
- [API documentation](../technical/API_DOCUMENTATION.md)
- [Database documentation](../technical/DATABASE_DOCUMENTATION.md)
- [Security documentation](../technical/SECURITY.md)
- [Bluetooth and offline documentation](../technical/BLUETOOTH_OFFLINE.md)
- [Routing and RL documentation](../technical/ROUTING_RL.md)

These references are relative to this document. A listed document may be incomplete; its presence does not mean its contract is finalized.

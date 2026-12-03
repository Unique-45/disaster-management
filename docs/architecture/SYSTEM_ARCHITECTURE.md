# ResQ-Safe 360 — System Architecture

- **Document status:** As-built findings and intended architecture, based on the audited feature branches.
- **Branch context:** historical source audit on `feature/documentation`. The current Phase 1 source baseline is documented in the [readiness audit](../project-overview/PHASE_1_READINESS_AUDIT.md).
- **Audience:** Project team, module owners, reviewers, and academic assessors

> **Scope and evidence:** “As-built” means source exists in an audited branch; it does not establish runtime operation, test verification, deployment, or integration into one release. The audit did not run tests or services. The remote trees for origin/feature/integration and origin/feature/dashboard-integration contain only a root README.

## 1. Document Purpose

This document describes the architecture evidenced in the ResQ-Safe 360 repository audit and the intended architecture for the complete Disaster Management System. It records component responsibilities, interfaces, data flows, trust boundaries, limitations, and decisions requiring confirmation. It distinguishes implementation evidence from documentation claims and planned capabilities.

## 2. Project Architecture Overview

ResQ-Safe 360 intends to support citizen emergency reporting, authority situational awareness, responder coordination, alerts and disaster intelligence, offline operation, Bluetooth communication, and route guidance. The audited source contains a Flutter/Dart mobile application; a Node.js/TypeScript Express backend with Prisma/MySQL; a Next.js/React dashboard with Leaflet; and a separate Python/FastAPI routing service using NetworkX and A*.

At the time of the historical architecture audit, these components were distributed across feature branches. Backend and dashboard branches contain overlapping source at different revisions; routing is in its own branch. The integration branches do not contain the assembled source. Bluetooth is represented by a mobile mock gateway only. No implementation evidence was found for the AI/ML workstreams described in Section 16.

## 3. Architecture Design Principles

- Separate local save, attempted transmission, peer receipt, server acknowledgement, authority verification, and response completion.
- Treat client input and external feeds as untrusted until validated; enforce authorization in backend services.
- Preserve provenance, timestamps, freshness, and uncertainty for incident and hazard information.
- Keep human authority over incident verification, rescue assignment, and any future AI-supported action.
- Keep hard routing safety constraints independent from any learned reward or policy.
- Make network, provider, stale-data, no-route, and persistence failures visible without implying successful delivery or guaranteed safety.
- Stabilize and version API, role, status, and data contracts across module branches before declaring integration.

These are architecture principles, not claims that all are fully implemented.

## 4. Current As-Built Architecture

| Component | Source evidence | Evidence establishes | Still unknown |
|---|---|---|---|
| Mobile | `origin/feature/mobile-app:mobile-app/lib/main.dart`; `origin/feature/mobile-app:mobile-app/lib/data/remote/api_client.dart`; `origin/feature/mobile-app:mobile-app/lib/data/remote/remote_emergency_repository.dart`; `origin/feature/mobile-app:mobile-app/lib/data/local/local_report_store.dart` | Flutter app composition, HTTP client, remote repositories, and local report store exist. | Runtime behavior, production configuration, account/token acquisition, deployment. |
| Backend | `origin/feature/backend:backend/src/server.ts`; `origin/feature/backend:backend/src/app.ts`; `origin/feature/backend:backend/src/routes/`; `origin/feature/backend:backend/src/controllers/`; `origin/feature/backend:backend/src/services/` | Express app, API modules, middleware, controllers, and services exist. | Running service, production topology, integration outside audited refs. |
| Persistence | `origin/feature/backend:backend/prisma/schema.prisma`; `origin/feature/backend:backend/prisma/migrations/0_init/migration.sql`; `origin/feature/backend:backend/src/db/client.ts` | Prisma Client configured for MySQL; schema and initial migration exist. | Whether migration is applied, backups, retention, encryption, operational deployment. |
| Dashboard | `origin/feature/dashboard:dashboard/src/app/page.tsx`; `origin/feature/dashboard:dashboard/src/lib/api.ts`; `origin/feature/dashboard:dashboard/src/components/MapComponent.tsx`; `origin/feature/dashboard:dashboard/package.json` | Next.js/React UI, Leaflet component, API client, and mock fallback exist. | Successful API runtime, CORS/proxy, deployment and operational use. |
| Routing | `origin/feature/routing-rl:routing/app.py`; `origin/feature/routing-rl:routing/models.py`; `origin/feature/routing-rl:routing/astar.py`; `origin/feature/routing-rl:routing/closure_manager.py`; `origin/feature/routing-rl:routing/graph.py` | FastAPI handlers, A* code, closure policy code, synthetic graph exist. | Runtime, real road data, coverage, safety validation. |
| Weather | `origin/feature/backend:backend/src/integrations/weather/httpWeatherProvider.ts`; `origin/feature/backend:backend/src/services/weather.service.ts`; `origin/feature/backend:backend/src/config/env.ts` | HTTP provider adapter and backend weather service/configuration exist. | Live provider use, authorization, regional suitability, data freshness in operation. |
| Bluetooth | `origin/feature/mobile-app:mobile-app/lib/services/bluetooth_gateway.dart` | BluetoothGateway interface and MockBluetoothGateway simulation exist; source search found no app composition/use site connecting this gateway to the repositories. | No native transport, peer protocol, or real-device communication was found. |

Source-level interfaces exist between mobile/dashboard and backend endpoints, and between backend and routing service. They are not runtime/test verification. The two integration branches are README-only in the audited trees.

## 5. Intended Target Architecture

The intended target retains the source-evidenced baseline: Flutter/Dart mobile, Node.js/TypeScript/Express backend, Prisma/MySQL persistence, two separate Next.js/React dashboards, and a separate Python/FastAPI routing service. FastAPI is a separate routing service, not a replacement for Express. React is used by Next.js, not a competing dashboard choice. PostgreSQL/PostGIS is not the database implementation evidenced by this audit.

The complete target additionally includes durable offline workflows, Bluetooth store-and-forward, disaster intelligence, cascading-risk relationships, and the four primary models. Express orchestration, optional user-data reporting and A* are supporting capabilities. See the [Task 18 architecture](FOUR_MODEL_AI_ARCHITECTURE.md) for the current scope and implementation boundaries. Concrete interface schemas, deployment, provider selection and detailed data-access controls remain open under the approved SRS policy.

## 6. System Context and External Actors

| Actor/system | Intended interaction | Current status |
|---|---|---|
| Citizen | Submit incident/SOS reports, provide location/evidence when permitted, receive information, request/offer assistance. | Mobile UI and report flow exist; exact SOS/account behavior is unverified. |
| Authority/operator | Review incidents, update permitted status, view history, coordinate assignments. | Backend and dashboard source includes related operations; production role policy is pending. |
| Responder/rescue team | Receive assignments and provide field progress. | Backend assignment records/APIs exist; standalone responder app is not established. |
| Weather/alert provider | Supply alerts through a backend adapter. | Adapter exists; live provider and authorization are unverified. |
| Map/road data provider | Supply map display or routable road data. | Leaflet is present; routing uses synthetic graph; no live road provider found. |
| Nearby mobile devices | Exchange emergency messages over Bluetooth. | Mock gateway only. |
| AI/ML services | Analyze reports, support prioritization or research. | Planned; no module implementation found. |
| Official emergency services | Potential external stakeholder. | No dispatch integration established; the platform does not replace official services. |

## 7. High-Level Architecture Diagram

### 7.1 System context

~~~mermaid
flowchart TB
    Citizen[Citizen]
    Authority[Authority or operator]
    Responder[Responder or rescue team]
    Weather[Weather or alert provider]
    MapData[Map and road data providers]
    Emergency[Official emergency services]
    System[ResQ-Safe 360]
    Citizen -->|Report, location, assistance request| System
    System -->|Status and alerts when available| Citizen
    Authority -->|Review, verification, coordination| System
    System -->|Incident and response information| Authority
    Responder -.->|Field updates intended| System
    System -.->|Assignment information intended| Responder
    Weather -.->|Adapter exists; live use pending| System
    MapData -.->|Provider contract pending| System
    System -.->|No integration evidenced| Emergency
~~~

### 7.2 Diagram legend

| Notation | Meaning |
|---|---|
| Solid connector | Source-level connection found; not runtime/test verification. |
| Dashed connector | Mock, proposed, partial, or pending connection. |
| Mock component | Simulation only; not a production transport. |
| Pending confirmation | Owner, provider, protocol, or contract is not established. |

### 7.3 Current source-evidenced architecture

This diagram combines source evidence from separate audited branches. It does not assert one deployed or integration-branch system.

~~~mermaid
flowchart LR
    subgraph Mobile[Mobile — Flutter and Dart]
        UI[Citizen screens and controllers]
        Repo[Remote repositories and API client]
        Local[JSON file store on native; in-memory store on web]
        BTMock[MockBluetoothGateway class; not wired]
        UI --> Repo
        Repo --> Local
    end
    subgraph Backend[Backend — Node.js, TypeScript, Express 5]
        Routes[Routes, controllers, validators and services]
        Auth[JWT middleware and role checks]
        WeatherAdapter[HTTP weather adapter]
        RouteClient[HTTP routing client]
        Routes -->|selected protected routes only| Auth
        Routes --> WeatherAdapter
        Routes --> RouteClient
    end
    subgraph Persistence[Persistence]
        Prisma[Prisma Client]
        MySQL[(MySQL)]
        Prisma --> MySQL
    end
    subgraph Dashboard[Dashboard — Next.js 14, React 18]
        DashUI[Dashboard pages and components]
        Leaflet[Leaflet map component]
        DashAPI[Browser fetch client with mock fallback]
        DashUI --> Leaflet
        DashUI --> DashAPI
    end
    subgraph Routing[Routing — Python and FastAPI]
        API[POST /routes]
        AStar[NetworkX and A*]
        Graph[Synthetic New Delhi graph]
        API --> AStar
        AStar --> Graph
    end
    WeatherProvider[External weather endpoint; live use unverified]
    Repo -->|HTTP JSON source connection| Routes
    DashAPI -->|HTTP JSON source connection| Routes
    Routes --> Prisma
    RouteClient -->|HTTP source connection| API
    WeatherAdapter -.->|Live provider use pending| WeatherProvider
~~~

The mobile/dashboard-to-backend and backend-to-routing links are evidenced in source across branch snapshots. Weather adapter code exists but live integration is unverified. Bluetooth is mock-only. AI/ML is omitted from this as-built view because no implementation was found.

### 7.4 Intended target architecture

~~~mermaid
flowchart LR
    subgraph Clients[Client applications]
        CitizenApp[Citizen mobile app]
        ResponderApp[Next.js Rescue Team Dashboard]
        AdminUI[Next.js Admin Dashboard for Admins and Operators]
    end
    subgraph Comms[Offline communication — proposed]
        Bluetooth[BLE, Wi-Fi, Wi-Fi Direct and vehicle gateway relay]
        LocalQueue[Durable local queue and sync state]
    end
    subgraph Core[Backend boundary]
        API[Backend API and business logic]
        Intelligence[Disaster intelligence and provenance]
        AIHub[Central AI integration proposed]
    end
    subgraph AI[Separate AI/ML modules — proposed]
        RL[Reinforcement Learning]
        Analysis[User Data Analysis and Report]
        Priority[Rescue Team Matching and Priority]
        Validation[Report Validation]
    end
    DB[(MySQL via Prisma; current baseline)]
    Routing[Routing service; A* baseline, data source pending]
    External[Approved weather/map feeds; pending]
    CitizenApp --> API
    AdminUI --> API
    ResponderApp --> API
    CitizenApp <--> LocalQueue
    CitizenApp -.-> Bluetooth
    Bluetooth -.-> LocalQueue
    LocalQueue -.->|Retry/synchronise when available| API
    API --> DB
    API --> Routing
    API -.-> External
    API -.-> Intelligence
    Intelligence -.-> AIHub
    AIHub -.-> Analysis
    AIHub -.-> Priority
    AIHub -.-> Validation
~~~

All dashed target connections are proposed and require approved interfaces, security rules, and implementation. This diagram is intentionally separate from the current architecture.

## 8. Mobile Application Architecture

On `origin/feature/mobile-app`, screens/controllers are organized under `mobile-app/lib/features/`, shared configuration, errors, theme and widgets under `mobile-app/lib/core/`, and domain models under `mobile-app/lib/models/`. Feature folders include home, emergency reporting, reports, incident details, nearby incidents, map, alerts, assistance, settings, and a later profile/reward UI. `origin/feature/mobile-app:mobile-app/lib/main.dart` composes repositories/services with Provider and selects mock or remote implementations.

`ReportEmergencyController` in `origin/feature/mobile-app:mobile-app/lib/features/report_emergency/report_emergency_controller.dart` collects incident details, calls location/photo/speech services, creates a report, and delegates persistence/submission to `EmergencyRepository`. `origin/feature/mobile-app:mobile-app/lib/data/remote/api_client.dart` uses Dart `http` for JSON calls, optional bearer authorization, timeout and error handling. `origin/feature/mobile-app:mobile-app/lib/services/location_service.dart` includes `DeviceLocationService` using `geolocator` for permission, current and last-known location. The selected photo service in `origin/feature/mobile-app:mobile-app/lib/main.dart` is mocked; real upload is not established. No push-notification integration was found in the inspected dependencies/source.

The mobile client supports bearer-token injection, but token acquisition or a complete registration/login path is not established. Account flow and user identity require confirmation.

## 9. Backend Architecture

### 9.1 Layering

`origin/feature/backend:backend/src/app.ts` creates the Express app, installs request-ID and JSON middleware, registers routers under `/api`, then not-found/error middleware. `origin/feature/backend:backend/src/server.ts` loads configuration and starts the app. Route handlers invoke controllers; controllers validate/translate requests and call services; services use Prisma or integration adapters. The project uses Node.js, TypeScript, Express 5, Zod, JWT, dotenv, and Prisma as listed in `origin/feature/backend:backend/package.json`.

### 9.2 Source-evidenced API surface

`origin/feature/backend:backend/src/app.ts` mounts each router under `/api`.

| Capability | Source routes/methods | Access evidence |
|---|---|---|
| Health | `GET /api/health` — `origin/feature/backend:backend/src/routes/health.routes.ts` | Health router registered. |
| Authentication | `POST /api/auth/token`, `GET /api/auth/me` — `origin/feature/backend:backend/src/routes/auth.routes.ts` | Token issue; `/auth/me` requires authentication. |
| Reports | `POST/GET /api/reports`, `GET /api/reports/:id`, `PATCH /api/reports/:id/status`, `GET /api/reports/:id/history` — `origin/feature/backend:backend/src/routes/incidents.routes.ts` | Create/list/read use optional auth; status/history require auth. Service applies transition/role rules. |
| Incidents alias | Same methods at `/api/incidents`, `/api/incidents/:id`, `/api/incidents/:id/status`, `/api/incidents/:id/history` — same incidents router | These are explicitly registered aliases to report controller methods. |
| Emergencies alias | Same methods at `/api/emergencies`, `/api/emergencies/:id`, `/api/emergencies/:id/status`, `/api/emergencies/:id/history` — same incidents router | These are explicitly registered mobile compatibility aliases. |
| Road closures | `POST/GET /api/road-closures`, `GET /api/road-closures/:id`, `PATCH /api/road-closures/:id/status`; aliases `POST/GET /api/road-conditions`, `GET /api/road-conditions/:id`, `PATCH /api/road-conditions/:id/status` — `origin/feature/backend:backend/src/routes/roadClosure.routes.ts` | Authentication varies by route; status update requires authentication. |
| Rescue teams | `GET/POST /api/rescue-teams` — `origin/feature/backend:backend/src/routes/rescueAssignment.routes.ts` | Team listing is public in route registration; creation requires auth and ADMIN/OPERATOR role. |
| Rescue assignments | `POST/GET /api/rescue-assignments`, `GET /api/rescue-assignments/:id`, `PATCH /api/rescue-assignments/:id/status`; nested `POST/GET /api/reports/:id/assignments` and `/api/incidents/:id/assignments` — `origin/feature/backend:backend/src/routes/rescueAssignment.routes.ts` | Creation requires auth and ADMIN/OPERATOR; status update requires auth. |
| Assistance offers | `/api/assistance-offers` and nested report/incident/emergency assistance routes — `origin/feature/backend:backend/src/routes/assistance.routes.ts` | Create/status operations require authentication; read routes use optional auth. |
| Weather alerts | `GET /api/weather/alerts`; `GET /api/weather-alerts` alias — `origin/feature/backend:backend/src/routes/weather.routes.ts` | Read routes are registered without auth middleware. |
| Synchronization | `POST /api/sync/reports`; `POST /api/reports/sync` and `POST /api/sync` aliases — `origin/feature/backend:backend/src/routes/sync.routes.ts` | All registered routes require authentication. |
| Routing | `POST /api/routes`; `POST /api/route` alias — `origin/feature/backend:backend/src/routes/routing.routes.ts` | Both registered routes require authentication. |

Exact contracts should be taken from the active route, controller, validator, and service revision—not inferred from proposals. Cross-branch API consistency is not established.

### 9.3 Validation, status and errors

Zod schemas in `origin/feature/backend:backend/src/validators/` validate report, query, lifecycle, closure, assistance, assignment, sync, and route inputs. `origin/feature/backend:backend/src/services/incident.service.ts` uses a client submission ID for idempotency and a transaction for the report plus initial status-history record. Status changes use explicit allowed transitions and create history. Request IDs are added to responses by controllers and recorded in history when supplied. `origin/feature/backend:backend/src/middleware/errorHandler.ts` centralizes error formatting.

These patterns are visible in source; they were not executed or tested in this documentation task.

## 10. Database Architecture

`origin/feature/backend:backend/prisma/schema.prisma` configures Prisma Client for MySQL. Models include `User`, `IncidentReport`, `IncidentStatusHistory`, `RoadClosure`, `AssistanceOffer`, `RescueTeam`, `RescueAssignment`, and `WeatherAlert`, with enums for roles, incident/severity/status, verification, road condition, assistance, team, assignment, and weather-alert state. Relations connect reporters, status actors, incidents, offers, teams, and assignments. The initial migration is `origin/feature/backend:backend/prisma/migrations/0_init/migration.sql`.

The audit confirms MySQL/Prisma in source; it does not establish that the migration ran or a deployed database exists. PostgreSQL/PostGIS is not the observed baseline. Backups, retention, encryption at rest, recovery, production access, and database operations remain pending confirmation.

## 11. Dashboard Architecture

The target has exactly two operational Next.js/React/TypeScript dashboards. The Admin Dashboard serves Admins and restricted Operators. The Rescue Team Dashboard serves Admin-provisioned responders and limits records and actions to their authorized assignments. Both use Express for role, jurisdiction and resource authorization. Citizen workflows remain in Flutter. The inspected source below describes one dashboard; the dedicated Rescue Team Dashboard is target scope. See [SRS dashboard boundaries](../project-overview/SRS.md#103-operational-dashboard-boundaries).

The dashboard is Next.js 14, React 18, TypeScript, and Leaflet (`origin/feature/dashboard:dashboard/package.json`, `origin/feature/dashboard:dashboard/src/components/MapComponent.tsx`). `origin/feature/dashboard:dashboard/src/app/page.tsx` composes operational views; `origin/feature/dashboard:dashboard/src/lib/api.ts` uses browser `fetch`, maps responses to dashboard types, stores session/token data in `localStorage`, and falls back to mock data on request failure. The dashboard calls backend endpoints; it does not access Prisma/MySQL directly in the inspected source.

Known compatibility questions: `origin/feature/dashboard:dashboard/src/lib/api.ts` sends type and severity filters, while `origin/feature/backend:backend/src/validators/incident.validator.ts` defines incidentType and no severity filter; `origin/feature/dashboard:dashboard/src/types/index.ts` includes VOLUNTEER and DISPATCHER, absent from the enum in `origin/feature/backend:backend/prisma/schema.prisma`. Browser CORS or same-origin proxy behavior is not visible in `origin/feature/backend:backend/src/app.ts`. These are source discrepancies, not confirmed runtime failures. Mock fallback content must be distinguishable from live data.

## 12. Routing Service Architecture

The Python service is separate from Express. `origin/feature/routing-rl:routing/app.py` defines `GET /health` and `POST /routes`; `origin/feature/routing-rl:routing/models.py` defines Pydantic request/response models; `origin/feature/routing-rl:routing/astar.py` performs A* for distance or travel-time objectives; `origin/feature/routing-rl:routing/closure_manager.py` excludes edges based on closure proximity, IDs, verification, age, expiry, and clearance; `origin/feature/routing-rl:routing/graph.py` constructs a deterministic synthetic New Delhi graph.

`origin/feature/backend:backend/src/services/routing.service.ts` can retrieve requested closure records from MySQL and sends a request using `origin/feature/backend:backend/src/integrations/routing/httpRoutingClient.ts`. The route service returns route-found/no-route status, coordinate geometry, distance, estimated duration, timestamp, and warnings. This is a source-level connection across separate backend/routing branch snapshots, not a test-verified integration.

No live road-network provider, traffic feed, or broad geographic coverage is established. The service includes a warning that a calculated route is not a safety guarantee. A* is conventional pathfinding, not RL.

Branch contract drift requires attention: origin/feature/backend adds closure metadata and estimated-duration typing compared with the older backend copy in origin/feature/dashboard.

## 13. Offline Reporting and Synchronisation Architecture

In `origin/feature/mobile-app:mobile-app/lib/data/local/local_report_store.dart`, `LocalReportStore` provides an in-memory web implementation and JSON file storage on non-web platforms. `origin/feature/mobile-app:mobile-app/lib/data/remote/remote_emergency_repository.dart` loads saved reports, marks reports pending on offline/network failure, exposes pending counts, and retries reports individually. Home/settings and report controllers expose retry/sync actions.

The backend separately provides authenticated batch synchronization at `/api/sync/reports` in `origin/feature/backend:backend/src/routes/sync.routes.ts`, but the inspected `syncPendingReports` flow in `origin/feature/mobile-app:mobile-app/lib/data/remote/remote_emergency_repository.dart` re-submits each report individually through the regular report endpoint. Client submission IDs and backend idempotency support duplicate-safe retries in source, but no end-to-end behavior was tested. Web persistence is in memory; native file path/fallback durability needs owner confirmation. Background sync, robust conflict UI, attachment transfer, retention, and delivery guarantees are not established.

## 14. Bluetooth Communication — Current Mock Status and Intended Direction

### Current mock status

`origin/feature/mobile-app:mobile-app/lib/services/bluetooth_gateway.dart` defines a `BluetoothGateway` interface and `MockBluetoothGateway`, which simulates discovery, states, successful sends, and incoming messages. A source search in `origin/feature/mobile-app:mobile-app/lib/` found no composition or call site using this gateway. No production Bluetooth plugin, platform transport, wire format, pairing/security mechanism, durable relay queue, or backend synchronization path was found. `origin/feature/bluetooth-offline` contains only a README.

Bluetooth communication is therefore mock-only in audited source. No delivery/range/background reliability guarantee is supported.

### Intended direction

The project objective includes nearby-device exchange, store-and-forward, expiry, duplicate detection, acknowledgements, bounded relay, and eventual backend synchronization. These remain proposed. A peer receipt must not be represented as server receipt, authority review, or response completion. Platform support, protocol, security, device compatibility, and real-device validation require confirmation.

## 15. AI/ML Architecture

No AI/ML model, service, coordinator, or module integration was found in the implementation branches. The routing branch contains conventional A*; backend rescue assignment CRUD is not AI prioritisation. Section 16 describes the separate responsibilities of the Python models, UDR, central integration and simulation.

## 16. AI/ML workstreams

### 16.1 Module 1 — Reinforcement Learning (RL)

- **Purpose:** Research whether a learned policy can improve a defined disaster-response/rescue-allocation optimization problem against a conventional baseline.
- **Intended responsibility:** Controlled simulation and comparative evaluation; not operational dispatch. The routing/RL guide places experimentation after a conventional baseline.
- **Expected inputs (proposed):** Formally defined state, candidate actions, transition model, constraints, and scenario data; none is established in code.
- **Expected outputs (proposed):** Candidate policy and reviewable evaluation artifacts; no production decision interface is established.
- **Expected dependencies (proposed):** Python and a selected simulation/RL library, scenarios, and baseline. Exact choices require confirmation.
- **Current implementation status:** No RL environment, state/action/reward code, training, learned policy, or evaluation implementation found. A* is separate.
- **Pending decisions:** Objective, state/actions/rewards, safety constraints, scenarios, metrics, human oversight, ownership, and any routing/backend interface.

### 16.2 Module 2 — User Data Analysis and Report

- **Purpose:** Analyze approved user-submitted information for useful summaries or reports.
- **Intended responsibility:** A distinct analysis/reporting capability, separate from report CRUD and rescue prioritisation.
- **Expected inputs (proposed):** Authorized, minimized report/incident data with provenance and timestamps; exact fields and access policy pending.
- **Expected outputs (proposed):** Summaries or analytical reports with freshness, provenance, and uncertainty; formats pending.
- **Expected dependencies (proposed):** Approved data use, privacy controls, validated method, and defined consumers; libraries are not selected by source evidence.
- **Current implementation status:** No dedicated analysis, classification, analytics, or generated-report module found.
- **Pending decisions:** Purpose, datasets, de-identification/aggregation, methods, bias/quality evaluation, API, retention, permissions, owner.

### 16.3 Module 3 — Rescue Team Matching and Priority

- **Purpose:** Support reviewable incident triage or response ordering.
- **Intended responsibility:** Prioritisation support only. Existing rescue assignment CRUD does not establish AI prioritisation.
- **Expected inputs (proposed):** Approved incident and operational context; criteria and authoritative data pending.
- **Expected outputs (proposed):** Advisory priority/order with reasons and uncertainty, subject to human decision; not implemented or specified.
- **Expected dependencies (proposed):** Approved triage policy, data quality/provenance, evaluation, audit, and human review.
- **Current implementation status:** No urgency-scoring model/service or integration found; rescue assignment workflows exist separately.
- **Pending decisions:** Criteria, fairness/safety review, explanations, override/audit, interface, permissions, owner.

### 16.4 Module 4 — Central AI Integration

- **Purpose:** If approved, define a controlled boundary for coordinating separately owned AI/ML capabilities.
- **Intended responsibility:** Integration/orchestration boundaries, not the analytical, learning, or prioritisation logic of the other modules.
- **Expected inputs (proposed):** Authorized module requests and approved data; no current contract established.
- **Expected outputs (proposed):** Versioned and traceable module results for authorized callers; no current output contract established.
- **Expected dependencies (proposed):** Agreed module APIs, authorization, data minimization, audit/monitoring, and failure handling.
- **Current implementation status:** No coordinator, model registry, orchestration API, or AI/backend connection found.
- **Pending decisions:** Whether needed, module boundaries, invocation, security, versioning, observability, failure behavior, owner.

### 16.5 Report Validation

Model 1 provides advisory Correct, Fake or Uncertain outcomes and separate duplicate indicators. Historical demo contracts retain their legacy wire labels. It supplies evidence indicators, confidence, model version and explanation where supported. Authorized staff review suggestions. Express retains report and decision authority. Each model uses separate versioned data, training and evaluation. RL remains simulation-only. See [SRS model specifications](../project-overview/SRS.md#14-aiml-module-specifications-and-promotion-gates).

## 17. Inter-Module Communication

### Source-evidenced

- Mobile uses JSON HTTP requests through `origin/feature/mobile-app:mobile-app/lib/data/remote/api_client.dart` and repositories such as `origin/feature/mobile-app:mobile-app/lib/data/remote/remote_emergency_repository.dart`.
- Dashboard uses browser `fetch` in `origin/feature/dashboard:dashboard/src/lib/api.ts` and sends bearer authorization when a token is available.
- Express routers/controllers/services are registered and composed in `origin/feature/backend:backend/src/app.ts`; the router and service files are under `origin/feature/backend:backend/src/routes/` and `origin/feature/backend:backend/src/services/`.
- Prisma Client in `origin/feature/backend:backend/src/db/client.ts` uses the MySQL datasource declared in `origin/feature/backend:backend/prisma/schema.prisma`.
- `origin/feature/backend:backend/src/integrations/routing/httpRoutingClient.ts` sends JSON to the separate FastAPI `/routes` endpoint defined in `origin/feature/routing-rl:routing/app.py`.
- Backend weather adapter source exists in `origin/feature/backend:backend/src/integrations/weather/httpWeatherProvider.ts`; live provider use is unverified.

### Proposed or pending

- Bluetooth peer-to-peer and relayed delivery: no production transport found.
- AI/ML modules and backend orchestration: no interfaces found.
- Push notifications, official emergency dispatch, and live map/road provider integration: not established.
- Mobile batch synchronization: backend endpoint exists, but mobile source retries individually.

No message broker, cross-service event bus, distributed transaction, or push-notification channel was evidenced.

## 18. End-to-End Data Flow

### 18.1 Mobile report submission

This describes source flow from `origin/feature/mobile-app:mobile-app/lib/data/remote/remote_emergency_repository.dart` and `origin/feature/mobile-app:mobile-app/lib/data/local/local_report_store.dart`, with corresponding backend report routes/services in `origin/feature/backend:backend/src/routes/incidents.routes.ts` and `origin/feature/backend:backend/src/services/incident.service.ts`. The dashboard branch also contains backend copies at a different revision: `origin/feature/dashboard:backend/src/routes/incidents.routes.ts` and `origin/feature/dashboard:backend/src/services/incident.service.ts`. This is not runtime verification.

~~~mermaid
sequenceDiagram
    actor Citizen
    participant App as Flutter app
    participant Repo as RemoteEmergencyRepository
    participant Store as LocalReportStore
    participant API as Express backend
    participant DB as Prisma and MySQL
    Citizen->>App: Enter incident details
    App->>Repo: createReport(report)
    alt Offline or network exception
        Repo->>Store: Save with pending state
        Store-->>Repo: Local result
        Repo-->>App: Pending/local state
    else Online
        Repo->>API: POST /api/emergencies (JSON)
        API->>API: Validate payload and optional bearer identity
        API->>DB: Find submission ID; create report/history if new
        DB-->>API: Existing or created report
        API-->>Repo: HTTP 201 (new) or 200 (duplicate) JSON acknowledgement
        Repo->>Store: Persist acknowledged report
        Repo-->>App: Server-acknowledged state
    end
~~~

The backend controller returns `{ success: true, data: { reportId, incident_id, status, receivedAt, duplicate }, requestId }`. The mobile repository reads the `data` object, using `incident_id` or `reportId` for the server ID and `receivedAt` and `status` for the acknowledged report.

The mobile repository source supplies default coordinates when location is absent; confirm this behavior as a product decision. Real photo upload is not established.

### 18.2 Dashboard incident management

The client operations are in `origin/feature/dashboard:dashboard/src/lib/api.ts` and `origin/feature/dashboard:dashboard/src/components/IncidentDetailModal.tsx`; corresponding backend routes and status logic are in `origin/feature/backend:backend/src/routes/incidents.routes.ts`, `origin/feature/backend:backend/src/controllers/incident.controller.ts`, and `origin/feature/backend:backend/src/services/incident.service.ts`.

~~~mermaid
sequenceDiagram
    actor Operator
    participant UI as Next.js dashboard
    participant Client as Dashboard API client
    participant API as Express backend
    participant Auth as JWT authentication middleware
    participant Service as Incident service
    participant DB as Prisma and MySQL
    Operator->>UI: Select status change for an incident
    UI->>Client: Submit status change
    Client->>API: PATCH /api/emergencies/:id/status
    API->>Auth: Verify bearer token
    Auth-->>API: Caller identity
    API->>Service: Read or apply transition
    Service->>Service: Enforce caller role and status transition rules
    Service->>DB: Read or update incident/history transactionally
    DB-->>Service: Data result
    Service-->>API: Result or structured error
    API-->>Client: JSON response
    Client-->>UI: Live result or fallback/error state
    UI-->>Operator: Incident details and status history
~~~

### 18.3 Backend-to-routing

The backend side is `origin/feature/backend:backend/src/services/routing.service.ts` and `origin/feature/backend:backend/src/integrations/routing/httpRoutingClient.ts`; the routing service side is `origin/feature/routing-rl:routing/app.py`, `routing/astar.py`, and `routing/closure_manager.py`.

~~~mermaid
sequenceDiagram
    actor Caller as Authorized caller
    participant API as Express backend
    participant DB as Prisma and MySQL
    participant Client as HttpRoutingClient
    participant Route as FastAPI routing service
    participant Graph as NetworkX graph and A*
    Caller->>API: POST /api/routes
    API->>API: Validate request and require authentication
    opt Closure IDs supplied
        API->>DB: Load selected closure records
        DB-->>API: Closure data or lookup fallback
    end
    API->>Client: calculateRoute(payload)
    Client->>Route: POST /routes (JSON)
    Route->>Graph: Snap start and destination to nearest nodes
    Route->>Graph: Identify edges blocked by supplied closure data
    Route->>Graph: Run A* excluding blocked edges
    Graph-->>Route: Route or no-path result
    Route-->>Client: Status, geometry, distance, duration, warnings
    Client-->>API: Parsed result
    API-->>Caller: JSON route or translated error
~~~

### 18.4 Offline report and retry

The client-side flow is in `origin/feature/mobile-app:mobile-app/lib/data/remote/remote_emergency_repository.dart` and `mobile-app/lib/data/local/local_report_store.dart`; the batch API is registered in `origin/feature/backend:backend/src/routes/sync.routes.ts`. These are separate branch sources.

~~~mermaid
sequenceDiagram
    actor Citizen
    participant App as Flutter app
    participant Repo as RemoteEmergencyRepository
    participant Store as LocalReportStore
    participant API as Express backend
    Citizen->>App: Submit while offline
    App->>Repo: createReport(report)
    Repo->>Store: Save pending report
    Store-->>Repo: Local result
    Repo-->>App: Show pending/local state
    Note over App,Store: Local save is not server acknowledgement
    Citizen->>App: Request retry when online
    App->>Repo: syncPendingReports()
    loop Each pending report
        Repo->>API: POST /api/emergencies with stable submission ID
        alt Accepted or duplicate retry recognized
            API-->>Repo: Acknowledgement
            Repo->>Store: Save acknowledged state
        else No acknowledgement
            API-->>Repo: Error or connection failure
            Repo->>Store: Retain pending/retry state
        end
    end
    Repo-->>App: Updated state and pending count
~~~

The inspected mobile flow retries each report through the normal report endpoint; it does not call the backend batch /api/sync/reports endpoint. Retry scheduling and conflict presentation require confirmation.

## 19. Authentication and Authorisation Architecture

Backend JWT signing/verification is implemented in `origin/feature/backend:backend/src/utils/token.ts`; authentication and role middleware are in `origin/feature/backend:backend/src/middleware/authenticate.ts`. Route handlers apply optional or required authentication. Rescue-team and assignment creation are restricted to admin/operator roles in `origin/feature/backend:backend/src/routes/rescueAssignment.routes.ts`. Prisma defines CITIZEN, RESPONDER, OPERATOR, and ADMIN in `origin/feature/backend:backend/prisma/schema.prisma`.

`AuthController.issueToken` in `origin/feature/backend:backend/src/controllers/auth.controller.ts` looks up an active account by submitted userId and issues a token; the inspected controller does not show password or other credential verification. This is an unresolved authentication design question, not evidence of production login. The dashboard saves token/session data in `origin/feature/dashboard:dashboard/src/lib/api.ts` using browser localStorage. The mobile API client can attach a token, but acquisition is not established. Confirm credential verification, token lifetime/refresh/revocation, role taxonomy, least privilege, and client storage.

## 20. Error Handling and Reliability

Source references include `origin/feature/backend:backend/src/middleware/requestId.ts`, `origin/feature/backend:backend/src/middleware/errorHandler.ts`, validators under `origin/feature/backend:backend/src/validators/`, mobile HTTP handling in `origin/feature/mobile-app:mobile-app/lib/data/remote/api_client.dart`, routing-client checks in `origin/feature/backend:backend/src/integrations/routing/httpRoutingClient.ts`, report idempotency/history in `origin/feature/backend:backend/src/services/incident.service.ts`, local pending/acknowledged states in `origin/feature/mobile-app:mobile-app/lib/data/remote/remote_emergency_repository.dart`, and no-route handling in `origin/feature/routing-rl:routing/app.py`.

These mechanisms do not establish availability, production monitoring, backup/recovery, durable queues, exactly-once processing, route safety, or delivery guarantees. Mobile/dashboard mock fallbacks can provide demo data after live request failure; mock and live data must be distinguishable. No mechanism was runtime-tested for this document.

## 21. Security and Privacy Considerations

### Source-evidenced controls

- The `createReportSchema` in `origin/feature/backend:backend/src/validators/incident.validator.ts` requires numeric latitude from -90 to 90 and longitude from -180 to 180.
- JWT verification and role middleware are implemented in `origin/feature/backend:backend/src/middleware/authenticate.ts`. `origin/feature/backend:backend/src/routes/rescueAssignment.routes.ts` restricts rescue-team and assignment creation to authenticated ADMIN/OPERATOR users. In `origin/feature/backend:backend/src/services/incident.service.ts`, citizens cannot change incident status; responders may request only IN_PROGRESS or RESOLVED targets (subject to the transition map); reopening a RESOLVED incident to UNDER_REVIEW is limited to ADMIN. Other roles are constrained by the transition map, with no additional role-specific status rule shown there.
- `IncidentService.sanitizeReport` in `origin/feature/backend:backend/src/services/incident.service.ts` includes reporter details for ADMIN/OPERATOR callers or a caller whose user ID matches the report's reporter ID; otherwise the reporter field is null.
- `IncidentService.createReport` and `updateIncidentStatus` in `origin/feature/backend:backend/src/services/incident.service.ts` write the supplied request ID to status-history records; when absent, the stored value is null.
- `photoReference` in `origin/feature/backend:backend/src/validators/incident.validator.ts` is limited to 500 characters and rejects values containing `..`, beginning with `/`, or containing a backslash. These selected checks do not establish general file-upload security.

### Pending review

- Token issuance uses a submitted user ID without visible credential verification in `origin/feature/backend:backend/src/controllers/auth.controller.ts`.
- Production credential lifecycle, MFA, rate limiting, account recovery, and token revocation are not established.
- Dashboard token/session data is stored in browser localStorage in `origin/feature/dashboard:dashboard/src/lib/api.ts`; storage/session threat review is pending.
- Mobile file storage in `origin/feature/mobile-app:mobile-app/lib/data/local/local_report_store.dart` is not shown encrypted at rest.
- Production TLS, database encryption, backups, retention/deletion, consent, and incident response are not established.
- Backend app setup in `origin/feature/backend:backend/src/app.ts` does not show CORS; confirm CORS or same-origin proxy policy.
- Confirm provider licensing, attribution, rate limits, and secret management without documenting secret values.
- Define data minimization, human oversight, explanation, bias review, auditing, and failure behavior before AI/ML use in emergency workflows.

This is not a security certification or a claim of exploited vulnerabilities.

## 22. Deployment Architecture — Current Evidence and Pending Design

The audit found application manifests and environment-variable names but no established deployment topology, hosted environment, container/orchestration configuration, CI/CD pipeline, production DNS, monitoring platform, or network-security design. No deployment URLs, credentials, or environment values are stated here. Development defaults do not establish a deployment.

Hosting model and network boundaries for the backend, dashboard, mobile app, MySQL, routing service, and external providers are pending confirmation. Deployment documentation must define environment separation, TLS, service discovery, database provisioning/backup, secret management, migration/release controls, monitoring, health checks, scaling, disaster recovery, and retention.

## 23. Integration Status

| Relationship/component | Audit status | Qualification |
|---|---|---|
| Mobile UI to repositories/services | Implemented and evidenced in source | `origin/feature/mobile-app:mobile-app/lib/main.dart`; app was not run. |
| Mobile API client to backend routes | Connected in source across branch snapshots | `origin/feature/mobile-app:mobile-app/lib/data/remote/remote_emergency_repository.dart`; matching route aliases in `origin/feature/backend:backend/src/routes/incidents.routes.ts`; token acquisition unknown. |
| Dashboard API client to backend | Connected in dashboard branch source | `origin/feature/dashboard:dashboard/src/lib/api.ts`; filter and role discrepancies remain. |
| Backend services to Prisma/MySQL | Implemented and evidenced in source | `origin/feature/backend:backend/src/db/client.ts` and `backend/prisma/schema.prisma`; database provisioning/migration state unknown. |
| Backend routing client to FastAPI route service | Connected in source across separate branches | `origin/feature/backend:backend/src/integrations/routing/httpRoutingClient.ts` and `origin/feature/routing-rl:routing/app.py`; contract revisions differ; no integration test run. |
| Backend weather adapter to external provider | Adapter/interface exists | `origin/feature/backend:backend/src/integrations/weather/httpWeatherProvider.ts`; live use and provider suitability unverified. |
| Mobile Bluetooth gateway | Mock only | `origin/feature/mobile-app:mobile-app/lib/services/bluetooth_gateway.dart`; no production transport or usage connection. |
| Offline queue to backend batch sync | Partial / interface mismatch | `origin/feature/mobile-app:mobile-app/lib/data/remote/remote_emergency_repository.dart` retries individual reports; `origin/feature/backend:backend/src/routes/sync.routes.ts` registers the batch route. |
| AI/ML workstreams | No implementation evidence | No APIs or model integrations found. |
| origin/feature/integration | Not present in audited source tree | Root README only. |
| origin/feature/dashboard-integration | Not present in audited source tree | Root README only. |
| Test verification | Not performed in this audit | Test files exist in some branches; none were run. |

“Connected in source” means code paths/interfaces exist, not that they are fully integrated or work in a deployed environment.

## 24. Architecture Limitations

1. Application source is distributed across feature branches; `origin/feature/integration` and `origin/feature/dashboard-integration` contain only README files in the audited trees.
2. Backend/dashboard branches duplicate code at different revisions; `origin/feature/backend:backend/src/integrations/routing/routingClient.interface.ts` adds closure metadata and estimated-duration typing compared with `origin/feature/dashboard:backend/src/integrations/routing/routingClient.interface.ts`.
3. Mobile token acquisition is not established in `origin/feature/mobile-app:mobile-app/lib/`; backend token issuance in `origin/feature/backend:backend/src/controllers/auth.controller.ts` needs credential-verification confirmation.
4. Dashboard filter parameter names in `origin/feature/dashboard:dashboard/src/lib/api.ts` and role types in `origin/feature/dashboard:dashboard/src/types/index.ts` differ from backend query fields in `origin/feature/backend:backend/src/validators/incident.validator.ts` and roles in `origin/feature/backend:backend/prisma/schema.prisma`.
5. Browser CORS or same-origin proxy behavior is not evidenced in `origin/feature/backend:backend/src/app.ts`.
6. Offline storage in `origin/feature/mobile-app:mobile-app/lib/data/local/local_report_store.dart` is JSON-file based on native platforms and in-memory on web; retry in `origin/feature/mobile-app:mobile-app/lib/data/remote/remote_emergency_repository.dart` is individual, not batch.
7. Bluetooth is mock-only in `origin/feature/mobile-app:mobile-app/lib/services/bluetooth_gateway.dart`.
8. Routing uses a synthetic New Delhi graph in `origin/feature/routing-rl:routing/graph.py`; no live road provider or traffic feed is established.
9. A* is conventional routing, not RL.
10. This historical snapshot predates the current AI prototype. See the [Task 18 inventory](FOUR_MODEL_AI_INVENTORY.md) for the current code and gaps.
11. Deployment and test results were not established by this audit.

These are findings about audited source snapshots; they do not prove runtime failure or exclude work outside the inspected refs.

## 25. Pending Architectural Decisions

**Current working baseline** — [SRS revision 1.2, 30 November 2026](../project-overview/SRS.md). Section 22 owns decision IDs, titles, statuses and approval evidence. Section 22.1 maps historical IDs. The register records 17 APPROVED policies, five OPEN decisions (OD-11/12/13/17/18), and one PROPOSED decision (OD-04). Approval covers the stated policy. Open technical parameters and change-specific approvals remain tracked separately. The SRS remains proposed and Phase 1 implementation authorization is closed.

**Authority** — Apply the SRS, its §22 decisions, AGENTS.md, current architecture, implementation plan, readiness audit, and then the supporting analysis and historical material, in that order.

The items below describe unresolved design particulars. Apply OD-02 (Authentication, role grants and client boundaries), OD-05 (Peer relay security, expiry and receipt boundaries), OD-14 (Precise-location privacy and retention), OD-15 (Authoritative versioned API) and OD-16 (Versioned Prisma migration and recovery) as APPROVED policies. OD-04 remains PROPOSED and OD-17 OPEN.

| Decision | Owners to confirm | Reason |
|---|---|---|
| Canonical branch/revision and reconciliation of duplicate files | Project lead and module owners | Establish one documented baseline. |
| API fields, filters, roles, status vocabulary and versions | Backend, mobile, dashboard owners | Resolve client/server contract drift. |
| Credential verification and mobile token acquisition | Backend and mobile owners | JWT handling exists, but account authentication flow is unclear. |
| CORS or same-origin proxy deployment | Backend and dashboard owners | Required browser/API access policy. |
| Local storage durability, retention, evidence upload and sync semantics | Mobile and backend owners | Define truthful offline behavior. |
| Batch versus individual retry, conflicts and backoff | Mobile and backend owners | Current client and server sync interfaces differ. |
| Weather provider, jurisdiction, freshness and attribution | Backend/integration owner | Adapter code does not verify live feed use. |
| Road graph source, geographic coverage, route objective and freshness | Routing owner | Current graph is synthetic. |
| Closure metadata and canonical routing contract | Backend and routing owners | Branch revisions differ. |
| Bluetooth protocol, security, supported platforms, ACK, expiry and relay | Mobile/Bluetooth owners | Current implementation is mock-only. |
| Deployment and shared-component strategy for the two required dashboards | Project lead and response workflow owners | Define entry points, session policy and team scope. |
| Requirements, data, evaluation and interfaces for each AI/ML module | Each module owner and project lead | No source implementation/specification was found. |
| Deployment, secrets, monitoring, backup, recovery and retention | Backend/infrastructure owners | No production topology is evidenced. |
| End-to-end acceptance and test evidence | QA and module owners | Tests exist but were not run in this audit. |

## 26. Proposed Team Responsibilities and Integration Sequence

The following role boundaries and sequence are retained from the initial architecture proposal as planning guidance. They do not identify confirmed team members, establish implementation ownership, or describe completed integration. Owners and assignments require confirmation.

### 26.1 Proposed responsibility boundaries

| Proposed role | Responsibility boundary | Owner status |
|---|---|---|
| Citizen mobile application | Reporting UI, permitted location/evidence capture, local pending state, API integration, user-visible sync/freshness state, and mobile-side integration of an agreed Bluetooth interface. The initial proposal names SQLite for local storage; the audited implementation instead uses native JSON-file storage and in-memory web storage, so SQLite remains proposed. | Owner pending confirmation. |
| Backend, database, and weather | API contracts, validation and authorization, persistence, safe retry/idempotency behavior, and any approved weather-provider integration. | Owner pending confirmation. |
| Bluetooth and offline communication | Protocol and real-device evaluation, message validation, acknowledgement, retry, deduplication, expiry, and coordination with mobile/backend owners. Production Bluetooth and store-and-forward remain proposed. | Owner pending confirmation. |
| Routing, rescue coordination, and Reinforcement Learning | Road graph and conventional A* baseline, closure handling, routing contract coordination, proposed rescue-allocation workflow, and separate simulation-based RL evaluation against the baseline. Hard safety constraints remain independent of learned rewards. | Owner pending confirmation. |
| Dashboard and integration testing | Dashboard/API coordination, authorized information presentation, and planning integration, workflow, and failure-case verification. Listing testing responsibilities is not evidence that tests have run. | Owner pending confirmation. |
| Project coordination | Maintain shared contracts and documentation, coordinate cross-module decisions, and review proposed changes through the project workflow. | Lead/owner pending confirmation. |

These are proposed work areas, not evidence that a named person has accepted a role or that a feature is complete. In particular, the AI/ML workstreams in Section 16 retain their separate responsibilities and maturity; the routing/RL planning role does not combine them.

### 26.2 Proposed integration sequence

The initial proposal orders integration as follows; the sequence is a plan and not completed integration history:

1. Confirm architecture, API fields, and status vocabulary across module owners.
2. Establish a minimal report API and persistence contract.
3. Connect mobile report submission to the backend.
4. Display backend reports in the dashboard.
5. Specify and add durable offline storage and synchronization. The proposal names SQLite, but the storage technology and sync semantics remain pending; current mobile source does not use SQLite.
6. Evaluate production Bluetooth on supported devices and integrate only after protocol and security decisions.
7. Add road-closure handling and routing around the conventional A* baseline.
8. Integrate approved weather and rescue-coordination workflows.
9. Evaluate RL separately against the conventional routing baseline; do not make it a prerequisite for the first working application.
10. Plan end-to-end, failure, privacy, and usability verification before making completion claims.

Mock data may support independent development when clearly labeled, but mock behavior does not establish cross-module integration. Owners, contract decisions, prerequisites, and acceptance evidence remain pending confirmation.

**Ownership and release alignment (30 November 2026)** — The original Member 1–5 split and integration sequence above record historical planning. Current implementation scope follows SRS revision 1.2 and the Phase 1 plan. OD-01 approves the §24 academic demonstration scope. A connected release requires its own decision. Phase 1 covers protected dashboard foundations and Flutter prerequisites. Full reporting, Quick SOS and responder operations remain Phase 2. Conventional A* remains Phase 4. Native JSON, Web memory and mock Bluetooth describe the source snapshot. OD-04 storage remains proposed, and OD-05 approved relay policy still requires a supported transport and executed evidence.

## 27. References to Related Documentation

### Central project documents

- [Project overview](../project-overview/PROJECT_OVERVIEW.md)
- [SRS](../project-overview/SRS.md)
- [Project scope](../project-overview/PROJECT_SCOPE.md)
- [Documentation inventory](../DOCUMENTATION_INVENTORY.md)
- [Software Design Specification](SDS.md)
- [Component diagram](COMPONENT_DIAGRAM.md)
- [Sequence diagrams](SEQUENCE_DIAGRAMS.md)
- [ER diagram](ER_DIAGRAM.md)
- [API documentation](../technical/API_DOCUMENTATION.md)
- [Database documentation](../technical/DATABASE_DOCUMENTATION.md)
- [Security documentation](../technical/SECURITY.md)
- [Bluetooth/offline documentation](../technical/BLUETOOTH_OFFLINE.md)
- [Routing/RL documentation](../technical/ROUTING_RL.md)
- [Legacy API reference](../API.md)
- [Legacy database schema notes](../DATABASE_SCHEMA.md)
- [Legacy security and privacy notes](../SECURITY_AND_PRIVACY.md)
- [Legacy Bluetooth protocol notes](../BLUETOOTH_PROTOCOL.md)
- [Legacy offline synchronization notes](../OFFLINE_SYNC.md)
- [Legacy routing contract](../ROUTING_CONTRACT.md)
- [Legacy status lifecycle](../STATUS_LIFECYCLE.md)
- [Legacy testing notes](../TESTING.md)

Some linked technical documents may be incomplete; listing a document does not imply that its contract is finalized.

### Audited implementation paths

- Backend: `origin/feature/backend:backend/src/`, `origin/feature/backend:backend/prisma/`, `origin/feature/backend:backend/package.json`.
- Mobile: `origin/feature/mobile-app:mobile-app/lib/`, `origin/feature/mobile-app:mobile-app/pubspec.yaml`.
- Dashboard: `origin/feature/dashboard:dashboard/src/`, `origin/feature/dashboard:dashboard/package.json`.
- Routing: `origin/feature/routing-rl:routing/`.
- Bluetooth/offline branch: `origin/feature/bluetooth-offline:README.md` only.
- Dashboard integration branch: `origin/feature/dashboard-integration:README.md` only.
- Integration branch: `origin/feature/integration:README.md` only.

## Task 12B · Model 1 ground-report assessment

The Phase 3/4 intake transaction commits the report, evidence and pending state. The existing Express worker claims the committed row with a bounded lease. The worker reads and verifies only the sanitized review derivatives, resolves a clarification against its inherited photo set at that revision and sends the text and ordered derivative slots to the private loopback FastAPI adapter. Each returned slot must match the submitted digest and position.

The worker stores the fenced attempt and updates the report summary in one MySQL transaction. Attempts are immutable and unique by submission, generation and attempt. The Admin desk reads scoped, paginated history across the root and its follow-ups. Reassessment checks the current submission and generation, records the actor and queues the same worker. Service failures have bounded backoff. An unreadable or missing photo remains visible in its declared slot. The citizen receives lifecycle status. Only the independent human review route changes verification or usefulness. Operational area evidence still requires human verification. Model 1 has no dispatch, routing, wallet or penalty write path.

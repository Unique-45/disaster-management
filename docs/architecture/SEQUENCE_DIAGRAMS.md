# ResQ-Safe 360 — Sequence Diagrams

## 1. Document information

| Item | Value |
| --- | --- |
| Document | Sequence Diagrams |
| Project | ResQ-Safe 360 Disaster Management System |
| Version/status | 1.0 — source-informed; not runtime-verified |
| Purpose | Describe time-ordered interactions while distinguishing source evidence from proposals. |
| Scope | Existing source behavior and explicitly marked proposed workflows |

## 2. Purpose and scope

These diagrams show the order of interactions across the mobile app, dashboard, Express backend, database, and separate routing service. They document source-level behavior and design proposals; they do not establish runtime-tested integration.

Existing mock behavior is shown as implemented mock behavior. Planned Bluetooth transport and AI/ML workflows are shown as proposals only. Where a contract or connection is not established by the inspected source, the diagram and notes call that out.

## 3. Evidence and notation

- Solid arrows (`->>`) show behavior evidenced by inspected source.
- Dashed arrows (`-->>`) show proposed behavior without implementation evidence.
- `alt` and `opt` blocks distinguish conditional paths that source supports.
- Notes identify source limitations, mock behavior, or unresolved contracts.
- Source references name repository paths and the branch used for inspection. No diagram implies that the shown flow was runtime-tested.

## 4. Online mobile incident submission

The remote repository posts a report to the mobile compatibility alias `/api/emergencies`. The backend also exposes `POST /api/reports` and `POST /api/incidents` aliases with the same incident controller. These report-creation routes use optional authentication. The backend validates the payload, creates the incident and initial history record transactionally, and returns the acknowledgement envelope. A retry with the same submission ID may return the existing report.

```mermaid
sequenceDiagram
    autonumber
    actor Citizen
    participant Screen as ReportEmergencyScreen
    participant MobileController as ReportEmergencyController
    participant Repo as RemoteEmergencyRepository
    participant API as ApiClient
    participant Route as Express incident route
    participant BackendController as IncidentController
    participant Service as IncidentService
    participant DB as Prisma / MySQL

    Citizen->>Screen: Submit incident details
    Screen->>MobileController: submitReport()
    MobileController->>Repo: createReport(report)
    Repo->>Repo: Build backend payload and submission ID
    Repo->>API: POST /api/emergencies
    API->>Route: JSON request, optional Bearer token
    Route->>BackendController: Dispatch POST /emergencies
    BackendController->>BackendController: Validate createReportSchema
    BackendController->>Service: createReport(data, caller, requestId)
    Service->>DB: Find by clientSubmissionId
    alt Existing matching submission
        DB->>Service: Existing incident
        Service->>BackendController: Existing ID, status, receivedAt, duplicate=true
        BackendController->>API: HTTP 200 acknowledgement envelope
    else New submission
        Service->>DB: Transaction: create incident and initial status history
        DB->>Service: Created incident
        Service->>BackendController: ID, status, receivedAt, duplicate=false
        BackendController->>API: HTTP 201 acknowledgement envelope
    end
    API->>Repo: JSON response
    Repo->>Repo: Mark serverAcknowledged and upsert locally
    Repo->>MobileController: Acknowledged report
    MobileController->>Screen: Submission result
    Note over Repo,BackendController: Source-level contract only; no end-to-end runtime verification is claimed.
```

The controller response is `{ success, data, requestId }`; `data` contains `reportId`, `incident_id`, `status`, `receivedAt`, and `duplicate`. Mobile code reads the `data` object and stores the server ID, status, and receipt time. This is source-level contract evidence, not a claim of a live end-to-end test.

Evidence: `origin/feature/mobile-app:mobile-app/lib/features/report_emergency/report_emergency_screen.dart`, `features/report_emergency/report_emergency_controller.dart`, `data/remote/remote_emergency_repository.dart`, and `data/remote/api_client.dart`; `origin/feature/backend:backend/src/routes/incidents.routes.ts`, `controllers/incident.controller.ts`, `services/incident.service.ts`, and `validators/incident.validator.ts`.

## 5. Offline report submission and retry

Offline-mode submissions are queued locally without an HTTP request. Online request exceptions also take the repository's pending fallback path. Retry is per report and reuses `createReport`; the mobile repository does not call the backend batch-sync endpoint in this flow.

```mermaid
sequenceDiagram
    autonumber
    actor Citizen
    participant UI as Mobile report UI
    participant Repo as RemoteEmergencyRepository
    participant Store as LocalReportStore
    participant API as ApiClient
    participant Backend as Express POST /api/emergencies

    Citizen->>UI: Submit report
    UI->>Repo: createReport(report)
    alt App is marked offline
        Repo->>Repo: Set pending state and OFFLINE_QUEUED
        Repo->>Store: Upsert pending report
        Store->>Repo: Save attempt
        Repo->>UI: Pending report
    else App is online
        Repo->>API: POST report
        alt Backend returns successful 2xx response and client parses it
            API->>Backend: POST /api/emergencies
            Backend->>API: HTTP 200 duplicate or HTTP 201 created acknowledgement
            API->>Repo: Parsed response
            Repo->>Store: Upsert serverAcknowledged report
            Store->>Repo: Save attempt
            Repo->>UI: Acknowledged report
        else Backend returns non-2xx HTTP error
            API->>Backend: POST /api/emergencies
            Backend->>API: HTTP error response
            API->>API: _handleResponse throws ValidationException or ServerException
            API->>Repo: AppException
            Repo->>Repo: Set pending state and error code
            Repo->>Store: Upsert pending report
            Store->>Repo: Save attempt
            Repo->>UI: Pending report
        else Network or timeout failure before an HTTP response
            API->>API: Request fails before response is received
            API->>Repo: NetworkException or TimeoutException
            Repo->>Repo: Catch exception; set pending state and error code
            Repo->>Store: Upsert pending report
            Store->>Repo: Save attempt
            Repo->>UI: Pending report
        else Response parsing or other client-side exception
            API->>Backend: POST /api/emergencies
            Backend->>API: HTTP response
            API->>API: JSON parsing or other client-side operation throws
            API->>Repo: AppException or caught exception
            Repo->>Repo: Catch exception; set pending state and error code
            Repo->>Store: Upsert pending report
            Store->>Repo: Save attempt
            Repo->>UI: Pending report
        end
    end

    opt User or caller requests retry while online
        alt Single report retry
            UI->>Repo: retrySyncReport(clientReportId)
            Repo->>Repo: Find report and call createReport(report) once
            Repo->>API: POST /api/emergencies
            Note over Repo,API: The same 2xx acknowledgement or exception-to-pending handling shown above applies.
        else Retry all pending reports
            UI->>Repo: syncPendingReports()
            Repo->>Repo: Build pendingList
            loop Each report in pendingList order
                Repo->>Repo: await createReport(report)
                Repo->>API: POST /api/emergencies
                alt HTTP 2xx response parses successfully
                    API->>Backend: Submit one report
                    Backend->>API: HTTP 200 duplicate or HTTP 201 created acknowledgement
                    API->>Repo: Parsed response
                    Repo->>Store: Upsert serverAcknowledged report
                else Backend returns non-2xx HTTP response
                    API->>Backend: Submit one report
                    Backend->>API: HTTP error response
                    API->>API: _handleResponse throws ValidationException or ServerException
                    API->>Repo: AppException
                    Repo->>Store: Upsert pending report
                else Network/timeout before an HTTP response
                    API->>API: Request fails before response is received
                    API->>Repo: NetworkException or TimeoutException
                    Repo->>Store: Upsert pending report
                else Response parsing or other client-side exception
                    API->>Backend: Submit one report
                    Backend->>API: HTTP response
                    API->>API: Parsing or client operation throws
                    API->>Repo: AppException or caught exception
                    Repo->>Store: Upsert pending report
                end
            end
        end
    end
    Note over Store,Repo: Native JSON file and web in-memory store differ; persistence and delivery are not guaranteed.
```

The diagram does not promise durable storage or eventual delivery. `retrySyncReport(clientReportId)` retries one report. `syncPendingReports()` copies pending reports to a list and awaits `createReport` for each in a sequential `for` loop. Neither method calls the backend batch-sync endpoint. Native storage uses a JSON file; the web implementation is in-memory. The inspected local store suppresses file read/write errors, and the repository also keeps in-memory state. Pending sync is an explicit repository operation; background scheduling is not established by the inspected mobile source.

Evidence: `origin/feature/mobile-app:mobile-app/lib/data/remote/remote_emergency_repository.dart`, `data/remote/api_client.dart`, and `data/local/local_report_store.dart`.

## 6. Dashboard incident review and status update

Dashboard list/detail reads can fall back to mock data when the API request fails. The dashboard sends `status`, `severity`, and `type` list filters, while the backend list schema accepts `status`, `incidentType`, `since`, `limit`, and `cursor`; therefore severity and type filters are not established as effective on live backend records, and the dashboard's `type` parameter does not match `incidentType`. Status updates use `PATCH /api/emergencies/:id/status`; this specific write returns an error to the caller on request failure rather than using the incident-list mock fallback.

```mermaid
sequenceDiagram
    autonumber
    actor Operator
    participant UI as Dashboard incident view
    participant Client as Dashboard API client
    participant Route as Express incident route
    participant Controller as IncidentController
    participant Service as IncidentService
    participant DB as Prisma / MySQL

    Operator->>UI: Open incident list/detail
    UI->>Client: Request incident data
    Client->>Route: GET /api/emergencies (optional authentication)
    Route->>Controller: listReports
    Controller->>Service: listReports(query, caller)
    Service->>DB: Query reports and reporter relation
    alt Live list succeeds
        DB->>Service: Reports
        Service->>Controller: Sanitized reports
        Controller->>Client: { success, data, requestId }
        Client->>UI: Live records
    else List request fails
        Client->>UI: Mock incident data with isLive=false/error
        Note over UI,Client: Fallback is a dashboard mock, not backend data
    end

    Operator->>UI: Select status and submit reason
    UI->>Client: updateIncidentStatus(id, status, reason)
    Client->>Route: PATCH /api/emergencies/:id/status + Bearer token
    Route->>Controller: Require authentication; validate status payload
    Controller->>Service: updateIncidentStatus(id, input, caller, requestId)
    Service->>Service: Check role and allowed state transition
    alt Authorized transition
        Service->>DB: Transaction: update incident and add history
        DB->>Service: Updated incident
        Service->>Controller: ID, status, previousStatus, updatedAt
        Controller->>Client: HTTP 200 { success, data, requestId }
        Client->>UI: Update accepted; refresh status/history
    else Invalid transition or caller forbidden
        Service->>Controller: Validation/forbidden error
        Controller->>Client: Error response
        Client->>UI: Show update rejected
    end
```

The status-update and status-history routes require authentication; report list/detail routes allow optional authentication. The service prohibits Citizen status changes; Responders can target only `IN_PROGRESS` or `RESOLVED`, and only ADMIN may reopen `RESOLVED` to `UNDER_REVIEW`. Other non-Citizen roles are still constrained by the transition map. The dashboard UI exposes controls to OPERATOR, DISPATCHER, and ADMIN, while the backend remains authoritative and applies the transition map and role rules. Dashboard UI role checks are not a substitute for backend authorization.

Evidence: `origin/feature/dashboard:dashboard/src/lib/api.ts` and `src/components/IncidentDetailModal.tsx`; `origin/feature/backend:backend/src/routes/incidents.routes.ts`, `controllers/incident.controller.ts`, and `services/incident.service.ts`.

## 7. Authentication token and role authorization

The dashboard requests a token for a selected demo role using a configured user ID. The backend validates the ID, checks that the user exists and is active, and signs a token using the database identity and role. The inspected `/auth/token` controller does not show password or other credential verification. Dashboard code stores the resulting token in `localStorage`; the mobile API client can attach a token if one is set, but mobile token acquisition is not established here.

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Dashboard as Dashboard login helper
    participant API as Dashboard API client
    participant Auth as Express /api/auth/token
    participant DB as Prisma / MySQL
    participant Protected as Protected backend endpoint

    User->>Dashboard: Choose demo role
    Dashboard->>API: POST /api/auth/token { userId }
    API->>Auth: Request token
    Auth->>Auth: Validate loginSchema
    Auth->>DB: Find user by ID
    DB->>Auth: User record / missing user
    alt Active user found
        Auth->>Auth: Generate JWT from database user identity and role
        Auth->>API: { success, data: { token, user }, requestId }
        API->>API: Store token/session in localStorage
        API->>Dashboard: Session
        Dashboard->>API: Request protected endpoint
        API->>Protected: Authorization: Bearer token
        Protected->>API: Endpoint-specific authorization result
        API->>Dashboard: Response
    else Token request fails or no token is returned
        API->>API: Use result.error or missing data.token to trigger local fallback
        API->>API: Store simulated-demo-operator-token in local session
        API->>Dashboard: Local demo session (not a backend-issued token)
        opt Later dashboard API request
            Dashboard->>API: Make request using local demo session
            API->>Protected: Attach simulated Bearer token
            Protected->>API: Backend authentication/authorization response (invalid token returns 401)
            API->>Dashboard: Response
        end
        Note over API,Protected: Local demo fallback is not backend authentication; protected backend endpoints authorize only a valid backend token.
    end
    Note over Auth,DB: The inspected token controller checks user ID and active status; it shows no credential verification.
```

The backend token endpoint is not evidence of credential-backed login: the inspected controller accepts `userId` and checks only the database user and active flag before issuing the token. Confirm the intended authentication model before production use. Mobile `ApiClient` adds a bearer header only when a token has been assigned; this document does not infer how a mobile user obtains one.

Evidence: `origin/feature/dashboard:dashboard/src/lib/api.ts`; `origin/feature/backend:backend/src/routes/auth.routes.ts`, `controllers/auth.controller.ts`, `middleware/authenticate.ts`, and `utils/token.ts`; `origin/feature/mobile-app:mobile-app/lib/data/remote/api_client.dart`.

## 8. Express backend to routing service

The authenticated Express routing endpoint prepares a payload and calls the separate Python service. It is available as `POST /api/routes` and the `/api/route` compatibility alias; both require authentication. The FastAPI source validates the Pydantic request, snaps both coordinates to nearest graph nodes, derives excluded edges from supplied closures, then calls A-star. The returned geometry includes the original requested endpoints and graph path points; no runtime integration test is implied.

```mermaid
sequenceDiagram
    autonumber
    actor Caller
    participant Express as Express routing route/controller
    participant Service as RoutingService
    participant DB as Prisma / MySQL
    participant Client as HttpRoutingClient
    participant FastAPI as Python FastAPI /routes
    participant Model as Pydantic RouteRequestPayload
    participant Graph as Synthetic New Delhi graph
    participant Closure as Closure manager
    participant AStar as A-star search

    Caller->>Express: POST /api/routes + Bearer token
    Express->>Express: Authenticate and validate request
    Express->>Service: calculateRoute(input)
    opt avoidRoadClosureIds supplied
        Service->>DB: Find matching road closures
        DB->>Service: Closure records (or lookup fallback)
    end
    Service->>Client: Payload: start, destination, closure IDs/data, algorithm
    Client->>FastAPI: POST {routing base URL}/routes
    FastAPI->>Model: Validate request body
    Model->>FastAPI: Parsed request body
    Note right of Model: Custom RequestValidationError handler returns HTTP 400 with status INVALID_REQUEST before routing calculation.
    FastAPI->>Graph: Get/build default graph
    FastAPI->>Graph: Snap start and destination to nearest nodes
    Graph->>FastAPI: Start/goal nodes and snap distances
    FastAPI->>Closure: Identify blocked edges from supplied closure data
    Closure->>FastAPI: Excluded edges and warnings
    FastAPI->>AStar: Search between snapped nodes with excluded edges
    AStar->>Graph: Traverse eligible edges
    Graph->>AStar: Path and costs
    AStar->>FastAPI: Path / no path, distance, travel time
    alt Path found
        FastAPI->>FastAPI: Build coordinate geometry and add snap distances
    else No path found
        FastAPI->>FastAPI: Build NO_ROUTE_FOUND result
    end
    FastAPI->>Client: RouteResult JSON
    Client->>Client: Validate response fields and coordinate tuples
    Client->>Service: Parsed route result or translated error
    Service->>Express: Result or service error
    Express->>Caller: API response
    Note over FastAPI,Graph: Uses a synthetic New Delhi graph; source evidence does not establish runtime integration.
```

The source sequence is explicit: FastAPI validates the request body through Pydantic, nearest-node snapping occurs before closure edge exclusion, then A* search receives the excluded-edge set. The routing graph is synthetic New Delhi data. The Python module uses A*; it is not the Reinforcement Learning module. The backend-to-FastAPI call is source-connected but has not been described as runtime-tested.

Evidence: `origin/feature/backend:backend/src/routes/routing.routes.ts`, `services/routing.service.ts`, `integrations/routing/httpRoutingClient.ts`; `origin/feature/routing-rl:routing/app.py`, `models.py`, `graph.py`, `closure_manager.py`, and `astar.py`.

## 9. Weather alert retrieval

The backend weather routes are public in the inspected router. A refresh is optional via a query flag; `WeatherService` uses `MockWeatherProvider` when no provider is injected. `HttpWeatherProvider` is implemented, and the service supports provider injection and `setProvider`, but no source construction/selection site for the HTTP provider was found. The diagram therefore shows no normal call to it.

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant Route as Express GET /api/weather/alerts
    participant Controller as WeatherController
    participant Service as WeatherService
    participant Provider as MockWeatherProvider (default)
    participant HttpProvider as HttpWeatherProvider
    participant DB as Prisma / MySQL

    Client->>Route: GET /api/weather/alerts with optional status, severity, refresh query
    Route->>Controller: getAlerts (no auth middleware on this router)
    Controller->>Controller: Validate status and parse refresh flag
    opt refresh=true or refresh=1
        Controller->>Service: getAlerts(refresh=true)
        Service->>Provider: fetchAlerts()
        alt Provider returns configured mock alert list (empty by default)
            Provider->>Service: Raw mock alerts
            loop Each alert with sourceAlertId
                Service->>Service: Normalize severity and freshness
                Service->>DB: Upsert alert
            end
        else Provider fetch raises an error
            Provider->>Service: Throw provider error
            Service->>Service: Return sync error without replacing cached rows
        end
        Note over Service,DB: Alert retrieval continues by querying cached rows after refresh returns.
    end
    Controller->>Service: getAlerts(filters)
    Service->>DB: Read cached alerts ordered by issuedAt
    DB->>Service: Cached alerts
    Service->>Service: Recalculate freshness and apply status filter
    Service->>Controller: items, total, lastRefreshedAt
    Controller->>Client: { success, data, requestId }
    Note over Service,Provider: MockWeatherProvider is the default; live HTTP provider use is unverified.
    Note over Service,HttpProvider: HTTP adapter exists, but no selection site was found; no HTTP-provider request is depicted.
```

The controller accepts status, severity, and refresh query values. The default provider is mock; live external weather retrieval is not asserted. The route also has the `/weather-alerts` compatibility alias.

Evidence: `origin/feature/backend:backend/src/routes/weather.routes.ts`, `controllers/weather.controller.ts`, `services/weather.service.ts`, `integrations/weather/mockWeatherProvider.ts`, and `integrations/weather/httpWeatherProvider.ts`.

## 10. Proposed Bluetooth store-and-forward workflow

The mobile branch contains a mock Bluetooth gateway interface and implementation, but the inspected app wiring does not establish a production Bluetooth transport or connection to report storage/synchronization. The following is a proposed interaction only; dashed arrows mark the unimplemented design.

```mermaid
sequenceDiagram
    autonumber
    actor Reporter
    participant App as Mobile application
    participant Gateway as Proposed Bluetooth transport
    participant Peer as Nearby peer device
    participant Repo as RemoteEmergencyRepository
    participant Store as Local report store
    participant Sync as Existing report sync operation
    participant Backend as Express incident API

    Reporter->>App: Create report while disconnected
    App->>Repo: Submit report in offline mode
    Repo->>Store: Save pending report
    App-->>Gateway: Proposed: hand off payload under a future approved protocol
    Gateway-->>Peer: Proposed: discover/transfer report
    Peer-->>Repo: Proposed: pass received message into report queue
    Repo-->>Store: Proposed: save peer-received report as pending
    opt Connectivity restored
        Store-->>Sync: Proposed: make peer-received report eligible for retry
        Sync->>Backend: Existing API path: POST /api/emergencies
        Backend->>Sync: Acknowledgement or error
        Sync->>Store: Update sync state
    end
    Note over Gateway,Peer: Production discovery, transfer acknowledgement, deduplication, replay protection, and delivery guarantees are not implemented.
```

`MockBluetoothGateway` is the current gateway implementation. Production Bluetooth discovery and peer transfer are not implemented in the audited source. It is not established that a report received from another device would enter `RemoteEmergencyRepository`'s local queue. The existing `retrySyncReport` and `syncPendingReports` methods operate on reports already in that repository; their presence does not establish Bluetooth integration. A future Bluetooth hand-off to the store and retry queue remains proposed only.

Evidence: `origin/feature/mobile-app:mobile-app/lib/services/bluetooth_gateway.dart` and `mobile-app/lib/main.dart`; a source search found `MockBluetoothGateway` only in the gateway file, not in mobile app composition. Existing local retry evidence is in `mobile-app/lib/data/remote/remote_emergency_repository.dart`.

## 11. Proposed AI/ML workflows — four separate modules

None of the four modules below is evidenced as implemented. The dashed flows are proposals only and keep each module's responsibility distinct. A* routing, CRUD-based team assignment, and incident CRUD do not establish any of these modules.

### 11.1 Reinforcement Learning (RL)

```mermaid
sequenceDiagram
    autonumber
    participant Planner as Proposed response environment
    participant RL as Proposed Reinforcement Learning module
    participant Policy as Proposed policy/model
    Planner-->>RL: Proposed state and constraints
    RL-->>Policy: Proposed state observation
    Policy-->>RL: Proposed action
    RL-->>Planner: Proposed action and reward/next-state feedback
    Note over Planner,Policy: Entire RL workflow is proposed; no implementation is evidenced.
```

Responsibility: learn or evaluate response actions from a defined environment. Proposed inputs include state, available actions, constraints, and outcomes; proposed outputs include an action/policy and evaluation metrics. Dependencies and decisions still needed: state/action/reward definitions, safe simulator or data, training/evaluation method, and operational approval. **Status: no implementation evidence.**

### 11.2 User Data Analysis and Report

```mermaid
sequenceDiagram
    autonumber
    participant Sources as Proposed approved data sources
    participant Analysis as Proposed User Data Analysis and Report module
    participant Report as Proposed aggregate report
    participant Consumer as Authorized report consumer
    Sources-->>Analysis: Proposed permitted, minimized records
    Analysis-->>Report: Proposed aggregates, trends, caveats
    Report-->>Consumer: Proposed authorized report delivery
    Note over Sources,Report: Entire analysis/report workflow is proposed; no implementation is evidenced.
```

Responsibility: analyze authorized user/system data and produce aggregate reporting. Proposed inputs include governed, minimized records and time/area filters; proposed outputs include descriptive trends and reports with provenance. Dependencies and decisions: lawful purpose, consent/retention rules, privacy thresholds, access controls, and report definitions. **Status: no implementation evidence.** Incident CRUD and dashboard charts do not establish this module.

### 11.3 Rescue Prioritisation

```mermaid
sequenceDiagram
    autonumber
    participant Incidents as Proposed verified incident inputs
    participant Prioritiser as Proposed Rescue Prioritisation module
    participant Dispatcher as Authorized human dispatcher
    Incidents-->>Prioritiser: Proposed incident and resource context
    Prioritiser-->>Dispatcher: Proposed ranked recommendations with rationale
    Dispatcher-->>Prioritiser: Proposed decision/outcome feedback
    Note over Incidents,Dispatcher: Entire prioritisation workflow is proposed; no implementation is evidenced.
```

Responsibility: rank rescue needs or resource allocation candidates for human review. Proposed inputs include verified incident urgency, resource availability, and constraints; proposed outputs include explainable rankings/recommendations. Dependencies and decisions: policy owner, fairness/safety criteria, resource data quality, override and audit behavior. **Status: no implementation evidence.** CRUD-based assignments are not AI prioritisation.

### 11.4 Central AI Integration

```mermaid
sequenceDiagram
    autonumber
    participant Gateway as Proposed AI integration boundary
    participant RL as Proposed RL module
    participant Analysis as Proposed User Data Analysis and Report
    participant Priority as Proposed Rescue Prioritisation
    participant App as Authorized application consumer
    App-->>Gateway: Proposed authorized request
    Gateway-->>RL: Proposed routed request when applicable
    Gateway-->>Analysis: Proposed routed request when applicable
    Gateway-->>Priority: Proposed routed request when applicable
    RL-->>Gateway: Proposed module result
    Analysis-->>Gateway: Proposed module result
    Priority-->>Gateway: Proposed module result
    Gateway-->>App: Proposed composed response with provenance
    Note over Gateway,App: Central AI Integration is proposed and does not currently orchestrate the separate modules.
```

Responsibility: define a governed integration boundary, orchestration, access control, and provenance across the distinct AI modules. Proposed inputs are authorized, validated requests; proposed outputs are module-specific results with source/status metadata. Dependencies and decisions: service contracts, privacy and security controls, failure behavior, deployment topology, and ownership. **Status: no implementation evidence.** A modular architecture alone does not prove Central AI Integration exists.

## 12. Failure paths and limits

| Path | Source-evidenced behavior | Diagram reference |
| --- | --- | --- |
| Mobile offline mode | Repository marks a report pending and attempts a local upsert without calling the API. | §5 |
| Mobile request/response failure | `ApiClient` throws for network/timeout/HTTP/parse errors; repository catches exceptions and attempts pending local storage. | §5 |
| Local storage failure | In-memory repository list is updated before store save; local store suppresses some file read/write errors. Durable persistence is not guaranteed. | §5 |
| Report validation failure | Backend controller rejects invalid report payload before service creation. | §4 |
| Backend authorization failure | Protected endpoint middleware/service returns authentication or forbidden errors; role restrictions vary by endpoint. | §6–§8 |
| Invalid status transition | Backend service checks transition map and role-specific constraints before the transaction. | §6 |
| No route found | Routing service can return `NO_ROUTE_FOUND` with empty coordinates and warning. | §8 |
| Routing service timeout/unavailable/malformed response | Backend routing client maps these into service errors; routing controller returns the backend error envelope. | §8 |
| Weather provider failure | Refresh returns an error internally and preserves cached records; alert retrieval continues from the database cache. | §9 |
| Dashboard read/filter behavior | The dashboard may show mock records on read failure; its `severity`/`type` filters do not match backend list filter fields. | §6 |
| Bluetooth transfer failure | Production transfer behavior is not implemented/evidenced, so no operational failure contract is claimed. | §10 |
| AI module failure | No module implementation or failure contract is evidenced. | §11 |

## 13. Sequence summary

| Workflow | Current source evidence | Boundary or limitation |
| --- | --- | --- |
| Online mobile report | Remote repository, API client, backend route/controller/service, Prisma writes. | Source-connected; no runtime integration claim. |
| Offline report and retry | Pending state, local store abstraction, sequential per-report retry. | Native file storage and web memory differ; no delivery guarantee or background sync claim. |
| Dashboard review/status update | Dashboard API and Express incident endpoints with service authorization. | Read fallback may display mocks; protected status writes enforce backend rules. |
| Authentication | Dashboard demo user ID to backend token issuance; bearer use on requests. | Controller source shows no password verification; mobile token acquisition is unresolved. |
| Routing | Authenticated Express client calls FastAPI; Python snaps, excludes closure edges, then searches with A*. | Synthetic New Delhi graph; source connection does not prove runtime integration. |
| Weather | Public Express endpoint, cached database reads, mock provider default and optional refresh. | Live provider selection/use is unverified. |
| Bluetooth relay | Mock gateway only. | Proposed production peer transfer and app wiring. |
| RL | None. | Proposed module only. |
| User Data Analysis and Report | None. | Proposed module only. |
| Rescue Prioritisation | None. | Proposed module only. |
| Central AI Integration | None. | Proposed integration boundary only. |

## 14. Open questions

1. What credential verification should protect `/auth/token`, and how should mobile users obtain and refresh tokens?
2. Should online validation and authorization failures be retained as pending reports or surfaced as non-retryable errors? Current repository catch handling does not distinguish them.
3. What storage durability and encryption requirements apply to native local reports, and what persistence is expected for Flutter web?
4. Should pending reports be retried by explicit user action, app lifecycle scheduling, or another mechanism? No background scheduler is established in the inspected mobile source.
5. Which weather provider, credentials, and refresh schedule are intended for deployment? The service defaults to mock data.
6. What are the security, deduplication, consent, and device trust requirements for a future Bluetooth transport?
7. For each AI/ML module, who owns its data, safety policy, evaluation criteria, human override, and deployment decision?
8. Which routing service deployment and backend URL/configuration are intended, and how will runtime health and contract compatibility be verified?

## 15. Related documentation

- [Project overview](../project-overview/PROJECT_OVERVIEW.md)
- [Project scope](../project-overview/PROJECT_SCOPE.md)
- [Software Requirements Specification](../project-overview/SRS.md)
- [System Architecture](SYSTEM_ARCHITECTURE.md)
- [Software Design Specification](SDS.md)
- [Component Diagram](COMPONENT_DIAGRAM.md)
- [Entity-Relationship Diagram](ER_DIAGRAM.md)
- [API documentation](../technical/API_DOCUMENTATION.md)
- [Database documentation](../technical/DATABASE_DOCUMENTATION.md)
- [Security documentation](../technical/SECURITY.md)
- [Bluetooth and offline documentation](../technical/BLUETOOTH_OFFLINE.md)
- [Routing and RL documentation](../technical/ROUTING_RL.md)
- [Documentation inventory](../DOCUMENTATION_INVENTORY.md)

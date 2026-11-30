# ResQ-Safe 360 — Component Diagram

## 1. Document Information

| Field | Value |
|---|---|
| Document title | Component Diagram and Component Relationships |
| Project | ResQ-Safe 360 Disaster Management System |
| Version/status | 1.0 — source-audited; not runtime-verified |
| Purpose | Show the component boundaries, responsibilities, and relationships evidenced by audited source, while separately identifying planned components. |
| Scope | Flutter mobile app, Express backend, Prisma/MySQL, Next.js dashboard, FastAPI routing service, offline storage, Bluetooth mock, disaster intelligence, and four AI/ML modules. |
| Evidence limitation | Components are drawn from separate feature branch snapshots. A source-level connection does not prove runtime integration, deployment, or a tested end-to-end system. |

## 2. Introduction

A component diagram describes major software units, their boundaries, and the dependencies or interfaces between them. For ResQ-Safe 360 it provides a view of how the mobile app, dashboard, main backend, database access, and separate routing service are organized in the audited source.

This document complements the [SRS](../project-overview/SRS.md), which states proposed requirements; the [System Architecture](SYSTEM_ARCHITECTURE.md), which describes system-level context and flows; and the [SDS](SDS.md), which provides design detail. It distinguishes components found in source from mock-only components and target capabilities. Planned components are shown separately and do not indicate implementation.

## 3. Component Diagram Overview

The source-evidenced baseline has two clients: a Flutter/Dart mobile application and a Next.js 14/React 18/TypeScript dashboard. Both contain HTTP client code targeting the Node.js/TypeScript/Express 5 main backend. The backend organizes routes, controllers, Zod validators, services, middleware, Prisma Client, and integrations. Prisma is configured for MySQL. The backend delegates routing requests to a separate Python/FastAPI service using Pydantic models, NetworkX, a synthetic New Delhi graph, and A*.

The mobile app includes mock and remote repository implementations, feature controllers, a location service, a mock photo service, and a local report store. Native report storage uses JSON files; web storage is in-memory. The `BluetoothGateway` interface and `MockBluetoothGateway` exist, but the audited app composition does not wire them to repositories. A backend HTTP weather adapter exists, while the weather service defaults to a mock provider in source; live provider use is not established.

Disaster intelligence, store-and-forward Bluetooth transport, recovery workflows, and four AI/ML modules are target capabilities, not source-evidenced services. They are shown only in planned diagrams.

## 4. Main System Component Diagrams

### 4.1 Client and main backend components — source evidence

This view shows source-level composition and links across separate branch snapshots. Solid connectors indicate dependencies, implementations, or call paths evidenced in source; they do not indicate runtime verification. Dashed connectors are reserved for planned or proposed relationships. Mock components are labelled as mock. The Bluetooth gateway and mock implementation are shown without a connector to app components because app wiring was not found.

~~~mermaid
flowchart LR
    subgraph Mobile[Mobile application — Flutter and Dart]
        Entry[main.dart and AppConfig]
        App[DisasterApp and MaterialApp]
        Screens[Feature screens]
        Controllers[Provider feature controllers]
        RepoContracts[Repository interfaces]
        MockRepos[Mock emergency, alert and route repositories]
        RemoteEmergency[RemoteEmergencyRepository]
        RemoteRepos[Remote alert, route and assistance repositories]
        ApiClient[ApiClient — HTTP/JSON and optional bearer token]
        Location[LocationService — mock or device-backed]
        Photo[MockPhotoService]
        LocalStore[LocalReportStore]
        NativeStore[Native JSON file store]
        WebStore[In-memory web store]
        Pending[Pending local report state]
        Retry[retrySyncReport and syncPendingReports]
        subgraph BTMock[Bluetooth — mock only; no demonstrated app wiring]
            Gateway[BluetoothGateway interface]
            MockBT[MockBluetoothGateway]
            Gateway -->|mock implementation| MockBT
        end
        Entry --> App --> Screens
        Entry --> Controllers
        Screens --> Controllers
        Controllers --> RepoContracts
        Entry -->|configuration selects implementation| MockRepos
        Entry -->|configuration selects implementation| RemoteRepos
        Entry -->|configuration selects implementation| RemoteEmergency
        RepoContracts --> MockRepos
        RepoContracts --> RemoteRepos
        RemoteRepos --> ApiClient
        Controllers -->|Home, report and map dependencies| Location
        Controllers -->|ReportEmergencyController dependency| Photo
        RepoContracts --> RemoteEmergency
        RemoteEmergency --> ApiClient
        RemoteEmergency --> LocalStore
        RemoteEmergency -->|offline or request exception| Pending
        Pending --> LocalStore
        LocalStore --> NativeStore
        LocalStore --> WebStore
        RemoteEmergency --> Retry
        Retry -->|re-invokes createReport| ApiClient
    end

    subgraph Backend[Main backend — Node.js, TypeScript and Express 5]
        Server[server.ts]
        AppExpress[Express app]
        Routes[API route modules]
        ReportEndpoint[POST /api/emergencies report alias]
        ControllersB[Controllers]
        Validators[Zod validators]
        Services[Business services]
        Auth[JWT authentication and role middleware]
        RequestID[Request ID middleware]
        Errors[Not-found and error middleware]
        PrismaClient[Prisma Client]
        WeatherService[WeatherService]
        WeatherInterface[WeatherProvider interface]
        MockWeather[MockWeatherProvider]
        HttpWeather[HttpWeatherProvider]
        RoutingService[RoutingService]
        RoutingClient[HttpRoutingClient]
        Server --> AppExpress
        AppExpress --> RequestID
        AppExpress --> Routes
        AppExpress --> Errors
        Routes --> ControllersB
        Routes --> ReportEndpoint --> ControllersB
        ControllersB --> Validators
        ControllersB --> Services
        Routes -->|selected routes only| Auth
        Services --> PrismaClient
        Services --> WeatherService
        WeatherService --> WeatherInterface
        WeatherService -->|default provider| MockWeather
        MockWeather -->|implements| WeatherInterface
        HttpWeather -->|implements| WeatherInterface
        Services --> RoutingService --> RoutingClient
    end

    subgraph Dashboard[Authority dashboard — Next.js 14, React 18 and TypeScript]
        NextApp[Next.js app]
        Pages[React pages and components]
        DashAPI[Dashboard API client — fetch and bearer token]
        Session[Session/token handling — browser localStorage]
        Leaflet[Leaflet MapComponent]
        MockFallback[Mock-data fallback on request failure]
        NextApp --> Pages
        Pages --> DashAPI
        Pages --> Leaflet
        DashAPI --> Session
        DashAPI -->|on request failure| MockFallback
    end

    ApiClient -->|HTTP/JSON POST| ReportEndpoint
    ReportEndpoint -->|JSON acknowledgement: report ID, status, receivedAt| ApiClient
    ApiClient -->|parsed report acknowledgement| RemoteEmergency
    ApiClient -->|parsed result| RemoteRepos
    DashAPI -->|HTTP/JSON source call| Routes
    HttpWeather -->|configured URL; live use unverified| WeatherEndpoint[External weather endpoint]
~~~

Feature screens include home, emergency report, my reports, incident details, nearby incidents, map, assistance, alerts, profile, and settings. Mock/remote repository selection is configured at the mobile entry point. The mobile Bluetooth mock has no connector from app composition because no such wiring was found.

### 4.2 Persistence and routing components — source evidence

~~~mermaid
flowchart LR
    subgraph API[Express backend services]
        IncidentService[Incident and report services]
        OtherServices[Road closure, assistance, team/assignment, weather and sync services]
        Prisma[Prisma Client]
        RouteService[RoutingService]
        RouteHTTP[HttpRoutingClient]
        IncidentService --> Prisma
        OtherServices --> Prisma
        RouteService --> RouteHTTP
    end

    subgraph Persistence[MySQL persistence]
        MySQL[(MySQL)]
        User[User]
        Incident[IncidentReport]
        History[IncidentStatusHistory]
        Closure[RoadClosure]
        Offer[AssistanceOffer]
        Team[RescueTeam]
        Assignment[RescueAssignment]
        Alert[WeatherAlert]
        Prisma --> MySQL
        RouteService -->|requested closure lookup, when IDs supplied| Prisma
        Incident -->|reporterId optional; on delete SetNull| User
        History -->|incidentId required; on delete Cascade| Incident
        History -->|changedByUserId optional; on delete SetNull| User
        Closure -->|reportedByUserId optional; on delete SetNull| User
        Offer -->|incidentId required; on delete Cascade| Incident
        Offer -->|offeredByUserId required; on delete Cascade| User
        Assignment -->|incidentId required; on delete Cascade| Incident
        Assignment -->|rescueTeamId required; on delete Cascade| Team
        Assignment -->|assignedByUserId optional; on delete SetNull| User
    end

    subgraph Routing[Separate routing service — Python and FastAPI]
        FastAPI[FastAPI application]
        Endpoint[POST /routes endpoint]
        Models[Pydantic request/response models]
        Snap[Coordinate snapping]
        ClosureManager[Closure manager]
        Excluded[Excluded-edge set]
        AStar[A* search — distance or travel-time objective]
        Graph[(Synthetic NetworkX New Delhi graph)]
        Response[Route or no-route response]
        FastAPI --> Endpoint
        Endpoint -->|request body validation| Models
        Models --> Snap
        Snap --> ClosureManager
        ClosureManager --> Excluded
        Excluded --> AStar
        Graph --> Snap
        Graph --> ClosureManager
        Graph --> AStar
        AStar --> Response
    end

    RouteHTTP -->|HTTP POST /routes| Endpoint
    Response -->|JSON route result| RouteHTTP
~~~

The schema relationships shown above reflect Prisma relations. `WeatherAlert` has no relation to another listed model. The backend conditionally fetches closure records for requested IDs and forwards the route payload. The routing service snaps both coordinates, derives blocked edges from supplied closure data, then passes those excluded edges into A*. The graph is synthetic, not a live road network.

### Diagram legend

| Notation | Meaning |
|---|---|
| Solid arrow | Source-evidenced dependency, implementation, data relation, or communication path; not runtime verification. |
| Dashed arrow | Planned or proposed relationship only. |
| Subgraph boundary | Logical component or system boundary; not necessarily a process/deployment boundary. |
| Database model arrow | Solid relation labelled with the Prisma foreign-key optionality and delete behavior; it is not software communication. |

Mock implementations are identified in component labels and are connected with solid arrows where source shows an implementation or selected default. Unwired components have no connector to application components.

## 5. Four Separate AI/ML Components

The modules below are independent proposed components. The audited branches contain no implementation evidence for any of them. The AI diagram is a target concept only; dashed arrows indicate proposed coordination, not existing interfaces or integration.

### 5.1 Reinforcement Learning Module

**Responsibility:** Controlled research and simulation of rescue-allocation policies. Proposed design would define a state, action set, reward, constraints, scenarios, baseline comparison, and evaluation before training.

**Status:** NOT IMPLEMENTED IN AUDITED BRANCHES. No RL environment or trained policy was found. A* is the current source-evidenced routing algorithm and is not reinforcement learning.

### 5.2 User Data Analysis and Report Module

**Responsibility:** Proposed analysis of citizen-submitted reports, potentially including classification, duplicate identification, information-gap detection, and structured summaries.

**Status:** NOT IMPLEMENTED IN AUDITED BRANCHES. Incident CRUD and report storage do not establish this analysis module.

### 5.3 Rescue Prioritisation Module

**Responsibility:** Proposed support for human urgency assessment using incident age, reported severity and evidence, resource needs, and rescue-team capability/availability.

**Status:** NOT IMPLEMENTED IN AUDITED BRANCHES. Existing rescue-team and assignment CRUD is not AI-based prioritisation and does not establish automated dispatch.

### 5.4 Central AI Integration Module

**Responsibility:** Proposed coordination of separately specified AI module interfaces, result routing, error handling, and traceability, if approved.

**Status:** NOT IMPLEMENTED IN AUDITED BRANCHES. No orchestration architecture, model registry, or dedicated implementation was found. The existence of modular source code elsewhere does not imply this component exists.

### 5.5 Planned AI/ML component diagram

~~~mermaid
flowchart LR
    subgraph PlannedAI[Planned AI/ML architecture — all components NOT IMPLEMENTED]
        RL[Reinforcement Learning Module<br/>Rescue-allocation simulation<br/>NOT IMPLEMENTED]
        Analysis[User Data Analysis and Report Module<br/>Report analysis and summaries<br/>NOT IMPLEMENTED]
        Priority[Rescue Prioritisation Module<br/>Human urgency support<br/>NOT IMPLEMENTED]
        Central[Central AI Integration Module<br/>Proposed coordination only<br/>NOT IMPLEMENTED]
        Central -.->|proposed interface, not implemented| RL
        Central -.->|proposed interface, not implemented| Analysis
        Central -.->|proposed interface, not implemented| Priority
    end
~~~

### 5.6 AI/ML component responsibility matrix

| Module | Responsibility | Proposed inputs | Proposed outputs | Dependencies | Implementation status and pending decisions |
|---|---|---|---|---|---|
| Reinforcement Learning | Research rescue-allocation policies in simulation. | Simulated incidents, teams, capabilities, locations, constraints. | Candidate allocation/action and evaluation results. | Approved environment, state/action/reward, baseline, scenarios and metrics. | Not implemented. Formulation, data/scenarios, safety constraints and evaluation remain pending. |
| User Data Analysis and Report | Analyze submissions and produce structured summaries. | Authorized reports and approved reference data. | Possible classifications, duplicate candidates, gaps and summaries. | Data policy, labels, provenance, schema, privacy and human review. | Not implemented. Scope, inputs, outputs, methods and validation remain pending. |
| Rescue Prioritisation | Support human ordering of incidents by urgency. | Incident age, severity/evidence, resource needs and team capabilities/availability. | Reviewable priority support with rationale. | Approved criteria, trusted inputs, human oversight and evaluation. | Not implemented. Criteria, explanations, override and bias review remain pending. |
| Central AI Integration | Coordinate separately approved module interfaces and trace outcomes. | Versioned module requests/results and errors. | Routed results and trace information. | Approved module contracts, authorization and ownership. | Not implemented. No orchestration design or API is approved. |

## 6. Source-Evidenced Component Relationships

“Source-level connection” means relevant code paths or interfaces are present in the audited branch snapshots. It does not mean the connection was executed, tested end to end, deployed, or integrated into a single release.

| Source component | Destination component | Communication | Evidence/status |
|---|---|---|---|
| Flutter remote repositories | Express API routes | HTTP/JSON; mobile `ApiClient` can attach a bearer token if set | Source-level connection across `origin/feature/mobile-app` and `origin/feature/backend`; token acquisition and runtime compatibility unverified. |
| Express services | Prisma Client and MySQL | Prisma database operations | Backend Prisma configuration and schema are source-evidenced; database provisioning/migration execution unverified. |
| Next.js dashboard API client | Express API routes | Browser `fetch`, JSON, optional bearer token | Source-level connection across dashboard/backend branch snapshots; CORS/proxy and runtime compatibility pending. |
| Dashboard pages/components | Leaflet `MapComponent` | React component import/props | Source-evidenced in dashboard branch; map tile runtime not verified here. |
| Remote emergency repository | `LocalReportStore` | Local load/save of report models | Source-evidenced. Native uses JSON files; web uses in-memory store; write failures may be swallowed. |
| Remote emergency repository | Individual report creation endpoint | `retrySyncReport`/`syncPendingReports` call `createReport`, which posts to `/api/emergencies` | Source-evidenced individual retry; no mobile call to backend batch sync endpoint found. |
| Express `RoutingService` / `HttpRoutingClient` | FastAPI `/routes` | HTTP POST with JSON; parsed route response | Source-level connection across backend and routing branches; contract revisions differ and runtime integration is unverified. |
| `WeatherService` | Weather provider interface | Provider abstraction; source defaults to `MockWeatherProvider` | Mock provider is the default in service construction; an HTTP adapter exists, but live provider use is unverified. |
| `HttpWeatherProvider` | Configured external alerts endpoint | HTTP GET `/alerts` | Adapter implementation exists; endpoint configuration and live provider use are unverified. |
| `BluetoothGateway` interface | `MockBluetoothGateway` implementation | Simulated streams, discovery, and send methods | Both are source-evidenced; mobile app composition does not wire the gateway to report repositories. No production transport. |

## 7. Planned Component Relationships

These are target relationships, not current integrations:

- **Bluetooth store-and-forward:** A future mobile communication layer could transfer eligible messages between compatible devices and later submit them to the backend under an approved protocol, deduplication, expiry, acknowledgement, replay-protection, and hop-limit policy. The current gateway is mock-only.
- **Disaster intelligence:** A future analysis capability could relate reports, alerts, hazards, and access conditions with provenance and uncertainty. No hazard relationship model or intelligence service is evidenced.
- **Reinforcement Learning:** A research module could evaluate allocation policies in a controlled simulation against an approved baseline. It must remain separate from the current A* router unless a separately approved design defines a relationship.
- **User Data Analysis and Report:** A future module could analyze approved report data and return reviewable classifications, gaps, or summaries. It is not the incident CRUD service.
- **Rescue Prioritisation:** A future module could provide human-reviewed urgency support. It is not existing assignment CRUD or dispatch.
- **Central AI Integration:** If approved, this module could coordinate separately specified AI interfaces. The dashed connectors below are proposed only.
- **Recovery and rehabilitation:** Future workflows may build on authorized incident and assistance information; their components, data, and lifecycle remain pending confirmation.

~~~mermaid
flowchart LR
    subgraph Current[Source-evidenced platform boundary]
        Backend[Express backend]
        Reports[Incident reports and road conditions]
        Alerts[Weather alerts]
        Backend --> Reports
        Backend --> Alerts
    end
    subgraph Future[Planned or pending capabilities]
        FutureMobile[Future mobile communication layer]
        StoreForward[Bluetooth store-and-forward]
        Intelligence[Disaster intelligence and hazard relationships]
        Recovery[Relief, recovery and rehabilitation workflows]
        RL[Reinforcement Learning]
        UDR[User Data Analysis and Report]
        Priority[Rescue Prioritisation]
        Central[Central AI Integration]
        FutureMobile -.-> StoreForward
        StoreForward -.-> Backend
        Reports -.-> Intelligence
        Alerts -.-> Intelligence
        Reports -.-> UDR
        Intelligence -.-> Priority
        Central -.-> RL
        Central -.-> UDR
        Central -.-> Priority
        Backend -.-> Recovery
    end
~~~

Dashed relationships show possible future data/interface directions only. They do not establish approved APIs, data permissions, model dependencies, or existing integration.

## 8. Component Responsibility Matrix

| Component | Main responsibility | Technology | Implementation status | Evidence or pending confirmation |
|---|---|---|---|---|
| Mobile app entry, screens and controllers | Compose citizen-facing flows and UI state. | Flutter, Dart, Provider | IMPLEMENTED IN SOURCE | `main.dart`, `app.dart`, feature screen/controller tree on `origin/feature/mobile-app`; runtime unverified. |
| Repository interfaces and mock repositories | Abstract report, alert, route, and assistance data operations; provide mock implementations. | Dart | IMPLEMENTED IN SOURCE / MOCK ONLY | Repository interfaces and mock emergency/alert/route repos; mock behavior is not live service data. |
| Remote repositories and API client | Send and parse backend HTTP requests. | Dart, Flutter `http` | IMPLEMENTED IN SOURCE | Remote repository and `ApiClient` source exists; token acquisition and end-to-end contract remain pending. |
| Location service | Provide mock or device-backed location abstraction. | Dart / platform location | PARTIALLY IMPLEMENTED | Mock and device service classes selected by configuration; runtime/platform behavior not verified. |
| Photo service | Supply photo-service abstraction in app composition. | Dart | MOCK ONLY | `MockPhotoService` selected; real upload not established. |
| Local report store | Load/save report data locally. | JSON files on native; in-memory on web | PARTIALLY IMPLEMENTED | Store classes exist; errors are swallowed, web is not durable, background sync absent. |
| Bluetooth gateway | Simulate nearby discovery and message send/receive API. | Dart interface/mock | MOCK ONLY | `BluetoothGateway` and `MockBluetoothGateway` exist; production transport and app-repository wiring are absent. |
| Express application/server | Main HTTP API and middleware boundary. | Node.js, TypeScript, Express 5 | IMPLEMENTED IN SOURCE | `server.ts`, `app.ts`; runtime and deployment unverified. |
| Routes, controllers and validators | Map endpoints, validate requests, shape responses. | Express, TypeScript, Zod | IMPLEMENTED IN SOURCE | Backend `routes/`, `controllers/`, `validators/`; route behavior not runtime-verified. |
| Backend services | Implement incident, closure, assistance, assignment, weather, sync, and routing operations. | TypeScript, Prisma Client | IMPLEMENTED IN SOURCE | Backend `services/`; integration and production behavior unverified. |
| Authentication/request/error middleware | Handle request IDs, JWT auth/roles, and errors. | Express middleware, JWT | IMPLEMENTED IN SOURCE | Credential verification at token issuance remains a security concern; policy is endpoint-specific. |
| Prisma persistence and models | Access configured relational database and represent entities. | Prisma, MySQL | IMPLEMENTED IN SOURCE | Schema and initial migration exist; migration execution/database availability unverified. |
| Web authority dashboard | Present incidents, maps, alerts, closures, teams, and assignments. | Next.js 14, React 18, TypeScript | IMPLEMENTED IN SOURCE | Dashboard branch pages/components; filter and role discrepancies, CORS/proxy pending. |
| Dashboard API/auth client | Fetch backend data, attach token, persist session, fallback to mocks. | TypeScript, browser `fetch`, localStorage | IMPLEMENTED IN SOURCE / PARTIALLY IMPLEMENTED | Mock fallback can populate UI when live requests fail; auth/runtime integration unverified. |
| Leaflet map component | Render incident/closure map view. | React, Leaflet | IMPLEMENTED IN SOURCE | `MapComponent.tsx`; provider/tile runtime unverified. |
| FastAPI routing service | Accept route requests and return route/no-route information. | Python, FastAPI, Pydantic | IMPLEMENTED IN SOURCE | Separate `origin/feature/routing-rl`; integration/runtime unverified. |
| NetworkX graph, closure manager, A* | Snap coordinates, derive excluded edges, and search the synthetic graph. | NetworkX, A* | IMPLEMENTED IN SOURCE | Synthetic New Delhi graph; not live road/traffic data and not a safety guarantee. |
| HTTP weather provider | Adapter to fetch external weather alerts. | TypeScript, HTTP/JSON | PARTIALLY IMPLEMENTED | Adapter exists; service defaults to mock provider; live use is unverified. |
| Disaster intelligence | Relate reports, alerts, and hazards for analysis. | Pending confirmation | PLANNED | No intelligence model/service implementation evidenced. |
| Reinforcement Learning Module | Simulated allocation-policy research. | Pending confirmation | NOT IMPLEMENTED IN AUDITED BRANCHES | State/action/reward, environment, baseline, metrics, and ownership pending. |
| User Data Analysis and Report Module | Analyze authorized reports and produce structured outputs. | Pending confirmation | NOT IMPLEMENTED IN AUDITED BRANCHES | Scope, methods, inputs/outputs, privacy, validation pending. |
| Rescue Prioritisation Module | Support human-reviewed urgency assessment. | Pending confirmation | NOT IMPLEMENTED IN AUDITED BRANCHES | Criteria, rationale, oversight, evaluation pending. |
| Central AI Integration Module | Coordinate separately approved AI module interfaces. | Pending confirmation | NOT IMPLEMENTED IN AUDITED BRANCHES | No orchestration architecture, model registry, or API established. |
| Bluetooth production transport | Exchange and relay messages between devices. | Pending confirmation | PLANNED | Protocol, platforms, security, and real-device validation pending; current implementation is mock only. |
| Recovery and rehabilitation workflows | Support future relief/recovery processes. | Pending confirmation | PLANNED | Workflows, data, roles, lifecycle, and service boundaries pending. |

## 9. Interface and Dependency Summary

- **Mobile to Express:** Remote repositories call `ApiClient`, which sends HTTP/JSON requests to configured backend paths. The client can attach a bearer token when set; mobile token acquisition is not established.
- **Dashboard to Express:** The dashboard API client uses browser `fetch`, may attach a token from session state/localStorage, and returns mock fallback data after request failures. Filter and role contracts differ from backend expectations.
- **Express to persistence:** Backend services use Prisma Client configured for MySQL. Clients do not access the database directly in the source architecture.
- **Express to routing:** `RoutingService` prepares a request and calls `HttpRoutingClient`, which posts JSON to the separate FastAPI `/routes` service and validates essential response fields. The branch snapshots are not runtime-integrated evidence.
- **Mobile to local storage:** `RemoteEmergencyRepository` loads and saves report state through `LocalReportStore`. Native platforms use a JSON file store; web uses an in-memory store. Local-write errors may be swallowed.
- **Mock/remote selection:** `main.dart` chooses mock repositories or remote repositories based on app configuration, defaulting to mock repositories on web or when `USE_MOCK` is set. This is source wiring, not a guarantee that remote calls succeed.
- **Weather dependency:** Backend `WeatherService` depends on a provider interface and defaults to `MockWeatherProvider`; an HTTP provider implementation exists, but live provider selection/use is unverified.

This document does not define additional API schemas. Exact contracts should be taken from the route, validator, controller, service, and client revision in question.

## 10. Known Component-Level Gaps

- Mobile bearer-token support exists, but login/token acquisition is not established.
- Dashboard sends `type` and `severity` filters while the backend query validator accepts `incidentType`, `status`, `since`, `limit`, and `cursor`; dashboard roles also include `VOLUNTEER` and `DISPATCHER`, absent from backend Prisma role enums.
- CORS or same-origin proxy configuration is pending confirmation.
- Offline storage is partial: web storage is in-memory, local file errors may be swallowed, and background synchronization is not established.
- Mobile retries pending reports individually; it does not call the backend batch synchronization endpoint.
- Bluetooth production transport and actual app-to-report-repository integration are absent from audited source.
- No implementation evidence exists for disaster intelligence or the four separate AI/ML modules.
- Routing uses a synthetic New Delhi graph; no live road-network provider or traffic feed is established.
- The source trees are spread across branches. The dashboard-integration and integration branches are README-only in the audited trees; a single integrated release is not evidenced.
- No runtime, end-to-end, deployment, or test verification is established by this document.

## 11. Implementation Status Legend

| Label | Meaning |
|---|---|
| **IMPLEMENTED IN SOURCE** | Relevant source code exists in an audited branch. This does not imply runtime operation, integration, tests, or production readiness. |
| **PARTIALLY IMPLEMENTED** | Some code exists, but important behaviors, contracts, or paths remain incomplete or unverified. |
| **MOCK ONLY** | A simulation/mock implementation exists; production transport/provider behavior is not established. |
| **PLANNED** | A target capability is described, but implementation evidence was not found. |
| **NOT IMPLEMENTED IN AUDITED BRANCHES** | No implementation evidence for that named capability was found in the inspected branches. |
| **PENDING CONFIRMATION** | Source or project decisions do not establish the relevant owner, contract, policy, or deployment choice. |
| **NOT RUNTIME VERIFIED** | Source presence or a connection has not been exercised in a running/integrated environment for this review. |

## 12. References

- [Project Overview](../project-overview/PROJECT_OVERVIEW.md)
- [Software Requirements Specification](../project-overview/SRS.md)
- [Project Scope](../project-overview/PROJECT_SCOPE.md)
- [System Architecture](SYSTEM_ARCHITECTURE.md)
- [Software Design Specification](SDS.md)
- [Sequence Diagrams](SEQUENCE_DIAGRAMS.md)
- [Entity-Relationship Diagram](ER_DIAGRAM.md)
- [API Documentation](../technical/API_DOCUMENTATION.md)
- [Database Documentation](../technical/DATABASE_DOCUMENTATION.md)
- [Bluetooth and Offline Documentation](../technical/BLUETOOTH_OFFLINE.md)
- [Routing and RL Documentation](../technical/ROUTING_RL.md)

These links are relative to this document. A linked document may be incomplete; listing it does not establish that its contracts are finalized.

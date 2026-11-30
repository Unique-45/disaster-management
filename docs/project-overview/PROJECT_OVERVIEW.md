# ResQ-Safe 360 Disaster Management System

## 1. Introduction

ResQ-Safe 360 is the working project name for an integrated disaster-management platform described in the project documentation as the Disaster Management System. Its intended purpose is to help citizens communicate emergency information and help authorized responders and authorities coordinate situational awareness and response. The project is framed for conditions in which roads, electricity, mobile networks, or internet access may be disrupted.

The intended platform brings together a citizen-facing mobile application, backend services and persistent data management, an authority/rescue dashboard, offline and nearby-device communication, disaster alerts, road-aware routing, and response coordination. Artificial intelligence and machine learning (AI/ML) capabilities are part of the proposed direction, but their detailed designs and status differ by module. The project is an academic/prototype effort; documentation does not establish operational deployment, emergency-service integration, or real-world effectiveness.

This overview uses the status terms below to separate evidence from intended scope. A feature described in a specification is not thereby implemented.

### Status terminology

| Status | Meaning in this overview |
|---|---|
| **Implemented (verified)** | Current evidence in the project materials establishes that the capability exists and has been checked. No feature is classified this way solely from a proposed module guide. |
| **In progress** | A current, attributable project record establishes active implementation work. A dated or copied progress note is historical evidence and may not represent current work. |
| **Designed** | A guide or specification describes intended behavior or a proposed architecture; implementation and approval are not implied. |
| **Planned** | The capability is within the project objective, but its detailed design or implementation is not established. |
| **Experimental** | A research or prototype capability to be explored under controlled conditions; it is not a dependable operational feature. |
| **Pending confirmation** | A decision, contract, provider, ownership boundary, or acceptance criterion has not been approved in the available documentation. |

## 2. Project vision

The project vision is to provide one coordinated digital platform for disaster information and response support. Citizens should be able to report incidents and receive relevant information, including when internet access is unavailable. Authorized response personnel should be able to review incoming information, understand its source and freshness, coordinate assistance, and consider route information alongside reported road conditions.

ResQ-Safe 360 is intended to make information status visible. A locally saved report, a Bluetooth-received message, a backend-acknowledged report, an authority-verified incident, and a completed rescue are different events. The platform should communicate these distinctions instead of implying that information has been delivered, verified, or acted upon when the evidence does not support that conclusion.

The longer-term vision includes disaster intelligence and carefully bounded AI/ML support. The project materials do not establish the data, models, validation, or operational controls for those capabilities; they remain planned or pending confirmation as described below.

## 3. Problem statement

Disaster response depends on timely, trustworthy information about incidents, people in need, hazards, available assistance, and access routes. During a disaster, connectivity and infrastructure can be unreliable, reports may be incomplete or duplicated, and road conditions can change. Information can also be stale, unverified, or received through channels that do not confirm delivery to authorities.

A set of separate tools without agreed interfaces can make these conditions harder to manage. For example, a citizen may believe a report has reached responders when it is only stored locally; an operator may see an old road report as current; or a route display may be mistaken for a safety guarantee. The project therefore proposes a connected system with explicit data provenance, synchronization and verification states, access controls, and safe communication of uncertainty.

The project documents identify these needs and propose module responsibilities. They do not establish that a complete integrated system currently solves them.

## 4. Project objectives

The project intends to:

1. Provide a citizen application for emergency/SOS reporting, location-aware information, alerts, and community assistance workflows.
2. Support clear reporting and delivery states, including locally saved, queued, peer-received, server-received, and acknowledged states where the relevant interfaces are agreed.
3. Design offline-first storage and later synchronization that can tolerate retries and avoid duplicate logical reports.
4. Explore Bluetooth-based exchange and store-and-forward communication between compatible nearby devices, subject to platform constraints and real-device validation.
5. Provide authorized authorities and rescue personnel with a dashboard for incident monitoring and response coordination.
6. Represent disaster alerts, reports, road conditions, and routes with relevant source, timestamp, validity, verification, and freshness information.
7. Design road-aware routing and alternative-route handling that considers known closures and communicates uncertainty without promising safety.
8. Support community assistance and rescue coordination while distinguishing an offer of help from an accepted assignment, active response, or confirmed outcome.
9. Investigate disaster intelligence, cascading risk relationships, and AI/ML decision support only after their data, evaluation, safety, and governance requirements are defined.
10. Establish module contracts, security/privacy requirements, tests, and deployment documentation before making integration or operational claims.

These are project objectives, not completion claims.

## 5. Disaster-management lifecycle

The project vision spans several stages of disaster management. The current module guides are most specific about incident reporting and response coordination. Coverage of longer-term stages is less defined.

| Lifecycle stage | Intended platform contribution | Documentation status |
|---|---|---|
| **Risk awareness and mitigation** | Present relevant hazards and road conditions; in future, analyze area-level risk and possible cascading relationships between hazards. | Alert and road-condition display are **designed** in module guides. Risk analysis and cascading-risk modeling are **planned**; data, methods, validation, and owners are **pending confirmation**. |
| **Preparedness** | Provide users and responders with useful warnings and situational information before or during a hazard. | Alert presentation is **designed** at a high level. Preparedness plans, checklists, evacuation workflows, and notification channels are **pending confirmation**. |
| **Response** | Collect emergency reports, communicate through available online/offline paths, support incident review, coordinate rescue/assistance, and present route information. | These workflows are **designed** in mobile, backend, communication, dashboard, and routing guides. Their implementation and end-to-end integration are not established by those guides. |
| **Relief** | Support coordination of assistance and information about immediate needs and available response resources. | Assistance offers and rescue-team coordination are **designed** at a high level. Relief inventory, distribution, eligibility, and delivery workflows are **planned / pending confirmation**. |
| **Recovery** | Support continued incident status and transition toward resolution and recovery information. | Status history and resolution concepts appear in guides, but recovery workflows, long-term case management, and recovery outcomes are **pending confirmation**. |

The platform is not documented as replacing official disaster-management procedures, emergency dispatch, or field command systems.

## 6. Target users and stakeholders

| User or stakeholder | Intended relationship to the platform | Status and boundary |
|---|---|---|
| **Citizens and affected people** | Submit incident/SOS reports, provide location when permitted, receive relevant alerts, view information, and request or offer community assistance. | Citizen mobile workflows are **designed** in the mobile guide. Account lifecycle and exact SOS behavior require confirmation. |
| **Community volunteers** | Share local information or offer assistance where the workflow is enabled. | Assistance concepts are **designed**; volunteer identity checks, qualification, safeguarding, and permissions are **pending confirmation**. An offer must not be represented as a confirmed rescue. |
| **Rescue teams and responders** | Review incidents, coordinate assignments, communicate response progress, and use relevant location/route information. | Rescue coordination is **designed** in backend/dashboard guides. Whether responders use a separate mobile application or the web dashboard is **pending confirmation**. |
| **Government and authorized authority users** | Monitor incidents, alerts, road conditions, and response activity; perform permitted coordination actions. | A web dashboard is **designed** in the dashboard guide. Actual permissions and integration are not verified. |
| **System operators and maintainers** | Configure and maintain services, data sources, integrations, and deployment. | Roles are implied by module ownership and setup guides; operational responsibilities and access boundaries are **pending confirmation**. |
| **External data/service providers** | Potentially provide map, weather, or official warning information. | Provider choices, authorization, licensing, availability, and integration contracts are **pending confirmation**. |

## 7. Main applications

### 7.1 Citizen application

The mobile guide proposes a citizen-facing application for emergency reporting, location capture, incident and alert viewing, nearby information, maps/routes, assistance, settings, and offline-aware status display. Flutter and Dart are the proposed mobile technologies in the main README and mobile guide.

The intended user experience should distinguish a report stored on the device from one acknowledged by the backend. Location may be current, last-known, manually supplied, or unavailable; the guide calls for these states to be represented clearly. Cached and stale alerts should not be presented as live. The project materials also mention an SOS button and, in a historical progress handoff summarized by the documentation inventory, single-tap detailed reporting and double-tap quick distress behavior. Those gesture semantics and their current implementation status require owner confirmation; they are not treated here as verified product behavior.

### 7.2 Rescue team application

The project requires responder-facing workflows, but the available architecture guides describe rescue teams primarily in the context of a web dashboard, backend-supported assignments, and routing/coordination modules. They do not establish a separate native rescue-team application.

For this overview, “rescue team application” refers to the intended responder-facing application experience, whether delivered through the dashboard or a dedicated client. Its form factor, offline capabilities, authentication, assignment acceptance, field updates, and communications are **pending confirmation**. No standalone rescue application is classified as implemented.

### 7.3 Authority/admin dashboard

The dashboard guide proposes a Next.js web application for authorized rescue or authority users. Described capabilities include incident lists and details, maps, filtering, verification/status information, road and route information, weather alerts, rescue teams and assignments, and loading, empty, stale, offline, and error states. Actions such as status changes and team assignment are conditional on approved backend permissions and contracts.

The dashboard guide is an implementation guide, not proof of a deployed dashboard. Role definitions, action permissions, audit requirements, live data connections, and operational procedures remain subject to confirmation and implementation evidence.

## 8. Core system capabilities

### 8.1 Emergency SOS and incident reporting

The proposed citizen workflow captures an incident type, description, severity, time, and location where available; a photo may be optional. The mobile specification calls for validation and honest feedback about whether the report is local, queued, or acknowledged by a server. Backend and dashboard guides describe validation, central handling, status/verification information, and authorized review.

SOS-specific escalation, exact required fields, the meaning of a one-click form versus double-click emergency action, cancellation and duplicate behavior, and any connection to an official dispatch process are **pending confirmation**. No direct emergency-service dispatch is established by the available documentation.

### 8.2 Offline-first functionality

The mobile and backend guides propose saving eligible reports/actions locally when a network is unavailable and synchronizing them when connectivity returns. They call for retry-safe behavior, duplicate handling, timestamps, and explicit synchronization states. The guides discuss local storage and SQLite, but the exact schema and current implementation are not established in this overview.

A local save or queued action does not mean a server has received it. Conflict resolution, queue retention, attachment transfer, sync ordering, and retry policy require an approved contract.

### 8.3 Bluetooth store-and-forward communication

The communication and mobile guides describe best-effort message exchange between compatible nearby devices, with potential queueing and relaying when internet service is unavailable. They call for message validation, expiry, duplicate prevention, bounded relaying, and acknowledgements whose meaning is explicit.

Bluetooth is a proposed communication path, not a delivery guarantee. Platform permissions, background behavior, supported device matrix, security, message envelope, relay rules, and real-device validation are **pending confirmation**. A Bluetooth receipt is distinct from backend receipt and authority review.

### 8.4 Community assistance and reporting

The guides describe nearby incidents and assistance offers. An offer, acceptance, assistance in progress, and completed assistance are separate states. The platform should not imply that a volunteer is trained, vetted, or present unless an authoritative source confirms it.

The eligibility rules, volunteer safety controls, matching process, and coordination responsibilities are **pending confirmation**. These workflows are **designed at a conceptual level**, not verified as operational.

### 8.5 Disaster intelligence

The project objective includes disaster intelligence and area-based risk assessment. The available module documentation discusses displaying incident and alert information, and a historical mobile progress report refers to a risk card; neither establishes an analytical risk assessment capability.

Data sources, geographic aggregation, analytical methods, risk outputs, confidence, validation, update frequency, and user presentation are **planned / pending confirmation**. No intelligence model or effectiveness claim is made here.

### 8.6 Cascading disaster risk relationships

The project intends to consider relationships in which one hazard or disruption may contribute to another (for example, how a hazard may affect access or other response conditions). The available project guides do not specify a cascade model, data representation, causal assumptions, or evaluation approach.

This capability is **planned**. Its terminology, supported hazard relationships, evidence standard, uncertainty representation, data sources, and responsible owner are **pending confirmation**. The overview does not assert that the system currently predicts cascading events.

### 8.7 Rescue coordination

Backend and dashboard guides describe authorized incident status updates, rescue-team assignments, and progress tracking. Mobile and communication guides describe assistance workflows. These are proposed capabilities that depend on shared lifecycle definitions and server-enforced authorization.

Assignment criteria, team availability/capability data, acceptance and reassignment, audit history, escalation, and closure semantics require owner approval. No automated dispatch or confirmed rescue outcome is claimed.

### 8.8 Routing and safety

The routing guide proposes a road-network service with a conventional dynamic A* baseline, road-condition inputs, route costs, and explicit no-route/error handling. The mobile and dashboard guides describe displaying route information and road closures. Alternative routes and blocked-road handling appear in proposed requirements and test scenarios.

The road graph and provider, route objective, closure verification, route freshness, alternative-route ranking, hard safety constraints, and service contract are **pending confirmation**. The project must not label a suggested route “safe” or guaranteed. Reinforcement learning, if pursued, must not override hard safety constraints or direct real emergency response in this prototype.

### 8.9 Relief and recovery

Relief and recovery are part of the requested project direction and the broader disaster-management lifecycle. The available guides discuss assistance offers, rescue teams, assignments, and incident resolution/status, but do not define relief distribution or longer-term recovery functions.

Relief needs, supply/resource tracking, beneficiary processes, recovery case management, and their data/privacy requirements are **planned / pending confirmation**. No relief delivery or recovery service is currently established by the documentation.

## 9. AI/ML overview

The following four modules are presented separately because they represent distinct intended responsibilities. Only the routing/RL guide provides substantive AI/ML-related design material. The other three module names and their interfaces are not established in the available architecture documents and remain **planned / pending confirmation**.

### 9.1 Reinforcement Learning module

The Member 4 routing guide describes reinforcement learning as an optional later experiment after a deterministic routing baseline is established. It calls for a simulation environment, explicit state/action/reward design, comparable scenarios and metrics, and honest reporting if RL does not improve on the baseline. It also cautions against using experimental RL to direct real emergency responders.

Accordingly, this module is **experimental/planned**, not an operational routing capability. The precise environment, formulation, dataset or synthetic scenarios, baseline, safety constraints, evaluation protocol, and success criteria remain **pending confirmation**. No trained model, performance result, or superiority claim is established by this overview.

### 9.2 User Data Analysis and Report module

This proposed module would analyze user-submitted reports or related system data and produce summaries for situational awareness. The available project documents do not define its data inputs, aggregation rules, model, outputs, privacy controls, or validation criteria.

The module is **planned / pending confirmation**. Before design, the team must define permitted data use, de-identification or aggregation requirements, report provenance, uncertainty, bias checks, retention, access controls, and who may consume its outputs. No analysis or automated report-generation implementation is confirmed.

### 9.3 Rescue Prioritisation module

This proposed module would support the ordering or triage of incidents for responder attention. Existing guides describe severity, incident status, rescue-team assignment, and coordination, but do not define an algorithm or approved prioritisation policy.

The module is **planned / pending confirmation**. Priority criteria, data quality requirements, explainability, human review, override and appeal procedures, fairness assessment, audit logging, and integration boundaries must be approved before implementation. It must not be represented as autonomously dispatching responders.

### 9.4 Central AI Integration module

This proposed module would provide a controlled integration point for any approved AI/ML capabilities, keeping their inputs, outputs, versions, and operational boundaries explicit. The available architecture and API documentation does not define this module or its interface.

It is **planned / pending confirmation**. The team must decide whether central orchestration is needed, which modules it may connect, how authorization and data minimization are enforced, how failures and model versions are handled, and whether outputs are advisory only. No central AI service or integration is confirmed.

## 10. High-level system architecture

The following is a **proposed logical architecture derived from the main README and module guides**, not a verified deployment or current implementation diagram.

```mermaid
flowchart LR
    C[Citizen mobile application\nProposed: Flutter/Dart]
    R[Responder experience\nDashboard or separate client: pending confirmation]
    D[Authority/rescue dashboard\nProposed: Next.js]
    B[Backend API and business logic\nProposed: Node.js/Express]
    DB[(Persistent data store\nProposed: MySQL with Prisma)]
    BT[Nearby Bluetooth communication\nProtocol/platform pending confirmation]
    RT[Routing service\nProposed: Python / NetworkX / A* baseline]
    EXT[Map, weather and official alert sources\nProviders pending confirmation]
    AI[Separate AI/ML modules\nPlanned or experimental]

    C -->|Online requests| B
    C <-->|Local/peer exchange when supported| BT
    BT -.->|Later synchronization path to be agreed| B
    D -->|Authorized API access| B
    R -->|Interface and API pending| B
    B --> DB
    B --> RT
    B --> EXT
    B -.->|Approved data/interface only| AI
```

The guides' Member 1–5 assignments are historical team planning. The proposed master SRS §21 assigns development across modules to Codex and reserves high-impact decisions to the project owner. Subject ownership in the documentation inventory identifies authoritative files, not additional developers.

The dashboard is described as calling the backend rather than connecting directly to the database. Exact APIs, event flows, service topology, authentication mechanisms, external-provider integration, and deployment architecture remain **pending confirmation**. The diagram does not assert deployed components.

## 11. Technology stack

Dated source snapshots establish Flutter/Dart mobile, Node.js/Express/TypeScript backend, Prisma/MySQL, Next.js/React/TypeScript dashboard, and Python/FastAPI/NetworkX/A* routing. These are separate remote-branch snapshots, not one tested application or deployment; see the master SRS §2.7 and the technical references.

| Area | Inspected source status | Proposed or unresolved |
|---|---|---|
| Mobile | Flutter/Dart in the audited mobile branch. | Supported devices and end-to-end behavior unverified. |
| Local storage | Native JSON file, web in-memory; no inspected SQLite store. | SRS §20 recommends native encrypted SQLite and conditional web IndexedDB; OD-04 pending. |
| Backend/data | Express/TypeScript and Prisma/MySQL in audited backend branch. | Live database, identity, location-safe schema and integration unverified. |
| Dashboard | Next.js/React/TypeScript source with mock fallback. | Live versus mock UX and backend compatibility need tests. |
| Routing | FastAPI/NetworkX/A* source using synthetic graph. | Approved graph, closure policy, safe presentation and API mapping pending. |
| Bluetooth | Mock gateway only in inspected mobile wiring. | Production transport/device matrix OD-05 pending. |
| AI/ML | Four separate modules are proposed; no module evaluation established. | RL task/baseline, data authority and oversight OD-09/10/18 pending. |
| Deployment | No verified production topology. | OD-17, backup/restore, monitoring and release acceptance pending. |

## 12. Safety, security, privacy, and responsible AI

### Safety and information integrity

- State clearly whether information is locally saved, queued, peer-received, backend-acknowledged, verified, stale, expired, or otherwise uncertain when those states are available.
- A report is not automatically verified. Peer receipt is not backend receipt. An assistance offer is not a confirmed rescue.
- Routes are advisory information, can become stale, and are not a guarantee of safety or continued access.
- Preserve source and time information for alerts, road conditions, reports, and routes where applicable. Do not present a third-party feed as official without verification.
- Do not imply that the platform replaces emergency services or that it has dispatched help unless an approved and evidenced workflow supports that claim.

### Security and privacy

The module guides call for authentication and authorization for protected actions, keeping database credentials and API secrets out of client applications, limiting location sharing, using user permission for location access, and avoiding real personal emergency data in development/test material. These are design principles; a complete security/privacy policy and implementation evidence are not established here.

Data minimization, location precision, photo handling, retention/deletion, encryption, account security, audit access, incident response, and applicable legal or regulatory requirements are **pending confirmation**. Access to responder and authority functions should be defined in an approved role/permission matrix and enforced by the backend.

### Responsible AI/ML

AI/ML outputs should be treated as decision support unless owners approve otherwise. Data provenance, uncertainty, model limitations, human review, auditability, privacy, bias assessment, and reproducible evaluation must be documented before outputs influence prioritisation or routing. Experimental RL should remain isolated from operational response until separately reviewed and approved. No effectiveness, fairness, or safety performance is claimed.

## 13. Project scope and non-goals

### In scope

The intended final scope includes citizen reporting and SOS, user and account capabilities, offline and Bluetooth communication, disaster alerts and intelligence, backend and database services, authority and responder workflows, routing and blocked-road handling, the four separately identified AI/ML modules, inter-module integration, security/privacy, testing, and deployment documentation. Items without a detailed design remain in scope as planned work; absence of branch documentation does not exclude them.

### Non-goals and boundaries

Based on the main README and module guides, the project is not intended to:

- Replace official emergency services, government command systems, or trained field judgment.
- Guarantee that an SOS/report reaches a server or responder, that Bluetooth messages will be delivered, that a route is safe, or that an assistance offer results in rescue.
- Treat unverified citizen reports, peer messages, stale information, or third-party feeds as authoritative without an approved verification process.
- Allow a mobile or dashboard client to access the central database directly; the guides describe backend-mediated access.
- Put routing algorithms or RL logic inside the citizen UI; the mobile guide assigns those responsibilities to a separate service/module.
- Use experimental RL to direct real-world emergency response in this prototype.

External agency integration, autonomous dispatch, regulatory certification, production operational service levels, and long-term relief/recovery case management are not established as current deliverables; their scope is **pending confirmation**.

## 14. Current project status and limitations

The main README and module READMEs describe intended architecture and are not implementation evidence. Separate remote-branch source snapshots support the technology and partial behavior stated below, but not a tested integrated release. Historical test counts remain unverified against current runs. The inventory and master SRS control documentation and requirement status.

| Area | Status supported by available documentation |
|---|---|
| Overall system | **Designed/planned.** No complete integrated-system implementation or deployment is verified by this overview. |
| Citizen app | Flutter/Dart source exists in a separate audited mobile branch; SOS, identity, location and integration gates remain unverified. |
| Backend/database | Express/TypeScript and Prisma/MySQL schema exist in an audited backend branch; live service/database and safe integrated workflow are unverified. |
| Dashboard | Next.js/React/TypeScript source exists in an audited dashboard branch with mock fallback; live integration is unverified. |
| Bluetooth/offline | Native JSON/web memory and explicit retry exist in audited mobile source; Bluetooth is mock-only. Durable sync and real-device delivery are unverified. |
| Routing | FastAPI/NetworkX/A* source exists on a synthetic graph in an audited branch; cross-client and operational route safety are unverified. |
| Reinforcement learning | **Experimental/planned.** Optional after a baseline; no model, result, or operational use is confirmed. |
| User Data Analysis, Rescue Prioritisation, Central AI Integration | **Planned / pending confirmation.** No module-specific design or implementation evidence is established in available project guides. |
| Cascading risk, relief and recovery | **Planned / pending confirmation.** Detailed workflows, data, evaluation, and ownership are not established. |
| Integration, security, testing, deployment | **Designed/planned with open decisions.** Current end-to-end evidence, complete policies, and production deployment details are not established. |

Key limitations include unresolved API and data contracts; unspecified authoritative alert/map providers; mobile/OS and Bluetooth compatibility limits; unverified or stale report and road information; absent route-safety guarantees; incomplete account, security/privacy, risk-analysis, relief/recovery, and AI-module specifications; and a lack of current independently verified end-to-end evidence. The project should communicate these limitations in its interfaces and reports.

## 15. Future development direction

Development should proceed from shared requirements and safety boundaries toward independently testable modules and then verified integration:

1. Confirm the full scope, roles, ownership, SOS semantics, user/account requirements, and incident/alert/assistance lifecycles.
2. Approve shared API, data, authentication/authorization, status, and offline synchronization contracts.
3. Define privacy/security requirements and select authorized alert, weather, and map data sources.
4. Implement and verify core online report flow and dashboard visibility, then local persistence and duplicate-safe synchronization.
5. Specify and validate Bluetooth communication on an agreed device/platform matrix, keeping peer receipt separate from server receipt.
6. Establish a route-service baseline and reproducible road-closure/alternative/no-route tests before considering RL.
7. Define disaster intelligence, cascading-risk, User Data Analysis and Report, Rescue Prioritisation, and Central AI Integration modules with data, uncertainty, privacy, human oversight, and evaluation requirements.
8. Specify responder workflows, relief and recovery scope, and whether a separate rescue-team client is required.
9. Maintain distinct test plans, test cases, and dated test reports; verify claims against current builds and evidence before changing status labels.
10. Document deployment and operational requirements only after target environments, ownership, security controls, and recovery expectations are approved.

A capability should move from **planned** to **designed** when its behavior and interfaces have been reviewed, and to **implemented** only when current implementation evidence supports that status. Experimental AI/ML capabilities should remain explicitly identified as experimental until evaluated and approved for a defined use.

---

**Source basis:** Master SRS, project README, module guides, documentation inventory and the dated source snapshots cited by the technical references. This overview does not independently verify an integrated build, tests, external providers or deployment.

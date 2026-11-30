# ResQ-Safe 360 Disaster Management System

## Project Scope Document

### 1. Document Control

| Field | Value |
|---|---|
| Document ID | PMS-SCOPE-001 (proposed) |
| Version | 0.1 — Draft for review |
| Date | 2026-11-28 |
| Status | Proposed baseline; owner review pending |
| Project name | ResQ-Safe 360; the main README calls it the Disaster Management System |
| Document owner / approver | Pending confirmation |
| Related material | PROJECT_OVERVIEW.md, SRS.md, DOCUMENTATION_INVENTORY.md, main project README |

This document defines intended scope and maturity based on available documentation. It does not establish that software is implemented, integrated, tested, or deployed.

**Status terms:** Implemented (verified) requires current implementation evidence; In progress requires a current attributable record; Designed means described but not necessarily approved or implemented; Planned means intended without sufficient design/evidence; Experimental means controlled research rather than an operational feature; Pending confirmation means an owner decision remains open.

## 2. Project Background

The project documentation describes an integrated disaster-management support platform for situations where roads, electricity, mobile networks, or internet access may be disrupted. It proposes tools for citizens to report emergencies and for authorized responders and authorities to review information, coordinate assistance, and consider changing road conditions.

The documented target combines a citizen mobile application, backend/data services, offline and nearby-device communication, a government/rescue dashboard, alerts, routing, and response coordination. The materials stress that local storage, Bluetooth receipt, backend acknowledgement, verification, assignment, and resolution are different events. Users must not be led to believe that information has reached authorities or help has been dispatched without evidence.

The project is academic/prototype work. Available documents do not establish production deployment, official emergency-service integration, or real-world effectiveness.

## 3. Project Vision

The vision is to provide one coordinated platform for disaster information and response support across citizen, responder, and authority workflows. Citizens should be able to report incidents and receive relevant information; authorized personnel should be able to review reports, understand source and freshness, coordinate assistance, and consider road and route information.

The longer-term vision includes disaster intelligence and carefully bounded AI/ML support. These capabilities require defined data sources, interfaces, safety controls, human review, and evaluation before implementation or operational use. The system is not intended to replace official emergency services or trained decision-makers.

## 4. Project Objectives

The project intends to:

1. Define a citizen application for emergency/SOS and other incident reporting, alerts, location-aware information, and community assistance.
2. Make report origin, synchronization state, verification state, and freshness understandable.
3. Design offline capture and later synchronization, including retry and duplicate handling.
4. Specify and, if feasible, validate Bluetooth store-and-forward communication between compatible devices.
5. Provide authority/responder workflows for incident review, status management, assignment, and response updates.
6. Preserve source and time context for alerts, reports, road conditions, and routes where available.
7. Design road-aware routing and blocked-road/alternative-route handling without promising safety.
8. Define assistance, rescue, relief, and recovery workflows without conflating plans with present capability.
9. Keep four AI/ML modules separate and define their data, interfaces, oversight, and evaluation before use.
10. Produce traceable requirements, contracts, security/privacy guidance, test evidence, and deployment planning.

These are objectives, not completion claims.

## 5. Project Scope

### 5.1 Scope statement

The scope is the design, development, integration, and evidence-based evaluation of a disaster-management support platform. Its intended scope includes citizen, responder, and authority-facing workflows; backend/data services; online and offline communications; disaster information; routing; response coordination; four separately scoped AI/ML modules; security/privacy; testing; and deployment documentation.

A capability does not leave scope because documentation is incomplete. Underspecified items remain Planned or Pending confirmation until an authorized scope decision changes them.

### 5.2 Scope boundaries

- The citizen application is the proposed interface for citizen reporting and information access.
- Responder workflows are in scope; whether they use the dashboard or a separate rescue application is Pending confirmation.
- The backend is the proposed central service boundary. Clients should not access the central database directly.
- Bluetooth and offline behavior are best-effort capabilities subject to device, protocol, and operating-system constraints.
- Routing is advisory; a route is not a safety guarantee.
- Experimental AI/ML is not presumed to operate in live response.
- Relief and recovery are part of the intended lifecycle, but their detailed workflows are Pending confirmation.
- Production operations, service levels, regulatory approval, and official agency integration are not established as current deliverables.

## 6. In-Scope Features

The following describes intended scope and documentation maturity, not verified implementation.

### 6.1 Citizen mobile application

The mobile guide describes a proposed application for emergency reporting, location capture, incident/alert viewing, nearby information, maps/routes, assistance, settings, and offline-aware status. Flutter/Dart are named in the README and guide.

**Maturity:** Designed in module documentation; implementation and integration are not verified here. Supported mobile platforms must reflect the existing repository implementation and require repository verification. The release boundary is Pending confirmation.

### 6.2 Emergency SOS and incident reporting

Guides describe reporting incident type, description, severity, time, location when available, and optionally a photo. Historical progress material summarized in the inventory mentions single-tap detailed reporting and double-tap quick distress, but this is not a current approved product contract.

**Maturity:** General reporting is Designed. Exact SOS gestures, required content, cancellation, accidental activation, escalation, and acknowledgement semantics are Pending confirmation.

### 6.3 User authentication, if approved

Backend/dashboard guides discuss authentication and roles, but do not define a complete citizen account lifecycle.

**Maturity:** General access control is Designed at principle level. Whether registration/login/profile management is included, and its verification, recovery, consent, and deletion rules, are Pending confirmation.

### 6.4 Location and evidence handling

Mobile guidance proposes permission-based current/last-known location, explicit unavailable/manual fallback, and optional photo evidence. Missing or last-known location must not be presented as current.

**Maturity:** Designed at workflow level. Precision, retention, consent, attachment types/limits, offline transfer, and device support are Pending confirmation.

### 6.5 Offline-first functionality

Mobile/backend guides propose saving eligible reports/actions locally and synchronizing when connectivity returns, with retries, duplicate handling, timestamps, and distinct delivery states.

**Maturity:** Designed conceptually. Persistence mechanism, queue ownership, retention, conflict resolution, attachment sync, retry policy, and implementation are not established; details are Pending confirmation.

### 6.6 Bluetooth store-and-forward communication

The communication guide describes nearby message exchange, queueing/relay, validation, expiry, duplicate prevention, and explicit acknowledgements. Bluetooth receipt must remain distinct from backend receipt.

**Maturity:** Designed conceptually. Transport, security, protocol, supported devices, permissions/background behavior, relay limits, acknowledgement types, and real-device validation are Pending confirmation. Delivery is not guaranteed.

### 6.7 Community reporting and assistance

Guides describe nearby incident information and assistance offers. Offer, acceptance, in-progress assistance, and completion are distinct; the system must not imply volunteer qualification or confirmed rescue without evidence.

**Maturity:** Designed at high level. Eligibility, safeguarding, volunteer verification, matching, permissions, and oversight are Pending confirmation.

### 6.8 Authority/admin dashboard

The dashboard guide proposes an authorized web interface for incident lists/details, maps, filtering, status/verification, road/route information, alerts, and team assignments subject to backend permissions.

**Maturity:** Designed in the guide. Dashboard implementation and integration status require repository verification. APIs, role matrix, and audit requirements are not verified and require owner confirmation.

### 6.9 Rescue-team workflows

Guides describe incident review, assignments, and progress tracking. Team availability, capabilities, and field updates are less specified.

**Maturity:** Designed at workflow level. Assignment criteria, acceptance/reassignment, availability, field update flow, escalation, and whether a separate rescue app exists are Pending confirmation.

### 6.10 Disaster alerts and intelligence

Guides discuss displaying weather/disaster alerts with source and freshness. The wider project objective includes disaster intelligence and area-based risk assessment; an alert or risk card alone does not establish analytics.

**Maturity:** Alert presentation is Designed at high level. Providers, alert lifecycle, delivery channels, geography, and freshness rules are Pending confirmation. Area-risk analysis is Planned; data, method, validation, uncertainty, and ownership are Pending confirmation.

### 6.11 Cascading disaster risk

The project intends to consider relationships where one hazard or disruption may contribute to another or change response conditions. No taxonomy, model, evidence standard, or output is defined in the available guides.

**Maturity:** Planned / Pending confirmation. Supported relationships, data sources, uncertainty, validation, and interpretation require owner agreement.

### 6.12 Routing and road safety

The routing guide proposes a road-network service and a conventional dynamic A* baseline; mobile/dashboard guides describe road and route presentation. Alternative routes, closures, and no-route cases appear in proposed scenarios.

**Maturity:** Designed/proposed at high level. Graph/provider, objective, closure verification, alternatives, hard constraints, freshness, interface, and evaluation are Pending confirmation. Routes must not be described as guaranteed safe.

### 6.13 Relief and recovery

Relief and recovery belong to the intended lifecycle. Existing guides mention assistance and response coordination but do not define resource inventories, allocation/delivery, or recovery case management.

**Maturity:** Planned / Pending confirmation. Workflows, roles, resource categories, evidence of delivery, privacy, and recovery lifecycle need agreement.

## 7. Four Separate AI/ML Modules

The main project README and the routing/RL guide provide direction for reinforcement learning and related AI/ML concepts, including a baseline-first, optional experiment and evaluation cautions. They do not establish an implemented AI/ML capability. User Data Analysis and Report, Rescue Prioritisation, and Central AI Integration remain separate planned modules and each needs a dedicated specification. None of the four modules is verified as implemented.

### A. Reinforcement Learning

- **Purpose:** Investigate whether RL can improve a suitable routing/optimization task against an approved baseline.
- **Intended responsibility:** Controlled experiment after a conventional routing baseline; the Member 4 guide calls for environment, state, actions, reward, constraints, scenarios, and comparable metrics.
- **Boundaries:** Research/simulation only unless separately reviewed. RL must not override hard safety rules or direct real emergency response in this prototype.
- **Dependencies:** Approved objective/baseline, environment and scenarios, data or synthetic inputs, reproducible evaluation, safety constraints, owner review.
- **Documentation maturity:** Experimental / Planned. No model or performance result is established.
- **Pending decisions:** Suitability, formulation, data/scenarios, baseline, metrics, acceptance, and any future operational approval.

### B. User Data Analysis and Report

- **Purpose:** Potentially summarize or analyze authorized user-submitted information for situational awareness.
- **Intended responsibility:** A distinct analysis/reporting function, separate from routing optimization, rescue prioritisation, and central orchestration.
- **Boundaries:** Must not convert unverified reports into confirmed facts or expose personal/location data beyond approved purposes. No analytic method is assumed.
- **Dependencies:** Authorized data and purpose, provenance/quality rules, privacy controls, intended users, uncertainty and validation.
- **Documentation maturity:** Planned / Pending confirmation. No dedicated design or implementation evidence is identified.
- **Pending decisions:** Inputs, outputs, methods, aggregation, retention, access, bias/quality checks, validation, ownership, and interfaces.

### C. Rescue Prioritisation

- **Purpose:** Potentially assist authorized personnel in ordering incidents for attention under approved criteria.
- **Intended responsibility:** Distinct prioritisation support; it does not own verification, dispatch, or command unless separately decided.
- **Boundaries:** No autonomous dispatch or final decisions in this baseline. Recommendations require authorized human review.
- **Dependencies:** Approved criteria/authority, current and suitable inputs, role policy, explanation, audit, fairness review, and override controls.
- **Documentation maturity:** Planned / Pending confirmation. Guides discuss severity and coordination but no prioritisation model or policy.
- **Pending decisions:** Criteria, missing/conflicting data, rationale, override, audit, fairness, evaluation, and assignment interface.

### D. Central AI Integration

- **Purpose:** Potentially provide a governed integration boundary for separately approved AI/ML modules and authorized consumers.
- **Intended responsibility:** If approved, expose defined interfaces and preserve output provenance, version, limitations, and availability.
- **Boundaries:** Does not imply a monolithic model or permission to combine data without approval; each AI module retains a distinct purpose and owner.
- **Dependencies:** Approved interfaces, access policy, data minimization, output metadata, failure handling, governance, and monitoring ownership.
- **Documentation maturity:** Planned / Pending confirmation. Existing architecture/API guides do not define it.
- **Pending decisions:** Whether it is needed; module registry/owners; interfaces, authorization, data sharing, versioning, stale/failure handling, audit, and human oversight.

## 8. Out-of-Scope Features

The following are outside the guarantees and claims of this scope baseline. Future inclusion would require explicit approval and evidence.

- Replacing official emergency services, command systems, professional responders, or established procedures.
- Guaranteed SOS delivery to a backend, authority, or responder.
- Guaranteed Bluetooth communication or message relay.
- Guaranteed safe routes or continued road access.
- Autonomous emergency dispatch by software or AI.
- Unverified AI decisions in real-world emergency operations.
- Tracking, locating, or communicating with powered-off or disconnected devices.
- Claims of real-world deployment, official agency integration, field effectiveness, or operational reliability without evidence.
- Assuming external data-provider access, licensing, official status, or availability without confirmation.
- Treating an assistance offer as proof of volunteer qualification, arrival, or completed rescue.

## 9. Stakeholders and Responsibilities

The Member 1–5 rows below preserve the earlier team proposal only. Under the proposed master SRS §21, Codex is the primary development agent across modules; the project owner retains high-impact product, safety, legal, financial and release approvals. Accountable subject roles do not imply additional developers. OD-01–18 remain open.

| Stakeholder/team | Proposed responsibility | Open boundary |
|---|---|---|
| Citizens/affected people | Submit reports, provide permitted location/evidence, view information, use approved assistance workflows. | Account and consent details Pending confirmation. |
| Community volunteers | Provide observations or assistance where enabled. | Eligibility, verification, safeguarding, permissions Pending confirmation. |
| Member 1 — Mobile | Citizen mobile app, reporting UI, location/status display, client integration, offline states, mobile tests. | Flutter is proposed; current implementation unverified. |
| Member 2 — Backend/data/weather |  backend, database, APIs, validation, sync-safe behavior, weather integration, backend tests. | Contracts/providers/status need evidence. |
| Member 3 — Bluetooth/offline | Nearby communication, protocol, queue/relay, acknowledgements, deduplication, expiry, device tests. | Protocol and device matrix Pending confirmation. |
| Member 4 — Routing/rescue/RL | Routing baseline, road conditions, route evaluation, coordination proposals, optional RL. | RL experimental/planned; data/objective need confirmation. |
| Member 5 — Dashboard/integration/testing | Authority/rescue dashboard, integration coordination, cross-module tests, documentation support. | Roles/contracts/current status need confirmation. |
| Project lead/supervisor | Scope, priorities, acceptance, and changes. | Named authority Pending confirmation. |
| Security/privacy reviewer | Review data, location, authorization, security, and responsible AI boundaries. | Assignment Pending confirmation. |
| External providers/agencies | Potential map, weather, alert, notification, or other service inputs. | Selection, authorization, terms, and relationships Pending confirmation. |

## 10. Module Boundaries and Dependencies

| Module | Boundary | Dependencies |
|---|---|---|
| Citizen application | Citizen-facing workflows; no direct database access or embedded routing/RL algorithm. | Approved backend interfaces, permissions, offline storage, optional Bluetooth, alert/map/route contracts. |
| Responder experience | Authorized review, assignment, and field workflows. Separate app versus dashboard role unresolved. | Account/role policy, incident/assignment lifecycle, backend authorization, update/offline contracts. |
| Backend/data | Proposed central validation, coordination, access control, and persistence boundary. | Approved APIs/data contracts and external providers; interfaces to clients and potentially routing. |
| Bluetooth/offline | Nearby transport and bounded relay, separate from central-server receipt. | Mobile integration, message/security contract, device support, expiry/deduplication, eventual sync. |
| Routing | Separate road-network/route capability; clients display returned information. | Road data, closure information, approved objective/safety constraints, output contract. |
| Authority dashboard | Web client using approved backend interfaces, not direct database access. | API, role policy, incident lifecycle, mapping, operational decisions. |
| Alerts/intelligence | Ingestion and presentation of approved external or system information. | Authorized sources, provenance/freshness, geography, notification, analytical requirements. |
| AI/ML | Four distinct modules in Section 7. | Approved data/interfaces, privacy/security, human oversight, evaluation. Central integration itself remains proposed. |
| Testing/integration | Cross-module verification and evidence. | Stable requirements/contracts, environments, synthetic data, build identifiers, device/provider access, owner participation. |

Exact APIs, database schema, message envelope, route schema, and deployment topology are not established here; they are Pending confirmation and belong in owner-reviewed technical documents.

## 11. Project Deliverables

Expected deliverable categories are:

1. Approved scope, overview, SRS, glossary, and requirement traceability.
2. Citizen application for the approved reporting and information workflows.
3. Backend/data services and owner-approved API/database documentation.
4. Authority/rescue dashboard for approved monitoring and coordination workflows.
5. Offline behavior and synchronization documentation/evidence for approved workflows.
6. Bluetooth protocol and, if retained in the release, device-level validation under a stated support matrix.
7. Routing baseline and evidence for closure, alternative-route, and no-route scenarios before claiming route generation.
8. Separate specifications for RL, User Data Analysis and Report, Rescue Prioritisation, and Central AI Integration; implementation/results require separate evidence.
9. Security/privacy and responsible-AI guidance, including open decisions.
10. Traceable test plan, cases, and dated reports.
11. Deployment and user documentation aligned to the actual product and approved target environment.
12. Academic report distinguishing design, implementation, experiments, results, and limitations.

Deliverable categories do not mean the artifacts or features are complete; status should be recorded in the documentation inventory.

## 12. Technology Scope

The master SRS §2.7 and dated technical references establish a source-snapshot baseline, not an integrated release. The current documentation checkout contains module guides. No migration or replacement is approved here.

| Area | Audited source-snapshot evidence | Target or remaining decision |
|---|---|---|
| Citizen app | Flutter/Dart source in origin/feature/mobile-app. | Supported devices and integrated behavior remain unverified. |
| Local persistence | Native JSON-file store and web in-memory store in audited mobile source. | Encrypted SQLite for native and conditional IndexedDB for web are SRS §20 recommendations only; OD-04 pending. |
| Backend and central data | Node.js/Express/TypeScript and Prisma/MySQL in origin/feature/backend. | Identity, roles, location-safe schema and migration decisions OD-02/03/16 pending. |
| Dashboard | Next.js/React/TypeScript in origin/feature/dashboard; mock fallback exists. | Live integration, permissions and source labeling need verification. |
| Routing | Python/FastAPI/NetworkX/A* on a synthetic graph in origin/feature/routing-rl. | Graph/provider, closure policy and client DTO require OD-07/08/15. |
| Bluetooth | Interface and simulated gateway in audited mobile source; no production radio transport established. | Supported protocol/devices/permissions/security OD-05 pending. |
| AI/ML | No verified implementation of the four separately proposed modules in inspected snapshots. | Purpose, data, task-specific baseline and evaluation OD-09/10/18 pending. |
| Testing and deployment | Plans and guides exist; no integrated run or production topology established here. | Test evidence and OD-17 deployment targets pending. |

## 13. Assumptions and Constraints

### Assumptions

- Users may have intermittent/no internet; exact offline release requirements need confirmation.
- Location/Bluetooth depend on device capability, operating-system permission, and user consent.
- External information is used only after provider access and terms are approved.
- Backend-mediated access is the intended pattern for central data.
- Synthetic data is used for development/testing unless protected real-data use is authorized.
- README ownership areas are proposals and should be reconfirmed.

### Constraints

- The project is an academic/prototype effort; do not describe it as deployed or official without evidence.
- There is no guarantee of SOS delivery, Bluetooth connectivity, route safety, information freshness, or response outcomes.
- Citizen and peer reports are not authoritative without an approved verification process.
- Personal data, precise location, photos, credentials, and operational data require protection and approved handling rules.
- Proposed examples are not final APIs, schemas, or contracts until owners approve them.
- Numeric performance, availability, recovery, and quality thresholds are Pending confirmation.

## 14. Project Risks and Dependencies

| Risk/dependency | Potential effect | Scope response |
|---|---|---|
| Unresolved module contracts | Inconsistent data/state/error behavior across clients and services. | Assign contract owners; approve/version interfaces before integration. |
| Network or power loss | Delayed or unavailable reporting and coordination. | Define offline states and limits; do not imply delivery. |
| Bluetooth restrictions/device mismatch | Exchange may fail or be limited to some devices. | Approve support matrix and validate on real devices. |
| Stale, duplicate, or unverified information | Decisions may rely on inaccurate context. | Preserve provenance/time/verification and define freshness/deduplication. |
| Inaccurate road-condition data | Routes may not reflect current access. | Define closure provenance/verification; avoid “safe route” guarantees. |
| External provider terms/availability | Map, alert, or weather features may be unavailable/restricted. | Approve providers and graceful failure behavior. |
| Sensitive data exposure | Privacy/security harm. | Define minimization, access, retention, deletion, and incident handling. |
| Unvalidated or biased AI/ML | Misleading prioritisation or situational summaries. | Keep modules separate; require human oversight and evaluation. |
| Ambiguous assistance/relief status | An offer/allocation could be mistaken for delivery or rescue. | Approve lifecycle and responsible roles. |
| Unclear operations ownership | Incomplete release, monitoring, backup, or recovery. | Assign operator and approve target environment. |
| Historical/unreconciled test claims | Completion may be overstated or irreproducible. | Use dated reports with build, environment, outcome, and evidence. |

## 15. Development Phases and Milestones

This summary follows the proposed master SRS §16. It is sequencing, not a schedule, completion claim or owner-approved release boundary. OD-01 remains pending. Phase 8 integrates only the enabled approved scope.

| SRS phase | Proposed work | Evidence gate |
|---|---|---|
| 1 — Core platform foundation | Identity, roles, contracts, schema safety, basic client/backend foundation. | Credential, authorization, location and contract evidence. |
| 2 — Emergency reporting and rescue coordination | Connected report/SOS, receipt/history, authorized review and assignment. | End-to-end MVP safety gates B-01–B-03 and owner review. |
| 3 — Offline and emergency communication | Durable queue, sync, approved Bluetooth/nearby channels. | Platform/device/receipt tests and OD-04/05. |
| 4 — Disaster intelligence and routing | Providers, freshness, road data and conventional A*. | Data provenance and closure/no-route tests; OD-07/08. |
| 5 — AI/ML | Four independently scoped modules; RL remains experimental. | Module-specific evaluation, human oversight and OD-09/10/18. |
| 6 — Community and reward ecosystem | Assistance, verification, non-monetary ledger, penalty/appeal. | Independent review, atomic ledger and OD-11/12; redemption conditional OD-13. |
| 7 — Relief, recovery and additional services | Learning, missing persons, compensation and recovery. | Authority/privacy/workflow evidence and OD-14. |
| 8 — Integration, testing and deployment | Approved enabled scope, regression, restore, manuals and release review. | Actual run records, rollback and owner release decision OD-17. |

## 16. Acceptance and Completion Criteria

Completion is assessed per requirement and module; mocks or a single client do not establish integrated completion. Proposed project-level criteria:

1. In-scope capabilities have unique, owner-reviewed requirements and recorded maturity.
2. Safety-critical and cross-module decisions are resolved or explicitly accepted as limitations.
3. Delivered modules have documented boundaries and approved dependency interfaces.
4. Citizen reporting communicates local, queued, backend-acknowledged, and verification states accurately where applicable.
5. Approved offline workflows are tested for interruption, restart, retry, and duplicate handling.
6. Bluetooth claims are limited to the supported device matrix and backed by real-device evidence.
7. Dashboard/responder actions use server-enforced authorization and approved state transitions.
8. Alerts and road/route information display available source/freshness context and uncertainty.
9. Routing is evaluated against approved objectives and constraints, including closures and no-route cases; routes are not called guaranteed safe.
10. AI/ML modules remain distinct, with authorized data, human oversight, and reproducible evaluation; experimental outputs are not operational without approval.
11. Personal/location/evidence data handling has security/privacy review before production use.
12. Test results link to requirement IDs, build/commit, environment/device, date, tester, outcomes, and evidence.
13. Deployment is claimed only for an approved environment with documented security, operations, monitoring, and recovery.
14. The academic report separates planned work, design, implementation, experiment, results, and limitations.

Numeric thresholds, device matrix, gates, and approval authority are Pending confirmation.

## 17. Future Scope

Subject to approval and evaluation, future work may include:

- Citizen account lifecycle and secure profile management.
- Preparedness, evacuation information, and notification preferences.
- Area-based disaster intelligence and cascading-risk analysis.
- Separate designs and controlled evaluation for User Data Analysis and Report, Rescue Prioritisation, and Central AI Integration.
- Optional RL experiments after a baseline and reproducible evaluation exist.
- Expanded route alternatives, road-condition verification, and update behavior.
- Relief resource coordination and recovery workflows.
- Additional approved map, weather, alert, notification, or agency integrations.
- Production operations, accessibility, localization, security assurance, and broader device coverage.

These are opportunities, not commitments or completion claims.

## 18. Pending Scope Decisions

Before approving the baseline, owners should decide and record:

1. Scope authority, document approvers, module owners, and acceptance authority.
2. Which intended capabilities are mandatory in the academic deliverable versus later/experimental.
3. Whether registration/login/profile is required and its account lifecycle.
4. Exact one-click SOS and double-click reporting behavior, cancellation, accessibility, and submission meaning.
5. Whether responders use a separate application or dashboard role.
6. Roles, jurisdiction, verification authority, assignment/dispatch/update/resolution workflows.
7. Report categories/fields, attachment policy, location permission/precision/retention.
8. Offline queue ownership, persistence, retry, idempotency, conflict, retention, and attachment synchronization.
9. Bluetooth transport/security, message protocol, platform matrix, relay/expiry, and acknowledgements.
10. Map/weather/official-alert/notification providers, usage terms, and operational availability.
11. Disaster intelligence inputs, methods, evaluation, and uncertainty; supported cascading-risk relationships.
12. Road graph, closure source, route objective, alternatives, constraints, freshness, and evaluation.
13. Whether each AI/ML module is approved, its owner/data/interface, human oversight, and evaluation requirements.
14. Relief needs, resource information, allocation/delivery evidence, and recovery lifecycle.
15. Security/privacy, retention/deletion, consent, encryption, audit, and applicable regulatory review.
16. Quantitative performance, availability, accessibility, recovery, and device targets.
17. Deployment environment, operations owner, monitoring, backup/recovery, and release process.
18. Evidence required to mark a requirement In progress, Implemented, or complete.
19. Supported platforms, versions and major dependencies for the audited Flutter/Dart, Express/TypeScript, Prisma/MySQL, Next.js/React/TypeScript and FastAPI/A* stack. The source snapshot baseline is recorded in Section 12; integrated build and production selections remain unverified. Codex coordinates implementation under master SRS §21, while the project owner approves high-impact technology, safety and release decisions.

Until decisions are made, affected items remain Pending confirmation and must not be described as implemented or approved.

---

**Source basis:** Main project README; PROJECT_OVERVIEW.md; SRS.md; module guides in mobile-app/, backend/, communication/, reinforcement-learning/, and dashboard/; DOCUMENTATION_INVENTORY.md. This document records intended scope and documented maturity only; it does not independently verify implementation, tests, integrations, or deployment.

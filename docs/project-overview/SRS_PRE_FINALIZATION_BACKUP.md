# Software Requirements Specification (SRS)

## ResQ-Safe 360 Disaster Management System

**Document status:** Proposed working baseline for owner review. This SRS defines intended requirements; it does not certify implementation, integration, test results, or deployment.

**Evidence basis:** Project `README.md`, [`PROJECT_OVERVIEW.md`](PROJECT_OVERVIEW.md), available module guides, and the documentation inventory. Module guides frequently describe proposals and examples. Where an interface or behavior is not settled, this SRS marks it **Pending confirmation**.

## Requirement status and interpretation

Each requirement has a unique identifier and is written as a candidate system requirement. Unless specifically stated otherwise, implementation status is **not established** by this SRS. “Designed” means a source document describes the behavior; “Planned” means it is intended but insufficiently specified; “Pending confirmation” means the project owner or module owner must approve a decision. No requirement in this document is marked implemented or in progress.

The word **shall** expresses the proposed requirement if the project approves it. Conditional requirements (for example, “if account registration is enabled”) do not assert that the feature is already supported.

## 1. Introduction

### 1.1 Purpose

This SRS states the proposed functional and non-functional requirements for ResQ-Safe 360. It gives project members, reviewers, testers, and future maintainers a shared basis for scope decisions, interface design, implementation planning, and verification. It also records unresolved decisions so that example behavior in a module guide is not mistaken for an approved system contract.

The SRS is a requirements artifact, not an implementation report. Requirement acceptance, status changes, and changes to scope should be reviewed by the relevant module owners and recorded with evidence.

### 1.2 Project scope

ResQ-Safe 360 is intended to be an integrated disaster-management support platform comprising a citizen application, backend and data services, authority/rescue dashboard, offline and Bluetooth communication, disaster information and alerts, routing, response coordination, and separately scoped AI/ML capabilities. The intended lifecycle includes risk awareness, preparedness, response, relief, and recovery; however, the available guides are most specific about incident reporting and response coordination.

The proposed system is not a replacement for official emergency services, government command systems, trained field judgment, or confirmed dispatch. It must not guarantee message delivery, route safety, volunteer qualification, or rescue outcomes. Specific account lifecycle, real-time service levels, external provider choices, relief/recovery workflows, and AI decisions remain subject to confirmation.

### 1.3 Intended audience

This document is intended for:

- Project and module owners responsible for mobile, backend/data, Bluetooth/offline communication, routing/rescue coordination, and dashboard/integration/testing.
- Software architects and developers defining module responsibilities and interfaces.
- Testers and reviewers creating traceable test plans and acceptance evidence.
- Academic supervisors and assessors reviewing scope, feasibility, safety, and project status.
- Security/privacy reviewers and deployment operators, once those roles are assigned.

### 1.4 Definitions and abbreviations

| Term | Definition for this SRS |
|---|---|
| **Acknowledged by backend** | The backend has returned an acknowledgement under an agreed contract. It does not mean the report has been verified or acted upon. Exact acknowledgement semantics are **Pending confirmation**. |
| **Alert** | A warning or disaster-related information item presented by the system. Source, issue/validity times, and freshness should be preserved where available. |
| **Bluetooth receipt** | A compatible nearby device has received a message according to the approved protocol. It does not imply server receipt. |
| **Cascading risk** | A possible relationship in which one hazard or disruption may contribute to, worsen, or alter another risk. The project has not yet defined supported relationships or a model. |
| **Citizen report / incident report** | Information submitted by a citizen about an emergency, hazard, or other incident. Exact classification and data contract are **Pending confirmation**. |
| **Designed** | Described in a project document, without implying owner approval or implementation. |
| **Experimental** | Intended for controlled investigation; not treated as a dependable operational feature. |
| **Freshness** | An indication of how recent information is, using timestamps and an agreed policy. Thresholds are **Pending confirmation**. |
| **Local-only report** | A report stored on the user’s device but not known to have reached the backend. |
| **RL** | Reinforcement learning, considered as an optional experiment for a suitable routing/optimization problem. |
| **SOS** | An emergency-oriented reporting action. Exact interaction, escalation, and dispatch semantics are **Pending confirmation**. |
| **Store-and-forward** | Holding an eligible message and attempting later transfer or relay when communication becomes available, under approved expiry and duplicate rules. |
| **Unverified report** | A report that has not passed an authorized verification process. Submission or display alone is not verification. |
| **Pending confirmation** | A decision, owner, provider, interface, policy, or acceptance criterion not resolved in available project materials. |

## 2. Overall description

### 2.1 Product perspective

ResQ-Safe 360 is described as a modular system rather than a single application. The project README and module guides propose the following logical relationship:

1. A citizen application captures reports and presents relevant status, alerts, assistance, and route information.
2. A backend provides the central service boundary and coordinates data when network connectivity is available.
3. A persistent data store supports central records and workflows; the README proposes MySQL with Prisma.
4. A Bluetooth/offline module may exchange eligible messages between compatible nearby devices and support later synchronization.
5. A routing service may provide road-aware route information to the backend and clients.
6. An authority/rescue dashboard accesses operational information through agreed backend interfaces.
7. External map, weather, or official alert sources may be integrated when selected and authorized.
8. AI/ML modules are distinct proposed or experimental capabilities and require their own data, interface, safety, and evaluation decisions.

This is a target logical view. The actual service topology, APIs, database structure, deployment arrangement, and integrated behavior are not established by this SRS.

### 2.2 Product objectives

The system is intended to:

- Let citizens submit emergency and non-emergency incident information, including location where available and permitted.
- Make report delivery and verification states understandable.
- Support offline capture and later synchronization, with retry and duplicate handling.
- Explore nearby-device communication when ordinary connectivity is unavailable.
- Present alerts, reports, road conditions, and routes with source and freshness context.
- Support authorized review, incident status management, assignments, and response updates.
- Explore disaster intelligence and AI/ML support under documented uncertainty, privacy, and human-oversight constraints.
- Support independently verified community contributions through a non-monetary points wallet, auditable ledger, fair appeals, and optional privacy-aware recognition; financial redemption remains conditional.
- Provide a basis for testing and deployment planning without claiming operational readiness.

### 2.3 User classes

| User class | Proposed responsibilities | Authorization/status notes |
|---|---|---|
| **Citizen / affected person** | Submit SOS and other incident reports; provide location/evidence where permitted; view relevant alerts and status; request or offer assistance if enabled. | Registration and login are conditional on the approved product scope. Account model and permissions are **Pending confirmation**. |
| **Community volunteer** | Submit relevant observations and offer assistance where enabled. | Verification, qualifications, safeguarding, and role assignment are **Pending confirmation**. An offer is not a confirmed rescue. |
| **Rescue team member / responder** | Review assigned information, accept or update assignments, and provide field updates if authorized. | Whether this class uses the admin dashboard or a separate rescue application is **Pending confirmation**. Exact permissions are not defined. |
| **Authority / administrator / operator** | Monitor incidents and alerts, perform authorized verification/status actions, and coordinate teams. | Roles and least-privilege permissions must be approved; no role matrix is established here. |
| **System operator / maintainer** | Configure and maintain services and approved integrations. | Operational roles, access boundaries, and deployment responsibility are **Pending confirmation**. |
| **External provider** | Potentially supply map, weather, or official warning data. | Provider identity, authorization, licensing, and service agreement are **Pending confirmation**. |

### 2.4 Operating environment

The project guides propose a mobile client, a web dashboard, backend services, persistent storage, optional routing, and nearby Bluetooth communication. Exact supported operating systems, device versions, minimum hardware, browser versions, connectivity assumptions, and production hosting are **Pending confirmation**.

The system is intended to handle variable connectivity and potentially stale or incomplete information. GPS, internet, Bluetooth, and external information services may be unavailable or restricted by a device or environment. The requirements therefore call for explicit error and uncertainty states rather than assuming every dependency is available.

### 2.5 Assumptions and dependencies

The following are planning assumptions, not guarantees:

- A citizen may have access to a supported mobile device; support matrix is **Pending confirmation**.
- Some workflows may be available only when network access exists; offline capabilities depend on approved local storage and synchronization designs.
- Bluetooth communication requires compatible devices, permissions, and a supported transport implementation; device support is **Pending confirmation**.
- Backend-mediated features depend on an available backend and agreed API contracts.
- Routing depends on an approved road-network representation and usable road-condition information.
- Alerts and map/weather information depend on selected, authorized providers and applicable access/usage terms.
- AI/ML capabilities depend on suitable, authorized data and reviewable evaluation methods. No such data source or model is established here.
- Current individual requirement owners and decision authority are **Pending confirmation**; see Section 9 for the project’s proposed role mapping and traceability process.

### 2.6 Constraints

- The system must not be presented as an official emergency service or as a substitute for emergency response procedures.
- A report submission, local save, Bluetooth receipt, backend acknowledgement, verification, assignment, dispatch, and resolution are distinct states.
- Client applications should communicate with the backend rather than connecting directly to the central database, consistent with the dashboard guide.
- Proposed technologies and interface examples are not approved production selections unless confirmed by owners.
- The system must not promise route safety, message delivery, data freshness, volunteer credentials, or rescue outcomes without evidence.
- Personal and precise location information requires permission-aware handling and approved access/retention policies.
- Numerical service levels, availability targets, performance thresholds, and regulatory requirements are **Pending confirmation**.

### 2.7 Existing technology baseline and implementation boundaries

The inspected repository source establishes the following technology baseline: Flutter/Dart mobile application; Node.js/Express/TypeScript backend; Prisma with MySQL; Next.js/React/TypeScript dashboard; and a separate Python/FastAPI routing service using A*. These source areas were inspected as separate branch snapshots; their presence does not establish a deployed or integrated runtime. This SRS does not recommend migrating or replacing these technologies.

The inspected mobile offline store uses JSON-file storage on native platforms and in-memory storage on Web, which differs from the SQLite description in the root README. Bluetooth source includes a mock gateway; this does not establish production Bluetooth peer transport. The routing service uses a conventional A* approach and synthetic graph; A* is not Reinforcement Learning. These are implementation observations, not guarantees or requirements that imply current operational readiness. Proposed features below remain requirements until implemented and verified.

## 3. Functional requirements

### 3.1 Requirement notation

The requirements below are **proposed**. Maturity terms use the definitions in **Requirement status and interpretation** above; they do not imply implementation.

No functional requirement is marked implemented. Requirements should be refined with module owners before being baselined for implementation or acceptance testing.

For compatibility with the existing SRS, existing requirement tables retain their established identifiers and maturity columns. Unless a row explicitly states otherwise, its priority is **TBD**, its owner is **Pending confirmation**, and unresolved dependencies or detailed acceptance thresholds remain **Pending confirmation**. A requirement statement is intended to be verifiable; owners should add explicit acceptance criteria and dependency links when baselining it. Newly added requirements provide these fields in their notes where practical. No proposed team role in another document constitutes an assigned owner.

### 3.2 FR-CIT — Citizen application

| ID | Proposed requirement | Maturity / notes |
|---|---|---|
| **FR-CIT-01** | If citizen registration and login are included in the approved release scope, the system shall provide an account access workflow and shall restrict access to account-specific information to the authenticated user and authorized roles. | **Planned / Pending confirmation.** Registration, identity checks, recovery, profile fields, and authentication mechanism are undefined. |
| **FR-CIT-02** | The citizen application shall allow a user to submit an SOS/emergency report containing the incident information agreed by the project, with time and location included when available and permitted. | **Designed.** The mobile guide describes incident type, description, severity, time, location, and optional photo; exact required fields and SOS escalation semantics are **Pending confirmation**. |
| **FR-CIT-03** | If both SOS entry interactions are retained, the system shall provide a single-click form workflow and a distinct double-click quick-SOS workflow as specified in FR-SOS-05 and FR-SOS-06. | **Planned / Pending confirmation.** Exact interaction mapping and owner approval remain outstanding. |
| **FR-CIT-04** | The citizen application shall allow submission of a non-emergency incident or hazard report using the incident categories and validation rules approved by the project. | **Designed at general reporting level.** Category set and distinction from SOS are **Pending confirmation**. |
| **FR-CIT-05** | The application shall request location permission before accessing protected device location and shall communicate whether a report uses current, last-known, manually provided, or unavailable location information. | **Designed.** Exact permission prompts, precision, retention, and fallback behavior are **Pending confirmation**. |
| **FR-CIT-06** | The application shall allow a user to submit a report without current GPS when the approved workflow permits, and shall not present missing or last-known location as a current fix. | **Designed.** Whether each report type may omit location is **Pending confirmation**. |
| **FR-CIT-07** | Where evidence attachments are enabled, the application shall allow an authorized user to attach an optional photo or other approved evidence to a report and shall communicate attachment failure separately from report status. | **Designed** for optional photos in the mobile guide; supported file types, limits, upload/offline behavior, and retention are **Pending confirmation**. |
| **FR-CIT-08** | The application shall display available report status and distinguish local save, pending synchronization, backend acknowledgement, verification, and resolution when those states are supplied by the approved contract. | **Designed.** Canonical state names, transitions, and acknowledgement meaning are **Pending confirmation**. |
| **FR-CIT-09** | The application shall display relevant disaster alerts and their source, issue/validity time, and freshness state when that information is supplied by an approved source. | **Designed at presentation level.** Alert providers, notification channels, and freshness thresholds are **Pending confirmation**. |
| **FR-CIT-10** | The application shall support user notification preferences and notification delivery only if those channels and preferences are approved; it shall expose an unavailable, stale, or failed-delivery state where known. | **Planned / Pending confirmation.** Channels, opt-in rules, receipts, and retry policy are undefined. |
| **FR-CIT-11** | Where community assistance is enabled, the application shall let a user view assistance-related information and submit an assistance request or offer according to the approved workflow. | **Designed at conceptual level.** Eligibility, matching, safety, and permissions are **Pending confirmation**. |
| **FR-CIT-12** | The application shall distinguish an assistance offer from acceptance, active assistance, and confirmed completion, and shall not label an offer as a rescue. | **Designed.** The detailed lifecycle is **Pending confirmation**. |
| **FR-CIT-13** | The application shall communicate whether displayed reports, alerts, and routes are current, cached, stale, expired, or unknown when the approved data provides the necessary timestamps or validity information. | **Designed.** Thresholds and unknown-state rules are **Pending confirmation**. |

### 3.3 FR-RES — Rescue and responder workflows

| ID | Proposed requirement | Maturity / notes |
|---|---|---|
| **FR-RES-01** | The system shall provide authorized responders with access to incidents relevant to their role or assignment, subject to an approved access-control policy. | **Designed at role/workflow level.** Assignment visibility and role rules are **Pending confirmation**. |
| **FR-RES-02** | The system shall allow an authorized responder to review available incident information, including its reported time, location where available, status, verification state, and relevant history. | **Designed.** Exact information and visibility rules are **Pending confirmation**. |
| **FR-RES-03** | The system shall support creation, viewing, acceptance, update, reassignment, and closure of rescue assignments only as allowed by an approved workflow and role policy. | **Designed at high level.** State transitions and permitted actors are **Pending confirmation**. |
| **FR-RES-04** | The system shall represent assignment progress separately from incident verification and incident resolution. | **Designed.** Canonical states and transition rules are **Pending confirmation**. |
| **FR-RES-05** | Where team availability or capabilities are maintained, the system shall present the available information to authorized coordinators and shall indicate when it is missing or stale. | **Planned / Pending confirmation.** Availability/capability definitions and update responsibility are not specified. |
| **FR-RES-06** | The system shall allow authorized responders to submit field updates related to an assignment or incident where the approved workflow supports such updates. | **Planned / Pending confirmation.** Update categories, attachment support, offline handling, review, and audit rules are undefined. |
| **FR-RES-07** | The system shall preserve the distinction between a responder update, an authority-verified fact, and a confirmed outcome. | **Designed in safety principles.** Verification responsibility and evidence criteria are **Pending confirmation**. |
| **FR-RES-08** | The responder experience shall be delivered through an approved client, either the authority dashboard or a separate rescue-team application. | **Pending confirmation.** The available guides describe a dashboard but do not establish a standalone responder app. |

### 3.4 FR-ADM — Authority/admin dashboard

| ID | Proposed requirement | Maturity / notes |
|---|---|---|
| **FR-ADM-01** | The dashboard shall present incidents available to the signed-in authority user according to the approved role and access policy. | **Designed.** Authentication, filtering by jurisdiction, and access rules are **Pending confirmation**. |
| **FR-ADM-02** | The dashboard shall provide incident list and detail views and shall present available incident status, verification state, report time, location, and update history. | **Designed.** Exact fields and history policy are **Pending confirmation**. |
| **FR-ADM-03** | Where valid location information is available, the dashboard shall provide a map-oriented view and shall identify incidents for which location is unavailable or unmappable. | **Designed.** Map provider and coordinate contract are **Pending confirmation**. |
| **FR-ADM-04** | The dashboard shall allow authorized users to search or filter incidents using only criteria supported by the approved interface and data contract. | **Designed.** Search fields, filter set, and pagination are **Pending confirmation**. |
| **FR-ADM-05** | The dashboard shall allow an authorized user to record an incident verification decision only when the backend authorizes that role and the decision is supported by the agreed workflow. | **Designed.** Verification states, evidence threshold, and responsible roles are **Pending confirmation**. |
| **FR-ADM-06** | The dashboard shall allow authorized status updates only through the approved backend workflow and shall display rejected or unavailable actions clearly. | **Designed.** State machine, error behavior, and permissions are **Pending confirmation**. |
| **FR-ADM-07** | The dashboard shall support rescue-team assignment actions only when those actions are exposed by the approved backend contract and permitted for the signed-in role. | **Designed.** Assignment rules and team data are **Pending confirmation**. |
| **FR-ADM-08** | The system shall enforce role-based authorization on the server for protected dashboard actions; hiding a control in the user interface alone shall not constitute authorization. | **Designed as a security requirement.** Role matrix and authentication design are **Pending confirmation**. |
| **FR-ADM-09** | The dashboard shall display relevant source, timestamp, freshness, and verification information where supplied, and shall distinguish missing/unknown values from confirmed values. | **Designed.** Exact display policies and thresholds are **Pending confirmation**. |
| **FR-ADM-10** | The system shall record an audit history for protected verification, status, and assignment actions when those workflows are enabled. | **Designed at principle level.** Audit contents, retention, access, and tamper controls are **Pending confirmation**. |
| **FR-ADM-11** | The dashboard shall provide loading, empty, stale/offline, and error states rather than presenting unavailable data as current. | **Designed** in the dashboard guide. Exact behavior and refresh policy are **Pending confirmation**. |

### 3.5 FR-OFF — Offline functionality and synchronization

| ID | Proposed requirement | Maturity / notes |
|---|---|---|
| **FR-OFF-01** | When the approved client supports offline reporting, it shall store eligible reports locally when the backend cannot be reached and shall identify them as local-only or pending synchronization. | **Designed.** Durable storage and supported report types are **Pending confirmation**. |
| **FR-OFF-02** | The client shall retain queued eligible reports/actions until they are synchronized, rejected, expired, or removed according to an approved retention and lifecycle policy. | **Designed at high level.** Queue retention, deletion, and expiry behavior are **Pending confirmation**. |
| **FR-OFF-03** | The client and backend shall support retry of eligible submissions after transient failure without representing an unsuccessful attempt as backend acknowledgement. | **Designed.** Retry classification, backoff, and acknowledgement contract are **Pending confirmation**. |
| **FR-OFF-04** | The system shall prevent repeated transmission of the same logical report or action from creating unintended duplicate logical records, using an owner-approved idempotency/deduplication contract. | **Designed.** Key generation, scope, persistence, and server behavior are **Pending confirmation**. |
| **FR-OFF-05** | The system shall define how conflicts between local queued changes and backend state are detected and resolved, and shall not silently discard conflicting user or responder updates. | **Planned / Pending confirmation.** Conflict model and resolution authority are unspecified. |
| **FR-OFF-06** | The client shall expose the best-known delivery state separately for local save, queued transmission, peer receipt, backend receipt, and backend acknowledgement where those channels are enabled. | **Designed.** State names and authoritative sources are **Pending confirmation**. |
| **FR-OFF-07** | The synchronization process shall preserve relevant creation/update timestamps and source information so that delayed data is not misrepresented as newly created or current. | **Designed.** Timestamp authority and clock-skew handling are **Pending confirmation**. |
| **FR-OFF-08** | The system shall define behavior for application restart, interrupted synchronization, unavailable attachments, and partial synchronization before claiming offline synchronization is complete. | **Planned / Pending confirmation.** Exact recovery semantics are unspecified. |
| **FR-OFF-09** | The offline client shall persist approved queued payloads and transfer metadata across application restart on every platform advertised as durable; where Web or a platform cannot meet that guarantee, it shall disclose the limitation before relying on the queue. | **Priority:** Must for offline scope; **Status:** Proposed. **Dependencies:** platform storage/security decision. **Acceptance:** restart tests retain queued items or the unsupported platform is clearly excluded. **Owner:** Pending confirmation. |
| **FR-OFF-10** | Retryable items shall use an approved bounded exponential-backoff and expiry policy, preserving the logical submission ID; permanent validation/authorization failures shall stop automatic retry and be shown for review. | **Priority:** Must; **Status:** Proposed / Pending decision. **Dependencies:** backend error/idempotency contract. **Acceptance:** transient failures retry without duplicate central records; permanent failures do not loop. **Owner:** Pending confirmation. |
| **FR-OFF-11** | Synchronization shall report per-item and attachment-level outcomes, including partial success and conflicts, and retain unresolved data for authorized user or operator action. | **Priority:** Must; **Status:** Proposed. **Dependencies:** attachment and conflict contract. **Acceptance:** failed attachments and conflicting updates remain visible and recoverable. **Owner:** Pending confirmation. |
| **FR-OFF-12** | The offline queue shall prioritize messages according to an approved safety policy and enforce retention, storage quota, protection, and expiry without silently discarding an unacknowledged emergency item. | **Priority:** Must; **Status:** Proposed / Pending decision. **Dependencies:** safety, storage and privacy policy. **Acceptance:** quota/expiry test records reason and user-visible outcome; emergency priority follows approved rules. **Owner:** Pending confirmation. |

### 3.6 FR-BT — Bluetooth communication

| ID | Proposed requirement | Maturity / notes |
|---|---|---|
| **FR-BT-01** | The communication module shall exchange only approved message types between compatible nearby devices when operating-system permissions and device capabilities permit. | **Designed conceptually.** Supported platforms, transport, message types, and permissions are **Pending confirmation**. |
| **FR-BT-02** | The module shall queue eligible messages for later delivery or relay according to approved store-and-forward rules, and shall expose queueing separately from receipt. | **Designed conceptually.** Queue ownership, limits, and relay policy are **Pending confirmation**. |
| **FR-BT-03** | The module shall reject or stop relaying messages that are expired under the approved expiry policy. | **Designed conceptually.** Expiry source, duration, clock skew, and behavior are **Pending confirmation**. |
| **FR-BT-04** | The module shall detect previously processed logical messages and avoid duplicate processing or duplicate logical reports in accordance with the shared deduplication contract. | **Designed conceptually.** Identity and deduplication scope are **Pending confirmation**. |
| **FR-BT-05** | Acknowledgements shall state exactly what they confirm, such as transport-level receipt by a peer; they shall not imply backend receipt, authority review, or rescue dispatch unless separately confirmed. | **Designed safety requirement.** ACK types and message contract are **Pending confirmation**. |
| **FR-BT-06** | The module shall validate incoming messages and enforce approved size, format, expiry, relay, and security constraints before storage or relay. | **Designed conceptually.** Validation rules and security controls are **Pending confirmation**. |
| **FR-BT-07** | The module shall communicate permission denial, unsupported device capability, disconnection, and unsuccessful delivery distinctly where the platform exposes those conditions. | **Planned / Pending confirmation.** Platform behavior and user-visible error taxonomy are unspecified. |
| **FR-BT-08** | The project shall define a supported-device and real-device verification matrix before describing Bluetooth communication as operational. | **Planned.** Matrix and acceptance criteria are **Pending confirmation**. |
| **FR-BT-09** | Peer exchange shall establish approved device trust and protect message confidentiality/integrity, with key management and replay protection defined before sensitive messages are exchanged. | **Priority:** Must; **Status:** Proposed / Pending decision. **Dependencies:** threat model, key custody, protocol. **Acceptance:** untrusted/tampered/replayed payloads are rejected and audited without exposing content. **Owner:** Pending confirmation. |
| **FR-BT-10** | Discovery and transfer shall report permission denial, unsupported hardware/OS, background-execution suspension and transfer interruption distinctly; unsupported operation shall not be represented as an attempted delivery. | **Priority:** Must; **Status:** Proposed. **Dependencies:** supported-device matrix. **Acceptance:** real-device cases show correct failure and receipt state. **Owner:** Pending confirmation. |
| **FR-BT-11** | Store-and-forward shall enforce approved message priority, expiry, hop/relay limits, duplicate suppression and battery/resource limits while retaining source and receipt provenance. | **Priority:** Must; **Status:** Proposed / Pending decision. **Dependencies:** protocol and power policy. **Acceptance:** expired/replayed/out-of-policy messages are not relayed and battery test meets approved budget. **Owner:** Pending confirmation. |
| **FR-BT-12** | A peer receipt shall include only evidence of that peer's transport acceptance; later gateway/backend acknowledgements shall be correlated to the same logical message without upgrading earlier receipts retroactively. | **Priority:** Must; **Status:** Proposed. **Dependencies:** receipt/identity contract. **Acceptance:** peer-only path never displays server receipt; later server receipt is distinct and auditable. **Owner:** Pending confirmation. |

### 3.7 FR-INT — Disaster information and intelligence

| ID | Proposed requirement | Maturity / notes |
|---|---|---|
| **FR-INT-01** | The system shall ingest external disaster, weather, map, or other situational information only from sources selected and authorized by the project. | **Planned / Pending confirmation.** Provider identities, licensing, and interfaces are unresolved. |
| **FR-INT-02** | For externally sourced information, the system shall retain and present available source and time metadata, including issue/validity information where supplied by the source. | **Designed at high level.** Normalized representation and required metadata are **Pending confirmation**. |
| **FR-INT-03** | The system shall determine and display stale, expired, or unknown freshness states using a policy approved for each information class. | **Designed at high level.** Thresholds and clock authority are **Pending confirmation**. |
| **FR-INT-04** | The system shall present approved disaster alerts to relevant users or operators through approved client channels, without presenting peer reports as official warnings. | **Designed at presentation level.** Geography, audience, notification delivery, update/retraction, and official-source verification are **Pending confirmation**. |
| **FR-INT-05** | The system shall represent cascading-risk relationships only when the project has approved the relationship types, supporting evidence, uncertainty, and intended use. | **Planned / Pending confirmation.** No cascade model or data contract is established. |
| **FR-INT-06** | The system shall distinguish observed reports, external-source alerts, and analytical inferences in the user-facing presentation wherever such classes are provided. | **Planned.** Classification vocabulary and display rules are **Pending confirmation**. |
| **FR-INT-07** | If alert notification is enabled, the system shall classify approved emergency, warning, and informational categories and target recipients according to approved severity and geographic rules. | **Proposed / Pending confirmation.** Severity taxonomy, geographic precision, eligibility, preferences, and channels are TBD. |
| **FR-INT-08** | The system shall preserve alert source, validity, freshness, update, and cancellation state and shall expose stale or failed notification delivery where known. | **Proposed / Pending confirmation.** Trusted sources, thresholds, update lineage, and channel receipts are TBD. |

### 3.8 FR-ROUTE — Routing and safety

| ID | Proposed requirement | Maturity / notes |
|---|---|---|
| **FR-ROUTE-01** | The routing capability shall use an approved representation of the road network and shall identify the source/version or freshness of that network when available. | **Designed/proposed.** Road graph and data provider are **Pending confirmation**. |
| **FR-ROUTE-02** | The system shall represent road closure or blockage information with provenance and freshness sufficient for the approved routing policy. | **Designed at high level.** Road segment identity, verification, confidence, and update rules are **Pending confirmation**. |
| **FR-ROUTE-03** | The routing service shall calculate a route only according to an approved route objective and input contract, and shall return a documented no-route or unavailable result when it cannot produce a valid route. | **Designed/proposed.** A* baseline is described in the routing guide, but interface and objective are **Pending confirmation**. |
| **FR-ROUTE-04** | Where more than one acceptable route is available and the approved service supports alternatives, the system shall provide alternative route information without implying that any option is guaranteed safe. | **Planned / Pending confirmation.** Ranking, count, and comparison criteria are unspecified. |
| **FR-ROUTE-05** | The routing service shall not return a route that violates an approved hard safety constraint, including a road condition that the approved policy classifies as prohibited. | **Designed as a safety objective.** Hard constraints and authoritative closure policy are **Pending confirmation**. |
| **FR-ROUTE-06** | The client shall display route generation time and relevant road-data freshness or uncertainty when supplied by the routing service. | **Designed.** Metadata contract and thresholds are **Pending confirmation**. |
| **FR-ROUTE-07** | The system shall distinguish invalid requests, unavailable routing data/service, and absence of a valid route using approved response semantics. | **Designed in routing guide at conceptual level.** Exact interface is **Pending confirmation**. |
| **FR-ROUTE-08** | Route recalculation shall occur only under an approved trigger and shall make clear when a displayed route is no longer based on the latest available information. | **Planned / Pending confirmation.** Triggers and client behavior are unspecified. |

### 3.9 FR-AI — Separate AI/ML modules

The requirements in this section are deliberately separate. Each module requires an approved purpose, data boundary, interface, human-oversight policy, and evaluation plan before implementation or operational use.

#### 3.9.1 Reinforcement Learning module

| ID | Proposed requirement | Maturity / notes |
|---|---|---|
| **FR-AI-RL-01** | If the project proceeds with RL, it shall define a controlled environment, state, action space, transition behavior, reward, constraints, and evaluation scenarios before training or reporting results. | **Experimental / Planned.** The routing guide recommends this sequence; exact formulation is **Pending confirmation**. |
| **FR-AI-RL-02** | Any RL routing experiment shall be compared with an approved baseline under the same documented scenarios and metrics, and results shall include limitations and negative outcomes. | **Experimental / Planned.** A* is suggested as a baseline in module guides; metrics and protocol are **Pending confirmation**. |
| **FR-AI-RL-03** | An experimental RL policy shall not bypass hard safety constraints or be used to direct real emergency response unless separately reviewed and explicitly approved. | **Proposed safety requirement.** The routing guide advises simulation-only evaluation; any later operational approval is outside this baseline. |

#### 3.9.2 User Data Analysis and Report module

| ID | Proposed requirement | Maturity / notes |
|---|---|---|
| **FR-AI-UDR-01** | If a User Data Analysis and Report module is approved, it shall produce only the analysis outputs and summaries authorized for its defined users and purpose. | **Planned / Pending confirmation.** Inputs, outputs, users, and methods are not defined in the available guides. |
| **FR-AI-UDR-02** | Before processing user data for analysis, the module shall have approved data-use, minimization, privacy, provenance, retention, and access rules. | **Planned / Pending confirmation.** Governance and data scope are unspecified. |
| **FR-AI-UDR-03** | Any analytical output shall identify its data timeframe and limitations and shall distinguish inference from observed or verified facts. | **Proposed safety requirement.** Output format, uncertainty representation, and validation are **Pending confirmation**. |

#### 3.9.3 Rescue Prioritisation module

| ID | Proposed requirement | Maturity / notes |
|---|---|---|
| **FR-AI-RP-01** | If a Rescue Prioritisation module is approved, it shall provide prioritisation support only under criteria approved by the responsible authority and documented for review. | **Planned / Pending confirmation.** Criteria, inputs, and decision authority are undefined. |
| **FR-AI-RP-02** | A prioritisation output shall not automatically constitute verification, assignment, dispatch, or a final decision; an authorized human role shall remain responsible unless a separate approved policy states otherwise. | **Proposed safety requirement.** Human workflow and override policy are **Pending confirmation**. |
| **FR-AI-RP-03** | The project shall define how priority recommendations are explained, reviewed, overridden, audited, and assessed for data quality and bias before operational use. | **Planned / Pending confirmation.** No model, criteria, or review protocol is established. |

#### 3.9.4 Central AI Integration module

| ID | Proposed requirement | Maturity / notes |
|---|---|---|
| **FR-AI-CORE-01** | If a Central AI Integration module is approved, it shall expose only owner-approved interfaces between explicitly named AI/ML modules and authorized system consumers. | **Planned / Pending confirmation.** The module is not defined in existing architecture documents. |
| **FR-AI-CORE-02** | The module shall preserve the identity/version and provenance of AI/ML outputs and shall communicate unavailable, stale, or failed module results without presenting them as current facts. | **Planned.** Metadata contract and module lifecycle are **Pending confirmation**. |
| **FR-AI-CORE-03** | The module shall enforce the approved authorization and data-minimization rules for every AI/ML input and output it handles. | **Planned / Pending confirmation.** Trust boundaries, owners, and integration pattern are undefined. |

### 3.10 FR-REC — Relief and recovery

| ID | Proposed requirement | Maturity / notes |
|---|---|---|
| **FR-REC-01** | If relief workflows are included, the system shall allow authorized users to record or review assistance needs using categories and procedures approved by the project. | **Planned / Pending confirmation.** Need categories, eligibility, verification, and responsible roles. |
| **FR-REC-02** | If resource information is maintained, the system shall present its source, last update, availability status, and responsible owner where those data are provided. | **Planned / Pending confirmation.** Resource types, data ownership, and update workflow are undefined. |
| **FR-REC-03** | If relief allocation or distribution is included, the system shall distinguish a recorded need, an approved allocation, an in-progress delivery, and confirmed receipt according to an approved workflow. | **Planned / Pending confirmation.** Allocation rules, evidence, privacy, and audit requirements are unspecified. |
| **FR-REC-04** | If recovery workflows are included, the system shall support authorized updates to recovery-related status without erasing the incident and response history. | **Planned / Pending confirmation.** Recovery scope, lifecycle, retention, and data model are unspecified. |

### 3.11 FR-INTG — Cross-module integration

| ID | Proposed requirement | Maturity / notes |
|---|---|---|
| **FR-INTG-01** | Each module-to-module interaction shall use an interface approved by the owners of the producing and consuming modules. | **Designed as a project integration rule.** Interface inventory and owners are **Pending confirmation**. |
| **FR-INTG-02** | The system shall keep status, error, timestamp, identity, and provenance semantics consistent across clients and services where those concepts are shared. | **Designed at principle level.** Canonical vocabulary and schemas are **Pending confirmation**. |
| **FR-INTG-03** | Client applications shall obtain central data through approved backend interfaces rather than direct database access. | **Designed** in the dashboard/backend guides. Exact API contracts are **Pending confirmation**. |
| **FR-INTG-04** | Integrations shall handle unavailable dependencies and report partial failure without claiming that an incomplete operation succeeded. | **Designed as resilience guidance.** Retry, timeout, and partial-success semantics are **Pending confirmation**. |

### 3.12 FR-SOS — SOS notification and delivery

| ID | Proposed requirement | Priority / status / dependencies / acceptance / owner |
|---|---|---|
| **FR-SOS-01** | If SOS notifications are approved, the system shall identify and notify nearby citizens who are eligible under an approved geographic, consent, and notification policy. | **Priority:** Must (safety); **Status:** Proposed / Pending confirmation. **Dependencies:** location quality, notification provider, eligibility policy. **Acceptance:** eligible recipients and selection rationale are auditable; no delivery is implied without channel evidence. **Owner:** Pending confirmation. |
| **FR-SOS-02** | The system shall provide SOS notification events to authorized rescue teams and administrators through approved channels. | **Priority:** Must (safety); **Status:** Proposed / Pending confirmation. **Dependencies:** identity/roles, notification/event interfaces, dashboard. **Acceptance:** events are addressed only to authorized recipients and each attempt/result is recorded. **Owner:** Pending confirmation. |
| **FR-SOS-03** | The system shall expose channel-specific notification states, including pending, delayed, failed, attempted, and acknowledged states, and shall distinguish provider acceptance, device delivery, display, and user acknowledgement where the channel reports them. | **Priority:** Must (safety); **Status:** Proposed / Pending confirmation. **Dependencies:** provider receipts and event/audit contract. **Acceptance:** each state names its evidence boundary; missing receipts remain unknown rather than reported as delivered. **Owner:** Pending confirmation. |
| **FR-SOS-04** | The SOS interaction shall reduce accidental activation through an owner-approved confirmation/cancellation and duplicate-prevention policy, while keeping the approved quick-SOS workflow usable. | **Priority:** Must (safety); **Status:** Pending decision. **Dependencies:** UX/accessibility review and SOS policy. **Acceptance:** approved interaction outcomes, cancellation, and duplicate behavior are specified and testable. **Owner:** Pending confirmation. |
| **FR-SOS-05** | A single-click SOS action shall open the emergency reporting form, allow selection of an approved emergency category and entry of available details, and support approved evidence and location handling. Opening the form alone shall not be reported as a submitted report or successful delivery. | **Priority:** Must (safety); **Status:** Proposed / Pending confirmation. **Dependencies:** FR-CIT-02, FR-CIT-05–07, approved categories and form behavior. **Acceptance:** the action opens the form; the UI distinguishes form-opened from saved, transmitted, backend-acknowledged, verified, or dispatched. **Owner:** Pending confirmation. |
| **FR-SOS-06** | A double-click quick-SOS action, if retained, shall initiate the approved quick-SOS workflow using only available and validated information; it shall not fabricate missing coordinates or provenance. The workflow shall distinguish local save, communication attempt, channel receipt, backend receipt, and recipient acknowledgement. | **Priority:** Must (safety); **Status:** Proposed / Pending confirmation. **Dependencies:** FR-SOS-03–04, FR-CIT-05–08, FR-COM-01–06 and approved quick-SOS data policy. **Acceptance:** each state is shown only with evidence for that boundary; unavailable location/provenance remains unavailable; accidental activation, cancellation, duplicate prevention, and accessibility follow owner-approved policy. **Owner:** Pending confirmation. |

### 3.13 FR-COM — Communication paths and acknowledgement boundaries

| ID | Proposed requirement | Priority / status / dependencies / acceptance / owner |
|---|---|---|
| **FR-COM-01** | Internet-connected clients shall submit and retrieve central records through approved backend interfaces. | **Priority:** Must; **Status:** Proposed; source interface compatibility is not established. **Dependencies:** backend contract, authentication, network. **Acceptance:** central server receipt is shown only after the approved backend response. **Owner:** Pending confirmation. |
| **FR-COM-02** | If direct local Wi-Fi communication is approved, the system shall specify the local endpoint, discovery/reachability assumptions, authorization, data handling, and local acknowledgement independently of internet access. | **Priority:** TBD; **Status:** Proposed / Pending confirmation. **Dependencies:** local network and security design. **Acceptance:** a local service receipt is labeled local and is not treated as gateway/server receipt. **Owner:** Pending confirmation. |
| **FR-COM-03** | If an emergency Wi-Fi gateway is approved, it shall durably queue eligible messages and forward them to the central backend when connectivity permits, with retry, expiry, duplicate, and failure handling defined. | **Priority:** TBD; **Status:** Proposed / Pending confirmation. **Dependencies:** gateway operation, durable storage, identity/security, sync contract. **Acceptance:** gateway receipt and later backend receipt are separately recorded. **Owner:** Pending confirmation. |
| **FR-COM-04** | Bluetooth peer relay, if approved and implemented, shall preserve message identity, provenance, expiry, integrity, relay limits, and duplicate handling. | **Priority:** TBD; **Status:** Proposed / Pending confirmation; a mock is not production transport. **Dependencies:** device/OS support and approved protocol. **Acceptance:** peer receipt identifies the peer and does not imply gateway/backend receipt or official acceptance. **Owner:** Pending confirmation. |
| **FR-COM-05** | The system shall keep direct local Wi-Fi, emergency gateway, Bluetooth peer relay, and internet-based communication as distinct paths with separately defined acknowledgement boundaries. | **Priority:** Must (safety); **Status:** Proposed. **Dependencies:** shared lifecycle vocabulary and client interfaces. **Acceptance:** receipt on any one path cannot be displayed as receipt on another path or official acceptance. **Owner:** Pending confirmation. |
| **FR-COM-06** | Eligible local, gateway, and relayed messages shall synchronize to the central backend under an approved idempotent contract when connectivity is available. | **Priority:** Must for approved offline scope; **Status:** Proposed / Pending confirmation. **Dependencies:** FR-OFF, API compatibility, queue ownership. **Acceptance:** central backend acknowledgement is associated with the relevant record and is distinct from local/peer/gateway receipt, verification, assignment, or dispatch. **Owner:** Pending confirmation. |

### 3.14 FR-ASSIST — Community assistance and verification

| ID | Proposed requirement | Priority / status / dependencies / acceptance / owner |
|---|---|---|
| **FR-ASSIST-01** | Where citizen assistance offers are enabled, the system shall allow only owner-approved low-risk categories and shall clearly prohibit dangerous rescue activities outside authorized and appropriately qualified response workflows. | **Priority:** Must (safety); **Status:** Proposed; confirmed project policy restricts dangerous activities. **Dependencies:** safety policy, category/role model. **Acceptance:** prohibited activity is not offered as an eligible task, and guidance does not imply volunteer training. **Owner:** Pending confirmation. |
| **FR-ASSIST-02** | When an offer is accepted or assistance starts, the system shall notify authorized rescue-team and administrator recipients using approved channels and record channel-specific delivery states. | **Priority:** Must; **Status:** Proposed / Pending confirmation. **Dependencies:** FR-SOS notification infrastructure, identity/roles. **Acceptance:** notification attempt, delay, failure, and acknowledgement are distinguishable. **Owner:** Pending confirmation. |
| **FR-ASSIST-03** | The assistance lifecycle shall distinguish offer, acceptance, start, completion submission, independent verification, dispute/unable-to-verify, and closure. | **Priority:** Must; **Status:** Proposed / Pending confirmation. **Dependencies:** verification policy, audit history. **Acceptance:** a contributor cannot verify their own claim; completion submission alone is not verified completion. **Owner:** Pending confirmation. |
| **FR-ASSIST-04** | If a recipient is unconscious or unreachable, the system shall support an approved alternative verification procedure that does not require the contributor to verify their own claim. | **Priority:** Must (safety/fairness); **Status:** Proposed / Pending confirmation. **Dependencies:** evidence standards, independent verifier, appeal policy. **Acceptance:** alternative evidence, verifier, and decision are recorded; unavailable victim confirmation is not treated as proof by itself. **Owner:** Pending confirmation. |
| **FR-ASSIST-05** | Assistance offers, their verification, and their closure shall remain separate from official rescue assignments, dispatch, and incident resolution. | **Priority:** Must; **Status:** Proposed. **Dependencies:** lifecycle/state contracts. **Acceptance:** completing or verifying an offer cannot automatically assign a rescue team or resolve an incident. **Owner:** Pending confirmation. |

### 3.15 FR-OBS — Community observations

| ID | Proposed requirement | Priority / status / dependencies / acceptance / owner |
|---|---|---|
| **FR-OBS-01** | The system shall support owner-approved structured community observations, including applicable water levels, blocked/flooded roads, fire/smoke, damage, shelter capacity, and utility/communication disruption. | **Priority:** Should; **Status:** Proposed / Pending confirmation. **Dependencies:** domain categories, API/data contract. **Acceptance:** each observation has a defined category and applicable measurement/unit fields; a general incident is not silently treated as every observation type. **Owner:** Pending confirmation. |
| **FR-OBS-02** | An observation shall retain its source, observation time, location provenance, and location accuracy when supplied; missing values shall remain unavailable rather than be fabricated. | **Priority:** Must; **Status:** Proposed. **Dependencies:** location contract and storage. **Acceptance:** current, last-known, manual, and unavailable location states remain distinguishable on readback. **Owner:** Pending confirmation. |
| **FR-OBS-03** | Where evidence is enabled, the system shall associate approved evidence with the observation and expose attachment upload/availability separately from report or observation receipt. | **Priority:** Should; **Status:** Proposed / Pending confirmation. **Dependencies:** media storage, privacy, offline sync. **Acceptance:** attachment state and evidence reference are auditable; no unavailable upload is represented as attached. **Owner:** Pending confirmation. |
| **FR-OBS-04** | Authorized reviewers shall be able to record verification, correction, duplicate/related-record decisions, expiry or cleared status, and a non-destructive history for observations. | **Priority:** Must; **Status:** Proposed / Pending confirmation. **Dependencies:** reviewer roles, history/audit, category policy. **Acceptance:** contributor and reviewer actions remain attributable; original observations are not silently overwritten. **Owner:** Pending confirmation. |
| **FR-OBS-05** | User interfaces shall distinguish citizen observations from verified official information and shall identify stale, expired, disputed, and unknown-provenance observations where applicable. | **Priority:** Must (safety); **Status:** Proposed. **Dependencies:** FR-ADM verification, freshness policy. **Acceptance:** an unverified observation is not presented as an official warning or confirmed condition. **Owner:** Pending confirmation. |

### 3.16 FR-VER — Verification, rewards, and penalties

| ID | Proposed requirement | Priority / status / dependencies / acceptance / owner |
|---|---|---|
| **FR-VER-01** | The system shall award points for useful local disaster information only after an authorized independent verification and usefulness decision. | **Priority:** Should; **Status:** Proposed / Pending confirmation. **Dependencies:** verification criteria, role separation, ledger. **Acceptance:** report submission alone does not create reward points. **Owner:** Pending confirmation. |
| **FR-VER-02** | The system shall use a distinct process to reward independently verified genuine assistance. | **Priority:** Should; **Status:** Proposed / Pending confirmation. **Dependencies:** FR-ASSIST verification and reward policy. **Acceptance:** offer/acceptance alone creates no reward; a contributor cannot approve their own reward event. **Owner:** Pending confirmation. |
| **FR-VER-03** | The system shall support pending, verified, rejected, disputed, and unable-to-verify decisions for applicable claims, with evidence, responsible reviewer, rationale, and appeal/review history. | **Priority:** Must; **Status:** Proposed / Pending confirmation. **Dependencies:** claim-specific policies, audit. **Acceptance:** uncertainty and dispute are not silently converted to rejection or verification. **Owner:** Pending confirmation. |
| **FR-VER-04** | The system shall not automatically penalize honest mistakes, rejected reports, or unverifiable claims; any deliberate-fraud penalty shall require evidence, independent review, notice, dispute/appeal, and audit. | **Priority:** Must (fairness); **Status:** Proposed / Pending confirmation. **Dependencies:** legal/policy review and appeals process. **Acceptance:** no automatic deduction is triggered solely by rejection, uncertainty, or inability to verify. **Owner:** Pending confirmation. |

### 3.17 FR-WAL — Points and monetary ledger boundaries

| ID | Proposed requirement | Priority / status / dependencies / acceptance / owner |
|---|---|---|
| **FR-WAL-01** | If a reward-points feature is approved, the system shall maintain an auditable reward-points ledger and history with pending, available, deducted, and redeemed point states. | **Priority:** Should; **Status:** Proposed / Pending confirmation. **Dependencies:** FR-VER, identity, audit and reversal policy. **Acceptance:** displayed point balances reconcile to authorized ledger entries and reversals. **Owner:** Pending confirmation. |
| **FR-WAL-02** | Reward points shall not be represented as monetary currency unless a separate approved conversion contract exists; any monetary/payment ledger shall remain distinct from the reward-points ledger. | **Priority:** Must; **Status:** Proposed. **Dependencies:** project-owner, finance/legal, accounting and API decisions. **Acceptance:** point balances and monetary balances are separately identified and auditable. **Owner:** Pending confirmation. |
| **FR-WAL-03** | Conversion, redemption for money, or withdrawal shall remain disabled/out of scope unless project-owner approval, committed funding, legal/compliance review, and an approved payment provider are established. | **Priority:** TBD; **Status:** Pending decision. **Dependencies:** all listed approvals, identity/KYC and dispute controls where applicable. **Acceptance:** no user-facing promise or monetary transaction exists without recorded approvals and verified payment integration. **Owner:** Pending confirmation. |

The following requirements extend this dedicated module. All rules, point amounts, bounds, conversion rates, and financial policies are **[PENDING OWNER DECISION]**. The verification and ledger invariants are proposed safety requirements, not evidence of implementation.

| ID | Proposed requirement | Priority / dependencies / acceptance |
|---|---|---|
| **FR-WAL-04** | An approved reward policy shall enumerate eligible contribution categories: useful incident reports, verified observations, reliable information sharing, approved assistance, eligible task completion, and privacy-permitted useful missing-person sightings. It shall specify category-specific eligibility, evidence, minimum/maximum points, calculation, caps, and effective dates. | Should; FR-VER, FR-MP/privacy. Accept only policy-matched, independently verified contributions; missing policy yields no credit. |
| **FR-WAL-05** | Each submitted contribution shall retain contributor, source record, category, submission time, verification reference, policy version, and status; the same eligible source/action shall not generate more than one confirmed reward. | Must; identity, source records, deduplication. Duplicate or replayed submissions return the existing decision/transaction without extra credit. |
| **FR-WAL-06** | The points wallet shall expose pending, available, lifetime-earned, redeemed-if-enabled, and reversed totals calculated from authorized ledger entries, with clear definitions preventing double counting. | Must; ledger semantics. Recalculation from the ledger equals displayed balances, including after corrections. |
| **FR-WAL-07** | Every credit, hold, debit, redemption, reversal, or correction shall be an immutable, attributable transaction linked to a source, verifier/authorizer, rule version, time, status, and reason; balances shall not be directly edited. | Must; transactional storage and audit. Concurrent/retried operations produce at most one authorized entry per logical event and reconcile after failure. |
| **FR-WAL-08** | The contributor shall be able to view permitted transaction history and the reason/status of pending, rejected, disputed, credited, and reversed rewards without viewing protected reviewer or third-party data. | Should; access policy and ledger. Unauthorized wallet access is denied and history matches ledger. |
| **FR-WAL-09** | A confirmed credit shall follow an approved independent verification and eligibility decision; a rejected, disputed, or unable-to-verify contribution shall not create available points. | Must; FR-VER. Submission or offer alone cannot increase available points. |
| **FR-WAL-10** | A reversal or correction shall reference the original transaction, preserve it, record authority and rationale, prevent an unauthorized negative or double reversal under the approved policy, and notify the contributor. | Must; correction/appeal policy. Replay does not duplicate reversal and original entry remains auditable. |
| **FR-WAL-11** | Redemption, vouchers, withdrawal, monetary conversion, or other financial benefit shall remain disabled until all approvals in FR-WAL-03 plus tax/compliance, fraud controls, secure processing, dispute handling, and transaction reconciliation are evidenced. | Must; legal/funding/provider decisions. Calls and UI cannot execute or promise a payout before enablement. |
| **FR-WAL-12** | If redemption is approved, a request shall reserve eligible points, record provider/reference and outcome, release or finalize the reservation exactly once, and keep points and money ledgers separate. | Conditional; FR-WAL-11. Failed/duplicate provider callbacks cannot consume points twice or imply payment. |
| **FR-WAL-13** | Reward-related notifications shall reflect actual contribution, verification, credit, rejection, reversal, appeal, and conditional redemption states and expose channel-specific failure separately. | Should; FR-SOS-03 notification contract, ledger. A notice cannot say “credited” before committed ledger credit. |

### 3.17.1 FR-PEN and FR-LB — Penalty, appeal, contribution profile and leaderboard

| ID | Proposed requirement | Priority / dependencies / acceptance |
|---|---|---|
| **FR-PEN-01** | Only a documented finding of deliberate fabrication, manipulated evidence, false completion, coordinated abuse, or repeated verified misuse may enter penalty review; honest error, rejection, or missing verification alone shall not establish fraud. | Must; evidence and approved policy. Such non-fraud states never automatically trigger a penalty. |
| **FR-PEN-02** | An authorized reviewer independent of the contributor and original disputed decision shall record evidence, rationale, conflict-of-interest check, proposed action, notice, and approval before a warning, restriction, or point reversal takes effect. | Must; role separation, owner-approved action schedule. Missing evidence/approval prevents penalty. |
| **FR-PEN-03** | Affected users shall receive an explanation and a tracked appeal opportunity; the appeal reviewer shall be independent of the challenged decision, and any correction shall preserve the full history. | Must; appeal policy and privacy. Appeal reference, status, decision, and any ledger correction are traceable. |
| **FR-PEN-04** | The system shall prevent reward/penalty reviewers from approving their own contribution, their own penalty decision, or a decision where an approved conflict rule applies. | Must; identity/role policy. Server-side authorization rejects conflicting actions and audits the attempt. |
| **FR-LB-01** | If enabled, a contribution profile and monthly/overall leaderboard shall use only eligible verified contributions and approved point totals; pending/disputed items and reversals shall follow approved tie/ranking rules. | Could; FR-WAL ledger and ranking policy. Recomputed rankings reconcile with eligible ledger entries. |
| **FR-LB-02** | Public recognition shall require approved visibility/privacy settings and shall never expose incident details, precise locations, missing-person data, or protected evidence. | Must if enabled; consent/privacy policy. Opt-out and restricted profiles are excluded from public views. |

### 3.18 FR-LEARN — Disaster Safety Learning Centre

| ID | Proposed requirement | Priority / status / dependencies / acceptance / owner |
|---|---|---|
| **FR-LEARN-01** | If the Learning Centre is approved, it shall support owner-reviewed safety materials in approved formats, which may include short video, illustration, audio, local-language text, captions, quizzes, and checklists. | **Priority:** Should; **Status:** Proposed / Pending confirmation. **Dependencies:** curriculum, source review, localization/accessibility and media rights. **Acceptance:** every published item has an identified review/source and supported language/format metadata. **Owner:** Pending confirmation. |
| **FR-LEARN-02** | The Learning Centre shall provide approved essential safety instructions for offline access where technically supported and shall show content version, review date, and any expiry/update state. | **Priority:** Should; **Status:** Proposed / Pending confirmation. **Dependencies:** offline storage and content governance. **Acceptance:** offline availability and stale content are visible; no content is represented as current after its approved expiry. **Owner:** Pending confirmation. |
| **FR-LEARN-03** | Learning content shall state that it supplements official emergency guidance and does not replace emergency services, professional training, or situation-specific expert judgment. | **Priority:** Must (safety); **Status:** Proposed. **Dependencies:** content/legal review. **Acceptance:** disclaimer and escalation wording are included in the approved content experience. **Owner:** Pending confirmation. |

### 3.19 FR-MP — Missing-person management

| ID | Proposed requirement | Priority / status / dependencies / acceptance / owner |
|---|---|---|
| **FR-MP-01** | If missing-person management is approved, the system shall support a restricted case record containing approved description, last-known location and time, and necessary evidence/identifiers. | **Priority:** Must (if in scope); **Status:** Proposed / Pending confirmation. **Dependencies:** authority, consent/guardian, location, evidence and data-minimization policy. **Acceptance:** case is distinct from a public incident and records provenance for last-known location. **Owner:** Pending confirmation. |
| **FR-MP-02** | Authorized users shall be able to submit and review sightings and search updates, retain case history, and record closure/reopening under an approved identity-verification procedure. | **Priority:** Must (if in scope); **Status:** Proposed / Pending confirmation. **Dependencies:** identity/sighting review policy, audit. **Acceptance:** unverified sightings and potential matches remain explicitly unconfirmed; closure is attributable and reversible only by authorized roles. **Owner:** Pending confirmation. |
| **FR-MP-03** | The system shall enforce purpose-bound restricted search and viewing, including field-level and photo access controls for missing-person records. | **Priority:** Must; **Status:** Proposed / Pending confirmation. **Dependencies:** authenticated roles, jurisdiction and sensitive-data classification. **Acceptance:** unauthorized users cannot search, view, or export protected fields or photographs. **Owner:** Pending confirmation. |
| **FR-MP-04** | Access and emergency disclosure of missing-person information shall require approved authorization and be auditable; retention and deletion shall follow an approved policy, with heightened safeguards for children and vulnerable people. | **Priority:** Must; **Status:** Proposed / Pending confirmation. **Dependencies:** lawful authority/guardian policy, audit, retention and deletion rules. **Acceptance:** each exceptional disclosure has an attributable authorization and purpose; applicable records follow the approved retention/deletion decision. **Owner:** Pending confirmation. |

### 3.20 FR-COMP — Disaster compensation and relief applications

| ID | Proposed requirement | Priority / status / dependencies / acceptance / owner |
|---|---|---|
| **FR-COMP-01** | If compensation facilitation is approved, the system shall support applications for approved disaster-related damage/loss categories with descriptions and authorized evidence/documents. | **Priority:** TBD; **Status:** Proposed / Pending confirmation. **Dependencies:** administering authority, categories, identity, document and privacy policy. **Acceptance:** a submitted application receives a reference only after the agreed receipt boundary; submission does not imply eligibility. **Owner:** Pending confirmation. |
| **FR-COMP-02** | The system shall track an application reference and authority-supplied status, requests for additional information, approval/rejection reasons, and payment status only where an approved integration provides that status. | **Priority:** TBD; **Status:** Proposed / Pending confirmation. **Dependencies:** authority contract, state model, notifications, payment-provider decision. **Acceptance:** the system identifies the decision source and does not create an approval or payment result itself. **Owner:** Pending confirmation. |
| **FR-COMP-03** | Compensation documents and personal information shall be protected by approved authorization, access audit, retention, deletion, and data-minimization rules. | **Priority:** Must (if in scope); **Status:** Proposed / Pending confirmation. **Dependencies:** privacy/security and legal review. **Acceptance:** only authorized roles access documents, with auditable access and policy-based retention. **Owner:** Pending confirmation. |
| **FR-COMP-04** | The platform shall facilitate submission and tracking only and shall not independently determine official eligibility or promise approval or payment. | **Priority:** Must; **Status:** Proposed. **Dependencies:** authority decision contract and clear UI language. **Acceptance:** user-facing states attribute decisions and payment information to the authorized source. **Owner:** Pending confirmation. |

### 3.21 FR-LIFE — Disaster lifecycle and recovery

| ID | Proposed requirement | Priority / status / dependencies / acceptance / owner |
|---|---|---|
| **FR-LIFE-01** | The approved system scope shall account for preparedness, response, relief, recovery, and rehabilitation as distinct lifecycle concerns, even where workflows remain future work. | **Priority:** Must (scope); **Status:** Proposed / Pending confirmation. **Dependencies:** project scope and authority roles. **Acceptance:** each lifecycle phase has an agreed in-scope/out-of-scope or pending status; a response record does not imply recovery completion. **Owner:** Pending confirmation. |
| **FR-LIFE-02** | Where preparedness or recovery workflows are approved, the system shall preserve responsible actor, status history, evidence, and delivery/receipt boundaries for plans, services, and assistance. | **Priority:** TBD; **Status:** Proposed / Pending confirmation. **Dependencies:** FR-REC, resource ownership, audit and data policy. **Acceptance:** a recorded need, approved allocation, delivered service, and confirmed receipt are distinct states. **Owner:** Pending confirmation. |

### 3.22 FR-LOC — Location integrity and operational safeguards

| ID | Proposed requirement | Priority / status / dependencies / acceptance / owner |
|---|---|---|
| **FR-LOC-01** | The system shall never substitute fabricated or default coordinates when location is unavailable and shall represent unavailable location explicitly across submission, storage, readback, and display. | **Priority:** Must (safety); **Status:** Proposed; a known source defect is documented in [`../technical/CRITICAL_DEFECTS.md`](../technical/CRITICAL_DEFECTS.md). **Dependencies:** mobile/API/database contract. **Acceptance:** no plausible point is created from missing location. **Owner:** Pending confirmation. |
| **FR-LOC-02** | Where supplied, the system shall preserve whether location is current GPS, last-known, manually entered, or unavailable, along with capture timestamp and accuracy; missing provenance, time, or accuracy shall remain unknown. | **Priority:** Must; **Status:** Proposed / Pending confirmation. **Dependencies:** device permissions, API and storage fields. **Acceptance:** provenance/time/accuracy are not invented or lost across create and readback. **Owner:** Pending confirmation. |
| **FR-LOC-03** | Dashboard maps, mobile maps/routes, rescue assignments, and any dispatch workflow shall enforce the approved policy for unavailable, unverified, stale, or unknown-provenance locations and expose uncertainty before operational use. | **Priority:** Must (safety); **Status:** Proposed / Pending confirmation. **Dependencies:** location and verification contracts, UI/server authorization. **Acceptance:** location-dependent action cannot silently treat an unavailable or policy-ineligible coordinate as a verified incident point. **Owner:** Pending confirmation. |
| **FR-LOC-04** | Historical records with uncertain location provenance shall be retained for controlled review and shall not be automatically reclassified, relocated, or deleted based on coordinate equality alone. | **Priority:** Must; **Status:** Proposed. **Dependencies:** approved data-review and audit process. **Acceptance:** any correction is independently supported, authorized, and auditable. **Owner:** Pending confirmation. |

### 3.23 FR-POLL — Community polls

| ID | Proposed requirement | Priority / status / dependencies / acceptance / owner |
|---|---|---|
| **FR-POLL-01** | If targeted community polls are approved, the system shall define eligible audiences, purpose, consent/notice, geographic targeting, survey duration, and response handling separately from incident reports and observations. | **Priority:** Could; **Status:** Proposed / Pending confirmation. **Dependencies:** audience/notification policy, privacy and moderation. **Acceptance:** poll participation or mock profile statistics are not presented as a live poll result absent a real approved poll record. **Owner:** Pending confirmation. |

### 3.24 FR-API — Compatibility and change control

| ID | Proposed requirement | Priority / status / dependencies / acceptance / owner |
|---|---|---|
| **FR-API-01** | Before a shared API, event, or status contract changes, the project shall identify all existing consumers, including mobile, dashboard, backend, routing, offline retries, and any approved gateway/relay. | **Priority:** Must; **Status:** Proposed. **Dependencies:** maintained interface/consumer inventory. **Acceptance:** change review lists consumers and compatibility impact before implementation. **Owner:** Pending confirmation. |
| **FR-API-02** | Changes shall preserve existing report, SOS, assignment, status, routing, and dashboard behavior, or document an owner-approved compatibility/versioning and rollout strategy where preservation is not possible. | **Priority:** Must; **Status:** Proposed / Pending confirmation. **Dependencies:** API owners, consumer inventory, release plan. **Acceptance:** consumers are not silently broken; compatibility and intentional behavior change are documented. **Owner:** Pending confirmation. |
| **FR-API-03** | Before a database contract change is implemented, the project shall document and obtain approval for migration, backfill, deployment ordering, and rollback requirements. | **Priority:** Must; **Status:** Proposed. **Dependencies:** database/API owner approval and data-retention decision. **Acceptance:** approved change plan exists before migration execution; no schema or migration is prescribed here. **Owner:** Pending confirmation. |

### 3.25 Four-module AI/ML responsibility and boundary register

These modules remain four independent workstreams. The entries below define the minimum specification areas; unresolved details remain pending confirmation. The register does not imply implementation, module integration, or evaluation.

| Independent module | Purpose and inputs/outputs | Dependencies, interfaces, and data permissions | Safety, failure, evaluation, and human oversight |
|---|---|---|---|
| **Reinforcement Learning** | Potential controlled optimization experiment; state, action, transition, reward, inputs, and outputs are TBD. A* is a conventional routing baseline, not RL. | Environment/simulator, approved scenarios and data, baseline interface, and authorized data use are TBD. No operational data access is presumed. | Fail closed to an approved non-RL baseline or no recommendation; enforce hard safety constraints. Evaluation requires reproducible scenarios, baseline, approved metrics, adverse-result reporting, and human review. No operational action without separate approval. |
| **User Data Analysis and Report** | Potentially produce authorized summaries/analysis; input datasets, user roles, report content and output format are TBD. | Approved purpose, data access, aggregation, privacy/de-identification controls, interfaces, retention and permissions are TBD. | Distinguish observation from inference, state uncertainty and limitations, handle unavailable/biased data, and require human review. Define reproducible quality/privacy evaluation before use. |
| **Rescue Prioritisation** | Potentially recommend a review order or urgency using approved incident/resource inputs and explicit rationale; criteria and output contract are TBD. Assignment CRUD is not prioritisation. | Authority-approved policy/labels, data quality and provenance, role access, audit interface and resource data are TBD. | Must not autonomously verify, assign, or dispatch. Define fairness/bias evaluation, explanation, override, missing/conflicting-data handling, failure behavior, and accountable human decision-maker. |
| **Central AI Integration** | Potential governed interface/orchestration boundary across separately approved modules; whether it exists and its responsibility are TBD. It is not implied by the presence of multiple AI ideas. | Each module’s independently approved API, authorization, provenance/version, data-minimization, isolation, and failure contract must be defined first. | No silent coupling or conversion of unknown outputs into facts. Define module-by-module integration tests/evidence, independent failure behavior, audit, human oversight, and rollback/disable controls before any integration is accepted. |

## 4. Non-functional requirements

All NFRs below are proposed qualitative requirements. Numeric thresholds, measurement methods, and acceptance values are not provided by the available project documents and are **Pending confirmation**.

| ID | Proposed non-functional requirement | Maturity / notes |
|---|---|---|
| **NFR-SAFE-01** | The system shall communicate the difference between reported, peer-received, backend-acknowledged, verified, assigned, and resolved information wherever applicable. | **Designed** in safety principles; canonical lifecycle contract is **Pending confirmation**. |
| **NFR-SAFE-02** | The system shall not claim guaranteed message delivery, safe routing, verified information, or confirmed rescue without an authoritative state supporting the claim. | **Designed** in the README and module guides. |
| **NFR-SAFE-03** | The system shall expose stale, expired, unknown, or unavailable information rather than silently presenting it as current. | **Designed**; thresholds and presentation rules are **Pending confirmation**. |
| **NFR-SEC-01** | Protected operations and information shall be accessible only to authenticated users and authorized roles under an approved access-control policy. | **Designed** at principle level; authentication and role model are **Pending confirmation**. |
| **NFR-SEC-02** | Credentials, database secrets, and provider keys shall not be embedded in public client code or committed as project data. | **Designed** in project guidance. Secret-management implementation is not established. |
| **NFR-SEC-03** | Inputs received from clients, external providers, or nearby devices shall be validated before use or persistence. | **Designed** in backend and communication guides; validation rules are **Pending confirmation**. |
| **NFR-SEC-04** | Sensitive personal, location, photo, missing-person, compensation, and operational data shall be protected against unauthorized access and disclosure using controls approved for the deployment and data classification. | **Proposed / Pending confirmation.** Specific controls and deployment requirements are not selected here. |
| **NFR-PRIV-01** | The system shall request user permission before accessing protected location information and shall limit location use and disclosure to an approved purpose. | **Designed** in mobile guidance; precision, retention, and sharing rules are **Pending confirmation**. |
| **NFR-PRIV-02** | Development and test workflows shall use synthetic data unless real personal data use is specifically authorized and protected. | **Designed** in project/testing guidance. |
| **NFR-PRIV-03** | The project shall define retention, deletion, access, and disclosure rules for personal data, location, photos, and reports before production use. | **Planned / Pending confirmation.** No complete policy is established. |
| **NFR-PRIV-04** | The system shall collect and disclose only data necessary for an approved purpose and shall apply stricter purpose-bound access to vulnerable-person and other sensitive records. | **Proposed / Pending confirmation.** Purposes and disclosure policies require owner/legal review. |
| **NFR-RES-01** | The system shall tolerate network interruptions and transient dependency failures in the workflows designated as offline-capable, without falsely reporting success. | **Designed** at high level; quantitative availability and retry targets are **Pending confirmation**. |
| **NFR-RES-02** | Retryable operations shall be designed to avoid unintended duplicate logical actions and preserve user-visible failure/queue states. | **Designed**; exact idempotency contract is **Pending confirmation**. |
| **NFR-DATA-01** | Information with a time-sensitive meaning shall retain sufficient timestamp and source context to support freshness assessment. | **Designed**; authoritative clocks and mandatory metadata are **Pending confirmation**. |
| **NFR-DATA-02** | The system shall distinguish missing, unknown, stale, and verified information rather than substituting an invented value. | **Designed** in module safety guidance. |
| **NFR-USE-01** | Emergency and status interfaces shall communicate action outcomes and uncertainty in clear language, including local-only and unavailable states where relevant. | **Designed**; usability and accessibility acceptance criteria are **Pending confirmation**. |
| **NFR-USE-02** | Interfaces shall provide understandable feedback when permissions, connectivity, external services, or device capabilities are unavailable. | **Designed at high level**; platform-specific behavior is **Pending confirmation**. |
| **NFR-INTEROP-01** | Shared interfaces and status semantics shall be documented, versioned, and approved by relevant module owners before dependent modules treat them as stable. | **Designed** as a project rule; contract governance is **Pending confirmation**. |
| **NFR-AI-01** | AI/ML outputs shall include provenance, relevant uncertainty/limitations, and a clear distinction from observed or verified facts. | **Proposed.** Module output contracts and validation remain **Pending confirmation**. |
| **NFR-AI-02** | AI/ML outputs affecting prioritisation or route presentation shall be reviewable by authorized humans and shall not override separately approved hard safety constraints. | **Proposed safety requirement.** Governance and operational scope are **Pending confirmation**. |
| **NFR-AI-03** | AI/ML evaluation shall be reproducible and shall report the evaluation scenarios, baseline, measures, limitations, and adverse results relevant to the approved use. | **Designed for the RL experiment**; applicable requirements for other AI modules are **Pending confirmation**. |
| **NFR-AUD-01** | Protected authority and responder actions shall be traceable according to an approved audit policy. | **Designed at high level**; events, retention, integrity, and reviewer access are **Pending confirmation**. |
| **NFR-MAINT-01** | Module boundaries shall permit independent development and integration through documented interfaces rather than unreviewed assumptions. | **Designed** in module guides. |
| **NFR-PERF-01** | Response-time, throughput, storage, battery, and scale targets shall be specified and measured for each deployment context before performance acceptance. | **Pending confirmation.** No figures are set by this SRS. |
| **NFR-AVAIL-01** | Availability, recovery-time, recovery-point, and continuity targets shall be approved for any hosted or operational deployment. | **Pending confirmation.** No production service-level objectives or deployment evidence are established. |
| **NFR-LOC-01** | Location values, provenance, accuracy, and timestamps shall be validated and preserved where present; unavailable values shall not be replaced with plausible defaults or inferred provenance. | **Proposed / Pending confirmation.** Shared location contract and accuracy policy are TBD. |
| **NFR-NOTIF-01** | Notification interfaces shall distinguish channel, recipient eligibility, attempt, pending/delayed/failed state, provider acceptance, device delivery, and acknowledgement to the extent evidence is available. | **Proposed / Pending confirmation.** Provider receipt semantics and delivery targets are TBD; no real-time guarantee is implied. |
| **NFR-INTEROP-02** | API and status changes shall be assessed against existing consumers and preserve behavior or use an approved compatibility/versioning strategy; database changes shall have approved migration, backfill, rollout, and rollback plans before implementation. | **Proposed / Pending confirmation.** Owners and approval workflow are TBD. |
| **NFR-AUD-02** | Sensitive access, emergency disclosure, verification, reward/penalty decisions, application decisions, and approved monetary transactions shall be attributable and auditable under an approved retention policy. | **Proposed / Pending confirmation.** Event set, integrity, retention, and reviewer access are TBD. |
| **NFR-ACCESS-01** | Approved user-facing emergency, learning, and notification workflows shall specify accessibility and localization behavior, including understandable uncertainty and unavailable states. | **Proposed / Pending confirmation.** Applicable standards, supported languages, and acceptance measures are TBD. |
| **NFR-AI-04** | AI/ML modules shall have module-specific data permissions, failure boundaries, evaluation criteria, human oversight, and override rules; approval for one module shall not authorize another module. | **Proposed / Pending confirmation.** Governance and module owners are TBD. |
| **NFR-AI-05** | AI/ML evaluation and operational approval shall assess relevant fairness, bias, data quality, and disparate-impact risks under an approved method, with human accountability for consequential decisions. | **Proposed / Pending confirmation.** Methods, thresholds, and approval authority are TBD. |
| **NFR-AVAIL-02** | Backup, restoration, and disaster-recovery procedures shall be defined and verified for any deployment that stores central operational records before that deployment is accepted for operational use. | **Proposed / Pending confirmation.** Scope, schedule, recovery objectives, and evidence requirements are TBD; no service guarantee is implied. |

## 5. Proposed requirements and maturity register

The following summarizes requirement maturity. It is not a declaration that the requirements are approved or implemented.

| Requirement area | Requirement IDs | Maturity in source materials | Implementation status |
|---|---|---|---|
| Citizen reports, location, status, alerts, assistance | FR-CIT-02, FR-CIT-04–09, FR-CIT-11–13 | Mostly **Designed** at workflow/presentation level; account and SOS gesture details **Pending confirmation** | Not established by this SRS |
| Registration/login | FR-CIT-01 | **Planned / Pending confirmation** | Not established |
| Responder workflows | FR-RES-01–08 | **Designed** at high level; client form, permissions, status transitions **Pending confirmation** | Not established |
| Authority dashboard | FR-ADM-01–11 | **Designed** in dashboard guide; role matrix and API behavior **Pending confirmation** | Not established |
| Offline storage and synchronization | FR-OFF-01–12 | **Designed** conceptually; current progress and durable behavior need confirmation | Not established |
| Bluetooth exchange | FR-BT-01–12 | **Designed** conceptually; protocol/platform/security choices **Pending confirmation** | Not established |
| External information and alerts | FR-INT-01–04, FR-INT-06 | **Designed** at high level; sources and delivery interfaces **Pending confirmation** | Not established |
| Cascading risk | FR-INT-05 | **Planned / Pending confirmation** | Not established |
| Routing and road safety | FR-ROUTE-01–08 | **Designed/proposed** at baseline level; graph, objective, data and interface **Pending confirmation** | Not established |
| Reinforcement Learning | FR-AI-RL-01–03 | **Experimental / Planned** after an approved baseline | Not established |
| User Data Analysis and Report | FR-AI-UDR-01–03 | **Planned / Pending confirmation** | Not established |
| Rescue Prioritisation | FR-AI-RP-01–03 | **Planned / Pending confirmation** | Not established |
| Central AI Integration | FR-AI-CORE-01–03 | **Planned / Pending confirmation** | Not established |
| Relief and recovery | FR-REC-01–04 | **Planned / Pending confirmation** | Not established |
| Cross-module integration | FR-INTG-01–04 | **Designed** as an integration principle; exact contracts **Pending confirmation** | Not established |
| SOS interactions, notification and channel delivery | FR-SOS-01–06, FR-COM-05 | **Proposed / Pending confirmation**; no delivery guarantee established | Not established |
| Local Wi-Fi, gateway, and backend synchronization | FR-COM-01–06 | **Proposed / Pending confirmation**; Bluetooth mock is not production relay | Not established |
| Community assistance verification | FR-ASSIST-01–05 | **Proposed / Pending confirmation**; dangerous activities restricted by project policy | Not established |
| Structured community observations | FR-OBS-01–05 | **Proposed / Pending confirmation** | Not established |
| Verification, reward points, wallet, penalty, appeals, leaderboard, and monetary boundary | FR-VER-01–04, FR-WAL-01–13, FR-PEN-01–04, FR-LB-01–02 | **Proposed / Pending confirmation**; no reward ledger/payment capability established | Not established |
| Disaster Safety Learning Centre | FR-LEARN-01–03 | **Proposed / Pending confirmation** | Not established |
| Missing-person management | FR-MP-01–04 | **Proposed / Pending confirmation**; sensitive workflows not established | Not established |
| Disaster compensation / Muavza | FR-COMP-01–04 | **Proposed / Pending confirmation**; platform does not decide eligibility | Not established |
| Disaster lifecycle | FR-LIFE-01–02 | **Proposed / Pending confirmation**; response does not establish recovery capability | Not established |
| Location integrity and API/database compatibility | FR-LOC-01–04, FR-API-01–03 | **Proposed / Pending confirmation**; location defect is release-blocking for operational reliance | Not established |

## 6. Pending decisions

The following decisions are required before this SRS can become a fully approved baseline. They should be assigned to owners and recorded with a decision date and rationale.

### 6.1 Product and citizen workflows

- Whether registration, login, and profile management are in the initial release and what account lifecycle is required.
- Exact mapping, timing, cancellation, accessibility, confirmation, and duplicate-prevention rules for one-click SOS and double-click emergency reporting.
- Mandatory and optional report information, approved incident categories, and whether every report type may be submitted without location.
- Attachment types, size/retention rules, and offline transfer behavior.
- Notification channels and channel-specific delivery receipts for nearby eligible citizens, rescue teams, and administrators; preferences, failed/pending/delayed states, alert updates/retractions, and emergency-message wording.
- Accidental SOS activation prevention, cancellation, quick-SOS confirmation, and duplicate handling.

### 6.2 Responder and authority workflows

- Whether the rescue-team experience is a separate application or a role within the web dashboard.
- User classes, verification, role assignment, jurisdiction, authentication, and permission matrix.
- Incident verification criteria and authorized roles; status transitions; assignment acceptance, reassignment, dispatch, completion, and audit requirements.
- Team availability/capability definitions and update responsibility.
- Community volunteer verification, safety, eligibility, and assistance lifecycle.
- Independent assistance-completion verification, including alternative evidence if a recipient is unconscious or unreachable; separation from assignment and incident resolution.
- Missing-person case authorization, guardian/consent or lawful authority, sensitive search/photo access, emergency disclosure, audit, retention, and deletion rules.
- Compensation authority, categories, document access, decision/status source, additional-information requests, appeals, and payment-status integration boundary.

### 6.3 Offline, Bluetooth, and integration

- Local queue ownership, persistence and retention, retry/backoff, idempotency, conflict resolution, attachment synchronization, and crash recovery.
- Bluetooth transport/library, supported devices/OS versions, permissions/background behavior, message format, authentication/integrity, encryption, expiry, relay limits, acknowledgements, and deduplication.
- Authoritative inter-module API/event contracts, versioning, error semantics, timestamp authority, and ownership.
- Separate receipt and acknowledgement semantics for internet, direct local Wi-Fi, emergency gateway, Bluetooth peer relay, and central backend synchronization.
- Existing API consumer inventory, backward compatibility, and approved database migration/backfill/rollout/rollback review before interface or schema changes.
- Approved map, weather, disaster-alert, notification, and other external providers, including access, licensing, attribution, quotas, availability, and privacy conditions.

### 6.4 Intelligence, routing, and AI/ML

- Data sources and validation for disaster intelligence and area risk assessment.
- Supported cascading-risk relationships and how evidence, causal uncertainty, and update frequency are represented.
- Road graph/map source, closure reporting/verification, routing objective, alternative-route criteria, hard constraints, no-route behavior, freshness policy, and safety language.
- RL suitability, environment, state/action/reward formulation, safety constraints, baseline, metrics, evaluation scenarios, and approval boundary.
- Purpose, authorized inputs/outputs, privacy controls, validation, and human review for User Data Analysis and Report.
- Prioritisation criteria, explanation, override, fairness review, audit, and human decision responsibilities for Rescue Prioritisation.
- Need, boundaries, API, security, model/output provenance, and failure handling for Central AI Integration.

### 6.5 Relief, recovery, and operations

- Assistance-needs categories, resource types and ownership, eligibility, allocation and receipt evidence, and recovery workflows.
- Supported platforms, deployment topology, operational ownership, monitoring, backup/restore, continuity, and release criteria.
- Quantitative performance, availability, recovery, storage, and battery acceptance values.
- Applicable legal/regulatory review, data retention/deletion requirements, security review, and final acceptance authority.
- Reward usefulness criteria, independent verification, non-monetary point accounting, and fair penalty/appeal policy. Any monetary redemption remains pending project-owner approval, funding, legal/compliance review, and payment-provider approval.

## 7. External interface requirements

This section states interface constraints without defining unapproved schemas or endpoints.

### 7.1 User interfaces

The citizen application and authority/rescue dashboard shall present roles and actions appropriate to their intended users, communicate unavailable/error/stale states, and avoid implying certainty beyond available evidence. Exact screen layouts, accessibility standards, supported locales, and interaction specifications are **Pending confirmation**.

### 7.2 Software interfaces

The proposed clients communicate with central services through approved backend interfaces. The dashboard guide explicitly advises against direct database access from the dashboard. API paths, methods, payload schemas, authentication tokens, event formats, error codes, versioning, and service discovery are **Pending confirmation** and must be documented by the responsible owners before clients integrate. Before changing a contract, identify all existing mobile, dashboard, backend, routing, offline-retry, and approved gateway/relay consumers. Preserve report, SOS, assignment, status, routing, and dashboard behavior, or document an approved compatibility/versioning and rollout strategy. Database migration, backfill, deployment order, and rollback requirements must be documented and approved before implementation; no final API/schema or migration design is selected here. Detailed transport and acknowledgement requirements are in FR-COM-01–06.

### 7.3 Communication interfaces

Internet communication, direct local Wi-Fi, an emergency Wi-Fi gateway, Bluetooth peer relay, and synchronization to the central backend are separate communication paths. A peer, local service, or gateway acknowledgement shall not be represented as central backend receipt or official acceptance. Exact protocols, consumers, and state contracts are **Pending confirmation**; see FR-COM-01–06.

### 7.4 Hardware and device interfaces

Mobile device location and Bluetooth capabilities may be used when available and permitted. Supported operating systems, device/browser versions, permissions, hardware requirements, Bluetooth transport, background behavior, sensor accuracy, and compatibility are all **Pending confirmation**. No supported-device guarantee is made by this SRS.

### 7.5 External service interfaces

Map, weather, official alert, notification, and other external service interfaces may be required. No provider is selected by this SRS. Provider contracts, credentials, data licensing, attribution, rate limits, error handling, and data provenance requirements must be confirmed before implementation.

## 8. Verification and acceptance approach

Each approved requirement should be linked to one or more test cases or review records. The project test guide proposes unit, integration, end-to-end, resilience, and security/privacy testing, including online/offline reporting, duplicate retries, authorization, routing/road closures, Bluetooth, and stale data. Those are test-plan inputs, not proof of execution.

Acceptance evidence should record the requirement ID, test case, build or commit identifier, environment/device, preconditions, expected and actual result, outcome, tester, date, and any issue/evidence reference. Requirements involving AI/ML should additionally record the approved dataset/scenario, baseline, evaluation measures, model/configuration version, limitations, and human review. No numeric acceptance threshold is set here; values are **Pending confirmation**.

The known missing-location defect is documented in [`../technical/CRITICAL_DEFECTS.md`](../technical/CRITICAL_DEFECTS.md). Location-dependent operational use—including map-based response decisions, route destinations, rescue assignment, and dispatch—remains blocked until a correction is implemented and verified against approved acceptance criteria. This is a proposed release constraint; it does not assert that correction or verification has occurred. Historical records with uncertain location provenance shall not be automatically reclassified or changed based only on coordinate equality.

## 9. Traceability and change control

- Requirement IDs in this document are unique and should remain stable when wording changes.
- `RGA-*` identifiers in [`../REQUIREMENTS_GAP_ANALYSIS.md`](../REQUIREMENTS_GAP_ANALYSIS.md) are analysis/traceability IDs, not approved SRS requirement IDs. This SRS maps them to stable SRS IDs below; the mapping remains a working traceability proposal until owner review. Carry approved mappings into the central task tracker.
- Every implementation task shall eventually have a task ID, confirmed owner, branch, dependencies, acceptance criteria, test evidence, and integration status. Those task assignments and execution outcomes are not established by this SRS.
- Each requirement owner should be identified before implementation is accepted. Proposed ownership follows the main README: Member 1 (citizen mobile), Member 2 (backend/database/weather), Member 3 (Bluetooth/offline), Member 4 (routing/rescue coordination/RL), and Member 5 (dashboard/integration/testing). Actual owners should be confirmed; these proposed role mappings do not assign a requirement owner.
- Changes to requirements should record rationale, affected modules, dependencies, safety/privacy impact, approval, and date.
- A feature may be recorded as **Implemented** only when current implementation evidence supports that status. A module guide, mock, historical handoff, or planned test is insufficient by itself.
- A feature may be recorded as **In progress** only when a current attributable project record confirms active work.
- Experimental capabilities must remain separate from operational requirements until their purpose, acceptance criteria, safety review, and approval boundary are defined.

### 9.1 RGA-to-SRS traceability matrix

Priorities and maturity below are proposed for review. “Proposed / pending” does not mean approved, implemented, or tested. Existing FR/NFR identifiers are retained; new identifiers were added only where the prior SRS lacked a sufficiently explicit requirement.

| RGA analysis ID | Corresponding SRS requirement ID(s) | Priority / status |
|---|---|---|
| RGA-A-01 | FR-CIT-02, FR-CIT-04 | Must / Designed at a general level; details pending |
| RGA-A-02 | FR-CIT-03, FR-SOS-04–06 | Must / Pending confirmation |
| RGA-A-03 | FR-CIT-05, FR-CIT-06, FR-LOC-01–04, NFR-LOC-01 | Must / Proposed; location contract pending |
| RGA-A-04 | FR-CIT-08, FR-OFF-01–12, FR-COM-06 | Must / Designed or proposed; synchronization details pending |
| RGA-A-05 | FR-SOS-01–03, FR-CIT-10, FR-ADM-02, NFR-NOTIF-01 | Must / Proposed; notification delivery not established |
| RGA-B-01 | FR-COM-01, FR-API-01–02, FR-INTG-03, NFR-INTEROP-01–02 | Must / Proposed; contracts pending |
| RGA-B-02 | FR-BT-01–12, FR-COM-04 | TBD / Proposed; mock is not production transport |
| RGA-B-03 | FR-COM-02 | TBD / Proposed; pending network/security design |
| RGA-B-04 | FR-COM-03 | TBD / Proposed; pending gateway design |
| RGA-B-05 | FR-BT-02–06, FR-COM-04 | TBD / Proposed; protocol pending |
| RGA-B-06 | FR-BT-05, FR-OFF-06, FR-COM-05 | Must / Proposed; acknowledgement boundaries pending |
| RGA-B-07 | FR-COM-03, FR-COM-06, FR-OFF-01–12 | Must for approved offline scope / Proposed |
| RGA-C-01 | FR-ASSIST-01 | Must / Proposed; category policy pending |
| RGA-C-02 | FR-ASSIST-02, FR-SOS-02–03 | Must / Proposed; channels pending |
| RGA-C-03 | FR-ASSIST-03–04 | Must / Proposed; independent verification pending |
| RGA-C-04 | FR-ASSIST-05, FR-RES-03–04 | Must / Proposed |
| RGA-D-01 | FR-OBS-01 | Should / Proposed; categories pending |
| RGA-D-02 | FR-OBS-02–03, FR-LOC-02, NFR-DATA-01 | Must / Proposed |
| RGA-D-03 | FR-OBS-04–05, FR-ADM-05, FR-ADM-10 | Must / Proposed |
| RGA-E-01 | FR-VER-01, FR-WAL-04–05, FR-WAL-09 | Should / Proposed; verification policy pending |
| RGA-E-02 | FR-VER-02, FR-ASSIST-03–04, FR-WAL-04 | Should / Proposed |
| RGA-E-03 | FR-VER-04, FR-PEN-01–04 | Must / Proposed; due-process policy pending |
| RGA-E-04 | FR-VER-03, FR-ASSIST-04, FR-ADM-05, FR-WAL-09 | Must / Proposed |
| RGA-E-05 | FR-WAL-01–02, FR-WAL-05–10, FR-WAL-13, FR-LB-01–02 | Should / Proposed; ledger/privacy policy pending |
| RGA-E-06 | FR-WAL-02–03, FR-WAL-11–12 | TBD / Pending project-owner, funding, legal/compliance, and provider decisions |
| RGA-F-01 | FR-INT-01–04, FR-INT-08, FR-CIT-09–10, FR-SOS-01–03 | Must / Proposed or designed at presentation level; providers/delivery pending |
| RGA-F-02 | FR-INT-04, FR-INT-07, FR-SOS-01 | Must / Proposed; targeting policy pending |
| RGA-F-03 | FR-INT-02–03, FR-INT-06, FR-INT-08 | Must / Proposed or designed; source/freshness policy pending |
| RGA-F-04 | FR-LEARN-01–03 | Should / Proposed; content owners pending |
| RGA-G-01 | FR-MP-01 | Must if approved / Proposed |
| RGA-G-02 | FR-MP-02 | Must if approved / Proposed |
| RGA-G-03 | FR-MP-03–04, NFR-SEC-01, NFR-PRIV-03, NFR-AUD-01–02 | Must / Proposed; legal/authority decisions pending |
| RGA-H-01 | FR-COMP-01, FR-COMP-03 | TBD / Proposed; authority and scope pending |
| RGA-H-02 | FR-COMP-02, FR-COMP-04 | TBD / Proposed; authority/payment integration pending |
| RGA-H-03 | FR-COMP-03, NFR-PRIV-03, NFR-AUD-02 | Must if approved / Proposed |
| RGA-I-01 | FR-LIFE-01–02, FR-REC-01–04 | Must for scope definition / Proposed; lifecycle detail pending |
| RGA-I-02 | FR-INT-01–04, FR-INT-08 | Must / Proposed or designed; live source not established |
| RGA-I-03 | FR-INT-05–06 | Should / Planned; model and evidence pending |
| RGA-I-04 | FR-CIT-04, FR-OBS-01, FR-POLL-01 | Should / Proposed; polling workflow pending |
| RGA-I-05 | FR-CIT-05–06, FR-LOC-02, NFR-LOC-01 | Must / Proposed |
| RGA-I-06 | FR-ROUTE-01–08, FR-LOC-03, NFR-SAFE-02 | Must / Designed/proposed; route source and contract pending |
| RGA-I-07 | FR-RES-01–08, FR-ADM-07, FR-LOC-03 | Must / Designed at high level; operations details pending |
| RGA-I-08 | FR-REC-01–04, FR-LIFE-01–02, FR-COMP-01–04 | TBD / Proposed; authority and scope pending |
| RGA-J-01 | FR-AI-RL-01–03, NFR-AI-01–05 | TBD / Experimental and proposed; approval/evaluation pending |
| RGA-J-02 | FR-AI-UDR-01–03, NFR-AI-01, NFR-AI-03–05 | TBD / Proposed; purpose/data permission pending |
| RGA-J-03 | FR-AI-RP-01–03, NFR-AI-01–05 | TBD / Proposed; authority/policy pending |
| RGA-J-04 | FR-AI-CORE-01–03, NFR-AI-01, NFR-AI-04–05 | TBD / Proposed; integration need/contracts pending |

---

## 10. System architecture and integration boundaries

This is the **proposed technology baseline**, consistent with Section 2.7, not evidence of an integrated or deployed system. Component contracts below require owner approval. Central records are owned by the backend and MySQL persistence boundary; clients and AI services are consumers of approved, scoped interfaces.

| Component | Responsibility and owned state | Boundary, dependency and failure isolation |
|---|---|---|
| Flutter/Dart citizen app | Capture SOS, reports, location/evidence, offline queue, user-visible receipt and uncertainty. Owns local drafts/queue only. | Authenticated/versioned backend API when online. A local/peer receipt never updates central status without backend acknowledgement. Permission, device, and network failures remain visible. |
| Node.js/Express/TypeScript backend | Validate input, enforce identity/roles, own canonical report, verification, assignment, notification, reward and audit workflows. | Sole approved write boundary to central records via Prisma. Reject invalid transitions and propagate stable error category, correlation ID and retryability; do not leak sensitive internals. |
| Prisma ORM and MySQL | Transactional central records, relationships, uniqueness, history and approved migrations. | Backend-only access. Migration, backfill, rollback and retention are reviewed before changes; database failure cannot be reported as accepted submission. |
| Next.js/React/TypeScript authority dashboard | Authorized review, status, assignment, map, alert, verification and audit views. | Uses approved backend APIs; **no direct production database access**. UI permissions complement server enforcement. Stale/error views do not look current. |
| Python/FastAPI routing service | Compute conventional A* routes on an approved, versioned road graph with closure constraints. | Backend-mediated or separately approved authenticated service contract; timeout/no-route/stale data produce explicit non-success, never a safe-route guarantee. |
| AI/ML services | Four separately governed modules in Section 3.25/14; experimental RL has no operational dispatch control. | Least-privilege, purpose-bound data via approved service interface; version, provenance, timeout and human review. Failure leaves core reporting/dispatch usable without AI conclusions. |
| Offline/Bluetooth/Wi-Fi/gateway | Local queue and optional relay of eligible, protected messages. | Local/peer/gateway receipts differ from backend receipt. Transport cannot independently verify or assign incidents. Unsupported devices and expired messages fail visibly. |
| External providers/notifications | Source-attributed weather, alerts, map/road information and approved channel delivery. | Adapters validate source and freshness; provider acceptance differs from device delivery and human acknowledgement. Missing provider must not block local report capture. |

```mermaid
flowchart LR
  M[Flutter mobile] -->|approved API| B[Express backend]
  D[Next.js dashboard] -->|approved API| B
  B --> P[Prisma] --> DB[(MySQL)]
  B -->|versioned request| R[FastAPI A* routing]
  B -.->|approved scoped interface| AI[Separate AI/ML modules]
  E[External sources] -.->|validated adapters| B
  B -.-> N[Notification providers]
  M -.-> L[Durable local queue]
  L -.-> C[Bluetooth / local Wi-Fi / gateway]
  C -.->|later idempotent sync| B
```

**Cross-boundary rules:** Authenticate identities at backend entry and service-to-service boundaries; authorize each resource/action there. Validate untrusted device, relay and provider payloads before persistence. The backend assigns central record IDs and receipt times; original source times and uncertain device clocks remain separate. Use stable client submission IDs/idempotency keys. Return explicit validation, authorization, conflict, dependency-unavailable and retryable-failure classes. No dependency failure promotes a record's delivery, verification, assignment or rescue state. Identify all consumers before contract/status/schema changes (FR-API-01–03). Credential, topology, data classification, event mechanism, encryption/key custody, error catalog, API version and deployment owners are **[PENDING OWNER DECISION]**.

### 10.1 Proposed API contract template and backend scope

This template defines **proposed contracts only**, not implemented endpoints. For each contract, record: name/owner and version; proposed path and HTTP method; purpose and actor/role/jurisdiction; request fields with type, requiredness, size and provenance; response fields and authoritative receipt/status meaning; validation and permission checks; errors and retryability; idempotency scope/key retention; rate limit; audit event; data classification; dependent consumers; and tests. Concrete endpoint paths and schemas are **[PENDING OWNER DECISION]**.

| Contract group | Required operations and boundary |
|---|---|
| Identity/user | Register/login/recovery if approved; role grants/revocation, account state, session expiry and scoped profile access. |
| Report/SOS/location/evidence | Create/read and status history; SOS cancellation per policy; explicit unavailable/provenance location; attachment upload state and access. |
| Notification | Recipient eligibility, event creation, per-channel attempt/receipt/acknowledgement, retraction and preferences. |
| Responder/assignment | Team availability/capability, assign/reassign/acknowledge/field update/completion with role and state checks. |
| Offline sync/relay | Batch or item submission, idempotency, partial outcomes, conflict details, expiry, attachment reconciliation and authoritative backend receipt. |
| Routing/intelligence/AI | Source/provenance/freshness, closure and no-route handling; AI model/version/uncertainty, permissions and human decision record. |
| Reward ecosystem | Contribution submission/lookup, independent verification, authorized credit/reversal, wallet totals/history, penalty/appeal and privacy-filtered leaderboard; redemption contract remains disabled until FR-WAL-11. |

### 10.2 Proposed logical data model

These are logical **candidate entities**, not claims about existing Prisma models or migration instructions. Existing schema evidence is documented in [`../technical/DATABASE_DOCUMENTATION.md`](../technical/DATABASE_DOCUMENTATION.md). A physical schema requires approval under FR-API-03.

| Logical entity group | Key relationships and integrity |
|---|---|
| Identity and operations | User/Role/RoleGrant; Incident/SOS → reporter, LocationSnapshot, Evidence, StatusHistory, Verification; Assignment → incident, team, actor and status history; NotificationAttempt → event, recipient/channel. |
| Offline and intelligence | ClientSubmission/SyncReceipt → logical operation and client ID; RelayReceipt → message/channel/peer/gateway; Alert/Observation/RoadClosure → source, time, provenance and review status. |
| Reward | RewardPolicy → RewardRule (category, version, bounds, dates); Contribution → user, source record and category; ContributionVerification → contribution, independent reviewer, evidence and decision; PointsWallet → one user; PointsTransaction → wallet, contribution/verification or authorized adjustment, policy version, status and original transaction for reversals; PenaltyRecord → evidence/reviewer/action; RewardAppeal → challenged decision and independent reviewer; RedemptionRequest → wallet, reservation and conditional provider reference; LeaderboardSnapshot → period, ranking policy and privacy-filtered eligible totals. |

Unique logical action IDs and scoped contribution/source identities prevent duplicate credits. Wallet projections must reconcile to immutable transactions inside an atomic central transaction; authorization and audit apply to every mutation. Exact cardinality, field types, indexes, data retention and deletion/anonymization behavior are **[PENDING OWNER DECISION]**.

```mermaid
erDiagram
  USER ||--o{ CONTRIBUTION : submits
  USER ||--|| POINTS_WALLET : owns
  REWARD_POLICY ||--o{ REWARD_RULE : defines
  CONTRIBUTION ||--o{ CONTRIBUTION_VERIFICATION : reviewed_by
  CONTRIBUTION ||--o{ POINTS_TRANSACTION : explains
  POINTS_WALLET ||--o{ POINTS_TRANSACTION : records
  CONTRIBUTION ||--o{ REWARD_APPEAL : disputed_by
  USER ||--o{ PENALTY_RECORD : subject_of
  POINTS_WALLET ||--o{ REDEMPTION_REQUEST : conditional
  REWARD_POLICY ||--o{ LEADERBOARD_SNAPSHOT : ranks_under
```

## 11. End-to-end workflow specifications

Each arrow below is conditional on the prior boundary's evidence. An attempted transfer or UI action never proves a later state. Approvals, field policies and timing are **[PENDING OWNER DECISION]**.

| Workflow | Sequence, inputs/outputs, exception and acceptance boundary |
|---|---|
| Citizen report | Register/login where required → obtain permitted current/last-known/manual/unavailable location with provenance → compose category, details and optional evidence → client validation → local save or online submission → backend validation/idempotent receipt → authorized authority view → status history. Permission denial, invalid fields, unavailable attachment and backend failure are distinct. Acceptance: the same logical report cannot be duplicated by retry, and status never advances without the corresponding receipt/review. |
| SOS | **Single click** opens form; opening is not submission. **Double click**, if approved, starts quick SOS with available validated information only. Accessible timing/gesture alternative, confirmation/cancellation window, accidental activation and duplicate interval require owner UX decision. Local save/attempt/peer/gateway/backend/recipient states display separately. Acceptance: no fabricated location or delivery claim; cancellation after backend receipt is a recorded follow-up, not deletion of an accepted incident. |
| Authority/responder | Backend receipt → authority review → independent verification → human prioritization → assignment creation → dispatch decision → responder acknowledgement → field updates → completion submission → independent outcome verification → closure. Reassignment and failed acknowledgement preserve history. Acceptance: assignment, dispatch, acknowledgement, claimed completion and verified rescue are separate states. |
| Offline sync | Create → durable local queue → eligible retry after connectivity → per-item backend response → conflict/partial outcome handling → attachment sync → final acknowledged or review-needed state. Restart restores pending work; exponential backoff and expiry follow approved policy. Acceptance: no data silently discarded and duplicate retries create one logical central action. |
| Bluetooth/relay | Discovery and permission/capability check → trust establishment → format/integrity/replay/expiry validation → local transfer → peer receipt → approved store-and-forward with hop/expiry limits → deduplication → optional gateway/backend sync. Peer/gateway receipt is displayed as such. Acceptance: unsupported/permission-denied devices fail visibly; no peer receipt is shown as backend receipt. |
| Community assistance | Authorized task creation → risk/category classification → volunteer eligibility → offer → acceptance → start → progress → completion claim → independent verification or dispute/unable-to-verify → closure. Dangerous rescue work is excluded from volunteer tasks. Acceptance: offer/claim cannot close an official rescue or credit points. |
| Disaster intelligence | Authorized source selection → collection with source and collection time → validation/conflict handling → geographic relevance and severity → freshness/expiry → approved alert generation → targeted display/notification → update/retraction. Acceptance: observation, official warning and inference remain distinct; unavailable/stale sources do not produce a current official alert. |
| Reward | Eligible contribution → pending verification → independent review and policy/version check → approve/reject/dispute → single atomic credit if approved → visible wallet/history/notification; appeal or authorized reversal creates new decision and compensating ledger entry. Acceptance: self-approval, duplicate credit and direct balance edit are rejected. |

## 12. Canonical state and evidence rules

The states below are **proposed canonical vocabulary** for requirements and tests. Exact enums, transition actors, timeout durations and API representations are **[PENDING OWNER DECISION]**. Every transition shall retain actor/service, source state, next state, reason, evidence reference, timestamp, correlation ID and authorization outcome in an append-only audit/history record. Failed validation/authorization leaves the current authoritative state unchanged and returns a visible error. Missing downstream evidence cannot trigger an automatic advance.

| Object | State meaning → allowed next states; initiator/condition | Failure and audit rule |
|---|---|---|
| Report | `LOCAL_ONLY` (client durable save) → `QUEUED`/`SUBMITTING`; `SUBMITTING` → `BACKEND_RECEIVED` only on backend acknowledgement, else `QUEUED`/`FAILED_REVIEW`; `BACKEND_RECEIVED` → `UNDER_REVIEW` → `VERIFIED`/`REJECTED`/`UNABLE_TO_VERIFY`; verified report → `RESOLVED` only on authorized resolution evidence. | Client owns local states; backend owns central states. Retry preserves logical ID. Rejection and resolution record reviewer/rationale. |
| SOS | `DRAFT` → `LOCAL_ONLY`/`SUBMITTING`; `BACKEND_RECEIVED` → `OFFICIALLY_ACCEPTED`/`CANCEL_REQUESTED`/`CLOSED` per authority policy. | UI or peer cannot assert official acceptance. Cancellation is audited and may require human follow-up after receipt. |
| Notification | `PENDING` → `ATTEMPTED` → `PROVIDER_ACCEPTED` → `DEVICE_DELIVERED` → `RECIPIENT_ACKNOWLEDGED`, only where separate evidence exists; any stage → `DELAYED`/`FAILED`/`EXPIRED`/`RETRACTED` under policy. | A provider receipt does not imply display or human acknowledgement. Record recipient, channel and evidence. |
| Responder assignment | `PROPOSED` → `ASSIGNED` → `DISPATCHED` → `ACKNOWLEDGED` → `IN_PROGRESS` → `COMPLETION_SUBMITTED` → `OUTCOME_VERIFIED`/`DISPUTED` → `CLOSED`; authorized `REASSIGNED`/`CANCELLED` transitions. | Coordinator initiates assignment/dispatch; responder acknowledges/updates; independent verifier confirms outcome. Preserve reassignment lineage. |
| Rescue operation | `OPEN` → `ACTIVE` → `COMPLETION_CLAIMED` → `INDEPENDENTLY_VERIFIED`/`UNABLE_TO_VERIFY` → `CLOSED`; authorized reopening requires reason. | Responder claim alone never means successful rescue. Record independent evidence and actor. |
| Community assistance | `CREATED` → `OFFERED` → `ACCEPTED` → `STARTED` → `COMPLETION_SUBMITTED` → `VERIFIED`/`DISPUTED`/`UNABLE_TO_VERIFY` → `CLOSED`; cancellation per policy. | Eligible volunteer and coordinator actions are role-scoped; reviewer differs from contributor. |
| Verification | `PENDING` → `UNDER_REVIEW` → `APPROVED`/`REJECTED`/`UNABLE_TO_VERIFY`/`DISPUTED`; `APPEALED` → `UPHELD`/`OVERTURNED` by independent reviewer. | Evidence, conflict check and rationale mandatory for consequential decision. Original decision remains visible. |
| Offline sync | `LOCAL_ONLY` → `QUEUED` → `ATTEMPTING` → `BACKEND_ACKNOWLEDGED`/`PARTIAL`/`CONFLICT`/`RETRY_WAIT`/`EXPIRED`; `RETRY_WAIT` → `ATTEMPTING`; `CONFLICT` → `REVIEWED` → retry or terminal failure. | Crash recovery retains queue; peer/gateway receipt is a separate dimension, never backend sync success. |
| Points transaction | `PENDING_ELIGIBILITY` → `APPROVED_FOR_CREDIT` → `POSTED` or `REJECTED`; `POSTED` may have a linked `REVERSAL_POSTED`/`CORRECTION_POSTED` entry; conditional redemption `RESERVED` → `FINALIZED`/`RELEASED`. | Only authorized central transaction posts points. Original entry is never overwritten; duplicate callbacks/actions are idempotent. |

**Delivery evidence ladder:** locally saved → communication attempted → peer received → gateway received (if used) → backend received → recipient acknowledged → officially accepted → responder assigned → rescue completion claimed → outcome independently verified. These are distinct facts, not a mandatory single path; a direct internet submission may have no peer/gateway stage. Each UI must show only the highest evidence actually available for its relevant channel and must retain unknown states.

## 13. Detailed quality, security and integration criteria

The qualitative NFRs in Section 4 remain binding candidates. The values below are **[PROPOSED TARGET – OWNER APPROVAL REQUIRED]** and must be measured on a named build, environment, realistic data volume and concurrency profile before adoption. They are planning suggestions, not service commitments.

| Area / mapped IDs | Proposed measurable acceptance method and unresolved decision |
|---|---|
| API performance: NFR-PERF-01 | Suggest p95 ≤ 2 s for ordinary authenticated read/write API responses excluding external-provider wait and attachment transfer; report p50/p95/p99, error rate and sample size over a proposed 100 concurrent users/30-minute workload. **[PROPOSED TARGET – OWNER APPROVAL REQUIRED]** Workload, geography, dataset and route-specific budget remain pending. |
| Availability/recovery: NFR-AVAIL-01–02 | Suggest monthly central API availability target 99.5%, recovery time objective 4 h and recovery point objective 1 h, subject to deployment/funding review. **[PROPOSED TARGET – OWNER APPROVAL REQUIRED]** Test backup creation, encrypted storage, restore to isolated environment, integrity and role access; record measured recovery times. |
| Offline resilience: NFR-RES-01–02 | Suggest 100% of accepted local saves survive app restart and network loss in supported-device test cases; queued items retain stable IDs; duplicate retries yield one logical backend record. **[PROPOSED TARGET – OWNER APPROVAL REQUIRED]** Confirm supported OS, quota, retention, attachment limits, retry schedule/backoff, conflict actor and battery budget. Native JSON-file and Web in-memory observations in Section 2.7 do not meet a blanket durable-offline claim. SQLite is documented elsewhere as an idea, not confirmed implementation. |
| Notification/data integrity: NFR-NOTIF-01, NFR-DATA-01–02 | Test each receipt level with provider/device/human evidence; missing evidence remains unknown. Verify source time, collection time, backend receipt time and provenance survive serialization, retry and readback. Define clock-skew tolerance and freshness thresholds by data class. |
| Security/privacy: NFR-SEC-01–04, NFR-PRIV-01–04, NFR-AUD-01–02 | Negative authorization tests for role and jurisdiction; validate hostile input, rate limiting and abuse controls; inspect TLS and approved at-rest encryption/key handling; rotate secrets; check least-privilege access and auditable sensitive disclosure. Owner/legal review must set consent, guardian authority, retention/deletion and breach/incident response process before operational use. |
| Usability/accessibility: NFR-USE-01–02, NFR-ACCESS-01 | Test supported screen readers, keyboard/touch alternatives, reduced connectivity, permission denial, emergency gesture timing and clear uncertainty labels on an approved device/language matrix. Standard, supported languages and usability threshold are **[PENDING OWNER DECISION]**. |
| Interoperability/maintainability: NFR-INTEROP-01–02, NFR-MAINT-01 | Consumer-driven API/status/schema contract tests across mobile, dashboard, backend, routing, sync/relay; version/deprecation review; migration rehearsal with rollback; cross-module regression. A shared change must list affected consumers and tested versions before merge/release. |
| AI reliability: NFR-AI-01–05 | Evaluate each module independently on an approved, versioned dataset against a named non-AI or simple baseline; report confidence/calibration where relevant, missing-data behavior, subgroup performance, override and adverse outcomes. Thresholds and promotion authority are **[PENDING OWNER DECISION]**. |

**Security requirements:** Authentication must define session expiration, revocation and recovery; authorization must enforce server-side role, resource and jurisdiction policy. All input from clients, devices and providers needs schema, size and content validation. API abuse controls shall bound rate and payload size without silently suppressing SOS receipt; rejected requests must be visible. Sensitive location, evidence, missing-person and compensation data require purpose-bound access, transport protection, approved at-rest protection, encryption key/secret custody, access audits, retention and deletion. Children's and vulnerable-person data require guardian/lawful authority and heightened disclosure review. Security incidents require an approved detection, triage, containment, notification and recovery owner/process. Exact controls, periods and legal basis are **[PENDING OWNER DECISION]**.

**Change control:** Contract owner, producing module and each consuming module review API/enum/status changes. Prefer additive versioned change with deprecation window; record compatibility and error semantics. Database changes require approved forward migration, backfill and rollback plan, dry run and data-integrity checks. Integrate independently testable modules behind approved interfaces; a feature-branch source file alone is not release evidence. Cross-module regression, backup/restore, security/privacy review and monitored rollback are release gates. No destructive migration is authorized by this SRS.

## 14. AI/ML module specifications and promotion gates

Each module is separate and currently **Proposed** or **Experimental**. No model performance or deployed integration is claimed. Inputs are permitted only under an approved purpose, data-access decision and privacy review. Each output must include model/configuration version, input provenance, timestamp, confidence or uncertainty where meaningful, explanation/limitations and a human decision record. Timeout, invalid input or low-quality data yields “no recommendation” or an approved conventional fallback; it never silently creates a verified fact.

| Module / IDs | Objective, inputs, output, dataset and baseline | Evaluation, oversight and deployment restriction |
|---|---|---|
| RL: FR-AI-RL-01–03 | **Experimental** response/routing optimization in a simulator. Candidate state: location, road graph, verified closures, incident priority and available resources; candidate actions: select next road edge/response allocation; candidate reward: travel time, unmet need and safety penalties. Exact state/action/reward weights, environment dynamics and algorithm are **[PENDING OWNER DECISION]**. Use approved synthetic/de-identified scenarios; conventional A* with same hard constraints is baseline. | Report route feasibility, travel-time distribution, hard-constraint violations, robustness to stale/blocked edges, subgroup/geographic effects and comparison with A*. Train/test scenario separation and reproducibility required. No autonomous live dispatch or operational routing; promotion requires independent safety review and owner approval. |
| User Data Analysis and Reporting: FR-AI-UDR-01–03 | Produce authorized, aggregate situational summaries from purpose-approved reports/observations, not person-level exposure. Dataset fields, aggregation, output audience and minimum cohort rules are **[PENDING OWNER DECISION]**. Baseline: deterministic counts/filters. | Evaluate factual accuracy, missingness, privacy leakage, subgroup coverage and calibration where inferential. Human analyst reviews publication; errors or uncertain data are labelled. No unrestricted raw-person access. |
| Rescue Prioritisation: FR-AI-RP-01–03 | Suggest review order/urgency to authorized coordinators using approved incident severity, location quality, time, vulnerability and resource context. Exact criteria, labels and policy are **[PENDING OWNER DECISION]**. Baseline: approved human rule/order. | Evaluate ranking quality, missed high-acuity cases, calibration, subgroup/geographic fairness and override rate; explain reasons and missing data. Human authority verifies, assigns and dispatches; model never acts autonomously. |
| Central AI Integration: FR-AI-CORE-01–03 | Optional governed interface for separately approved module outputs. Input contracts, orchestration need and downstream consumers are **[PENDING OWNER DECISION]**. Baseline: direct human review without aggregation. | Test authorization, provenance/version propagation, module isolation, timeout/fallback, contradictory outputs and disable/rollback. Integration approval for one model does not approve another; no unsupported fusion into a single certainty score. |

For each module, the owner shall record dataset provenance and consent/permission, train/validation/test separation, benchmark version, thresholds, performance by relevant subgroup, failure cases, model/version registry, audit log, intended user, explainability method, human override, monitoring and rollback. A performance result is valid only with run evidence and an approved operational scope. Selection of algorithm, data source, threshold and deployment decision remains **[PENDING OWNER DECISION]**.

## 15. Requirement maturity and verification governance

Allowed maturity values are **Proposed**, **Pending decision**, **Approved**, **In development**, **Implemented with evidence**, **Tested**, **Verified**, **Deferred** and **Rejected**. “Designed” and “Planned” in inherited source notes describe document maturity only; neither means implementation. A decision log records approver/date/rationale for approval or deferral. A commit/build and source path support implementation; executed test artifact supports Tested; independent acceptance review supports Verified. No requirement is promoted by this SRS.

For every Section 3/4 requirement, the stable ID and normative statement provide title/description and expected behavior. The owning component is its `FR-*` family (or NFR concern); trigger/precondition, input/output, validation, exception, dependency, priority and acceptance are provided in its row where available and in Sections 10–14 and the matrix below. **Any field not specified by those sources is [PENDING OWNER DECISION]** and blocks approval of that requirement for implementation, rather than inviting an invented value. The assigned person/approver is likewise pending. The matrix is a planning artifact, not an executed test report.

### 15.1 Critical acceptance scenarios

| Requirement ID | Test scenario | Preconditions | Expected result | Actual result | Status | Evidence |
|---|---|---|---|---|---|---|
| FR-SOS-05–06, FR-LOC-01–03 | Single click, double click, cancel, and retry without permission/location | Approved gesture policy and test build | Form-opening is not submission; quick SOS carries no fabricated coordinates; each receipt boundary is truthful | Not run | Proposed | Pending |
| FR-OFF-01–12, FR-COM-06 | Save report, restart, lose/recover network, retry duplicate and partial attachment | Approved local store/sync contract | Durable queue; one logical central record; partial/conflict state and evidence retained | Not run | Proposed | Pending |
| FR-BT-01–12, FR-COM-04–05 | Pair compatible devices, transfer/replay/expire message, deny permission | Supported real-device matrix and protocol | Trust/integrity/expiry rules hold; peer receipt never claims backend delivery | Not run | Proposed | Pending |
| FR-RES-03–07, FR-ADM-05–08 | Attempt unauthorized assignment, then authorized dispatch and completion claim | Role/state policy | Unauthorized operation rejected; claim distinct from independent rescue verification | Not run | Proposed | Pending |
| FR-ROUTE-01–08, FR-LOC-03 | Route with verified closure, stale graph, unavailable destination, no-route | Approved graph, closures and location policy | Closure avoided; uncertainty or no-route shown; no safety guarantee | Not run | Proposed | Pending |
| FR-WAL-04–13, FR-PEN-01–04, FR-LB-01–02 | Submit/duplicate, self-review, reject, approve, credit, reverse, appeal, reconcile; attempt disabled redemption | Approved policy/version and roles | One verified credit; no self-review or unreviewed penalty; ledger balances reconcile; money unavailable | Not run | Proposed | Pending |

### 15.2 Complete requirement-to-test register

The generated rows below enumerate each individual Section 3/4 ID. The scenario is a **suggested test objective**; module owners must replace broad objectives with cases, concrete fixtures and approved numeric thresholds before acceptance. `Not run` and `Pending` explicitly prevent inference of test success.

<!-- REQUIREMENT_TEST_MATRIX_START -->
| Requirement ID | Test scenario | Preconditions | Expected result | Actual result | Status | Evidence |
|---|---|---|---|---|---|---|
| FR-CIT-01 | Verify: citizen registration and login are included in the approved release scope, the system shall provide an account access workflow and shall… | Approved citizen workflow and test identity/device | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-CIT-02 | Verify: The citizen application shall allow a user to submit an SOS/emergency report containing the incident information agreed by the project, with… | Approved citizen workflow and test identity/device | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-CIT-03 | Verify: both SOS entry interactions are retained, the system shall provide a single-click form workflow and a distinct double-click quick-SOS… | Approved citizen workflow and test identity/device | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-CIT-04 | Verify: The citizen application shall allow submission of a non-emergency incident or hazard report using the incident categories and validation… | Approved citizen workflow and test identity/device | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-CIT-05 | Verify: request location permission before accessing protected device location and shall communicate whether a report uses current, last-known,… | Approved citizen workflow and test identity/device | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-CIT-06 | Verify: allow a user to submit a report without current GPS when the approved workflow permits, and shall not present missing or last-known location… | Approved citizen workflow and test identity/device | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-CIT-07 | Verify: evidence attachments are enabled, the application shall allow an authorized user to attach an optional photo or other approved evidence to a… | Approved citizen workflow and test identity/device | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-CIT-08 | Verify: display available report status and distinguish local save, pending synchronization, backend acknowledgement, verification, and resolution… | Approved citizen workflow and test identity/device | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-CIT-09 | Verify: display relevant disaster alerts and their source, issue/validity time, and freshness state when that information is supplied by an approved… | Approved citizen workflow and test identity/device | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-CIT-10 | Verify: support user notification preferences and notification delivery only if those channels and preferences are approved; it shall expose an… | Approved citizen workflow and test identity/device | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-CIT-11 | Verify: community assistance is enabled, the application shall let a user view assistance-related information and submit an assistance request or… | Approved citizen workflow and test identity/device | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-CIT-12 | Verify: distinguish an assistance offer from acceptance, active assistance, and confirmed completion, and shall not label an offer as a rescue. | Approved citizen workflow and test identity/device | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-CIT-13 | Verify: communicate whether displayed reports, alerts, and routes are current, cached, stale, expired, or unknown when the approved data provides the… | Approved citizen workflow and test identity/device | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-RES-01 | Verify: provide authorized responders with access to incidents relevant to their role or assignment, subject to an approved access-control policy. | Approved role, incident and assignment state | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-RES-02 | Verify: allow an authorized responder to review available incident information, including its reported time, location where available, status,… | Approved role, incident and assignment state | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-RES-03 | Verify: support creation, viewing, acceptance, update, reassignment, and closure of rescue assignments only as allowed by an approved workflow and… | Approved role, incident and assignment state | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-RES-04 | Verify: represent assignment progress separately from incident verification and incident resolution. | Approved role, incident and assignment state | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-RES-05 | Verify: team availability or capabilities are maintained, the system shall present the available information to authorized coordinators and shall… | Approved role, incident and assignment state | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-RES-06 | Verify: allow authorized responders to submit field updates related to an assignment or incident where the approved workflow supports such updates. | Approved role, incident and assignment state | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-RES-07 | Verify: preserve the distinction between a responder update, an authority-verified fact, and a confirmed outcome. | Approved role, incident and assignment state | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-RES-08 | Verify: be delivered through an approved client, either the authority dashboard or a separate rescue-team application. | Approved role, incident and assignment state | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ADM-01 | Verify: present incidents available to the signed-in authority user according to the approved role and access policy. | Authorized and unauthorized dashboard identities | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ADM-02 | Verify: provide incident list and detail views and shall present available incident status, verification state, report time, location, and update… | Authorized and unauthorized dashboard identities | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ADM-03 | Verify: valid location information is available, the dashboard shall provide a map-oriented view and shall identify incidents for which location is… | Authorized and unauthorized dashboard identities | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ADM-04 | Verify: allow authorized users to search or filter incidents using only criteria supported by the approved interface and data contract. | Authorized and unauthorized dashboard identities | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ADM-05 | Verify: allow an authorized user to record an incident verification decision only when the backend authorizes that role and the decision is supported… | Authorized and unauthorized dashboard identities | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ADM-06 | Verify: allow authorized status updates only through the approved backend workflow and shall display rejected or unavailable actions clearly. | Authorized and unauthorized dashboard identities | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ADM-07 | Verify: support rescue-team assignment actions only when those actions are exposed by the approved backend contract and permitted for the signed-in role. | Authorized and unauthorized dashboard identities | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ADM-08 | Verify: enforce role-based authorization on the server for protected dashboard actions; hiding a control in the user interface alone shall not… | Authorized and unauthorized dashboard identities | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ADM-09 | Verify: display relevant source, timestamp, freshness, and verification information where supplied, and shall distinguish missing/unknown values from… | Authorized and unauthorized dashboard identities | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ADM-10 | Verify: record an audit history for protected verification, status, and assignment actions when those workflows are enabled. | Authorized and unauthorized dashboard identities | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ADM-11 | Verify: provide loading, empty, stale/offline, and error states rather than presenting unavailable data as current. | Authorized and unauthorized dashboard identities | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-OFF-01 | Verify: the approved client supports offline reporting, it shall store eligible reports locally when the backend cannot be reached and shall identify… | Approved sync contract; supported device; network fault | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-OFF-02 | Verify: retain queued eligible reports/actions until they are synchronized, rejected, expired, or removed according to an approved retention and… | Approved sync contract; supported device; network fault | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-OFF-03 | Verify: The client and backend shall support retry of eligible submissions after transient failure without representing an unsuccessful attempt as… | Approved sync contract; supported device; network fault | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-OFF-04 | Verify: prevent repeated transmission of the same logical report or action from creating unintended duplicate logical records, using an… | Approved sync contract; supported device; network fault | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-OFF-05 | Verify: define how conflicts between local queued changes and backend state are detected and resolved, and shall not silently discard conflicting… | Approved sync contract; supported device; network fault | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-OFF-06 | Verify: expose the best-known delivery state separately for local save, queued transmission, peer receipt, backend receipt, and backend… | Approved sync contract; supported device; network fault | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-OFF-07 | Verify: preserve relevant creation/update timestamps and source information so that delayed data is not misrepresented as newly created or current. | Approved sync contract; supported device; network fault | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-OFF-08 | Verify: define behavior for application restart, interrupted synchronization, unavailable attachments, and partial synchronization before claiming… | Approved sync contract; supported device; network fault | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-OFF-09 | Verify: The offline client shall persist approved queued payloads and transfer metadata across application restart on every platform advertised as… | Approved sync contract; supported device; network fault | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-OFF-10 | Verify: Retryable items shall use an approved bounded exponential-backoff and expiry policy, preserving the logical submission ID; permanent… | Approved sync contract; supported device; network fault | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-OFF-11 | Verify: Synchronization shall report per-item and attachment-level outcomes, including partial success and conflicts, and retain unresolved data for… | Approved sync contract; supported device; network fault | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-OFF-12 | Verify: The offline queue shall prioritize messages according to an approved safety policy and enforce retention, storage quota, protection, and… | Approved sync contract; supported device; network fault | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-BT-01 | Verify: exchange only approved message types between compatible nearby devices when operating-system permissions and device capabilities permit. | Approved protocol; supported real devices | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-BT-02 | Verify: queue eligible messages for later delivery or relay according to approved store-and-forward rules, and shall expose queueing separately from… | Approved protocol; supported real devices | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-BT-03 | Verify: reject or stop relaying messages that are expired under the approved expiry policy. | Approved protocol; supported real devices | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-BT-04 | Verify: detect previously processed logical messages and avoid duplicate processing or duplicate logical reports in accordance with the shared… | Approved protocol; supported real devices | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-BT-05 | Verify: Acknowledgements shall state exactly what they confirm, such as transport-level receipt by a peer; they shall not imply backend receipt,… | Approved protocol; supported real devices | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-BT-06 | Verify: validate incoming messages and enforce approved size, format, expiry, relay, and security constraints before storage or relay. | Approved protocol; supported real devices | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-BT-07 | Verify: communicate permission denial, unsupported device capability, disconnection, and unsuccessful delivery distinctly where the platform exposes… | Approved protocol; supported real devices | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-BT-08 | Verify: define a supported-device and real-device verification matrix before describing Bluetooth communication as operational. | Approved protocol; supported real devices | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-BT-09 | Verify: Peer exchange shall establish approved device trust and protect message confidentiality/integrity, with key management and replay protection… | Approved protocol; supported real devices | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-BT-10 | Verify: Discovery and transfer shall report permission denial, unsupported hardware/OS, background-execution suspension and transfer interruption… | Approved protocol; supported real devices | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-BT-11 | Verify: Store-and-forward shall enforce approved message priority, expiry, hop/relay limits, duplicate suppression and battery/resource limits while… | Approved protocol; supported real devices | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-BT-12 | Verify: A peer receipt shall include only evidence of that peer's transport acceptance; later gateway/backend acknowledgements shall be correlated to… | Approved protocol; supported real devices | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-INT-01 | Verify: ingest external disaster, weather, map, or other situational information only from sources selected and authorized by the project. | Approved source, freshness and alert policy | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-INT-02 | Verify: For externally sourced information, the system shall retain and present available source and time metadata, including issue/validity… | Approved source, freshness and alert policy | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-INT-03 | Verify: determine and display stale, expired, or unknown freshness states using a policy approved for each information class. | Approved source, freshness and alert policy | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-INT-04 | Verify: present approved disaster alerts to relevant users or operators through approved client channels, without presenting peer reports as official… | Approved source, freshness and alert policy | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-INT-05 | Verify: represent cascading-risk relationships only when the project has approved the relationship types, supporting evidence, uncertainty, and… | Approved source, freshness and alert policy | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-INT-06 | Verify: distinguish observed reports, external-source alerts, and analytical inferences in the user-facing presentation wherever such classes are… | Approved source, freshness and alert policy | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-INT-07 | Verify: alert notification is enabled, the system shall classify approved emergency, warning, and informational categories and target recipients… | Approved source, freshness and alert policy | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-INT-08 | Verify: preserve alert source, validity, freshness, update, and cancellation state and shall expose stale or failed notification delivery where known. | Approved source, freshness and alert policy | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ROUTE-01 | Verify: use an approved representation of the road network and shall identify the source/version or freshness of that network when available. | Approved graph, closure and location fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ROUTE-02 | Verify: represent road closure or blockage information with provenance and freshness sufficient for the approved routing policy. | Approved graph, closure and location fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ROUTE-03 | Verify: The routing service shall calculate a route only according to an approved route objective and input contract, and shall return a documented… | Approved graph, closure and location fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ROUTE-04 | Verify: more than one acceptable route is available and the approved service supports alternatives, the system shall provide alternative route… | Approved graph, closure and location fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ROUTE-05 | Verify: The routing service shall not return a route that violates an approved hard safety constraint, including a road condition that the approved… | Approved graph, closure and location fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ROUTE-06 | Verify: display route generation time and relevant road-data freshness or uncertainty when supplied by the routing service. | Approved graph, closure and location fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ROUTE-07 | Verify: distinguish invalid requests, unavailable routing data/service, and absence of a valid route using approved response semantics. | Approved graph, closure and location fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ROUTE-08 | Verify: Route recalculation shall occur only under an approved trigger and shall make clear when a displayed route is no longer based on the latest… | Approved graph, closure and location fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-AI-RL-01 | Verify: the project proceeds with RL, it shall define a controlled environment, state, action space, transition behavior, reward, constraints, and… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-AI-RL-02 | Verify: Any RL routing experiment shall be compared with an approved baseline under the same documented scenarios and metrics, and results shall… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-AI-RL-03 | Verify: An experimental RL policy shall not bypass hard safety constraints or be used to direct real emergency response unless separately reviewed… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-AI-UDR-01 | Verify: a User Data Analysis and Report module is approved, it shall produce only the analysis outputs and summaries authorized for its defined users… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-AI-UDR-02 | Verify: Before processing user data for analysis, the module shall have approved data-use, minimization, privacy, provenance, retention, and access… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-AI-UDR-03 | Verify: Any analytical output shall identify its data timeframe and limitations and shall distinguish inference from observed or verified facts. | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-AI-RP-01 | Verify: a Rescue Prioritisation module is approved, it shall provide prioritisation support only under criteria approved by the responsible authority… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-AI-RP-02 | Verify: A prioritisation output shall not automatically constitute verification, assignment, dispatch, or a final decision; an authorized human role… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-AI-RP-03 | Verify: define how priority recommendations are explained, reviewed, overridden, audited, and assessed for data quality and bias before operational use. | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-AI-CORE-01 | Verify: a Central AI Integration module is approved, it shall expose only owner-approved interfaces between explicitly named AI/ML modules and… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-AI-CORE-02 | Verify: preserve the identity/version and provenance of AI/ML outputs and shall communicate unavailable, stale, or failed module results without… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-AI-CORE-03 | Verify: enforce the approved authorization and data-minimization rules for every AI/ML input and output it handles. | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-REC-01 | Verify: relief workflows are included, the system shall allow authorized users to record or review assistance needs using categories and procedures… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-REC-02 | Verify: resource information is maintained, the system shall present its source, last update, availability status, and responsible owner where those… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-REC-03 | Verify: relief allocation or distribution is included, the system shall distinguish a recorded need, an approved allocation, an in-progress delivery,… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-REC-04 | Verify: recovery workflows are included, the system shall support authorized updates to recovery-related status without erasing the incident and… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-INTG-01 | Verify: Each module-to-module interaction shall use an interface approved by the owners of the producing and consuming modules. | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-INTG-02 | Verify: keep status, error, timestamp, identity, and provenance semantics consistent across clients and services where those concepts are shared. | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-INTG-03 | Verify: Client applications shall obtain central data through approved backend interfaces rather than direct database access. | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-INTG-04 | Verify: Integrations shall handle unavailable dependencies and report partial failure without claiming that an incomplete operation succeeded. | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-SOS-01 | Verify: SOS notifications are approved, the system shall identify and notify nearby citizens who are eligible under an approved geographic, consent,… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-SOS-02 | Verify: provide SOS notification events to authorized rescue teams and administrators through approved channels. | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-SOS-03 | Verify: expose channel-specific notification states, including pending, delayed, failed, attempted, and acknowledged states, and shall distinguish… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-SOS-04 | Verify: The SOS interaction shall reduce accidental activation through an owner-approved confirmation/cancellation and duplicate-prevention policy,… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-SOS-05 | Verify: A single-click SOS action shall open the emergency reporting form, allow selection of an approved emergency category and entry of available… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-SOS-06 | Verify: A double-click quick-SOS action, if retained, shall initiate the approved quick-SOS workflow using only available and validated information;… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-COM-01 | Verify: Internet-connected clients shall submit and retrieve central records through approved backend interfaces. | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-COM-02 | Verify: direct local Wi-Fi communication is approved, the system shall specify the local endpoint, discovery/reachability assumptions, authorization,… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-COM-03 | Verify: an emergency Wi-Fi gateway is approved, it shall durably queue eligible messages and forward them to the central backend when connectivity… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-COM-04 | Verify: Bluetooth peer relay, if approved and implemented, shall preserve message identity, provenance, expiry, integrity, relay limits, and… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-COM-05 | Verify: keep direct local Wi-Fi, emergency gateway, Bluetooth peer relay, and internet-based communication as distinct paths with separately defined… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-COM-06 | Verify: Eligible local, gateway, and relayed messages shall synchronize to the central backend under an approved idempotent contract when… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ASSIST-01 | Verify: citizen assistance offers are enabled, the system shall allow only owner-approved low-risk categories and shall clearly prohibit dangerous… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ASSIST-02 | Verify: an offer is accepted or assistance starts, the system shall notify authorized rescue-team and administrator recipients using approved… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ASSIST-03 | Verify: The assistance lifecycle shall distinguish offer, acceptance, start, completion submission, independent verification,… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ASSIST-04 | Verify: a recipient is unconscious or unreachable, the system shall support an approved alternative verification procedure that does not require the… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-ASSIST-05 | Verify: Assistance offers, their verification, and their closure shall remain separate from official rescue assignments, dispatch, and incident… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-OBS-01 | Verify: support owner-approved structured community observations, including applicable water levels, blocked/flooded roads, fire/smoke, damage,… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-OBS-02 | Verify: An observation shall retain its source, observation time, location provenance, and location accuracy when supplied; missing values shall… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-OBS-03 | Verify: evidence is enabled, the system shall associate approved evidence with the observation and expose attachment upload/availability separately… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-OBS-04 | Verify: Authorized reviewers shall be able to record verification, correction, duplicate/related-record decisions, expiry or cleared status, and a… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-OBS-05 | Verify: User interfaces shall distinguish citizen observations from verified official information and shall identify stale, expired, disputed, and… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-VER-01 | Verify: award points for useful local disaster information only after an authorized independent verification and usefulness decision. | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-VER-02 | Verify: use a distinct process to reward independently verified genuine assistance. | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-VER-03 | Verify: support pending, verified, rejected, disputed, and unable-to-verify decisions for applicable claims, with evidence, responsible reviewer,… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-VER-04 | Verify: not automatically penalize honest mistakes, rejected reports, or unverifiable claims; any deliberate-fraud penalty shall require evidence,… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-WAL-01 | Verify: a reward-points feature is approved, the system shall maintain an auditable reward-points ledger and history with pending, available,… | Approved reward policy, wallet and ledger fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-WAL-02 | Verify: Reward points shall not be represented as monetary currency unless a separate approved conversion contract exists; any monetary/payment… | Approved reward policy, wallet and ledger fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-WAL-03 | Verify: Conversion, redemption for money, or withdrawal shall remain disabled/out of scope unless project-owner approval, committed funding,… | Approved reward policy, wallet and ledger fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-WAL-04 | Verify: An approved reward policy shall enumerate eligible contribution categories: useful incident reports, verified observations, reliable… | Approved reward policy, wallet and ledger fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-WAL-05 | Verify: Each submitted contribution shall retain contributor, source record, category, submission time, verification reference, policy version, and… | Approved reward policy, wallet and ledger fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-WAL-06 | Verify: The points wallet shall expose pending, available, lifetime-earned, redeemed-if-enabled, and reversed totals calculated from authorized… | Approved reward policy, wallet and ledger fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-WAL-07 | Verify: Every credit, hold, debit, redemption, reversal, or correction shall be an immutable, attributable transaction linked to a source,… | Approved reward policy, wallet and ledger fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-WAL-08 | Verify: The contributor shall be able to view permitted transaction history and the reason/status of pending, rejected, disputed, credited, and… | Approved reward policy, wallet and ledger fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-WAL-09 | Verify: A confirmed credit shall follow an approved independent verification and eligibility decision; a rejected, disputed, or unable-to-verify… | Approved reward policy, wallet and ledger fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-WAL-10 | Verify: A reversal or correction shall reference the original transaction, preserve it, record authority and rationale, prevent an unauthorized… | Approved reward policy, wallet and ledger fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-WAL-11 | Verify: Redemption, vouchers, withdrawal, monetary conversion, or other financial benefit shall remain disabled until all approvals in FR-WAL-03 plus… | Approved reward policy, wallet and ledger fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-WAL-12 | Verify: redemption is approved, a request shall reserve eligible points, record provider/reference and outcome, release or finalize the reservation… | Approved reward policy, wallet and ledger fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-WAL-13 | Verify: Reward-related notifications shall reflect actual contribution, verification, credit, rejection, reversal, appeal, and conditional redemption… | Approved reward policy, wallet and ledger fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-PEN-01 | Verify: Only a documented finding of deliberate fabrication, manipulated evidence, false completion, coordinated abuse, or repeated verified misuse… | Approved penalty, reviewer and appeal policy | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-PEN-02 | Verify: An authorized reviewer independent of the contributor and original disputed decision shall record evidence, rationale, conflict-of-interest… | Approved penalty, reviewer and appeal policy | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-PEN-03 | Verify: Affected users shall receive an explanation and a tracked appeal opportunity; the appeal reviewer shall be independent of the challenged… | Approved penalty, reviewer and appeal policy | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-PEN-04 | Verify: prevent reward/penalty reviewers from approving their own contribution, their own penalty decision, or a decision where an approved conflict… | Approved penalty, reviewer and appeal policy | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-LB-01 | Verify: enabled, a contribution profile and monthly/overall leaderboard shall use only eligible verified contributions and approved point totals;… | Approved ranking and privacy policy | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-LB-02 | Verify: Public recognition shall require approved visibility/privacy settings and shall never expose incident details, precise locations,… | Approved ranking and privacy policy | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-LEARN-01 | Verify: the Learning Centre is approved, it shall support owner-reviewed safety materials in approved formats, which may include short video,… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-LEARN-02 | Verify: The Learning Centre shall provide approved essential safety instructions for offline access where technically supported and shall show… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-LEARN-03 | Verify: Learning content shall state that it supplements official emergency guidance and does not replace emergency services, professional training,… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-MP-01 | Verify: missing-person management is approved, the system shall support a restricted case record containing approved description, last-known location… | Approved lawful access and case fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-MP-02 | Verify: Authorized users shall be able to submit and review sightings and search updates, retain case history, and record closure/reopening under an… | Approved lawful access and case fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-MP-03 | Verify: enforce purpose-bound restricted search and viewing, including field-level and photo access controls for missing-person records. | Approved lawful access and case fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-MP-04 | Verify: Access and emergency disclosure of missing-person information shall require approved authorization and be auditable; retention and deletion… | Approved lawful access and case fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-COMP-01 | Verify: compensation facilitation is approved, the system shall support applications for approved disaster-related damage/loss categories with… | Approved administering authority and application policy | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-COMP-02 | Verify: track an application reference and authority-supplied status, requests for additional information, approval/rejection reasons, and payment… | Approved administering authority and application policy | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-COMP-03 | Verify: Compensation documents and personal information shall be protected by approved authorization, access audit, retention, deletion, and… | Approved administering authority and application policy | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-COMP-04 | Verify: The platform shall facilitate submission and tracking only and shall not independently determine official eligibility or promise approval or… | Approved administering authority and application policy | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-LIFE-01 | Verify: The approved system scope shall account for preparedness, response, relief, recovery, and rehabilitation as distinct lifecycle concerns, even… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-LIFE-02 | Verify: preparedness or recovery workflows are approved, the system shall preserve responsible actor, status history, evidence, and delivery/receipt… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-LOC-01 | Verify: never substitute fabricated or default coordinates when location is unavailable and shall represent unavailable location explicitly across… | Approved location contract and provenance fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-LOC-02 | Verify: supplied, the system shall preserve whether location is current GPS, last-known, manually entered, or unavailable, along with capture… | Approved location contract and provenance fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-LOC-03 | Verify: Dashboard maps, mobile maps/routes, rescue assignments, and any dispatch workflow shall enforce the approved policy for unavailable,… | Approved location contract and provenance fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-LOC-04 | Verify: Historical records with uncertain location provenance shall be retained for controlled review and shall not be automatically reclassified,… | Approved location contract and provenance fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-POLL-01 | Verify: targeted community polls are approved, the system shall define eligible audiences, purpose, consent/notice, geographic targeting, survey… | Approved requirement-specific policy, roles and representative fixtures | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-API-01 | Verify: Before a shared API, event, or status contract changes, the project shall identify all existing consumers, including mobile, dashboard,… | Approved consumer inventory and change proposal | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-API-02 | Verify: Changes shall preserve existing report, SOS, assignment, status, routing, and dashboard behavior, or document an owner-approved… | Approved consumer inventory and change proposal | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| FR-API-03 | Verify: Before a database contract change is implemented, the project shall document and obtain approval for migration, backfill, deployment… | Approved consumer inventory and change proposal | Section 3/4 behavior holds; invalid or unavailable case is explicit | Not run | Proposed | Pending |
| NFR-SAFE-01 | Verify: communicate the difference between reported, peer-received, backend-acknowledged, verified, assigned, and resolved information wherever… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-SAFE-02 | Verify: not claim guaranteed message delivery, safe routing, verified information, or confirmed rescue without an authoritative state supporting the… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-SAFE-03 | Verify: expose stale, expired, unknown, or unavailable information rather than silently presenting it as current. | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-SEC-01 | Verify: Protected operations and information shall be accessible only to authenticated users and authorized roles under an approved access-control… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-SEC-02 | Verify: Credentials, database secrets, and provider keys shall not be embedded in public client code or committed as project data. | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-SEC-03 | Verify: Inputs received from clients, external providers, or nearby devices shall be validated before use or persistence. | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-SEC-04 | Verify: Sensitive personal, location, photo, missing-person, compensation, and operational data shall be protected against unauthorized access and… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-PRIV-01 | Verify: request user permission before accessing protected location information and shall limit location use and disclosure to an approved purpose. | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-PRIV-02 | Verify: Development and test workflows shall use synthetic data unless real personal data use is specifically authorized and protected. | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-PRIV-03 | Verify: define retention, deletion, access, and disclosure rules for personal data, location, photos, and reports before production use. | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-PRIV-04 | Verify: collect and disclose only data necessary for an approved purpose and shall apply stricter purpose-bound access to vulnerable-person and other… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-RES-01 | Verify: tolerate network interruptions and transient dependency failures in the workflows designated as offline-capable, without falsely reporting… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-RES-02 | Verify: Retryable operations shall be designed to avoid unintended duplicate logical actions and preserve user-visible failure/queue states. | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-DATA-01 | Verify: Information with a time-sensitive meaning shall retain sufficient timestamp and source context to support freshness assessment. | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-DATA-02 | Verify: distinguish missing, unknown, stale, and verified information rather than substituting an invented value. | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-USE-01 | Verify: Emergency and status interfaces shall communicate action outcomes and uncertainty in clear language, including local-only and unavailable… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-USE-02 | Verify: Interfaces shall provide understandable feedback when permissions, connectivity, external services, or device capabilities are unavailable. | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-INTEROP-01 | Verify: Shared interfaces and status semantics shall be documented, versioned, and approved by relevant module owners before dependent modules treat… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-AI-01 | Verify: AI/ML outputs shall include provenance, relevant uncertainty/limitations, and a clear distinction from observed or verified facts. | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-AI-02 | Verify: AI/ML outputs affecting prioritisation or route presentation shall be reviewable by authorized humans and shall not override separately… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-AI-03 | Verify: AI/ML evaluation shall be reproducible and shall report the evaluation scenarios, baseline, measures, limitations, and adverse results… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-AUD-01 | Verify: Protected authority and responder actions shall be traceable according to an approved audit policy. | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-MAINT-01 | Verify: Module boundaries shall permit independent development and integration through documented interfaces rather than unreviewed assumptions. | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-PERF-01 | Verify: Response-time, throughput, storage, battery, and scale targets shall be specified and measured for each deployment context before performance… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-AVAIL-01 | Verify: Availability, recovery-time, recovery-point, and continuity targets shall be approved for any hosted or operational deployment. | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-LOC-01 | Verify: Location values, provenance, accuracy, and timestamps shall be validated and preserved where present; unavailable values shall not be… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-NOTIF-01 | Verify: Notification interfaces shall distinguish channel, recipient eligibility, attempt, pending/delayed/failed state, provider acceptance, device… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-INTEROP-02 | Verify: API and status changes shall be assessed against existing consumers and preserve behavior or use an approved compatibility/versioning… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-AUD-02 | Verify: Sensitive access, emergency disclosure, verification, reward/penalty decisions, application decisions, and approved monetary transactions… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-ACCESS-01 | Verify: Approved user-facing emergency, learning, and notification workflows shall specify accessibility and localization behavior, including… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-AI-04 | Verify: AI/ML modules shall have module-specific data permissions, failure boundaries, evaluation criteria, human oversight, and override rules;… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-AI-05 | Verify: AI/ML evaluation and operational approval shall assess relevant fairness, bias, data quality, and disparate-impact risks under an approved… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
| NFR-AVAIL-02 | Verify: Backup, restoration, and disaster-recovery procedures shall be defined and verified for any deployment that stores central operational… | Approved requirement-specific policy, roles and representative fixtures | Section 4 quality rule holds with approved measure/evidence | Not run | Proposed | Pending |
<!-- REQUIREMENT_TEST_MATRIX_END -->

## 16. Development Strategy, Implementation Phases and Delivery Roadmap

These are **proposed development phases, not implementation status or a claim of completion**. Each module can be built and tested with contract fixtures/mocks after its own interface is approved. Integration is incremental; Phase 8 is the system-wide release gate, not the first opportunity to test. Phase numbers indicate dependency order, while independent workstreams may overlap. A phase exits only on the specified evidence; no phase is marked complete here.

```mermaid
flowchart LR
 P1[1 Foundation] --> P2[2 Reporting and rescue]
 P1 --> P3[3 Offline and communication]
 P1 --> P4[4 Intelligence and routing]
 P2 --> P5[5 AI/ML]
 P4 --> P5
 P2 --> P6[6 Community and rewards]
 P3 --> P6
 P2 --> P7[7 Relief and recovery]
 P3 --> P7
 P1 --> P8[8 Integration and deployment]
 P2 --> P8
 P3 --> P8
 P4 --> P8
 P5 --> P8
 P6 --> P8
 P7 --> P8
```

### 16.1 Phase 1 – Core Platform Foundation

1. **Objective:** establish trustworthy identity, role, backend, persistence, citizen and dashboard shells, and shared API/status contracts.
2. **Included IDs:** FR-CIT-01; FR-ADM-01, 08, 11; FR-INTG-01–04; FR-API-01–03; NFR-SEC-01–03, NFR-INTEROP-01–02, NFR-MAINT-01.
3. **Modules/submodules:** authentication/authorization, role grants, user lifecycle, Express service foundation, Prisma/MySQL persistence, mobile navigation/session, dashboard session and API clients, audit/error contract.
4. **Earlier dependencies:** none; owner must approve account scope, role/jurisdiction matrix and initial contracts.
5. **Development tasks:** inventory existing source/consumers; define API version, status/error vocabulary, identity and location representation; build protected skeletons and independent contract fixtures; review existing schema before any migration.
6. **Deliverables:** approved contract catalog, role matrix, service/client skeletons, migration proposal where needed, contract tests and security baseline.
7. **API/database dependencies:** identity/session, user/role, audit and shared status contracts; physical schema/migration needs FR-API-03 approval. No dashboard direct DB access.
8. **Testing:** auth positive/negative, permission/jurisdiction, API schema/error, migration dry run, client mock-contract and audit tests.
9. **Acceptance:** forbidden actions fail server-side; authorized clients read only scoped data; contracts and migration plan identify consumers.
10. **Exit:** approved foundation contracts and passing recorded tests; no claim of production deployment.
11. **Risks/decisions:** registration/recovery, responder client, roles, data retention, location nullability, integration branch/source ownership **[PENDING OWNER DECISION]**.

### 16.2 Phase 2 – Emergency Reporting and Rescue Coordination

1. **Objective:** submit and review SOS/reports safely, manage location, notifications, incident and responder lifecycles.
2. **Included IDs:** FR-CIT-02–08, 10; FR-SOS-01–06; FR-LOC-01–04; FR-ADM-02–07, 10; FR-RES-01–08; FR-VER-03; NFR-LOC-01, NFR-NOTIF-01, NFR-SAFE-01–03, NFR-AUD-01.
3. **Modules/submodules:** report/SOS forms, evidence/location, notification, authority review, verification/status, team assignment/acknowledgement, field update and outcome verification.
4. **Earlier dependencies:** Phase 1 identity, roles, canonical API/status and central persistence; location contract must be settled before routing/dispatch reliance.
5. **Development tasks:** remove the documented fabricated-location path through an approved cross-module design; specify gesture/cancellation and duplicates; build report/assignment state machines, permission checks and channel receipts.
6. **Deliverables:** report/SOS and authority/responder workflows, notification contract, status history, location-safety evidence and integration fixtures.
7. **API/database dependencies:** incident/SOS/location/evidence, status history, team/assignment, notification attempt and audit contracts; migrations subject to FR-API-03.
8. **Testing:** online/no-location/permission-denied report; quick SOS/cancel/retry; unauthorized updates; assignment vs dispatch vs verified outcome; channel failure.
9. **Acceptance:** no fabricated location, duplicate report or unsupported delivery/rescue claim; central transitions are authorized and auditable.
10. **Exit:** critical location defect corrected and verified for affected flows before location-dependent operational use; workflow tests recorded.
11. **Risks/decisions:** exact SOS interaction, jurisdiction, responder client, verification/evidence, notification provider and location operational policy **[PENDING OWNER DECISION]**.

### 16.3 Phase 3 – Offline and Emergency Communication

1. **Objective:** durable offline capture/sync and optional trusted peer/local/gateway communication with distinct receipts.
2. **Included IDs:** FR-OFF-01–12; FR-BT-01–12; FR-COM-01–06; NFR-RES-01–02, NFR-DATA-01–02.
3. **Modules/submodules:** local store, sync queue, retry/backoff, conflict/attachment recovery, Bluetooth discovery/trust/relay, direct local Wi-Fi and emergency gateway.
4. **Earlier dependencies:** Phase 1 identity/API/idempotency and Phase 2 report/SOS/status semantics; storage and relay work can prototype in parallel against approved fixtures.
5. **Development tasks:** decide platform-specific durable storage; define stable IDs, partial sync and clock policy; implement encrypted/validated message envelope, expiry, hop limits, replay checks and background/battery handling.
6. **Deliverables:** offline queue and sync protocol, supported-device matrix, optional peer/gateway prototypes with real-device evidence, receipt UI and failure guide.
7. **API/database dependencies:** idempotent sync and attachment outcomes; optional relay/gateway identity and receipt schema; backend authoritative receipt remains separate.
8. **Testing:** restart/crash/network loss, duplicate replay, conflict, partial attachment, permission denial, unsupported device, battery and cross-device transport.
9. **Acceptance:** queued data survives approved restart scenarios; retries yield one logical record; peer/gateway acknowledgement never masquerades as backend receipt.
10. **Exit:** approved supported-platform matrix and recorded resilience/security tests for each enabled channel; unsupported channels remain labelled unavailable.
11. **Risks/decisions:** JSON-file versus SQLite/native store and Web durability, OS restrictions, transport protocol, key/trust model, gateway ownership **[PENDING OWNER DECISION]**.

### 16.4 Phase 4 – Disaster Intelligence and Routing

1. **Objective:** present source-attributed disaster/weather intelligence and conventional A* routes with closures, freshness and uncertainty.
2. **Included IDs:** FR-CIT-09, FR-CIT-13; FR-ADM-09; FR-INT-01–08; FR-OBS-01–05; FR-POLL-01; FR-ROUTE-01–08; FR-LOC-02–03; NFR-DATA-01–02, NFR-SAFE-02–03.
3. **Modules/submodules:** provider adapters, official alert/observation classification, geographic risk and cascading-risk policy, polls if approved, road graph, closure review, A* and alternatives.
4. **Earlier dependencies:** Phase 1 API/identity and Phase 2 location/verification; provider adapters and synthetic routing can be developed independently against fixtures.
5. **Development tasks:** approve sources/licensing; normalize provenance/severity/time; define conflict/expiry policies; obtain road graph, closure evidence and route objective; specify no-route/recalculation and alternative criteria.
6. **Deliverables:** provider catalog, alert/observation contracts, reviewed road-network dataset, routing contract, uncertainty UI and reproducible route tests.
7. **API/database dependencies:** source/alert/observation/closure history and route request/response contracts; no unapproved live provider or graph presumed.
8. **Testing:** stale/conflicting/expired warnings, geofence and severity, closure/no-route, invalid/unavailable location and route recalculation.
9. **Acceptance:** official and unverified information remain distinct; blocked segments excluded under policy; no-route and stale graph display explicitly.
10. **Exit:** approved data-source and road-network scope, recorded provider/route tests and safe failure handling.
11. **Risks/decisions:** providers, licensing, coverage, map accuracy, cascade model, poll consent, freshness and safety language **[PENDING OWNER DECISION]**.

### 16.5 Phase 5 – AI and Machine Learning

1. **Objective:** evaluate four independent modules without autonomous emergency decisions.
2. **Included IDs:** FR-AI-RL-01–03; FR-AI-UDR-01–03; FR-AI-RP-01–03; FR-AI-CORE-01–03; NFR-AI-01–05.
3. **Modules/submodules:** RL simulator, user data analysis/reporting, rescue prioritization, optional central AI integration, evaluation and model governance.
4. **Earlier dependencies:** Phases 2 and 4 for stable semantics/data and conventional A* baseline; research prototypes may run earlier on approved synthetic datasets. Central integration waits for each module's approved contract.
5. **Development tasks:** define permitted datasets, state/actions/reward/constraints, baseline, labels, metrics, fairness cohorts, explanations, human override, model/version and disable path.
6. **Deliverables:** separate module specifications, reproducible datasets/scenarios, model cards/evaluation reports, independent interfaces and human review design.
7. **API/database dependencies:** least-privilege read/feedback interfaces; model result provenance/audit; no direct production database access or dispatch write scope.
8. **Testing:** baseline comparison, safety violations, missing/stale input, bias/fairness, confidence, timeout, override and rollback.
9. **Acceptance:** every claimed result has run evidence; no module silently verifies, assigns or dispatches; adverse results reported.
10. **Exit:** research evaluation reviewed; any operational promotion needs separate owner/safety approval and does not follow automatically from phase exit.
11. **Risks/decisions:** data rights/quality, algorithm, reward weights, evaluation thresholds, fairness method and deployment scope **[PENDING OWNER DECISION]**.

### 16.6 Phase 6 – Community and Reward Ecosystem

1. **Objective:** safe volunteer assistance and independently verified contribution rewards with auditable points accounting and due process.
2. **Included IDs:** FR-CIT-11–12; FR-ASSIST-01–05; FR-VER-01–04; FR-WAL-01–13; FR-PEN-01–04; FR-LB-01–02; FR-OBS-04–05; NFR-AUD-02, NFR-PRIV-04.
3. **Modules/submodules:** task risk/eligibility, offers/progress/outcome verification, reward policy/rules, contribution review, wallet/ledger, leaderboard/profile, penalty/appeal, conditional redemption.
4. **Earlier dependencies:** Phase 1 identity/roles/transactions, Phase 2 review/notifications, Phase 3 sync for offline contribution claims; community assistance and wallet ledger can be built in parallel against agreed verification contract.
5. **Development tasks:** approve safe categories, verifier separation and evidence; define reward version/bounds and duplicate key; implement atomic ledger/reconciliation, appeal and privacy-filtered ranking. Design redemption behind disabled gate.
6. **Deliverables:** community workflow, policy register, proposed/approved logical schema and contracts, wallet/history, verification/appeals, fraud controls and reconciliation evidence.
7. **API/database dependencies:** contribution/source IDs, verification, policy/rules, wallet, immutable transactions, penalty/appeal, optional snapshots/redemption; physical Prisma changes require review and migration approval.
8. **Testing:** self-approval denial; rejected/unverified no credit; duplicate/concurrent credit; reversal/appeal; penalty evidence; wallet reconciliation; privacy and disabled redemption.
9. **Acceptance:** every available point has one approved verification and ledger event; no direct balance edits, automatic honest-error penalty or unapproved financial transaction.
10. **Exit:** owner-approved point/eligibility policy and passing audit/reconciliation/fairness tests for enabled non-monetary scope; monetary features remain disabled unless independently approved.
11. **Risks/decisions:** point values/caps, reviewer authority, evidence/conflicts, fraud/appeal policy, leaderboard consent, funding/legal/tax/provider **[PENDING OWNER DECISION]**.

### 16.7 Phase 7 – Relief, Recovery and Additional Services

1. **Objective:** extend preparedness, learning, missing-person, compensation/Muavza, relief distribution and recovery without implying official entitlement.
2. **Included IDs:** FR-LEARN-01–03; FR-MP-01–04; FR-COMP-01–04; FR-REC-01–04; FR-LIFE-01–02; FR-POLL-01 where preparedness use is approved; NFR-PRIV-03–04, NFR-ACCESS-01.
3. **Modules/submodules:** Learning Centre, missing-person case/sighting, compensation application tracking, needs/resources/allocation/delivery/receipt, recovery status and lifecycle history.
4. **Earlier dependencies:** Phase 1 identity/data protection, Phase 2 statuses/notifications and Phase 3 offline sync where offered. Learning content may be built independently after content ownership approval.
5. **Development tasks:** establish authoritative content/case owners, guardian/lawful disclosure rules, compensation authority integration, resource ownership and separate allocation/delivery/receipt states.
6. **Deliverables:** approved content and service workflows, privacy/access policy, authority contract, status history and test fixtures.
7. **API/database dependencies:** learning content/version; protected missing-person records/sightings; application references/authority statuses; resource/relief/recovery histories, all through approved backend APIs.
8. **Testing:** sensitive search/access denial, guardian authorization, stale content, compensation no-false-approval, allocation vs receipt, retention/deletion and recovery history.
9. **Acceptance:** platform does not decide official compensation eligibility or payment; vulnerable-person data is protected; recorded need is distinct from delivered relief.
10. **Exit:** each enabled service has approved authority/privacy/content rules and recorded end-to-end tests; undecided services remain proposed.
11. **Risks/decisions:** legal authority, identity/guardian proof, retention, benefit/payment integration, resource evidence and content maintenance **[PENDING OWNER DECISION]**.

### 16.8 Phase 8 – Integration, Testing and Deployment

1. **Objective:** integrate enabled modules, verify safety/security/privacy and deploy only an approved scope with monitoring/rollback.
2. **Included IDs:** all Section 3 FR and Section 4 NFR IDs for enabled release scope, especially FR-INTG-01–04, FR-API-01–03, NFR-AVAIL-01–02, NFR-PERF-01 and NFR-INTEROP-01–02.
3. **Modules/submodules:** contract integration, database migration validation, cross-module regression, security/privacy, performance/load, device/offline, AI evaluation, backup/restore, deployment/monitoring.
4. **Earlier dependencies:** evidence from Phases 1–7 for included modules; conditional/deferred modules require explicit scope decision, not forced completion.
5. **Development tasks:** assemble compatible revisions; execute migration rehearsal and rollback; run end-to-end and negative tests; verify dashboards/alerts, queues, model boundaries, observability, incident response and recovery.
6. **Deliverables:** integration build, test/evidence matrix, defect disposition, approved release scope, migration/rollback package, operations guide, monitoring and recovery report.
7. **API/database dependencies:** versioned contracts and consumer inventory; approved schema rollout/backfill; provider and model interfaces for enabled scope.
8. **Testing:** API integration, migration/data integrity, security/privacy, load, offline/device compatibility, AI baseline/safety, backup restoration, deployment smoke and rollback.
9. **Acceptance:** each enabled requirement has passing evidence against approved criteria; critical safety defects resolved; measured targets and known limitations recorded.
10. **Exit:** accountable owner accepts recorded release evidence and operational readiness; no phase or feature is marked complete merely because it appears in this roadmap.
11. **Risks/decisions:** operational owner, deployment topology, service targets, incident response, remaining defects and release authority **[PENDING OWNER DECISION]**.

### 16.9 Requirement-to-phase traceability matrix

Ranges include **every individual ID in the range**. Primary phase owns specification and module acceptance; Phase 8 applies to every enabled requirement for integration evidence. Shared prerequisites are shown in the phase details above.

| Requirement IDs | Primary phase | Cross-phase dependency |
|---|---|---|
| FR-CIT-01; FR-ADM-01; FR-ADM-08; FR-ADM-11; FR-INTG-01–04; FR-API-01–03 | 1 | 8 |
| FR-CIT-02–08; FR-CIT-10; FR-SOS-01–06; FR-LOC-01–04; FR-ADM-02–07; FR-ADM-10; FR-RES-01–08 | 2 | 1, 8 |
| FR-OFF-01–12; FR-BT-01–12; FR-COM-01–06 | 3 | 1, 2, 8 |
| FR-CIT-09; FR-CIT-13; FR-ADM-09; FR-INT-01–08; FR-OBS-01–05; FR-ROUTE-01–08 | 4 | 1, 2, 8 |
| FR-AI-RL-01–03; FR-AI-UDR-01–03; FR-AI-RP-01–03; FR-AI-CORE-01–03 | 5 | 2, 4, 8 |
| FR-CIT-11–12; FR-ASSIST-01–05; FR-VER-01–04; FR-WAL-01–13; FR-PEN-01–04; FR-LB-01–02 | 6 | 1, 2, 3, 8 |
| FR-LEARN-01–03; FR-MP-01–04; FR-COMP-01–04; FR-REC-01–04; FR-LIFE-01–02; FR-POLL-01 | 7 | 1, 2, optional 3, 8 |
| Every Section 4 NFR ID | 8 for integrated release; concern-specific verification in Phases 1–7 | All enabled phases |

**Parallel work:** citizen and dashboard shells, provider adapters and synthetic routing, offline storage and Bluetooth transport, the four AI research modules, Learning Centre content, and reward policy/ledger design can proceed in parallel after their respective interface/data/approval boundaries are established. **Must wait:** real dispatch use waits for location and role safety gates; central sync waits for idempotent backend contract; Bluetooth claims wait for real-device testing; live intelligence waits for approved providers; AI operational use waits for module-specific evaluation/safety approval; confirmed points wait for independent verification; monetary redemption waits for FR-WAL-11; compensation status waits for an authorized authority source. This sequencing preserves independent module tests and avoids one forced development milestone.

## 17. Open decision register and document control

The detailed pending decisions in Section 6 remain open. Additional decisions exposed by this enhancement are: exact reward categories/values/minimum/maximum/caps and policy versioning; verifier independence/conflict criteria; penalty action schedule and appeal deadline; points balance definitions and negative-balance/reversal policy; leaderboard consent/tie/ranking period; redemption funding/legal/tax/provider gate; status actor/transition matrix and receipt evidence format; API/schema owners and error/idempotency retention; quantitative quality targets and release authority. Each is **[PENDING OWNER DECISION]** until owner, date, rationale and affected requirement IDs are recorded. Unresolved decisions block final approval of dependent requirement details, not independent design or testing against explicit assumptions.

**Change history:** This revision preserves inherited IDs and adds FR-OFF-09–12, FR-BT-09–12, FR-WAL-04–13, FR-PEN-01–04 and FR-LB-01–02. The pre-enhancement SRS is retained in [`SRS_PRE_ENHANCEMENT_BACKUP.md`](SRS_PRE_ENHANCEMENT_BACKUP.md). No implementation or test status is asserted by this change.

---

**End of proposed SRS working baseline.**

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
| Offline storage and synchronization | FR-OFF-01–08 | **Designed** conceptually; current progress and durable behavior need confirmation | Not established |
| Bluetooth exchange | FR-BT-01–08 | **Designed** conceptually; protocol/platform/security choices **Pending confirmation** | Not established |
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
| Verification, reward points, and monetary boundary | FR-VER-01–04, FR-WAL-01–03 | **Proposed / Pending confirmation**; no reward ledger/payment capability established | Not established |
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
| RGA-A-04 | FR-CIT-08, FR-OFF-01–08, FR-COM-06 | Must / Designed or proposed; synchronization details pending |
| RGA-A-05 | FR-SOS-01–03, FR-CIT-10, FR-ADM-02, NFR-NOTIF-01 | Must / Proposed; notification delivery not established |
| RGA-B-01 | FR-COM-01, FR-API-01–02, FR-INTG-03, NFR-INTEROP-01–02 | Must / Proposed; contracts pending |
| RGA-B-02 | FR-BT-01–08, FR-COM-04 | TBD / Proposed; mock is not production transport |
| RGA-B-03 | FR-COM-02 | TBD / Proposed; pending network/security design |
| RGA-B-04 | FR-COM-03 | TBD / Proposed; pending gateway design |
| RGA-B-05 | FR-BT-02–06, FR-COM-04 | TBD / Proposed; protocol pending |
| RGA-B-06 | FR-BT-05, FR-OFF-06, FR-COM-05 | Must / Proposed; acknowledgement boundaries pending |
| RGA-B-07 | FR-COM-03, FR-COM-06, FR-OFF-01–08 | Must for approved offline scope / Proposed |
| RGA-C-01 | FR-ASSIST-01 | Must / Proposed; category policy pending |
| RGA-C-02 | FR-ASSIST-02, FR-SOS-02–03 | Must / Proposed; channels pending |
| RGA-C-03 | FR-ASSIST-03–04 | Must / Proposed; independent verification pending |
| RGA-C-04 | FR-ASSIST-05, FR-RES-03–04 | Must / Proposed |
| RGA-D-01 | FR-OBS-01 | Should / Proposed; categories pending |
| RGA-D-02 | FR-OBS-02–03, FR-LOC-02, NFR-DATA-01 | Must / Proposed |
| RGA-D-03 | FR-OBS-04–05, FR-ADM-05, FR-ADM-10 | Must / Proposed |
| RGA-E-01 | FR-VER-01, FR-WAL-01 | Should / Proposed; verification policy pending |
| RGA-E-02 | FR-VER-02, FR-ASSIST-03–04 | Should / Proposed |
| RGA-E-03 | FR-VER-04 | Must / Proposed; due-process policy pending |
| RGA-E-04 | FR-VER-03, FR-ASSIST-04, FR-ADM-05 | Must / Proposed |
| RGA-E-05 | FR-WAL-01–02 | Should / Proposed; ledger policy pending |
| RGA-E-06 | FR-WAL-02–03 | TBD / Pending project-owner, funding, legal/compliance, and provider decisions |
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

**End of SRS working baseline.**

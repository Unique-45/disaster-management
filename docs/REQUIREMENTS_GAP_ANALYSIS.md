# ResQ-Safe 360 Requirements Gap Analysis

## 1. Purpose and scope

This document analyzes the requirements in the supplied project vision against existing project documentation and the implementation source available in local Git refs. It is a **requirements and source gap analysis**, not an approved requirements baseline, implementation report, test report, or release decision. It preserves the requested scope, records conflicts and unknowns, and proposes decisions and acceptance criteria for owner review before existing specifications are updated.

The analysis covers emergency reporting and SOS; internet, Bluetooth, local Wi-Fi, and gateway communication; community assistance; local disaster observations; verification and rewards; weather/disaster awareness and learning; missing persons; compensation/relief applications; disaster lifecycle capabilities; and four separately scoped AI/ML modules. “Not found” means no relevant implementation was found in the inspected source snapshots, not proof that no work exists elsewhere.

## Master SRS reconciliation — 30 November 2026

The proposed requirements authority is [SRS.md](project-overview/SRS.md); its owner approval remains pending. RGA IDs are analysis identifiers only. SRS §9.1 now maps them to requirement IDs; the instruction below to map them after owner review is historical. This analysis does not set the first-release boundary or staffing.

| Audit delta | SRS control and interpretation |
|---|---|
| Connected MVP versus original routing-first demonstration | SRS §2.2.1 and phases 1–2 propose a connected report/SOS and authority workflow. Routing is phase 4 unless OD-01 approves another release scope. B-01–B-03 block an emergency MVP. |
| Offline, Bluetooth and nearby communication | FR-OFF-09–12, FR-BT-09–12 and SRS §20 refine durability/receipts; OD-04/05 remain open. Native JSON/web memory and mock gateway are snapshot facts, not complete transport. |
| Four AI/ML modules | FR-AI-RL/UDR/RP/CORE remain independent. OD-09/10/18 govern task, data and evaluation; A* is not a general baseline for RL allocation. |
| Reward, verification and appeal | FR-WAL-04–13, FR-PEN-01–04 and FR-LB-01–02 extend the earlier RGA matrix; OD-11–13 are open. No implemented ledger or redemption is inferred. |
| Security and observability | NFR-SEC-05–07 and NFR-OBSERV-01 add explicit proposed gates; OD-02/14/17 pending. |
| Execution and release | SRS §16 has eight phases, §21 assigns development to Codex, §22 lists OD-01–18, and §23 lists B-01–B-08. Member 1–5 labels in the analysis are historical responsibility proposals. |

## 2. Inspection methodology and limitations

The current branch was `feature/documentation`. Existing work shown by `git status --short` was preserved. Available refs were inspected with read-only `git branch`, `git ls-tree`, `git show`, and `git grep`; no fetch, checkout, or branch switch was performed. Source snapshots are separate and do not establish an integrated build or deployed system.

| Ref inspected | Commit | Observed source scope |
|---|---|---|
| `origin/feature/backend` | `809cb67467e4c52a555cd888ecec0dd77cad986e` | Express backend, Prisma schema/migration, and MySQL integration code. |
| `origin/feature/mobile-app` | `edf3d49e24a1fe811ded6373ab8e1870dc9e4c4a` | Flutter/Dart application, mock services, remote repositories, local report storage, and client tests. |
| `origin/feature/dashboard` | `46d7cb7c8550cd2658a778771cc6086b2782e6a1` | Next.js dashboard, API client, mock fallback, components, and tests. |
| `origin/feature/routing-rl` | `188463866b4bea77da2e218d10a19df2a4c3e451` | Python/FastAPI routing service using NetworkX and A*. |
| `origin/feature/bluetooth-offline` | `e2de85c10990c10312ed69ca00706ae27792c82b` | Root `README.md` only; no transport source in this ref. |
| `origin/feature/dashboard-integration` | `e2de85c10990c10312ed69ca00706ae27792c82b` | Root `README.md` only; no Flutter/dashboard integration source in this ref. |
| `origin/feature/integration` | `e2de85c10990c10312ed69ca00706ae27792c82b` | Root `README.md` only; no integration source in this ref. |

The reviewed documentation included the project overview, scope, SRS, system architecture, SDS, API and database references, offline/Bluetooth, routing/RL, security, critical-defect specification, test plan/cases/report, documentation inventory, and available root proposal files. Existing documentation is itself a mixture of source-derived findings and proposals; it is not treated as owner approval. Test files and test plans were not executed and are not evidence of passing behavior. No services, builds, migrations, or database queries were run.

### Classification meanings

Each matrix row uses one of the requested labels:

- **Implemented — source evidenced:** Relevant implementation is visible in the inspected source. This does not establish runtime or release readiness.
- **Partially implemented:** Some relevant source behavior exists, but material requirements remain missing or incomplete.
- **Documented / proposed only:** The capability is described in project materials, without implementation evidence in inspected source.
- **Not found:** No relevant implementation or sufficiently detailed specification was found in inspected material.
- **Needs owner confirmation:** Evidence, policy, intended scope, or ownership is ambiguous or conflicting.

Requirement IDs in this analysis use `RGA-<group>-<number>`. They are traceability IDs for this analysis, **not approved or replacement SRS requirement IDs**. SRS §9.1 now contains the proposed RGA-to-SRS map. After owner review, carry approved mappings into the central task tracker. Every implementation task should eventually have a task ID, owner, branch, dependencies, acceptance criteria, test evidence, and integration status; none of those task records or outcomes is created or asserted by this analysis.

## 3. Existing architecture and verified technology baseline

| Layer | Source-evidenced baseline | Scope boundary / caveat |
|---|---|---|
| Citizen mobile | Flutter and Dart (`origin/feature/mobile-app:mobile-app/lib/main.dart`, `app.dart`, and feature modules). App composition selects mock repositories on Web by default or when `USE_MOCK` is set; native configuration can select remote repositories. | A source path or mock screen does not demonstrate a release build, supported device matrix, or end-to-end integration. |
| Backend/API | Node.js and Express with TypeScript, route controllers, Zod validators, and services (`origin/feature/backend:backend/src/app.ts`, `routes/`, `controllers/`, `validators/`, `services/`). | Some routes are optional-auth and authentication has known gaps; endpoints and source-level wiring are not evidence of deployment. |
| Database | MySQL through Prisma (`backend/prisma/schema.prisma`, `backend/prisma/migrations/0_init/migration.sql`). `IncidentReport`, `RoadClosure`, `AssistanceOffer`, `RescueTeam`, `RescueAssignment`, weather alerts, users, and incident history are present. | No live database or migration state was inspected. The initial migration is source, not proof it was applied. |
| Authority dashboard | Next.js 14, React 18, TypeScript, Leaflet map components (`origin/feature/dashboard:dashboard/src/app/page.tsx`, `components/`, `lib/api.ts`). | API client can use mock fallback data; populated UI is not proof of live API data. Dashboard role values do not exactly match backend roles. |
| Routing | Separate Python/FastAPI service with Pydantic, NetworkX, and conventional A* over a synthetic New Delhi graph (`origin/feature/routing-rl:routing/app.py`, `astar.py`, `graph.py`, `closure_manager.py`). | Not live-road or traffic coverage; a route is not a safety guarantee. A* is not RL. |
| Offline report storage | Mobile source has native JSON-file storage (`FileReportStore`) and Web in-memory storage (`InMemoryReportStore`) in `mobile-app/lib/data/local/local_report_store.dart`. | This differs from the root README’s SQLite summary. Write failures can be suppressed; Web memory is not durable across reloads. |
| Bluetooth | Mobile defines a `BluetoothGateway` interface and `MockBluetoothGateway` in `mobile-app/lib/services/bluetooth_gateway.dart`. | Mock only; no radio transport, production composition wiring, or real-device delivery was established. |
| External weather | Backend has provider interface, HTTP provider, and mock provider. `WeatherService` defaults to `MockWeatherProvider` when none is injected (`backend/src/services/weather.service.ts:23–45`). | An HTTP provider class is not evidence it is selected, configured, reachable, or an official source. |

The existing stack is the baseline. This analysis does not recommend replacing it. New requirements may require compatible API, database, UI, permission, or service additions; design and migration approval remain separate decisions.

## 4. Requirements coverage matrix — modules A–J

Evidence paths use the component refs in Section 2. Implementation classifications are based on source inspection only. Each row includes the principal missing behavior and a decision/acceptance direction so requirements are not silently dropped.

### A. Emergency reporting and SOS

| Requirement ID | Requirement | Current status and evidence | Gap / decision and acceptance direction | Responsible module (proposed) |
|---|---|---|---|---|
| RGA-A-01 | Citizens can submit a normal incident report. | **Partially implemented.** Form/controller/repository exist: `origin/feature/mobile-app:mobile-app/lib/features/report_emergency/report_emergency_screen.dart`, `report_emergency_controller.dart`, `data/remote/remote_emergency_repository.dart`; backend has `/api/emergencies` aliases at `origin/feature/backend:backend/src/routes/incidents.routes.ts:24–29`. | Agree categories, required fields, eligibility, response semantics, and online contract. Acceptance: valid reports reach the agreed API; errors and local-only state are distinguished from server receipt. | Member 1 mobile; Member 2 backend/API; confirm. |
| RGA-A-02 | Single-click SOS opens the reporting form; double-click quick SOS submits a report as intended. | **Implemented — source evidenced** for current handlers: `origin/feature/mobile-app:mobile-app/lib/features/home/home_screen.dart:225–277`; single tap navigates to `/report_emergency`, double tap calls `triggerQuickSos`. | Gesture timing, accidental activation, cancellation, duplicate protection, accessibility, and the approved SOS interaction need confirmation. Acceptance: each approved gesture produces its own documented behavior and truthful result message. | Member 1; product/safety owner pending. |
| RGA-A-03 | Report location preserves current GPS, last-known, manual source, timestamp, accuracy, or unavailable state; no fabricated coordinates. | **Partially implemented with a critical defect.** Location model/service: `mobile-app/lib/models/location_snapshot.dart`, `services/location_service.dart`; `remote_emergency_repository.dart:123–170` maps source and timestamp but substitutes `28.6139, 77.2090` when location is null. Defect details and acceptance criteria are in Section 11. | Agree API/DB representation for missing coordinates, accuracy, and provenance. Acceptance: no fallback coordinate; source/time/accuracy survive agreed submission/readback; unavailable remains unavailable. | Member 1 and Member 2/database; confirm. |
| RGA-A-04 | Submit reports online and offline, and distinguish local save, queue, attempted transmission, backend acknowledgement, verification, assignment, dispatch, and resolution. | **Partially implemented.** `RemoteEmergencyRepository.createReport`, `retrySyncReport`, `syncPendingReports`; backend duplicate/idempotency path in `backend/src/services/incident.service.ts`. | Native writes are JSON and may fail silently; Web storage is memory-only; retry is explicit, not background guaranteed; mobile calls individual report API, not backend batch sync. Acceptance: truthful state transitions, durable/failed storage feedback per platform, and approved retry/idempotency rules. | Member 1; Member 2. |
| RGA-A-05 | Distribute SOS notifications to nearby eligible citizens, rescue teams, and administrators. Track channel-specific delivery and acknowledgement, including failed, pending, and delayed delivery. | **Not found** for user-targeted SOS notification delivery. Alert lists exist, but no push/recipient-distribution service or notification API was established; Settings labels are static in `mobile-app/lib/features/settings/settings_screen.dart:51–60`. | Define recipient eligibility/geography, consent/preferences, priority, channels, per-recipient delivery receipts, timeout/retry, failure, pending/delayed state, and rescue/admin dashboard escalation. Acceptance: each notification identifies its channel and delivery boundary; failed, pending, and delayed attempts remain visible and are never described as delivered without evidence. | Backend, mobile, dashboard; Member 5 coordination only if confirmed. |

### B. Multi-channel emergency communication

| Requirement ID | Requirement | Current status and evidence | Gap / decision and acceptance direction | Responsible module (proposed) |
|---|---|---|---|---|
| RGA-B-01 | Internet-based reporting and communication use approved backend interfaces. | **Partially implemented.** Flutter `ApiClient` and remote repositories; Express route tree in `origin/feature/backend:backend/src/routes/`. | Cross-branch runtime, authentication/session path, matching request/response shapes, deployment/TLS, and delivery semantics remain unresolved. Acceptance: approved interface contract and verified integration evidence before claiming live delivery. | Member 1 and Member 2. |
| RGA-B-02 | Bluetooth exchanges approved emergency messages between compatible devices. | **Partially implemented (mock only).** Interface/mock in `origin/feature/mobile-app:mobile-app/lib/services/bluetooth_gateway.dart`; no app wiring in `main.dart:33–80`. `origin/feature/bluetooth-offline` has README only. | Production transport, permissions, platform support, security, protocol, background behavior, relay limits, and real-device matrix are absent. Acceptance: only claim Bluetooth operation after real-device tests for an approved protocol. | Member 3 proposed in README; owner confirmation required. |
| RGA-B-03 | Local Wi-Fi communication works without internet where a reachable local network exists. | **Documented / proposed only.** `docs/technical/BLUETOOTH_OFFLINE.md` Sections 8.1–8.2 describes a proposal; no local transport/API implementation was found. | A normal HTTP base URL configured to a LAN IP is not peer discovery, offline gatewaying, or a local communication workflow. Decide network topology, service discovery, auth, storage, and acknowledgement semantics. | Member 3/2; confirm. |
| RGA-B-04 | A rescue vehicle, response centre, or temporary station can act as an emergency Wi-Fi gateway. | **Documented / proposed only.** Proposal in `docs/technical/BLUETOOTH_OFFLINE.md:198–216`; no gateway app/hardware/service source found. | Select owner, hardware/network, local API, authentication, durable queue, synchronization, and physical operation. Acceptance: separately verify local receipt vs central receipt and later sync. | Pending confirmation; Member 3/2/4 roles need approval. |
| RGA-B-05 | Store-and-forward and multi-hop relay preserve message identity, expiry, and duplicate prevention. | **Documented / proposed only.** Bluetooth protocol proposals in `docs/BLUETOOTH_PROTOCOL.md` and `docs/technical/BLUETOOTH_OFFLINE.md`; current mock gateway cannot transport messages. | Define hop limits, message TTL, integrity, provenance, relay consent, size limits, duplicate/conflict rules, and abuse containment. Acceptance: no mock result is treated as peer delivery; relay/expiry behavior is verified on supported devices. | Member 3 proposed; confirm. |
| RGA-B-06 | Acknowledgements identify which channel accepted a message and track delivery state. | **Partially implemented.** Mobile distinguishes pending and `serverAcknowledged`; backend returns report responses; mock Bluetooth `isSent` is simulated. | Define independent acknowledgement boundaries for direct local Wi-Fi receipt, emergency-gateway receipt, Bluetooth peer receipt/relay, central backend receipt, and any authority acknowledgement. Acceptance: an acknowledgement is scoped to its channel and boundary and cannot imply delivery on another channel or official acceptance. | Member 1/2/3; confirm. |
| RGA-B-07 | Synchronize queued reports and relayed messages with the central backend when internet connectivity is available. | **Partially implemented** for app-managed report retry and backend report APIs; production gateway/Bluetooth synchronization is not established. | Specify synchronization ownership, durable queue, idempotency, ordering/conflicts, expiry, attachment handling, retry/backoff, and partial success. Acceptance: local Wi-Fi receipt, gateway store, Bluetooth peer relay, central backend receipt, and authority acknowledgement remain distinct observable states. | Mobile, backend, and communications owners; confirm. |

### C. Community assistance

| Requirement ID | Requirement | Current status and evidence | Gap / decision and acceptance direction | Responsible module (proposed) |
|---|---|---|---|---|
| RGA-C-01 | Citizens may offer immediate assistance through safe, approved categories. | **Partially implemented.** `AssistanceOffer` model and `AssistanceService` (`origin/feature/backend:backend/prisma/schema.prisma:66–84, 200–216`; `backend/src/services/assistance.service.ts:38–83`); mobile assistance screens/repository exist. | Current types include `PHYSICAL_LABOR` and `OTHER`; no safety policy, dangerous-activity prohibition, qualifications, or hazard controls are evidenced. Define safe categories and explicit prohibited dangerous activities. Acceptance: offer flow warns against unsafe entry and cannot imply volunteer training/verification. | Member 1/2; responder-safety owner pending. |
| RGA-C-02 | Notify rescue teams/admins when assistance is accepted or started. | **Not found.** Status update path exists, but no notification fan-out or event consumer was found (`backend/src/services/assistance.service.ts:164–215`). | Define notification recipients, channels, dedupe, delivery state, and escalation. Acceptance: accepted/started transitions produce traceable notification attempts; failure is visible. | Member 2/5; confirm. |
| RGA-C-03 | Assistance completion is submitted and independently verified; an offer does not automatically resolve an incident. | **Partially implemented.** Offer statuses include `OFFERED`, `ACCEPTED`, `IN_PROGRESS`, `COMPLETED`; service restricts status transitions and actor (`assistance.service.ts:11–29, 164–215`). | Completion status has no separate evidence/independent-verification workflow in the model; completion must not imply incident resolution. Define verifier independence, evidence, unreachable-victim alternative, dispute, and audit. Acceptance: offer completion and incident resolution remain separate records/states. | Member 2 and ops/policy owner pending. |
| RGA-C-04 | Community assistance lifecycle remains separate from official rescue assignments. | **Implemented — source evidenced** as separate `AssistanceOffer` and `RescueAssignment` models and routes (`schema.prisma:200–251`; `backend/src/routes/assistance.routes.ts`, `rescueAssignment.routes.ts`). | Shared cross-lifecycle semantics and dashboard presentation need approval. Acceptance: no offer is represented as official assignment, dispatch, or rescue. | Member 2/5. |

### D. Local disaster information contribution

| Requirement ID | Requirement | Current status and evidence | Gap / decision and acceptance direction | Responsible module (proposed) |
|---|---|---|---|---|
| RGA-D-01 | Citizens submit structured observations for water levels, flooded/blocked roads, fire/smoke, damage, shelter capacity, utility/communications disruption, and other local conditions. | **Partially implemented.** Existing incident categories and point-based `RoadClosure` are in `backend/prisma/schema.prisma:17–25, 178–197`; mobile reports support general incident reporting. | No observation model/endpoint for the full list, measurement/unit schema, shelter occupancy, infrastructure outages, or condition history was found. Decide which observations are in scope and their category-specific fields. | Member 1/2; domain owners pending. |
| RGA-D-02 | Observation evidence, time, location source, accuracy, and history are retained. | **Partially implemented.** Incident has created time, source and capture time; optional photo field/reference; road closure has reported/received/expiry and verification fields (`schema.prisma:130–158, 178–197`). | Incident API lacks location accuracy; mobile photo service is mock; no observation-level attachment upload/history is established. Acceptance: preserve source, timestamp, accuracy where available, attachment state, and revisions without inventing missing values. | Member 1/2. |
| RGA-D-03 | Verify observations, detect duplicates, and keep their information history. | **Partially implemented.** Incident reports have verification status/history and client-submission idempotency; road closures have verification status. | No generalized observation review/duplicate policy or edit history was found. Define trusted evidence, independent verification, conflict/duplicate handling, stale/cleared status and audit. | Member 2/5; policy owner pending. |

### E. Verification, rewards, and wallet

| Requirement ID | Requirement | Current status and evidence | Gap / decision and acceptance direction | Responsible module (proposed) |
|---|---|---|---|---|
| RGA-E-01 | Reward verified, useful local disaster information as one distinct process. | **Partially implemented (prototype UI only).** Mobile profile models/screens show points and history; `ProfileController` defaults to `MockProfileService` (`mobile-app/lib/features/profile/profile_controller.dart:39–46`; `profile/services/profile_service.dart:14–55`). | No backend reward ledger or verified usefulness criteria. Current source formula includes submitted-report points as well as verified-report points (`ProfileController`, `totalSubmitted * 50 + totalVerified * 100 + pollsParticipated * 50`), contrary to the confirmed policy not to reward mere submission. Acceptance: only an authorized verified-useful event creates a ledger credit. | Member 1/2; policy/finance owner pending. |
| RGA-E-02 | Reward independently verified genuine assistance separately from information rewards. | **Not found** as a real reward process; sample/profile transactions are mock. | No assistance reward rule, verifier evidence, ledger link, or backend data model. Define a distinct eligible event and non-self-verification rule. Acceptance: acceptance of SOS/offer alone yields no reward. | Member 2; policy/finance owner pending. |
| RGA-E-03 | Apply proportionate penalties for deliberate false information/fraud without automatically penalizing honest or unverifiable reports. | **Not found.** No penalty, dispute, appeal, or fraud-review model/API found in inspected backend schema/routes. | Define deliberate-fraud evidence, due process, independent decision, appeal, reversals, and safeguards against honest mistakes/unverified reports. Acceptance: no automatic deduction from mere rejection or uncertainty. | Policy/legal and Member 2 pending. |
| RGA-E-04 | Track pending, verified, rejected, disputed, and unable-to-verify outcomes; ensure a contributor cannot verify their own claim and support alternate verification when victim is unreachable. | **Partially implemented** only for incident verification states (`UNVERIFIED`, `VERIFIED`, `REJECTED`, `NEEDS_MORE_INFORMATION`, `UNKNOWN`, `schema.prisma:52–58`). | No common evidence-verification workflow for information and assistance, no disputed/unable-to-verify state, alternate victim-unreachable protocol, or self-verification rule proven. Acceptance: separate workflow and audit for each claim class. | Member 2; verification-policy owner pending. |
| RGA-E-05 | Provide an auditable reward-points ledger/history and pending, available, deducted, redeemed balances. | **Partially implemented (mock).** Profile displays reward wallet/history sample data; no wallet/ledger schema or endpoint in `backend/prisma/schema.prisma:113–274` or backend routes. | Reward points are not automatically monetary currency. Define immutable reward-ledger events, balance derivation, reversals, authorization, audit, and account identity. Keep any separately approved monetary/payment ledger distinct from reward points. Acceptance: displayed points reconcile only to authorized reward-ledger events and are not represented as cash. | Member 1/2; finance owner pending. |
| RGA-E-06 | Support monetary conversion/redemption/withdrawal only if project-owner approval, funding, legal/compliance review, and a payment provider are in place. | **Not found; proposed capability.** Existing profile shows points/levels, no cash or withdrawal APIs. | Decide whether monetary redemption is in scope; identify funding, tax/legal/compliance, KYC, payment processor, fraud and dispute controls before design. Any approved monetary transactions require a distinct ledger and reconciliation from the reward-points ledger. Acceptance: no cash/withdrawal claim or transaction before required approvals and a verified payment flow. | Project owner, legal/finance/payment owner pending. |

### F. Weather and disaster awareness

| Requirement ID | Requirement | Current status and evidence | Gap / decision and acceptance direction | Responsible module (proposed) |
|---|---|---|---|---|
| RGA-F-01 | Present weather/disaster alerts and deliver notifications. | **Partially implemented.** Backend `WeatherAlert`, routes and service; mobile alerts screen/repository. `WeatherService` defaults to mock provider (`backend/src/services/weather.service.ts:23–45`). | No push/user-targeted notification delivery was found; external provider source is not active by default. Define provider, alert audiences, delivery channels and acknowledgements. Acceptance: mock/live source shown distinctly and no delivery claim without receipt. | Member 2/1/5. |
| RGA-F-02 | Classify severity and target by geography to eligible users. | **Partially implemented.** Weather alert stores severity and `coverage` (`schema.prisma:254–274`); severity normalization in `WeatherService.normalizeSeverity`. | No source-evidenced geospatial recipient targeting or eligibility/consent workflow. Define geographic rules, severity taxonomy, opt-in, precision, and fallback. Acceptance: targeting is bounded and auditable. | Member 2/1; policy owner pending. |
| RGA-F-03 | Preserve official/trusted source provenance, validity, updates/cancellation, freshness, and stale handling. | **Partially implemented.** Alert model includes source, sourceAlertId, issued/valid/expiry/retrieved times and status; service freshness function includes stale/upcoming/expired/unknown states (`schema.prisma:254–274`; `WeatherService.calculateFreshness`). | Provider trust/official status, signature/attribution, cancellation/update lineage, freshness thresholds, and active provider configuration need approval. Acceptance: source, timestamps, cancellation, and stale state are visible and never silently treated as current. | Member 2/5; source owner pending. |
| RGA-F-04 | Provide a Disaster Safety Learning Centre with short videos, illustrations, audio, local languages, captions, quizzes, checklists, and offline essential instructions. | **Not found.** Home Safety Guide action shows “coming soon” (`origin/feature/mobile-app:mobile-app/lib/features/home/home_screen.dart:341–346`); no content module found. | Define curriculum ownership, source review, localization/accessibility, media licensing, offline package/update and expiry. Acceptance: reviewed content and offline safety steps available for approved locales without implying individualized official guidance. | Member 1/5; disaster education owner pending. |

### G. Missing-person management

| Requirement ID | Requirement | Current status and evidence | Gap / decision and acceptance direction | Responsible module (proposed) |
|---|---|---|---|---|
| RGA-G-01 | Create missing-person cases with last-known location/time, description, photo, and relevant identifiers. | **Not found.** No missing-person entity, route, or mobile/dashboard case workflow found in `backend/prisma/schema.prisma:113–274`, backend routes, or inspected Flutter feature tree. | Define minimum necessary fields, reporter authority, consent/guardianship, location provenance, sensitive identifiers and evidence-upload policy. Acceptance: a case is distinct from a general incident and privacy-restricted. | Member 1/2/5; safeguarding owner pending. |
| RGA-G-02 | Record approved sightings, identity verification, search/tracking updates, case history, and closure. | **Not found.** Incident history exists but no person-case/sighting workflow. | Define approved sighting sources, verification levels, false-match handling, update audit and closure/reopen. Acceptance: unverified sightings remain labeled; identity not asserted absent authorized review. | Member 2/5; police/safeguarding owner pending. |
| RGA-G-03 | Apply restricted access/privacy for children and vulnerable people. | **Not found for missing-person-specific controls.** General auth middleware exists; no case-sensitive field/access policy or retention model found. | Define restricted search and viewing; field-level controls for photos and sensitive identifiers; access audit; retention/deletion; emergency disclosure authorization; consent/guardian rules; data minimization; and applicable legal review, with special safeguards for children and vulnerable people. Acceptance: only authorized roles may search/view approved fields or images; access and emergency disclosures are auditable; retention and deletion are governed; unauthorized users cannot search, view, or export sensitive cases. | Security/privacy and project owners pending. |

### H. Disaster compensation / Muavza

| Requirement ID | Requirement | Current status and evidence | Gap / decision and acceptance direction | Responsible module (proposed) |
|---|---|---|---|---|
| RGA-H-01 | Submit relief/compensation applications with disaster/loss category, damage description, evidence, and supporting documents. | **Not found.** No compensation/application schema or endpoint found in inspected backend models/routes. | Define administering authority, application categories, document types/size, accessibility, identity requirements, and privacy before interface design. Acceptance: a complete application receives a reference without a promise of eligibility. | Member 2/5; administering authority/legal owner pending. |
| RGA-H-02 | Track application reference/status, additional-information requests, approval/rejection with reasons, and payment tracking. | **Not found.** Incident status/history cannot be assumed to represent compensation lifecycle. | Define authoritative decision source, state transitions, notices, appeal links, payment-status integration, audit, retention and error semantics. Acceptance: platform facilitates status only; it does not independently decide official eligibility or compensation. | Member 2/5; authority/payment owner pending. |
| RGA-H-03 | Protect application documents and personal data. | **Not found for compensation records.** General security requirements exist, but no compensation data model/access rules. | Complete data classification, storage/access controls, encryption, retention/deletion, audit and legal review before collecting documents. | Security/database owner and authority pending. |

### I. Existing disaster-management capabilities

| Requirement ID | Requirement | Current status and evidence | Gap / decision and acceptance direction | Responsible module (proposed) |
|---|---|---|---|---|
| RGA-I-01 | Support preparedness, response, relief, recovery, and rehabilitation across the full disaster lifecycle. | **Partially implemented.** Source centers on incident reporting/status, assistance, assignment, alerts and route; broader stages are described in `docs/project-overview/PROJECT_OVERVIEW.md` and SRS. | Preparedness plans, relief distribution, rehabilitation and long-term recovery casework are not established. Decide phase scope, actors, ownership and records. Acceptance: lifecycle stage is explicit and incident response does not imply recovery completion. | Project owner; Member 4/5 roles pending. |
| RGA-I-02 | Consume external disaster intelligence with provenance and operational freshness. | **Partially implemented.** Weather provider abstraction/HTTP implementation and alert data exist; `WeatherService` defaults to mock. | No general disaster-intelligence source inventory, active live-provider setup, trust/quality/coverage contract, or confidence policy. Acceptance: external vs citizen-reported vs inferred information remain distinguishable. | Member 2; data-source owner pending. |
| RGA-I-03 | Represent cascading-risk relationships. | **Documented / proposed only.** Project overview/SRS describe planned cascading risk; no model/service/data source found. | Approve relationship ontology, evidence, uncertainty, geographic/time scope, validation, and display policy. Acceptance: no causal claim from correlation without approved evidence. | Member 2/4; domain owner pending. |
| RGA-I-04 | Support community disaster reports and targeted polls. | **Partially implemented** for generic incident reporting only. Profile code has a `pollsParticipated` statistic, but it is supplied by mock profile data (`mobile-app/lib/features/profile/services/profile_service.dart:14–55`); no poll schema/API or targeting workflow found. | Define report/observation/poll distinction, eligibility, targeting/consent, survey lifecycle, moderation and anti-abuse controls. Acceptance: mock poll count is not presented as a live poll feature. | Member 1/2/5. |
| RGA-I-05 | Preserve last-known location with source/time and clearly distinguish from current location. | **Partially implemented.** `DeviceLocationService` and `LocationSnapshot` model current/last-known; `ReportEmergencyController` can fall back to last known. | Report API does not preserve accuracy; read path reconstructs snapshots as GPS/current-like and critical null-location default exists. See RGA-A-03/Section 11. Acceptance: source/age remain visible and no absent location becomes a point. | Member 1/2. |
| RGA-I-06 | Provide safe routing and road-closure handling. | **Partially implemented.** `origin/feature/routing-rl:routing/astar.py`, `graph.py`, `closure_manager.py`; backend routes/adapter and mobile route repository exist. | Synthetic graph only; mobile request/response shape mismatches strict Express contract (`docs/technical/ROUTING_RL.md:70–76`); mobile falls back to straight-line preview on caught errors. Closure-to-edge mapping and route safety are unresolved. Acceptance: align contracts, label fallback, represent no-route and uncertainty, never guarantee safety. | Member 4 routing, Member 2 API, Member 1 UI. |
| RGA-I-07 | Coordinate rescue teams and manage resources. | **Partially implemented.** Backend `RescueTeam`/`RescueAssignment` and CRUD/status APIs; dashboard manual dispatch controls. | No inventory/resource availability/capacity, dispatch receipt, field app, or robust verification/provenance gate established. Assignment CRUD is not AI prioritisation or proof of dispatch. Acceptance: authoritative assignment lifecycle and audit with confirmed team state. | Member 4/2/5; current owners pending. |
| RGA-I-08 | Support relief, rehabilitation, and recovery after immediate response. | **Documented / proposed only.** High-level lifecycle appears in project docs/SRS; no dedicated source workflows/models found. | Define needs, services, beneficiaries, delivery evidence, recovery case history, privacy, and responsible authority. Acceptance: relief allocation and receipt are separate states; platform does not claim a service was delivered without confirmation. | Project owner and Member 2/5 pending. |

### J. Four separate AI/ML modules

| Requirement ID | Module and requirement | Current status and evidence | Gap / decision and acceptance direction | Responsible module (proposed) |
|---|---|---|---|---|
| RGA-J-01 | **Reinforcement Learning:** define a suitable environment, state, actions, reward, inputs/outputs, dependencies, boundaries, baselines, metrics, and human oversight. | **Documented / proposed only.** `docs/technical/ROUTING_RL.md:76–90` outlines research design; no RL environment/trained policy/inference path found. `origin/feature/routing-rl` implements A*, not RL. | Decide whether RL is suitable for resource allocation; define simulation and hard safety constraints before code. Acceptance: reproducible held-out evaluation against allocation baselines, report adverse results/limits, outputs advisory only unless approved. | Member 4 historically proposed; confirm. |
| RGA-J-02 | **User Data Analysis and Report:** analyze authorized data and produce traceable reports with provenance, uncertainty, privacy, and review. | **Not found.** No dedicated module, model, or API found in inspected source; SRS/docs describe it as conditional/proposed. | Define inputs, authorization, aggregation, outputs, retention, re-identification risk, validation and human review. Acceptance: reproducible quality/privacy review; clearly label inference vs observation. | Pending confirmation. |
| RGA-J-03 | **Rescue Prioritisation:** independently rank/recommend incident urgency using approved criteria, fairness, explanation, audit, override, and human decision boundary. | **Not found.** Backend assignment CRUD exists, but is not priority ranking; no prioritisation engine found. `docs/technical/ROUTING_RL.md:11–24` explicitly separates allocation/assignment from prioritisation. | Define policy/labels, bias/fairness controls, missing-data handling, explainability, override, validation and responsible authority. Acceptance: benchmark against approved policy and human review; no autonomous dispatch. | Member 4 historically proposed; confirm. |
| RGA-J-04 | **Central AI Integration:** coordinate separately approved AI module interfaces with authorization, provenance, isolation, and failure behavior. | **Not found.** No central orchestrator or module-integration API found; docs identify this as proposed. | Decide whether an orchestrator is needed; define module contracts, trust boundaries, independent failure behavior, audit, and consent/data minimization. Acceptance: each module remains separately versioned/evaluable; integration cannot convert unknown outputs into verified facts. | Pending confirmation. |

## 5. Existing functionality and source evidence

This section records source-visible functionality that should not be mislabeled as missing. It does not claim that any feature ran successfully.

| Capability | Source evidence | Correct interpretation |
|---|---|---|
| Report form and submission model | `origin/feature/mobile-app:mobile-app/lib/features/report_emergency/report_emergency_screen.dart`, `report_emergency_controller.dart`; `data/remote/remote_emergency_repository.dart`. | Reporting code exists, but the null-location fallback is unsafe and API/runtime integration is not verified. |
| Quick SOS gesture | `origin/feature/mobile-app:mobile-app/lib/features/home/home_screen.dart:225–277`; `home_controller.dart:159–207`. | Single action opens form; double action builds/submits quick report. This is not emergency-service dispatch. |
| Backend report, statuses and history | `origin/feature/backend:backend/src/routes/incidents.routes.ts`, `controllers/incident.controller.ts`, `services/incident.service.ts`; `backend/prisma/schema.prisma:130–175`. | Source includes report persistence, status/verification fields and history. This does not prove reports were accepted by an operating authority. |
| Location capture and provenance fields | `origin/feature/mobile-app:mobile-app/lib/services/location_service.dart`, `models/location_snapshot.dart`; backend validator/schema have source/time. | Current/last-known/manual concepts exist in source; missing-coordinate substitution and readback provenance loss are unresolved critical defects. |
| Assistance offers | `origin/feature/backend:backend/src/services/assistance.service.ts`; mobile assistance screens/controllers/repository. | Offer lifecycle code exists, separate from official assignment; safety qualification, notifications and independent completion verification are incomplete. |
| Weather alerts and freshness | `origin/feature/backend:backend/src/services/weather.service.ts`, `integrations/weather/*`, `prisma/schema.prisma:254–274`; mobile alerts UI. | Data model/freshness and provider abstraction exist; default provider is mock, no push targeting proven. |
| Rescue team/assignment records | `origin/feature/backend:backend/src/services/rescueAssignment.service.ts`; `prisma/schema.prisma:219–251`; dashboard `IncidentDetailModal.tsx`. | Manual team/assignment operations exist; no automatic prioritisation/recommendation should be inferred. |
| Routing | `origin/feature/routing-rl:routing/app.py`, `astar.py`, `graph.py`, `closure_manager.py`; backend routing service. | Conventional A* source exists on synthetic graph. Mobile/backend contracts differ; route output is not a safety guarantee. |
| Profile rewards and polls | `origin/feature/mobile-app:mobile-app/lib/features/profile/profile_controller.dart`, `services/profile_service.dart`, `models/profile_models.dart`. | UI/model and formula/sample data exist; profile service defaults to mock and backend wallet/ledger is absent. Do not treat points or poll statistics as real balances/activity. |
| Auth/security primitives | `origin/feature/backend:backend/src/middleware/authenticate.ts`, `auth.controller.ts`, `validators/auth.validator.ts`. | JWT/role middleware exists, but token issuance accepts a user ID without user-held credential proof (documented in `docs/technical/SECURITY.md`). Mobile token acquisition is not established. |

## 6. Partially implemented features

1. **Incident reporting and SOS:** form, validation, repository, backend create/read/status and quick SOS handlers exist. Exact SOS protocol, source provenance, safe missing location, user-facing failure behavior, and integrated runtime remain incomplete.
2. **Offline reporting:** app-managed pending state, JSON-file native persistence, in-memory Web storage, explicit retry, and backend batch endpoint exist. Project README says SQLite, which conflicts with inspected implementation. Writes can fail silently; Web is ephemeral; no background scheduler/backoff is established; mobile does not call the batch endpoint.
3. **Routing/road closures:** an A* service and closure handling exist, but use a synthetic graph. Mobile sends `origin`/`destination` plus fields rejected by the strict backend contract, and parses response names that differ. Client fallback draws a fixed straight-line preview; this is not a service route.
4. **Community assistance:** offer CRUD/state transitions exist. Safe assistance taxonomy, prohibited activity policy, rescue/admin notification, independently verified completion, appeals, and evidence rules are absent or unresolved.
5. **Alert handling:** model and freshness logic exist and mobile/dashboard screens can display alerts. The backend defaults to mock provider; push delivery, targeted recipient eligibility, official-source governance, and update/cancel notification behavior are not established.
6. **Rewards/profile:** profile screens and point calculations exist in prototype source. `MockProfileService` supplies data and a formula grants points for submitted reports as well as verified reports; this conflicts with the stated policy that submission alone earns no reward. No backend ledger exists.
7. **Location:** device service can produce current or last-known location and manual input exists; remote report API fabricates a default when none exists; payload omits accuracy, and readback hardcodes GPS. See Section 11.
8. **Dashboard:** live API and mock fallback code coexist. Role naming differs from backend role enums, and source data vs mock fallback must remain visible. Existing source does not prove a unified production dashboard.

## 7. Missing features and proposed specifications

The requirements matrix (Section 4) is the complete feature register for this task. The following proposed specifications require owner review before design or implementation:

- Add typed local-disaster observations rather than overloading `IncidentReport` or `RoadClosure`; define observation categories, units, attachments, time/location provenance, accuracy, verification, duplicate policy, updates/history, expiry, and public visibility.
- Define separate missing-person case and sighting lifecycles with restricted access, identity review, privacy for children/vulnerable people, redaction, audit, and retention. Do not reuse public incident listing without approved access controls.
- Define compensation application and administrative decision tracking as facilitation only: reference, category, damage narrative, documents, status, information request, reasoned decision, payment status, appeal and audit. Platform content must not determine eligibility or promise payment.
- Define reward/penalty policy as audited ledger events tied to independently reviewed claims. No reward for merely reporting/accepting; do not penalize honest error or unverified content. Any cash conversion/withdrawal is conditional on explicit funding, legal/compliance, identity, tax, and provider decisions.
- Define notification channels and state semantics separately from alert storage and in-app refresh. A notification attempt, provider acceptance, device delivery, display, and user acknowledgement are different events.
- Define community-assistance safety categories and disallowed dangerous work; notify authorized coordinators on accepted/started events; verify completion separately; never auto-resolve an incident.
- Treat local Wi-Fi, emergency gateway, Bluetooth and internet API as different transports with explicit local/peer/gateway/backend acknowledgement boundaries. Do not claim a reachable LAN IP is a gateway feature.
- Define the four AI/ML modules independently. For each, approve responsibilities, inputs/outputs, dependency/API, data permissions, evaluation, failure behavior, human review, and operational boundary. No AI output may be represented as authoritative incident verification unless separately approved.

## 8. Cross-module dependencies

### Communication channel boundaries

Treat these as separate transport and synchronization paths in requirements, APIs, UI state, and evidence. A receipt on one path does not establish receipt on another.

| Path | Required semantics | Acknowledgement boundary |
|---|---|---|
| Internet communication | Mobile/dashboard clients communicate with the central Express backend through approved APIs when internet connectivity is available. | API/server acknowledgement means the central backend accepted the request according to its contract; it does not by itself prove authority review, assignment, dispatch, or user notification. |
| Direct local Wi-Fi | Devices/services communicate over an explicitly supported local network without internet; this is distinct from configuring an ordinary internet API URL to a LAN address. | Identify the specific local endpoint and message accepted; local receipt does not imply gateway or central-server synchronization. |
| Emergency Wi-Fi gateway | A separately approved vehicle, response-centre, or temporary-station gateway stores messages durably and forwards them when connectivity permits. | Record gateway receipt separately from later central-backend receipt and any authority acknowledgement; expose queued, delayed, failed, retried, and synchronized states. |
| Bluetooth peer relay | Compatible devices relay messages under an approved protocol with provenance, identity, expiry, duplicate handling, and relay limits. | A peer acknowledgement means only that the identified peer accepted the relay; it does not prove gateway/backend delivery. Mock gateway behavior is not evidence of this path. |
| Central backend synchronization | Queued local, gateway, or relayed records synchronize to the central backend under an approved idempotent contract. | Record server receipt per record and source path. Preserve partial failures and retry state; do not equate server receipt with official acceptance or dispatch. |

For every path, specify channel-specific pending, delayed, failed, retried, and acknowledged states and who can observe them. The paths above are architectural requirements and do not establish that local Wi-Fi, a gateway, or Bluetooth relay is implemented.

| Dependency | Modules affected | Required agreement before integration |
|---|---|---|
| Identity, account lifecycle, role vocabulary and authorization | Citizen app, dashboard, offers, assignments, observations, rewards, missing persons, compensation, gateways | Resolve backend userId-only token weakness, mobile token acquisition, dashboard/backend role mismatch, guest/anonymous policy, consent and resource-specific access. |
| Canonical incident/location and provenance contract | Reports, SOS, alerts, observations, maps, routing, assignments, analytics, AI | Coordinate availability, source, accuracy, capture time, missing-state encoding, verification and freshness. Close critical fabricated-coordinate defect before downstream location reliance. |
| Status and event semantics | Incident, delivery, verification, assistance, assignment, reward, compensation, notification | Keep local/peer/gateway/server states separate from incident, assistance, assignment, verification, payout, and resolution; define event ownership and idempotency. |
| Notification/event infrastructure | Emergency alerting, assistance, assignment, dashboard, weather, compensation | Select producer/event schema, recipients, opt-in/geofencing, channels, retry, dedupe, delivery receipts and failure policy. No implementation was established. |
| Data and evidence controls | Reports, photos, observations, missing-person cases, compensation, rewards/penalties, AI | Data classification, consent/authority, attachment pipeline, retention/deletion, audit, encryption and synthetic-data policy. |
| Offline transports and synchronization | Mobile, gateway, Bluetooth, Wi-Fi, Express, database, dashboard | Durable queue semantics, stable IDs, provenance, TTL, conflict handling, multi-hop trust, attachment behavior, partial success and synchronization ownership. |
| Geospatial services | Location, dashboard maps, closures, A*, proximity notification, assignment | Approved map/road data, coordinate reference/order, location accuracy, no-location policy, closure-to-edge mapping, geographic targeting and route warnings. |
| Verification and human decisions | Community observations, assistance, missing persons, compensation, prioritisation | Independent verifier, evidence standard, unreachable-person alternatives, disputes/appeals, authorization, audit, and who may make official determinations. |
| Shared database changes | Observations, reward ledger, missing-person cases, compensation, notifications, local gateway records | API/schema owners must design and review changes, migrations, backfill/rollback and privacy. No migration is designed or applied in this analysis. |

## 9. API, database, and compatibility gaps

### Existing API surface

Source-documented Express routes cover health, token/current-user, reports/emergencies, incident history/status, road closures, rescue teams/assignments, assistance offers, weather alerts, batch synchronization, and routing (`origin/feature/backend:backend/src/routes/`). The backend uses a common Express response envelope in most controllers; the separate FastAPI routing service has its own response shape. Mobile, dashboard, backend, and Python routing contracts are separate snapshots, not a unified tested release.

### Compatibility and model findings

- Mobile routing sends `origin` and client-specific fields such as `vehicleType`/`avoidUnverified`; Express expects strict `start`, `destination`, and defined optional fields. Mobile response parsing expects `route`, `distance`, and `duration`; the backend uses `coordinates`, `distanceMeters`, and `estimatedDurationSeconds` inside `data` (`docs/technical/ROUTING_RL.md:70–76`).
- Mobile local reports are JSON files on native platforms and in-memory on Web, while the root `README.md` lists SQLite. Root `OFFLINE_SYNC.md` contains a proposed queue schema, not the inspected store. Do not claim SQLite or durable all-platform sync.
- Report API requires latitude/longitude in backend validation and DB schema; location source/time are optional; no accuracy field exists. This contract contributes to the fabricated-coordinate defect.
- The database has incident, road-closure, assistance-offer, rescue-team, rescue-assignment, weather-alert, user, and incident-history records. No models for rewards/transactions, missing-person cases/sightings, compensation applications/payments, notification subscriptions/delivery receipts, learning content/progress, local Wi-Fi gateways, local observations as a general data class, or AI module outputs were found in the inspected Prisma schema (`backend/prisma/schema.prisma:113–274`).
- Existing road closure is a point record with source/status/verification/expiry, not a road-segment/geometry/closure-to-edge mapping contract. A* graph is synthetic and separate.
- Assistance offers and rescue assignments are separate models, but neither encodes the requested information/assistance reward decisions, independent completion evidence, or citizen safety categories.
- Incident `verificationStatus` and status history do not automatically establish independent verification for observations, assistance, missing persons, compensation, or AI output.
- Backend batch sync is a separate endpoint; mobile performs individual retries through normal report creation. This distinction must be maintained in proposed synchronization requirements.

All schema changes, API field changes, and migration/backfill strategies require owners to approve compatibility, data retention, and rollout. This document does not prescribe a migration or final schema.

### Backward compatibility requirements

- Inventory every existing API consumer before changing a request, response, status, or event contract, including mobile, dashboard, backend, routing, offline retry, and any gateway/relay consumer that is approved later.
- Preserve existing report, SOS, assignment, status, routing, and dashboard behavior while introducing approved changes; identify intentional behavior changes, compatibility risks, and rollout sequencing explicitly.
- Document an API versioning or compatibility strategy where an additive change cannot preserve existing consumers. Do not assume that separately inspected branches are already compatible.
- Before implementation, document database migration, backfill, deployment ordering, rollback, and historical-data handling requirements. Obtain database/API owner approval; this analysis does not select a migration design.
- Keep the existing technology stack as the baseline. No technology migration is recommended.

## 10. Safety, privacy, security, and operational risks

| Risk | Evidence / concern | Required control or decision |
|---|---|---|
| Incorrect incident location | Remote mobile repository substitutes New Delhi coordinates for missing location; map/routing/assignment consumers can use the stored point. | Resolve Section 11 before operational reliance; use explicit unavailable location and downstream gating. |
| Login/token trust | Backend `POST /auth/token` accepts a user ID and checks active account, with no user-held credential proof visible (`origin/feature/backend:backend/src/controllers/auth.controller.ts`, `validators/auth.validator.ts`); mobile token acquisition is not established. | Approve authentication, identity provisioning, least privilege, secure token storage, revocation and role model. Do not treat prototype userId token issuance as secure login. |
| Mock/live ambiguity | Mobile defaults Web to mock; dashboard can return mock fallbacks; weather defaults to mock; profile and Bluetooth are mock. | Show unmistakable source/mode indicators; fail visibly when live dependencies are unavailable. |
| False delivery/dispatch | Local save, mock Bluetooth `isSent`, HTTP acknowledgement, verification, assignment, dispatch and resolution are distinct. | Standardize lifecycle language and ensure notifications/status screens state only the event actually confirmed. |
| Unsafe volunteer activity | Assistance types include physical labor but no policy blocking dangerous rescue tasks or confirming qualifications. | Restrict categories, warn, triage, escalate, and keep official teams informed; do not imply training or vetting. |
| Unverified/stale information | Citizen incident and road-closure records may be unverified; data source/freshness treatment differs by module. | Preserve provenance, age, verification and unknown status. Do not turn a report into official warning or route truth without policy. |
| Personal, precise location and sensitive records | Existing incident schema stores precise coordinates; proposed missing-person/compensation data would be highly sensitive. Existing source does not establish complete retention/deletion policy. | Data minimization, consent/legal authority, encryption, RBAC, audit, retention, deletion, redaction and incident-response ownership. |
| Reward/penalty harm | Profile formula includes submitted reports; no authoritative ledger or due process. | No submission-only reward, no automatic penalty for honest uncertainty; independent review, dispute/appeal and reversals. |
| Routing safety and availability | Synthetic graph and mobile/backend contract mismatch; straight-line client fallback can look like a route. | Label data, freshness, algorithm and fallback; reject unsafe inputs; no route safety guarantee; human decision boundary. |
| Notification blind spots | Static “enabled” UI labels but no push delivery/source evidence. | Do not imply alerts will arrive; define channel, permission, delivery failure and official alternatives. |
| Disaster communications failover | Wi-Fi/Bluetooth/gateway/multi-hop are proposed; compatibility, power, radio range, background execution and local infrastructure may fail. | State limitations; test device/network matrix before any operational claim; provide non-app emergency guidance. |
| Disaster compensation overclaim | Platform may facilitate applications but cannot determine eligibility/payment absent authority integration. | Clearly state application tracking only; decisions and payments remain with authorized authority/provider. |

The product remains an academic/prototype effort. Nothing in this source audit establishes operational emergency-service integration, official dispatch, rescue outcomes, or real-world effectiveness.

## 11. Existing critical location-data defect

### Confirmed source finding

The detailed source evidence is recorded in [`technical/CRITICAL_DEFECTS.md`](technical/CRITICAL_DEFECTS.md). In brief: in `origin/feature/mobile-app` (`edf3d49e24a1fe811ded6373ab8e1870dc9e4c4a`), `RemoteEmergencyRepository.createReport` uses `report.location?.latitude ?? 28.6139` and `report.location?.longitude ?? 77.2090` (`mobile-app/lib/data/remote/remote_emergency_repository.dart:149–177`). Both a no-location normal report and quick SOS use this path; offline queued reports retry through it. Backend validator accepts these in-range numbers, and `IncidentService.createReport` stores them. `IncidentReport.latitude` and `.longitude` are required, while `locationSource`/`locationCapturedAt` are nullable (`origin/feature/backend:backend/src/validators/incident.validator.ts:9–46`, `services/incident.service.ts:130–149`, `prisma/schema.prisma:130–147`). Dashboard maps valid coordinates and defaults a missing source to `GPS`; mobile read mapping also sets GPS. The mobile map can route to an incident coordinate; assignment details return it. `UNVERIFIED` does not stop these read/assignment paths.

No database was queried, and no affected historical record is confirmed. The point is a valid geographic coordinate and appears in seeds, mocks and examples, so coordinate equality alone does not prove fabrication. Treat historical provenance as unknown unless independent evidence establishes it; do not automatically rewrite or delete records.

### Acceptance criteria retained from the defect specification

These criteria are proposals, not completed work or test results:

1. A report with no location sends no fabricated latitude or longitude and carries the contract-approved unavailable-location representation.
2. The backend validates and stores unavailable location without assigning a plausible default coordinate.
3. Current GPS, last-known, and manually entered locations retain distinct provenance and capture timestamp through submission, persistence, and readback.
4. Location accuracy is either preserved end-to-end under an approved contract or explicitly out of scope; it is never implied when unavailable.
5. Dashboard list, detail, and map views represent unavailable or unknown-provenance location as such, do not show it as a real point, and do not label absent provenance GPS.
6. Mobile list and detail parsing preserves null coordinates and provenance; it does not substitute a default, `(0,0)`, GPS source, or report creation time as a location capture time.
7. Mobile route selection does not route to an incident with unavailable or policy-ineligible location, and the reason is visible to the user/operator.
8. Assignment creation, assignment details, and any dispatch workflow apply the approved location and verification policy and expose unknown provenance before operational use.
9. Direct submission and offline retry preserve missing location and do not introduce the fallback; retry/idempotency behavior remains consistent.
10. Historical records with uncertain provenance can be flagged and reviewed without automatic reclassification or coordinate changes; any correction is authorized and auditable.

**Operational release gate:** This defect remains release-blocking for any location-dependent operational use (including map-based response decisions, routing destinations, rescue assignment, or dispatch) until a correction is implemented and verified against approved acceptance criteria. This is a proposed safety gate, not a claim that runtime verification has occurred or a release decision has been made.

## 12. Decisions requiring project-owner approval

### Product and safety policy

- Which report/observation categories are release scope, and what may be submitted without location?
- What is the single-click/double-click SOS interaction, cancellation window, accessibility behavior, and confirmation wording?
- Which community-assistance activities are permitted/prohibited, and what safety guidance and escalation are mandatory?
- Who verifies local information and genuine assistance; what evidence, independence, unreachable-person alternative, dispute, appeal and “unable to verify” outcomes apply?
- Which actions require official verification before map/routing/assignment/dispatch use?
- Are missing-person and compensation functions authorized for this system; which authority owns decisions and access?
- Are citizen offers permitted only as supportive low-risk actions, or can any field rescue task be offered? Adopt the confirmed policy that dangerous rescue activity is restricted and teams/admins are informed.

### APIs and technical ownership

- Who is the API contract owner, and what are canonical schemas for optional/unavailable coordinates, local observations, alerts/notifications, assistance verification, rewards, missing-person cases, compensation, and multi-channel acknowledgements?
- Who owns backend/database approval and migration planning? The README historically maps Member 2 to backend/database/weather, but current ownership and authority are **pending confirmation**.
- Who owns mobile behavior and compatibility (historically Member 1), Bluetooth/offline transport (historically Member 3), routing/rescue/RL (historically Member 4), and dashboard/integration/testing (historically Member 5)? Confirm these source-listed roles before assigning work.
- What are the supported mobile OS/browser/device and Bluetooth/Wi-Fi gateway matrices? Who operates, provisions, monitors, and secures emergency gateways?
- Which weather/disaster providers are trusted and licensed? Who approves severity/geographic targeting and freshness/cancellation policy?
- Which APIs/storage fields and data retention policies are permitted for precise location, photos, vulnerable-person cases, compensation documents, reward ledgers, and AI data?

### Rewards, finance, and AI governance

- What qualifies as useful verified information and independently verified genuine assistance? No submission-only rewards or automatic penalties for honest mistakes/unverified reports.
- Are point balances purely non-monetary? If conversion/withdrawal is desired, who funds and approves compliance, tax, KYC, payment provider, fraud review, appeals and transaction reversal?
- Is RL a suitable controlled allocation experiment? Approve environment, state/action/reward, baseline, metrics and safety boundary before implementation.
- Separately approve User Data Analysis and Report, Rescue Prioritisation, and Central AI Integration purpose, data permission, interfaces, evaluation, uncertainty, human oversight and failure policy.
- Which owner is release/safety acceptance authority? No approval is recorded by this analysis.

## 13. Recommended documentation update sequence

This task creates no edits to existing specifications. After decisions are recorded, update documentation in this order, preserving conflicts until owners resolve them:

1. Approve a requirements baseline and use the `RGA-*` IDs to link reviewed requirements into `docs/project-overview/SRS.md`; retain all lifecycle and module requirements.
2. Reconcile `docs/API.md` with `docs/technical/API_DOCUMENTATION.md` and API consumers; record canonical versions, auth, error, state, location, delivery, and notification contracts.
3. Review data ownership and field changes against `docs/DATABASE_SCHEMA.md`, `docs/architecture/ER_DIAGRAM.md`, and `docs/technical/DATABASE_DOCUMENTATION.md`; document migration/backfill decisions only after DB-owner approval.
4. Reconcile intended and actual behavior in `docs/architecture/SYSTEM_ARCHITECTURE.md`, `SDS.md`, component/sequence diagrams, and integration boundaries.
5. Update `docs/technical/BLUETOOTH_OFFLINE.md`, `docs/BLUETOOTH_PROTOCOL.md`, and `docs/OFFLINE_SYNC.md` to keep internet, Bluetooth, local Wi-Fi, gateways and acknowledgements distinct.
6. Update `docs/technical/ROUTING_RL.md` and `docs/ROUTING_CONTRACT.md` only after the mobile/backend/FastAPI contracts and route-fallback policy are agreed; preserve A* vs RL distinction.
7. Update `docs/technical/SECURITY.md` and `docs/SECURITY_AND_PRIVACY.md` for role, sensitive records, reward/payment, notifications, retention and gateway threats.
8. Add approved procedures to user/admin manuals only after user-facing workflows exist and are checked against the selected build.
9. Link requirements to proposed cases in `docs/testing/TEST_PLAN.md` and `TEST_CASES.md`; place actual execution evidence in `TEST_REPORT.md` only after real runs. Update `docs/DOCUMENTATION_INVENTORY.md` after each separate documentation consolidation.

## 14. Recommended implementation and integration sequence

This is a dependency-based proposal, not an approved roadmap:

1. **Confirm scope, owners, safety policy, and auth/data boundaries.** Resolve missing-location semantics and decide which applications/channels are actually part of initial delivery.
2. **Close the location defect and shared report contract.** Align mobile, Express validator/service, Prisma/MySQL representation, read models, dashboard, route eligibility, and assignment safeguards before relying on incident coordinates.
3. **Stabilize the existing online report vertical slice.** Align mobile/backend/dashboard fields, authentication, explicit acknowledgement semantics, incident verification/status/history, error mapping, and observability across the selected commits.
4. **Harden offline capture and retry.** Agree platform-specific persistence, retention, attachment behavior, restart/failure handling, sync state and idempotency. Do not claim durable sync based on memory state.
5. **Complete responder/administrative workflow.** Align authorized verification, assignment creation/update, dispatch recording, team availability, status/audit, and reporting of unknown/stale data.
6. **Define community assistance and local observations.** Approve safe categories, evidence/source/accuracy, moderation, independent verification, notifications, duplicate policy, histories and separation from rescue assignments.
7. **Integrate alerts and notifications.** Select official sources, freshness/cancellation policy, geographic eligibility, user preferences, channels and receipt/failure semantics; show mock vs live.
8. **Choose additional communications independently.** Assess Bluetooth first with device/security matrix; separately define same-LAN Wi-Fi and emergency gateways. Add store-and-forward/multi-hop only after message/ACK/dedupe contracts. Keep central internet API as a separate channel.
9. **Add sensitive workflows as separately approved modules.** Missing persons and compensation need privacy/access/audit authority before schemas, uploads, search or UI are built. Learning Centre content needs education and localization owners.
10. **Add ledger-based rewards/penalties only after policy and finance decisions.** Remove reliance on mock profile figures as a real wallet; ensure verified activity, appeals, penalties and payment obligations have explicit controls.
11. **Evaluate AI/ML only as four independent workstreams.** Define User Data Analysis and Report, Rescue Prioritisation, Reinforcement Learning, and Central AI Integration independently; require suitable data, baseline, evaluation, explainability, human review, and safety approval. Do not conflate assignment CRUD or A* with AI.
12. **Integrate and accept by evidence.** Pin participating revisions, deploy only to an approved test environment, capture traceable verification evidence, resolve defects, and request owner acceptance. This analysis claims no such integration or verification occurred.

## 15. Readiness summary

| State | Findings |
|---|---|
| **Ready as source evidence for planning** | Flutter report and SOS source, Express incident/assistance/weather/assignment endpoints, Prisma/MySQL model, Next.js dashboard source, offline JSON/in-memory store, mock Bluetooth gateway, and separate Python A* routing service have inspectable code at the refs listed in Section 2. |
| **Incomplete / partially implemented** | End-to-end report/status/location semantics, offline persistence and sync guarantees, assistance safety and independent completion verification, trusted/targeted notifications, weather source activation, dashboard/API role and mock/live consistency, route API compatibility, team/resource coordination, and rewards/profile. |
| **Documented / proposed** | Production Bluetooth, local Wi-Fi/gateway/multi-hop, full observation framework, Disaster Safety Learning Centre, missing persons, compensation/Muavza, broad recovery/rehabilitation, cascading-risk analysis, and full notification delivery. |
| **Not found in inspected source** | Dedicated missing-person and compensation schemas/workflows, transactional reward ledger and penalty process, push notification delivery, general local-observation/poll platform, local Wi-Fi/gateway service, and implementation of User Data Analysis and Report, Rescue Prioritisation, and Central AI Integration. |
| **Critical / must be resolved before location-based reliance** | Missing report location can become fabricated New Delhi coordinates; dashboard may label absent provenance GPS; mobile routing and assignment details can consume/return those coordinates. Historical affected records are possible but unconfirmed. See Section 11. |
| **Not established** | Integrated runtime, deployed environment/providers, production readiness, real-world effectiveness, successful end-to-end tests, owner approval, and any actual emergency response outcome. |

### References

- [Project overview](project-overview/PROJECT_OVERVIEW.md)
- [Project scope](project-overview/PROJECT_SCOPE.md)
- [Software requirements specification](project-overview/SRS.md)
- [System architecture](architecture/SYSTEM_ARCHITECTURE.md)
- [Software design specification](architecture/SDS.md)
- [API documentation](technical/API_DOCUMENTATION.md)
- [Database documentation](technical/DATABASE_DOCUMENTATION.md)
- [Offline reporting and Bluetooth](technical/BLUETOOTH_OFFLINE.md)
- [Routing and Reinforcement Learning](technical/ROUTING_RL.md)
- [Security documentation](technical/SECURITY.md)
- [Critical defect specification](technical/CRITICAL_DEFECTS.md)
- [Testing plan](testing/TEST_PLAN.md)
- [Detailed test cases](testing/TEST_CASES.md)
- [Test report template](testing/TEST_REPORT.md)
- [Documentation inventory](DOCUMENTATION_INVENTORY.md)
- [Root API proposal](API.md)
- [Root architecture proposal](ARCHITECTURE.md)
- [Root Bluetooth proposal](BLUETOOTH_PROTOCOL.md)
- [Root database proposal](DATABASE_SCHEMA.md)
- [Root offline proposal](OFFLINE_SYNC.md)
- [Root routing proposal](ROUTING_CONTRACT.md)
- [Root security/privacy proposal](SECURITY_AND_PRIVACY.md)
- [Root status lifecycle proposal](STATUS_LIFECYCLE.md)
- [Root testing checklist](TESTING.md)

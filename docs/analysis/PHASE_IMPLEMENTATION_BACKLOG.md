# Phase Implementation Backlog — ResQ-Safe 360

**Current working baseline** — [SRS revision 1.4](../project-overview/SRS.md) and its [decision register](../project-overview/DEFAULT_OWNER_DECISIONS.md). The SRS preserves all eight phases and the original primary requirement assignments. Section 22 records historical approval evidence. Section 6 governs routine decisions for the instructed phase. The task packages below retain their evidence and environment prerequisites.

**Authority** — Apply the SRS, its §22 decisions, AGENTS.md, current architecture, implementation plan, readiness audit, and then the supporting analysis and historical material, in that order.

## Current eight-phase backlog

SRS §15.2 supplies the exact primary ID for each of the 223 requirements. The counts below are computed from that register. Phase 8 has three primary requirements and verifies integration of all enabled earlier scope. SRS §§16.1–16.8 govern each phase’s exit.

| Phase | SRS phase title | Primary IDs counted | Work boundary |
|---:|---|---:|---|
| 1 | Core Platform Foundation | 31 | Identity, server authorization, versioned API and MySQL foundation, protected dashboard shells, Flutter prerequisites and evidence. Use the P1A–P1E tasks below. |
| 2 | Emergency Reporting and Rescue Coordination | 45 | Full emergency reporting, five-second Quick SOS, nearby alerts, incident lifecycle, operational responder assignments, dispatch and resolution. Apply OD-06/20/23 and retain separate delivery and outcome evidence. |
| 3 | Offline and Emergency Communication | 34 | Durable offline sync, encrypted peer and supported local/gateway transports, 24-hour relay expiry, dedupe, and separate delivery stages under OD-04/05/15. |
| 4 | Disaster Intelligence and Routing | 30 | Source-attributed intelligence, observations, verified/current closures and conventional A* under OD-07/08. Polls are Phase 7. |
| 5 | AI and Machine Learning | 22 | Independent Report Validation and Rescue Team Matching and Priority, simulation-only RL, distinct UDR and optional central AI. Apply OD-09/10/18/22 and preserve human decisions. |
| 6 | Community and Reward Ecosystem | 39 | Community assistance, missing-person management, verified contribution rewards, appeals and conditional redemption. Apply OD-11/12/13/14/21. Use Phase 4 observations without reassigning them. |
| 7 | Relief, Recovery and Additional Services | 19 | Learning, compensation, relief, recovery, conditional polls and precise-location retention lifecycle verification. Keep payment evidence separate from award or approval. |
| 8 | Integration, Testing and Deployment | 3 | Production performance and availability primary requirements plus secondary integration for enabled phases. Approval of deployment, recovery and measured service targets remains separate under OD-17. |

Phase 1 owns the 31 primary requirements assigned in SRS §§15.2 and 16.1. It covers identity, backend role/resource and field checks, API and database reliability, truthful receipts and errors, and client foundations. The target has a Flutter citizen app and exactly two Next.js dashboards. Admin and restricted Operators use the Admin Dashboard. Admin-provisioned responders use the separate Rescue Team Dashboard with assigned-case and team scope. Express enforces role, function, jurisdiction and resource boundaries independently of UI controls.

A Phase 1 standard-report fixture can exercise bounded create/read, committed receipt, retry and own-status readback. Full incident intake, Quick SOS, operational review and dispatch, responder progress/field updates, and final resolution remain Phase 2. AI, compensation, analytics and other later dashboard domains keep their assigned phase. Phase 1 covers the shared session, authorization, audit and API entry boundaries they will use.

Phase 1 foundation acceptance requires executed evidence against its 31 requirements. OD-01 separately approves the academic demonstration scope in SRS §24, which includes Flutter registration/login, standard reporting and Quick SOS, GPS/manual selection and My Reports/status, Admin Dashboard authority login, list/filter/detail/status updates, and MySQL persistence. Complete demonstration acceptance needs later-phase evidence where applicable, including Quick SOS. Release and deployment decisions remain separate.

See the [phase dependencies](../project-overview/SRS.md#phase-dependencies) for per-phase OD/DD gates. In particular Phase 2 intake remains usable during Phase 5 inference failure, and Phase 6 ground credits depend on Phase 4 reviewed observations and the existing reconciled ledger.

## Revision 1.4 ground-report work packages

| Primary phase | SRS IDs | Pending work and acceptance |
|---|---|---|
| 4 with Phase 3 sync integration | FR-OBS-03/04/06/07 | Task 12A implemented the local versioned multi-photo contract, private storage and additive migration for existing optional-photo records. Physical device, operational grants, original custody and retention acceptance remain open. Remaining release tests must cover the following contract. Implement selection, preview and removal, server validation, recoverable attachment state, committed receipt and scoped independent Admin review. Test 0/1/5/6 photos, type/byte/pixel boundaries, revoked access, interrupted upload, restart, replay, conflicting content, and unchanged SOS intake. |
| 5 | FR-AI-RV-01/02 | Task 12B tested the connected post-commit worker, per-photo inference, independent Admin review and version history. Remaining work includes a rights-cleared multi-label dataset, category/quality and demographic or geographic subgroup evaluation, review of thresholds and false alerts, retention controls and explicit operational promotion. |
| 6 | FR-WAL-04/15 | Use the existing Community Assistance wallet and ledger for ground credits. Prepare a distinct ground credit type/reference, authorized posting and cap readback, atomic uniqueness and UTC-day enforcement, reconciliation and appeal evidence. Test parallel posts, the fourth eligible report, UTC rollover, disabled reward and penalty gates, and preservation of assistance totals. Activation stays BLOCKED pending owner approval and safeguards. |

These packages specify future work. The SRS revision authorizes no implementation in this documentation task.

## Current Phase 1 tasks

The [implementation plan](../project-overview/PHASE_1_IMPLEMENTATION_PLAN.md) owns task-level deliverables, traceability and tests. The five subphases retain 22 task IDs.

| Subphase | Current tasks | Work and exit evidence |
|---|---|---|
| 1A | P1A-01–05 | Draft catalog and fixtures under P1A-01, review unresolved parameters and obtain G-04 before contract-dependent implementation and tests. Validate shared errors, provision genuine credentials and sessions, exercise verified-email recovery and denial paths. |
| 1B | P1B-01–06 | Require early G-09 before P1B-01/02 and G-05 before schema changes. Show liveness/readiness, disposable migration/recovery and preserved rows. Prove scoped queries, receipt/replay, cursor correctness, quotas and protected audit. |
| 1C | P1C-01–04 | Exercise Admin and restricted Operator foundation, separate assigned responder shell, and real browser origin/proxy/CORS/session enforcement. |
| 1D | P1D-01–04 | Exercise citizen session, location provenance and standard-report/receipt/retry/own-report fixtures. Full SOS and operational workflow stay with Phase 2. |
| 1E | P1E-01–03 | P1E-01 builds the later integrated harness. P1E-02 executes the required cases on one revision. P1E-03 consolidates and reviews evidence for all 31 primary requirements. |

| ID | SRS decision title | Policy status | Deliverable or remaining detail |
|---|---|---|---|
| OD-01 | Initial academic demonstration | APPROVED | Academic scope approved. Record the Phase 1 task boundary, demonstration environment and any separate release scope. |
| OD-02 | Authentication, role grants and client boundaries | APPROVED | Record credential and hash parameters, verified-email provider and mailbox, session lifetimes and revocation, Admin bootstrap, account and jurisdiction grants, and dashboard deployment/session arrangement. |
| OD-03 | Location intake, provenance and action eligibility | APPROVED | Record explicit unavailable and provenance DTOs, age and accuracy bounds, authorized location-establishing procedure and historical review. |
| OD-14 | Precise-location privacy and retention | APPROVED | Record allowed fields, audit and data handling, test fixture and retention mechanics. Broader legal and sensitive-data authority decisions remain open. |
| OD-15 | Authoritative versioned API | APPROVED | Review concrete schemas, errors, status/receipt/pagination/idempotency, origin policy, ownership, consumer compatibility and version/alias rollout. |
| OD-16 | Versioned Prisma migration and recovery | APPROVED | Review the exact schema/backfill/ordering/recovery package and disposable MySQL target before any schema change. |
| OD-19 | Abuse controls and safety audit | APPROVED | Use approved limits. Record counter keys, window and race behavior, emergency failure/reconciliation, review path, audit protection and monitoring ownership. |
| OD-17 | Production operations and service levels | OPEN | Production topology and service levels remain open. Record only the applicable Phase 1 test and observability particulars. |
| OD-04 | Native/Web durable persistence | PROPOSED | Candidate storage remains proposed. Use only demonstrated storage capability for any Phase 1 local-save evidence. Full offline durability is Phase 3. |

Apply the 24 OD dispositions and relevant DD entries in the current register. Use the [Phase 1 gate](PHASE_1_AUTHORIZATION_GATE.md) for actual environment, safety and change-specific evidence. A historical request for selection of a routine parameter is satisfied by its documented default.

Before database-dependent work, get the owner-approved disposable isolated MySQL target, access record, synthetic or approved legacy fixtures, preservation safeguards and redacted readiness evidence under early G-09. Stop affected work if unavailable. P1E-01 extends this setup later and does not gate its creation. The plan’s P1A-05/P1B-03 Stage A uses restricted synthetic checks, then P1B-06 supplies the protected audit and reset throttling for Stage B acceptance. Require server-side and UI isolation of Phase 2 routes and aliases (T14). The [canonical 31-row matrix](../project-overview/PHASE_1_IMPLEMENTATION_PLAN.md#5-requirement-to-task-traceability) owns test and evidence mapping.

## Historical record

The prior 195-requirement backlog and former task IDs are preserved below for technical history. The current primary homes above apply where older headings or tables differ, including Phase 6 missing-person management and Phase 7 polls. SRS revision 1.2 and the current sections above supersede the snapshot for requirements, status and execution. The original date, branch context, findings, counts, task IDs and decision statements below describe that earlier record.

<details>
<summary>Earlier baseline and original evidence</summary>

**30 November 2026.** Proposed work sequence derived from master SRS §16 and the [195-requirement source matrix](SRS_CODE_GAP_ANALYSIS.md). It is a recommendation, not an approved scope, schedule, architecture or staffing assignment. No application code was changed and no tests were run during this analysis. **Do not present any phase as complete.** See [Critical Blockers](CRITICAL_BLOCKERS.md) for source evidence and affected IDs. SRS §22 OD-01–18 are pending; approval records must precede policy-dependent implementation or operational claims. Phase 8 verification applies to every enabled requirement.

## Release gates and priorities

| Priority | Gate | Why it precedes operational use |
|---|---|---|
| P0 | CB-01 location, CB-02 identity/access, CB-03 contracts, CB-04 truthful offline/SOS states | A connected emergency workflow can fabricate a dispatch position, grant role tokens by known ID, reject client requests, or overstate receipt. |
| P0 before routing use | CB-06 real graph/closure policy and no-route semantics | Synthetic graph and straight-line fallback cannot be presented as safe routes. |
| P0 before peer claims | CB-05 real Bluetooth/device protocol | The only found gateway is a mock. |
| P1 | CB-07 independent outcomes, CB-08 schema plan, CB-09 pagination, CB-10 mock separation, CB-11 integrated verification | Protect record integrity, policy and release evidence. |

## Phase 1 — Contract, identity and data foundation

**Goal:** establish a reviewable connected baseline contract before changing client behavior. **Primary SRS set:** FR-CIT-01, FR-ADM-01/08/11, FR-INTG-01–04, FR-API-01–03 and SRS §15.2 Phase 1 NFRs; Phase 8 remains secondary.

| Work ID | Action and source issue | Dependencies / approval | Acceptance and evidence |
|---|---|---|---|
| P1-01 | Inventory every active client and endpoint; publish versioned report, assistance, route, status/error/timestamp contract. Reconcile mobile `origin`/backend `start`, mobile `offerType`/backend `assistanceType`, dashboard `type`/backend `incidentType`, and response envelopes. | OD-15; CB-03 | Contract fixtures and producer/consumer tests cover mobile, dashboard, backend, routing, offline retries and any approved gateway. |
| P1-02 | Replace user-ID token issuance and fixed dashboard role IDs with approved proof of identity; add session expiry/revocation and current role checks. | OD-02/14; CB-02 | Unauthorized, inactive, revoked, role-changed and recovery cases fail safely; legitimate client login succeeds. |
| P1-03 | Define field/resource/jurisdiction policy for public incident, assistance, assignment and photo data, then enforce server side. | OD-02/14; CB-02 | Cross-user/team/jurisdiction and anonymous negative tests; audit of sensitive access. |
| P1-04 | Approve nullable/missing location contract, accuracy/provenance fields and historical-data review plan. Prepare additive Prisma/MySQL migration, backfill, rollout and rollback; do not infer bad history by coordinate equality. | OD-03/16; CB-01/08 | Migration tested on disposable data; absent/current/last-known/manual readback contracts; rollback procedure recorded. |
| P1-05 | Correct cursor pagination for incidents, assistance, road closures and assignments after a failing multi-page test. | CB-09; no owner policy needed | No skipped/duplicated items across page boundaries and sort ties. |
| P1-06 | Add API rate/abuse protection and privacy-safe request correlation. | OD-02/17; NFR-SEC-07/OBSERV-01 | Limits, emergency priority behavior and redacted logs tested under load. |

**Exit:** P1-01–04 contracts and security review approved; source-only tests cannot substitute for integrated proof.

## Phase 2 — Connected reporting, SOS and authority workflow

**Goal:** a truthful end-to-end connected report and authority workflow. **Primary SRS set:** FR-CIT-02–08/10, FR-SOS-01–06, FR-LOC-01–04, FR-ADM-02–07/10, FR-RES-01–08 and Phase 2 NFRs.

| Work ID | Action | Dependencies / approval | Acceptance and evidence |
|---|---|---|---|
| P2-01 | Remove fixed coordinates and inferred GPS/0,0 in mobile submit/readback; preserve unavailable, source, timestamp and accuracy. Gate map/route/assignment on approved confidence. | P1-04; OD-03; CB-01 | Device/API E2E for denied permission, missing/last-known/manual location and dispatch prohibition. |
| P2-02 | Align report/SOS payload, acknowledgement envelope and UI wording; validate a real backend ACK before marking server-acknowledged. Implement safe single/double-tap/cancel policy. | P1-01/02; OD-06; CB-04 | One logical report per action, cancelled action not sent, 2xx malformed/timeout not shown as ACK, accessible alternative tested. |
| P2-03 | Specify and build SOS recipient eligibility, channels and per-recipient attempt/provider/device/display/user ACK states. | OD-06/14/15; identity/access gate | Failed, pending, delayed and unacknowledged states visible; no dispatch claim from send attempt. |
| P2-04 | Reconcile dashboard filters, role values, live/mock presentation and protected actions; ensure errors do not silently display demo data as operational. | P1-01/02/03; CB-03/10 | Browser/API integration for filters, role denial, empty/offline/error and identity scope. |
| P2-05 | Separate incident verification, status history, responder field update, assignment progress, outcome claim and independent confirmation. Add assigned-team/jurisdiction checks. | OD-02/11/15; CB-07 | Unauthorized update denied; claim and verified outcome remain distinct with reviewer/audit trail. |
| P2-06 | Verify upload and evidence handling before enabling photo claims. | OD-14; NFR-SEC-06 | Type/size/content/ownership, partial upload and retrieval authorization tests. |

**Exit:** connected mobile/backend/dashboard acceptance on one integrated revision, with location/auth/receipt blockers closed; owner decides actual MVP inclusion under OD-01.

## Phase 3 — Offline, nearby communication and gateway

**Primary SRS set:** FR-OFF-01–12, FR-BT-01–12, FR-COM-01–06 and Phase 3 NFRs.

| Work ID | Action | Dependencies / approval | Acceptance and evidence |
|---|---|---|---|
| P3-01 | Replace silent native JSON write failure with durable, protected and observable queue storage; define supported Web guarantee or disclose limitation. | OD-04/14; P1-04 | Restart, crash, quota, corrupt store, denied storage and Web reload tests. No lost unacknowledged emergency item. |
| P3-02 | Unify client retry with backend batch/idempotency contract; bounded backoff, expiry, conflicts, per-item/attachment state and operator recovery. | OD-04/15; P1-01 | Interrupted and duplicate retries converge to one logical record; permanent 4xx stops retry; unresolved data retained. |
| P3-03 | Define distinct internet, local Wi-Fi, Bluetooth peer and emergency-gateway paths and receipt boundaries. | OD-05/15; P1-01 | Message ID/provenance/expiry and ACK transition tests for each enabled path. |
| P3-04 | Implement real compatible-device Bluetooth transport, trust, confidentiality/integrity, replay/hop/battery limits and permissions. | OD-05/14; device matrix | Real-device tests across supported OS/hardware, interruption/background suspension, expiry and gateway handoff. Mock data clearly labeled. |

**Exit:** no operational Bluetooth/offline claim without real-device and restart evidence. Direct Wi-Fi/gateway remain conditional on owner scope.

## Phase 4 — Alerts, observations and routing

**Primary SRS set:** FR-CIT-09/13, FR-ADM-09, FR-INT-01–08, FR-OBS-01–05, FR-ROUTE-01–08 and Phase 4 NFRs.

| Work ID | Action | Dependencies / approval | Acceptance and evidence |
|---|---|---|---|
| P4-01 | Select authorized external weather/disaster source, validity/freshness and update/cancellation policy; remove mock default from operational path. | OD-07/14; CB-10 | Provider integration with stale, expired, cancelled, unavailable and untrusted-source fixtures. |
| P4-02 | Define structured community observations distinct from official alerts; preserve provenance, time, accuracy, evidence and review/expiry history. | OD-03/11/14/16 | Citizen and official records cannot be confused; correction/duplicate/clear operations auditable. |
| P4-03 | Select approved road graph/closure source and versioning; define hard closure constraints and freshness. Retain A* as algorithm baseline, not RL. | OD-07/08; CB-06 | Outside-coverage, stale graph, prohibited closure, no-route and alternative-route tests on realistic fixtures. |
| P4-04 | Fix mobile route request/response contract and remove `ROUTE_FOUND` straight-line fallback; show server calculation time and uncertainty. | P1-01; P4-03 | Real HTTP no-route, invalid, timeout and successful route tests; no false safety guarantee. |
| P4-05 | Define approved alert targeting/notification semantics, keeping source alert distinct from citizen observation. | OD-07/14/15 | Recipient eligibility, consent, channel failure and freshness tests. |

## Phase 5 — Four primary models

Primary SRS requirements are FR-AI-RV-01–02, FR-AI-WI-01–02, FR-AI-RP-01–04, FR-AI-RL-01–04 and NFR-AI-01–06. FR-AI-UDR-01–03 and FR-AI-CORE-01–03 remain supporting requirements. See the current [inventory](../architecture/FOUR_MODEL_AI_INVENTORY.md).

| Work ID | Action | Dependencies / approval | Acceptance and evidence |
|---|---|---|---|
| P5-01 | Evaluate Model 4 against conventional A* on matched scenarios. Validate dynamic constraints and simulation isolation. | OD-08/09/18 and P4-03 | Repeatable route cost and feasibility, held-out scenarios, rejected invalid inputs and documented failure. |
| P5-02 | Integrate Model 1 accepted current revisions into Model 2 normalized multi-source area intelligence and authorized user alerts. Retain supporting user-data reporting scope. | OD-07/14/18/22 and DD-07/19 | Model 1 preserves review evidence. Model 2 excludes fake, uncertain, duplicate and stale evidence. Unavailable and conflicts remain visible. Scoped publication and channel evidence are required. |
| P5-03 | Complete Model 3 post-commit priority, eligible recommendation, history and assigned rescue readback. | OD-10/18 and P2-05 | Delay and disable inference. SOS receipt and nearby escalation are independent. Authorized assignment, missing-team fallback and unsafe-match metrics are verified. |
| P5-04 | Integrate versioned least-privilege model contracts. Keep the optional DD-19 broker and analytics behind independent authorization. | OD-18 and P5-01–03 | Independent isolation, idempotent history, stale/unavailable handling, minimal disclosure and rollback. |

## Phase 6 — Assistance, independent verification and points

**Primary SRS set:** FR-CIT-11–12, FR-ASSIST-01–05, FR-VER-01–04, FR-WAL-01–13, FR-PEN-01–04, FR-LB-01–02 and Phase 6 NFRs.

| Work ID | Action | Dependencies / approval | Acceptance and evidence |
|---|---|---|---|
| P6-01 | Fix assistance mobile/backend schema and authentication; restrict low-risk categories; keep offers separate from rescue dispatch. | P1-01/02; OD-11/15; CB-03 | Connected offer succeeds; unauthorized/dangerous offer denied; offline failure remains pending. |
| P6-02 | Add independent contribution/assistance review, dispute/unable-to-verify/appeal and alternate recipient-unreachable procedure. | OD-11/12/14/16; P2-05 | Self-review and conflicted review denied; evidence, rationale, notice and history retained. |
| P6-03 | Design and migrate immutable non-monetary points ledger with source/action uniqueness, policy version, pending/available/reversed totals and reconciliation. | OD-11/12/16; P6-02 | Exactly-once credit, reversal linked to original, no direct balance edits, recovery/reconciliation tests. |
| P6-04 | Keep redemption/withdrawal disabled unless funding, legal, provider and payment-policy approvals are recorded; if approved, specify separate money ledger and reservation lifecycle. | OD-13; FR-WAL-03/11/12 | Disabled path verified; conditional provider/settlement tests only after approval. |
| P6-05 | Build penalty due process, independent appeals, protected leaderboard/recognition and reward notifications only after policy approval. | OD-12/14; P6-02/03 | Honest errors do not auto-penalize; privacy and appeal tests; mock profile values removed from operational path. |

## Phase 7 — Learning, missing persons, compensation and lifecycle

**Primary SRS set:** FR-LEARN-01–03, FR-MP-01–04, FR-COMP-01–04, FR-REC-01–04, FR-LIFE-01–02, FR-POLL-01 and Phase 7 NFRs. These are conditional/owner-scoped; no implemented models/routes were found for missing-person, compensation or polls.

| Work ID | Action | Dependencies / approval | Acceptance and evidence |
|---|---|---|---|
| P7-01 | Develop reviewed, localized/accessibility-tested Learning Centre content and offline essential instructions with version/expiry. | OD-01/14 | Content-owner signoff, offline update, captions/localization and stale-content tests. |
| P7-02 | Define restricted missing-person cases/sightings, child/vulnerable-person safeguards, field/photo access, disclosure audit and deletion. | OD-14/16; lawful authority | Purpose-bound access and identity-review tests before collection. |
| P7-03 | Define compensation facilitation with administering authority, secure documents and authority-supplied status; do not imply eligibility/payment promise. | OD-14/16; authority integration | Reference/status, access, deletion and failed-provider tests. |
| P7-04 | Define relief/recovery actor and receipt boundaries; decide whether polls are in scope with independent consent/audience policy. | OD-01/14 | State/history and consent tests for only approved workflows. |

## Phase 8 — Integrated verification and operational decision

**Applies to every enabled FR/NFR.** Assemble one approved revision containing mobile, backend, dashboard and routing; resolve branch drift. Run actual build/unit/contract/integration/E2E/security/device tests, Prisma migration on disposable MySQL, backup/restore, load/battery tests, and accessibility checks. Record commands, environment, commit hashes, date, failures and retests in `docs/testing/TEST_REPORT.md`; the current report is a blank evidence template. Approve deployment topology, availability/RTO/RPO, monitoring, incident response and release language under OD-17. No emergency-operational release while any applicable P0 gate is open. This analysis executed **zero** tests and provides no release signoff.

## Owner approval queue

OD-01: MVP and conditional phases; OD-02: identity/roles/jurisdiction; OD-03: unavailable location/dispatch; OD-04: durable offline/Web scope; OD-05: nearby/gateway protocol/device matrix; OD-06: SOS gesture/cancel/notification; OD-07: alert/road data providers; OD-08: route objective/hard constraints; OD-09: RL task/baseline; OD-10: analysis/prioritisation authority; OD-11: independent verification; OD-12: points/penalties/appeals; OD-13: redemption; OD-14: privacy/safeguarding; OD-15: shared API/status contract; OD-16: schema/migration/backfill/rollback; OD-17: deployment/recovery/monitoring; OD-18: AI integration scope. Recommendations in this backlog do not resolve these decisions.

</details>

## Task 12C · Phase 6 wallet

| Work | Status | Exit evidence or dependency |
|---|---|---|
| FR-WAL-15 source uniqueness, UTC limits, shared ledger and linked correction | TESTED | Two isolated MySQL workflows cover ground and assistance. See the [acceptance record](../project-overview/FINAL_ACCEPTANCE_REPORT.md#task-12c--ground-report-rewards). |
| Operational ground issuance under OD-11/12 | BLOCKED | Owner activation and effective terms, deployable reviewer grants and register permissions, appeals and reconciliation remain outstanding. |
| FR-PEN-01–04 sanctions and FR-WAL-11–12 redemption | Outside Task 12C | Existing gates apply. No sanction, payment or dispatch action is part of a ground credit. |

## Task 13 · Phase exit work

| Priority | Requirement area | Remaining work |
|---|---|---|
| P0 | Phases 1–2, SOS and responder scope | Enforce operational Admin and Operator jurisdiction grants throughout precise-location reads, staff inbox and all decisions. Rehearse deactivation, reassignment and expiry of grants. |
| P0 | Phase 3, notification delivery and peer relay | Use authorized push provider credentials and run Android/iOS background, permissions and device receipt checks. Rehearse multi-device relay and gateway with actual radios. |
| P0 | Phase 4, assisted routing | Approve a road graph and closure authority. Bind closure validity and route provenance to the deployed graph and verify no-route, alternate routes and dependency outage. |
| P1 | Phases 5–7, area and sensitive workflows | Validate real area, weather and independently reviewed observations. Resolve missing-person disclosure and retention, relief authority and independent settlement. Calibrate the preserved advisory models on approved data. |
| P2 | Phase 8, recovery and release | Run provider and system restart, secure restore, measured load, native acceptance and operator exercises against the approved deployment. |
| P3 | Remaining feature tracks | Retain primary phase ownership and the exact unimplemented and conditional requirements in the audit. |

The phase exit gates remain open. [Task 13 audit and remaining tests](../project-overview/TASK_13_SRS_GAP_AUDIT.md)

## Task 14 · Open exit gates

| Priority | Remaining work |
|---|---|
| P0 | Approve jurisdiction identifiers, incoming case mapping, grant provisioning and privileged MFA. Rehearse reassignment, ambiguous or unavailable location, grant renewal and revocation. Extend real policy to ground review, sensitive evidence and historical downloads. |
| P0 | Approve custody of live device tokens and provider credentials. Rehearse ambiguous provider responses, device deduplication and background receipts on Android and iOS. |
| P0 | Authorize precise-location holds, erasure, exports, indexes, backups and audit retention. Verify read suppression and lawful erasure across restored and replicated data. |
| P1 | Approve the road graph, closure authority, weather data terms, monitored provider and agency team data. Validate actual ETA, alternatives and matching without automatic dispatch. |
| P2 | Set release recovery and performance targets. Run private staging validation with representative traffic, failed provider recovery and monitored queues. |

[Task 14 control and acceptance evidence](../project-overview/TASK_14_OPERATIONAL_READINESS.md)

## Proposed revision 1.5 · Compensation appeal

| Proposed requirement | Primary phase | Dependency and test work |
|---|---|---|
| FR-COMP-06 | 7 | Obtain administering-authority review of DD-17 scheme eligibility and reviewer delegation. Trace claim decision to appeal filing, protected evidence, independent adjudication and scoped applicant readback. Exercise replay, denial of cross-account and self-review, original-decision preservation, and settlement separation. Include enabled scope in Phase 8 release verification. |

The approved revision 1.4 matrix retains its 223 requirements and historical phase counts. The proposed supplement adds one Phase 7 requirement for 224 total. [Additive gap audit](../project-overview/SRS_ADDITIVE_GAP_AUDIT.md)

### Phase 5 Task 19 acceptance follow-up

- **P5-02, FR-AI-RV-01/02 and FR-AI-WI-01/02.** Connected fixture path implemented and tested. Approved representative labelled reports, measured and historical provider evidence, verified geographic coverage, production publication delegation and live delivery remain open.
- **P5-03, FR-AI-RP-01–04.** Staff readiness, scoped candidate processing and advisory history implemented. Operational roster and routing source verification, controlled override workflow evaluation and fairness evidence remain open.
- **P5-01, FR-AI-RL-01–04 and NFR-AI-06.** Assigned simulation and additional Q-learning/A* cases tested. Approved real road, weather and traffic/vehicle constraints and independent safety evaluation remain open.
- **P5-04, FR-AI-CORE-01–03 and NFR-AI-01–05.** Connected exercise uses authenticated private contracts and provenance, without opening production model interfaces. Remaining approvals and exact evidence are in the [Task 19 report](../project-overview/TASK_19_PHASE5_INTEGRATION.md).

### Phase 5 Task 20 validation follow-up

- **P5-02, FR-AI-RV-01/02 and FR-AI-WI-01/02.** Partial rain/flood corroboration passed the controlled decision test. Paired synthetic recall remains 1/6. Obtain a licensed representative corpus, independent field labels, calibrated release criteria, measured/historical weather and official publication authority.
- **P5-03, FR-AI-RP-01–04 and FR-DASH-03.** Freshness-filtered assigned-team advice is implemented for the rehearsal. Validate staffing and approved real routing inputs, staffed override and disparate outcomes.
- **P5-01, FR-AI-RL-01–04 and NFR-AI-06.** The larger synthetic graph exposed the v1 rollout cap. v2 matched A* on the connected cases. Approved operational network, calibrated travel time and safety review remain open.
- **P5-04, FR-NOTIF-01 and NFR-NOTIF-01.** Superseded warnings stop pending fan-out and push retries. Physical receipt and live-provider evidence remain pending. See the [Task 20 report](../project-overview/TASK_20_MODEL_VALIDATION.md).

### Phase 5 Task 21 acceptance follow-up

- **P5-01, FR-AI-RL-01–04.** Frozen-table testing shows fallbacks under vehicle restrictions and higher route cost under changed rain cost. Keep A* and validate an authorized operational network and dynamics before route promotion.
- **P5-02, FR-AI-RV-01/02 and FR-AI-WI-01/02.** The offline manifest checks split independence, while paired synthetic recall remains 1/6. Representative data, measured weather and publisher authority remain blockers.
- **P5-03, FR-AI-RP-01–04.** Fixture recommendations remained scoped. Production roster, road provenance and staffed overrides still require acceptance.
- **P5-04, FR-NOTIF-01 and NFR-NOTIF-01.** Host and guarded sender fixtures remain separate from staging and physical delivery. See the [Task 21 report](../project-overview/TASK_21_FIELD_VALIDATION.md).

### Task 22 · Phase 5 resolution order

- P5-01–05 cover independent evaluator, expiry, graph provenance, routing contract and regression work. See the [acceptance matrix](../project-overview/TASK_22_PHASE5_BLOCKER_REGISTER.md#complete-phase-5-acceptance-matrix) for tests and exact SRS IDs.
- P5-06–16 cover representative inputs, operator/service access, official authority, promotion and physical acceptance. P5-17 and P5-18 await conditional scope decisions. Execute the [dependency register](../project-overview/TASK_22_EXTERNAL_DEPENDENCIES.md) without activating field behavior on fixture evidence.

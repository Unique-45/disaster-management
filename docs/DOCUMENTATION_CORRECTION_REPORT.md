# Documentation Correction Report — ResQ-Safe 360

**Date:** 30 November 2026  
**Branch:** feature/documentation; no branch switch, merge or rebase.  
**Baseline:** [Documentation Audit Report](DOCUMENTATION_AUDIT_REPORT.md) (38 pre-existing docs) and [proposed master SRS](project-overview/SRS.md). The SRS remains unchanged and **pending project-owner approval**.  
**Scope:** Documentation correction only. No application code, Prisma schema/migration, environment or deployment configuration, historical SRS, or historical audit report was changed.

## 1. Outcome and evidence rules

The correction pass established an active owner document for every subject, labelled eight original root documents as historical proposals, aligned six drifted active documents with the SRS, and gave all five empty files an explicit disposition. It also added source-versus-target contract/state notes to current technical references and planned testing coverage for new SRS gates. The [inventory](DOCUMENTATION_INVENTORY.md) now lists all **40** Markdown files under docs/ (38 original files, the original audit report, and this report) with purpose, authority, status, dependencies, SRS pointers and evidence availability.

A source declaration from a separate audited branch is **dated source evidence only**. It is not a test run, integrated build, migration applied to a live database, production feature or owner approval. All 18 SRS owner decisions OD-01–18 remain open. No test, build, migration, deployment or device exercise was performed for this documentation correction.

## 2. Seven conflict resolutions

| Original audit conflict | Correction made and authoritative owner | Recommended option and remaining decision |
|---|---|---|
| 1. First working route workflow versus connected MVP | ARCHITECTURE.md now calls its route-containing first workflow historical. PROJECT_SCOPE.md and FUTURE_SCOPE.md follow the SRS eight phases; PROJECT_OVERVIEW.md and SYSTEM_ARCHITECTURE.md point to SRS §2.2.1. SRS remains scope authority. | Recommend connected report/SOS and authority workflow first, with incomplete offline/Bluetooth/routing/AI/reward capabilities visibly unavailable. **OD-01 pending.** B-01–B-03 still block an emergency MVP. |
| 2. Five-member assignments versus current development model | The eight root proposals are labelled historical; PROJECT_SCOPE.md, PROJECT_OVERVIEW.md, RGA and SYSTEM_ARCHITECTURE.md distinguish former Member 1–5 allocations from SRS §21. Inventory assigns document ownership by subject. | Codex is the SRS-proposed development agent; project owner retains high-impact decisions. Actual accountable reviewers/roles and any delegation still require a dated record. **No staffing approval inferred.** |
| 3. SQLite/automatic sync versus audited storage | ARCHITECTURE.md, DATABASE_SCHEMA.md and OFFLINE_SYNC.md identify SQLite and automatic sync as original proposals. PROJECT_SCOPE.md/OVERVIEW.md record native JSON-file storage, web memory and explicit individual retries in the audited mobile snapshot. technical/BLUETOOTH_OFFLINE.md remains the source reference. | Recommend SRS §20 native encrypted SQLite queue and conditional web IndexedDB only after migration/device review. **OD-04 pending.** Current queue durability, web offline support and background sync are not verified. |
| 4. A* versus RL | ROUTING_CONTRACT.md now qualifies its comparison step. ROUTING_RL.md and FUTURE_SCOPE.md distinguish conventional synthetic-graph A* from four separate proposed AI/ML modules. | Choose the RL task, environment, state, action, reward, hard constraints and baseline under **OD-09 pending**. A* is only a candidate comparator for a comparable routing task, not allocation or rescue priority. |
| 5. API contracts | API.md is explicitly a proposal archive; technical/API_DOCUMENTATION.md owns audited endpoints/mismatches and now lists source-to-target decisions for auth, location, routing, assistance, dashboard, sync and receipts. SRS §18 governs proposed target requirements. | Approve credential proof, missing-location DTO/schema, compatibility/aliases, roles and error/receipt contracts under **OD-02/03/15/16 pending**. No API implementation was changed; B-01–B-03 remain. |
| 6. Status lifecycle | STATUS_LIFECYCLE.md now separates inspected Prisma enums, historical proposal labels and SRS §12 target meanings. It identifies client sync, incident, verification, assignment, assistance, channel receipt, SOS, notification and points as distinct domains. | Approve actor/transition/evidence matrix and API mapping under **OD-05/06/11/12/15 pending**. An incident VERIFIED enum, source COMPLETED assignment, mock isSent, peer receipt or provider acceptance is not independently verified rescue or backend receipt. |
| 7. “Agreed”/approval language | ARCHITECTURE.md no longer calls its initial design agreed. All historical root files name active owner docs and pending OD decisions. Scope and inventory explicitly say SRS authority for alignment is not owner sign-off. | Record dated decision, rationale, approver/delegation and affected IDs in the SRS change process. **SRS baseline and OD-01–18 pending.** |

## 3. Overlap ownership and preserved detail

| Original overlap | Active owner; preserved complementary detail | Resolution status |
|---|---|---|
| API.md / technical/API_DOCUMENTATION.md | Technical API reference owns dated source contracts and mismatches; API.md preserves initial envelope, examples, retry and change-process ideas. SRS §18 is proposed requirements authority. | Ownership resolved; target DTO/version approval pending OD-15. |
| DATABASE_SCHEMA.md / technical/DATABASE_DOCUMENTATION.md / architecture/ER_DIAGRAM.md | Technical database reference owns inspected Prisma fields/migration; ER_DIAGRAM.md owns relationships/visualization; root file preserves candidate entities/privacy decisions. | Ownership resolved; new schema and location migration pending OD-03/16. |
| SECURITY_AND_PRIVACY.md / technical/SECURITY.md | Technical security reference owns source findings/risk register; root file preserves normative checklist. SRS NFRs own proposed controls. | Ownership resolved; identity, privacy and operational policy pending OD-02/14/17. |
| ARCHITECTURE.md / architecture/SYSTEM_ARCHITECTURE.md / SDS.md | SYSTEM_ARCHITECTURE.md owns system view; SDS.md owns subsystem design; root file preserves original plan. Component and sequence diagrams keep distinct views. | Ownership resolved; integrated as-built revision and release decision pending. |
| BLUETOOTH_PROTOCOL.md / technical/BLUETOOTH_OFFLINE.md / OFFLINE_SYNC.md | Technical file owns inspected storage/mock evidence and target discussion; protocol file preserves candidate envelope/ACK/relay; offline file preserves UI/retry/photo ideas. | Ownership resolved; protocol/device/storage approval pending OD-04/05. |
| ROUTING_CONTRACT.md / technical/ROUTING_RL.md | Technical file owns FastAPI/A* and RL task boundary; root file preserves candidate request/response and metrics. | Ownership resolved; route/AI task and DTO pending OD-08/09/15. |
| TESTING.md / testing/TEST_PLAN.md / TEST_CASES.md / TEST_REPORT.md | Plan owns strategy, cases own planned procedures, report alone owns actual runs; root file preserves concise initial scenarios. | Ownership resolved; no run evidence exists in the report. |
| Three byte-identical early SRS copies plus pre-finalization/master | SRS.md is master proposed baseline; four backup/recovery files remain unchanged and historical. | Ownership resolved; master approval pending. |

No file was deleted, renamed or merged. The root documents retain their unique content with an explicit historical/proposal notice, so a reader can use the active owner document without losing earlier rationale.

## 4. Disposition of five originally empty files

| File | Disposition and correction | Evidence boundary |
|---|---|---|
| academic/LIMITATIONS.md | **Completed using verified project information:** dated source/document limitations, B-01–B-08 implications and required resolution evidence. | No actual test or field-effectiveness claim. |
| academic/PROJECT_REPORT.md | **Deferred; documented placeholder:** required scope, method, implementation and results sections are listed. | Cannot become a final academic report without approved scope and actual results. |
| deployment/DEPLOYMENT_GUIDE.md | **Kept as decision-pending placeholder:** lists the procedure/evidence needed after topology, security and recovery decisions. | No deployment commands, secrets, host names, service levels or operational readiness are invented. |
| user-guides/ADMIN_MANUAL.md | **Deferred; documented placeholder:** names role/state/live-mock safety boundaries. | No operator workflow until an approved, tested dashboard build exists. |
| user-guides/USER_MANUAL.md | **Deferred; documented placeholder:** names SOS, location and receipt semantics. | No citizen emergency instruction until an approved, tested mobile release exists. |

None is marked “not applicable”: each has a legitimate future audience or purpose under the proposed SRS. Placeholders remain **Pending Implementation Evidence** in the inventory.

## 5. Original document-by-document findings and disposition

This table covers every original file identified in audit §4. “Corrected” means its documentation role, cross-reference or current text was changed; it does not mean a capability or owner decision was completed.

| Original document(s) | Audit finding | Correction and remaining issue |
|---|---|---|
| API.md | Proposed endpoint examples could be mistaken for current contract. | Historical proposal notice; technical API reference and SRS §18 named. Target OD-15 open. |
| ARCHITECTURE.md | First workflow, SQLite, five members and “agreed” wording conflicted. | Historical notice and first-release/team wording corrected; OD-01/04 open. |
| BLUETOOTH_PROTOCOL.md | Candidate ACK/relay could imply real delivery. | Proposal notice names mock boundary and receipt separation; OD-05 open. |
| DATABASE_SCHEMA.md | Candidate entities/local SQLite and migration owner could be read as actual. | Historical/model notice and migration-owner wording corrected; physical schema OD-16 open. |
| DOCUMENTATION_INVENTORY.md | Count, empty statuses and authority were stale. | Rebuilt 40-file register with SRS pointers and evidence column. |
| OFFLINE_SYNC.md | SQLite/automatic sync proposal exceeded source behavior. | Historical/proposal notice and local-store wording corrected; OD-04 open. |
| REQUIREMENTS_GAP_ANALYSIS.md | Predated new SRS IDs, phase and decision registers. | Added master delta mapping and clarified RGA IDs; detailed matrix remains a dated snapshot. |
| ROUTING_CONTRACT.md | Candidate DTO and RL comparator were overbroad. | Historical notice and task-matched comparison step; OD-09/15 open. |
| SECURITY_AND_PRIVACY.md | Checklist overlapped source findings and missed new NFRs. | Historical policy notice; technical security delta names NFR-SEC-05–07/OBSERV-01. |
| STATUS_LIFECYCLE.md | Source, proposal and target states could be conflated. | Added source-to-SRS domain matrix and actor/evidence caveat; exact enum approval pending. |
| TESTING.md | Initial plan overlapped current plan/cases. | Historical notice; unique scenarios preserved. |
| academic/FUTURE_SCOPE.md | Old roadmap omitted reward and four-module detail. | Rewritten to SRS eight phases and separate AI modules; OD decisions pending. |
| academic/LIMITATIONS.md | Empty. | Completed as evidence-limited register. |
| academic/PROJECT_REPORT.md | Empty. | Evidence-pending placeholder. |
| architecture/COMPONENT_DIAGRAM.md | Accurate dated component view, some system overlap. | No content edit; retained as complementary view and assigned in inventory. |
| architecture/ER_DIAGRAM.md | Accurate dated Prisma ERD, overlaps database fields. | No content edit; retains ER ownership; proposed entities remain separate. |
| architecture/SDS.md | Traceability omitted later FR/NFR IDs. | Expanded FR-OFF/BT and added location, ledger, security, observability and phase notes. |
| architecture/SEQUENCE_DIAGRAMS.md | Dated source/proposal interactions; newer workflows absent. | No speculative diagrams added; inventory preserves sequence ownership. New flows wait for contracts. |
| architecture/SYSTEM_ARCHITECTURE.md | Source/target view with historical team split. | Added ownership/release clarification; current integrated revision still needed. |
| deployment/DEPLOYMENT_GUIDE.md | Empty. | Decision-pending placeholder. |
| project-overview/PROJECT_OVERVIEW.md | Older “all proposed” stack and team model. | Source-snapshot stack/status table and SRS ownership corrected. |
| project-overview/PROJECT_SCOPE.md | Old phases, member owners and unverified technology descriptions. | Replaced technology/phase tables, clarified historical roles and current execution model. |
| project-overview/SRS.md | Most complete proposed baseline, approval pending. | Unchanged by restriction. |
| Four SRS backup/recovery files | Historical; three early copies byte-identical. | Unchanged and retained. |
| technical/API_DOCUMENTATION.md | Accurate source API reference; target decision boundary needed. | Added six-boundary source/target reconciliation table; no API claim promoted. |
| technical/BLUETOOTH_OFFLINE.md | Accurate dated storage/mock reference. | Added explicit SRS §20/OD-04/05 boundary and ownership links. |
| technical/CRITICAL_DEFECTS.md | Dated location finding, not a verified fix. | No content edit; remains authoritative defect specification and B-01 reference. |
| technical/DATABASE_DOCUMENTATION.md | Accurate Prisma facts; proposed models must stay separate. | Added SRS §19 target-model/migration boundary. |
| technical/ROUTING_RL.md | A* and RL distinction needed task-matched baseline. | Added explicit routing-versus-allocation comparator rule. |
| technical/SECURITY.md | Source risks; new SRS controls could be mistaken as implemented. | Added NFR-SEC-05–07/OBSERV-01 proposal delta and open decisions. |
| testing/TEST_CASES.md | Planned 32 cases missed later SRS gates. | Added TC-SEC-033 through TC-OPS-040; all eight are Not Executed. |
| testing/TEST_PLAN.md | Strategy lacked explicit new master gates. | Added planned B-01–B-03 and new-case coverage; no execution assertion. |
| testing/TEST_REPORT.md | Template has no actual runs. | Unchanged; remains sole execution record and evidence pending. |
| user-guides/ADMIN_MANUAL.md | Empty. | Deferred placeholder. |
| user-guides/USER_MANUAL.md | Empty. | Deferred placeholder. |

## 6. Technical consistency after correction

| Area | Corrected documentation position | Unresolved evidence or decision |
|---|---|---|
| Stack | Flutter/Dart, Express/TypeScript, Prisma/MySQL, Next.js/React/TypeScript and FastAPI/NetworkX/A* are dated separate source-snapshot facts. | No integrated build/deployment evidence. |
| Database | Eight inspected Prisma models and migration remain separate from SRS §19 logical candidates. | No applied migration/live DB proof; OD-03/16. |
| API | technical/API_DOCUMENTATION.md owns audited endpoints; SRS §18 owns target requirements; root API.md is historical proposal. | Auth/location/role/filter/routing/assistance mismatches; OD-02/03/15. |
| Offline and Bluetooth | Native JSON/web memory, individual mobile retry, separate backend batch sync and mock-only gateway are source facts. | Durable target, migration, protocol and real-device tests; OD-04/05. |
| Routing and AI | A* on synthetic graph is conventional pathfinding; four AI modules remain separate proposed/experimental workstreams. | Provider/graph and task-specific RL design/evaluation; OD-07–10/18. |
| SOS, community, reward | Receipt levels, assistance verification, non-monetary ledger, penalty and appeal are SRS requirements, not established end-to-end features. | OD-06/11–13; independent review, atomicity and actual tests. |
| Security/privacy | Source findings remain; new NFR controls are proposed. | Identity, jurisdiction, retention, vulnerable-person and monitoring decisions OD-02/14/17. |
| Testing/deployment | 40 planned cases, zero executed cases recorded in TEST_REPORT.md; deployment guide is a placeholder. | Integrated test/restore evidence, OD-17 and owner release approval. |

## 7. Project-owner decisions still needed

The correction adopted **no** project-owner decision. Recommended options are already recorded in SRS §22; the decision IDs below remain open:

| Decision | Approval required |
|---|---|
| OD-01 | Connected MVP scope, disabled/deferred feature claims and release wording. |
| OD-02–03 | Credential/role/jurisdiction policy and missing-location/dispatch eligibility. |
| OD-04–05 | Native/web persistence migration and Bluetooth/gateway protocol/device safety. |
| OD-06–08 | SOS gesture/cancellation, provider/graph selection and route safety policy. |
| OD-09–10, OD-18 | RL task/evaluation, rescue-priority authority, data permissions and AI integration need. |
| OD-11–13 | Independent contribution verification, non-monetary points/penalty/appeal policy and conditional redemption. |
| OD-14 | Consent, child/vulnerable-person access, retention, incident response and compensation authority. |
| OD-15–16 | API/state compatibility ownership and physical schema/migration/backfill/rollback. |
| OD-17 | Deployment topology, availability/recovery targets, monitoring and release evidence. |

An approval record should identify approver or delegated authority, date, rationale, affected requirement IDs, accepted option and residual risk. Until then, these recommendations remain pending.

## 8. Source-code evidence used

Read-only inspection of locally available remote-tracking refs; no fetch or checkout:

| Ref and commit | Inspected paths and observation |
|---|---|
| origin/feature/backend — 809cb67467e4c52a555cd888ecec0dd77cad986e | backend/prisma/schema.prisma declares MySQL and incident/status enums; backend/src/controllers/auth.controller.ts issues a token after userId lookup without evidenced credential proof; backend/src/validators/incident.validator.ts requires numeric latitude/longitude and accepts incidentType, not dashboard type/severity filters. |
| origin/feature/mobile-app — edf3d49e24a1fe811ded6373ab8e1870dc9e4c4a | mobile-app/lib/data/local/local_report_store.dart has native JSON file and web memory stores; mobile-app/lib/data/remote/remote_emergency_repository.dart substitutes fixed 28.6139/77.2090 when location is absent and has per-report retry; mobile-app/lib/services/bluetooth_gateway.dart defines MockBluetoothGateway with simulated send success. |
| origin/feature/routing-rl — 188463866b4bea77da2e218d10a19df2a4c3e451 | routing/app.py constructs FastAPI, route handlers and A* graph path; source is a routing service, not RL or live-road validation. |
| origin/feature/dashboard — 46d7cb7c8550cd2658a778771cc6086b2782e6a1 | Dated technical/API_DOCUMENTATION.md and SECURITY.md cite dashboard/src/lib/api.ts and role types for mock fallback, filter and role comparison. These were not re-run or runtime-verified in this correction pass. |

The source references support document distinctions only. They do not establish the current checkout's application implementation or a release.

## 9. Files changed and residual risks

**Documentation files edited:** API.md, ARCHITECTURE.md, BLUETOOTH_PROTOCOL.md, DATABASE_SCHEMA.md, OFFLINE_SYNC.md, REQUIREMENTS_GAP_ANALYSIS.md, ROUTING_CONTRACT.md, SECURITY_AND_PRIVACY.md, STATUS_LIFECYCLE.md, TESTING.md; academic/FUTURE_SCOPE.md, academic/LIMITATIONS.md, academic/PROJECT_REPORT.md; architecture/SDS.md, architecture/SYSTEM_ARCHITECTURE.md; deployment/DEPLOYMENT_GUIDE.md; project-overview/PROJECT_OVERVIEW.md, project-overview/PROJECT_SCOPE.md; technical/API_DOCUMENTATION.md, technical/BLUETOOTH_OFFLINE.md, technical/DATABASE_DOCUMENTATION.md, technical/ROUTING_RL.md, technical/SECURITY.md; testing/TEST_CASES.md, testing/TEST_PLAN.md; user-guides/ADMIN_MANUAL.md, user-guides/USER_MANUAL.md; and DOCUMENTATION_INVENTORY.md. **Created:** DOCUMENTATION_CORRECTION_REPORT.md. All paths are under docs/.

**Left unchanged:** SRS.md; all four historical SRS files; DOCUMENTATION_AUDIT_REPORT.md; COMPONENT_DIAGRAM.md; ER_DIAGRAM.md; SEQUENCE_DIAGRAMS.md; CRITICAL_DEFECTS.md; TEST_REPORT.md; all application code, schema, migrations and configuration.

**Remaining documentation risks:** active source references are dated separate branches; SRS approval and OD decisions are open; exact API/state/role schemas and privacy policy remain unapproved; new SRS workflows lack finalized sequence diagrams and detailed designs; test cases are unexecuted; user manuals and deployment runbook remain placeholders. The root README still contains an older SQLite/team summary and was not changed because this task was limited to docs/. Its mismatch is disclosed in the inventory and technical references.

**Validation performed:** document/file inventory and relative-link checks, SRS/backup content protection, and read-only source checks. No application tests were run and no feature was marked implemented by this correction.

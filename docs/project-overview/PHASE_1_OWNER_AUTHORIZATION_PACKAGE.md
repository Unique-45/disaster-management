# ResQ-Safe 360 Phase 1 Owner Authorization Package

**30 November 2026 · For owner decision · G-08 CLOSED**

## A. Project baseline

| Item | Verified planning snapshot |
|---|---|
| Project | ResQ-Safe 360 Disaster Management System |
| Branch / HEAD | `feature/phase-1` at `02b9c8078bd4158069853a72d8a94681c8eb93a0`. The local `origin/feature/phase-1` tracking comparison is 0 ahead and 0 behind. |
| Authoritative working requirements | SRS revision **1.2**, **30 November 2026**, proposed working baseline. Formal SRS approval remains separate. Section 22 records 17 approved policies, 5 open decisions and 1 proposed decision. |
| Requirements and work | 219 normative requirements with eight primary phases. Phase 1 owns 31 requirements and has 22 implementation tasks across five subphases. |
| Authorization | **G-08 CLOSED.** The owner must explicitly confirm the baseline and permitted task slice. |
| Staged changes | None. |
| Unstaged changes | `docs/analysis/CRITICAL_BLOCKERS.md`, `docs/analysis/PHASE_1_AUTHORIZATION_GATE.md`, `docs/analysis/PHASE_1_IMPLEMENTATION_CHECKLIST.md`, `docs/analysis/PHASE_1_READINESS_REVIEW.md`, `docs/analysis/PHASE_IMPLEMENTATION_BACKLOG.md`, `docs/architecture/SYSTEM_ARCHITECTURE.md`, `docs/project-overview/SRS.md`, `docs/testing/TEST_CASES.md`, `docs/testing/TEST_PLAN.md`, `docs/testing/TEST_REPORT.md`. |
| Untracked at entry | `docs/project-overview/PHASE_1_IMPLEMENTATION_PLAN.md`, `docs/project-overview/PHASE_1_READINESS_AUDIT.md`. |
| Working-copy identifiers | SRS `c63e537ec7bef96e6ab0a615b9de858d285d97b6`, plan `fbdb5ecaf877d76b7f61e3cd5fbad44d9e9ed6cb`, audit `b41d912de762e43ea3cbfd3c028a6a44b636e979`, gate `bdca14c24eb8f7aadd4d05b4ec1a89eace54fcbb`. These are Git blob hashes of the working copies. |
| Progress record | Root `PROJECT_PROGRESS.md` absent. The historical `feature/documentation:Project-progress/PHASE-1-PROGRESS.md` describes a different checkout. Owner designation under G-07 is outstanding. |

This is the proposed baseline for owner confirmation. Recapture the exact source and working-copy state before authorized implementation. Protect the listed edits and untracked drafts.

### Source reconciliation

The current plan and audit reproduce the 31 Phase 1 acceptance rows. The historical approval request, gap analysis and archives report earlier options, source refs and requirement totals. Their dates and findings remain historical. The latest SRS characterizes itself as proposed despite the brief’s reference to an approved SRS. For this package, the SRS governs requirements and its §22 policies retain their recorded dispositions.

The proposed first slice raises a sequencing issue. The plan makes P1A-03–05 depend on P1B-01/02, and P1A-05 final acceptance needs P1B-06 after restricted A05/B03 Stage A. The owner may consider a narrow initial 1A slice and separately authorize the required 1B work. A single authorization limited strictly to 1A cannot deliver complete 1A acceptance. No task order or decision status changes in this package.

The checkout contains one Next.js dashboard, Flutter and Express/Prisma source. Evidence still shows ID-only JWT issuance, simulated dashboard sessions, overbroad incident reads, fabricated location and receipt fallback, and a liveness route distinct from MySQL readiness. Earlier syntax checks remain historical. The formal test report contains no current execution result. [SRS](SRS.md) · [Architecture](../architecture/SYSTEM_ARCHITECTURE.md) · [Audit](PHASE_1_READINESS_AUDIT.md) · [Current blockers](../analysis/CRITICAL_BLOCKERS.md) · [Historical decision request](../analysis/OWNER_DECISION_APPROVAL_DOCUMENT.md) · [Historical gap analysis](../analysis/SRS_CODE_GAP_ANALYSIS.md)

## B. Phase 1 scope

The [plan’s evidence matrix](PHASE_1_IMPLEMENTATION_PLAN.md#5-requirement-to-task-traceability) contains the exact requirement-to-task and acceptance mapping. The IDs below identify the principal requirement families for each subphase. Each slice needs its own authorized scope.

| Subphase and tasks | Objective and included functionality | Requirements and dependencies | Deliverables and acceptance evidence | Risks and completion holds |
|---|---|---|---|---|
| **1A** · P1A-01–05 | Catalog and versioned API boundary, errors and validation, citizen credential lifecycle, Admin bootstrap and delegated provisioning, expiring/revocable sessions and verified-email recovery. | FR-API-01–02/04, FR-INTG-01/02/04, FR-CIT-01, FR-ADM-08, FR-DASH-02, relevant NFR-SEC and NFR-INTEROP criteria. G-04/G-08 before contract implementation. B01/02 before schema-dependent A03–05. B06 for final A05 recovery acceptance. | Reviewed catalog and compatibility fixtures, real credential proof, scoped sessions, safe provisioning, synthetic recovery tests and verified mailbox/audit evidence when integrated. | Identifier-only login, privilege drift and recovery bypass. Hold unresolved credential/contract choices, schema prerequisites or missing protected recovery evidence. |
| **1B** · P1B-01–06 | MySQL readiness and approved Prisma migration/recovery, query and field grants, provenance, committed receipts, idempotency, pagination, audit and quotas. | FR-API-03/04, FR-INTG-02–04, FR-ADM-01/08, NFR-DATA-03, NFR-PRIV-01/05, NFR-SEC-07/09, NFR-AUD-03. Early G-09 for B01/02, G-05 for schema work, authorized auth prerequisites and G-06 for audit. | Disposable empty/legacy rehearsal and recovery, scoped query denials, correct filters, one committed row/history with safe replay, protected audit and quota boundary tests. | Wrong database, data loss, disclosure, duplicate or false receipt. Hold at unknown target, missing package or failed recovery. Admin precise access stays closed until Stage B. |
| **1C** · P1C-01–04 | Two Next.js foundations. Restricted Operator on Admin Dashboard, separate Rescue Team Dashboard with scoped assignment fixtures. | FR-DASH-01–02, FR-ADM-01/08/11, FR-INTG-03/04, NFR-SEC-01/08, NFR-PRIV-05. Requires implemented sessions, B03/B06 and relevant B05 results, signed browser and API arrangements. | Real browser session tests from both entry points, origin/proxy/CORS checks, authorized projections, current team scope and direct API denial. | Simulated session, stale grant, overbroad output or operational activation. Hold without verified denial, fixture isolation or safe browser/session configuration. |
| **1D** · P1D-01–04 | Flutter citizen session, location provenance, bounded standard-report receipt/retry and own-history integration. | FR-CIT-01, FR-INTG-02–04, FR-API-04, NFR-SEC-03/08/09, NFR-PRIV-01/05. Requires A05/B06, B04/05, approved DTOs, platform and fixture scope. | Device evidence for genuine auth, GPS/manual/confirmed last-known/unavailable location, malformed receipt denial, retry and authorized status readback. Local-save evidence only for demonstrated durability. | Cross-account state, fabricated position or success, accidental SOS activation. Hold when platform evidence, data scope or receipt validation is insufficient. |
| **1E** · P1E-01–03 | Later integrated harness, execute acceptance tests, consolidate evidence and review exit. | All 31 Phase 1 primary requirements. Approved G-09 targets, prerequisite results, both browser surfaces and Flutter. | One revision, isolated fixture manifest, actual tests and artifacts per row, blocker disposition and owner review. | Synthetic fallback or skip appearing as a pass. Missing required evidence holds exit. |

**Recommended authorization sequence**

1. The proposed first task is **P1A-01 read-only inventory**, subject to separate owner authorization. Inspect existing API consumers, backend routes, validators and contracts, Flutter API calls and dashboard API calls. Report findings and evidence, including inconsistencies, missing fields and compatibility risks. Leave source, tests, configuration, database files and existing documentation untouched.
2. Ask the owner to confirm the exact output path and draft scope before creating any draft file. If no path is confirmed, report the inventory findings and a recommended destination. Draft creation waits at that point.
3. Within the authorized output location and scope, mark each proposed API contract, DTO, error format and fixture **DRAFT**. Review the draft with producer and consumer owners and record unresolved parameters.
4. **G-04 remains pending** until the owner explicitly reviews and approves the contract. Draft preparation, Codex recommendations, successful reviews, test results and document status confer no approval.
5. Before **P1A-02**, require a separate implementation authorization record. The owner confirms G-04 contract approval, explicit G-08 authorization for P1A-02 only, the exact file and test allowlist, required tests and expected evidence, Phase 2 routes and behaviors to keep inaccessible or protected, and any required fixtures and approved test environment. The paths in the task matrix remain candidates.
6. Implement and review only the authorized P1A-02 scope. Authorization for P1A-01 does not authorize P1A-02. Authorization for P1A-02 does not authorize P1A-03, P1A-04, P1A-05 or any other Phase 1 task.
7. Keep P1A-03 through P1A-05 separately gated by their authentication, database, authorization, provider and audit prerequisites. Separately authorize P1B-01/02 with early G-09 and change-specific G-05. P1A-05 Stage A stays restricted. Review the required P1B-03–06 work separately. P1B-06 consumes A05/B03 interim evidence and supplies the audit and throttling for P1A-05 Stage B. Verify actual prerequisite evidence for P1B-01/02 and P1B-06 before relying on it. Each next task requires its own authorization.

## C. Phase 1A detailed implementation proposal

The [task authorization matrix](PHASE_1A_TASK_AUTHORIZATION_MATRIX.md) is the controlling proposal for exact candidate files, scope exclusions, dependencies, expected changes, tests and evidence for each 1A task. Paths are existing repository paths unless a new path is explicitly left **TO BE CONFIRMED BEFORE IMPLEMENTATION**.

| Task | Proposal and evidence checkpoint |
|---|---|
| P1A-01 | Proposed first task. After separate inventory authorization, report read-only findings and evidence. After the owner confirms a draft destination, prepare the **DRAFT** catalog, DTOs, error formats and fixtures within that scope. G-04 owner approval remains separate. |
| P1A-02 | After explicit G-04 approval and a separate P1A-02-only G-08 record, implement approved request/response schemas and errors within the confirmed allowlist, including alias parity and correlation. Verify invalid input has zero protected side effects. Coordinate authorization acceptance with A04/B03. |
| P1A-03 | Implement citizen registration and real credential proof on the separately approved schema. Verify normalized unique identities, approved salted hashing, correct proof, no ID-only grant and safe legacy-account enrollment. |
| P1A-04 | Implement expiring revocable sessions, current grants and controlled Admin provisioning. Verify expiry/logout/revocation, role changes and no Operator grant escalation. Resource authorization and protected audit remain B03/B06 dependencies. |
| P1A-05 | Implement verified-email recovery behind closed connected activation during Stage A. At Stage B, verify approved mailbox, expiry, single use, revoked sessions, reset throttling, denied and failed outcomes, and redacted audit evidence. |

The current backend auth test suite includes an assertion that an active user ID can obtain a token. That case is a legacy source baseline. The approved credential change requires updating the assertion to require proof and reject ID-only issuance. [Current auth test source](../../backend/tests/auth.test.ts)

## D. Technical decisions for owner review

Current status refers to the cited SRS policy or gate. Recommendations remain proposals. Record a decision and exact scope for each applicable row. The owner response cells are intentionally blank.

| Decision ID | Decision | Current status | Existing approved policy | Unresolved parameter | Recommended option | Alternatives | Consequences | Affected tasks | Blocking status | Owner response |
|---|---|---|---|---|---|---|---|---|---|---|
| G-01 / OD-01 | Scope and baseline | Open particulars. OD-01 approved. | Academic scope defined separately. | Initial task slice, documentation snapshot, allowed fixture claims. | Confirm working-copy hashes and separately authorize P1A-01 read-only inventory. Confirm a draft destination before drafting. | Defer the inventory or defer draft preparation pending the owner's destination decision. | Smaller exposure and clearer review, with more handoff points. | P1A-01–05 | Entry for affected implementation. | |
| G-02 / OD-02 | Credential proof and legacy accounts | Open particulars. Policy approved. | Citizens self-register. Connected login requires proof and secure salted hashes. | Proof method, identity normalization, unique key, hash profile and legacy enrollment. | Use a reviewed password KDF and parameter profile, canonical unique identity and proof-based re-enrollment for legacy accounts. | Approved external credential verifier if consistent with SRS identity and control requirements, or restrict legacy account access until proof is available. | First-party control adds credential lifecycle work. External verification adds provider integration. | P1A-03, P1A-04, P1D-01 | Blocks credential implementation and connected login. | |
| G-02 / OD-02 | Session and current grants | Open particulars. Policy approved. | Expiring/revocable JWT and current backend grants. | Access lifetime, signing/key rotation, revocation/refresh, storage, failure policy. | Short, explicitly approved expiry with server-side revocation and current grant checks. Fail closed when protected authorization cannot be determined. | Reviewed token-version/denylist design providing equivalent invalidation, with approved client storage. | Server checks add state and availability dependencies. Stale or unenforced grants expose protected data. | P1A-04, P1C-01, P1C-04, P1D-01 | Blocks session-dependent server and browser integration. | |
| G-02 / OD-02 | Admin bootstrap and provisioning | Open particulars. Policy approved. | Admin creation controlled. Admin provisions Operator and Responder accounts. | Initial approver, identity proof, activation/invitation, grant issuance and revocation. | Named, audited out-of-band bootstrap and restricted Admin provisioning with explicit default-deny grants. | Owner-managed existing authority identity verified through an approved directory. | Bootstrap trades operational work for protected authority issuance. Directory depends on approved trust and availability. | P1A-04, P1B-03, P1C-03, P1C-04 | Blocks bootstrap and delegated access. | |
| G-02 / OD-02 / OD-14 | Recovery provider and proof | Open particulars. Policies approved. | Verified-email password reset, revoked sessions and protected data. | Provider/sender, mailbox, token expiry, single use, response and logging policy. | Approved sandbox sender and test mailbox, one-time expiring token digest, atomic reset/revocation and generic outward responses. | Owner-approved local capture for preliminary fixtures, followed by named provider evidence. | Sandbox adds external setup. Local capture covers Stage A only. | P1A-05, P1B-06, P1D-01, P1E-01 | Blocks enabled recovery and final acceptance. | |
| G-02 / G-03 / OD-02 / OD-14 | Role, resource, jurisdiction and precise-field rules | Open particulars. Policies approved. | Express protects exact location to owner, assigned responder, scoped Operator and authorized audited Admin. | Grants, team/jurisdiction mapping, allowed fields, evidence and audit access. | Publish an explicit role/action/resource/field matrix including reassignment and deny behavior. Use minimal projections and keep Admin precise access closed through Stage A. | Stricter field projections where policy allows, with support for approved escalation. | Narrow scope reduces exposure. Additional workflows may need separate entitlement handling. | P1A-04, P1B-03, P1B-06, P1C-02, P1C-03, P1C-04, P1D-04 | Blocks protected exposure and final access acceptance. | |
| G-03 / OD-03 / OD-14 | Location quality, privacy and history | Open particulars. Policies approved. | Explicit unavailable state, accurate source, no invented coordinates, confirmed last-known, protected retention and audit. | DTO, accuracy/age bounds, authorized establishing procedure, retention/legal mechanics and historical review. | Treat uncertain legacy values as unknown pending controlled review. Use explicit unavailable and preserve available source, capture time and accuracy. | Approved historical review and evidence-based backfill without automatic relabelling. | Unknown values reduce visible precision. Backfill costs review and carries data risk. | P1A-01, P1B-02, P1B-03, P1B-04, P1D-02, P1D-03 | Blocks dependent DTO, schema and display changes. | |
| G-04 / OD-15 | Shared API and compatibility | Owner approval outstanding. Policy approved. | Express is authoritative and versioned. Receipt requires validated commit evidence. | Namespace, aliases, compatibility, schema validation, status/error mapping, idempotency scope, producer/consumer review. | Versioned fixture contract and staged alias migration, with central scope and receipt validation on each retained route. | Coordinated cutover when backwards compatibility would retain unsafe behavior. | Staged aliases cost test coverage. Cutover needs coordinated client readiness and rollback. | P1A-01, P1A-02, P1B-04, P1B-05, P1C-01, P1D-03, P1E-02 | Drafting requires an owner-confirmed destination. Dependent code waits for explicit G-04 approval and separate G-08 authorization. | |
| G-04 / OD-02 / OD-15 / OD-17 | Browser origins, proxy/CORS and dashboard sessions | Open particulars. Identity and API policies approved. OD-17 open. | Distinct Admin and Rescue Team entry points with genuine authentication. | Deployment boundaries, allowed origins, token or cookie mechanism, CSRF and connectivity checks. | Evaluate a same-origin intermediary for each protected surface, with explicit server-grant enforcement and approved session isolation. | Explicit cross-origin allowlist, credential handling and real preflight/negative checks. | Same-origin adds infrastructure responsibility. Cross-origin increases configuration and browser test burden. | P1A-01, P1A-04, P1C-01, P1C-04, P1E-01 | Blocks browser/session integration. | |
| G-05 / OD-16 | Exact schema, migration and recovery | Package and target outstanding. Policy approved. | Versioned Prisma migration, disposable rehearsal and existing data preservation. | Exact changes, backfill, approved legacy data, ordering, backup and rollback or forward recovery. | Prepare an additive proposal and data checks. Rehearse on empty and approved legacy databases. Review recovery results before authorized application. | Independently reviewed compatible cutover with validated recovery. | Rehearsal requires a disposable target. Unsafe shortcuts risk losing or misclassifying records. | P1B-01, P1B-02, P1A-03, P1A-04, P1A-05, P1B-04, P1B-06 | G-05 blocks physical schema work and later application as applicable. | |
| G-06 / OD-19 / OD-14 / OD-17 | Abuse enforcement and protected audit | Open particulars. OD-19 and OD-14 approved. OD-17 open. | Approved limit maxima, explicit rejection, accepted-key replay and protected audit. | Atomic quota keys/window handling, audit store/access/integrity, redaction, retention, incident review and failure behavior. | Review counter and protected audit designs with fail-closed activation for affected paths and explicit emergency retry/replay. | Separately approved store or managed sink with equivalent behavior and recovery. | Stronger isolation has operational cost. Hidden rejection, lost audit or duplicate receipt creates safety risk. | P1A-05, P1B-03, P1B-04, P1B-06, P1C-01, P1D-03 | Blocks affected activation and Stage B acceptance. | |
| G-07 | Workspace, reviewed paths and tracker | Open | AGENTS.md protects user work and requires progress evidence. | Designated workspace, exact baseline and files, progress location, named reviewers. | Preserve listed worktree content and record exact paths per task. Designate the authoritative tracker through the owner. | Owner-designated isolated workspace with an explicit method to preserve and carry baseline documents. | Current checkout includes unstaged/untracked master documents. A different workspace must retain the same approved baseline. | P1A-01–05, P1B-01–06, P1C-01–04, P1D-01–04, P1E-01–03 | Applies before authorized edits. | |
| G-08 | Explicit implementation start | CLOSED | Scope and authorization are separate decisions. | For P1A-02, record G-04 approval, G-08 scope, exact file/test allowlist, required tests and evidence, protected Phase 2 paths, approved fixtures and environment, approver and date. | Use the blank record in §J for P1A-02 only after the owner confirms each prerequisite. | Defer all implementation pending a completed decision package. | Limits scope drift and preserves review checkpoints. | P1A-01–05, P1B-01–06, P1C-01–04, P1D-01–04, P1E-01–03 | Blocks all implementation. | |
| G-09 / OD-14 / OD-16 / OD-17 | Early target and later integrated harness | Evidence and target outstanding. | Synthetic/approved data, disposable MySQL and approved migration rehearsal. | Test ownership, target/fixtures/access, mailbox, origin, device/browser, evidence and cleanup. | Approve the early DB record before B01/02. Extend it with the P1E-01 manifest and fail-closed target checks. | Approved ephemeral shared test infrastructure with equivalent isolation and cleanup. | Setup effort prevents test writes to shared or live systems. Required missing dependencies block evidence. | P1B-01, P1B-02, P1A-05, P1C-01, P1C-04, P1D-01, P1E-01, P1E-02, P1E-03 | Affected DB work and connected verification wait. | |
| OD-04 | Native/Web durable storage | PROPOSED | Approved delivery evidence boundaries in OD-05 and OD-15. | Storage selection, Web enablement, JSON import, key custody, quotas and retry. | Keep Phase 1 to receipt and bounded retry fixtures. Claim durable local save only with approved storage and demonstrated write/readback. | Defer all local durability claims in Phase 1 or separately approve proof for one supported target without enabling Phase 3 relay. | Narrow scope limits unsafe claims and buys time for device/storage decisions. | P1D-03, P1D-04, P1E-02, P1E-03 | Blocks any unsupported durability claim. Phase 3 selection remains proposed. | |

OD-11, OD-12, OD-13 and OD-18 remain OPEN in the SRS. Their primary community, financial and AI decisions are outside this proposed slice. Exact production service levels under OD-17 also remain open. Approve only the operational particulars a named test slice actually needs. [Owner register](SRS.md#22-project-owner-approval-register) · [Current authorization gate](../analysis/PHASE_1_AUTHORIZATION_GATE.md#current-authorization-gate)

## E. Test environment authorization

All items below are awaiting approval or future authorized evidence. A health response, skipped case or simulated result supplies no runtime acceptance.

### Early G-09 readiness before P1B-01/02

- [ ] Record owner approval, target alias/database identity/version, isolation boundary, responsible database reviewer and approved access reference without secret values.
- [ ] Label synthetic fixtures, including empty and representative legacy/disposable data. Record provenance and explicit permission for any protected fixture. No real personal data by default.
- [ ] Specify least-privilege test credentials, separated connection identities, test-only scope and a check that refuses the wrong target.
- [ ] Record expected row/constraint baselines, preservation safeguards, backup and recovery review, and authorized cleanup of the disposable copy. Apply G-05 to any physical migration package.
- [ ] Record future redacted target/probe and wrong-target refusal evidence. Stop DB-dependent work if G-09, target identity or connectivity is unavailable. No write to a substitute environment.

### Later P1E-01 integrated harness

- [ ] Pin one source revision and test toolchain. Record approved Express URL, both Next.js entry URLs, allowed origins/proxy/CORS behavior, Flutter target and supported browser/device matrix.
- [ ] Provide approved email sandbox/sender and verified test mailbox for A05 and related integration. Record P1E-01 access references and runner config without credentials.
- [ ] Create isolated synthetic role fixtures for citizen owner/other citizen, two responder teams, distinct Operator jurisdictions, scoped Admin and denied/anonymous cases.
- [ ] Extend early G-09 with fixture manifest, isolated downstream sinks, explicit live-suite opt-in, failure/recovery controls and a refusal path for missing or wrong targets.
- [ ] Specify synthetic cleanup by namespace and approved procedure. Store sanitized audit, logs, receipt and database counts. Keep report entries tied to exact command, revision, environment and actual outcome.
- [ ] Use P1E-02 for execution of all 31 mapped requirements and P1E-03 for evidence consolidation and owner exit review.

P1E-01 does not gate creation of the early G-09 environment. The current backend MySQL test can skip an unreachable DB, the Flutter live test can return on failed localhost health, and the dashboard live suite can accept a fallback session or create an assignment. Review and isolate those runners before execution. [Test plan](../testing/TEST_PLAN.md) · [Cases](../testing/TEST_CASES.md) · [Execution report](../testing/TEST_REPORT.md)

## F. Security and privacy authorization

Use this checklist to record the review outcome. The required behaviors below come from approved policies. Implementation choices remain open as listed.

| Review item | Approved behavioral requirement | Particulars for owner review |
|---|---|---|
| [ ] Real authentication and password storage | Require genuine proof for connected mode, use salted password hashes and verified-email recovery. No ID-only token or simulated authority session. OD-02. | Proof and canonical identity, KDF profile, legacy enrollment, verified sender, token lifetime/digest and uniform outward errors. |
| [ ] JWT expiry, revocation and current role | Expiring/revocable tokens and current backend grants. Controlled Admin creation and Admin-provisioned Operator/Responder accounts. OD-02. | Signing/rotation, lifetime, session storage/refresh, revocation and dependency failure. Bootstrap proof, revocation and access change owner. |
| [ ] Backend role and resource enforcement | Express checks role, action, resource and fields. Operators are scoped, citizen records are owner-scoped and responders are team/assignment-scoped. OD-02/14/15. | Exact grant matrix, jurisdiction and team source, authorization and stale-session tests, approved output projection. |
| [ ] Precise-location protection | Only owner, assigned responder, scoped Operator and authorized audited Admin may see allowed precision. Preserve provenance and unavailable location. OD-03/14. | Accuracy/age, view purpose, legacy review, fields and retention procedure. Keep Admin precise access closed in Stage A and verify in Stage B. |
| [ ] Audit and redaction | Protected audit records for access and required outcomes. Omit credentials, tokens and unnecessary precise location. OD-14/19. | Audit store/access/integrity, timestamp and actor/resource fields, retention, failure policy and suspicious activity reviewer. |
| [ ] Rate limits | Five failed logins per 15 minutes, three reset requests per account per hour, and ten emergency reports per user per 10 minutes. Preserve accepted-key replay and visible rejection. OD-19. | Counting keys, boundary timing, concurrency and monitoring. Recovery stays closed until reset throttling and audit pass Stage B. |
| [ ] Idempotency and receipt validation | Verify committed identity and server-generated receipt metadata. Report replay or conflict under the approved contract. Arbitrary HTTP 2xx cannot prove a commit. OD-15/19. | Logical key scope, canonical payload comparison, receipt timestamp/state, duplicate and error encoding, negative fixtures. |
| [ ] Local save and safe retry | Distinguish verified durable write, pending retry, request transmission, committed receipt and later status readback. OD-05/15. | OD-04 remains proposed. Approve the supported storage evidence, or withhold durable-save claims. Failed local persistence during backend failure shows not delivered. A possible commit after response loss stays unconfirmed until same-key reconciliation. |

## G. Phase 1 and Phase 2 boundary

Phase 1 owns only the 31 foundational requirements and bounded fixture work. The approved academic demonstration includes full reporting and Quick SOS and needs Phase 2 evidence. Foundation acceptance supplies the prerequisites in §B.

Keep real rescue dispatch, operational rescue assignments, citizen-to-rescuer direct assignment, actual rescue completion claims, operational review and resolution, responder field updates, Quick SOS, and unapproved assistance workflows closed. Unapproved offline peer transmission and production AI/RL decision-making also remain outside the slice and their assigned phases govern any future work.

Some current route families and mobile entry paths already expose assignment, assistance or Quick SOS behavior at source level. In the Phase 1 environment, isolate synthetic data and identities, deny out-of-scope actions centrally at Express across canonical and alias paths, and gate corresponding UI and mobile controls. A valid Admin role leaves phase restrictions in force. T14 and TC-P1-041 specify direct API and UI denials for anonymous, Citizen, insufficiently privileged and Admin callers. Require zero operational writes, dispatch or downstream delivery. Preserve the difference between a synthetic assignment fixture, recommendation, actual assignment, dispatch and rescue. [Test cases](../testing/TEST_CASES.md#tc-p1-041--phase-2-operational-path-isolation)

## H. Proposed Codex permissions for Phase 1A

Permissions are proposed, task-scoped and await owner selection. Files named in the [task matrix](PHASE_1A_TASK_AUTHORIZATION_MATRIX.md) are candidate paths. A new or unlisted path needs a scope decision before editing.

| Area | Proposed Phase 1A permission |
|---|---|
| Backend source | P1A-01 inspection only after separate owner authorization. For P1A-02, explicit G-04 approval and a separate task-specific G-08 record precede any approved Express edits. |
| Flutter source | Read-only consumer inspection during 1A. Flutter implementation stays in 1D. |
| Admin Dashboard | Read-only consumer/auth inspection during 1A. Dashboard changes stay in 1C. |
| Rescue Team Dashboard | Read-only requirements and contract review during 1A. Entry implementation stays in 1C. |
| Prisma schema | Read-only during 1A. P1B-02 physical changes require separate scope and G-05. |
| Migrations | Read-only during 1A. Separate authorization, approved exact package and target required. |
| API contracts | P1A-01 may draft only at the exact output path confirmed by the owner. With no confirmed path, report inventory findings and a recommended destination. G-04 requires explicit owner approval before contract-dependent implementation. |
| Tests | Only named test paths and approved non-mutating fixture cases or authorized disposable-target suites for the permitted task. New suites/fixtures require exact path approval. Record evidence and real skips. |
| Documentation | Report inventory findings without file edits. Prepare draft and evidence files only at explicitly authorized paths. SRS and historical records are read-only. |
| Environment files and configuration | Prohibited unless separately approved. Any needed change to existing configuration loading is outside the default allowlist. |
| Dependencies, manifests and lockfiles | Prohibited unless separately approved. |
| Phase 2 functionality | Operational activation prohibited. Read-only inventory and approved synthetic denial/fixture verification only. |
| Git and deployment | No implied branch, stage, commit, push, migration target application or deployment permission. Follow explicit owner and repository instructions. |

## I. Phase 1A checkpoints and stop conditions

| Task | Measurable review checkpoint |
|---|---|
| P1A-01 | Record authorized inventory findings first. After destination approval, prepare the versioned draft catalog and fixtures. G-04 records the owner's explicit approval of the version, scope and compatibility plan before separate P1A-02 authorization. |
| P1A-02 | Approved schema/error fixtures pass, including invalid payload, parser limit, dependency failure, no protected side effect and canonical/alias parity. Verify authorization parity after the associated enforcement is in place. |
| P1A-03 | Valid proof and normalized citizen lifecycle pass against approved schema. Concurrent duplicate identity produces one account. ID-only, invalid, inactive or role-escalation attempts produce zero usable session. |
| P1A-04 | Expiry, logout, revocation and changed grants take effect. Controlled Admin bootstrap and provisioning pass. Operator/Citizen grant changes and untrusted role claims are denied. |
| P1A-05 | Stage A retains closed activation with synthetic validation and denied-path evidence. Stage B proves verified mailbox, single-use, expiry, prior-session invalidation, failed/denied outcomes, reset quota and privacy-safe audit. Passing both stages is required for final acceptance. |

**Stop and escalate to the owner before affected work** if a necessary decision or API contract is unresolved, an unauthorized migration or change to existing data is needed, a file falls outside the reviewed allowlist, auth behavior is ambiguous, privacy or security controls cannot be met, the target environment or evidence is unavailable, a later operational path would open, a requirement contradicts the SRS, or a failing test requires a fix beyond the authorized slice. Record the specific task, dependency, failure or risk and approval needed. Required skips remain unverified.

**Owner checkpoint.** Review the first authorized 1A slice before any 1B work. The plan allows the owner to separately authorize B01/02 prerequisites before A03–05 and the relevant B03–06 dependency after interim Stage A. At final 1A review, inspect redacted test output, fixtures, scope/diffs, accepted contracts, gate records, regression results and unresolved defects. Ask for a separate decision on any further 1B scope. No automatic continuation.

**Residual risks after 1A.** SDK/browser and Flutter session integration, complete scoped data access, migration/recovery proof, reporting receipts, quotas/audit, second dashboard and cross-client end-to-end evidence are still phase deliverables. Mere completion of a bounded auth slice leaves legacy route activation, migration compatibility and demo assumptions subject to later verification. An academic or connected deployment requires its own acceptance. [Readiness review](../analysis/PHASE_1_READINESS_REVIEW.md) · [Checklist](../analysis/PHASE_1_IMPLEMENTATION_CHECKLIST.md) · [Backlog](../analysis/PHASE_IMPLEMENTATION_BACKLOG.md)

## J. Owner authorization form

Fill in the record only after reviewing the relevant work package. An owner signature authorizes only the explicitly named scope and applicable gates. Blank cells carry no disposition.

| Owner record | Response |
|---|---|
| Approver or delegated authority | |
| Date | |
| Confirm branch, commit, working-copy identifiers and workspace | |
| Confirm protected staged, unstaged and untracked items and preservation method | |
| G-01 approved Phase 1A scope | |
| Separate owner authorization for P1A-01 read-only inventory | |
| Owner-confirmed P1A-01 draft scope and exact output path | |
| G-07 designated progress tracker and baseline record | |
| Exact P1A-02 permitted file and test allowlist | |
| P1A-02 required tests, expected evidence, and Phase 2 routes and behaviors to keep inaccessible or protected | |
| Reviewed technical decision records and exceptions | |
| G-04 contract version and producer/consumer approval record | |
| G-05 exact migration proposal or separate prerequisite authorization, if applicable | |
| G-06 approved audit and abuse particulars, if applicable | |
| G-09 authorized targets, role and data fixtures, mailbox and evidence handling | |
| Approval of test strategy and Phase 1A acceptance criteria | |
| Review checkpoints, stop conditions and residual-risk disposition | |
| **Separate G-08 implementation authorization record for P1A-02 only** | |
| Signature or attributable approval reference | |

## K. Final recommendation

**CONDITIONALLY READY FOR OWNER AUTHORIZATION.** The working SRS, scope, traceability and acceptance design support owner review of P1A-01 read-only inventory as the proposed first task. Authorize that inventory separately and confirm a destination before drafting. Keep P1A-02 on hold until explicit G-04 approval and its separate G-08 record, including the exact allowlist and test scope. Full Phase 1A acceptance awaits separately authorized database and audit dependencies. **G-08 remains CLOSED.**

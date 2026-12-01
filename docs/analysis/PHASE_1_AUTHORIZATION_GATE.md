# Phase 1 Implementation Authorization Gate — ResQ-Safe 360

**Current working baseline** — [SRS revision 1.2, 30 November 2026](../project-overview/SRS.md). Section 22 owns decision IDs, titles, statuses and approval evidence. Section 22.1 maps historical IDs. The register records 17 APPROVED policies, five OPEN decisions (OD-11/12/13/17/18), and one PROPOSED decision (OD-04). Approval covers the stated policy. Open technical parameters and change-specific approvals remain tracked separately. The SRS remains proposed and Phase 1 implementation authorization is closed.

**Authority** — Apply the SRS, its §22 decisions, AGENTS.md, current architecture, implementation plan, readiness audit, and then the supporting analysis and historical material, in that order.

## Current authorization gate

**CLOSED · explicit owner authorization outstanding.** The inspected workspace is `feature/phase-1` at `02b9c8078bd4158069853a72d8a94681c8eb93a0`. This establishes an inspected source baseline. The owner still records the authorized workspace and task scope. Existing SRS and architecture changes and the untracked audit and plan must be protected.

Phase 1 owns the 31 primary requirements assigned in SRS §§15.2 and 16.1. It covers identity, backend role/resource and field checks, API and database reliability, truthful receipts and errors, and client foundations. The target has a Flutter citizen app and exactly two Next.js dashboards. Admin and restricted Operators use the Admin Dashboard. Admin-provisioned responders use the separate Rescue Team Dashboard with assigned-case and team scope. Express enforces role, function, jurisdiction and resource boundaries independently of UI controls.

A Phase 1 standard-report fixture can exercise bounded create/read, committed receipt, retry and own-status readback. Full incident intake, Quick SOS, operational review and dispatch, responder progress/field updates, and final resolution remain Phase 2. AI, compensation, analytics and other later dashboard domains keep their assigned phase. Phase 1 covers the shared session, authorization, audit and API entry boundaries they will use.

Phase 1 foundation acceptance requires executed evidence against its 31 requirements. OD-01 separately approves the academic demonstration scope in SRS §24, which includes Flutter registration/login, standard reporting and Quick SOS, GPS/manual selection and My Reports/status, Admin Dashboard authority login, list/filter/detail/status updates, and MySQL persistence. Complete demonstration acceptance needs later-phase evidence where applicable, including Quick SOS. Release and deployment decisions remain separate.

| Gate | Required record before proceeding | Status |
|---|---|---|
| G-01 · Working baseline and scope | Record use of SRS 1.2, 31 primary IDs and authorized P1A–P1E task slice. Separate Phase 1, OD-01 academic scope and any usable release. | Reconciled for planning. Owner scope and start record outstanding. |
| G-02 · Identity and access | Apply OD-02 and OD-14. Record credentials, hash/token parameters, verified email, controlled Admin bootstrap, responder/Operator provisioning, exact team/jurisdiction and field grants, and revocation. | Technical particulars open. |
| G-03 · Location and privacy | Apply OD-03/14. Define the exact `LOCATION_UNAVAILABLE`/GPS/manual/confirmed-last-known DTOs, accurate metadata, allowed fields, retention/audit handling and safe historical review. | Technical particulars open. |
| G-04 · API and browser boundary | Apply OD-15. P1A-01 prepares a **DRAFT** catalog and fixtures for technical review and an unresolved-parameter list. The owner records the approved version, producer/consumer agreement and disposition for DTOs, compatibility, filters/status/receipt/retry and both dashboards’ browser boundary. Contract-dependent implementation waits for G-04 and explicit G-08. | Concrete contract and compatibility approval outstanding. |
| G-05 · Migration change gate | Apply OD-16. Before schema or migration edits, review the exact proposed Prisma change, data-preserving backfill, ordering, backup, and rollback or forward-recovery plan. Rehearse the reviewed package on disposable MySQL and review its integrity and recovery results before application to an authorized target. | Package and target outstanding. |
| G-06 · Abuse and audit gate | Apply OD-19 and OD-14. Confirm five failed logins/15 minutes, three reset requests/account/hour and ten new reports/user/10 minutes. Record enforcement keys, correlation/redaction, replay handling, suspicious activity review and protective audit controls. A05/B03 Stage A stays closed for connected recovery and Admin precise coordinates. B06 consumes interim evidence and supplies audit/throttling for Stage B acceptance. Require T15 before connected activation. OD-17 covers unresolved operations particulars. | Technical particulars and tests outstanding. |
| G-07 · Workspace protection | Capture the current branch/SHA, exact working-copy documentation, proposed workspace, dirty/staged/untracked inventory, owner-designated progress location and changes allowed. Preserve existing changes and earlier baseline records separately. Use read-only evidence until authorization. Any Git operation follows separate user instructions. | Workspace and tracker designation outstanding. |
| G-08 · Explicit start | Owner records exact task slice, base SHA, workspace, completed prerequisites, approved decisions, approver and date. Independent design and documentation provide no start authority. | CLOSED. |
| G-09 · Verification environment | Before P1B-01/02, record owner-approved disposable isolated MySQL target, authorized access reference, synthetic or approved legacy fixtures and preservation safeguards. Require redacted future probe/target evidence and stop DB-dependent work when unavailable. P1E-01 later builds the integrated harness for P1E-02/03 with mailbox, browser/device targets, fixture manifest and runner checks. Required skips, wrong targets or fallbacks leave verification unsatisfied. | Evidence and target designation outstanding. |

G-01–04, G-07 and G-08 govern policy-dependent implementation. Read-only inventory and separately authorized draft documentation may precede approval. Unresolved contract behavior stays blocked. G-05 governs physical migration work, G-06 abuse and audit work, and G-09 connected verification. In the [plan](../project-overview/PHASE_1_IMPLEMENTATION_PLAN.md) dependency order, the P1B-01/02 prerequisite slice may precede schema-dependent P1A tasks only when explicitly authorized. Identify an owner-approved target and safe fixtures before any live test. Phase 1 exit uses §15.2 acceptance evidence and §16.1 criteria. P1E-02 executes all 31 rows of the plan’s matrix. P1E-03 consolidates and reviews evidence for all 31. Before connected fixture verification require isolated synthetic identities/data, server-side denial of out-of-scope operational routes and aliases, and direct API and UI results from T14. Admin access alone confers no later-phase permission.

### Future authorization record

> I authorize Phase 1 tasks [IDs and scope] in [workspace and branch] based on [SHA], using SRS revision 1.2 as the working baseline. The existing worktree changes are protected by [method]. Reviewed gate records and their exceptions are [references]. The approved test environment and designated tracker are [references]. This authorization covers [scope], with separate authorization for any applicable schema application or release. Approver and date [record].

No authorization has been recorded in this reconciliation. The [historical approval request](OWNER_DECISION_APPROVAL_DOCUMENT.md) remains evidence of earlier proposed options. Current policy decisions come from SRS §22.

## Historical record

The previous authorization gate was written against an earlier baseline and a documentation-only checkout. SRS revision 1.2 and the current sections above supersede the snapshot for requirements, status and execution. The original date, branch context, findings, counts, task IDs and decision statements below describe that earlier record.

<details>
<summary>Earlier baseline and original evidence</summary>

**Prepared:** 30 November 2026. **Gate status: CLOSED / PENDING OWNER AUTHORIZATION.** This file does not approve any OD, branch action, source edit, migration, test result or release. It translates the proposed SRS and [Owner Decision Approval Document](OWNER_DECISION_APPROVAL_DOCUMENT.md) into conditions for a later explicit project-owner instruction. The current SRS is a proposed baseline and all seven decisions covered by the approval document remain pending.

## 1. What may proceed now, and what must wait

**May proceed without policy approval or a branch operation:** read-only inspection of local refs and source; consumer inventory; gap/contract comparison; threat modeling; drafting options, synthetic fixtures, test cases and migration proposals; review of existing API/database/security documentation. These activities may update only documentation when separately requested. They do not imply a feature is implemented or that a test passed.

**Must wait:** application-code edits, an implementation branch/worktree, schema or migration edits, API contract changes, authentication/session/access policy implementation, location DTO/dispatch rules, quantitative rate/telemetry settings, any merge/rebase/cherry-pick/commit/push, and all emergency-release claims. The current request expressly authorizes only the two new documentation files. A later owner instruction must authorize the implementation step and branch action; OD approval alone is not a Git operation. Once explicitly authorized, implementation may proceed in bounded increments under approved decisions without asking again for each routine reversible edit.

## 2. Owner decision and authorization sequence

| Gate | Condition to record | What it unlocks | Status now |
|---|---|---|---|
| **G-01 — Requirements/scope** | Project owner records SRS baseline disposition and **OD-01** included/deferred capability list, user-facing claims and connected-only target. | Defines the Phase 1/2 product boundary and required demo/unavailable labels. | PENDING |
| **G-02 — Identity/access** | **OD-02** selects verified credential/identity proof, recovery, current session/revocation, role/resource/jurisdiction matrix and responder client; **Phase 1 location portion of OD-14** defines precise-location purpose, notice, authorized readers and retention/audit. | Identity, server authorization, client session and field filtering design. | PENDING |
| **G-03 — Location integrity** | **OD-03** states no-current-GPS acceptance, explicit unavailable/source/time/accuracy representation, map/assignment/dispatch gate and historical review. | Location DTO and validation design; no default coordinate. | PENDING |
| **G-04 — Shared contract** | **OD-15** assigns contract owner(s), client/API version/aliases, role/status/error/receipt/idempotency mapping, affected consumers and compatibility tests. | Phase 1 producer/consumer implementation after G-01–03. | PENDING |
| **G-05 — Database change-specific** | **OD-16** policy plus exact reviewed Prisma/schema/migration package, data assessment, forward/backfill/deployment/rollback and backup plan **before any schema or migration edit**. | Only the specifically reviewed physical change. Design may precede approval; blanket permission is insufficient. | PENDING |
| **G-06 — Security/operational thresholds** | Phase 1 **OD-17** subset records SOS-aware abuse limits/failure semantics, privacy-safe correlation, telemetry retention and alert owner before thresholds/configuration are set. Full OD-17 remains open for deployment. | Rate/telemetry policy-specific implementation and acceptance. | PENDING |
| **G-07 — Git and source baseline** | Owner explicitly authorizes new isolated implementation branch/worktree and names approved base SHA; current `feature/documentation` work is preserved. Reconciliation plan for newer backend/mobile source is reviewed. | Source changes in a clean, attributable Phase 1 baseline. | PENDING |
| **G-08 — Explicit start instruction** | Owner authorizes **Phase 1 application implementation** after G-01–04 and G-07; G-05/06 remain mandatory before their specific changes. | Bounded Phase 1 code work, not automatic merge or release. | PENDING |

**Minimum to start policy-dependent Phase 1 code:** G-01–04, G-07 and G-08. G-05 must be met before any Prisma/schema/migration edit; G-06 before setting abuse/telemetry thresholds. The full OD-14 and OD-17 decisions, and OD-04–13/18, are not silently approved by their Phase 1 subsets. OD-06/11 become necessary before Phase 2 SOS and independent-review behavior, respectively. A conditional/disabled feature remains unavailable until its own phase and owner gate.

### Exact future implementation authorization statement

“After reviewing the completed OD records [references], I authorize Codex to create/use an isolated Phase 1 implementation branch or worktree from [base ref and SHA], preserving `feature/documentation` and all existing changes. Authorized Phase 1 scope is [specific tasks/requirements]. Schema edits require the separately approved OD-16 package [reference], and abuse/telemetry thresholds require the approved OD-17 subset [reference]. Commits, pushes and merges require the repository’s separate approvals. Approver/delegation: [name]; date: [date]; residual risk and constraints: [text].”

**This statement is an unexecuted template. No signature or authorization is recorded.**

## 3. Isolated baseline and branch safety

**Proposed option, not an instruction to execute:** create `feature/phase1-foundation` in a separate worktree from `origin/feature/dashboard` at `46d7cb7c8550cd2658a778771cc6086b2782e6a1`. That branch is the only inspected snapshot containing backend, mobile and dashboard source together, so it reduces initial path assembly. It does **not** establish compatibility or operational readiness. `origin/feature/backend` at `809cb67467e4c52a555cd888ecec0dd77cad986e` differs in four routing source files and `backend/tests/routing.test.ts`; `origin/feature/mobile-app` at `edf3d49e24a1fe811ded6373ab8e1870dc9e4c4a` differs in 31 mobile paths, including location/UI work and a generated build-report artifact. `origin/feature/routing-rl` is separate and belongs to a later gated integration.

**Benefits:** preserves the documentation checkout and its existing changes; gives Phase 1 a reproducible three-component base; allows reviewed file/commit-level reconciliation, small PRs and contract tests. **Risks:** dashboard’s bundled backend/mobile source is older in places; naive whole-branch merge can lose backend routing tests/fixes, overwrite Flutter UI or import generated output; no single branch has passed cross-module tests. **Controls:** record current status and all four source SHAs again at implementation time; compare and select intentional changes per file, preserve tests and source history, review every compatibility/API/schema effect, and run integration tests before a merge proposal. Do not use this document to create, switch, merge, rebase, reset, discard, commit or push. AGENTS.md requires permission for branch switching and approval for commits/pushes/merges; the current task also prohibits branch creation.

Current checkout at review: `feature/documentation`, ahead of remote by one commit; pre-existing `README.md` modification and untracked `.gitignore`, `AGENTS.md`, and `docs/analysis/`. These are not integration scratch files and must not be overwritten. Existing code worth preserving includes Express/Zod/Prisma layering and transactional incident history/idempotency, Flutter report/location and API abstractions, Next.js UI/API parsing, and FastAPI A* as a synthetic algorithm fixture. Preserve mock adapters for labeled tests, never as proof of operational data.

## 4. Phase 1 implementation conditions and required evidence

| Workstream | Before its source edit | Phase 1 acceptance condition | Required **future** test/review evidence |
|---|---|---|---|
| Authentication/session | G-02/G-04/G-07/G-08; G-05 if User/session schema changes. | A valid approved proof is required to issue a session; guessed user ID, inactive/revoked account or stale role cannot access protected operations. Recovery is policy-bound. | Positive/negative auth tests, revoked-role/session tests, client login integration and exact environment/commit record. |
| Server authorization/privacy | G-02/G-03/G-04/G-07/G-08. | Role, resource and jurisdiction checks enforced on server; public/other-user responses omit protected precise location, description and photo/evidence fields except as specifically approved. | Cross-user/team/jurisdiction denial tests, field-level response snapshots and sensitive-access audit checks. |
| Location integrity foundation | G-03/G-04/G-07/G-08; G-05 before physical change. | No fallback coordinate in the approved DTO/validator/schema; unavailable, GPS, last-known, manual and unknown values preserve actual provenance/time/accuracy. Historical records are reviewed, not automatically relabeled. | Missing/partial/current/last-known/manual input tests, serialization/readback fixtures and approved migration rehearsal. Full mobile SOS/map/dispatch behavior is Phase 2. |
| Shared API and frontend/backend contract | G-01–04/G-07/G-08. | Owned typed request/response/error/status/receipt contracts and alias/version rules cover every enabled Phase 1 consumer. Dashboard filters/roles, mobile reports and backend agree; later route/assistance mismatches are explicitly disabled or planned. | Backend–Flutter–dashboard producer/consumer tests; malformed 2xx, 400/401/403/409/429/503, timeout and no-false-ACK cases. |
| Database safety | G-05 before any schema/migration edit. | Specific additive change preserves records and relationships; forward/backfill/rollback and old/new-client sequence are approved and rehearsed on synthetic/disposable MySQL data. | Reviewed schema/SQL diff, row-count/integrity checks, rollback/restore record and migration command/environment. No live DB outcome inferred. |
| Abuse controls and telemetry | G-06 before thresholds/configuration; G-02/04/07/08 for protected traffic. | SOS-aware limits show failure rather than silently suppressing traffic; correlation is bounded/validated, logs and metrics omit secrets and sensitive payloads, alert ownership defined. | Rate/oversize/abuse negative tests, failure injection, redaction review and measured workload record after threshold approval. |
| Dashboard/mobile state presentation | G-01/02/04/G-07/G-08. | Live, demo, local-only, pending, failed and unavailable states are distinguishable; a mock login, weather alert, point balance or route cannot appear operational. | UI/component and network-failure tests with visible mode labels; accessibility review. |
| Data-integrity pagination | G-04/G-07/G-08; owner approval if cursor contract changes. | Incident, assistance, closure and assignment lists return every row once across pages, with deterministic tie order. | Reproducing test for current overflow-cursor skip, then passing multi-page/tie tests on selected revision. |
| Integrated foundation | All applicable gates above. | One reproducible revision has compatible backend/mobile/dashboard foundations and scoped central data via backend APIs; errors do not become success. | Build, unit, contract, integration and negative security test records in `docs/testing/TEST_REPORT.md`, with commit, commands, environment, actual result and failures. No test is claimed by this document. |

**Phase 1 exit is separate from start authorization.** It requires approved contracts and access policy, completed source changes, executed and recorded tests, a reviewed migration result if applicable, disposition of Phase 1 defects, and an owner-reviewed residual-risk record. It is not an emergency-service or deployment release. Full SOS/dispatch safety is Phase 2; durable offline and Bluetooth are Phase 3; approved alerts/real-road routing are Phase 4; AI, rewards and sensitive services follow their separate gates. Phase 8 requires an integrated deployment, backup/restore, security and owner release decision.

## 5. Authorization record — intentionally blank

| Field | Value |
|---|---|
| Required Group A owner decisions | PENDING |
| OD-16 specific schema/migration package, if needed | PENDING |
| OD-17 Phase 1 threshold/telemetry subset, if needed | PENDING |
| Isolated base ref and SHA confirmed by owner | PENDING |
| New branch/worktree creation permission | PENDING |
| Phase 1 source modification authorization | PENDING |
| Auth/access/location/API approval artifacts | PENDING |
| Approver/delegation and date | PENDING |
| Phase 1 test execution and exit review | NOT RUN / PENDING |
| Operational release approval | PENDING; outside Phase 1 gate |

**Current result: gate closed.** This document cannot convert a recommendation, checklist or SRS proposal into approval.

</details>

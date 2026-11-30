# Phase 1 Implementation Authorization Gate — ResQ-Safe 360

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

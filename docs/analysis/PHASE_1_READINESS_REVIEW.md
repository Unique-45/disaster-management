# Phase 1 Readiness Review — ResQ-Safe 360

**Current working baseline** — [SRS revision 1.2, 30 November 2026](../project-overview/SRS.md). Section 22 owns decision IDs, titles, statuses and approval evidence. Section 22.1 maps historical IDs. The register records 17 APPROVED policies, five OPEN decisions (OD-11/12/13/17/18), and one PROPOSED decision (OD-04). Approval covers the stated policy. Open technical parameters and change-specific approvals remain tracked separately. The SRS remains proposed and Phase 1 implementation authorization is closed.

**Authority** — Apply the SRS, its §22 decisions, AGENTS.md, current architecture, implementation plan, readiness audit, and then the supporting analysis and historical material, in that order.

## Current readiness assessment

**Phase 1 remains blocked for implementation and exit.** The inspected source is assembled at `feature/phase-1` / `02b9c8078bd4158069853a72d8a94681c8eb93a0`. The older review used divergent feature snapshots and a documentation-only checkout. The [current readiness audit](../project-overview/PHASE_1_READINESS_AUDIT.md) records the limited source rechecks and the original evidence. The [implementation plan](../project-overview/PHASE_1_IMPLEMENTATION_PLAN.md) owns all 22 planned implementation tasks and their evidence criteria.

Phase 1 owns the 31 primary requirements assigned in SRS §§15.2 and 16.1. It covers identity, backend role/resource and field checks, API and database reliability, truthful receipts and errors, and client foundations. The target has a Flutter citizen app and exactly two Next.js dashboards. Admin and restricted Operators use the Admin Dashboard. Admin-provisioned responders use the separate Rescue Team Dashboard with assigned-case and team scope. Express enforces role, function, jurisdiction and resource boundaries independently of UI controls.

A Phase 1 standard-report fixture can exercise bounded create/read, committed receipt, retry and own-status readback. Full incident intake, Quick SOS, operational review and dispatch, responder progress/field updates, and final resolution remain Phase 2. AI, compensation, analytics and other later dashboard domains keep their assigned phase. Phase 1 covers the shared session, authorization, audit and API entry boundaries they will use.

Phase 1 foundation acceptance requires executed evidence against its 31 requirements. OD-01 separately approves the academic demonstration scope in SRS §24, which includes Flutter registration/login, standard reporting and Quick SOS, GPS/manual selection and My Reports/status, Admin Dashboard authority login, list/filter/detail/status updates, and MySQL persistence. Complete demonstration acceptance needs later-phase evidence where applicable, including Quick SOS. Release and deployment decisions remain separate.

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

OD-06 (Quick SOS interaction), OD-20 (Incident verification, lifecycle and final resolution) and OD-23 (Nearby SOS audience and alert privacy) are APPROVED policies for Phase 2 workflows. Their implementation and remaining particulars stay with that phase.

| Review checkpoint | Current disposition |
|---|---|
| Source baseline and entry | Branch and SHA verified, with tracked application paths matching HEAD. Protect documentation changes. Root progress tracker absent. [Gate](PHASE_1_AUTHORIZATION_GATE.md) stays closed. |
| Reuse | Express routing and validator/controller separation, Prisma transactions and initial migration, Flutter repositories and screens, and existing Next.js incident views are source-evidenced reuse candidates. |
| Critical corrections | Genuine credentials and current grants, explicit location provenance, validated committed receipt and idempotency, and scoped, auditable dashboard reads. Use the [current blocker register](CRITICAL_BLOCKERS.md) for work and acceptance evidence. |
| Readiness after implementation | Require recorded scope, reviewed contracts, migration disposition, both protected web foundations, Flutter prerequisite evidence, real runtime tests and review of unresolved defects. Source classifications alone cannot satisfy exit. |
| Connected demonstration | Separate review. Phase 2 features, including Quick SOS and full operational status workflows, are prerequisites for the complete §24 demonstration. |

## Historical record

The review below records the former 195-requirement and 23-primary-requirement snapshot. It is historical. SRS revision 1.2 and the current sections above supersede the snapshot for requirements, status and execution. The original date, branch context, findings, counts, task IDs and decision statements below describe that earlier record.

<details>
<summary>Earlier baseline and original evidence</summary>

**Review date:** 30 November 2026
**Decision status:** Architecture recommendation for project-owner review; no approval or implementation is recorded.
**Verdict:** **Not ready for policy-dependent Phase 1 implementation or Phase 1 exit.** Read-only preparation and design can continue. The owner must approve the bounded Phase 1 scope and the identity, location, access/privacy, and shared-contract decisions before those dependent changes are coded. A safe integration worktree and source baseline must also be selected. The code defects are *work to resolve during Phase 1 or later*, not conditions that could all be fixed before Phase 1 starts.

## 1. Review basis and evidence boundary

The six requested documents were read: `docs/project-overview/SRS.md`, `docs/analysis/SRS_CODE_GAP_ANALYSIS.md`, `docs/analysis/CRITICAL_BLOCKERS.md`, `docs/analysis/PHASE_IMPLEMENTATION_BACKLOG.md`, `docs/DOCUMENTATION_CORRECTION_REPORT.md`, and `docs/DOCUMENTATION_INVENTORY.md`. The SRS remains a **proposed working baseline** with OD-01–18 open. Its 195 Section 3–4 requirement statements match the 195 rows in the source analysis exactly. Documentation ownership is already settled: the SRS owns proposed requirements; `docs/technical/API_DOCUMENTATION.md`, `DATABASE_DOCUMENTATION.md`, and `SECURITY.md` own dated source findings, not approved target contracts. Planned test cases and an empty execution template are not passing evidence.

Before this review, the checkout was `feature/documentation` (ahead of its remote by one commit), with pre-existing ` M README.md`, `?? .gitignore`, `?? AGENTS.md`, and `?? docs/analysis/`. Those files and all pre-existing analysis reports were preserved. Current HEAD has **zero** application `.ts/.tsx/.dart/.py/.prisma` files under the module directories. The evidence refs still resolve to the commits recorded in the gap report:

| Alias used below | Read-only branch-qualified source | Commit |
|---|---|---|
| `B` | `origin/feature/backend:backend/` | `809cb67467e4c52a555cd888ecec0dd77cad986e` |
| `M` | `origin/feature/mobile-app:mobile-app/` | `edf3d49e24a1fe811ded6373ab8e1870dc9e4c4a` |
| `D` | `origin/feature/dashboard:dashboard/` | `46d7cb7c8550cd2658a778771cc6086b2782e6a1` |
| `R` | `origin/feature/routing-rl:routing/` | `188463866b4bea77da2e218d10a19df2a4c3e451` |

`B:src/...` means `origin/feature/backend:backend/src/...`, and similarly for the other aliases. Source inspection confirms declarations/logic at those revisions, **not** runtime impact, a live database state, a passed test or an integrated product. No source code, configuration, migration, API contract, SRS or existing report was changed; no tests or services were run.

## 2. Eleven-blocker verification and phase placement

Category tags overlap: **S** security/privacy, **D** data integrity, **I** integration, **O** operational safety. “Before Phase 1” means a decision or containment policy must be recorded before dependent implementation. “Phase 1 fix” means correction is a Phase 1 work item and must pass its exit gate. Later-phase items must be disabled or clearly labeled in any earlier build.

| Blocker | Category; verdict against source | Exact inspected evidence | Phase placement and dependency |
|---|---|---|---|
| **CB-01 Location** | **D/O; confirmed source contradiction.** Missing coordinates are replaced; downstream eligibility is not enforced. | `M:lib/data/remote/remote_emergency_repository.dart:157–168,281–306,361–381` uses `28.6139,77.2090` on submit and `0,0` on missing readback; `B:src/validators/incident.validator.ts:16–21` and `B:prisma/schema.prisma:137–138` require both coordinates; `B:src/services/rescueAssignment.service.ts:80–145` checks incident/team, not location quality. | **Before Phase 1:** OD-03 location/dispatch policy and OD-15/16 DTO/migration boundaries. **Phase 1:** approve representation and migration plan. **Phase 2:** correct submission, readback, map and assignment behavior; Phase 4 routing consumes that policy. No automatic historical-coordinate relabeling. |
| **CB-02 Identity/access** | **S/O; confirmed.** Active user ID alone can obtain role-bearing JWT; resource scope is incomplete. | `B:src/validators/auth.validator.ts:3–6` accepts userId; `B:src/controllers/auth.controller.ts:26–44` looks up active user and signs token; `B:src/middleware/authenticate.ts:38–39,69–91` trusts token role and checks role list only; `D:src/lib/api.ts:477–510` uses fixed IDs and simulated fallback; `B:src/services/incident.service.ts:392–419` returns description/coordinates/photoReference on optional-auth reads; `B:src/services/rescueAssignment.service.ts:250–286` blocks citizens but does not check assigned team/jurisdiction. | **Before Phase 1:** OD-02 and minimum OD-14 data-access policy. **Phase 1 fix and exit gate:** credential proof, session lifecycle, server-side field/resource/jurisdiction access, demo isolation and negative tests. Phase 2 adds workflow-specific actor checks. |
| **CB-03 Contract mismatches** | **I/S/O; confirmed producer–consumer incompatibility.** | `M:lib/data/remote/remote_route_repository.dart:22–51` sends `origin`/extra fields and parses `route`/`distance`/`duration`; `B:src/validators/routing.validator.ts:12–17` strictly requires `start`; `B:src/integrations/routing/httpRoutingClient.ts:67–90` and `R:app.py:143–166` return `coordinates`/`distanceMeters`/`estimatedDurationSeconds`. `M:lib/data/remote/remote_assistance_repository.dart:37–47` sends `offerType`/extras while `B:src/validators/assistance.validator.ts:4–15` requires `assistanceType`; `D:src/lib/api.ts:129–139` sends `type`/`severity`, while `B:src/validators/incident.validator.ts:48–56` accepts `incidentType` and no severity filter. | **Before Phase 1:** OD-15 contract owner, version/alias strategy and consumer set. **Phase 1:** catalog and test core identity/report/status/error contracts; keep route/assistance incompatibility visible. **Phases 4/6:** repair their feature-specific clients before enabling them. Dashboard filters belong to Phase 1/2 client shell gate. |
| **CB-04 Offline/receipt** | **D/I/O; confirmed unsafe source behavior.** Durability and acknowledgement are overstated. | `M:lib/data/local/local_report_store.dart:39–105` uses native JSON, system-temp fallback, Web memory and swallowed errors; `M:lib/data/remote/remote_emergency_repository.dart:180–200` substitutes local ID/time if 2xx data is incomplete yet marks `serverAcknowledged`; `M:lib/features/home/home_controller.dart:64–73,198–204` relies on simulated connectivity and promises later sync; `B:src/services/sync.service.ts` has a separate batch API not called by this mobile flow. | **Before Phase 1:** OD-15 receipt vocabulary; OD-01 must exclude unverified offline claims from the connected MVP. **Phase 1:** define ACK/error contract and reject false success in contract fixtures. **Phase 2:** correct online SOS/report receipt display. **Phase 3:** OD-04 durable storage, restart/retry/conflict/attachment implementation. |
| **CB-05 Bluetooth** | **I/O/S; mock-only in inspected refs.** No real transport claim is supportable. | `M:lib/services/bluetooth_gateway.dart:81–145` emits a simulated peer and returns `isSent:true` after a timer; no production gateway wiring was found in `M:lib/main.dart`. `origin/feature/bluetooth-offline` contains only README. | **Before Phase 1:** OD-01 disables operational peer claims in early scope. **Phase 3:** OD-05 protocol/device/trust decision, real implementation and real-device evidence. Not a Phase 1 code dependency. |
| **CB-06 Routing/intelligence** | **O/I; confirmed synthetic/mock limitation and false fallback.** A* is not RL. | `R:graph.py:50–113` builds ten synthetic New Delhi nodes; `R:astar.py:38–...` implements A*; `B:src/services/routing.service.ts` only loads specified closure IDs; `M:lib/data/remote/remote_route_repository.dart:78–99` returns `routeFound` straight line with fixed 1500 m/600 s after any exception; `B:src/services/weather.service.ts:29–35` defaults to `MockWeatherProvider`. | **Before Phase 1:** OD-01 excludes operational routing/official-alert claims. **Phase 1:** route error/status shape is in consumer catalog only. **Phase 4:** OD-07/08 approved sources, graph, hard constraints and route/no-route behavior. OD-09 governs separate Phase 5 RL; no live routing/RL approval inferred. |
| **CB-07 Verification/outcome** | **D/O/S; confirmed lifecycle gap.** A source status is not independent review. | `B:src/services/incident.service.ts:228–270` sets `verificationStatus=VERIFIED` on `VERIFIED` incident status and permits responder `RESOLVED`; `B:src/services/rescueAssignment.service.ts:250–286` sets `COMPLETED` without reviewer; `B:src/services/assistance.service.ts:178–216` lets incident reporter/coordinator mark an offer `COMPLETED` with no independent outcome record. | **Phase 1:** define distinct status meanings and actor boundary under OD-15; do not build the full review workflow yet. **Phase 2:** approve applicable OD-11 verification/assignment authority and implement independent outcome before MVP claim. **Phase 6:** contribution/reward/appeal review under OD-11/12. |
| **CB-08 Schema gaps** | **D/S; confirmed in source snapshot, live DB unverified.** | `B:prisma/schema.prisma:113–274` contains exactly eight models and non-null incident coordinates; `B:prisma/migrations/0_init/migration.sql` exists. No points ledger, notification-attempt, missing-person, compensation, independent review or AI-output model appears in that schema. | **Phase 1:** OD-03/16 approve only required identity/location/audit schema changes, with plan, backfill and rollback; no broad speculative schema creation. **Phases 2–7:** add only enabled entities after their own policy decisions. No applied-migration conclusion without database evidence. |
| **CB-09 Pagination** | **D/I; confirmed code defect pattern, runtime not executed.** | `B:src/services/incident.service.ts:367–389`, `assistance.service.ts:129–161`, `roadClosure.service.ts:84–109`, `rescueAssignment.service.ts:217–247` fetch `limit+1`, pop the overflow row as `nextCursor`, then the next call uses `skip:1`; that skips the overflow row. Ordering by `createdAt` alone also needs a deterministic tie-break. | **Phase 1 fix:** add failing multi-page tests, then correct all four list methods and pagination contract. No owner policy needed for the algorithm; OD-15 covers any external cursor compatibility change. |
| **CB-10 Mock/live confusion** | **O/I; confirmed fallback/mock sources, user-visible effect needs UI test.** | `B:src/services/weather.service.ts:29–35` defaults mock; `D:src/lib/api.ts:74–121,165–183,335,371,399,448` returns mock collections on request failures with `isLive:false`; `M:lib/features/profile/services/profile_service.dart:15–35` supplies hardcoded user/points/sample history. | **Phase 1:** dashboard shell must visibly distinguish live, demo, unavailable and error; OD-01 disables unreleased claims. **Phase 4:** approved alert provider; **Phase 6:** real verified points/ledger or demo-only profile. Mock adapters remain useful for tests. |
| **CB-11 Integrated evidence** | **I/O; evidence absence, not a demonstrated runtime defect.** | Current HEAD has no application source; dashboard ref has backend/mobile/dashboard code, but dedicated backend differs in five files (four routing sources plus `backend/tests/routing.test.ts`), latest mobile differs in 31 paths, and routing service is separate. No integrated build, live MySQL migration, restore or deployment result appears in `docs/testing/TEST_REPORT.md`. | **Before Phase 1:** approve isolated integration baseline/branch handling under repository rules. **Phase 1 exit:** record compatible source revision and executed foundation tests. **Phase 8:** full build, end-to-end, migration/restore, security, performance, deployment and owner release acceptance under OD-17. |

### Classification summary

- **Security-critical:** CB-02; also CB-05 transport trust, CB-07 reviewer separation, CB-08 sensitive schema design.
- **Data-integrity-critical:** CB-01, CB-04, CB-07, CB-08, CB-09.
- **Integration-critical:** CB-03, CB-04, CB-05, CB-06, CB-09, CB-10, CB-11.
- **Operational-safety-critical:** CB-01–07, CB-10 and CB-11 when their affected capabilities are enabled. CB-08 becomes operationally critical for any feature requiring its missing persistent record.

These tags do not imply that later-phase features block a strictly connected-only Phase 1 foundation. A feature is gated before user reliance, even if its development phase is later.

## 3. Dependency order and what must happen first

```mermaid
flowchart LR
 A[OD-01 scope and disabled claims] --> B[Choose isolated code baseline]
 C[OD-02 identity and role policy] --> F[Phase 1 auth and access]
 D[OD-14 minimum data access and retention] --> F
 E[OD-15 owned API and state contract] --> G[Cross-client contract fixtures]
 H[OD-03 unavailable-location policy] --> I[Location DTO and migration design]
 E --> I
 J[OD-16 migration approval] --> K[Schema change and rehearsal]
 I --> K
 B --> L[Integrated foundation branch]
 F --> L
 G --> L
 K --> L
 L --> M[Executed Phase 1 tests and exit review]
 M --> N[Phase 2 connected SOS and authority]
```

1. **First, choose scope and source baseline.** OD-01 must say what Phase 1 is building toward and which present mock/offline/routing/reward controls are visibly unavailable. The existing feature refs are divergent; branch choice is a recommendation until approved. Read-only design can happen now.
2. **Next, approve identity/access/privacy and shared semantics.** OD-02 and the Phase 1 subset of OD-14 are prerequisites to credential, role, resource and jurisdiction code. OD-15 is prerequisite to shared DTO/status/error/version work. OD-03 is prerequisite to location representation and operational eligibility. These decisions should state the smallest release-safe policy, without pre-approving later features.
3. **Then plan physical change.** Review the actual selected Prisma schema, data shape and consumer compatibility. OD-16 is required before any schema/migration modification. The owner should review an explicit forward/backfill/rollback proposal, not an abstract approval.
4. **Implement Phase 1 foundation and verify it.** CB-02 and core CB-03/09/10 corrections belong here; CB-01/04/07 contracts are prepared here, with functional safety corrections in Phase 2/3. CB-05/06 remain later and disabled. CB-11's integrated source and foundation test evidence is the Phase 1 exit gate; full operational validation remains Phase 8.

**SRS traceability note:** SRS §16.1 explicitly lists Phase 1 IDs, while the authoritative 195-row §15.2 matrix additionally assigns **NFR-SEC-04 and NFR-PRIV-01–02** to Phase 1. This review includes all three as Phase 1 foundation concerns. Their exact acceptance scope should be confirmed with OD-01/14; the SRS text is not changed here.

## 4. Owner approvals: now versus later

**No OD is approved by this review.** A recorded decision must name approver/delegation, date, selected option, rationale, affected requirement IDs, and residual risk. The minimum Phase 1 decision package is concrete: an MVP inclusion/exclusion list and wording; credential/session/recovery and role/resource/jurisdiction matrix; location-unavailable, provenance and dispatch eligibility rule; field-level public/authority data-access and retention baseline; API/enum/error/receipt version/alias owner and affected consumers; and a migration/backfill/rollback plan if the foundation changes Prisma data.

| Decision | Needed before which work | Recommended disposition to present for approval; not adopted |
|---|---|---|
| **OD-01** | Before locking Phase 1 scope and claiming a connected MVP target. | Connected reporting/authority foundation; visually disable unverified offline/Bluetooth/routing/AI/reward capability. SRS baseline approval is separate and still pending. |
| **OD-02** | Before authentication, authorization or dashboard session implementation. | Verified identity proof, revocable session, least-privilege role/resource/jurisdiction policy; decide responder client separately before Phase 2. |
| **OD-03** | Before location DTO, assignment gate or location migration implementation. | Explicit unavailable location, source/time/accuracy preserved, human confirmation before location-dependent dispatch. |
| **OD-14 (Phase 1 subset)** | Before collecting/exposing personal location/report data or granting authority read scope. | Approve purposes, public fields, access/audit and initial retention; child/missing-person/compensation specifics can wait until their enabled phases. |
| **OD-15** | Before changing shared API, statuses, roles, errors, receipt or aliases. | Versioned, additive contract with consumer inventory and test fixtures; define report/location/identity now, route/assistance compatibility plan for later phases. |
| **OD-16** | Before any Prisma schema/migration edit or historical-data backfill. | Review exact selected schema diff, synthetic-data dry run, deployment ordering, backfill and rollback; no blanket schema approval. |
| **OD-17 (Phase 1 subset)** | Before choosing quantitative rate limits, telemetry retention/alerts or operational targets; full deployment approval is Phase 8. | Approve privacy-safe logs and emergency-traffic abuse behavior now, set measured SLO/RTO/RPO only with workload/topology evidence later. |
| **OD-04–05** | Before Phase 3 offline/Bluetooth/gateway implementation or advertising those paths. | Retain existing native JSON queue as migration input only; choose durability and real-device protocol later. |
| **OD-06** | Before Phase 2 SOS gesture/cancel/notification behavior. | Accessible quick action and truthful receipt boundaries. |
| **OD-07–08** | Before Phase 4 live alerts/road routing. | Authorized provider/graph and closure/no-route safety policy. |
| **OD-09–10, OD-18** | Before Phase 5 AI data use, evaluation or promotion. | Independent module approval; A* is a routing algorithm, not RL. |
| **OD-11** | Before Phase 2 independent review/outcome workflow and Phase 6 contribution credit. | Separate reviewer and claim/evidence policy; can defer full points eligibility until Phase 6. |
| **OD-12–13** | Before Phase 6 points/penalty/appeal and any conditional redemption. | Non-monetary ledger first; redemption disabled until separate funding/legal/provider approval. |

OD-01/02/03/14/15 are **entry decisions** for their respective Phase 1 changes; OD-16 is a **change-specific** approval before schema work, and OD-17 is **threshold-specific**. Approving a workstream does not approve its later release. The owner may approve a bounded foundation while deferring later-phase OD decisions and features.

## 5. Safest branch and merge recommendation

**Recommended option, pending owner authorization under AGENTS.md:** create a new isolated worktree and `feature/phase1-foundation` branch from the exact `origin/feature/dashboard` commit, because that snapshot contains backend, mobile and dashboard source together. Do **not** switch the current `feature/documentation` checkout or use its untracked files as a merge staging area. Record the selected base SHA and working-tree status before any branch operation. The documentation branch's outstanding `README.md`, `.gitignore`, `AGENTS.md`, and `docs/analysis/` work must be preserved and incorporated only through a separately reviewed documentation change when authorized.

The dashboard snapshot is *not* a ready integration build. It diverged from `origin/feature/backend` in four backend routing source files plus `backend/tests/routing.test.ts`; it differs from the latest mobile ref in 31 mobile paths, including UI/location changes and a generated build-report artifact. Reconcile these by reviewed file/commit-level patches with tests and a consumer matrix, rather than a blind whole-branch merge. Prefer preserving the latest backend security/validation/service logic and intentional mobile UI/location work; do not import generated artifacts or delete a test by accident. The Python routing branch remains separate until the Phase 4 contract and graph policy are approved. No branch, commit, cherry-pick, merge, rebase or worktree was created during this review. Creating or merging one later requires the authorization stated in AGENTS.md.

**Suggested future merge gates:** foundation PR into the approved integration target only after identity/location/API decisions, exact source SHA inventory, resolved backend/mobile drift, unit and producer/consumer tests, reviewed schema migration plan, and negative security tests. Keep Phase 2–4 features behind explicit availability labels. No push to main, direct merge to main or release claim from this analysis.

## 6. Existing code to preserve

| Area | Preserve and why | Boundary to correct |
|---|---|---|
| Backend | Express route/controller/service layering, Zod validators, Prisma eight-model base and initial migration; transactional `IncidentService.createReport` with client ID idempotency and initial status history; JWT signature/expiry utility, request-ID middleware; batch sync per-item outcomes; provider/routing interfaces. | Credential proof, resource scope, location nullability, pagination, honest receipts and source trust need change. Reuse structure rather than rebuilding. |
| Mobile | Flutter navigation/report/SOS UI, `LocationService`, location model, repository interfaces and `ApiClient` URI handling (it already avoids duplicate `/api`); existing native JSON records as migration input; mock adapters as labeled test fixtures. | Fixed/0,0 coordinates, false ACK, silent store errors, unauthenticated remote flow and fake route result must be corrected in their phases. Keep established UI design. |
| Dashboard | Next.js/React layout/components, API adapter and `isLive` distinctions, existing parsing/filter/authorization test source. | Replace known-ID demo login, reconcile backend filters/roles and make fallback mock data unambiguously non-operational. |
| Routing | FastAPI request/response structure, NetworkX A* and closure code as a **synthetic algorithm fixture**. | No real-road safety or RL claim; preserve Phase 4/5 research value while selecting approved graph and policy. |

## 7. Phase 1 readiness and exit criteria

**Entry is not yet met:** no owner approval record exists for the Phase 1 decision package; the current checkout contains no application source; no isolated implementation baseline has been authorized/selected. After those entry conditions, Phase 1 can implement the foundation even though CB-01/03/04/07/08/09/10/11 are still open as work items. Defects cannot be marked closed from a design document alone.

**Phase 1 exit requires:** recorded OD decisions and contract inventory; credential-backed and revocable identity with server-side field/resource/jurisdiction access; exact, tested shared API/error/state/receipt semantics; approved location representation and any needed migration plan/rehearsal; corrected multi-page lists; visibly segregated mock/live data; privacy-safe audit/correlation and approved abuse controls; compatible integrated revision; passing recorded positive/negative unit, contract, database and client tests. The Phase 1 checklist specifies each artifact and test. Full no-location SOS/dispatch, durable offline transport, Bluetooth, operational routing, independent outcome/points, backup/restore and release readiness stay behind their later phase gates.

**Tests actually executed for this review:** none. Test names and proposed cases in the existing documents are plans or test source, not pass evidence.

</details>

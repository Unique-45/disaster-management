# Complete Git Branch and Phase 1 Integration Audit — ResQ-Safe 360

**Audit date:** 30 November 2026. **Method:** local, read-only Git object inspection and existing SRS/source analysis. No fetch, checkout, branch/worktree creation, merge, rebase, cherry-pick, build, test, service startup or migration was performed. Remote-tracking refs are the **locally available** `origin/*` snapshots; their current server-side state was not verified. The SRS is a proposed working baseline; owner decisions OD-01–18 remain open. This report is an integration recommendation, not implementation authorization or emergency release evidence.

## 1. Branch inventory, working tree and exact SHAs

Current checkout is `feature/documentation` at `c88bfb4466cfbdbc3e06ff271877d967714184cc`, one commit ahead of `origin/feature/documentation`. Git status before this report: modified `README.md`; untracked `.gitignore`, `AGENTS.md`, `Project-progress/`, and `docs/analysis/`. The latter already contains the analysis documents and this new report will live there. These changes were preserved. The sole existing worktree is `/Users/vanshsaharawat/Desktop/disaster-management` on that branch. Local branches also include `main`, `feature/mobile-app`, `feature/integration`, `feature/dashboard-integration`, and `backup-main-before-undo`; no other worktree was found.

| Remote branch | Exact locally observed SHA | Actual tree content | Unique commits vs `origin/main`; main-only commits | Merge base with `origin/main` |
|---|---|---|---:|---|
| `origin/main` | `376b34573b5b4643f78753472df251fb930b887f` | Setup/docs and module READMEs, no executable app source | 0; 0 | itself |
| `origin/feature/backend` | `809cb67467e4c52a555cd888ecec0dd77cad986e` | Express/Prisma backend plus older mobile source; no dashboard app | 4; 2 | `e2de85c10990c10312ed69ca00706ae27792c82b` |
| `origin/feature/bluetooth-offline` | `e2de85c10990c10312ed69ca00706ae27792c82b` | Initial README-only tree | 0; 2 | itself |
| `origin/feature/dashboard` | `46d7cb7c8550cd2658a778771cc6086b2782e6a1` | Backend, mobile and Next.js dashboard source; no Python routing service | 8; 2 | `e2de85c10990c10312ed69ca00706ae27792c82b` |
| `origin/feature/dashboard-integration` | `e2de85c10990c10312ed69ca00706ae27792c82b` | Initial README-only tree | 0; 2 | itself |
| `origin/feature/documentation` | `376b34573b5b4643f78753472df251fb930b887f` | Same setup tree as `origin/main` | 0; 0 | itself |
| `origin/feature/integration` | `e2de85c10990c10312ed69ca00706ae27792c82b` | Initial README-only tree | 0; 2 | itself |
| `origin/feature/mobile-app` | `edf3d49e24a1fe811ded6373ab8e1870dc9e4c4a` | Latest Flutter UI/location/profile source; no backend/dashboard apps | 5; 2 | `e2de85c10990c10312ed69ca00706ae27792c82b` |
| `origin/feature/routing-rl` | `188463866b4bea77da2e218d10a19df2a4c3e451` | FastAPI/networkx synthetic A* service and tests; no RL policy | 2; 2 | `e2de85c10990c10312ed69ca00706ae27792c82b` |

**Local-only comparison candidate:** `backup-main-before-undo` at `67cf9efad19f8666d194e1503fc0929bedb2876c` has backend, dashboard, mobile and routing trees plus historical docs. It is 18 commits ahead of `origin/main`, with no main-only commit. It is not a remote branch or a verified integration release. It contains merged ancestors of all four feature branches **except** the latest two mobile commits. Its name and merge commits are not evidence of compatibility.

## 2. Commit comparison, ancestry and overlapping changes

`origin/main` has two setup commits (`99bd7e5`, `376b345`) after the common initial `e2de85c`. The active feature refs other than documentation diverge at that initial commit, so a whole-branch merge can introduce both source changes and removal/overlap of setup documentation. Their unique commit subjects are:

| Ref | Commits reachable from ref but not `origin/main` (oldest to newest) |
|---|---|
| backend | `ed549e3` Build disaster management mobile app; `24d54e9` UI Update; `81a18b2` Complete backend implementation and integration adapters; `809cb67` preserve routing closure/duration fields |
| dashboard | `ed549e3`, `24d54e9`, `81a18b2`, `d1c34ce` Flutter backend/offline integration, `f9ed369` backend/Flutter integration, `04ac7d1` mobile live-backend test source, `4003467` government dashboard, `46d7cb7` dashboard redesign |
| mobile-app | `ed549e3`, `24d54e9`, `d1c34ce`, `1a3199d` actual device GPS synchronization, `edf3d49` profile page |
| routing-rl | `8763c36` conventional A*/FastAPI; `1884638` closure safety policy code |
| three README-only refs | No unique commits vs main |
| documentation ref | No unique commits vs main; current **local** documentation branch adds `c88bfb4` |

Important pairwise merge bases: backend/dashboard `81a18b298aa34ec3519fd1247043ee03c62d2579`; dashboard/mobile `d1c34ce3a15eb908007c21305323bf7a59c6ce38`; backend/mobile `24d54e98d7a79a7bdd8cc30456df5a4e88b394cb`. Routing shares only `e2de85c` with those remote refs. The local backup contains the exact backend `809cb67`, dashboard `46d7cb7` and routing `1884638` as ancestors, but its mobile merge base is `d1c34ce`. These ancestry facts show what is already included; they do **not** show that the resulting files work together.

The dashboard branch's `backend/` differs from the dedicated backend tip in **four routing source files and `backend/tests/routing.test.ts`**. Its mobile tree differs from the latest mobile tip in **31 paths**, including location, UI/profile, tests, lockfile and a generated build report. The local backup has the dedicated backend routing files, dashboard integration edits, and Python routing; compared with the dashboard tip it changes the backend test command, five routing files, five dashboard files, and adds routing/docs and other files. Importing the entire backup would also import historical documentation and `.DS_Store` files. The newer mobile profile is hardcoded mock data, not a wallet implementation.

## 3. Existing feature inventory and source audit

| Module / best source ref | Found implementation | Material limit or conflict |
|---|---|---|
| Backend — `origin/feature/backend` | Express 5/TypeScript, Zod routes and centralized errors, JWT utility, Prisma/MySQL schema and initial SQL migration, incident/status history/idempotency, assistance, teams/assignments, closures, weather and routing adapters, batch sync; 13 backend test-source files. | `POST /api/auth/token` grants a role token for an active `userId` without credential proof. JWT middleware trusts signed role without current-account/revocation check. Optional-auth reads expose description, coordinates and photo reference. No integrated MySQL proof. |
| Mobile — `origin/feature/mobile-app` | Flutter report/SOS screens, location permission/service, remote API repositories, native JSON store, Web memory store, mock services and profile UI; 8 Dart test-source files. | Missing location becomes fixed Delhi coordinates on submit and 0,0 on readback; malformed 2xx can be called server-acknowledged. Storage failures are suppressed and Web queue is volatile. Profile rewards are mock. |
| Dashboard — `origin/feature/dashboard` | Next.js 14/React 18 operations UI, map, incident/assignment views, filters, freshness helpers, API adapter and 7 test-source files. | `loginAsRole` uses known IDs and stores token/session in localStorage, then creates simulated session on failure. API failure returns mock collections with `isLive:false`; browser presentation requires verification. Filter fields and role taxonomy diverge. |
| Dashboard integration — **local** `backup-main-before-undo` via `928ebcd` / merge `4ee642a` | Adds local `/api` rewrite, avoids sending simulated token as bearer, refreshes selected incident and changes modal/page logic/tests. | Rewrite hardcodes `localhost:3000`; source still calls user-ID token endpoint and can create simulated session. This is a candidate patch set, not an approved auth solution. Remote `origin/feature/dashboard-integration` has none of this code. |
| Overall integration — **local** backup via `2044cd4` | Merged backend/dashboard/mobile/routing source in one historical tree; backend test script altered by `67cf9ef`. | Remote `origin/feature/integration` is README-only. Backup has not passed current cross-module build, migration or end-to-end gates; current mobile tip is absent. `integration-tests/README.md` is documentation, not an executable integration suite. |
| Bluetooth/offline — mobile source; remote Bluetooth ref has none | `MockBluetoothGateway`, offline JSON/memory store, local report and sync interfaces, backend batch sync service. | Mock peer is emitted on timer and reports `isSent:true`; no real BLE/gateway or connected mobile batch-sync proof. The remote `origin/feature/bluetooth-offline` contains only README. |
| Routing/RL — `origin/feature/routing-rl` and backend routing adapter | FastAPI/networkx conventional A*, closure exclusion and three Python test-source files. | Ten-node deterministic synthetic New Delhi graph; no learned RL policy, authorized road source or operational route validation. Mobile error fallback returns a straight-line `routeFound`. |
| Documentation — `origin/main` plus current local documentation work | Setup docs, proposed SRS, dated source audit/phase backlog/readiness/authorization records in untracked `docs/analysis/`; local `c88bfb4` documentation correction. | Analysis and historical API/schema docs are not approved target contracts. `PROJECT_PROGRESS.md` is absent. Preserve uncommitted docs; do not merge them implicitly with source. |
| Main — `origin/main` | Setup tree and module README placeholders. | No executable backend, dashboard, mobile or routing app code at this remote tip. |

Reusable assets: preserve Express/Zod/Prisma service boundaries and transactional incident history; Flutter report/location abstractions and tests; dashboard parsing/UI and live flags; FastAPI A* as a synthetic algorithm baseline. Source presence alone is not an implemented, integrated or safe operational capability.

## 4. API and shared-data compatibility matrix

| Interaction | Producer / validator | Consumer | Finding and Phase 1 treatment |
|---|---|---|---|
| Authentication | Backend `/api/auth/token` accepts `{userId}`; JWT carries DB role | Dashboard `loginAsRole` sends fixed role IDs; mobile has no approved credential flow | Mechanically aligns but **security-broken**. OD-02/14/15 required; replace proof, revocation and client session handling. |
| Report create/read | Backend `/api/reports`, `/api/incidents`, `/api/emergencies` aliases; validator requires `latitude`, `longitude`, timestamp, type and logical ID | Mobile `/emergencies` with local report model | Path alias exists, but absent GPS is fabricated and receipt/readback is unsafe. Do not count matching path as working contract. |
| Report receipt/status | Backend `{success,data,requestId}`, incident/status history and received time | Mobile treats some incomplete 2xx data as server ACK | Publish typed receipt/error/time/idempotency contract and test malformed response, timeout and duplicate. |
| Dashboard list/filter | Backend accepts `status`, `incidentType`, `since`, `limit`, `cursor` | Dashboard sends `status`, `type`, `severity` | `type` is ignored/unsupported; `severity` unsupported. Approved mapping or explicit rejection plus consumer tests. |
| Assistance offer | Strict backend requires `assistanceType`; POST requires auth | Mobile sends `offerType`, `createdAt`, `clientActionId` and lacks corresponding auth composition | 400/401 risk. Inventory in Phase 1; functional Phase 6 correction before enablement. |
| Routing request/response | Strict backend requires `start`, `destination`, optional closure IDs/algorithm; backend/FastAPI return `coordinates`, `distanceMeters`, `estimatedDurationSeconds` | Mobile sends `origin`, `vehicleType`, `avoidUnverified`; expects `route`, `distance`, `duration` | Incompatible both ways. Phase 1 contract catalog; Phase 4 source/safety/consumer correction. Never use straight-line fallback as a safe route. |
| Roles/status | Backend Prisma `UserRole` and incident/assignment enums | Dashboard types include `VOLUNTEER`/`DISPATCHER`; mobile has local sync states | Taxonomy and lifecycle need OD-02/15 ownership. Distinguish local save, submission, backend receipt, review, assignment and recipient acknowledgement. |
| Error and unavailable data | Express error envelope and request ID; mock providers/defaults | Mobile catches route failure as `routeFound`; dashboard catches errors into mock data | Incomplete operation may appear successful. Error/partial states and UI tests are Phase 1 contract/shell gates. |

The Flutter `ApiClient` already avoids duplicate `/api` prefixes; this audit does **not** count an imagined double-prefix defect.

## 5. Database, configuration, tests and security

The backend schema in the dedicated backend tip has eight models: `User`, `IncidentReport`, `IncidentStatusHistory`, `RoadClosure`, `AssistanceOffer`, `RescueTeam`, `RescueAssignment`, and `WeatherAlert`. `IncidentReport.latitude`/`longitude` are required floats, conflicting with the SRS missing-location flow. `User` has role/active state but no verified credential/session grant or revocation model. Initial migration `backend/prisma/migrations/0_init/migration.sql` is present; applied state, rows, backup and rollback were **not inspected**. Missing wallet/ledger, independent review, notification-attempt, missing-person, compensation, poll and AI-output entities belong to policy-gated later phases. OD-16 requires an exact reviewed schema diff, historical-data assessment, staged backfill and rollback before any physical change. Never infer fabricated historical data merely from coordinate equality.

Backend `.env.example` declares `DATABASE_URL`, `JWT_SECRET`, weather URL/key/timeouts and `ROUTING_SERVICE_URL`; the dashboard declares `NEXT_PUBLIC_API_BASE_URL`. The local dashboard integration rewrite hardcodes `http://localhost:3000/api/:path*`; deployment topology and cross-origin behavior need an approved environment contract. Flutter uses configured API base via `lib/core/config/app_config.dart`. Backend package scripts provide TypeScript build/test/Prisma commands; dashboard has Next build and Vitest; Flutter has pubspec/test sources; routing has requirements/pytest sources. The dedicated backend test script quotes `tests/**/*.test.ts`; local backup changes it to Node test discovery for Windows. Review portability before taking that one-line patch. Lockfiles exist for Node/Flutter; Python requirements use minimum versions rather than a lock. No command was run to establish installability or build success.

Security issues requiring Phase 1 action: user-ID-only token issuance, stale JWT role, no revocation, fixed-ID dashboard login and simulated session, overbroad optional-auth incident reads and assignment resource scope, unapproved precise-location disclosure/retention, insufficient abuse controls and arbitrary client request-ID trust. The source analysis also identifies pagination skipping the overflow item in four list services. Later safety issues include false offline/route success, mock Bluetooth/weather/rewards, and status changes without independent outcome review. These are source findings at pinned refs, not a penetration-test result.

## 6. Phase-wise implementation mapping

The existing `SRS_CODE_GAP_ANALYSIS.md` has the per-ID, 195-row source assessment. The compact **per-ID register appended below** preserves each original classification and identifies the strongest available source candidate(s). Counts below are computed from that matrix; “Implemented” means a narrow source finding only, never a passing integrated test. Phase 8 is also a secondary integration gate for every enabled requirement.

| Primary phase | IDs | Implemented | Partially implemented | Missing | Broken | Blocked | Not verifiable | Best reusable source and principal remaining work |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| 1 Foundation | 23 | 1 | 7 | 0 | 14 | 1 | 0 | Backend + dashboard + mobile. Identity, field scope, location/API contracts, pagination and integrated proof. |
| 2 Reporting/rescue | 42 | 0 | 16 | 7 | 18 | 1 | 0 | Mobile + backend + dashboard. Truthful SOS/location/receipt, notification/assignment/review. |
| 3 Offline/Bluetooth | 32 | 0 | 8 | 19 | 5 | 0 | 0 | Mobile local interfaces + backend sync. Real durable/device relay missing. |
| 4 Intelligence/routing | 26 | 0 | 10 | 4 | 12 | 0 | 0 | Backend adapters + routing A* + mobile/dashboard views. Approved data/road sources and safe failures absent. |
| 5 AI/ML | 17 | 0 | 0 | 17 | 0 | 0 | 0 | No implementation; conventional A* is not RL. |
| 6 Community/rewards | 31 | 0 | 3 | 25 | 3 | 0 | 0 | Backend assistance + mobile offer UI as partial/broken seeds; verification/ledger policy and models missing. |
| 7 Relief/recovery | 21 | 0 | 0 | 19 | 1 | 0 | 1 | No accepted service implementation; mock profile/legacy UI is not evidence. |
| 8 Release targets | 3 | 0 | 0 | 1 | 0 | 0 | 2 | Deployment, measured performance/availability and restore evidence absent. |
| **Total** | **195** | **1** | **44** | **92** | **53** | **2** | **3** | Separate source snapshots; no integrated acceptance. |

## 7. Integration base decision

| Candidate | Advantage | Risk / required selective work | Assessment |
|---|---|---|---|
| `origin/main` | Clean setup and documentation lineage | Contains no executable app source; requires assembling every module and resolving add/delete overlap | Safe documentation ancestor, inefficient Phase 1 code base |
| `origin/feature/integration` | Short history | Initial README only; no integrated source | Reject as Phase 1 implementation base |
| `origin/feature/dashboard-integration` | Named for desired task | Same README-only initial commit; actual dashboard integration work is local backup ancestry | Reject as Phase 1 implementation base |
| `origin/feature/dashboard` | One pinned remote source tree with backend, mobile and dashboard; Phase 1 client shells/test sources already coexist | Backend routing five-file drift; latest mobile 31-path drift; no approved auth/location/contract or passing build | **Recommended base**, subject to G-07 owner authorization |
| `origin/feature/backend` | Newer dedicated backend routing fixes | No dashboard app; older mobile composition; requires larger Phase 1 assembly | Source donor, not base |
| `origin/feature/mobile-app` | Latest device-location/UI/profile work | No backend/dashboard apps; mock profile and unsafe report fallback remain | Source donor, not base |
| Local `backup-main-before-undo` | Merged tree with backend, dashboard, mobile, routing and dashboard integration commits; ancestry retains dedicated backend fixes | Local-only unverified merge, hardcoded rewrite, old mobile, historical docs and generated/OS files; adds Phase 4 routing to a Phase 1 base | **Review as donor/reference**, not base |

**Recommendation:** after owner authorization, base a new isolated `feature/phase1-foundation` worktree on **`origin/feature/dashboard` at `46d7cb7c8550cd2658a778771cc6086b2782e6a1`**. This minimizes Phase 1 source assembly while keeping backend, Flutter and dashboard on one attributable remote snapshot. It is **not** selected for its name or commit count, and it is not yet a safe emergency build. Review and selectively integrate the dedicated backend routing adapter/test changes from `809cb67` only when needed, dashboard integration edits from local `928ebcd` only after removing insecure session behavior and replacing hardcoded rewrite configuration, and current mobile location/UI/test changes from `1a3199d`/`edf3d49` file by file. Defer the standalone `routing/` tree until the Phase 4 contract/source gate, while cataloging its API now. Never whole-merge the feature branches or copy the mock profile as a real wallet.

## 8. Exact safe integration sequence — future work only

1. Record an owner-approved SRS/OD-01 Phase 1 scope; approve OD-02, OD-03, Phase 1 OD-14 and OD-15. Record G-07/G-08 branch/base and implementation authorization. OD-16 exact package precedes any schema edit; Phase 1 OD-17 subset precedes thresholds/telemetry configuration.
2. Recheck `git status --short --branch`, `git worktree list --porcelain`, `git rev-parse` for all pinned refs and a fresh `git diff --name-status`. If local refs changed, repeat affected comparisons. Preserve the current documentation checkout and untracked files.
3. Only after G-07, create a **separate** worktree/branch `feature/phase1-foundation` from the approved exact dashboard SHA. Do not switch, clean, reset or use the current documentation worktree as integration scratch space. The proposed command form is `git worktree add -b feature/phase1-foundation <approved-path> 46d7cb7c8550cd2658a778771cc6086b2782e6a1`; this audit did not execute it.
4. In that isolated tree, inventory endpoint/DTO/env/test consumers and compare `backend/` to `809cb67`, `mobile-app/` to `edf3d49`, and dashboard files to local `928ebcd`. Review each changed path and commit before selecting a patch. Keep generated reports and `.DS_Store` out. Do not blindly merge or cherry-pick entire branches.
5. Implement the approved credential/session and server field/resource/jurisdiction policy first; add a versioned request/response/error/receipt catalog and producer/consumer fixtures. Repair dashboard filters and ensure unavailable/mock states are visible. Treat later routing/assistance as disabled until their phases; preserve their incompatibilities as tracked tests/issues.
6. Design the location DTO and exact staged migration with historical review; obtain change-specific OD-16 approval **before** editing Prisma or running a migration. Fix pagination with a reproducing test. Add approved abuse/correlation policy and negative security tests.
7. Run and record backend build/unit/API tests, dashboard build/component/browser tests, Flutter analyze/unit/widget/device tests, disposable-MySQL migration/integration and selected cross-client HTTP tests on the same revision. Record commands, date, environment, failures and retests. Do not claim operational delivery from mocks or source-only tests.
8. Review security, data and contract acceptance against all 23 Phase 1 IDs; update the Phase 1 progress tracker and, when separately authorized/created, `PROJECT_PROGRESS.md`. Prepare a reviewed change set and Phase 2 handoff. Merge, push, deployment and release are **separate future decisions**.

## 9. Prioritized action plan and current gate

| Priority | Work | Existing task / blocker |
|---|---|
| P0 | Approve scope, identity/access/privacy, location and API contract; authorize isolated source base | P1-00–04; OD-01/02/03/14/15; G-07/08 |
| P0 | Replace user-ID/demo sessions and enforce server field/resource scope | P1-07/08; CB-02 |
| P0 | Define truthful location/receipt/error semantics and cross-client fixtures | P1-03/04/09/10; CB-01/03/04 |
| P1 | Review exact migration, then correct pagination and client live/mock states | P1-05/10/11/12; CB-08/09/10 |
| P1 | Add approved abuse/telemetry, integrate one revision and run actual tests | P1-06/13/14/15; CB-11 |
| Later gated | Real offline/Bluetooth, road/weather routing, AI, verification/rewards and recovery services | Phases 2–7; OD-04–13/18 |

**Current phase exit assessment:** not met. The authorization gate is closed, the current checkout has no executable app modules, critical Phase 1 issues remain, and no build/test/migration/deployment evidence was produced by this audit. Stop at this report pending owner review. No branch or application file was modified.

## Appendix — per-requirement source classification

The register below is generated from the existing 195-row `SRS_CODE_GAP_ANALYSIS.md` matrix, retaining its exact classification. `B` = `origin/feature/backend`, `M` = `origin/feature/mobile-app`, `D` = `origin/feature/dashboard`, `R` = `origin/feature/routing-rl`. A combined candidate means the requirement spans those source components; none is an integrated implementation. A dash means no implementing source was identified or the fact cannot be verified. Candidates are selected by the relevant domain and source evidence, not by branch name. For detailed per-ID requirement text, paths, gaps and dependencies, see the cited matrix. **The appendix does not supersede or modify the SRS.**

| Requirement | Phase | Source classification | Best existing source candidate(s) |
|---|---:|---|---|
| FR-CIT-01 | 1 | Broken | M+B |
| FR-CIT-02 | 2 | Broken | M+B |
| FR-CIT-03 | 2 | Partially Implemented | M+B |
| FR-CIT-04 | 2 | Partially Implemented | M+B |
| FR-CIT-05 | 2 | Partially Implemented | M+B |
| FR-CIT-06 | 2 | Broken | M+B |
| FR-CIT-07 | 2 | Partially Implemented | M+B |
| FR-CIT-08 | 2 | Broken | M+B |
| FR-CIT-09 | 4 | Partially Implemented | M+B |
| FR-CIT-10 | 2 | Missing | — |
| FR-CIT-11 | 6 | Broken | M+B |
| FR-CIT-12 | 6 | Partially Implemented | M+B |
| FR-CIT-13 | 4 | Broken | M+B |
| FR-RES-01 | 2 | Broken | B+D |
| FR-RES-02 | 2 | Partially Implemented | B+D |
| FR-RES-03 | 2 | Partially Implemented | B+D |
| FR-RES-04 | 2 | Partially Implemented | B+D |
| FR-RES-05 | 2 | Partially Implemented | B+D |
| FR-RES-06 | 2 | Partially Implemented | B+D |
| FR-RES-07 | 2 | Broken | B+D |
| FR-RES-08 | 2 | Blocked | — |
| FR-ADM-01 | 1 | Broken | D+B |
| FR-ADM-02 | 2 | Partially Implemented | D+B |
| FR-ADM-03 | 2 | Broken | D+B |
| FR-ADM-04 | 2 | Broken | D+B |
| FR-ADM-05 | 2 | Broken | D+B |
| FR-ADM-06 | 2 | Partially Implemented | D+B |
| FR-ADM-07 | 2 | Partially Implemented | D+B |
| FR-ADM-08 | 1 | Broken | D+B |
| FR-ADM-09 | 4 | Partially Implemented | D+B |
| FR-ADM-10 | 2 | Partially Implemented | D+B |
| FR-ADM-11 | 1 | Broken | D+B |
| FR-OFF-01 | 3 | Partially Implemented | M+B |
| FR-OFF-02 | 3 | Broken | M+B |
| FR-OFF-03 | 3 | Partially Implemented | M+B |
| FR-OFF-04 | 3 | Partially Implemented | M+B |
| FR-OFF-05 | 3 | Partially Implemented | M+B |
| FR-OFF-06 | 3 | Broken | M+B |
| FR-OFF-07 | 3 | Partially Implemented | M+B |
| FR-OFF-08 | 3 | Broken | M+B |
| FR-OFF-09 | 3 | Broken | M+B |
| FR-OFF-10 | 3 | Missing | — |
| FR-OFF-11 | 3 | Partially Implemented | M+B |
| FR-OFF-12 | 3 | Missing | — |
| FR-BT-01 | 3 | Missing | — |
| FR-BT-02 | 3 | Missing | — |
| FR-BT-03 | 3 | Missing | — |
| FR-BT-04 | 3 | Missing | — |
| FR-BT-05 | 3 | Missing | — |
| FR-BT-06 | 3 | Missing | — |
| FR-BT-07 | 3 | Missing | — |
| FR-BT-08 | 3 | Missing | — |
| FR-BT-09 | 3 | Missing | — |
| FR-BT-10 | 3 | Missing | — |
| FR-BT-11 | 3 | Missing | — |
| FR-BT-12 | 3 | Missing | — |
| FR-INT-01 | 4 | Broken | B+D |
| FR-INT-02 | 4 | Partially Implemented | B+D |
| FR-INT-03 | 4 | Partially Implemented | B+D |
| FR-INT-04 | 4 | Broken | B+D |
| FR-INT-05 | 4 | Missing | — |
| FR-INT-06 | 4 | Broken | B+D |
| FR-INT-07 | 4 | Missing | — |
| FR-INT-08 | 4 | Partially Implemented | B+D |
| FR-ROUTE-01 | 4 | Broken | R+B+M |
| FR-ROUTE-02 | 4 | Partially Implemented | R+B+M |
| FR-ROUTE-03 | 4 | Broken | R+B+M |
| FR-ROUTE-04 | 4 | Missing | — |
| FR-ROUTE-05 | 4 | Broken | R+B+M |
| FR-ROUTE-06 | 4 | Broken | R+B+M |
| FR-ROUTE-07 | 4 | Broken | R+B+M |
| FR-ROUTE-08 | 4 | Missing | — |
| FR-AI-RL-01 | 5 | Missing | — |
| FR-AI-RL-02 | 5 | Missing | — |
| FR-AI-RL-03 | 5 | Missing | — |
| FR-AI-UDR-01 | 5 | Missing | — |
| FR-AI-UDR-02 | 5 | Missing | — |
| FR-AI-UDR-03 | 5 | Missing | — |
| FR-AI-RP-01 | 5 | Missing | — |
| FR-AI-RP-02 | 5 | Missing | — |
| FR-AI-RP-03 | 5 | Missing | — |
| FR-AI-CORE-01 | 5 | Missing | — |
| FR-AI-CORE-02 | 5 | Missing | — |
| FR-AI-CORE-03 | 5 | Missing | — |
| FR-REC-01 | 7 | Missing | — |
| FR-REC-02 | 7 | Missing | — |
| FR-REC-03 | 7 | Missing | — |
| FR-REC-04 | 7 | Missing | — |
| FR-INTG-01 | 1 | Broken | B+M+D |
| FR-INTG-02 | 1 | Broken | B+M+D |
| FR-INTG-03 | 1 | Implemented | B+M+D |
| FR-INTG-04 | 1 | Broken | B+M+D |
| FR-SOS-01 | 2 | Missing | — |
| FR-SOS-02 | 2 | Missing | — |
| FR-SOS-03 | 2 | Missing | — |
| FR-SOS-04 | 2 | Broken | M+B |
| FR-SOS-05 | 2 | Partially Implemented | M+B |
| FR-SOS-06 | 2 | Broken | M+B |
| FR-COM-01 | 3 | Partially Implemented | B+M |
| FR-COM-02 | 3 | Missing | — |
| FR-COM-03 | 3 | Missing | — |
| FR-COM-04 | 3 | Missing | — |
| FR-COM-05 | 3 | Missing | — |
| FR-COM-06 | 3 | Missing | — |
| FR-ASSIST-01 | 6 | Broken | B+M |
| FR-ASSIST-02 | 6 | Missing | — |
| FR-ASSIST-03 | 6 | Broken | B+M |
| FR-ASSIST-04 | 6 | Missing | — |
| FR-ASSIST-05 | 6 | Partially Implemented | B+M |
| FR-OBS-01 | 4 | Partially Implemented | B+M |
| FR-OBS-02 | 4 | Broken | B+M |
| FR-OBS-03 | 4 | Partially Implemented | B+M |
| FR-OBS-04 | 4 | Partially Implemented | B+M |
| FR-OBS-05 | 4 | Broken | B+M |
| FR-VER-01 | 6 | Missing | — |
| FR-VER-02 | 6 | Missing | — |
| FR-VER-03 | 6 | Partially Implemented | B |
| FR-VER-04 | 6 | Missing | — |
| FR-WAL-01 | 6 | Missing | — |
| FR-WAL-02 | 6 | Missing | — |
| FR-WAL-03 | 6 | Missing | — |
| FR-WAL-04 | 6 | Missing | — |
| FR-WAL-05 | 6 | Missing | — |
| FR-WAL-06 | 6 | Missing | — |
| FR-WAL-07 | 6 | Missing | — |
| FR-WAL-08 | 6 | Missing | — |
| FR-WAL-09 | 6 | Missing | — |
| FR-WAL-10 | 6 | Missing | — |
| FR-WAL-11 | 6 | Missing | — |
| FR-WAL-12 | 6 | Missing | — |
| FR-WAL-13 | 6 | Missing | — |
| FR-PEN-01 | 6 | Missing | — |
| FR-PEN-02 | 6 | Missing | — |
| FR-PEN-03 | 6 | Missing | — |
| FR-PEN-04 | 6 | Missing | — |
| FR-LB-01 | 6 | Missing | — |
| FR-LB-02 | 6 | Missing | — |
| FR-LEARN-01 | 7 | Missing | — |
| FR-LEARN-02 | 7 | Missing | — |
| FR-LEARN-03 | 7 | Missing | — |
| FR-MP-01 | 7 | Missing | — |
| FR-MP-02 | 7 | Missing | — |
| FR-MP-03 | 7 | Missing | — |
| FR-MP-04 | 7 | Missing | — |
| FR-COMP-01 | 7 | Missing | — |
| FR-COMP-02 | 7 | Missing | — |
| FR-COMP-03 | 7 | Missing | — |
| FR-COMP-04 | 7 | Missing | — |
| FR-LIFE-01 | 7 | Missing | — |
| FR-LIFE-02 | 7 | Missing | — |
| FR-LOC-01 | 2 | Broken | M+B |
| FR-LOC-02 | 2 | Broken | M+B |
| FR-LOC-03 | 2 | Broken | M+B |
| FR-LOC-04 | 2 | Missing | — |
| FR-POLL-01 | 7 | Missing | — |
| FR-API-01 | 1 | Partially Implemented | B+M+D |
| FR-API-02 | 1 | Broken | B+M+D |
| FR-API-03 | 1 | Blocked | — |
| NFR-SAFE-01 | 2 | Broken | M+D |
| NFR-SAFE-02 | 2 | Broken | M+D |
| NFR-SAFE-03 | 2 | Broken | M+D |
| NFR-SEC-01 | 1 | Broken | B |
| NFR-SEC-02 | 1 | Partially Implemented | B |
| NFR-SEC-03 | 1 | Partially Implemented | B |
| NFR-SEC-04 | 1 | Broken | B |
| NFR-SEC-05 | 1 | Broken | B |
| NFR-SEC-06 | 2 | Missing | — |
| NFR-SEC-07 | 1 | Broken | B |
| NFR-PRIV-01 | 1 | Partially Implemented | B+M |
| NFR-PRIV-02 | 1 | Partially Implemented | B+M |
| NFR-PRIV-03 | 7 | Missing | — |
| NFR-PRIV-04 | 7 | Broken | B+M |
| NFR-RES-01 | 3 | Broken | B+M |
| NFR-RES-02 | 3 | Partially Implemented | B+M |
| NFR-DATA-01 | 4 | Partially Implemented | B+M |
| NFR-DATA-02 | 4 | Broken | B+M |
| NFR-USE-01 | 2 | Broken | M+D |
| NFR-USE-02 | 2 | Partially Implemented | M+D |
| NFR-INTEROP-01 | 1 | Broken | B+M+D |
| NFR-AI-01 | 5 | Missing | — |
| NFR-AI-02 | 5 | Missing | — |
| NFR-AI-03 | 5 | Missing | — |
| NFR-AUD-01 | 2 | Partially Implemented | B |
| NFR-MAINT-01 | 1 | Partially Implemented | B+M+D+R |
| NFR-PERF-01 | 8 | Not Verifiable | — |
| NFR-AVAIL-01 | 8 | Not Verifiable | — |
| NFR-LOC-01 | 2 | Broken | B+M |
| NFR-NOTIF-01 | 2 | Missing | — |
| NFR-INTEROP-02 | 1 | Broken | B+M+D |
| NFR-AUD-02 | 6 | Missing | — |
| NFR-ACCESS-01 | 7 | Not Verifiable | — |
| NFR-AI-04 | 5 | Missing | — |
| NFR-AI-05 | 5 | Missing | — |
| NFR-AVAIL-02 | 8 | Missing | — |
| NFR-OBSERV-01 | 1 | Partially Implemented | B |

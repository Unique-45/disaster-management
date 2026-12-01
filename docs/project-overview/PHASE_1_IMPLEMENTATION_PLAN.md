# ResQ-Safe 360 Phase 1 implementation plan

**Current working baseline** — [SRS revision 1.2, 30 November 2026](SRS.md). Section 22 owns decision IDs, titles, statuses and approval evidence. Section 22.1 maps historical IDs. The register records 17 APPROVED policies, five OPEN decisions (OD-11/12/13/17/18), and one PROPOSED decision (OD-04). Approval covers the stated policy. Open technical parameters and change-specific approvals remain tracked separately. The SRS remains proposed and Phase 1 implementation authorization is closed.

**Authority** — Apply the SRS, its §22 decisions, AGENTS.md, current architecture, implementation plan, readiness audit, and then the supporting analysis and historical material, in that order.

## 1. Executive summary

Build the Core Platform Foundation on the assembled Express, Prisma/MySQL, Flutter and Next.js source. Start with approved identity, data and API contracts. Establish recoverable persistence and enforce access at Express before connecting citizen reporting and opening either dashboard. Verify the same revision across the three client surfaces and disposable MySQL. The audit identifies 31 primary requirements. This plan preserves those IDs and their acceptance criteria and connects each to tasks and evidence.

The repository already contains useful transactions, validators, test fixtures, screens and repository adapters. Credential proof, revocation, protected resource reads, explicit location provenance, committed receipts, and the second web entry point need work. The historical audit records 1 implemented from source, 6 partial, 3 missing, 14 broken, 5 blocked and 2 not verifiable. These are source classifications. Phase 1 requires its own executed acceptance evidence.

The [authorization gate](../analysis/PHASE_1_AUTHORIZATION_GATE.md) records the owner’s implementation decision and scope separately from the approved policies. The plan and its prompts are planning material.

## 2. Repository baseline

| Item | Verified planning baseline |
|---|---|
| Local branch and commit | `feature/phase-1` at `02b9c8078bd4158069853a72d8a94681c8eb93a0`. Both match the expected source baseline. Local comparison with `origin/feature/phase-1` was 0 ahead and 0 behind. |
| **Historical Repository Snapshot – Recorded During Initial Phase 1 Planning** | Modified `docs/project-overview/SRS.md` and `docs/architecture/SYSTEM_ARCHITECTURE.md`. Untracked `docs/project-overview/PHASE_1_READINESS_AUDIT.md`. Index empty. Application paths matched HEAD. |
| SRS | Current proposed working baseline is revision 1.2, 30 November 2026. Its working-tree blob at reconciliation entry is `c63e537ec7bef96e6ab0a615b9de858d285d97b6`. |
| Architecture | The architecture distinguishes the separate branch audit from target architecture. The pre-reconciliation working-copy blob was `5d98f5c62a13484924812e4f5195af73ebe84da6`. |
| Readiness audit | The original audit was conducted under historical SRS revision 1.1 and had blob `bdea8e4cfa7ab3395fc70caa0e1e23228412e8be` at reconciliation entry. The [current audit reconciliation](PHASE_1_READINESS_AUDIT.md) maps that evidence to current criteria and identifies targeted source rechecks. |
| Progress | Root `PROJECT_PROGRESS.md` is absent. The historical `feature/documentation:Project-progress/PHASE-1-PROGRESS.md` tracks 23 IDs from a different checkout. Owner designation of the current tracker is outstanding. |

The initial planning snapshot describes an earlier working tree. At the start of each authorized implementation session, capture the current branch, HEAD, index, unstaged and untracked inventory and exact working-copy documentation under G-07. Protect all user changes. Record each new baseline separately and preserve the historical snapshot. The owner designates the progress record.

See [AGENTS.md](../../AGENTS.md), the [architecture](../architecture/SYSTEM_ARCHITECTURE.md), the [readiness audit](PHASE_1_READINESS_AUDIT.md), the [current blockers](../analysis/CRITICAL_BLOCKERS.md) and the [authorization gate](../analysis/PHASE_1_AUTHORIZATION_GATE.md). The [historical gap analysis](../analysis/SRS_CODE_GAP_ANALYSIS.md) evidences earlier branch findings.

## 3. Roadmap and scope boundaries

| Subphase | Delivery slice | Exit for the slice |
|---|---|---|
| 1A · Authentication and API Foundation | Signed-off versioned API and shared validators/errors. Citizen registration and password login, expiring and revocable JWTs, controlled Admin bootstrap, Admin-provisioned responders and restricted Operators, and verified-email recovery. | Approved producer/consumer fixtures and exercised identity lifecycle, role and failure cases on the approved schema. |
| 1B · Backend and Database Reliability | Express/Prisma/MySQL readiness, approved migrations and recovery, scoped persistence and committed receipts, idempotency, precise-location grants, audit and abuse controls. | Real disposable MySQL proves migration and recovery, transaction integrity, receipt/replay, location access, audit and explicit dependency failure. |
| 1C · Dashboard Development and Integration | Separate Admin and Rescue Team Next.js entry points. Admin incident overview and scoped read/review fixtures, user/Operator/team management, and assignment foundation. Rescue authentication and assigned-only list/detail/location boundary. | Both entry points exercise genuine identities and Express grants in real browsers, including denial, reassignment and disconnected states. |
| 1D · Flutter Integration | Citizen session, GPS/manual/confirmed-last-known/unavailable location, bounded standard-report fixtures, validated receipts, safe retry and own-status readback foundations. | Device/fixture journey verifies receipt, scope, permission refusal and outage handling. |
| 1E · Complete Integration and Testing | Integrate all three surfaces on one revision and run contract, security, regression and acceptance suites. | Evidence reconciles all 31 criteria, owner decisions and remaining defects. Connected demonstration and operational release require their own decisions. |

Phase 1 owns the 31 primary requirements assigned in SRS §§15.2 and 16.1. It covers identity, backend role/resource and field checks, API and database reliability, truthful receipts and errors, and client foundations. The target has a Flutter citizen app and exactly two Next.js dashboards. Admin and restricted Operators use the Admin Dashboard. Admin-provisioned responders use the separate Rescue Team Dashboard with assigned-case and team scope. Express enforces role, function, jurisdiction and resource boundaries independently of UI controls.

A Phase 1 standard-report fixture can exercise bounded create/read, committed receipt, retry and own-status readback. Full incident intake, Quick SOS, operational review and dispatch, responder progress/field updates, and final resolution remain Phase 2. AI, compensation, analytics and other later dashboard domains keep their assigned phase. Phase 1 covers the shared session, authorization, audit and API entry boundaries they will use.

Phase 1 foundation acceptance requires executed evidence against its 31 requirements. OD-01 separately approves the academic demonstration scope in SRS §24, which includes Flutter registration/login, standard reporting and Quick SOS, GPS/manual selection and My Reports/status, Admin Dashboard authority login, list/filter/detail/status updates, and MySQL persistence. Complete demonstration acceptance needs later-phase evidence where applicable, including Quick SOS. Release and deployment decisions remain separate.

### Phase 2 path isolation

Phase 1 uses isolated synthetic fixture stores, identities and targets. Scope fixture reads and management checks at Express. Deny connected operational assignment, dispatch, assistance actions outside the Phase 1 slice, Quick SOS, responder updates and resolution on existing routes and aliases. Denial applies to direct API access and valid callers including Admin when the action belongs to Phase 2 or later. UI and mobile controls must also respect the boundary. T14 proves denial with zero operational writes or downstream dispatch/delivery. Keep synthetic assignment fixtures, recommendations, operational assignments, dispatch and actual rescue separate in records and UI labels.

**Evidence terminology.** “Local saved” requires verified durable persistence. “Pending retry” is a queue state. “Submitted” records a transmission attempt. “Backend received” requires a validated receipt for the committed record. Authorized status readback is a subsequent check. During an outage, show locally saved/pending retry only when persistence is verified. If persistence fails, show delivery failure without a save or acknowledgement claim. If a commit might have occurred before a lost response, keep it unconfirmed and reconcile the same ID. Recipient acknowledgement, dispatch and actual rescue each require separate evidence. Expose unsupported or unverified features as unavailable or explicitly simulated under the approved release policy. Maintain the existing future-phase code within its ownership boundaries.

## 4. Implementation tasks

Task references use IDs from the SRS. The status in each evidence line is a planning assessment of the work package. “Broken” source paths are identified under “Partial” where a reusable component exists. Unit and integration tests below are required future checks. Any new paths are proposed and await design approval.

### 1A · Authentication and API Foundation

<a id="p1a-01"></a>

#### P1A-01 · Draft the interface catalog and obtain G-04 review
- **Description and requirements** — Confirm source/consumer ownership and approve version, aliases, DTOs and rollout. FR-API-01, FR-API-02, FR-INTG-01, NFR-INTEROP-01, NFR-INTEROP-02, NFR-MAINT-01.
- **Evidence and files** — Blocked by OD-15. Nine mounted routers and existing repo adapters support inventory. Inspect `backend/src/app.ts`, `backend/src/routes/`, `docs/API.md`, `docs/STATUS_LIFECYCLE.md`, `dashboard/src/lib/api.ts`, `mobile-app/lib/core/constants/api_paths.dart` and `backend/src/integrations/routing/`.
- **Dependencies and approach** — Read-only inventory and documentation-only drafting can precede G-04 and G-08 within separately authorized preparation. Mark the catalog and fixtures **DRAFT**. Apply OD-01/02/03/14/15 and record every method, alias, current producer/consumer version, retry and bound scope, including reports/incidents/emergencies, teams/assignments, sync, weather, assistance, closures, routing and conditional Python/ML and gateway consumers. Specify proposed version namespace, endpoint ownership, pagination, status, authoritative time, credentials, permissions, nullable location, receipts and error/retry contracts. Plan same-revision adoption of credential changes, additive compatibility where safe and retirement only after consumer sign-off. Prevent legacy identity paths from bypassing the new boundary.
- **Acceptance and tests** — **Acceptance** — Draft acceptance requires a complete route and consumer inventory, versioned draft fixtures, and a technical review listing unresolved assumptions. Contract approval requires a separate G-04 record with owner disposition, producer/consumer agreement and the approved catalog, fixtures and rollout versions. **Unit** — Fixture/schema consistency and unique operation mapping. **Integration** — Compare all mounted routes with the inventory, validate representative old and new clients against fixtures, account for each alias and gated path.
- **Security, risk and proof** — Include auth/field policy and no secret-bearing fixture. Risk of implicit consumers breaking or inheriting a weaker alias. Keep signed catalog, traceability, Git snapshot and fixture/coverage diff.

<a id="p1a-02"></a>

#### P1A-02 · Validate requests, responses and errors at the API boundary
- **Description and requirements** — Implement common validation and failure contracts in Express. FR-INTG-02, FR-INTG-04, FR-API-02, FR-API-04, NFR-SEC-03, NFR-MAINT-01.
- **Evidence and files** — Partial. Zod validators, a JSON body limit and `requestId` envelope are reusable. `backend/src/app.ts`, `backend/src/validators/incident.validator.ts`, `backend/src/middleware/errorHandler.ts`, `backend/src/utils/errors.ts`, `backend/tests/validation.test.ts`. Proposed shared response schemas for enabled endpoints.
- **Dependencies and approach** — Approved catalog and fixtures from P1A-01/G-04 and explicit G-08 authorization under OD-15. Keep thin controllers and injectable services. Apply the same validation and authorization boundary to canonical routes and retained aliases. Define exact field and enum handling, bounded query/filter payloads, valid timestamps, 400/413, auth, conflict, throttling and dependency error classifications under the approved contract. Validate serialization via shared schemas and return fail-closed errors for invalid server data. Publish fixtures for later consumer work.
- **Acceptance and tests** — **Acceptance** — Enabled methods return the versioned success or error envelope, with stable request ID and approved retry classification. Invalid input has zero protected side effects. **Unit** — Size, fields, enums, time, shape, projection and error mapping. **Integration** — Supertest canonical/alias parity, parser failure, thrown dependency failure, malformed DTO and consistent contract errors.
- **Security, risk and proof** — Redact parser/internal failures and forbid transport success from proving a write. Risk of accidental legacy coercion. Retain route diff and redacted request/response and side-effect assertions.

<a id="p1a-03"></a>

#### P1A-03 · Implement citizen credentials and password storage
- **Description and requirements** — Add citizen self-registration and real proof before token issuance. FR-CIT-01, NFR-SEC-01, NFR-SEC-02, NFR-SEC-05, NFR-SEC-08.
- **Evidence and files** — Missing credential proof. Reuse active-user lookup and controller/router architecture. `backend/src/controllers/auth.controller.ts`, `backend/src/routes/auth.routes.ts`, `backend/src/validators/auth.validator.ts`, `backend/src/config/env.ts`, `backend/tests/auth.test.ts`. Proposed password/identity service. Schema comes from P1B-02.
- **Dependencies and approach** — P1A-02, P1B-02, OD-02/14/15/17. Normalize and uniquely enforce identity per approved policy. Use the approved salted password KDF and profile, identity confirmation and account states, with server-assigned CITIZEN role. Migrate the old token endpoint to approved proof or retire it on the coordinated cutover. Existing users follow approved enrollment/recovery. Separate account creation from session issuance tests while releasing them together with P1A-04.
- **Acceptance and tests** — **Acceptance** — A valid lifecycle persists exactly one citizen account and valid login requires stored credential proof. Missing/invalid/inactive identity and requested role escalation return no session. **Unit** — Normalization, different salts, correct/incorrect verification, public-projection and input validation. **Integration** — Registration, concurrent duplicate identity on MySQL, normalized login, invalid credentials and rejection of ID-only sessions across retained routes.
- **Security, risk and proof** — No plaintext, secret logs, public credential fields or deployable test credentials. Risk of account enumeration and duplicate email collisions. Capture uniform public failures, database constraint evidence and redacted hash-profile review.

<a id="p1a-04"></a>

#### P1A-04 · Implement revocable sessions and delegated provisioning
- **Description and requirements** — Issue and validate expiring JWTs, enforce current roles and revoke sessions. Allow Admin provisioning of responders and bounded grants. FR-CIT-01, FR-ADM-08, FR-DASH-02, NFR-SEC-01, NFR-SEC-05, NFR-SEC-07, NFR-SEC-08.
- **Evidence and files** — Partial. JWT helper verifies HS256/expiry and middleware enforces coarse roles. Current role claims outlive account changes and no provisioning path was found. `backend/src/utils/token.ts`, `backend/src/middleware/authenticate.ts`, `backend/src/types/auth.types.ts`, `backend/src/controllers/auth.controller.ts`, `backend/tests/auth.test.ts`. Proposed account/grant service and routes.
- **Dependencies and approach** — P1A-03, P1B-02, OD-02/14/15/17. Bind tokens to revocable server-side session identity and current account/grant checks. Use approved lifetime and browser/mobile session handling. Implement protected `/me` and logout. Provide controlled Admin bootstrap and permission-checked Admin provisioning of Operator and Responder accounts, with account status and team/grant updates. Operators receive explicit functions/jurisdiction with no authority to set roles or provision accounts. Use P1B-03 for resource scope and P1B-06 for protected audit.
- **Acceptance and tests** — **Acceptance** — Valid login issues a scoped expiring session. Logout, expiry, disablement or grant changes take effect as specified; Admin can provision restricted Operator and Responder accounts under the grant policy. The controlled Admin bootstrap procedure is independently verified. Unauthorized actors cannot add principals or grants. **Unit** — Token claims, clock, revocation, role/action rules. **Integration** — Credential-to-session to logout, revoked and stale grants across two requests, provisioning and denial of Operator/citizen changes, and dependency failure with no authorization.
- **Security, risk and proof** — Prevent self-escalation and authority assignment from request claims. Risk of stale tokens or inappropriate bootstrap. Retain a role/action replay transcript and redacted lifecycle/DB results.

<a id="p1a-05"></a>

#### P1A-05 · Implement verified-email password recovery
- **Description and requirements** — Recover citizen access through an approved, verified mailbox. FR-CIT-01, FR-INTG-04, NFR-SEC-02, NFR-SEC-05, NFR-SEC-08, NFR-SEC-09.
- **Evidence and files** — Missing and provider-blocked. Current auth routes have no recovery path. `backend/src/routes/auth.routes.ts`, `backend/src/controllers/auth.controller.ts`, `backend/src/validators/auth.validator.ts`, `backend/src/config/env.ts`. Proposed recovery service and email adapter under `backend/src/integrations/`.
- **Dependencies and approach** — P1A-04, P1B-02, OD-02/14/15/17, authorized provider, test mailbox and sender identity. Store an expiring one-time token digest. Consume it atomically with the password update and required session revocation. Use Stage A synthetic recovery fixtures with connected recovery closed. P1B-06 supplies the approved audit and reset throttling for Stage B. Keep provider event and user completion separate and publish an approved generic response without account enumeration.
- **Acceptance and tests** — **Acceptance** — Stage A verifies synthetic proof, error handling and the closed recovery gate. Stage B verifies the approved mailbox, single-use reset, invalidation, denied/failed attempts, throttling and redacted audit evidence before final acceptance. **Unit** — Digest lifetime, approved public messaging and provider result mapping. **Integration** — Concurrent redemption, test mailbox receipt, provider outage and expired/replayed link. Verify no unauthorized side effect.
- **Security, risk and proof** — Keep links, tokens and credentials out of logs, browser analytics and reports. Risk of recovery takeover or false delivery claim. Retain redacted mailbox evidence and atomicity/expiry test results.

### 1B · Backend and Database Reliability

<a id="p1b-01"></a>

#### P1B-01 · Distinguish liveness from MySQL readiness
- **Description and requirements** — Verify the actual Express-to-Prisma-to-MySQL connection and deployment config. FR-INTG-03, FR-INTG-04, NFR-SEC-02, NFR-OBSERV-01, NFR-DATA-03.
- **Evidence and files** — Partial, live DB unverified. `backend/src/routes/health.routes.ts` reports process status and `backend/src/db/client.ts` exposes a DB probe. Also review `backend/src/server.ts`, `backend/src/config/env.ts`, `backend/.env.example`, `backend/tests/{health,database}.test.ts` and the MySQL integration suite.
- **Dependencies and approach** — P1A-01/G-04, G-08, OD-15/16/17 and early G-09 MySQL readiness. P1E-01 is later. Add bounded readiness checking for DB and required schema compatibility while retaining liveness behavior. Fail readiness with a correlation reference and no connection secrets. Verify startup/recovery on the approved topology. Coordinate `app.ts` changes after P1A-02 if mount composition changes.
- **Acceptance and tests** — **Acceptance** — Running process can show liveness with failed readiness, then recover readiness after actual DB/schema recovery. **Unit** — Injected success, timeout, mismatch and config guards. **Integration** — Live healthy/wrong-schema/disconnected/recovered MySQL, process health and truthful 503 readiness. No false report receipt during failure.
- **Security, risk and proof** — Separate test credentials and never log DSNs. Risk of accepting liveness as readiness. Retain sanitized HTTP sequence, Prisma probe result and DB target identity.

<a id="p1b-02"></a>

#### P1B-02 · Approve, rehearse and apply the versioned migration chain
- **Description and requirements** — Supply the identity, grant, location, dedupe and audit persistence prerequisites. FR-API-03, FR-API-04, NFR-INTEROP-02, NFR-DATA-03.
- **Evidence and files** — Blocked by OD-16. Live state unverified. Eight existing models and only `0_init` tracked. `backend/prisma/schema.prisma`, `backend/prisma/migrations/`, `backend/prisma/seed.ts`, `backend/tests/integration/mysql.integration.test.ts`.
- **Dependencies and approach** — P1A-01/G-04, P1B-01, early G-09, G-05/G-08 and OD-02/03/14/15/16. Before physical edits, approve exact schema/SQL proposal, foreign keys/indexes, data maps, rollout ordering, backups and rollback or forward recovery. Rehearse exact candidate migration in a disposable copy under OD-16, then approve application to the authorized target. Favor expand/backfill/validate and delayed tightening, preserve all legacy incidents/history, retain uncertain location provenance for reviewed remediation, and plan compatibility or controlled cutover across app versions. A failed rehearsal halts rollout.
- **Acceptance and tests** — **Acceptance** — Empty and representative legacy databases reach the expected schema, equivalent required rows and relationships survive, constraints enforce the contract, drift is accounted for and tested recovery reconciles data. **Unit** — Pure backfill mapping and unknown-location/identity cases. **Integration** — Prisma deployment, legacy upgrade, new and previous client compatibility or cutover proof, DB constraints, injected interruption and restore/forward replay reconciliation.
- **Security, risk and proof** — No destructive reset, row deletion to make a migration pass or production `db push`. Restrict backups and test access. Risk of irreversible data loss or incorrect provenance relabeling. Retain reviewed checksums, row counts, FK/uniqueness reports, backup/restore logs and owner sign-off.

<a id="p1b-03"></a>

#### P1B-03 · Enforce resource and field grants
- **Description and requirements** — Enforce owner, assignment, jurisdiction and function scope at query and serialization boundaries. FR-ADM-01, FR-ADM-08, FR-DASH-02, NFR-SEC-01, NFR-SEC-04, NFR-SEC-07, NFR-PRIV-01, NFR-PRIV-05.
- **Evidence and files** — Partial with broken reads. Optional auth and coarse rescue guards are present. Incident and assignment projections carry sensitive fields. `backend/src/routes/{incidents,rescueAssignment,assistance}.routes.ts`, `backend/src/services/{incident,rescueAssignment,assistance}.service.ts`, `backend/src/middleware/authenticate.ts`. Existing incident and rescue tests.
- **Dependencies and approach** — P1A-04, P1B-02, OD-02/03/14/15. Scope queries, totals, detail/history, maps, evidence references, writes and aliases before serialization. Default deny. Allow exact coordinates only to owner, current assigned responders, scoped Operators and authorized audited Admins. Revocation and reassignment take effect at the server. Inventory secondary paths including sync and public summaries. Permit only explicit approved public projections. Keep Admin precise-location access closed for Stage A. P1B-06 consumes Stage A evidence, then supplies the protected audit connection for Stage B.
- **Acceptance and tests** — **Acceptance** — Stage A proves default-deny behavior, safe projections and reassignment denial with synthetic fixtures, with Admin precise-location access disabled. Stage B proves authorized Admin precision access and its audit record, plus attributable denials. Final acceptance requires both stages. **Unit** — Allow/deny and field projection table. **Integration** — Two owners, teams and jurisdictions plus Admin and anonymous across list, detail, mutations, history, assignments and aliases.
- **Security, risk and proof** — Scope before fetching or disclosure. Check query parameters, thumbnail references, counts and caches. Risk of granting access through an adjacent route. Retain a sanitized row-by-role matrix with denial and audit assertions.

<a id="p1b-04"></a>

#### P1B-04 · Commit incident, provenance and replay-safe receipt
- **Description and requirements** — Persist an authenticated standard report and initial history, validate location, and return verifiable commit evidence. FR-INTG-02, FR-INTG-04, FR-API-04, NFR-SEC-03, NFR-PRIV-01, NFR-PRIV-05. Supports later FR-CIT and FR-LOC flows.
- **Evidence and files** — Partial. `backend/src/services/incident.service.ts` already creates report/history transactionally and handles duplicate keys, with different sequential and race-path comparisons. `backend/src/controllers/incident.controller.ts`, `backend/src/validators/incident.validator.ts`, `backend/src/services/sync.service.ts` for compatibility review, `backend/tests/incidents.test.ts` and MySQL integration suite. Data structures supplied by P1B-02.
- **Dependencies and approach** — P1A-02/04, P1B-02/03, OD-03/15/16. Normalize an actor-scoped submission ID and canonical immutable payload for conflict comparison. Use the same scoped lookup and conflict checks on replay and transaction races. Store stable server time and report/receipt identity, commit state and replay outcome. Distinguish incident status from receipt state. Preserve GPS/manual/last-known source, supplied capture time/accuracy and explicit unavailable state. Apply location-dependent action gating. Keep historical uncertainty intact. Reconcile already-committed keys safely through throttling under P1B-06.
- **Acceptance and tests** — **Acceptance** — Persistence contains one report and its initial history. Equal retry returns the original committed result with correct replay outcome. Incompatible payload returns structured conflict. No receipt on failed transaction. Missing location stays missing. **Unit** — Comparison, normalized location, receipt invariants and conflict mapping. **Integration** — Concurrent same/different actor and payload, simulated lost response after commit, restart/retry, transaction rollback, provenance readback and no invalid dispatch eligibility.
- **Security, risk and proof** — A key must never reveal another actor’s receipt. Risk of duplicate creation, misleading success or incorrect exact location. Retain MySQL counts and redacted stable ID/time comparison for first success, replay and conflict.

<a id="p1b-05"></a>

#### P1B-05 · Align scoped reads, filters, pagination and transitions
- **Description and requirements** — Publish predictable list/status/history behavior for clients. FR-ADM-01, FR-INTG-02, FR-API-02, NFR-SEC-03, NFR-INTEROP-02.
- **Evidence and files** — Partial. Report filters exist, dashboards send mismatched keys and the overflow cursor can skip a row. Status updates have reusable history transactions with a stale-read risk. `backend/src/validators/incident.validator.ts`, `backend/src/services/incident.service.ts`, `backend/src/services/rescueAssignment.service.ts`, `backend/src/controllers/incident.controller.ts`, incident/lifecycle/rescue suites.
- **Dependencies and approach** — P1A-02, P1B-03/04, OD-02/15. Apply approved filter names and stable compound order, with a cursor anchored to the last returned row. Bind it to scope and filters. Apply compare-and-update or approved transaction protection to the Phase 1 fixture transitions. Preserve consistent history and conflict behavior for the foundation and hand off the operational lifecycle to Phase 2. Survey adjacent closure/assistance pagination against compatibility fixtures and address only approved enabled scope.
- **Acceptance and tests** — **Acceptance** — Scoped pages include every expected record once with stable ties. Aliases preserve meaning. Conflicting updates cannot publish inconsistent history. **Unit** — Cursor validation and transition decisions. **Integration** — Multi-page/tied data, bad filters/cursors, grants and two competing updates on MySQL.
- **Security, risk and proof** — Prevent cursor/sort leaks across grants. Risk of silently skipping cases or accepting stale writes. Retain ordered fixture IDs and before/after transition-history counts.

<a id="p1b-06"></a>

#### P1B-06 · Add protected audit, request correlation and quotas
- **Description and requirements** — Secure the audit trail and enforce approved abuse limits and emergency reconciliation. FR-INTG-04, NFR-SEC-02/04/07/09, NFR-OBSERV-01, NFR-AUD-03.
- **Evidence and files** — Partial for incident history and correlation, missing comprehensive audit and rate enforcement. `backend/src/middleware/{requestId,errorHandler}.ts`, `backend/src/app.ts`, `backend/src/db/client.ts`, auth/report/assignment services and approved audit/limit components.
- **Dependencies and approach** — P1A-02/04, P1A-05 Stage A, P1B-02, P1B-03 Stage A, P1B-04/05, G-06 and OD-02/14/15/17/19. P1B-06 does not depend on final acceptance of A05 or B03. Bound untrusted correlation IDs and propagate safe IDs. Record §13.1 events for enabled paths, including auth and recovery failures, denials, database/API failures, role/grant and administrative changes, precise data access, submissions/replays and scoped transitions. Capture actor or service, operation, affected reference, outcome, time, correlation and reason or evidence where required. Protect audit records against tampering, limit access, record audit queries and apply retention. Use atomic quota counting on approved keys and reset windows. Enforce the OD-19-approved maxima of five failed logins per 15 minutes, three reset requests per account per hour and ten new emergency submissions per authenticated user per 10 minutes. Apply explicit throttle outcome and safe retry guidance, preserving reconciliation of accepted keys. Flag suspicious activity for authorized review. Review logs/metrics and failure behavior for enabled dependencies.
- **Acceptance and tests** — **Acceptance** — The first excess distinct request is visibly limited, accepted replay returns its original receipt, and every required event has protected metadata without sensitive payload. Complete Stage B with P1A-05 and P1B-03 using T15 before those paths are accepted or activated in connected mode. **Unit** — Quota window/key boundaries, correlation normalization and redaction. **Integration** — Concurrent threshold crossing, window expiry, accepted retry after limit, log/audit access denial, storage failure and sanitized correlated traces.
- **Security, risk and proof** — Make throttling visible and account for real emergency traffic without overstating delivery. Protect exact coordinates, tokens and audit sink credentials. Verify client builds and tracked configuration contain no deployed credentials. Verify approved TLS and at-rest protection on enabled paths. Retain boundary/concurrency counts, redacted audit extracts and operational failure traces.

### 1C · Dashboard Development and Integration

<a id="p1c-01"></a>

#### P1C-01 · Gate the Admin Dashboard with genuine authority sessions
- **Description and requirements** — Establish the Admin web entry point and Admin/Operator sign-in. FR-DASH-01, FR-DASH-02, FR-ADM-08, FR-INTG-03, NFR-SEC-08.
- **Evidence and files** — Partial with broken login. `dashboard/src/lib/api.ts` uses fixed identities, browser storage and simulated-session fallback. `dashboard/src/app/{page,layout}.tsx`, `dashboard/src/types/index.ts`, `dashboard/next.config.mjs` and tests are reusable.
- **Dependencies and approach** — P1A-01/04, P1B-03/06, OD-02/14/15/17. Adopt approved cookie/BFF or token transport and origin topology. Add login, authorized route bootstrap and logout. Hold data fetching until identity/grants resolve, clear protected state on expiry/logout/role change and isolate explicit simulation by mode and data source. Freeze the approved shared web transport before splitting client work.
- **Acceptance and tests** — **Acceptance** — Admin and permitted Operator sign in with real proof. Other roles, direct unauthorized navigation and outage yield no protected data or simulated operational session. **Unit** — State, role handling and response parsing. **Integration** — Browser login/logout/expiry, route navigation, correct origin and negative role cases with Express.
- **Security, risk and proof** — Verify approved cookie/token storage, CSRF if cookie-based, CORS if cross-origin, anti-cache behavior and absence of credentials in client logs. Risk of early reads and stale sessions. Retain browser traces showing request ordering and session invalidation.

<a id="p1c-02"></a>

#### P1C-02 · Integrate scoped incident overview and review
- **Description and requirements** — Present Admin/Operator incident list, filters, permitted detail/history and approved review actions. FR-ADM-01, FR-ADM-08, FR-ADM-11, FR-INTG-02/03/04, FR-DASH-02.
- **Evidence and files** — Partial. Existing listing, map, modal and freshness markers are useful. Fetching, pagination, fallback and provenance are unreliable. `dashboard/src/app/page.tsx`, `dashboard/src/lib/{api,freshness,mockData}.ts`, `dashboard/src/components/{IncidentDetailModal,MapComponent,Badges}.tsx`, `dashboard/src/types/index.ts`.
- **Dependencies and approach** — P1C-01, P1B-05, OD-01/02/14/15. Traverse scoped server pages, load authorized detail/history and validate approved fixture action readback. Operational verification, rejection and resolution remain Phase 2. Separate loading, empty, stale/offline, unavailable and error states. Carry backend provenance into cards/maps/modals. Keep any enabled demo synthetic and visibly simulated. Gate out-of-phase provider/field data by availability and provenance.
- **Acceptance and tests** — **Acceptance** — Operator sees only permitted fields and jurisdiction, with stable filters and case history. Timeout/malformed response cannot become current data or show committed action. **Unit** — Field and envelope parsing, paging/error/freshness state, and permissions. **Integration** — Browser real list/detail/history and scoped review, multi-page, viewport/reflow and focus checks, stale/outage with no silent data replacement.
- **Security, risk and proof** — Mask unauthorized coordinates/evidence independently of UI layout. Risk of stale or simulated emergency information presented as live. Retain browser state captures and matching API/redacted denial evidence.

<a id="p1c-03"></a>

#### P1C-03 · Integrate management and assignment foundations
- **Description and requirements** — Provide Admin user, Operator, team and responder management and a bounded synthetic assignment-record fixture. FR-ADM-08, FR-DASH-02, FR-INTG-03/04, NFR-SEC-01/07, NFR-AUD-03.
- **Evidence and files** — Partial. `dashboard/src/components/IncidentDetailModal.tsx` creates assignments. `dashboard/src/lib/api.ts` lists teams and calls assignments. Account/grant administration is missing. Proposed management components under `dashboard/src/app/`. Backend APIs owned by P1A-04/P1B-03/05/06.
- **Dependencies and approach** — P1C-02, OD-01/02/03/14/15. Wire allowed account/team actions, including responder invitations, Operator grants, account state and membership. Exercise assignment-record scope and eligibility with a bounded, approved synthetic fixture and display its validated result. Apply Phase 2 isolation and T14. Keep fixture records separate from operational assignment and dispatch. Share `page.tsx`, API and modal changes sequentially with P1C-02.
- **Acceptance and tests** — **Acceptance** — Admin can manage approved accounts/teams and validate the approved synthetic assignment boundary with an audit record. Delegated Operator actions stay in scope, and direct calls cannot mutate roles/policies or ungranted records. **Unit** — Management role/action rendering, validation and assignment response states. **Integration** — Real browser CRUD actions as authorized, direct Express denial, assignment guard, receipt/readback and audit verification.
- **Security, risk and proof** — Keep credentials out of UI storage/provisioning logs and apply grant checks server-side. Risk of broad delegation or implying dispatch. Retain sanitized role and assignment/audit transcripts with exact visible labels.

<a id="p1c-04"></a>

#### P1C-04 · Build the separate Rescue Team Dashboard foundation
- **Description and requirements** — Add responder sign-in, authorized assigned list/detail and allowed location. Define progress and field-update handoff. FR-DASH-01, FR-INTG-03/04, NFR-SEC-01/04/08, NFR-PRIV-05. Full activated work retains Phase 2 IDs FR-DASH-03 and FR-RES.
- **Evidence and files** — Missing shell. Existing `backend/src/routes/rescueAssignment.routes.ts`, `backend/src/services/rescueAssignment.service.ts` and `backend/prisma/schema.prisma` provide assignment source but current reads are overbroad. Create a distinct approved Next.js App Router entry and responder-only UI (proposed `dashboard/src/app/rescue/` if shared deployment is approved). Reuse approved transport and presentation components with responder projections.
- **Dependencies and approach** — P1C-01, P1B-05/06, OD-02/03/14/15/17. Require genuine RESPONDER account and current team grant. Use scoped, synthetic assigned-case fixtures before connected demonstration approval. Gate progress/field-update writes behind the Phase 2 boundary and reject unapproved writes server-side. Handoff specifies allowed transition and field DTOs, actor/time/correlation, data minimization, current-team write checks and distinct acknowledgement/recommendation/resolution state. Record the Phase 2 acceptance handoff for authorized progress/update, validation, conflict and denial immediately after reassignment.
- **Acceptance and tests** — **Acceptance** — The second web entry point admits authorized responders and returns only current assigned list/detail and allowed coordinates, clears stale views after reassignment, and accurately represents unavailable actions. **Unit** — Role bootstrapping, projection and feature gating. **Integration** — Real responder browser/API with two teams, wrong-role direct navigation, unauthorized ID, reassignment and protected Phase 2 write denials. Record the future progress/field matrix for the handoff.
- **Security, risk and proof** — Deny lateral access through list, detail, map, cached session and direct mutations. Risk of a single unrestricted surface or retained access. Keep deployment/entry inventory and cross-team browser/API evidence.

### 1D · Flutter Integration

<a id="p1d-01"></a>

#### P1D-01 · Connect Flutter citizen registration, login and recovery
- **Description and requirements** — Add citizen auth UI, logout, verified-email reset and token injection. FR-CIT-01, FR-INTG-03/04, NFR-SEC-02/05/08.
- **Evidence and files** — Missing wired flow. `mobile-app/lib/main.dart` and `app.dart` open Home, while `data/remote/api_client.dart` has a token setter. Review `core/config/app_config.dart`, `core/constants/api_paths.dart`, `core/errors/app_exception.dart`, Android manifest and new proposed `lib/features/auth/` and session/storage adapter.
- **Dependencies and approach** — P1A-05, P1B-06, OD-02/14/15/17. Inject the authenticated client from app composition. Store session under approved platform policy, recheck on entry, clear private state on expiry and account change, and honor connected-mode secure transport. Keep demo isolated. Show actionable failure and verified recovery state without revealing account existence.
- **Acceptance and tests** — **Acceptance** — Citizen can register, sign in, reset and sign out via Express. Failed/expired/revoked sessions and prohibited role show no protected reads. **Unit** — Token lifecycle and contract error mapping. Widget tests for form, expiry and logout. **Integration** — Flutter-to-Express auth on approved target and test mailbox. Verify local logout, revocation and no prior-account state.
- **Security, risk and proof** — Prevent token leaks in storage/logging, invalid secure transport and mixed-account data. Retain device transcript and redacted backend auth events.

<a id="p1d-02"></a>

#### P1D-02 · Preserve GPS, manual and unavailable location
- **Description and requirements** — Reuse location choice while removing fabricated or inferred location/time at serialization boundaries. FR-INTG-02, NFR-SEC-03, NFR-PRIV-01/05. Supports later FR-CIT and FR-LOC requirements.
- **Evidence and files** — Partial. `mobile-app/lib/services/location_service.dart`, `models/location_snapshot.dart`, `features/report_emergency/{report_emergency_controller,report_emergency_screen}.dart` already support permission, GPS/last known and manual coordinates. `data/remote/remote_emergency_repository.dart` currently injects fallback coordinates and infers some readback provenance.
- **Dependencies and approach** — P1D-01, P1B-04, OD-03/14/15. Preserve purpose and permission prompts. Validate confirmed manual input, use last-known data only after explicit user confirmation, and encode absent coordinates as `LOCATION_UNAVAILABLE` without inventing coordinates, accuracy, source or timestamps. Suppress maps for insufficient provenance and honor server projection on readback.
- **Acceptance and tests** — **Acceptance** — GPS/manual round-trip with correct metadata. User can decline permission and continue according to policy. Unavailable/legacy uncertain cases render clearly with no fabricated pin. **Unit** — DTO round-trip, coordinate bounds, source/time/null combinations and widget permission flow. **Integration** — Real target GPS/denial/disabled services and manual/unavailable MySQL readback fixtures.
- **Security, risk and proof** — Limit collection and disclosure to reporting purpose. Apply the approved retention policy to device caches. Risk of wrong incident position or overcollection. Retain redacted DTO, storage projection and device state evidence.

<a id="p1d-03"></a>

#### P1D-03 · Verify standard-report integration, receipts and safe retry
- **Description and requirements** — Exercise persistence and reconciliation using a bounded standard-report integration fixture. FR-INTG-02/04, FR-API-04, NFR-SEC-03/09, NFR-PRIV-01. Supports later FR-CIT/FR-SOS workflows.
- **Evidence and files** — Partial with broken receipt handling. `mobile-app/lib/data/remote/{api_client,remote_emergency_repository}.dart`, `data/local/local_report_store.dart`, `models/{emergency,sync_state}.dart`, report controller/screen and `core/errors/app_exception.dart`. Existing retry reuses IDs. Native persistence can swallow writes and Web storage is in-memory.
- **Dependencies and approach** — P1D-01/02, P1B-04/06, OD-01/03/14/15. Keep one stable account-scoped logical key per report intent, protect against repeated/in-flight submission and keep same payload/key for ambiguous retries. Require expected envelope, matching logical ID, valid persisted central ID, committed state, server receipt timestamp and replay outcome. Separate validation/auth/conflict/throttle from outage and unknown outcomes. Surface storage failure honestly and claim durable save only on supported, successful writes. Gate Quick SOS, provider delivery, auto-sync and offline durability under their phases.
- **Acceptance and tests** — **Acceptance** — Valid receipt moves to backend received. Extra taps and retry after lost response return one report. Bad acknowledgement stays unconfirmed. Permanent errors and outage are distinguishable. Storage failure never appears saved. **Unit** — Missing/mismatched IDs, timestamps, false envelope, replay states, stable key, app error classes and write failure. **Integration** — Flutter-to-MySQL smoke, HTTP timeout after commit, retry/readback, duplicate taps and backend unavailable. Verify count and UI copy.
- **Security, risk and proof** — Partition pending data by account and apply approved retention. Risk of false receipt, duplicate or hidden loss. Retain redacted response fixtures, UI states and database counts for each outcome.

<a id="p1d-04"></a>

#### P1D-04 · Reconcile My Reports with server-backed status
- **Description and requirements** — Exercise authenticated own-history, status and detail integration against the approved phase fixtures while preserving truthful local pending state. FR-CIT-01, FR-INTG-02/03/04, NFR-SEC-04, NFR-PRIV-05.
- **Evidence and files** — Partial. `mobile-app/lib/features/my_reports/{my_reports_controller,my_reports_screen}.dart`, `features/incident_details/incident_details_controller.dart`, `data/remote/remote_emergency_repository.dart`, `data/repositories/emergency_repository.dart`, `models/emergency.dart`. Current My Reports is local and detail favors local snapshots.
- **Dependencies and approach** — P1D-03, P1B-05. Fetch scoped paginated server list and detail, map status exactly and merge with local pending by authorized IDs. Use authoritative server time/status, distinguish stale cached status and unknown enums, and clear on account change. Preserve explicit retry as a separate action.
- **Acceptance and tests** — **Acceptance** — Receipt links to an own report, refresh shows authorized server status/history, pending entries stay distinct and unauthorized users see no other records. **Unit** — Status mapping, pagination, merge, stale and account-change behavior. **Integration** — Citizen A submit and read, authorized status update readback, citizen B denial and offline refresh with preserved pending state.
- **Security, risk and proof** — Protect caches and ensure an expired session cannot read a different account’s data. Risk of reporting stale status as current. Retain a report timeline, redacted API logs and account isolation results.

### 1E · Complete Integration and Testing

<a id="p1e-01"></a>

#### P1E-01 · Establish a reproducible integrated test environment
- **Description and requirements** — Pin one revision, synthetic fixture manifest and approved test targets for Express/MySQL and all clients. FR-INTG-01/03, FR-API-01/03, NFR-PRIV-02, NFR-MAINT-01, NFR-DATA-03.
- **Evidence and files** — Partial fixtures, not verified as an isolated integrated environment. `backend/tests/integration/mysql.integration.test.ts`, `dashboard/src/test/live-backend-verification.test.ts`, `mobile-app/test/remote/live_backend_integration_test.dart`, module package manifests/locks, approved test harness and fixture locations.
- **Dependencies and approach** — P1A-01/G-04, P1B-02, early G-09 record, OD-14/15/16/17 and test mailbox. Build the later integrated harness from the early environment record. Pin tools/configs, detect the approved disposable DB, explicit origins, approved device/browser targets and provider sandbox. Use labeled synthetic users/incidents and explicit opt-in live checks. A requested live verification fails closed on missing prerequisites. Configure separate client and service credentials and retain safe diagnostics.
- **Acceptance and tests** — **Acceptance** — A clean setup identifies exact versions, destinations and fixture provenance. Connected verification cannot silently skip or write to an unintended target. **Unit** — Target validation, fixture ownership and opt-in guards. **Integration** — Known disposable target succeeds, missing or wrong targets stop safely before protected writes, and network traces show clients use Express only.
- **Security, risk and proof** — No real personal data without explicit approval. No credentials in reports. Risk of false-green or wrong destination. Retain manifest, sanitized runner configuration, setup commands and start/health evidence.

<a id="p1e-02"></a>

#### P1E-02 · Run integrated contract, negative and regression suites
- **Description and requirements** — Verify all shared contracts, roles, failure cases and compatibility on the assembled revision. All 31 criteria, with emphasis on FR-API-01–04, FR-INTG-01–04, NFR-SEC-01–05/07–09 and NFR-PRIV-01/05.
- **Evidence and files** — Partial suites for existing clients and backend. Audit T1–T5 identifies skips, fallback and missing browser/responder coverage. `backend/tests/`, `dashboard/src/test/`, `mobile-app/test/` and approved responder/browser suite.
- **Dependencies and approach** — P1E-01 and integrated G-09 readiness, P1A-05/P1B-03 Stage B, P1B-06, P1C-02/03/04 and P1D-04. Run locked builds and tests, contract fixtures, database migration/idempotency and permission/field matrix across canonical and retained paths. Capture consumer compatibility for adjacent gated endpoints. Fix regressions within the approved subphase ownership and rerun impacted suites on the final SHA.
- **Acceptance and tests** — **Acceptance** — All required cases in §7 produce expected evidence on one revision. Skips, failures and linked fixes are explicit. **Unit** — Execute all task-level suites plus previously working behavior. **Integration** — Real test-host contract, DB recovery, browser/device grants and error-path checks, safe failure of disabled/gated surfaces.
- **Security, risk and proof** — Use approved synthetic identities and redact traces. Risk of false coverage via mocked live paths or partial regression runs. Keep command output, versioned fixtures, counts and rerun logs.

<a id="p1e-03"></a>

#### P1E-03 · Execute end-to-end acceptance and assess Phase 1 exit
- **Description and requirements** — Prove connected journeys and record decision, release limits and Phase 2 dependencies. Covers all 31 IDs in §5.
- **Evidence and files** — No integrated passing evidence exists. Use approved browser/device and DB suites, `docs/testing/TEST_REPORT.md` where authorized, and the owner-designated progress tracker.
- **Dependencies and approach** — P1E-02 execution and reviewed scope and approval records. Consolidate §7 and §5 evidence on one SHA, including the T13 journey executed by P1E-02. Compare UI events to server receipt/history/audit and DB counts. Record requested progress statuses, acceptance links, later-phase dependencies and open defects. Owner reassesses readiness from actual results.
- **Acceptance and tests** — **Acceptance** — Every criterion links to a passing run or applicable approved review artifact, critical blockers closed, unresolved defects and deferred requirements explicitly dispositioned, and connected demo/release treated as separate decisions. **Evidence review** — Check manifest completeness and review regressions rerun under P1E-02. **Integration evidence** — Review the completed T13 citizen/Admin/responder journey with real auth, Express/Prisma/MySQL and recorded fail-closed outcomes.
- **Security, risk and proof** — Use redacted synthetic artifacts and accurate operational terminology. Risk of a passing foundation being mistaken for authority release approval. Retain changed files, final SHA, approved OD references, test totals/logs, defect dispositions and signed exit assessment.

## 5. Requirement-to-task traceability

This is the canonical test and evidence matrix for the 31 primary Phase 1 requirements. The primary task is the principal delivery owner for this plan. Other implementation links remain for supporting work. The current acceptance column reproduces SRS revision 1.2 §15.2 verbatim. The historical audit evidence stays in the readiness audit.

**P1E-02 executes verification for every row. P1E-03 consolidates evidence, checks traceability and reviews exit for every row.** Test IDs T01–T15 refer to §7. Each evidence entry specifies a planned artifact. Record actual results only after authorized execution in [TEST_REPORT.md](../testing/TEST_REPORT.md). G-08 applies to implementation throughout. Change-specific gates are listed where they govern the evidence.

| Requirement | Primary task and supporting tasks | Required cases | Expected evidence | Applicable gates | Verification status | Current SRS §15.2 acceptance criteria |
|---|---|---|---|---|---|---|
| FR-CIT-01 | [P1A-03](#p1a-03) · Supporting [P1A-04](#p1a-04), [P1A-05](#p1a-05), [P1D-01](#p1d-01), [P1D-04](#p1d-04) | T01/T02/T10/T15 | Redacted citizen lifecycle, verified mailbox and revoked-session denial. | G-02/06/09 | P1E-02 not run · P1E-03 unverified | Citizen self-registers. Credential-backed login/reset/logout work. Expired, revoked and fraudulent sessions cannot read protected account data. |
| FR-ADM-01 | [P1C-02](#p1c-02) · Supporting [P1B-03](#p1b-03), [P1B-05](#p1b-05) | T03/T09 | Real browser and direct API results for scoped list/detail and denied resources. | G-02/03/04/09 | P1E-02 not run · P1E-03 unverified | The dashboard shall present incidents available to the signed-in authority user according to the approved role and access policy. |
| FR-ADM-08 | [P1B-03](#p1b-03) · Supporting [P1A-04](#p1a-04), [P1C-01](#p1c-01), [P1C-02](#p1c-02), [P1C-03](#p1c-03) | T03/T09/T14 | Direct API role and resource denial matrix with no forbidden change. | G-02/03/04/09 | P1E-02 not run · P1E-03 unverified | The system shall enforce role-based authorization on the server for protected dashboard actions; hiding a control in the user interface alone shall not constitute authorization. |
| FR-ADM-11 | [P1C-02](#p1c-02) | T08/T09 | Browser captures and response trace for loading, empty, stale, offline and error. | G-04/09 | P1E-02 not run · P1E-03 unverified | The dashboard shall provide loading, empty, stale/offline, and error states rather than presenting unavailable data as current. |
| FR-INTG-01 | [P1A-01](#p1a-01) · Supporting [P1E-01](#p1e-01) | T12 | Reviewed producer–consumer contracts, sign-off and matching fixture run. | G-04 | P1E-02 not run · P1E-03 unverified | Each module-to-module interaction shall use an interface approved by the owners of the producing and consuming modules. |
| FR-INTG-02 | [P1A-02](#p1a-02) · Supporting [P1B-04](#p1b-04), [P1B-05](#p1b-05), [P1C-02](#p1c-02), [P1D-02](#p1d-02), [P1D-03](#p1d-03), [P1D-04](#p1d-04) | T04/T07/T08/T10/T12 | Cross-client DTO, enum, source/time and status comparison. | G-03/04/09 | P1E-02 not run · P1E-03 unverified | The system shall keep status, error, timestamp, identity, and provenance semantics consistent across clients and services where those concepts are shared. |
| FR-INTG-03 | [P1C-01](#p1c-01) · Supporting [P1B-01](#p1b-01), [P1C-02](#p1c-02), [P1C-03](#p1c-03), [P1C-04](#p1c-04), [P1D-01](#p1d-01), [P1D-04](#p1d-04), [P1E-01](#p1e-01) | T09/T10/T12 | Three-client network traces show Express routes and server-owned MySQL. | G-04/09 | P1E-02 not run · P1E-03 unverified | Client applications shall obtain central data through approved backend interfaces rather than direct database access. |
| FR-INTG-04 | [P1A-02](#p1a-02) · Supporting [P1A-05](#p1a-05), [P1B-01](#p1b-01), [P1B-04](#p1b-04), [P1B-06](#p1b-06), [P1C-02](#p1c-02), [P1C-03](#p1c-03), [P1C-04](#p1c-04), [P1D-01](#p1d-01), [P1D-03](#p1d-03), [P1D-04](#p1d-04) | T05/T08/T11 | Correlated error and retry results with no false success in clients. | G-04/06/09 | P1E-02 not run · P1E-03 unverified | Documented status and stable error/correlation reach clients, and no failed operation is shown as successful. |
| FR-API-01 | [P1A-01](#p1a-01) · Supporting [P1E-01](#p1e-01) | T12 | Route, alias, consumer and version inventory reviewed against source. | G-04 | P1E-02 not run · P1E-03 unverified | Before a shared API, event, or status contract changes, the project shall identify all existing consumers, including mobile, dashboard, backend, routing, offline retries, and any approved gateway/relay. |
| FR-API-02 | [P1A-01](#p1a-01) · Supporting [P1A-02](#p1a-02), [P1B-05](#p1b-05) | T12/T14 | Compatibility or approved rollout record and fixture results for retained/gated routes. | G-04 | P1E-02 not run · P1E-03 unverified | Changes shall preserve existing report, SOS, assignment, status, routing, and dashboard behavior, or document an owner-approved compatibility/versioning and rollout strategy where preservation is not possible. |
| FR-API-03 | [P1B-02](#p1b-02) · Supporting [P1E-01](#p1e-01) | T06 | Reviewed package, preserved row and constraint report, and recovery output. | G-05/09 | P1E-02 not run · P1E-03 unverified | Migration package includes evidence of preserved records, correct constraints and recoverability. |
| NFR-SEC-01 | [P1B-03](#p1b-03) · Supporting [P1A-03](#p1a-03), [P1A-04](#p1a-04), [P1C-03](#p1c-03), [P1C-04](#p1c-04) | T01/T03/T14 | Anonymous, invalid-role and off-scope read/write denials and permitted controls. | G-02/03/04/09 | P1E-02 not run · P1E-03 unverified | Protected operations and information shall be accessible only to authenticated users and authorized roles under an approved access-control policy. |
| NFR-SEC-02 | [P1A-03](#p1a-03) · Supporting [P1A-05](#p1a-05), [P1B-01](#p1b-01), [P1B-06](#p1b-06), [P1D-01](#p1d-01) | T01/T11/T12 | Redacted repository, build and log inspection and unsafe configuration rejection evidence. | G-02/06/09 | P1E-02 not run · P1E-03 unverified | Credentials, database secrets, and provider keys shall not be embedded in public client code or committed as project data. |
| NFR-SEC-03 | [P1A-02](#p1a-02) · Supporting [P1B-04](#p1b-04), [P1B-05](#p1b-05), [P1D-02](#p1d-02), [P1D-03](#p1d-03) | T04/T08/T11/T12 | Invalid input and provider/relay boundary fixtures for enabled scope, with zero protected side effects. | G-03/04/06/09 | P1E-02 not run · P1E-03 unverified | Inputs received from clients, external providers, or nearby devices shall be validated before use or persistence. |
| NFR-SEC-04 | [P1B-03](#p1b-03) · Supporting [P1B-06](#p1b-06), [P1C-04](#p1c-04), [P1D-04](#p1d-04) | T03/T04/T11/T15 | Field, evidence, configured storage/transport protection and audit checks for enabled data. | G-02/03/06/09 | P1E-02 not run · P1E-03 unverified | Sensitive personal, location, photo, missing-person, compensation, and operational data shall be protected against unauthorized access and disclosure using controls approved for the deployment and data classification. |
| NFR-SEC-05 | [P1A-04](#p1a-04) · Supporting [P1A-03](#p1a-03), [P1A-05](#p1a-05), [P1D-01](#p1d-01) | T01/T02/T15 | Valid proof, ID-only denial, expiry, recovery and revocation records. | G-02/06/09 | P1E-02 not run · P1E-03 unverified | Production authentication shall verify a credential or approved identity proof before issuing a session, support expiration/revocation and recovery, and never grant access from knowledge of a user ID alone. |
| NFR-SEC-07 | [P1B-06](#p1b-06) · Supporting [P1A-04](#p1a-04), [P1B-03](#p1b-03), [P1C-03](#p1c-03) | T03/T11/T14 | Resource scope and quota denials, visible failure and accepted-key reconciliation. | G-02/04/06/09 | P1E-02 not run · P1E-03 unverified | APIs shall apply approved rate/abuse controls, least-privilege resource and jurisdiction checks, and safe failure/monitoring rules for emergency traffic. |
| NFR-PRIV-01 | [P1D-02](#p1d-02) · Supporting [P1B-03](#p1b-03), [P1B-04](#p1b-04), [P1D-03](#p1d-03) | T03/T04/T10 | Permission refusal and permitted collection with scoped location readback. | G-03/04/09 | P1E-02 not run · P1E-03 unverified | The system shall request user permission before accessing protected location information and shall limit location use and disclosure to an approved purpose. |
| NFR-PRIV-02 | [P1E-01](#p1e-01) | T12/T13 | Approved target record, fixture provenance manifest and runner isolation results. | G-09 | P1E-02 not run · P1E-03 unverified | Development and test workflows shall use synthetic data unless real personal data use is specifically authorized and protected. |
| NFR-INTEROP-01 | [P1A-01](#p1a-01) | T12 | Versioned published interfaces with module sign-offs and matching status fixtures. | G-04 | P1E-02 not run · P1E-03 unverified | Shared interfaces and status semantics shall be documented, versioned, and approved by relevant module owners before dependent modules treat them as stable. |
| NFR-MAINT-01 | [P1A-01](#p1a-01) · Supporting [P1A-02](#p1a-02), [P1E-01](#p1e-01) | T12 | Documented producer/consumer boundaries and independent contract-test results. | G-04/09 | P1E-02 not run · P1E-03 unverified | Module boundaries shall permit independent development and integration through documented interfaces rather than unreviewed assumptions. |
| NFR-INTEROP-02 | [P1A-01](#p1a-01) · Supporting [P1B-02](#p1b-02), [P1B-05](#p1b-05) | T06/T12 | Consumer impact and approved version or migration records with recovery evidence. | G-04/05/09 | P1E-02 not run · P1E-03 unverified | API and status changes shall be assessed against existing consumers and preserve behavior or use an approved compatibility/versioning strategy; database changes shall have approved migration, backfill, rollout, and rollback plans before implementation. |
| NFR-OBSERV-01 | [P1B-06](#p1b-06) · Supporting [P1B-01](#p1b-01) | T05/T08/T11/T15 | Redacted correlated failure traces and actionable signals from enabled boundaries. | G-06/09 | P1E-02 not run · P1E-03 unverified | Each central request, synchronization attempt, notification attempt, routing call and approved AI inference shall emit correlation-aware, privacy-safe operational logs/metrics and actionable failure signals without logging secrets or sensitive payloads. |
| FR-DASH-01 | [P1C-04](#p1c-04) · Supporting [P1C-01](#p1c-01) | T09/T10/T13 | Two separately protected Next.js entry points and Flutter citizen workflow traces. | G-02/04/09 | P1E-02 not run · P1E-03 unverified | Exactly two web dashboards are available. Citizen workflows remain in Flutter and access aligns with assigned grants. |
| FR-DASH-02 | [P1A-04](#p1a-04) · Supporting [P1B-03](#p1b-03), [P1C-01](#p1c-01), [P1C-02](#p1c-02), [P1C-03](#p1c-03) | T03/T09/T14 | Admin provisioning and UI/direct API denial of ungranted Operator actions. | G-02/04/09 | P1E-02 not run · P1E-03 unverified | Admin can provision an Operator. Operator cannot provision users, change role/policy or act outside grants. |
| FR-API-04 | [P1B-04](#p1b-04) · Supporting [P1A-02](#p1a-02), [P1B-02](#p1b-02), [P1D-03](#p1d-03) | T07/T08/T12/T14 | Validated receipt, committed row, replay or conflict and no unauthorized write. | G-04/05/09 | P1E-02 not run · P1E-03 unverified | No unauthorized central write or false receipt occurs. Replay returns the original receipt or a documented conflict. |
| NFR-SEC-08 | [P1A-04](#p1a-04) · Supporting [P1A-03](#p1a-03), [P1A-05](#p1a-05), [P1C-01](#p1c-01), [P1C-04](#p1c-04), [P1D-01](#p1d-01) | T01/T02/T09/T15 | Redacted hash/reset inspection and denial of stale or simulated sessions. | G-02/06/09 | P1E-02 not run · P1E-03 unverified | No plaintext or reusable reset credentials, no stale privileges, and no authorization by expired, revoked or simulated sessions. |
| NFR-SEC-09 | [P1B-06](#p1b-06) · Supporting [P1A-05](#p1a-05), [P1D-03](#p1d-03) | T07/T11/T15 | Quota boundary and concurrency results, accepted-key replay and suspicious-activity review. | G-06/09 | P1E-02 not run · P1E-03 unverified | Additional distinct requests are visibly limited. Accepted-key replay reconciles with its original receipt. Suspicious activity is reviewable and no genuine attempt is silently discarded. |
| NFR-PRIV-05 | [P1B-03](#p1b-03) · Supporting [P1B-04](#p1b-04), [P1C-04](#p1c-04), [P1D-02](#p1d-02), [P1D-04](#p1d-04) | T03/T04/T15 | Field projection and audited Admin precision access across both stages. | G-02/03/06/09 | P1E-02 not run · P1E-03 unverified | Only allowed role/resource combinations return precise coordinates. Administrative access is logged. |
| NFR-AUD-03 | [P1B-06](#p1b-06) · Supporting [P1C-03](#p1c-03) | T11/T15 | Protected actor, action, resource/time and outcome records, audit access checks and redaction. | G-06/09 | P1E-02 not run · P1E-03 unverified | Expected events have actor/service, action, outcome, time and correlation. Audit access is scoped and logged. Passwords, tokens and unnecessary exact locations are absent. |
| NFR-DATA-03 | [P1B-02](#p1b-02) · Supporting [P1B-01](#p1b-01), [P1E-01](#p1e-01) | T05/T06 | Disposable empty and legacy migration manifests, data checks and recovery record. | G-05/09 | P1E-02 not run · P1E-03 unverified | Required incident/user records and constraints reconcile. Recovery is documented and passes. Production uses reviewed migrations with no db push substitution or destructive workaround. |

## 6. Dependencies and estimated sequencing

### Contract preparation and approval

P1A-01 inventory and fixture drafting are preparation. Then technical reviewers check completeness, safety, compatibility and unresolved parameters. The owner records the approved versions, decisions, constraints and producer/consumer review under G-04. After applicable approvals and explicit G-08 authorization, implement against the approved contract and verify the implemented behavior with contract tests. Drafting, technical review and owner approval are distinct evidence. Unresolved policy-dependent fields remain blocked.

### Early MySQL readiness and integrated harness

Before P1B-01/02, G-09 records the approved disposable isolated MySQL target, database identity, version, authorized connection/access reference without secrets, synthetic or explicitly approved representative legacy fixtures and their provenance, preservation safeguards and responsible owner. Any readiness probe or fixture check is future authorized work. Record target, permissions and probe evidence before DB-dependent execution. If the target is absent, wrong or unreachable, stop DB-dependent work and record the blocker. G-05 separately applies before physical schema work and before application after rehearsal.

P1E-01 builds the integrated harness after the early environment record and P1B-02. It adds the mailbox, browser/device targets, fixture manifest, runner checks and fail-closed handling of missing prerequisites. P1E-02/03 depend on that later harness and executed evidence. Schema-dependent authentication, persistence and connected client tasks inherit the applicable backend prerequisites.

### Restricted implementation and integrated audit

**Stage A** for P1A-05 and P1B-03 uses only isolated synthetic fixtures. Keep connected recovery and Admin precise-location access closed. Deny unauthorized or excessive field access and check preliminary authorization and error behavior. Record interim results without final acceptance. P1B-04/05 may consume scoped Stage A fixtures under the approved contracts.

**Stage B** follows P1B-06 wiring under G-06. With T15, verify actor, action, resource, timestamp, outcome and permitted fields for authorized access, denials and failures, plus recovery and reset-throttling audit behavior. Exercise allowed paths only in the isolated test environment. Keep the affected paths closed if audit or throttling evidence is missing. Final P1A-05/P1B-03 acceptance requires this evidence. Connected activation requires the applicable owner authorization and passing checks.

### Main dependency sequence

The graph shows key order. Other task dependencies remain in §4.

```mermaid
flowchart TD
  A01["P1A-01 · Draft and technical review"] --> G04["G-04 · Owner approves contract"]
  G04 --> G08["G-08 · Explicit implementation authorization"]
  G08 --> A02["P1A-02 · Validation"]
  G08 --> B01["P1B-01 · DB readiness"]
  DB["G-09 · Early MySQL readiness"] --> B01
  B01 --> B02["P1B-02 · Migration"]
  G05["G-05 · Exact migration proposal reviewed"] --> B02
  A02 --> A03["P1A-03 · Credentials"]
  B02 --> A03
  A03 --> A04["P1A-04 · Sessions and grants"]
  A04 --> A05["P1A-05 · Recovery Stage A"]
  A04 --> B03["P1B-03 · Resource scope Stage A"]
  B03 --> B04["P1B-04 · Persistence and receipts"]
  B04 --> B05["P1B-05 · Readback and transitions"]
  B05 --> B06["P1B-06 · Audit and quotas"]
  G06["G-06 · Audit and quota particulars"] --> B06
  A05 --> B06
  B06 --> AUD["Stage B · Final A05 / B03 acceptance"]
  AUD --> C01["P1C-01 · Admin auth"]
  C01 --> C02["P1C-02 · Incident review"]
  C02 --> C03["P1C-03 · Management"]
  C01 --> C04["P1C-04 · Rescue foundation"]
  AUD --> D01["P1D-01 · Flutter auth"]
  D01 --> D02["P1D-02 · Location"]
  D02 --> D03["P1D-03 · Reporting and retry"]
  D03 --> D04["P1D-04 · My Reports"]
  B02 --> E01["P1E-01 · Integrated harness"]
  DB --> E01
  E01 --> E02["P1E-02 · Integrated suites"]
  C03 --> E02
  C04 --> E02
  D04 --> E02
  E02 --> E03["P1E-03 · Acceptance and exit"]
```

| Wave | Gate and work order | Parallelism and file ownership |
|---|---|---|
| 0 | Capture the baseline and designate workspace/tracker. Prepare the P1A-01 draft, review open inputs and obtain G-04 disposition. Obtain explicit G-08 authorization before implementation. | Approval lead time is outside engineering estimates. |
| 1 | P1A-02 owns validation and app composition under the G-04-approved contract. Record early G-09 before B01/02. | P1B-01 may proceed on the DB client and health router after contract freeze. Coordinate any mount/config edits with the API owner. |
| 2 | Run the explicitly approved 1B prerequisite slice P1B-01/02 before credentials depending on schema. Resume 1A identity. P1A-05 and P1B-03 are logically independent after P1A-04. | Serialize any shared auth middleware/config changes. Recovery adapter and scoped query tests may proceed in parallel once shared code interfaces are frozen and file owners agree. Use one Prisma schema and migration owner. |
| 3 | Serialize P1B-03→04→05→06 for shared incident/assignment services and integration. Use Stage A for dependency handoff and complete Stage B verification before the gated paths are activated. | P1E-01 fixture/environment design can proceed after P1B-02 in separate test setup. Schedule changes to shared live suites with module owners. |
| 4 | After the backend contract and gates stabilize, proceed with C and D. Sequence C01→C02→C03 for the shared Admin files and D01→D02→D03→D04 for Flutter shared files. | The web and Flutter trees can proceed in parallel when contract fixtures are fixed. C04 can overlap Admin changes only in an isolated approved responder tree with frozen web transport/types and independent tests. Sequence C04 after C03 if layout, config, shared API/types or tests need overlapping edits. |
| 5 | P1E-02/03 wait for real MySQL, both browser suites, Flutter target and required recovery/provider fixture evidence. | Assign independent test owners and isolate data namespaces. Consolidate findings on one commit before final acceptance. |

**Blocking dependencies by type.** Database work waits on the approved migration package, actual isolated MySQL and OD-16. API consumers wait for approved, versioned DTO and permission fixtures under OD-15. UI work that depends on identity, field grants and receipt behavior waits for those server boundaries. Security approval includes authorized account bootstrap, current-account revocation, audit protection, retention and abuse handling. External dependencies include approved test mailbox/email sandbox and an approved browser origin/Flutter target arrangement. Notification and live provider credentials belong to their approved phases.

| Subphase | Planning complexity | Indicative engineering effort |
|---|---|---|
| 1A | High, shared identity and version migration | 6–10 engineer-days |
| 1B | Very high, database rehearsal, concurrency and security boundaries | 10–16 engineer-days |
| 1C | High, two entry points including one new foundation | 7–12 engineer-days |
| 1D | High, device behavior, receipt and account-scoped state | 7–12 engineer-days |
| 1E | High, real environments and cross-client evidence | 6–10 engineer-days |

Indicative total is 36–60 engineer-days, excluding owner/provider wait time, calendar overlap, and scope changes for Phase 2 behavior. Re-estimate after OD-15/16 and environment verification, particularly if existing identity/location data requires remediation.

## 7. Testing strategy and expected evidence

All checks are planned. This planning task ran only read-only repository inspection and document verification. The audit’s syntax checks are historical and cannot satisfy build or runtime acceptance.

| Case | Layer and target | Pass evidence |
|---|---|---|
| T01 · Credential lifecycle | 1A/1D unit, Supertest, device | Registration persists one CITIZEN with salted hash and no plaintext. Real correct password yields session. Invalid credentials, ID-only issuance, inactive account and wrong role return approved rejection with zero token. Sign-out and expiry each invalidate protected access. |
| T02 · Recovery and current grants | 1A/1B integration with approved mailbox, clock and sessions | Real test mailbox receives one usable link. Incorrect, expired or replayed link changes zero credentials. Redemption changes the password once and invalidates prior sessions. Provider failure stays traceable. Disabled account, removed membership and changed grants do not authorize stale sessions. |
| T03 · Roles and cross-resource isolation | 1B/1C/1D API, browser and mobile | Matrix for anonymous, owner, other citizen, two responder teams, two Operator jurisdictions and Admin. Auth/permission/hidden-resource status matches contract for each alias. Role and policy changes by Operator fail with zero writes. Assignment change removes old team access. |
| T04 · Location integrity and privacy | 1B/1D unit, API/DB, device | GPS/manual timestamps and allowed accuracy/source agree on device and server. Denial, unavailable, invalid or uncertain historic cases contain no fabricated pin or time. Public and off-scope reads omit exact coordinates/evidence. Authorized Admin precise access is audited. |
| T05 · Database connection and readiness | 1B integration, approved MySQL | Redacted connection target and query/probe evidence. Liveness is healthy while readiness fails for disconnected or incompatible DB. Reconnection restores readiness and any failed write has no receipt. |
| T06 · Migration and recovery | 1B/1E integration, empty and representative legacy MySQL | Exact migration/checksum/status, schema checks, constraints, foreign keys, counts and preserving invariants before/after, controlled interrupted rollout and successful restoration or forward recovery. Approved rollout records required under FR-API-03. |
| T07 · Persistence and duplicate submission | 1B/1D transactional API/MySQL and device | A report and initial history each appear once. Concurrent same-key same-payload and lost-response replay recover original record ID/server timestamp, with required replay marker. Conflicting payload returns conflict and no extra row. Different scopes never read one another’s receipt. |
| T08 · Malformed receipt, contract and outage | 1A/1B/1C/1D unit, API and client integration. [TC-P1-043](../testing/TEST_CASES.md#tc-p1-043--committed-receipt-and-outage-negatives) | Reject 2xx with missing/wrong logical ID, central ID, committed state, server timestamp or replay semantics. Server outage, DB failure and malformed DTO produce correct error/retry class and request ID. UI stays unconfirmed, distinguishes timeout from permanent rejection and never labels a local clock/ID as commit evidence. |
| T09 · Dashboard integration | 1C browser in approved origin/topology with Express | Exactly two protected Next.js entry points with proper role denial. Admin list, filters, detail, permitted review/actions and management have matching scoped API/audit evidence. Rescue assigned-only list/detail and privacy verified after reassignment. Capture loading/empty/error/stale/offline and separate demo states, approved narrow/wide layouts and keyboard/focus. |
| T10 · Flutter integration | 1D device and approved other targets | Genuine citizen auth and permissions. GPS/manual/unavailable report submissions, repeated taps, safe retry and My Reports readback prove one persisted record and accurate status/failure copy. Storage failure shows no saved state. Web behavior verified for any approved enabled Web surface. |
| T11 · Validation, quota and audit | 1A/1B/1E API/DB/operations | Malformed/oversized/untrusted input creates no protected side effect. Explicit quota rejection starts after approved window maximum and concurrent calls obey it. Committed replay reconciles even when new submissions are limited. Event samples show actor, outcome, server time and correlation, with restricted access and no tokens, passwords, unnecessary exact locations or private evidence. |
| T12 · Compatibility, isolation and regression | 1E unit, consumer fixtures and connected suites | Named owners accept contract/version/alias retirement or compatibility. Result set pagination is complete and consistent under ties and filters. Network captures show clients use Express and database writes are server-owned. Existing approved behavior passes on one SHA, disabled/future behavior stays accurately identified and failures/skips are recorded. |
| T13 · Integrated acceptance | 1E Flutter device/browser + both Next.js dashboards + Express/Prisma/MySQL | Citizen registers/signs in and submits synthetic report. Receipt and single DB row match. Admin or authorized Operator exercises fixture review and assignment-record authorization without operational assignment or dispatch. Assigned responder reads scoped detail/location and denied team fails. Citizen sees approved status. Repeat exercise with outage/retry, expired session, denied exact location and changed assignment. Audit and client events correlate with database proof. No device/provider dispatch or rescue claim arises from these records. |
| T14 · Phase 2 operational isolation | P1E-02, [TC-P1-041](../testing/TEST_CASES.md#tc-p1-041--phase-2-operational-path-isolation) | UI and direct API results for anonymous/invalid, Citizen, restricted Operator and Admin attempts against existing out-of-scope endpoints and aliases. Assert no operational writes, dispatch or delivery. Synthetic fixtures remain labelled and isolated. |
| T15 · Audit and recovery activation | P1B-06 Stage B and P1E-02, [TC-P1-042](../testing/TEST_CASES.md#tc-p1-042--audit-and-recovery-activation) | Stage A shows closed paths and preliminary denials. Stage B verifies protected actor, action, resource, timestamp, permitted fields and outcomes for precise access, denied/failed cases, recovery and reset throttling. Audit failure preserves fail-closed behavior. |

**Execution protocol.** After authorization and prerequisite setup, use `npm run build` and `npm test` from `backend/`, Prisma generation/deploy scripts only on the approved target, `npm run build` and `npm test` from `dashboard/`, and `flutter analyze`, `flutter test` and the approved target build from `mobile-app/`. Confirm exact toolchains, live suite commands, opt-in variables and browser/device runner in P1E-01. Run existing suites on isolated configuration because some existing tests attempt localhost writes, skip or accept fallback. Treat an optional skip as unverified for the affected criterion and an opted-in live check with missing dependencies as a failed run. A future evidence record contains commit, exact command, versions, target/fixture IDs and provenance, expected and actual results, pass/fail/skip totals, redacted logs and owner/reviewer disposition. Require retest on changed code before claiming verification.

## 8. Risk register

| Risk | Impact | Control, owner and trigger |
|---|---|---|
| P1-B01 · Credential and grant drift | Critical, false authority access | Backend owner gates all surfaces on genuine proof and current grants. Any ID-only, stale or simulated authorization blocks integration and demo. |
| P1-B02 · Sensitive data leakage | Critical, exact location/evidence or account exposure | Security and API owners enforce grants at query and projection and test aliases/caches. Any off-scope disclosure blocks exit. |
| P1-B03 · Location fabrication or unsupported delivery claim | Critical, operational reliance on wrong facts | Mobile, web and API owners verify source and receipts, suppress unsafe pins and distinguish recipient/dispatch states. Any false positive blocks demo and acceptance. |
| P1-B04 · Responder boundary missing or widened | High, responder sees other cases | Web owner verifies two entry points, grants and reassignment. Missing separate entry or unauthorized list/detail/field write blocks exit. |
| P1-B05 · Compatibility drift | High, client breakage and skipped cases | Contract owner approves aliases, version rollout and scoped filters/paging. Unexpected mismatch blocks consumer cutover. |
| P1-B06 · DB migration or verification is unreliable | High, data loss or false-green test | DB/QA owners require disposable rehearsal, restore/forward reconciliation and running suites with mandatory prerequisites. Drift or unmet integrity halts rollout. |
| P1-B07 · Quotas or audit compromise emergency tracking | High, hidden real report rejection or exposed evidence | API/operations owners validate quota windows, retry reconciliation and redacted durable audit, including sink failure. Missing or unsafe evidence blocks enabled operation. |
| P1-B08 · Authorization, scope or progress gap | High, work against unapproved baseline | Owner signs plan and separate implementation authorization, designates tracker and baseline, and resolves applicable gates. Stop at an unresolved approval. |
| External dependencies | High, no validated recovery or connected acceptance | Identity/QA owners verify approved mailbox provider, browser origin and device target. Pending setup blocks corresponding tests and readiness. |
| Future capability overstatement | Critical, unsupported action relied upon | Product owner reviews disabled/simulated surfaces. Release claim waits for the relevant SRS phase and evidence. |

## 9. Policy dependencies and remaining approvals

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

See [SRS §22](SRS.md#22-project-owner-approval-register) for all 23 exact policy decisions and remaining details. Reviewer sign-offs on the concrete contracts and migration package are recorded separately. The [Phase 1 authorization gate](../analysis/PHASE_1_AUTHORIZATION_GATE.md) holds the owner start record. A future implementation prompt may run only after the applicable gates have cleared.

### Proposed progress tracker structure

The historical tracker remains at `feature/documentation:Project-progress/PHASE-1-PROGRESS.md`. The root tracker awaits owner designation. Proposed structure:

- Baseline branch/SHA, SRS revision/date, authorization and decision references, environment and fixture provenance.
- One section for each of the eight SRS phases, with primary requirement IDs from §15.2 and links to shared prerequisites. Phase 1 groups task rows into P1A–P1E. Phase 8 links cross-phase evidence without duplicating primary ownership.
- For each task, track checkbox, requirement and task IDs, owner/gates, blockers and reason, changed files, exact tests and actual results, evidence and commit references, reviewer and disposition.
- Keep AGENTS.md task statuses. In a distinct evidence/disposition field record **NOT STARTED** for PENDING, **IN PROGRESS**, **BLOCKED**, **IMPLEMENTED — NOT VERIFIED** for a completed task awaiting checks, **VERIFIED** only after acceptance criteria and tests pass, and **ACCEPTED** when the owner records acceptance. A phase may be marked COMPLETED only after its applicable exit criteria pass.

The owner designates the authoritative location and approves any tracker/status instruction changes. No tracker is created by this reconciliation.

## 10. Readiness recommendation

**Phase 1 remains BLOCKED.** The owner records the authorized task slice and approves the applicable technical particulars in the authorization gate. Progress and field updates remain Phase 2. The assembled source makes the proposed plan executable once authorized. Credential, resource/privacy, location, acknowledgement and database verification gaps currently prevent Phase 1 acceptance and a connected emergency demonstration.

For exit, require owner-approved contracts and migration disposition, passing evidence for the 31 primary requirements, verified credential and access boundaries across all clients, actual database/receipt results, both operational web foundations, recorded Phase 2 handoff and disposition of every remaining blocker. Keep phase completion, connected demo and operational deployment as separate decisions. Record the final Git commit and actual acceptance evidence only when available.

## 11. Proposed Codex execution prompts

Run one approved prompt at a time. These prompts are proposed for future authorization.

### Phase 1A

> Read AGENTS.md, SRS revision 1.2, architecture, readiness audit, this implementation plan and the approved decision and progress records. Inspect the current implementation and confirm Git baseline before editing. Work only on the authorized Phase 1A tasks P1A-01–05. Preserve existing functionality and avoid unrelated changes. Limit any pre-approval work to the separately authorized P1A-01 drafting and technical review stage. Implement only after G-04 and G-08, and verify the approved contracts and identity lifecycle. Stop at unresolved owner approval gates and at the P1B-01/02 schema prerequisite before schema-dependent work. Run relevant unit, contract and integration tests, fix failures caused by your changes, update the designated progress tracker with status, blockers and evidence, and report changed files, commit reference and actual test results.

### Phase 1B

> Read AGENTS.md, SRS revision 1.2, architecture, readiness audit, this implementation plan and the approved decision and progress records. Inspect current Express/Prisma source, existing schema/migration chain and Git status before editing. Work only on authorized Phase 1B tasks P1B-01–06 in the staged order, and use the designated disposable MySQL target. Preserve existing functionality and data and avoid unrelated changes. Stop at unresolved owner gates, including exact migration approval before schema edits and approval of rehearsal results before applying to an authorized target. Run relevant unit and integration tests, including recovery, persistence and authorization. Fix failures caused by your changes, update the designated progress tracker and report changed files, commit reference and actual test evidence.

### Phase 1C

> Read AGENTS.md, SRS revision 1.2, architecture, readiness audit, this implementation plan and the approved decision and progress records. Inspect the existing Next.js dashboard and Express contracts before editing. Work only on authorized tasks P1C-01–04 and the approved deployment arrangement. Preserve existing functionality and avoid unrelated changes. Deliver two separately protected web entry points, with bounded Admin/Operator and assigned responder functions. Stop at unresolved owner gates. Keep full incident review, responder progress and field updates in Phase 2. Run relevant unit, integration and real browser tests, fix failures caused by your changes, update the designated progress tracker and report changed files, commit reference and actual test evidence.

### Phase 1D

> Read AGENTS.md, SRS revision 1.2, architecture, readiness audit, this implementation plan and the approved decision and progress records. Inspect current Flutter composition, reports, stores and approved backend fixtures before editing. Work only on authorized tasks P1D-01–04. Preserve existing functionality and avoid unrelated changes. Implement the approved credential and location foundation and verify bounded standard-report, receipt/retry and own-history integration with fixtures. Keep Quick SOS and full operational workflows in Phase 2. Stop at unresolved owner gates, including platform/storage and receipt contract approvals. Run relevant unit, widget, integration and target device tests, fix failures caused by your changes, update the designated progress tracker and report changed files, commit reference and actual test evidence.

### Phase 1E

> Read AGENTS.md, SRS revision 1.2, architecture, readiness audit, this implementation plan and the approved decision and progress records. Inspect the current integrated implementation, decision evidence, test tooling and target isolation before editing or running live tests. Work only on authorized tasks P1E-01–03. Preserve existing functionality and avoid unrelated changes. Run approved regression, contract/security, database, browser/device and E2E tests on one revision. Fix failures caused by your changes within the approved scope and record defects that require other owners. Stop at unresolved owner approvals or missing test prerequisites. Update the designated progress tracker and report changed files, commit reference, actual tests and skips, unresolved defects, deferred requirements and Phase 1 exit assessment.

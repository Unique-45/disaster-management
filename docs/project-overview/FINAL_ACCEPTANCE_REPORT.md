# Task 4 integration and acceptance · 1 December 2026

**Disposition.** The synthetic browser exercise is ready for the verified registration, ground-report and Quick SOS workflows. Production release and the full SRS acceptance gate remain blocked. Phase 1 remains open. This run used branch `feature/phase-1` at `44a5a81`, a clean starting tree, and Task 4 workspace fixes.

## Requirement accounting

| Mutually exclusive status | Primary IDs |
|---|---:|
| Verified at stated SRS scope | 11 |
| Tested partially | 125 |
| Implementation identified, acceptance evidence incomplete | 24 |
| Blocked | 37 |
| Not started | 22 |
| **Total** | **219** |

**Strict SRS compliance is 5.0%** (11 divided by 219). The matrix identifies 160 requirements with some working implementation, including 136 with applicable test evidence. Within those categories, 89 IDs have a tested or previously demonstrated local exercise subset. These counts overlap and neither partial coverage nor exercise coverage increases the compliance figure. All 219 IDs have a disposition and SRS acceptance oracle. The row notes distinguish bounded evidence from outstanding acceptance. [Full compliance matrix](../analysis/FULL_SRS_COMPLIANCE_MATRIX.md)

## Tests and production builds

| Check | Result |
|---|---|
| Express and Prisma | TypeScript build passed. 209 tests passed, 0 failed, 5 skipped by the default suite. The new routing test proves lookup failure and unknown closure IDs stop the request before provider call. |
| MySQL and connected services | Three new socket-only fixtures each applied all 15 migrations. The runbook correctly found no pending migrations. The faculty test passed once without a configured model service and once with authenticated real inference on a separate fixture. The legacy MySQL, readiness, credentials and A4 suites remained gated by their own fixture requirements. |
| Restore | Logical backup and restore into a separate schema preserved all data and constraints after accounting for equivalent UTF-8 column declarations. The restored data included 15 migration rows, 5 incidents, 2 ground reports and 2 reward entries. Recovery timing, retention and failover targets were outside this rehearsal. |
| Admin and Rescue Team | Both Next.js production builds passed. Shared suite passed 38 tests, including the Rescue Team tests. Both live Next.js proxies reached Express. Existing React test warnings did not fail the suite. |
| Flutter | Static analysis clean. 112 tests passed. The production Web build ran in the local demonstration. Native store/restart, offline retry and write failures were tested with fixtures. Physical Android/iOS and nearby transport remain unverified. |
| FastAPI | Four Python tests passed. The launcher checked denied anonymous model health and authorized model health. Authenticated inference covered both frozen artifacts. Synthetic holdouts reproduced 87/87 text classifications and 471/600 priority classifications. |

The first sandboxed MySQL provisioning attempts failed and were rerun with local socket access. The first revised launcher treated MySQL’s `/tmp` spelling and macOS’s `/private/tmp` spelling differently. The corrected guard accepted the exact private fixture identity in either spelling, and the real runbook launcher then built and started all five services.

## Connected workflows and safety evidence

- Runbook HTTP checks passed using the actual dashboard proxies and isolated database. Registration captured a private message. A token worked once. Sign-in before activation failed, the Operator could not activate, and the Admin activated the exercise account. Profile reads returned a masked mailbox and server validation rejected role and target-ID edits.
- Fresh Chrome runs exercised registration, verification, Admin activation, sign-in, profile edit and persisted profile readback. Chrome also submitted a ground observation with an image, saved the Admin review, and read the result in Flutter. The faculty workflow also exercised JPEG validation and authority-only review, private evidence projection, review conflicts, advisory classifier failure and retry, and unchanged points for observed reports.
- Quick SOS committed before asynchronous processing. Exact replay returned the original receipt. Chrome exercised Admin review and assignment, Rescue acknowledgement and en route, and citizen readback through My Reports and Incident Details. The faculty test verified citizen/other-team denials, no-location intake, geographic verification rejection, triage independence after intake and revoked responder visibility after closure.
- The faculty workflow checked nearby in-app notification, audience and field scope, read/offer evidence and unavailable push. Incident-level area evidence and scoped platform alerts worked. Area-risk scoring returned `UNAVAILABLE`.
- Community Assistance passed acceptance, independent verification, concurrent ledger deduplication and independent reversal. Protected audit and audit correlation are only partially exercised. The verification report from the previous sprint retains its recorded browser and device coverage. [Sprint verification](SPRINT_VERIFICATION.md)
- Authentication and abuse checks covered revoked session behavior against the live protected endpoint, retired legacy authentication, role and record denials, duplicate and conflict paths, mailbox login throttling, upload validation, provider failure and request error handling. Full production jurisdiction, signature of release artifacts, staff revocation/MFA and protected audit retention remain open.

## Integration and deployment gates

| Dependency or module | Status |
|---|---|
| Express, Prisma, MySQL, Flutter Web and both dashboards | Connected on loopback using the documented launcher and a private fixture. Exercise mail uses a private capture directory. |
| FastAPI | Available locally using a private service key, compatible pinned dependencies and saved models. |
| Authority feeds, push and dispatch | Approved production providers, credentials, issuer scope and delivery or dispatch evidence remain outstanding. |
| Weather | Open-Meteo returned HTTP 200 with a three-day forecast for synthetic coordinates. Fixture tests also covered unavailable and invalid provider responses. |
| Routing | Live routing returned HTTP 503 SERVICE_UNAVAILABLE. Error and closure guard behavior verified. Approved topology, reliable closure data, alternatives, replan support and operational service acceptance remain outstanding. |
| Restricted workflows | Missing-person lifecycle, relief allocation, compensation settlement, appeal procedures and recovery remain incomplete. No connected operational case handling was verified. |
| Production deployment | BLOCKED. Requires Phase 1 exit, approved staff and privacy policies, separate staging and least-privilege grants, institutional service setup, front-door TLS, load and failover evidence, and named release authority. |

The local environment inventory, per-service commands, migration, backup/restore and troubleshooting steps are in the [runbook](DEMO_RUNBOOK.md). The [completion roadmap](../analysis/FULL_PLATFORM_COMPLETION_ROADMAP.md) records the eight phase exits in order. No staging, commit, merge, push or production database operation was performed.

## Reproduction and changes

Use the documented demonstration launcher and `backend/scripts/demo-check.mjs`. The principal suite commands were `npm test` in backend and dashboard, `flutter analyze --no-pub` and `flutter test --no-pub` in mobile-app, and `python3 -B -m unittest -v test_faculty` in resq_ai_demo. The live faculty MySQL suite ran with `RUN_FACULTY_DEMO_TEST=true` and the ground-report, triage and nearby flags, followed by a fresh run with `RUN_FACULTY_MODEL_TEST=true` and an authenticated loopback adapter.

- `backend/scripts/demo-start.sh` verifies schema, socket isolation and the expected fixture data directory before migration.
- `backend/src/services/routing.service.ts` rejects unavailable or unresolved requested road closures. `backend/tests/routing.test.ts` covers both paths and checks that database details stay private.
- The compliance matrix, completion roadmap, implementation and project trackers, demo runbook and this report record current evidence and the remaining work.

## Task 5 Phase 1 continuation · 1 December 2026

Task 5 added citizen password recovery and account-scoped session management. The source of truth for requirement dispositions remains the 219-row matrix. The current total is 11 VERIFIED, 126 TESTED PARTIAL, 23 IMPLEMENTED PARTIAL, 37 BLOCKED and 22 NOT STARTED. NFR-PRIV-04 moved to TESTED PARTIAL based on scoped session metadata and denied cross-account revocation. Strict compliance remains 5.0%. Phase 1 remains open.

| Completed acceptance subset | Requirement IDs | Evidence |
|---|---|---|
| Verified-mailbox recovery via isolated transport | FR-CIT-01, NFR-SEC-08, NFR-SEC-09, FR-API-04 | New 15-minute single-use challenge with SHA-256 digest at rest, serialized rolling-hour limit of three requests per eligible account, generic request response, Argon2id password update and atomic revocation. MySQL exercised expired-token and deactivated-account denial and one-success concurrent consumption. Chrome completed the reset and signed in with the changed credential. |
| Citizen-owned session listing and remote revocation | FR-CIT-01, NFR-SEC-05, NFR-SEC-08, NFR-PRIV-04 | The owner can view active session metadata and revoke another session. Only the owning citizen can use the endpoints. The active session signs out through the existing logout endpoint. Chrome rendered both sessions, used keyboard activation to revoke the other session, and confirmed the revoked token received HTTP 401. |
| Competing incident status writes | FR-ADM-06, FR-ADM-10, FR-INTG-04 | Regression test exercised the stale update path. Express returned 409, withheld database diagnostics and left status and audit history unchanged for the losing write. |
| Local additive database change | NFR-DATA-03 | The two new disposable fixtures applied all 16 migrations and the launcher reported no migrations pending. A Task 5 logical restore of the isolated 16-migration schema preserved all dump data and equivalent DDL, including five incidents, two observations and two reward entries. This run used fresh fixtures. |

### Task 5 execution results

- Backend build passed. The default suite passed 210 tests, failed 0, and skipped 5 gated tests. The separately executed faculty MySQL scenario passed.
- Flutter analysis was clean and all 112 Flutter tests passed. The launcher built Flutter Web and both production dashboard bundles and checked the two proxies and private FastAPI readiness. The current run did not repeat Python or dashboard unit suites.
- The final runbook smoke check passed both existing incident workflows plus registration, profile, owner session list and remote revocation, and password recovery. It checked two revoked sessions, the concurrent reset request quota, generic response, superseded token, consumed token and changed credential.
- The first build found a TypeScript closure-narrowing error in the exercise mail transport. The corrected build passed. A later smoke attempt started after Flutter but before Express was ready and received a proxy 500. It passed once both proxy and backend readiness were confirmed. A launcher restart used another loopback port offset because the previous port was still reserved. Initial Chrome session checks timed out on individual Flutter text and pointer selectors. The check then passed using grouped accessibility output and keyboard activation.

### Changed files in Task 5

- Prisma and readiness. `backend/prisma/schema.prisma`, `backend/prisma/migrations/9g_add_citizen_password_recovery/migration.sql`, `backend/src/db/readiness.ts`.
- Express and private transport. `backend/src/services/passwordRecovery.service.ts`, `backend/src/controllers/auth.controller.ts`, `backend/src/routes/auth.routes.ts`, `backend/src/validators/auth.validator.ts`, `backend/src/integrations/email/demoMailbox.ts`, `backend/src/integrations/email/verificationEmailTransport.ts`, `backend/src/services/incident.service.ts`.
- Flutter. `mobile-app/lib/features/settings/citizen_session.dart`, `citizen_password_recovery.dart`, `citizen_profile.dart`, `citizen_sessions.dart` in the same settings directory.
- Regression and smoke checks. `backend/tests/integration/faculty-demo.mysql.test.ts`, `backend/tests/lifecycle.test.ts`, `backend/scripts/demo-check.mjs`.
- Records. Compliance matrix, completion roadmap, this report, implementation progress, demo runbook and project progress.

### Remaining Phase 1 work

The next independent implementation is DD-01 transport and lifetime compliance for FR-CIT-01, NFR-SEC-05 and NFR-SEC-08. Add 15-minute access credentials, rotating single-use refresh tokens with a seven-day absolute lifetime, protected native storage, HttpOnly SameSite web cookies and CSRF handling. Exercise refresh races, expiry and immediate revocation. Continue DD-02 preferences, address change and audited deactivation, then staff invitations/MFA, jurisdiction/field grants and protected audit/retention. Approved hosted mail is still required for hosted recovery. Later phase modules and dependencies remain itemized in the [compliance matrix](../analysis/FULL_SRS_COMPLIANCE_MATRIX.md) and [roadmap](../analysis/FULL_PLATFORM_COMPLETION_ROADMAP.md).

## Task 6 DD-01 session continuation · 1 December 2026

**Requirements addressed:** FR-CIT-01, NFR-SEC-05 and NFR-SEC-08 under DD-01 and OD-02. NFR-DATA-03 receives additive migration evidence. The counts are 11 VERIFIED, 126 TESTED PARTIAL, 23 IMPLEMENTED PARTIAL, 37 BLOCKED and 22 NOT STARTED out of 219. Strict compliance is 5.0%. The affected rows remain partial and Phase 1 remains open.

### Implementation and security decisions

- Express uses the existing server-side session for both tokens. New citizen access JWTs last at most 15 minutes. Refresh sessions expire seven days from sign-in. Migration `9h_add_citizen_refresh_tokens` adds an indexed table of SHA-256 digests, transport and consumption time linked to the session. The migration preserves existing sessions and credential hashes. Pre-migration access sessions keep their original expiration and acquire refresh credentials on a fresh sign-in.
- Rotation locks the session row, rechecks the account and session, consumes the old digest and creates a successor in one transaction. A replay returns 401 and emits a credential-free event. The successful successor stays valid after a losing concurrent request. The ordinary session row still governs password-reset revocation, remote sign-out and third-login eviction. A consumed refresh token alone cannot sign out a session. A logout request already in flight can use it with a valid matching access JWT.
- Flutter Web sends its refresh secret in a `__Host-resq_refresh` cookie with HttpOnly, Secure, SameSite=Strict and Path=/. The auth routes require the exact allowed origin and custom CSRF header for cookie operations. The client holds the access JWT in memory and uses a shared refresh request with a single API retry. The session ID guard binds renewals from an existing workspace to that workspace.
- Android persists AES-GCM ciphertext in its no-backup directory with the encryption key held by Android Keystore. iOS uses an unlocked-device-only Keychain item scoped to the backend origin. Native startup rotates the stored secret before opening the workspace. Native sign-out clears local storage following sign-out or a failed network attempt and reports when revocation was unconfirmed.
- The implementation assumes an HTTPS same-site hosted frontend/API. Lost rotation responses require reauthentication if the client has no successor credential. When concurrent browser tabs share a cookie, the losing tab can reload to use the new cookie. Auth state for unsupported native desktop targets remains memory-only.

### Acceptance evidence

| Check | Task 6 outcome |
|---|---|
| Backend | Build passed. Default suite 210 passed, 0 failed, 5 environment-gated skips. |
| MySQL | Fresh fixture applied all 17 migrations. One separately executed faculty integration passed, covering 15-minute access claims, seven-day absolute refresh, one-winner rotation and replay denial, logout race, disabled/expired sessions, third-login eviction, unrelated account checks, recovery and remote revocation. HTTP checks also verified browser cookie attributes, origin/header requirements and transport separation. |
| Flutter | Analysis clean. 115 tests passed, including restart, persisted rotation, deletion after revocation, cookie request format and single-flight API retry. The native credential-store tests use a test double. |
| Dashboards | 38 tests passed, both production builds succeeded through the launcher. Staff sign-in remains functional. |
| Chrome and runbook | Actual Chrome login issued the HttpOnly Secure Strict cookie, page reload used a new refresh credential for the same session, and logout cleared the cookie and returned to sign-in on reload. The runbook HTTP smoke passed registration, verification, activation, profile, password recovery, remote revocation, ground observation review and Quick SOS assignment and readback. A separate Chrome run exercised the Flutter ground photo, Admin review, nearby in-app response, rescue acknowledgement/en route and citizen readback on the refreshed build. |
| Native packaging | Android build stopped because the SDK is missing. Swift source parsed, but the iOS build stopped because the environment lacks a complete configured Xcode/iOS toolchain. No physical Android/iOS check ran. |

### Changed paths

- Express and Prisma. `backend/src/services/citizenRefresh.service.ts`, `session.service.ts`, `backend/src/routes/auth.routes.ts`, `backend/src/app.ts`, `backend/src/middleware/citizenWebOrigin.ts`, `backend/src/validators/auth.validator.ts`, `backend/src/utils/token.ts`, `backend/src/db/readiness.ts`, `backend/prisma/schema.prisma`, `backend/prisma/migrations/9h_add_citizen_refresh_tokens/migration.sql`.
- Flutter and platforms. `mobile-app/lib/main.dart`, `lib/data/remote/api_client.dart`, `lib/data/remote/citizen_http*.dart`, `lib/features/settings/citizen_session.dart`, `citizen_credential_store.dart`, `settings_screen.dart`, `android/app/src/main/AndroidManifest.xml`, Android `MainActivity.kt`, and `ios/Runner/AppDelegate.swift` under `mobile-app/`.
- Tests and records. `backend/tests/integration/faculty-demo.mysql.test.ts`, `mobile-app/test/remote/citizen_session_test.dart`, the compliance matrix, roadmap, final acceptance report, implementation progress, project progress and demo runbook.

Remaining work is hosted HTTPS cookie and CSRF verification, Android/iOS package and physical-device tests for Keystore/Keychain, restart, logout and remote revocation, and production-wide account and staff authorization acceptance. The preceding Task 5 exercise and data changes remain in the working tree.

## Task 7 disaster intelligence and rescue exercises · 1 December 2026

**Disposition.** The local exercise supports an Admin-only area assessment and team comparison, citizen ground-evidence follow-ups, delayed triage visibility and restricted missing-person coordination. Strict compliance remains **11 of 219 (5.0%)**. Current classifications are 11 VERIFIED, 131 TESTED PARTIAL, 23 IMPLEMENTED PARTIAL, 36 BLOCKED and 18 NOT STARTED. The fixture matcher and four missing-person rows gained partial evidence. No requirement was promoted to fully verified.

| SRS scope | Implemented and exercised | Remaining acceptance |
|---|---|---|
| DD-07, FR-INT-02/03/05/06/09 | The Admin workbench checks the same synthetic 5 km grid cell, 24-hour verified nonduplicate observations, five independent contributors, complete coverage and a six-hour forecast window. With qualifying weather and two corroborating independent reports, it records elevated. Complete evidence without that combination yields no elevated signal under the rule. Missing, invalid, stale or sparse evidence yields unavailable. MySQL persists aggregate history and provenance without contributor IDs. | The incident area score remains UNAVAILABLE. Official and citizen publication, operational geography, calibrated severity/confidence, source rights, cascading relationships and publisher approval remain open. |
| OD-10, FR-AI-RP-01/02/03/04 and FR-ADM-07 | The separate workbench compares synthetic team availability, jurisdiction, category compatibility, available capacity after active load and road feasibility. It sorts reviewed incidents by urgency then wait, and ranks eligible teams by fixture ETA, distance and stable ID. The comparison projects capacity across competing incidents. It exposes exclusion reasons and missing inputs. It cannot create an assignment. | Live team readiness, performance/fairness evaluation and reviewed OD-18 promotion, authorized Operator decision capture with override, and DD-12 dispatch evidence. |
| FR-OBS-04/05 and FR-AI-RV-01 | Admin evidence requests now require a contributor-visible explanation. Flutter submits an optional image or text follow-up through the existing intake path and binds it to a matching open request owned by the citizen. Replay returns the original receipt after the request closes. Existing human decisions, asynchronous assessment and private notes are preserved. | Full correction and expiry lifecycle, protected real evidence policies, production model promotion and durable worker history. |
| DD-06 and FR-SOS-02/04/06 | Admin and Rescue displays show elapsed queue age and an explicit delay after 60 seconds. The MySQL test observed a committed HIGH initial urgency with the worker stopped, then ran the rule worker independently. The original delivery and assignment boundaries still apply. | Real authority notification channels and acknowledgement, priority override and role/jurisdiction sign-off. |
| FR-ROUTE-03/05/06/07/09 | Flutter sends Express `start` and `destination`, consumes provider timestamps and [longitude, latitude] geometry, and reports unknown road freshness. Outage or malformed upstream data yields no geometry or fabricated ETA. Express rejects invalid route-found/no-route contradictions and missing calculation time. | The live map keeps routing disabled. Approved road graph, road authority and traffic evidence, route calculation and diverse alternatives, and a real provider acceptance run remain open. |
| DD-15 and FR-MP-01/02/03/04/05 | A separate, local fixture table records synthetic aliases, scoped assignment, pending sightings, Admin match confirmation, closure/reopen and attributed history. Flutter tracks the case, Admin reviews it, and the assigned Rescue Team records a sighting. The API denies access by unrelated citizens, teams and Operator, and removes team visibility after match confirmation. | Identity, photos, guardian consent and lawful basis, private search and media, cross-case deduplication, verified notifications, retention and independent disclosure approval are still gated. |

### Executed evidence

- Backend build and suite passed 213 tests, 0 failed and 5 skipped in the default run. Dashboard Vitest passed 38 tests. Both production dashboards and Flutter Web built and ran. Flutter analysis was clean and all 116 tests passed.
- The modified launcher upgraded a disposable fixture from 18 to 19 migrations. The fresh regression fixture applied all 19. One initial integration run incorrectly copied the category from a different report into its follow-up. It received the expected category-conflict response. The corrected fixture and the full isolated MySQL regression passed, including area state/history, team exclusion, the scoped missing-person lifecycle, ground evidence, urgency delay and Task 6 auth regressions.
- The real runbook smoke passed existing account, profile, ground observation, SOS, team acknowledgement and password-recovery workflows. Chrome exercised fixture upload and display for area history and team matching. A separate citizen/Admin/Rescue Team walkthrough verified case submission, assignment, sighting, human match confirmation, closure and Flutter readback. Two initial automation selectors were corrected for the workbench dropdown and grouped Flutter case status.
- Four Python tests passed, and authenticated Express calls returned both saved FastAPI model outputs. The current live routing check returned HTTP 503. Local synthetic evaluations reproduced 87/87 text classifications and 471/600 priority classifications. The existing validator consumes report text. The priority model consumes category, severity, affected people and competing incidents. These are separate from team matching, geographic risk and routing.

### Changes

- Added MySQL migrations `9i_add_area_risk_exercises` and `9j_add_missing_person_exercises`, corresponding Prisma/readiness changes and demo flags.
- Added `backend/src/services/areaRiskExercise.service.ts`, `teamMatchingExercise.service.ts`, `backend/src/routes/missingPersonExercises.routes.ts` and `backend/scripts/intelligence-fixture.mjs`. Extended operations, ground report, emergency intelligence and the routing HTTP adapter.
- Added Admin/Rescue components `IntelligenceExercises.tsx` and `MissingPersonExercises.tsx`, integrated them into the two existing dashboards and updated `EmergencyIntelligence.tsx` and `GroundReportDesk.tsx`.
- Added Flutter `missing_person_exercise.dart`, linked it from Settings and updated ground evidence intake, map labels and the remote route adapter. Extended backend, MySQL and Flutter tests.
- Updated the compliance matrix, roadmap, implementation and project progress, runbook and this report. Work remains unstaged on `feature/phase-1` at base `44a5a81`.

Continue with approved graph and closure acquisition, synthetic A* and diversity comparison, and the governed area and missing-person prerequisites in the [completion roadmap](../analysis/FULL_PLATFORM_COMPLETION_ROADMAP.md).

## Task 9 community assistance, relief and recovery · 1 December 2026

Strict compliance remains **11 of 219 (5.0%)**. The matrix now records 11 VERIFIED, 142 TESTED PARTIAL, 23 IMPLEMENTED PARTIAL, 34 BLOCKED and 9 NOT STARTED. No Task 8 acceptance checkpoint was present in this workspace.

| Requirements | Task 9 implementation and executed evidence | Remaining scope |
|---|---|---|
| FR-ASSIST-03/04, FR-VER-02/03, FR-WAL-08/09/10 | Volunteers retain the existing offer, acceptance, start and completion flow. One Admin can record alternative exercise evidence for an unreachable recipient, then a different Admin verifies it. Statuses distinguish alternative review, direct confirmation and inability to verify. Concurrent verify posts one 25-point credit in the same ledger. Scoped histories and reward cursor paging deny foreign access and omit private review data on citizen reads. Existing verification and reversal tests passed. | Operational safeguards and approved alternative evidence under OD-11, external delivery evidence, ground-report policy, daily caps and sanctions. |
| DD-16, FR-REC-01/02/03 | Citizens submit synthetic needs by category, area, unit and quantity. Admin approves or rejects them and records stock by agency, area, unit, custodian and count time. Atomic reservation prevents overspend. Handover, citizen receipt and custodian reconciliation have separate states. Chrome verified intake through reconciliation. | Live custody and eligibility grants, source freshness and evidence of field distribution. |
| DD-17, FR-COMP-01/02/03/04/05 | Owner-scoped applications support evidence request, reference resubmission, approval or rejection and an independently reviewed appeal. MySQL checked cross-case denial, replay and revision conflicts, refusal of amounts, and refusal of an unsupported paid action. | Approved schemes and delegated jurisdiction, protected real documents, notifications, retention and verified settlement. |
| DD-16, FR-REC-04 and FR-LIFE-02 | Admin creates a dated milestone tied to a verified incident. The owner records progress and submits closure evidence. A different Admin closes it. Assigned Rescue Team users see only scoped recovery milestones, with private event references omitted. | Real recovery handoffs and long-term governance. |

Both disposable fixtures applied all 20 migrations. Migration `9k_add_relief_and_assistance_review` adds the exercise stock, cases and events and extends the existing assistance status enum. The existing points ledger tables still own all credits and reversals.

### Executed tests

- Backend build and suite passed 213 tests, failed 0 and skipped five gated tests. The separately executed faculty regression passed on disposable MySQL, including one-winner stock and credit races, persisted reconciliation, rejection, appeal, reversal, scoped histories and cursor denial.
- Dashboard Vitest passed 38 tests. Both dashboard type checks and production builds passed. Flutter Web built and ran. The runbook smoke passed account recovery, ground reporting, SOS, rescue assignment and readback.
- Chrome submitted a citizen relief need, recorded Admin stock, approval, allocation and handover, then recorded citizen receipt and Admin reconciliation. The first browser attempt timed out while selecting the case before its refreshed handover state was visible. Waiting for that response resolved the test.
- Final Flutter analysis was clean and all 116 tests passed. Two intermediate reruns encountered disk exhaustion. Removing generated test artifacts and a completed disposable regression fixture made room for the passing serial run.

### Files changed

- Backend and database: `backend/prisma/schema.prisma`, `backend/prisma/migrations/9k_add_relief_and_assistance_review/migration.sql`, `backend/src/db/readiness.ts`, `backend/src/app.ts`, `backend/src/routes/community.routes.ts`, `backend/src/routes/reliefExercises.routes.ts`, `backend/scripts/demo-start.sh` and `backend/tests/integration/faculty-demo.mysql.test.ts`.
- Clients: `dashboard/src/app/page.tsx`, `dashboard/src/components/CommunityDesk.tsx`, `dashboard/src/components/ReliefExercises.tsx`, `dashboard/rescue-dashboard/app/page.tsx`, `mobile-app/lib/features/settings/settings_screen.dart`, `mobile-app/lib/features/assistance/community_screen.dart` and `mobile-app/lib/features/assistance/relief_exercises_screen.dart`.
- Documentation: compliance matrix, roadmap, implementation progress, project progress, demo runbook and this acceptance report. Work remains unstaged and uncommitted on `feature/phase-1` at base `44a5a81`.

Implement delegated custodian/reviewer scope and protected document custody next, then exercise approved recipient notices and audit retention. Real eligibility and payments remain subject to DD-17 and OD-13 approval.

## Task 10 document custody and independent review · 1 December 2026

**Disposition.** TESTED for the synthetic exercise below. Production custody and phase exit remain BLOCKED. A recount of all 219 unique matrix rows gives 11 VERIFIED, 142 TESTED PARTIAL, 23 IMPLEMENTED PARTIAL, 34 BLOCKED and 9 NOT STARTED. Strict compliance is 11/219 (5.0%, rounded).

| Requirements | Implemented and exercised | Limit of the evidence |
|---|---|---|
| FR-REC-01–04, FR-LIFE-02, FR-ADM-08, FR-RES-08 | A stock owner can delegate a matching stock and relief case to another active exercise Admin. A different person reviews the need. Row locks serialize assignments, stock reservation and case transitions. Handover, receipt and reconciliation remain distinct. Recovery evidence is visible to the milestone owner, assigned reviewer and active assigned team. Independent closure requires the case reviewer grant. | The local Admin role manages exercise grants. Live agency/jurisdiction, field authority, eligibility and distribution need approval. |
| FR-COMP-01–05, NFR-SEC-01/04, NFR-PRIV-04 | Citizen supplies a synthetic text file. The server checks content and size, associates category and version with the application, records uploader and time, encrypts with AES-256-GCM and checks SHA-256 on retrieval. Version conflicts fail. Decisions reference the evidence revision, and returning a case for evidence requires a newly uploaded version before resubmission. Applicants see their own documents and applicant-visible reasons. Original reviewer cannot decide the appeal. | Text-only exercise, 8 KiB. No real identity, banking or payment documents, approved amount calculation, payment or settlement. Production key management, content handling, retention, erasure and backup disposition remain open. |
| FR-ASSIST-03/04, FR-VER-02/03 | An Admin records alternative evidence and names an independent active Admin. The alternative evidence is encrypted on new writes. The assigned reviewer can read it, and the recorder cannot verify or reject their own evidence. Tests also exercised recipient confirmation, concurrent verification, single credit and reversal on the existing ledger. | Legacy events retain their historical format and independence checks. Operational evidence and reward policies remain subject to OD-11/12. |
| FR-MP-01/03/04 | New synthetic sighting references use authenticated encryption. The Admin responsible for the current search assignment can inspect the reference and review the sighting. Another Admin receives redacted history and cannot confirm it. Responder and reporter projections remain restricted. | Real-person photos, consent, guardian contact, disclosure and safeguarding retention require competent authority. |
| NFR-AUD-03 | Case custody events record attributed assignments, revocations, listing, reads, versions, evidence links and resource access denials. Grant expiry is enforceable on every new protected request. The grant stores the effective expiry, and history inspection records observed expiry once. Sensitive sighting and alternative-evidence history reads are attributed. Ordinary APIs expose no audit edit or document deletion. | Production independent audit-reader/write-role controls, correlation across every denial, scheduled retention and tamper resistance remain open. A downloaded copy cannot be recalled. |

**API and migration integration.** Flutter and both dashboards use the existing authenticated Express API. Case grants and versioned documents are nested under `/api/v1/relief-exercises/:id/custody`. The existing community match actions, sightings, workflow events and reward ledger remain authoritative. New blobs use the existing private Prisma/MySQL database. Demo provisioning generates an independent key in the fixture environment. A clean socket-only MySQL deployment applied the full migration chain including `9l_add_case_custody`, `9m_assign_assistance_evidence_reviewer`, `9n_scope_sensitive_evidence_reads` and `9o_add_citizen_review_reason`. A separate previously populated disposable fixture also applied the additive upgrade.

**Tests and walkthroughs.**

- Express TypeScript build passed. Default backend suite passed 213 tests with five gated skips. The separately enabled faculty MySQL integration passed on the final clean fixture. It exercised case and stock scope, expiry/revocation, incompatible roles, foreign users/cases, wrong teams, protected versions, invalid/oversized text, wrong digest, refused deletion, audit history, resubmission and competing appeal decisions. The race returned one success and one conflict.
- A separate attempt to replay the full faculty suite on an already used isolated database found two verified flood observations where that fixture expects one. This stopped that run before custody assertions. The final fresh-fixture run passed without clearing earlier records.
- Dashboard Vitest passed 38 tests and both Next.js production builds passed. Flutter analysis reported no issues, all 116 tests passed, and Flutter Web built. Native mobile builds and physical-device walkthroughs were not performed.
- In headless Chrome with real local services, Flutter selected an exercise text file, received HTTP 201, reopened the recorded version and displayed its contents. Admin assigned a reviewer, who found the case in their queue, previewed and downloaded its evidence, then received access denial after revocation. Rescue document access was exercised through the API. The browser run covered evidence handling; the later applicant-reason projection was verified in MySQL and in the final builds.

**Files touched by Task 10.**

- Backend and schema: `backend/prisma/schema.prisma`, the four migration SQL files named above, `backend/scripts/demo-env.sh`, `backend/src/db/readiness.ts`, `backend/src/routes/{caseCustody,reliefExercises.routes,community.routes,missingPersonExercises.routes}.ts`, `backend/src/services/exerciseEvidence.ts`, and `backend/tests/integration/faculty-demo.mysql.test.ts`.
- Clients: `dashboard/src/components/{CaseCustody,ReliefExercises,CommunityDesk}.tsx`, shared relief component on both dashboards, `mobile-app/lib/features/assistance/relief_exercises_screen.dart`, `mobile-app/pubspec.yaml`, `mobile-app/pubspec.lock`, and the macOS DebugProfile and Release file-read entitlements.
- Tracking: `PROJECT_PROGRESS.md`, `docs/analysis/FULL_SRS_COMPLIANCE_MATRIX.md`, and the implementation progress, final acceptance and demo runbook under `docs/project-overview/`. Implementation stayed on `feature/phase-1` at `44a5a81`. Existing Task 1–9 work is interleaved in the working tree. Nothing was staged or committed.

## Task 11 disaster communication and offline operations

**Disposition.** TESTED for the local communication and offline-storage subset. Production release and the communication phase exit are BLOCKED. The baseline remains `feature/phase-1` at `44a5a81`. Existing Task 1–10 edits remain in the working tree.

**SOS and event lifecycle.** The incident, triage, assignment, human warning, ground-evidence, relief, recovery and private missing-person workflows write scoped events inside the originating MySQL transaction. An idempotency key prevents duplicate creation. A restartable worker populates the existing recipient inbox, selects urgent work first, processes up to 25 events per pass and advances a cursor through 100 candidate accounts at a time. Workers recheck the assignment and authorized audience. Published area warnings use warning snapshots, eligible location leases and prior recipients for revisions. The nearby SOS audience retains its existing rules. Generic private-case updates carry no document, photograph or precise victim location. Human approval remains in the existing warning publication workflow.

**Delivery evidence.** Inbox availability follows a committed recipient row. Opening records a read timestamp. Explicit human acknowledgement records a separate timestamp. Acknowledging an SOS notice sends a scoped confirmation to its reporter. An assigned team's field acknowledgement is a separate incident workflow event. Device attempts record queued, provider accepted, device reported, failed, expired or cancelled outcomes as applicable. A transient provider failure schedules bounded retries after 1, 5 and 15 minutes. The synthetic provider receives a generic wake-up and scoped fixture token digest. A session-bound test receipt supplies the exercise device evidence. Real FCM/APNs credentials, native token provisioning, foreground/background presentation and live handset receipts remain outstanding.

**Clients and recovery.** Both existing staff dashboards use authenticated ten-second polling, pagination and refresh. Flutter retrieves the same persisted history and can cache it in protected native storage. Server-side recipient and active assignment checks apply on history reads and actions. Operators have no exercise-wide Admin audience. Operational jurisdiction grants are outstanding. After a client disconnect the server retains history; there is no measured operational latency or hosted availability guarantee.

**Flutter storage.** The authenticated native scheduler uses SQLite and per-account authenticated encryption with a vault-backed key. It validates migration of the prior account report file before removing that copy. Ground reports retain approved attachment bytes with the logical submission, and community listing creation retains its idempotency key. The scheduler prioritizes SOS, persists attempt counts, uses bounded exponential backoff with jitter and supports manual retry. Capacity is 100 queue items and 25 MiB, reserving ten slots for SOS. An unresolved SOS is preserved on capacity failure. A previously authenticated account can reopen protected data after a connectivity failure using its stored session marker. Web is online-only. Host tests used a test key vault; hardware vaults and operating-system background scheduling still require native acceptance.

**Relay and release dependencies.** Flutter discovery exposed Chrome and macOS. No Android/iOS device pair, enrolled peer identity, approved emergency gateway or verified Bluetooth/Wi-Fi Direct transport was available. The existing mock gateway provides no physical evidence. FR-BT-01 through FR-BT-12 and FR-COM-02 through FR-COM-05, FR-COM-07 and FR-COM-08 remain blocked. Peer discovery, authenticated encrypted transfer, hop/expiry enforcement, handoff and gateway-to-backend reconciliation remain outstanding. Other release gaps include real provider integration, agency jurisdiction grants, production rollout/retention approval, fleet background sync, representative disaster loads and full attachment/conflict recovery on devices.

**Requirements and phase exit.** FR-SOS-01/02/03/06, FR-CIT-08/09/10, FR-NOTIF-01, NFR-NOTIF-01, FR-OFF-01–12, FR-COM-01/06, NFR-SEC-08 and NFR-RES-01/02 have relevant evidence. The connected workflows also support FR-RES-01/03/06, FR-OBS-03/04, FR-REC-01/04 and FR-MP-05. Strict compliance remains **11/219 (5.0%)**, with 144 TESTED PARTIAL, 21 IMPLEMENTED PARTIAL, 34 BLOCKED and 9 NOT STARTED. FR-OFF-10 and FR-OFF-12 moved to TESTED PARTIAL. The current phase stays open.

**Executed acceptance checks.**

| Surface | Command or evidence | Result |
|---|---|---|
| Backend | `npm run build` and `npm test` | TypeScript compiled. 213 passed and 5 opt-in checks skipped in the default suite. |
| Database | `backend/scripts/demo-env.sh`, `prisma migrate deploy` and `tests/integration/faculty-demo.mysql.test.ts` with communication, nearby, triage, ground, relief and missing-person flags | The fresh fixture applied all 26 migrations. The prior Task 11 fixture upgraded from 9p to 9q. The isolated integration scenario passed. It checked duplicate SOS, outage and receipt states, scoped acknowledgements, invalid tokens, ground-evidence notices restricted to the contributor and assigned team as applicable, and recovery of 110 distinct records across pages. A rerun on a populated fixture hit the fresh-history assertion. A newly provisioned fixture passed the expanded regression. One measured fixture run took 424 ms for the burst and readback. This is local timing evidence. |
| Flutter | `flutter analyze --no-pub`, `flutter test --no-pub` and `flutter build web --no-pub` | Clean analysis, 119 tests passed and Web build passed. The protected-store tests verified the stable ID and attachment on replay, retry delay persisted across reopen, an uncorrelated response retained the pending item and a correlated receipt cleared it. |
| Dashboard | `npm test`, `npm run build` and `npm run build:rescue` | 39 tests passed and both builds passed. Component coverage includes recovery from a simulated disconnect. |
| Browser | Headless Chrome against the rebuilt disposable exercise | Admin acknowledged an SOS. The assigned Rescue Team saw the assignment and recorded its field acknowledgement. Flutter Web displayed the team acknowledgement in the reporter's communication inbox. |
| Emulator and physical devices | Flutter device discovery | Only Chrome and macOS were available. No emulator or physical-device run was performed. |

**Files changed for this task.**

- Backend database and launch: `backend/prisma/schema.prisma`, `prisma/migrations/9p_add_communication_delivery/migration.sql` and `9q_link_sos_communication/migration.sql` under backend, `backend/scripts/demo-start.sh`, `backend/src/db/readiness.ts`, `app.ts` and `server.ts` under backend/src.
- Backend producers, consumers and tests: `communication.routes.ts`, `community.routes.ts`, `nearbyEmergency.routes.ts`, `disasterAlerts.routes.ts`, `groundReports.routes.ts`, `missingPersonExercises.routes.ts` and `reliefExercises.routes.ts` under backend/src/routes. `communication.service.ts`, `nearbyEmergency.service.ts`, `incident.service.ts`, `emergencyTriage.service.ts` and `rescueAssignment.service.ts` under backend/src/services. `backend/tests/integration/faculty-demo.mysql.test.ts`.
- Dashboards: `dashboard/src/components/CommunicationInbox.tsx`, `dashboard/src/app/page.tsx`, `dashboard/rescue-dashboard/app/page.tsx`, `dashboard/src/test/CommunicationInbox.test.tsx`.
- Flutter: pubspec and lockfile, generated macOS plugin registration, Android MainActivity and iOS AppDelegate credential handlers, `lib/app.dart`, `lib/main.dart`, protected report store, remote emergency repository, emergency model, offline banner, ground reports, community assistance, My Reports, communication inbox, Settings and citizen session. Tests include protected SQLite queue and citizen session restoration.
- Documentation: project progress, implementation progress, compliance matrix, this report and the demo runbook.

## Task 12A ground reports with mandatory photographs

**2 December 2026 · TESTED on the disposable integrated platform.** Flutter, Express, MySQL, the Admin desk, the existing notification inbox and the encrypted native queue share the versioned ground-report contract. A completed receipt identifies the submission, immutable evidence record and revision, committed photo count and server creation time. Staff review and text assessment can proceed after receipt.

| SRS scope | Implementation and acceptance evidence |
|---|---|
| FR-CIT-07, FR-OBS-01/02/03/06 | Flutter accepts a 10–2000-character description and 1–5 picker-supplied JPEG/PNG files. Preview, removal, count, limit feedback and separate optional observation time/GPS are available. Device pickers can determine the format supplied to the app. The app sends those bytes without requesting resizing or JPEG quality conversion. Express decodes the actual bytes, checks dimensions and strips metadata from a separate Admin derivative. The fixture exercised invalid text, zero/six photos, corrupt and disguised content, size/pixel excess, missing time/location, five 600,000-byte JPEGs and the 12,000,000-pixel boundary. Standard emergency and Quick SOS retain their existing intake rules. |
| FR-OBS-03/07, FR-API-04, NFR-SEC-06 | Validate in memory before storage. Commit the report, ordered encrypted photos, pending assessment state and enabled notification event in one transaction. An injected database constraint failed on photo two. Report and photo counts showed full rollback. No staging objects require deletion. Concurrent same-ID requests returned 201 and 200 for one record. Changed evidence conflicted. Equivalent single-photo field formats replayed the same receipt. Versioned responses preserve prior evidence sets. |
| FR-OFF-01/02/03/04/05/06/07/08/09/10/11/12 | The existing account-bound AES-GCM SQLite queue retains the exact text, timestamp, photos and logical ID. An interrupted transfer restarts the whole bounded request. Host tests exercised restart, backoff, incomplete and correlated receipts, indexed validation failure, correction after restart, stale correction denial, quota and preservation of queued SOS. An unconfirmed or conflicting response retains the pending payload. Web requires connectivity and retains an unconfirmed draft only while the screen is open. |
| FR-OBS-04/05, FR-ADM-08, FR-VER-01/02/03/04, NFR-AUD-03, NFR-PRIV-04 | The isolated fixture is one review jurisdiction with an explicit revocable grant for its two designated Admins. The service checks the grant on every Admin route. The same independently authenticated reviewer must open every active derivative before verifying. Its SHA-256 digest is checked and the access is appended to the existing custody event table before release. Human decisions record actor, revision, time, notes and usefulness. Follow-ups require the contributor and matching open request revision. Historical evidence, decision reasons and GPS/time are visible according to role. Rescue has an assigned-incident text projection. No original-photo retrieval endpoint exists. |
| FR-NOTIF-01, NFR-NOTIF-01 | Existing staff, owner and assigned-team inbox events carry scoped status changes. Integration tests exercised owner-only requests/outcomes, assigned-team visibility and denial to the reserve team. |
| FR-AI-RV-01/02, FR-WAL-04/09/15, FR-PEN-01–04 | Preserved original submitted text, encrypted picker-supplied sources, ordered evidence references and digests for future authorized assessment. The existing asynchronous text worker and trained artifacts remain in their prior roles. Model 1 multimodal inference, CLIP evaluation and authenticated ai.ts/faculty_api.py reconciliation remain Phase 5 work. Ground credits and the proposed 25-point penalty are inactive. The exercise checked the existing Community Assistance ledger across submission and review. The Phase 6 policy is five points per eligible useful observation, capped at three credits and 15 points per contributor per UTC day. |

### File and migration inventory

The checkout already contained Task 12A implementation in progress. The following inventory distinguishes the additional work from the components it extends.

| Area | Paths relative to repository root |
|---|---|
| Existing working-tree implementation extended | `backend/prisma/schema.prisma`, `backend/src/db/readiness.ts`, `backend/src/routes/groundReports.routes.ts`, `backend/src/services/groundReportEvidence.ts`, `backend/src/services/communication.service.ts`, `backend/scripts/demo-seed.ts`, `backend/scripts/demo-check.mjs`, `backend/tests/groundReportEvidence.test.ts`, `backend/tests/integration/faculty-demo.mysql.test.ts`, `dashboard/src/components/GroundReportDesk.tsx`, `mobile-app/lib/features/report_emergency/ground_reports_screen.dart`, `mobile-app/lib/features/nearby/communication_inbox.dart`, `mobile-app/lib/data/local/protected_report_store.dart`, `mobile-app/lib/data/remote/remote_emergency_repository.dart`, `mobile-app/test/remote/protected_queue_test.dart` |
| New in this continuation | `backend/prisma/migrations/9s_ground_original_and_demo_review_scope/migration.sql`, `backend/prisma/migrations/9t_ground_read_audit/migration.sql`, `mobile-app/test/features/ground_reports_screen_test.dart` |
| Reused | Existing `9r_add_ground_photo_custody/migration.sql`, bounded parser in `backend/src/app.ts`, authenticated encryption in `backend/src/services/exerciseEvidence.ts`, `groundAssessment.service.ts`, notification delivery, auth/session middleware, Rescue assignment projection, Community Assistance ledger, Admin dashboard proxy, `dashboard/src/test/GroundReportDesk.test.tsx`, Flutter API client, native credential store, and demo provisioning/launch scripts |
| Traceability | `PROJECT_PROGRESS.md`, `docs/project-overview/{IMPLEMENTATION_PROGRESS,DEMO_PROGRESS,DEMO_RUNBOOK,FINAL_ACCEPTANCE_REPORT}.md`, `docs/analysis/{FULL_SRS_COMPLIANCE_MATRIX,PHASE_IMPLEMENTATION_BACKLOG}.md` |

Migration 9r adds revision-linked follow-ups, photo-count metadata, ordered encrypted derivatives and review usefulness. Migration 9s adds nullable encrypted originals and a default-deny synthetic reviewer grant. Migration 9t extends the existing custody audit with a ground-report parent and preserves its exactly-one-parent constraint. Older rows can lack original bytes and revision 1.4 completeness. New synthetic originals remain private to the disposable fixture. The SQLite v1→v2 upgrade adds nullable failure-status and photo-position columns without replacing existing encrypted payloads.

### Verification and release boundary

| Execution | Result |
|---|---|
| Express/TypeScript | Build passed. Backend test runner reported 216 passed, zero failures and five skipped. The opt-in faculty integration was separately executed. |
| Fresh socket-only MySQL | All 29 migrations applied. One full faculty integration scenario passed with ground, communication, nearby, triage, relief and missing-person paths enabled. Covered transactional rollback, concurrency, grant revocation, review history, original byte equality, assigned-team visibility, SOS, evidence custody and wallet regression. |
| Flutter | Static analysis passed. 122 host tests passed, including widget preview/removal, required text/photos, encrypted reopen, same-ID correction and lost/partial receipts. Citizen Web build passed. |
| Existing Python models | Four faculty-model tests passed for provenance, synthetic text assessment, incident priority and invalid input. |
| Dashboards | 40 tests passed. Admin and Rescue production builds passed. The Admin component test opens each photo, checks displayed integrity and submits an independent decision. |

The documented launcher and HTTP smoke script also passed six connected checks through the running services, including photo retrieval through the Admin proxy, human decision and citizen readback, Quick SOS replay, assigned-team acknowledgement, account recovery and session revocation. There was no physical-device or interactive browser walkthrough in this run.

An early MySQL fault-injection test attempted trigger creation through Prisma's prepared-statement protocol. The final test uses a fixture-only check constraint, removed in a finally block. The Flutter host initially encountered a pre-existing cache link to an unavailable RAM volume. The generated test cache now uses an ordinary local directory. Its original symlink was preserved at `/tmp/resq12a-existing-cache-link`. Production and shared databases were outside the test targets.

**Operational acceptance is BLOCKED.** Real-person original custody needs authorized readers, key custody, DD-21 retention/hold and backup/restore enforcement. The fixture grant covers one disposable jurisdiction. Production geographic delegations, independent audit custody and physical Android/iOS picker, key-store, interruption and background evidence remain open. Hosted push and relay retain Task 11 gates. No physical-device or multimodal performance result was inferred.

**Strict compliance.** Previous published revision 1.3 result was 11/219 (5.0%). On revision 1.4 the starting and ending strict count is **11/223 (4.93%)**. Matrix dispositions are 11 VERIFIED, 146 TESTED PARTIAL, 21 IMPLEMENTED PARTIAL, 34 BLOCKED and 11 NOT STARTED. No phase exit or release approval was recorded. Implementation base is `feature/phase-1` at `44a5a81e44dfda7f37549e7262360ba2c838a5bd`. Task work remains unstaged. Initial Git status listed 114 pre-existing modified or untracked entries. At final inspection it had 67 modified tracked paths and 52 untracked entries under normal Git status reporting. The branch is one commit ahead of its remote-tracking branch.

## Task 12B multimodal ground-intelligence assessment

**2 December 2026 · TESTED for the local Phase 5 workflow.** Express uses the existing post-commit worker, protected review derivatives and private FastAPI service. A report can receive an advisory for every declared photo and its text. The citizen receipt, human review, SOS, area risk, team matching, routing, existing wallet and simulation-only RL retain their own decision paths.

| SRS requirements | Evidence and boundary |
|---|---|
| FR-AI-RV-01/02, FR-OBS-03/04 | The original saved validator provides the text label, indicators and model score. The existing CLIP implementation runs on every available derivative. The private response records image position/digest, category ranking, quality problems, attributed text and image observations, consistency explanation and a human-review requirement. Exact matching source-file digests identify possible reuse within a submission or earlier separate reports in the single fixture jurisdiction. Repeated files and conflicting observations require interpretation. |
| FR-OBS-06/07, FR-API-04, NFR-SEC-06 | Integration retained the Task 12A transactional receipt, evidence limits, replay and rollback tests. Only the committed, integrity-checked derivatives cross the loopback service boundary. Express validates the text and complete ordered position/digest set. A text-only follow-up inherits its preceding committed set. |
| FR-ADM-08, FR-VER-02/03/04, NFR-AUD-03, NFR-PRIV-04, FR-NOTIF-01 | Admin grant checks and independent human decisions remain in force. History reads and new reassessment generations create custody audit events. Citizens see current assessment lifecycle status. Notifications still come from the existing scoped intake and human decision lifecycle. |
| NFR-AI-01/03/04/05/06 | Pinned weights, configuration, text model hash, assessment time, evidence revision, prompt version and limitations support attribution. Evaluated actual saved artifacts, five diagnostic image/text combinations and existing synthetic holdouts. Independent regional/subgroup and adverse-case acceptance remains open. |

**Database and APIs.** Migration `9u_ground_assessment_history` adds an assessment generation to the existing report, immutable `ground_assessment_runs` with a unique submission/generation/attempt key, and a source-file hash index. Migration copies older text assessments into history before making photo-bearing rows eligible for the upgraded worker. The worker commits its lease-fenced report projection and history entry together. Each attempt has an ID, timestamp and outcome. Leases expire after 60 seconds. Inference has a ten-second HTTP deadline and three bounded attempts per generation. The current and prior generations remain available through paginated `GET /api/v1/operations/ground-reports/:id/assessments`. The existing Admin `POST .../:id/assess` supports a checked submission ID and generation. Active or already queued work is coalesced. A stale reassessment request returns 409.

**Models.** Model 1 reuses Report validation `demo-1 (SIMULATED data)`, SHA-256 `92c51a48f211cc20e8bd51c8177d5b919332b423ec35679cde53a28480661c45`. The separate Incident priority artifact retains the same version and SHA-256 `258e3ee33ec2d78fc8166d56b9e08e772fd9754efeb6b280ba0460d12f419bb9`. CLIP ViT-B/32 uses revision `3d74acf9a28c67741b2f4f2ea7635f0aaf6f0268` and weight SHA-256 `a63082132ba4f97a80bea76823f544493bffa8082296d62d71581a4feff1576f`. The loader verifies weights and preprocessing/tokenizer configuration locally. No model was retrained. The first CLIP loading attempt selected an incompatible TensorFlow/Keras path. Explicit PyTorch loading resolved it and the repeated evaluation produced real prompt rankings.

| Reference and diagnostic caption | Observed outcome |
|---|---|
| USGS San Diego flooded road, flood caption | Flood/waterlogging top prompt 0.7798. CONSISTENT. |
| Same flood photograph, fire caption | Same visual ranking. INCONSISTENT. The evaluator records a disagreement for human review. |
| USGS Blue Ridge Parkway road damaged by landslide, landslide caption | Landslide top prompt 0.9081. CONSISTENT. The single top category omits co-occurring road damage. |
| Same landslide photograph, telephone outage caption | INSUFFICIENT_EVIDENCE. The caption has no supported condition mention. |
| Same flood photograph, negated flood caption | MANUAL_REVIEW_REQUIRED. |
| Missing and unreadable photo slots | IMAGE_UNAVAILABLE when no visual result can be used. Individual missing/corrupt positions remain in the output. |

**Evaluation limits.** Two public-domain photographs cannot establish disaster-category accuracy. Heavy rain, drainage overflow, storm/fallen-tree damage, fire and damaged infrastructure lack independent category validation. Some categories share prompts. The retained 0.40 prompt cutoff, English mention/qualification rules and pixel-quality heuristics have no operational calibration. The recorded relative scores cannot establish authenticity, location, recency or intent. The smallest next model change depends on a rights-cleared multi-label evaluation with mixed conditions, negative examples, subgroup coverage, error analysis and reviewed thresholds. Source links, file hashes and repeatable commands are in the [AI README](../../resq_ai_demo/README.md).

| Executed check | Actual result |
|---|---|
| Python model and comparison tests | Eight passed. Original simulated text holdout had 87/87 correct, with 69 likely-genuine and 18 suspicious examples. The synthetic priority holdout had 471/600 correct (78.5%). Neither dataset measures real-world hazard accuracy. |
| Real image pilot | Five diagnostic caption/photo cases across two reference files ran against the pinned model. A direct unauthenticated FastAPI assessment request returned 401. |
| Backend and MySQL | TypeScript build passed. Backend suite reported 217 passed, zero failed and five skipped. Separately, a fresh socket-only MySQL fixture applied 30 migrations and passed the live authenticated full-platform scenario. It checked one/five-photo inference, service failure, automatic retry after the backoff window, concurrent reassessment races, history preservation, contributor/responder access denial, inherited revision evidence, SOS, scoped notifications, custody and wallet regression. A separate upgrade probe retained both prior text results and requeued only the photo-bearing row. The documented launcher and HTTP smoke also passed real image inference through the Admin proxy, citizen readback, human verification and Quick SOS acknowledgement. |
| Dashboard and Flutter | Dashboard suite reported 41 passed, including per-photo review, assessment history, failure state and reassessment. Admin and Rescue builds passed. Flutter analysis passed, 122 tests passed, and the Citizen Web build passed. |

**Files.** Model changes are in `resq_ai_demo/{faculty_api.py,pipeline.py,multimodal.py,ai.ts,test_multimodal.py,evaluate_ground.py,README.md}`. Backend integration uses `backend/src/{integrations/facultyModel.ts,services/groundAssessment.service.ts,routes/groundReports.routes.ts,db/readiness.ts}`, Prisma schema/migration, `backend/scripts/demo-check.mjs`, `backend/tests/groundModelContract.test.ts` and the existing faculty MySQL integration test. The dashboard uses `GroundReportDesk.tsx`, `GroundAssessmentHistory.tsx` and `GroundReportDesk.test.tsx`. The citizen status label changed in `ground_reports_screen.dart`. Updated project progress, implementation and demo progress, demo runbook, system architecture, Phase 5 backlog and the compliance matrix.

**Release assessment.** Strict compliance before and after Task 12B is **11/223 (4.93%)**. FR-AI-RV-02 moved from NOT STARTED to TESTED PARTIAL. Operational evidence permissions, retention/legal holds, independent model evaluation, fairness and monitoring, geographical reviewer authority and promotion approval remain BLOCKED. Ground-report rewards and penalties remain inactive. The implementation base is `feature/phase-1` at `44a5a81e44dfda7f37549e7262360ba2c838a5bd`, one commit ahead of the remote-tracking branch. The initial checkout contained 67 modified tracked paths and 52 untracked entries. Final Git status reported 73 modified tracked paths and 58 untracked entries. Nothing was staged or committed.

## Task 12C · Ground-report rewards

**Decision, 2 December 2026.** The ground-reward lifecycle passed a disposable activation exercise. Operational issuance is **BLOCKED**. The migration seeds a disabled policy. Only an explicit, owner-authorized policy record can permit a five-point credit. The proposed 25-point penalty remains inactive. Strict SRS 1.4 verification remains **11 of 223 (4.93%)**.

### Requirement disposition

Statuses in this table refer to the full SRS requirement. The automated evidence covers the ground-report subset. Each ID within a grouped row has the stated transition.

| SRS IDs | Previous → current | Evidence and remaining boundary |
|---|---|---|
| FR-WAL-15 | NOT STARTED → TESTED PARTIAL | Disabled verification posted zero. An expressly authorized MySQL fixture exercised five points once per report, three original postings per contributor and UTC day, midnight, independent contributors, replays, reversal and shared assistance history. Operational activation and reconciliation sign-off remain open. |
| FR-WAL-01, FR-WAL-04, FR-WAL-05, FR-WAL-06 | TESTED PARTIAL → TESTED PARTIAL | Revision, contributor, policy and source links reconcile in one history. A mixed wallet went from 15 to 40 available points after verified assistance, then back to 15 after its independent reversal. Other contribution categories, pending/disputed totals and the full catalogue remain open. |
| FR-WAL-07, FR-WAL-08, FR-WAL-09, FR-WAL-10, FR-WAL-14 | TESTED PARTIAL → TESTED PARTIAL | Unique source, preserved original, attributed compensating entry, independent correction authority, owner-only history and transactional outbox exercised. Full operational dispute, appeal, abuse and recognition workflows remain open. |
| FR-OBS-03, FR-OBS-04, FR-OBS-06, FR-VER-02, FR-VER-03, FR-VER-04, FR-AI-RV-02 | TESTED PARTIAL → TESTED PARTIAL | Reuses the active photo set, integrity checks and human review. A reviewer records usefulness, corroborated unique evidence and rationale. A suspicious assessment alone produced zero credit. Reassessment and another verification did not duplicate a credit. Human evidence adjudication, operational jurisdiction and field validation remain required. |
| FR-VER-01 | BLOCKED → BLOCKED | Versioned exercise evidence dispositions exist. Owner adoption of the operational evidence and alternative-verification procedure remains open. |
| FR-NOTIF-01, NFR-NOTIF-01 | TESTED PARTIAL → TESTED PARTIAL | Recipient-scoped committed outbox events and recipient rows deduplicated across worker retries. External delivery and device acknowledgement were outside this exercise. |
| FR-WAL-13 | BLOCKED → BLOCKED | Ground credit and reversal inbox states exercised. Approved operational channel, appeals and conditional redemption states remain outstanding. |
| FR-PEN-01, FR-PEN-02, FR-PEN-03, FR-PEN-04 | BLOCKED → BLOCKED | Rejection, insufficient evidence and model suspicion created no deduction. The only negative ground transaction compensates an existing five-point credit. Sanction authority and due process remain outstanding. |
| FR-WAL-02, FR-WAL-03, FR-WAL-11; FR-WAL-12 | VERIFIED → VERIFIED for the first three; BLOCKED → BLOCKED for FR-WAL-12 | Reward points remain non-monetary. No redemption, withdrawal, payment or financial integration was added. |

### Persistence and interfaces

Migration `9v_ground_rewards` extends `community_rewards` in place. Assistance rows retain their existing match references. Ground rows use a distinct kind, report and review revision, policy version/change/effective date, contributor, authorizer, reason and server posting time. A unique source/kind pair and unique reversal reference protect replay. MySQL triggers protect original ground entries and the append-only policy register. Historical reviews default to unassessed reward evidence.

The writer locks the report and contributor, rechecks reviewer authority and policy, and counts original credits in the UTC posting day inside the ledger transaction. A reversal consumes no additional slot and releases none. Pre-activation submissions and a recorded cap refusal cannot be backfilled by retrying. The outbox insert uses the transaction ID as its source and commits with the ledger. The inbox worker resolves the contributor audience.

Authorized Admins see the issuance state on the desk, then the eligibility, remaining daily capacity, human verification, private rationale and correction history on the report. Citizens see a permitted outcome and actual posted entries on their report and in the shared wallet. The original reporter cannot authorize a reward. A correction reviewer must also be independent of the original credit authorizer. Ground-policy register writes belong to the authorized deployment change administrator. The ordinary runtime needs read-only access to that register.

### Verification

| Exercise | Observed outcome |
|---|---|
| Backend TypeScript build and default Node suite | Build passed. 217 passed, 6 opt-in tests skipped by default. |
| Dedicated socket-only MySQL reward suite | Passed. Raced verification and credit, concurrent same-source and cross-report requests, duplicate key insertion, independent contributors, disabled and pre-activation requests, adverse reviews, reassessment, cross-user privacy, reversal authority, immutable original, cap across UTC midnight, duplicate worker delivery and shared ground/assistance credits and reversals. Forced outbox insert failure rolled back the ledger write. Retry committed once. |
| Faculty integration suite on a separate socket-only MySQL database | Passed. Existing incident receipt, SOS/assignment, ground-report and communication flows, assistance verification, 25-point assistance credit and reversal exercised. |
| Dashboard | 42 tests passed, including disabled issuance for an otherwise eligible review. Admin and Rescue production builds passed. |
| Flutter | Analyzer passed. 123 tests passed, including a citizen receipt showing the original credit and its correction. Flutter Web release build passed. |
| Browser and device | Authenticated headless Chrome opened the real Admin ground-report desk and a report on a private local launcher. The detail showed disabled issuance and a server-supplied UTC count of 0 of 3. Three Flutter ground-report widget tests also passed in Chrome, including the citizen receipt containing a posted credit and its reversal. The citizen API was exercised by MySQL integration. No physical-device or external push-delivery exercise was performed. |

The first Chrome run submitted the sign-in form before hydration. Its native default put disposable fixture credentials in the local request URL. The shared sign-in form now uses POST for a native submission. Hydrated sign-in and access to the reward view were checked through Chrome.

### Files and release boundary

- Database and server: `backend/prisma/schema.prisma`, `backend/prisma/migrations/9v_ground_rewards/migration.sql` (new), `backend/src/db/readiness.ts`, `backend/src/services/groundReward.service.ts` (new), `backend/src/routes/groundReports.routes.ts`, `backend/src/routes/community.routes.ts`, `backend/tests/integration/ground-rewards.mysql.test.ts` (new).
- Dashboard: `dashboard/src/components/GroundRewardReview.tsx` (new), `dashboard/src/components/GroundReportDesk.tsx`, `dashboard/src/components/CommunityDesk.tsx`, `dashboard/src/components/AuthoritySignIn.tsx`, `dashboard/src/test/GroundReportDesk.test.tsx`.
- Flutter: `mobile-app/lib/features/report_emergency/ground_reports_screen.dart`, `mobile-app/lib/features/assistance/community_screen.dart`, `mobile-app/test/features/ground_reports_screen_test.dart`.
- Tracking: `PROJECT_PROGRESS.md`, `docs/analysis/FULL_SRS_COMPLIANCE_MATRIX.md`, `docs/analysis/PHASE_IMPLEMENTATION_BACKLOG.md`, and `IMPLEMENTATION_PROGRESS.md`, `FINAL_ACCEPTANCE_REPORT.md`, `DEMO_PROGRESS.md`, `DEMO_RUNBOOK.md` under `docs/project-overview/`.

The phase remains open. Owner authorization, published terms and effective date, a staffed appeal route, reconciliation sign-off, production reviewer jurisdiction and deployment privileges remain outstanding. The activation fixture used synthetic records exclusively and ended disabled. Task 12C made no SRS-baseline or AI-model changes.

### Complete working-tree status

Branch `feature/phase-1`, HEAD `44a5a81e44dfda7f37549e7262360ba2c838a5bd`, one commit ahead of the remote-tracking branch. At entry there were 73 modified tracked paths and 58 untracked paths. At completion there are 74 modified tracked paths and 62 untracked paths, including earlier tasks. The index is empty. Task 12C has no commit.

<details><summary>All paths from git status</summary>

```text
## feature/phase-1...origin/feature/phase-1 [ahead 1]
 M PROJECT_PROGRESS.md
 M backend/prisma/schema.prisma
 M backend/scripts/demo-check.mjs
 M backend/scripts/demo-env.sh
 M backend/scripts/demo-seed.ts
 M backend/scripts/demo-start.sh
 M backend/src/app.ts
 M backend/src/controllers/auth.controller.ts
 M backend/src/db/readiness.ts
 M backend/src/integrations/email/demoMailbox.ts
 M backend/src/integrations/email/verificationEmailTransport.ts
 M backend/src/integrations/facultyModel.ts
 M backend/src/integrations/routing/httpRoutingClient.ts
 M backend/src/routes/auth.routes.ts
 M backend/src/routes/community.routes.ts
 M backend/src/routes/disasterAlerts.routes.ts
 M backend/src/routes/emergencyIntelligence.routes.ts
 M backend/src/routes/groundReports.routes.ts
 M backend/src/routes/nearbyEmergency.routes.ts
 M backend/src/routes/operations.routes.ts
 M backend/src/server.ts
 M backend/src/services/emergencyTriage.service.ts
 M backend/src/services/groundAssessment.service.ts
 M backend/src/services/incident.service.ts
 M backend/src/services/nearbyEmergency.service.ts
 M backend/src/services/rescueAssignment.service.ts
 M backend/src/services/routing.service.ts
 M backend/src/services/session.service.ts
 M backend/src/utils/token.ts
 M backend/src/validators/auth.validator.ts
 M backend/tests/integration/faculty-demo.mysql.test.ts
 M backend/tests/lifecycle.test.ts
 M backend/tests/routing.test.ts
 M dashboard/rescue-dashboard/app/page.tsx
 M dashboard/src/app/page.tsx
 M dashboard/src/components/AuthoritySignIn.tsx
 M dashboard/src/components/CommunityDesk.tsx
 M dashboard/src/components/EmergencyIntelligence.tsx
 M dashboard/src/components/GroundReportDesk.tsx
 M docs/analysis/PHASE_IMPLEMENTATION_BACKLOG.md
 M docs/architecture/SYSTEM_ARCHITECTURE.md
 M docs/project-overview/DEFAULT_OWNER_DECISIONS.md
 M docs/project-overview/DEMO_PROGRESS.md
 M docs/project-overview/DEMO_RUNBOOK.md
 M docs/project-overview/IMPLEMENTATION_PROGRESS.md
 M docs/project-overview/SRS.md
 M mobile-app/android/app/src/main/AndroidManifest.xml
 M mobile-app/android/app/src/main/kotlin/com/disastermanagement/mobile_app/MainActivity.kt
 M mobile-app/ios/Runner/AppDelegate.swift
 M mobile-app/lib/app.dart
 M mobile-app/lib/core/widgets/offline_banner.dart
 M mobile-app/lib/data/remote/api_client.dart
 M mobile-app/lib/data/remote/remote_emergency_repository.dart
 M mobile-app/lib/data/remote/remote_route_repository.dart
 M mobile-app/lib/features/assistance/community_screen.dart
 M mobile-app/lib/features/map/map_screen.dart
 M mobile-app/lib/features/my_reports/my_reports_screen.dart
 M mobile-app/lib/features/report_emergency/ground_reports_screen.dart
 M mobile-app/lib/features/settings/citizen_profile.dart
 M mobile-app/lib/features/settings/citizen_session.dart
 M mobile-app/lib/features/settings/settings_screen.dart
 M mobile-app/lib/main.dart
 M mobile-app/lib/models/emergency.dart
 M mobile-app/lib/models/route_result.dart
 M mobile-app/macos/Flutter/GeneratedPluginRegistrant.swift
 M mobile-app/macos/Runner/DebugProfile.entitlements
 M mobile-app/macos/Runner/Release.entitlements
 M mobile-app/pubspec.lock
 M mobile-app/pubspec.yaml
 M mobile-app/test/remote/remote_repositories_test.dart
 M resq_ai_demo/README.md
 M resq_ai_demo/ai.ts
 M resq_ai_demo/faculty_api.py
 M resq_ai_demo/pipeline.py
?? backend/prisma/migrations/9g_add_citizen_password_recovery/migration.sql
?? backend/prisma/migrations/9h_add_citizen_refresh_tokens/migration.sql
?? backend/prisma/migrations/9i_add_area_risk_exercises/migration.sql
?? backend/prisma/migrations/9j_add_missing_person_exercises/migration.sql
?? backend/prisma/migrations/9k_add_relief_and_assistance_review/migration.sql
?? backend/prisma/migrations/9l_add_case_custody/migration.sql
?? backend/prisma/migrations/9m_assign_assistance_evidence_reviewer/migration.sql
?? backend/prisma/migrations/9n_scope_sensitive_evidence_reads/migration.sql
?? backend/prisma/migrations/9o_add_citizen_review_reason/migration.sql
?? backend/prisma/migrations/9p_add_communication_delivery/migration.sql
?? backend/prisma/migrations/9q_link_sos_communication/migration.sql
?? backend/prisma/migrations/9r_add_ground_photo_custody/migration.sql
?? backend/prisma/migrations/9s_ground_original_and_demo_review_scope/migration.sql
?? backend/prisma/migrations/9t_ground_read_audit/migration.sql
?? backend/prisma/migrations/9u_ground_assessment_history/migration.sql
?? backend/prisma/migrations/9v_ground_rewards/migration.sql
?? backend/scripts/intelligence-fixture.mjs
?? backend/src/middleware/citizenWebOrigin.ts
?? backend/src/routes/caseCustody.ts
?? backend/src/routes/communication.routes.ts
?? backend/src/routes/missingPersonExercises.routes.ts
?? backend/src/routes/reliefExercises.routes.ts
?? backend/src/services/areaRiskExercise.service.ts
?? backend/src/services/citizenRefresh.service.ts
?? backend/src/services/communication.service.ts
?? backend/src/services/exerciseEvidence.ts
?? backend/src/services/groundReportEvidence.ts
?? backend/src/services/groundReward.service.ts
?? backend/src/services/passwordRecovery.service.ts
?? backend/src/services/teamMatchingExercise.service.ts
?? backend/tests/groundModelContract.test.ts
?? backend/tests/groundReportEvidence.test.ts
?? backend/tests/integration/ground-rewards.mysql.test.ts
?? backend/tests/intelligence-exercises.test.ts
?? dashboard/src/components/CaseCustody.tsx
?? dashboard/src/components/CommunicationInbox.tsx
?? dashboard/src/components/GroundAssessmentHistory.tsx
?? dashboard/src/components/GroundRewardReview.tsx
?? dashboard/src/components/IntelligenceExercises.tsx
?? dashboard/src/components/MissingPersonExercises.tsx
?? dashboard/src/components/ReliefExercises.tsx
?? dashboard/src/test/CommunicationInbox.test.tsx
?? dashboard/src/test/GroundReportDesk.test.tsx
?? docs/analysis/FULL_PLATFORM_COMPLETION_ROADMAP.md
?? docs/analysis/FULL_SRS_COMPLIANCE_MATRIX.md
?? docs/project-overview/FINAL_ACCEPTANCE_REPORT.md
?? mobile-app/lib/data/local/protected_report_store.dart
?? mobile-app/lib/data/remote/citizen_http.dart
?? mobile-app/lib/data/remote/citizen_http_native.dart
?? mobile-app/lib/data/remote/citizen_http_web.dart
?? mobile-app/lib/features/assistance/relief_exercises_screen.dart
?? mobile-app/lib/features/nearby/communication_inbox.dart
?? mobile-app/lib/features/settings/citizen_credential_store.dart
?? mobile-app/lib/features/settings/citizen_password_recovery.dart
?? mobile-app/lib/features/settings/citizen_sessions.dart
?? mobile-app/lib/features/settings/missing_person_exercise.dart
?? mobile-app/test/features/ground_reports_screen_test.dart
?? mobile-app/test/remote/citizen_session_test.dart
?? mobile-app/test/remote/protected_queue_test.dart
?? resq_ai_demo/evaluate_ground.py
?? resq_ai_demo/multimodal.py
?? resq_ai_demo/test_multimodal.py
```

</details>

## Task 13 · Integration and operational acceptance

**Exit decision.** The local synthetic exercise passes the connected checks below. Operational acceptance remains **BLOCKED**. The 223-row audit governs strict requirement accounting. [Task 13 SRS audit](TASK_13_SRS_GAP_AUDIT.md)

### Rehearsals and evidence

| Run | Result and scope |
|---|---|
| Isolated backend suite | 224 total, 218 passed, 0 failed, 6 opt-in MySQL suites skipped in this run. Run the disposable integration suites separately to keep fixture credentials, mock settings, sessions and provider flags isolated. |
| Disposable MySQL report and sync | 1 passed. Credential-backed submission and replay, conflict, owner scope, batch persistence and missing alert adapter response. |
| Disposable faculty MySQL | 1 integrated test passed. Report and assignment lifecycle, notification fan-out, synthetic delivery failure and replay, ground photos and independent verification, area and matching fixtures, assistance, missing-person scope, relief and compensation exercises, and session recovery. Push evidence was generated by the exercise adapter. |
| Disposable ground wallet MySQL | 1 passed. Exercised disabled policy, temporary fixture activation, UTC cap under contention, atomic credit and outbox, and reversals. |
| Database recovery | Fresh 32-migration install and additive 9v → 9w upgrade passed. The first logical restore stopped at a MySQL 8.4.13 trigger delimiter error. A corrected copy imported into a second empty schema, then migrated successfully. The restored schema contained seven users, two teams, 32 completed migrations and six triggers. For this dump, the two affected statements were `ground_policy_no_update` and `ground_policy_no_delete`. In the copy, remove the extra semicolon immediately before `*/;;` from those two single-statement trigger definitions and import into a fresh schema. Check the trigger names and definitions after import. This was a seeded-fixture recovery rehearsal. |
| Dashboard component suites | 42 passed across 10 files. |
| Flutter | Static analysis clean. 124 tests passed, with zero failures or skips in the final run. Two legacy assertions in the preceding run expected retransmission after a confirmed receipt. The final tests exercise a lost response, receipt replay and prevention of redundant retransmission. |
| Python tests and saved artifacts | 9 passed, including invalid photo evidence, provenance and refusal to score unverified legacy area input. Saved text and priority model holdouts executed on synthetic data. |
| Local builds and startup | Express, Admin Dashboard, Rescue Team Dashboard and Flutter Web built. The documented launcher checked readiness of backend, both proxies, citizen assets and authenticated faculty model service. |
| HTTP through the running clients' APIs | Registration and verification, scoped activation, owner profile, authenticated saved Model 1 inference with classified synthetic image, ground image integrity and review readback, duplicate SOS receipt and follow-up, authorized rescue assignment and field update, Operator resolution and citizen readback, session revocation and password recovery passed. |
| Chrome | Signed-in Admin opened ground review, saw disabled issuance and viewed a committed SOS reporter update. Signed-in Rescue Team displayed assignment and inbox views. Flutter Web initialized. Stateful workflows above are HTTP evidence. |

The first combined backend run with global fixture flags produced 28 failures. Those flags enabled local exercises in test doubles and caused concurrent fixture sign-ins to contend for the citizen session cap. The independent suite and disposable integration results above are the replacement evidence.

### Reproduction

Start from the [demo runbook](DEMO_RUNBOOK.md). Use a separate fixture for each credentialed integration run. Execute `npm test` from backend and dashboard with no exercise flags for baseline suites. On an isolated migrated demo, run the appropriate opt-in backend file directly using `node --import tsx --test tests/integration/<file>`. `RUN_REPORT_SYNC_MYSQL=true` selects the authenticated sync suite. `RUN_FACULTY_DEMO_TEST=true` selects the faculty suite. Enable the same features as the demo launcher for that suite. `RUN_GROUND_REWARD_EXERCISE=true` selects the wallet suite and requires a fresh disabled fixture. The legacy readiness, credential migration and registration suites have their own approved-schema identity checks and were skipped in these Task 13 runs.

Run `node backend/scripts/demo-check.mjs /tmp/resq-faculty.XXXXXXXX` after readiness through the same ports and proxies. Set `RESQ_CHECK_GROUND_MODEL=true` to require completed multimodal inference through the dashboard proxy. Run the Python suite with the interpreter and pinned artifact setup in [the AI guide](../../resq_ai_demo/README.md).

The faculty MySQL run measured 454 ms for the synthetic notification batch and history scenario. The test did not establish throughput under production load, evidence-upload latency or a service-level target.

### Remaining exit dependencies

1. Implement and verify jurisdiction grants for operational staff across incident reads, exact location, assignment and staff notices. Confirm active/resolved location retention and audit.
2. Supply authorized production alert and push integrations with credential and recipient evidence. Flutter detected macOS and Chrome only. Install an Android SDK and full Xcode with CocoaPods, then provide supported devices or simulators. Verify native camera, location, encrypted queue, interrupted uploads, restart, reconnect and background delivery. Verify three-device relay and gateway with real transport.
3. Supply an approved road network, closure authority, route and ETA validation, and trustworthy weather and area evidence. Exercise provider outage and reopen checks in the target environment.
4. Obtain approved missing-person safeguarding and disclosure, compensation and relief policy, and independent settlement evidence. Synthetic cases establish workflow and custody behavior.
5. Complete production-scope recovery, load, privacy, security, user acceptance and operator sign-off.

Ground reward issuance is disabled outside disposable test scenarios. The 25-point proposal remains inactive. Dispatch and official warnings retain human authority. No actual compensation or relief settlement was asserted.

### Task 13 working tree

Base `feature/phase-1` at `44a5a81`, one commit ahead of its tracking branch. The final working tree includes earlier delivery work, with 0 staged, 86 modified tracked files and 65 untracked files. This task created no commit, push or merge.

| Significant Task 13 changes | Paths |
|---|---|
| Incident, assignment and sync API | [Incident service](../../backend/src/services/incident.service.ts), [assignment service](../../backend/src/services/rescueAssignment.service.ts), [sync service](../../backend/src/services/sync.service.ts), [follow-up migration](../../backend/prisma/migrations/9w_incident_followups/migration.sql) |
| Admin and Rescue Team | [Incident detail](../../dashboard/src/components/IncidentDetailModal.tsx), [Admin dashboard](../../dashboard/src/app/page.tsx), [Rescue Team dashboard](../../dashboard/rescue-dashboard/app/page.tsx), [area exercise](../../dashboard/src/components/IntelligenceExercises.tsx) |
| Flutter | [SOS updates](../../mobile-app/lib/features/incident_details/sos_followups.dart), [offline and receipt handling](../../mobile-app/lib/data/remote/remote_emergency_repository.dart), [communication inbox](../../mobile-app/lib/features/nearby/communication_inbox.dart), [simulation routing](../../mobile-app/lib/mock/mock_route_repository.dart) |
| Area and routing | [Area exercise rules](../../backend/src/services/areaRiskExercise.service.ts), [routing adapter](../../backend/src/services/routing.service.ts), [legacy Python area entry point](../../resq_ai_demo/pipeline.py) |
| Integration and traceability | [HTTP walkthrough](../../backend/scripts/demo-check.mjs), [MySQL integration tests](../../backend/tests/integration), [SRS audit](TASK_13_SRS_GAP_AUDIT.md), [implementation progress](IMPLEMENTATION_PROGRESS.md), [phase backlog](../analysis/PHASE_IMPLEMENTATION_BACKLOG.md), [project progress](../../PROJECT_PROGRESS.md), [demo runbook](DEMO_RUNBOOK.md) |

## Task 14 · Operational acceptance

Operational acceptance remains **BLOCKED**. A private MySQL run passed jurisdiction enforcement, location disclosure and audit, expired and revoked controls, responder scope, and staff outbox replay. Six concurrent SOS requests committed. The database installed 33 migrations fresh and restored a binary-safe snapshot with eight triggers. Provider tests use recorded responses. Physical devices and approved production dependencies remain outstanding. Strict compliance remains 11/223 (4.93%). [Task 14 evidence and exact counts](TASK_14_OPERATIONAL_READINESS.md)

## Task 15 · External provider and mobile validation

Strict acceptance remains **11/223 (4.93%)** for the approved revision 1.4. One live Open-Meteo forecast request passed. The connected SOS-to-rescue and sensitive-case exercises passed on private MySQL with a warmed pinned model service and synthetic notification provider. Native Android/iOS, live Firebase, radio relay and approved road-network acceptance remain blocked. [Task 15 test results and prerequisites](TASK_15_INTEGRATION_VALIDATION.md)

## Task 16 · Native communication and Firebase acceptance

**Operational acceptance remains blocked.** Host Flutter against Express/MySQL passed encrypted queue reopen, lost SOS and ground-report response recovery, and same-ID replay. The separate MySQL push exercise passed token binding, expiry and acknowledgement checks. Native builds and physical-device, live Firebase and radio tests await the prerequisites in the acceptance report. Strict compliance remains 11/223 (4.93%). [Task 16 acceptance and test counts](TASK_16_ACCEPTANCE.md)

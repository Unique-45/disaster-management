# Faculty demonstration progress

For the owner-authorized AI scope and current evidence, see the [Task 18 architecture and traceability](../architecture/FOUR_MODEL_AI_ARCHITECTURE.md). Findings below retain their original evidence date.


Updated 1 December 2026. Implementation workspace `feature/phase-1` started at `02b9c8078bd4158069853a72d8a94681c8eb93a0`, with existing unstaged and untracked work and an empty index. The project's full acceptance criteria remain in the [SRS](SRS.md), particularly §§15–16 and §24.

**Initial faculty checkpoint coverage: 8/9 (89%).** Each equally weighted checkpoint below requires executed evidence for its demonstrated scope. The offline checkpoint requires a native device walkthrough in addition to automated filesystem tests. This percentage measures the faculty walkthrough scope. Full SRS acceptance is pending.

| Feature/module | SRS reference | Status | Frontend | Backend | Database | ML integration | Testing | Dependencies | Demo instructions |
|---|---|---|---|---|---|---|---|---|---|
| Citizen and authority sessions | FR-CIT-01, FR-DASH-01–03, NFR-SEC-01, NFR-SEC-05, NFR-SEC-07–09 | DEMO READY | Citizen and both authority sign-in screens | Argon2id credential proof, current role/account checks, revocable JWTs | Sessions and shared failure counters | N/A | Chrome sign-in and isolated MySQL concurrent rotation, logout, role denials and five-attempt cap | Live A4 transport, password recovery and production Operator jurisdiction pending | Sign in as Citizen, Admin and Rescue Lead. A third citizen login replaces the oldest of two active sessions. |
| Standard report and Quick SOS | FR-CIT-02–06, FR-SOS-03–06, FR-LOC-01–04, FR-API-04 | DEMO READY | Detailed form and visible five-second SOS confirmation | Authenticated committed receipt, scoped replay, unavailable-location guard | Incident and history persistence | N/A | Chrome verified committed HTTP 201 receipts for Quick SOS and the detailed form with manual coordinates. Flutter tests cover SOS cancel/timeout. MySQL verifies report replay and missing location. | Manual coordinate entry is available. Device GPS and a manual map picker require further verification/work. | Write and submit a synthetic report. Tap SOS twice within five seconds to send Quick SOS. |
| Admin review and citizen status | FR-ADM-01–11, FR-CIT-08, NFR-PRIV-05 | DEMO READY | Incident list, filters, details and citizen status history | Scope checks and attributable status updates | Incident history | N/A | MySQL verified review, scoped history and citizen status. Chrome exercised Admin review; dashboard and Flutter tests passed. | Multi-jurisdiction grants, management beyond the read-only account directory, and live alert inputs pending | Review a synthetic incident, then refresh My Reports. |
| Rescue assignment and progress | FR-RES-01–09, FR-DASH-03 | DEMO READY | Separate team dashboard and Admin assignment controls | Verified-location gate, team scope, acknowledgement, en route, arrival and resolution recommendation | Assignments and changes to incident history | N/A | MySQL verified unrelated-team denial and Operator-only resolution. Chrome verified assignment, team acknowledgement, field progress and status readback. | Team capacity/ETA, reassignment policy, live dispatch delivery and road routing pending | Assign Demo Flood Response. Acknowledge and record en route on the separate dashboard. |
| Offline report queue and retry | FR-OFF-01–06, FR-COM-05–06, NFR-RES-01–02 | TESTED | Native per-account queue, pending/retry states, reconnect retry | Stable-ID reconciliation | One incident per identical replay | N/A | Flutter filesystem test saved offline, reopened the store, simulated failed sync and reconnected under the original ID. Write failure was surfaced. MySQL verified duplicate prevention. | Android/iOS device walkthrough, encrypted queue, durable Flutter Web queue and nearby transport approvals pending | Use the Android debug procedure in the runbook. Browser submission requires connectivity. |
| Community assistance | FR-CIT-11–12, FR-ASSIST-01–06, FR-VER-02–04 | DEMO READY | Flutter request/offer and lifecycle, Admin review, team-scoped summary | Match, accept, start, completion, recipient confirmation and independent verification | Listings, matches and decision history | N/A | MySQL verified matching, independent confirmation, unauthorized changes and responder scoping. Chrome Admin matched and verified the exercise request and offer. | No approved notification transport, unreachable-recipient evidence policy, offline queue for listings or appeals | Match a synthetic water request to an offer and complete the documented verification flow. |
| Verified rewards | FR-WAL-01–02, FR-WAL-04–10, FR-WAL-14, FR-LB-01–02 | DEMO READY | Points, history, achievements, progress, opt-in aliases and Admin review | Atomic credit, independent reversal, opt-in ranking | Append-only credit and reversal rows with uniqueness | N/A | MySQL verified duplicate-credit/reversal prevention and alias privacy. Chrome Flutter rendered the 25-point ledger entry and First Contribution badge. | Production policy, appeals, reward notifications and retention pending | Verify a confirmed contribution for 25 recognition points. Share points under a generated alias if desired. |
| Trained model inference | FR-AI-RV-01, FR-AI-RP-01–04, NFR-AI-01–06 | DEMO READY | Admin input forms render model, version, features, score, timestamp and fingerprint | Authorized Express proxy with an authenticated loopback FastAPI service | N/A | Existing report validation and priority artifacts | Python 3/3; real Express/FastAPI inference in the isolated workflow; Chrome rendered both measured sample outputs | Field evaluation, calibration, duplicate-signal evaluation, actionable team-capacity/road inputs and operational approval pending | Under Risk predictions, confirm the inputs are synthetic and run both models. |
| Local launch and faculty walkthrough | FR-INTG-01–04, FR-API-04, NFR-DATA-03, NFR-OBSERV-01 | DEMO READY | Exactly three user-facing applications | Local build/start flow | Eight migrations, seven accounts, two teams | Both artifacts start with the local stack | Startup completed, all frontend and backend production builds passed, and isolated end-to-end API workflow passed | Live production deployment, backup/restore acceptance and physical device evidence pending | Follow the [runbook](DEMO_RUNBOOK.md). |

## Executed verification

| Command or check | Observed result |
|---|---|
| `cd backend && npm test` | 204 passed, 5 opt-in integration groups skipped, 0 failed. See the separate faculty integration run below. |
| `cd backend && npm run build` | TypeScript build passed. |
| `cd dashboard && npm test` | 36 passed in seven files. |
| `cd dashboard && npm run build && npm run build:rescue` | Both Next.js builds and production type checks passed. |
| `cd mobile-app && flutter analyze --no-pub && flutter test --no-pub` | No analysis issues and 110 tests passed. |
| `cd mobile-app && flutter build web --no-pub --no-web-resources-cdn --dart-define=BACKEND_URL=http://127.0.0.1:3030/api` | Client build passed. |
| `cd resq_ai_demo && python3 -B -m unittest test_faculty_api` | Three tests passed using the supplied artifacts. |
| `cd resq_ai_demo && python3 -B evaluate_saved.py` | Reproduced synthetic holdouts. Validation classified 87/87 with both classes represented. Priority classified 471/600 (78.5%) with macro F1 rounded to 0.78. The script prints per-class metrics and both confusion matrices. |
| `RUN_FACULTY_DEMO_TEST=true RUN_FACULTY_MODEL_TEST=true node --import tsx --test tests/integration/faculty-demo.mysql.test.ts` in `backend` with isolated credentials and the running FastAPI adapter | Passed. Tested role/current-session enforcement, concurrent login and reward requests, receipt and original timestamp, team scoping and progress, assistance, reversal, leaderboard, and both models. |
| `bash backend/scripts/demo-env.sh` then `bash backend/scripts/demo-start.sh <demo.env>` | Clean MySQL fixture check returned networking disabled, 7 users, 0 incidents and 8 applied migrations. The application startup served Citizen, Admin, Rescue Team, Express and authenticated FastAPI on loopback. |
| Headless Chrome against the isolated local stack | Verified the three sign-in surfaces, committed Flutter SOS and manual-coordinate reports, Admin review, Rescue acknowledgement and progress on the same Flutter manual-coordinate incident, citizen status readback, both model results, assistance matching and verification, and the Flutter reward ledger. |
| `git diff --check` | Passed. |

The supplied models were loaded without retraining. The Chrome model examples produced **Likely Genuine**, score **91%**, and **Critical**, score **96%**. The evaluation and examples use simulated training data. The priority model consumes category, severity, affected people and competing incidents. The supplied kit's team ranking is rule-based and stays outside the inference adapter, along with the RL experiment. The model server receives synthetic form inputs, without central incident records or exact coordinates.

## Implementation and remaining requirements

- Backend implementation is in `backend/src/services/session.service.ts`, `incident.service.ts`, `rescueAssignment.service.ts`, `backend/src/routes/community.routes.ts`, `operations.routes.ts` and `backend/src/integrations/facultyModel.ts`. Prisma migrations 3–7 add sessions and team scope, nullable location, a community ledger, opt-in aliases and the login quota constraint. The test and presentation databases were provisioned separately. A fresh local demo can be used for recovery while preserving the prior disposable database for inspection.
- Flutter changes are in the citizen entry and settings, report repository and local store, SOS and report details, assistance and reward views, and debug-only Android network configuration. The Admin changes are in `dashboard/src`. The separate Rescue Team app is in `dashboard/rescue-dashboard`. The model adapter and tests are in `resq_ai_demo` alongside the original files.
- A4 stays disabled without the configured transport. Media uploads, live alerts, user provisioning, password recovery, notification delivery, and nearby SOS audiences remain pending (FR-CIT-01, FR-CIT-07, FR-CIT-09–10, FR-DASH-02, FR-NOTIF-01, FR-SOS-01–02, NFR-SEC-08). Citizen sign-in uses synthetic accounts with pre-verified credentials.
- Bluetooth and other nearby transports, live alert sources and operational routing remain pending (FR-BT-01–12, FR-COM-01–08, FR-INT-01–09, FR-ROUTE-01–09). The live demo map does not present route predictions. Exact-location retention and production audit storage/retention remain pending (NFR-PRIV-06, NFR-AUD-03).
- Alternative assistance evidence, observations, appeals, official community notifications and financial programs remain pending (FR-ASSIST-02/04/06, FR-OBS-01–05, FR-VER-03–04, FR-PEN-01–04, FR-WAL-11–14). Local points follow the documented 25-point exercise policy and are recognition only.
- Missing-person, relief/recovery, compensation and learning workflows remain in the full roadmap (FR-MP-01–05, FR-REC-01–04, FR-COMP-01–05, FR-LEARN-01–03, FR-LIFE-01–02). The complete requirement-to-test register is in SRS §15.2.
- Next verification is the Android/iOS offline walkthrough with a real device and a captured delayed receipt. Deployment backup, recovery, performance and field acceptance remain open under NFR-AVAIL-01–02 and NFR-PERF-01.

**Phase exit assessment.** The connected faculty demonstration scope is implemented and verified at the levels above. Production release and SRS phase acceptance remain open. The SRS was preserved, and no files were staged or committed. The reference remains `02b9c8078bd4158069853a72d8a94681c8eb93a0`.


## Weather and emergency response extension

Verified 1 December 2026 with twelve versioned migrations in disposable socket-only MySQL, separate synthetic citizen sessions, the existing FastAPI model and both dashboard roles.

| Demo capability | Status | Executed evidence |
|---|---|---|
| Local weather and source errors | DEMO READY | Real Open-Meteo response displayed in Flutter with source, timestamp and three-day forecast. Unconfigured external warning feed displayed unavailable after HTTP 503. |
| Admin-published disaster alerts | DEMO READY | Admin created and published a synthetic area alert in Chrome. Flutter showed the matching publication and details. API verified hidden drafts, out-of-area exclusion, edits, revision history and resolution. |
| Ground report gallery and review | DEMO READY | Flutter attached a JPEG using the browser chooser and submitted a committed record. Admin inspected the sanitized image and real advisory text score and reviewed the report. The assigned Rescue Team Dashboard showed the verified evidence. |
| Nearby SOS and volunteer responses | DEMO READY | Two Flutter browser profiles exercised committed Quick SOS, foreground in-app matching and offer readback. API exercised outside, inside, boundary, stale, withdrawal and closure cases. The assigned Rescue Team Dashboard showed the scoped offer. |
| Incident-linked community assistance | TESTED | MySQL/FastAPI acceptance included linked request and offer, verified-case matching, independent confirmation, one 25-point reward and separately authorized reversal. |
| Official external feed, push and camera-device acceptance | BLOCKED | Authorized warning source and contract, push project and device receipts, and native camera tests remain required. Device delivery is shown as unavailable. |

The [implementation progress](IMPLEMENTATION_PROGRESS.md) records requirement and API traceability, configuration, test counts and remaining policy gates. The [runbook](DEMO_RUNBOOK.md) includes the updated walkthrough.

## Asynchronous intelligence follow-up

| Demo capability | Status | Executed evidence |
|---|---|---|
| Queued ground-report assessment | TESTED | Running Express returned a committed receipt and later persisted a real FastAPI assessment. MySQL integration covered model outage, requeue, concurrent claims, suspicious assessment, and further-evidence review with no change to wallet points. Flutter analyzer and 112 tests passed. |
| SOS triage, area alerts and incident-area weather | DEMO READY | Chrome rendered advisory SOS triage and verified-area platform alerts in Admin. The assigned Rescue Team Dashboard rendered the same triage and live Open-Meteo weather. MySQL verified unrelated-team denial, receipt/replay and scope. |
| Area-risk score, report rewards/penalties, dispatch transport and live routing | BLOCKED | The implementation tracker records the missing artifact, data and authority policies, providers and device tests. |

## December deadline rehearsal

The separate five-service stack passed the refreshed local startup and both connected incident exercises. The [verification report](SPRINT_VERIFICATION.md) records exercise account activation, profile changes, authenticated inference, exact scope, regressions and the remaining gates. The [runbook](DEMO_RUNBOOK.md) includes the reproducible HTTP check and browser walkthrough.


## Task 12A · 2 December 2026

DEMO READY for the seeded synthetic ground-report API and Admin review exercise. Flutter Web is online-only. Flutter form and queue evidence comes from host tests. Camera hardware, OS background execution and production data remain outside this acceptance. Use the [multi-photo walkthrough](DEMO_RUNBOOK.md#task-12a-ground-report-walkthrough).


## Task 12B · 2 December 2026

TESTED on the local integrated exercise using the saved validator and pinned CLIP weights. The Admin desk displays one- and five-photo assessment results, partial evidence, failure history and a scoped reassessment action. See the [walkthrough](DEMO_RUNBOOK.md#task-12b--reviewing-model-1) and [acceptance report](FINAL_ACCEPTANCE_REPORT.md#task-12b-multimodal-ground-intelligence-assessment).

## Task 12C · Ground-report reward status

The Admin ground-report desk shows the issuance gate, human eligibility, UTC cap and any posted corrections. The citizen report receipt opens its reward decision and the assistance wallet includes both contribution sources. The faculty demo starts with ground issuance disabled. Positive posting and rollback were exercised only in an isolated MySQL test. [Acceptance evidence](FINAL_ACCEPTANCE_REPORT.md#task-12c--ground-report-rewards)

## Task 13 · Connected SOS exercise

The citizen's committed Quick SOS now accepts a connected text follow-up. The Admin exercise shows its attributed receipt. Rescue submits field evidence with a recommendation and the Operator can return it or record final resolution. The next faculty demonstration should exercise the return and resubmission path. [Walkthrough](DEMO_RUNBOOK.md#task-13--sos-follow-up-and-resolution-review)

## Task 15 · Assigned incident urgency

The Rescue Team Dashboard now labels initial and advisory urgency on assigned incidents. The faculty rehearsal passed with warmed Model 1 inference and the existing synthetic notification adapter. [Task 15 validation](TASK_15_INTEGRATION_VALIDATION.md)

## Task 16 · Communication and evidence exercise

The demo rejects copied synthetic tokens under new device IDs, cancels stale delivery attempts, and displays Android picker recovery failure when the plugin reports one. The private Flutter host rehearsal recovers a committed SOS and two-photo report after losing both first replies. [Task 16 evidence](TASK_16_ACCEPTANCE.md)

Live Android push remains **BLOCKED** by the package mismatch in the supplied Firebase configuration. Demo notification evidence remains exercise-only. [Android acceptance report](TASK_16_ACCEPTANCE.md#android-only-firebase-configuration-check--2-december-2026)

The corrected Android configuration now matches. The existing local demo retains its synthetic provider unless Android FCM is explicitly enabled with staging credentials and a device. Live provider, device and human evidence remain pending. [Current Task 16 results](TASK_16_ACCEPTANCE.md#android-only-firebase-integration-resume--2-december-2026)

## Task 18 four-model migration

The private model launcher now runs the replacement adapter and uses the existing saved artifacts. Connected ground assessment and model exercises are documented in the [Task 18 verification report](TASK_18_AI_MIGRATION.md). The standalone weather, SOS matching and RL exercises use synthetic evidence. The authenticated forecast preview is an optional provider check.

## Task 19 Phase 5 rehearsal

The connected exercise now covers verified ground-report admission, durable attributed area assessments, a separately authorized in-app alert, independent SOS help and authority escalation, scoped Rescue Team Dashboard advice and a simulated route recommendation. Physical notification delivery, live provider/measurement checks and production approval remain outside the fixture evidence. See [Task 19](TASK_19_PHASE5_INTEGRATION.md).

## Task 20 validation

The connected exercise now checks the latest publication before fan-out or push retry and shows only a fresh recommendation for the assigned rescue team. The Android ARM64 debug build was produced with JDK 17. Physical-device and provider acceptance stay separate. See the [Task 20 results](TASK_20_MODEL_VALIDATION.md).

## Task 21 validation

The warmed connected rehearsal and Android host evidence were checked against the existing notification and offline paths. Model 4 frozen-policy observations are offline evidence. The [Task 21 report](TASK_21_FIELD_VALIDATION.md) records the operational boundaries and device readiness.

## Task 22 fixture hardening

The demo hides expired Model 2 estimates and suppresses current responder advice when its route graph has been replaced. Private routing results must match their declared choice and evidence age. Local and physical evidence remain distinct. See the [Task 22 acceptance matrix](TASK_22_PHASE5_BLOCKER_REGISTER.md).

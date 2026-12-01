# Academic demonstration verification · 1 December 2026

**Decision.** The local exercise supports both required connected workflows on synthetic data. Phase 1 remains open. The detailed §15.2 matrix in the [SRS](SRS.md), the [Phase 1 readiness matrix](IMPLEMENTATION_PROGRESS.md) and the [phase backlog](../analysis/PHASE_IMPLEMENTATION_BACKLOG.md) retain the outstanding full-platform scope.

## What was exercised

| Requirement IDs | Status and observed behavior |
|---|---|
| FR-CIT-01, FR-ADM-08, NFR-SEC-08, NFR-SEC-09 | IN PROGRESS overall. The exercise accepts email/password registration, captures a single-use verification token in a private local mailbox, rejects login before activation, denies Operator activation, commits Admin activation with its audit record, rejects repeat activation, and permits citizen login. A citizen can read a masked verified mailbox and update their own display name. Authority fields and client-supplied target IDs are rejected. Verified-email password reset, profile preferences and staff lifecycle controls remain incomplete. |
| FR-CIT-02, FR-CIT-05, FR-CIT-06, FR-CIT-08, FR-SOS-04, FR-SOS-05, FR-SOS-06, FR-LOC-01, FR-LOC-03, FR-API-04 | VERIFIED for the exercised intake and readback paths. Quick SOS with a fresh GPS fix produced a committed receipt. Repeat submission returned the same incident. With unavailable location, the backend retained null coordinates and rejected geographic verification. Flutter tests covered confirmation, cancellation, expiry and detailed reporting. |
| FR-OBS-01, FR-OBS-02, FR-OBS-03, FR-OBS-04, FR-OBS-05, FR-ADM-05, FR-ADM-10 | VERIFIED for the exercise. Chrome submitted a Flutter observation and JPEG. Admin opened the evidence and recorded a decision. Flutter refreshed the citizen-visible result. The database regression checked human review after classifier failure, separate citizen and internal reasons, stale review conflicts and unchanged points. Expiry and every observation lifecycle state still require separate acceptance. |
| FR-ADM-01, FR-ADM-02, FR-ADM-06, FR-ADM-07, FR-RES-01, FR-RES-02, FR-RES-03, FR-RES-04, FR-RES-06, FR-RES-08, FR-DASH-01 | VERIFIED for the bounded local incident. Admin reviewed, verified and assigned it. The unrelated team received 404. The selected team acknowledged and recorded en route. Citizen status became IN_PROGRESS. Completing the field assignment now removes responder access to its detail, incident and history. The MySQL regression checked closure by the demo Operator. Production jurisdiction grants, response evidence and dispatch authority remain open. |
| FR-DASH-02, FR-DASH-03, FR-INTG-02, FR-INTG-03, FR-INTG-04 | VERIFIED for startup, both same-origin proxies, three role-specific sign-ins and the exercise calls. Staff invitation, MFA, full object/field grants and integrated production acceptance remain open. |
| FR-AI-RV-01, FR-AI-RP-01, FR-AI-RP-04, FR-INT-05, FR-INT-06 | IN PROGRESS. The authenticated FastAPI adapter served two fingerprinted, synthetic-trained artifacts. The report worker stores an advisory text assessment. Individual emergency triage has separate versioned rules. The saved incident-priority example does not implement OD-10 eligible team matching. Area risk remains UNAVAILABLE pending evidence and review. |
| FR-SOS-01, FR-SOS-02, FR-SOS-03, FR-NOTIF-01, NFR-NOTIF-01 | IN PROGRESS. A second Flutter browser received an in-app nearby entry and offered assistance. Receipt, inbox creation, open and response have separate evidence. External push, SMS and official dispatch remain unavailable. |
| FR-ASSIST-04, FR-WAL-09, FR-LB-01, FR-LB-02 | VERIFIED for local assistance exercise only. Independent verification posts once. Independent reversal restores the balance. Public recognition uses an opt-in alias. Ground-report rewards, sanctions, appeals and real settlement remain gated. |
| NFR-DATA-03 | IN PROGRESS. A 14-migration fixture upgraded to 15, and fresh fixtures applied all 15. Logical backup and restore into a separate local schema preserved all dump data. After normalizing redundant column character-set declarations, the entire SQL dumps matched. This covers the synthetic fixture and current schema. Historical production migration, restored access policy and retention controls still require evidence. |

## Executed checks

| Check | Result |
|---|---|
| Express and Prisma | TypeScript build passed. Backend suite passed 208, failed 0, skipped 5 environment-gated tests. The first sandboxed run had 122 socket-permission failures. Rerunning with loopback enabled resolved those failures. |
| Isolated MySQL | Faculty workflow passed in two independent fixtures, once with the model service absent and once with authenticated live inference. Included competing reviews, duplicate submissions and ledger postings, assignment scope after completion, role denials, unavailable location and notification evidence. |
| Dashboards | Both Next.js production builds and proxy readiness checks passed. Shared Vitest suite passed 38/38, including two Rescue Team page tests. The existing Admin modal test emits a React act warning. Rescue TypeScript initially rejected two test-only matcher types. The corrected tests passed the Rescue project type check and Vitest. |
| Flutter | Static analysis clean. 112/112 tests passed. Flutter Web built and ran in Chrome. Physical Android and iOS acceptance remains pending. |
| Intelligence service | Four Python tests passed. Authenticated Express-to-FastAPI inference passed in the MySQL rehearsal. Frozen synthetic holdouts reproduced 87/87 text classifications and 471/600 priority classifications. No operational accuracy or area forecast was established. |
| Connected clients | Real Chrome used Flutter for Quick SOS, nearby offer, image submission and ground-review readback. Admin reviewed the image and Rescue Team acknowledged and recorded en route in their dashboards. A follow-up Chrome run used the Admin controls for review, verification and assignment, and the Rescue Team controls for acknowledgement and en route. A separate Chrome session opened an acknowledged incident from My Reports and displayed Rescue in Progress. Browser automation needed selector corrections for the team dropdown and Flutter navigation, and keyboard activation for refresh. The repeatable HTTP check separately exercised actual Next.js proxies, new-account activation, owner profile, both end-to-end flows and session logout. |
| Failures and fixes | A rehearsal exposed a reader seeing a partially written verification message. The mail sink now publishes a completed private file by atomic rename. A Flutter analyzer finding was corrected and the suite rerun. Restore byte comparison differed on 134 equivalent CHARSET declarations. All inserts matched exactly. |
| Operational environment | Socket-only MySQL with private credentials. The existing default-port services remained in place. A separate build copy served the rehearsal on ports 14003 (Flutter), 14001 (Admin), 14002 (Rescue), 14030 (Express) and 19001 (FastAPI). |

## Reproduce

Use the [runbook](DEMO_RUNBOOK.md) for prerequisites, exact sign-ins, per-surface addresses, the ground-report sequence, GPS and unavailable-location SOS, and shutdown. From the repository root, provision the fixture, then start all five services using the printed environment path. Use a separate fresh regression fixture for the automated MySQL test, which creates records and exercises concurrent sign-ins.

```bash
bash backend/scripts/demo-env.sh
DEMO_ENV=/tmp/resq-faculty.XXXXXXXX/demo.env
bash backend/scripts/demo-start.sh "$DEMO_ENV"
```

In a second terminal set DEMO_ENV to the same path, then run:

```bash
node backend/scripts/demo-check.mjs "$(dirname "$DEMO_ENV")"
(cd backend && npm run build && npm test)
(cd dashboard && npm test)
(cd mobile-app && flutter analyze --no-pub && flutter test --no-pub)
(cd resq_ai_demo && python3 -B -m unittest -v test_faculty && python3 -B evaluate_saved.py)
```

The launcher runs Express using `node dist/server.js`, the dashboards using `next start` in the Admin and Rescue project directories, Flutter Web using Python’s static HTTP server, and the private adapter using `python3 -B -m uvicorn faculty_api:app`. Use the launcher to supply the shared key, exact database socket, allowed citizen origin, build-time proxy destinations and per-service loopback bindings.

## Pending full-platform requirements

| Requirements | Remaining dependency or work |
|---|---|
| FR-CIT-01, FR-DASH-02, FR-DASH-03, NFR-SEC-05, NFR-AUD-03, NFR-PRIV-05 | Verified-email recovery, rotated sessions, production Operator jurisdiction and field grants, staff provisioning/MFA, audit coverage and retention. Demo Operator remains local only. |
| FR-OFF-09, FR-OFF-10, FR-OFF-11, FR-BT-01 through FR-BT-07 | Physical device matrix, retry/expiry and attachment evidence, enrolled relay/gateway peers and acknowledged handoff. Browser durable offline storage unavailable. |
| FR-ROUTE-01 through FR-ROUTE-09, FR-INT-06, FR-AI-RP-04, FR-AI-CORE-01 | Licensed road and closure inputs, validated routes and alternatives, area evidence, calibrated models, team capability/availability matching and governed orchestration. |
| FR-MP-01 through FR-MP-05, FR-COMP-01 through FR-COMP-05, FR-REC-01 through FR-REC-04, FR-LIFE-01, FR-LIFE-02 | Restricted case handling and disclosures, independent financial decisions and appeals, resource allocation, and longitudinal recovery records. |
| FR-LEARN-01 through FR-LEARN-03, FR-LB-01, FR-LB-02, FR-POLL-01 | Reviewed learning material and offline release, production recognition/ranking policy, targeted poll approval. Full analytics, deployment, load and operational recovery exercises remain outstanding. |

## Changes and revision

- Backend work covered the demo launcher and new live check, private mail transport, profile and activation routes, server configuration and local CORS, activation schema/migration and readiness checks, responder access predicates and the MySQL regression.
- Flutter changes connected registration, token entry, profile editing and home/settings navigation. My Reports now shows the operational status for acknowledged reports and opens their incident detail and history. Chrome exercised registration, verification, Admin activation, login, profile edit and readback through the home profile button. Dashboard changes added exercise activation in the account directory, tightened Rescue Team refresh behavior and added its page tests.
- Python changes restored the referenced saved-model evaluation command and added adapter tests. The runbook, implementation and project trackers record the deliverables and remaining gates.
- Branch `feature/phase-1`, base HEAD `02b9c8078bd4158069853a72d8a94681c8eb93a0`. Existing tracked and untracked work was retained. The implementation remains in the working tree. No staging, commit, merge, push or production database action was requested or performed.


### Files created or modified in this sprint

| Area | Paths relative to repository root |
|---|---|
| Launch and DB | `backend/scripts/demo-start.sh`, `backend/scripts/demo-check.mjs`, `backend/prisma/schema.prisma`, `backend/prisma/migrations/9f_add_citizen_activation/migration.sql`, `backend/src/db/readiness.ts` |
| Express | `backend/src/server.ts`, `backend/src/app.ts`, `backend/src/integrations/email/demoMailbox.ts`, `backend/src/routes/auth.routes.ts`, `backend/src/routes/operations.routes.ts`, `backend/src/services/incident.service.ts`, `backend/src/services/rescueAssignment.service.ts`, `backend/tests/integration/faculty-demo.mysql.test.ts` |
| Flutter | `mobile-app/lib/app.dart`, `mobile-app/lib/features/settings/citizen_session.dart`, `mobile-app/lib/features/settings/citizen_registration.dart`, `mobile-app/lib/features/settings/citizen_profile.dart`, `mobile-app/lib/features/settings/settings_screen.dart`, `mobile-app/lib/features/my_reports/my_reports_screen.dart` |
| Dashboards | `dashboard/src/components/OperationsDesk.tsx`, `dashboard/src/components/IncidentDetailModal.tsx`, `dashboard/rescue-dashboard/app/page.tsx`, `dashboard/rescue-dashboard/app/page.test.tsx` |
| Python | `resq_ai_demo/evaluate_saved.py`, `resq_ai_demo/test_faculty.py` |
| Project records | `PROJECT_PROGRESS.md`, `docs/project-overview/IMPLEMENTATION_PROGRESS.md`, `docs/project-overview/DEMO_PROGRESS.md`, `docs/project-overview/DEMO_RUNBOOK.md`, `docs/project-overview/SPRINT_VERIFICATION.md` |

# Testing Plan — Disaster Management System

**Status:** Initial plan. Member 5 coordinates cross-module testing.

## Testing levels
- **Unit:** individual functions/components, such as validation, status transitions, deduplication, and route costs.
- **Integration:** module communication, such as mobile-to-backend, backend-to-database, and backend-to-routing.
- **End-to-end:** complete report creation through dashboard display and status update.
- **Failure/resilience:** internet loss, timeouts, duplicate submissions, stale data, denied permissions, Bluetooth disconnects, unavailable services.
- **Security/privacy:** authorization, invalid input, information exposure and secret handling.

## Minimum end-to-end scenarios

### A. Online report
Create a report in mobile app, submit it, verify it is stored once, confirm an authorized dashboard can display it, and check status/timestamp. Expected: one report; no false claim that it is verified/resolved.

### B. Offline report
Disable internet, create report, restart app, confirm local persistence, restore internet, wait for sync, and confirm the backend/dashboard show one report. Expected: no data loss or duplicate.

### C. Duplicate retry
Submit a report, simulate a timeout, retry using the same ID, and inspect the database. Expected: one logical report.

### D. Status authorization
Attempt a status change with an unauthorized account, an invalid transition, and then a valid authorized transition. Expected: invalid changes rejected; valid changes audited.

### E. Road closure/routing
Request a route on a test graph, close an edge, request again, then test no valid route. Expected: valid alternate path or clear no-route response; no forbidden edge used.

### F. Bluetooth
Use two supported real devices, send a test message, confirm receipt ACK, resend same ID, test malformed/expired messages and disconnection, then test later server sync. Expected: deduplication and separate receipt/server-sync status.

### G. Stale data
Load an old location or alert and simulate no updates. Expected: labelled stale/last-known, not presented as confirmed current data.

## Module checklists
- **Mobile:** validation, denied location permission, local persistence, retries, clear sync labels, API errors/timeouts, target screen sizes.
- **Backend/database:** validation, unique IDs, migrations, authorization, status transitions, pagination, controlled errors, safe logging.
- **Bluetooth:** real-device transfer, ACK/timeouts, deduplication/expiry, permission denial, disconnects, persistence and server sync.
- **Routing/RL:** known paths, closures, no route, invalid coordinates, coordinate order, baseline metrics and repeatable RL comparison.
- **Dashboard:** real backend data, loading/empty/stale/error states, role-based actions, map coordinates and status refresh.

## Record test results
For each test record: ID/name, commit/build, preconditions, steps, expected and actual result, pass/fail, issue link, tester and date. Use synthetic data, not real private citizen data.

## Release readiness
- [x] Online report flow passes.
- [x] Offline report persists and later syncs.
- [x] Retries do not create duplicates.
- [x] Dashboard reads from backend.
- [x] Status updates enforce permissions.
- [ ] Routing handles closures and no-route cases.
- [ ] Bluetooth is tested on real devices if included in demo.
- [x] Stale information is labelled.
- [x] Errors do not crash the app.
- [x] No secrets or real personal data are committed.
- [x] Remaining limitations are disclosed.

## Member 5 — Dashboard Test Results (Executed 2026-11-01)

### Test Suite Execution
- **Runner:** Vitest v2.1.9 / React Testing Library / Next.js 14
- **Environment:** jsdom / Node.js
- **Total Tests:** 22
- **Passed:** 22
- **Failed:** 0
- **Duration:** 1.79s

### Verified Test Cases
1. `src/test/overview-kpis.test.ts` (5 tests):
   - Correctly calculates total and active incidents (excluding RESOLVED, REJECTED, CLOSED).
   - Accurately separates verified from unverified incidents without misattribution.
   - Accurately counts critical severity incidents.
   - Correctly aggregates freshness metrics (CURRENT < 1h, STALE 1-24h, EXPIRED > 24h, UNKNOWN).
   - Correctly identifies incidents pending server sync.
2. `src/test/incident-filters.test.ts` (5 tests):
   - Filters incidents by search query across title, ID, and incident type.
   - Filters incidents by status (RECEIVED, IN_PROGRESS, RESOLVED, etc.).
   - Filters incidents by severity level (LOW, MEDIUM, HIGH, CRITICAL).
   - Filters incidents by incident type (FLOOD, EARTHQUAKE, FIRE, etc.).
   - Filters strictly by verification status (verified only vs unverified only).
3. `src/test/badges.test.tsx` (4 tests):
   - Renders StatusBadge with correct labels and color palettes for all lifecycle states.
   - Renders VerificationBadge explicitly distinguishing Verified vs Unverified (never masking unverified data).
   - Renders FreshnessBadge for CURRENT, STALE, EXPIRED, and UNKNOWN.
   - Renders SeverityBadge with corresponding visual cues.
4. `src/test/freshness.test.ts` (4 tests):
   - Evaluates CURRENT for timestamps within 60 minutes.
   - Evaluates STALE for timestamps between 1 and 24 hours.
   - Evaluates EXPIRED for timestamps older than 24 hours.
   - Handles null, undefined, and malformed date strings returning UNKNOWN safely without crashing.
5. `src/test/modal-authorization.test.tsx` (4 tests):
   - Renders modal with complete incident metadata, description, coordinates, and audit history.
   - Authorizes OPERATOR role to perform status updates and dispatch rescue teams.
   - Disables state modification actions and displays clear permission notice for CITIZEN role.
   - Explicitly flags incidents with missing or default (0,0) coordinates as Unmapped.

### Live Integration Verification
- **Target Backend:** Node.js Express REST API on `http://localhost:3000/api`
- **Authentication:** `POST /api/auth/token` verified with OPERATOR role JWT.
- **Incident Retrieval:** `GET /api/emergencies` verified with live response.
- **Weather Alerts:** `GET /api/weather/alerts` verified with freshness attributes.
- **Road Closures:** `GET /api/road-closures` verified with verificationStatus.
- **Rescue Teams:** `GET /api/rescue-teams` verified with active status.


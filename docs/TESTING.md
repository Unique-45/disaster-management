# Testing Plan — Disaster Management System

**Documentation role (30 November 2026):** Initial scenario checklist. [Test Plan](testing/TEST_PLAN.md) owns strategy, [Test Cases](testing/TEST_CASES.md) owns planned cases, and [Test Report](testing/TEST_REPORT.md) alone records actual runs. This document contains no execution evidence; its Member 5 assignment is historical.

**Status:** Historical initial plan. Member 5 was the original proposed coordinator; current development responsibility follows SRS §21.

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
- [ ] Online report flow passes.
- [ ] Offline report persists and later syncs.
- [ ] Retries do not create duplicates.
- [ ] Dashboard reads from backend.
- [ ] Status updates enforce permissions.
- [ ] Routing handles closures and no-route cases.
- [ ] Bluetooth is tested on real devices if included in demo.
- [ ] Stale information is labelled.
- [ ] Errors do not crash the app.
- [ ] No secrets or real personal data are committed.
- [ ] Remaining limitations are disclosed.

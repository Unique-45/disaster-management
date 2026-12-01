# ResQ-Safe 360 Testing Plan

## 1. Document purpose and status

This document defines a proposed scope and process for planning verification of ResQ-Safe 360. It is **proposed, not approved or executed**. Test descriptions and release checks below are intended work; they are not results, and no test is claimed to have passed.

The plan draws on the initial checklist in [`../TESTING.md`](../TESTING.md) and the source-evidenced architecture documented in the related references. Implementation evidence does not establish runtime integration or test completion. Confirm the exact branches, commits, build, and environment before each execution.

## 2. Project testing objectives

- Check that report creation, local handling, API behavior, status updates, and dashboard presentation agree with their documented contracts.
- Verify authorization, validation, persistence, retry, duplicate handling, and failure behavior without confusing expected behavior with observed results.
- Confirm that client delivery/synchronisation state remains distinct from server-managed incident status, verification, assignment, dispatch, and resolution.
- Identify platform-specific storage, stale-data, privacy, and security limitations before release or demonstration.
- Record reproducible evidence and disclose unresolved failures, dependencies, and unverified behavior.

## 3. Testing scope and boundaries

Planned scope includes the mobile client, Express API and database integration, dashboard, offline reporting, routing service integration, and relevant security/privacy behavior. Bluetooth real-device coverage is conditional on a production transport being implemented and a supported-device scope being approved. AI/ML evaluation is conditional on separately specified modules and implementation; none of the four modules is established as implemented.

Testing must use approved non-production environments and synthetic or otherwise authorized data. This plan does not authorize production testing, migrations, services, or access to real personal data. It does not define tools, automation frameworks, coverage targets, or environments that have not been selected. The plan does not replace API contracts, detailed test procedures, security review, or operational acceptance.

## 4. Testing levels

Detailed procedures and expected outcomes belong in [`TEST_CASES.md`](TEST_CASES.md). The categories below set scope only.

### 4.1 Unit testing

Plan checks for isolated validation, status-transition rules, idempotency/duplicate comparison, coordinate handling, route costs, and client state mapping where the relevant code and suitable test setup exist. Expected behavior must be derived from the applicable contract and source revision.

### 4.2 Integration testing

Plan contract checks across mobile-to-backend, backend-to-database, backend-to-routing, and dashboard-to-backend paths. Record branch/revision boundaries; source connections across different branches are not proof of one assembled runtime. Check validation, response envelopes, authorization, and translated errors at each boundary.

### 4.3 End-to-end testing

Plan end-to-end coverage for bounded standard-report fixtures through a validated committed receipt and authorized dashboard/status readback. Status updates remain a separate workflow in their assigned scope. Displaying a received report does not require it to be verified, assigned, dispatched, or resolved unless an approved requirement explicitly says otherwise. Acknowledgement must not be reported as verification, dispatch, or resolution. See case outlines derived from the root checklist in `TEST_CASES.md`.

### 4.4 Offline and synchronisation testing

Cover offline report creation, local state, retry, duplicate submissions, timeout ambiguity, and later server acknowledgement. Native mobile storage uses JSON files and can fall back to a system temporary directory; file errors may be suppressed. Flutter Web uses in-memory storage, which is not durable across reloads. Do not assume restart persistence on every platform, automatic/background sync, or exactly-once delivery. The inspected mobile flow retries reports individually through the normal report endpoint; it does not call the backend batch-sync endpoint.

Keep client states such as pending/local-only/retry-required/server-acknowledged distinct from backend incident statuses and any batch item `syncStatus`. `serverAcknowledged` is a client-side delivery state requiring the validated committed backend receipt defined by the approved contract; it does not mean the incident has been verified, assigned, dispatched, or resolved. Use the applicable client and API contract rather than inventing a unified status enum.

### 4.5 Bluetooth testing

The inspected `BluetoothGateway` is mock-only and is not wired into production app composition. Current mock send success is not evidence of radio transfer or peer receipt. Protocol, acknowledgement, security, device support, and relay behavior remain proposed. Real-device testing is conditional on a production transport, approved protocol, threat model, supported-device scope, and test setup. Until then, only explicitly scoped mock behavior can be considered for verification; do not report it as Bluetooth delivery.

### 4.6 Routing testing

Plan checks for known paths, closure handling, alternate/no-route outcomes, invalid coordinates, coordinate ordering, response/error handling, and baseline metrics where a controlled graph and repeatable setup exist. The inspected service uses conventional A* on a small synthetic New Delhi graph; it is not live-road coverage or Reinforcement Learning. No route-safety result should be inferred from algorithmic path output.

### 4.7 AI/ML evaluation

No implementation or evaluation is established for any of these four separate modules:

1. **Reinforcement Learning:** If implemented and approved, evaluate a defined simulation and allocation policy against suitable baselines. Do not treat A* routing as RL or use an allocation policy as a route planner.
2. **User Data Analysis and Report:** If implemented, evaluate only authorized data, privacy controls, output accuracy, provenance, and uncertainty against approved requirements.
3. **Rescue Prioritisation:** If implemented, evaluate approved urgency criteria, fairness, explainability, human review, and override behavior.
4. **Central AI Integration:** If implemented, evaluate its separately approved interfaces, access controls, provenance, and failure handling; do not assume an orchestrator exists.

Do not run or report module evaluation until each module has an approved specification, implementation, data policy, and evaluation criteria. Record results separately by module.

### 4.8 Security and privacy testing

Plan checks for server-side authorization, invalid input, controlled errors, sensitive-data exposure, secret handling, and use of synthetic data. The `/auth/token` endpoint has a critical source-evidenced weakness: it checks an active user ID but shows no password or other user-held credential verification. This is a blocking identity-design dependency for meaningful authentication testing and must remain visible; tests must not characterize this flow as production-grade login. Production transport, CORS/proxy behavior, database controls, retention/deletion, and deployed secrets require environment evidence.

### 4.9 Resilience and failure testing

Plan scenarios for network loss, API timeouts, unavailable dependencies, duplicate retries, stale data, denied permissions, storage failures, malformed input, and partial responses. Tests must distinguish failure observed by the client from the server’s possible persistence of a request whose response was lost. Do not imply retry, persistence, or recovery guarantees beyond observed behavior.

## 4.10 Master SRS safety and policy coverage — planned

The master [SRS](../project-overview/SRS.md) is proposed and OD-01–18 remain open. Phase 1–2 connected MVP cannot be called ready while B-01–B-03 are unresolved. New planned cases TC-SEC-033 through TC-OPS-040 in [TEST_CASES.md](TEST_CASES.md) address credential proof, unavailable-location provenance, API compatibility, receipt-state separation, reward ledger, penalty/appeal, privacy-safe observability and recovery. These cases are **Not Executed**. Their expected results need approved target contracts and an integrated build before execution; conditional Phase 3–7 cases do not certify an MVP.

Only [TEST_REPORT.md](TEST_REPORT.md) may record observed outcomes. No checklist, mocked response, code path or source snapshot is a passed integration test. OD-17 and owner review govern deployment and operational claims.

## 5. Module-wise testing coverage

| Area | Planned coverage | Boundary or dependency |
|---|---|---|
| Mobile | Input validation, location permission denial, local storage behavior, retries, sync labels, API errors/timeouts, and supported screen sizes. | Exercise native JSON-file and web in-memory behavior separately; platform/build setup is pending. |
| Backend and database | Validation, unique identifiers, authorization, incident transitions, pagination, controlled errors, and safe logging. | Database migration state is unknown; this plan does not run or claim migration tests. |
| Dashboard | Live-data versus mock indicators, loading/empty/stale/error states, role-gated controls, map coordinates, and status refresh. | Dashboard role/filter mismatches and authentication dependency must be accounted for. |
| Assistance offers | Creation, request validation, authorization, and service-supported status transitions. | Verify against the applicable API/source contract; an offer is not a rescue assignment or completed rescue. |
| Rescue assignments | Creation, request validation, authorization, and service-supported status updates. | Assignment CRUD is distinct from AI-based Rescue Prioritisation; the latter is a separate proposed module with no implementation established. |
| Bluetooth | If production transport is implemented: real-device transfer, acknowledgements, timeouts, deduplication/expiry, permissions, disconnection, persistence, and later server sync. | Current gateway is mock-only; production-device tests are not currently applicable. |
| Routing | Known paths, closures, alternate/no-route behavior, invalid coordinates, coordinate order, errors, and baseline metrics. | Synthetic graph and runtime/service availability must be identified; route safety is not guaranteed. |
| Reinforcement Learning | If separately implemented: repeatable simulation, held-out scenarios, allocation baselines, safety/fairness metrics, and human oversight. | Proposed only; keep separate from routing. |
| User Data Analysis and Report | If separately implemented: authorized inputs, privacy, report correctness, provenance, and uncertainty. | No implementation established. |
| Rescue Prioritisation | If separately implemented: priority criteria, ranking quality, fairness, explanations, and human override. | No implementation established; assignment CRUD is not prioritisation. |
| Central AI Integration | If separately implemented: module contracts, authorization, provenance, isolation, and failure behavior. | No integration implementation established. |

## 6. Test environment and prerequisites

Before execution, record the selected application/source revisions, build identifiers where available, platform/device and configuration, test account roles, dependencies required for the case, and whether each service is real, mocked, or unavailable. The approved test environment and toolchain are not specified by this plan and must not be inferred.

Prerequisites include agreed API and status contracts; authorized test identities and role setup; isolated, non-production data; a repeatable routing graph/scenario where required; and explicit platform/network conditions. Meaningful protected-endpoint authorization testing depends on resolving or explicitly containing the `/auth/token` credential-verification weakness. Bluetooth real-device prerequisites apply only after production transport and protocol decisions. Record database state and migration provenance; do not apply migrations as part of this plan.

### Phase 1 environment and verification sequence

Before P1B-01/02, record early G-09 owner approval for a disposable isolated MySQL target, authorized connection/access reference, synthetic or specifically approved legacy fixtures and provenance, preservation safeguards and responsible reviewers. Record the target identity and permissions and future redacted authorized probe evidence. If the target is unavailable, wrong or unapproved, stop DB-dependent work and record the blocker. G-05 separately governs exact migration review, rehearsal and application. This plan establishes no connection or execution evidence.

P1E-01 later builds the integrated harness with browser/device targets, approved mailbox, fixture manifest and fail-closed runner controls. P1E-02 uses the harness to execute every case mapped in the [31-row Phase 1 matrix](../project-overview/PHASE_1_IMPLEMENTATION_PLAN.md#5-requirement-to-task-traceability). P1E-03 consolidates actual results against those same 31 acceptance criteria. Record denied or missing prerequisites, failures and skips in [TEST_REPORT.md](TEST_REPORT.md) when authorized.

The receipt oracle in [TC-MOB-001 and TC-P1-043](TEST_CASES.md#tc-mob-001--citizen-online-report-submission) separates verified local durable save, pending retry, request transmission, validated backend receipt, committed persistence and authorized status readback. A generic 2xx provides no commitment proof. Use TC-P1-041 for server-side and UI isolation of existing out-of-scope paths, and TC-P1-042 for staged audit and recovery acceptance.

## 7. Test data and scenario preparation

- Use synthetic incidents, identities, locations, closures, alerts, and messages. Do not use real private citizen data or credentials.
- Define stable report/client submission IDs for retry scenarios and record the expected duplicate/conflict conditions.
- Prepare controlled status, role, and failure preconditions from approved contracts; do not invent enum values or permitted transitions.
- For offline scenarios, specify platform and storage implementation, network state, app lifecycle actions, and whether the case tests memory state or persisted state.
- For route scenarios, record graph revision/configuration and closure setup; the inspected default graph is synthetic and must not be represented as real-road coverage.
- For Bluetooth, use real devices only when the applicable production transport and supported-device criteria have been approved. Mock outputs must be labeled simulated.
- Mark expected outcomes as acceptance criteria, not observed results.

## 8. Test execution and evidence-recording procedure

Execute only approved cases in the recorded environment. For each run, preserve:

- Test case ID and name; plan/case revision.
- Source commit(s), build identifier, platform/device, and relevant configuration.
- Preconditions and test data identifiers (without secrets or unnecessary personal data).
- Steps performed, expected result, actual result, and pass/fail/blocked/not-run outcome.
- Evidence references, issue reference when applicable, tester, and execution date.
- Deviations, limitations, cleanup, and whether behavior was live, mocked, or simulated.

Do not infer a pass from a checklist, source inspection, expected result, successful mock, or absence of a reported failure. Record partial, blocked, and failed outcomes explicitly. Store dated execution records in [`TEST_REPORT.md`](TEST_REPORT.md); this plan contains no execution results.

## 9. Defect and issue reporting

For each discrepancy, record the affected case, expected and observed behavior, environment/revision, reproducible steps, impact/severity as assigned under the project’s agreed process, and supporting evidence. Link the issue using the project’s approved tracker if one is designated; no issue-tracking tool or severity taxonomy is established here. Protect logs and attachments from exposing credentials, tokens, or real precise location data. Retest only after recording the changed revision and preserve the original result history.

## 10. Release-readiness checklist

These proposed gates apply only to the explicitly approved release scope and must be evaluated with recorded evidence; unchecked or unexecuted items are not passed. Features excluded from that release, including production Bluetooth or any of the four proposed AI/ML modules, should be marked not applicable rather than treated as completed.

- [ ] Online report flow is verified from submission through authorized dashboard display.
- [ ] Offline storage behavior is verified per platform, and later sync is explicitly triggered and observed; no automatic sync is assumed.
- [ ] Retry/duplicate behavior is verified without claiming exactly-once delivery.
- [ ] Dashboard live, mock, loading, empty, stale, and error states are distinguishable.
- [ ] Server-side status authorization and invalid-transition behavior are verified against the documented backend map.
- [ ] Routing closure/no-route behavior and limitations are disclosed; no route is described as guaranteed safe.
- [ ] Bluetooth is included only if its production transport is implemented and, when included, tested on approved real devices.
- [ ] Stale and last-known information is labeled accurately.
- [ ] Relevant failures are surfaced without exposing sensitive details or crashing supported workflows.
- [ ] Source control and test artifacts contain no secrets or real personal data.
- [ ] Critical authentication weakness, known gaps, and unresolved limitations have an explicit disposition before any operational release claim.
- [ ] Actual results and outstanding defects are recorded in `TEST_REPORT.md`; no checklist is marked complete without evidence.

## 11. Ownership and responsibilities

The root checklist names “Member 5” as cross-module testing coordinator. This assignment is **pending confirmation**; no owner is established here. Module owners, test approvers, release authority, and issue triage responsibility must be named through the project’s agreed process. Testing coordination does not imply that tests have run or passed.

## 12. Limitations, dependencies, and unresolved decisions

- Test tools, automation, test environments, platform matrix, pass thresholds, coverage goals, and issue tracker are not specified.
- Source branches are separate and their interfaces are not runtime proof of one integrated release.
- The `/auth/token` flow lacks visible credential verification; account provisioning, role assignment, and valid test identity policy need resolution.
- Native local writes can fail silently; web storage is memory-only. Persistence, retention/deletion, and platform behavior need acceptance criteria.
- Mobile retries individually through the normal report endpoint; no background scheduler or automatic connectivity monitor is established. Batch sync is a separate backend capability and is not called by the inspected mobile flow.
- Backend idempotency supports compatible retry handling but does not guarantee exactly-once delivery.
- Bluetooth is mock-only; production protocol, security, support matrix, and acknowledgement semantics remain undecided.
- Routing uses a synthetic graph; real road data, service runtime, and route safety are unverified.
- The four AI/ML modules require separate specifications, implementations, data permissions, human oversight, and evaluation criteria before tests can be planned beyond these conditional areas.
- Database migrations have not been established as tested or run; no migration operation is authorized by this plan.
- Test execution evidence and release approval are absent until documented and authorized separately.

## 13. References

- [Detailed test cases](TEST_CASES.md) — procedures and expected outcomes; not execution evidence.
- [Test report](TEST_REPORT.md) — reserved for dated, actual execution evidence; currently no results are claimed here.
- [Root testing checklist](../TESTING.md) — source planning document retained pending review.
- [API Documentation](../technical/API_DOCUMENTATION.md)
- [Sequence Diagrams](../architecture/SEQUENCE_DIAGRAMS.md)
- [Bluetooth and Offline Documentation](../technical/BLUETOOTH_OFFLINE.md)
- [System Architecture](../architecture/SYSTEM_ARCHITECTURE.md)

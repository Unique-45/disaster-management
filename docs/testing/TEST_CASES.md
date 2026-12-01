# ResQ-Safe 360 Detailed Test Cases

## 1. Document purpose and status

This document contains **planned test cases**, not executed tests. Every case is `Not Executed`; no result or pass is claimed. Detailed execution evidence belongs in [`TEST_REPORT.md`](TEST_REPORT.md), while strategy and release scope belong in [`TEST_PLAN.md`](TEST_PLAN.md).

Test cases derive from the root checklist and proposed plan. Expected behavior must be checked against the applicable API/client contract and exact source revision before execution. If the reviewed documents do not establish an expected result, this document says **Requires contract/owner confirmation**.

## 2. Test case conventions and priority definitions

IDs are stable references and should not be reused. Priorities are proposed planning priorities, not approved severity or release gates:

- **High:** Core report, access-control, data-integrity, or security behavior whose failure could mislead response or expose sensitive information.
- **Medium:** Important supporting workflow or integration behavior whose failure has a bounded workaround or narrower impact.
- **Low:** Conditional, supplementary, or usability coverage; priority does not mean optional if the feature is in the approved release scope.

Use synthetic or otherwise authorized test data. Record the revision, environment, actual result, evidence, tester, and date in `TEST_REPORT.md` only after a real execution. Current mobile delivery state, backend batch item `syncStatus`, backend incident status, verification, assignment, and dispatch are separate concepts.

## 3. Citizen and mobile test cases

### TC-MOB-001 — Citizen online report submission

- **Module:** Mobile / backend / dashboard
- **Objective:** Verify an online report can be submitted and its server acknowledgement displayed without implying later incident progress.
- **Priority:** High (proposed)
- **Preconditions:** Approved non-production environment; valid test payload; backend/API and authorized dashboard available; test identity/authentication setup approved for the route used.
- **Test Data:** Synthetic report with unique client submission ID, valid incident type, description, coordinates, and creation timestamp.
- **Test Steps:** 1. Submit the synthetic report in the isolated client. 2. Record transmission separately and validate the receipt fields against the approved contract. 3. Check the committed MySQL row and initial history in the approved target. 4. Read status with the authorized account and compare central ID, server receipt time and status.
- **Expected Result:** Show backend received only after validating the approved receipt envelope, logical submission ID, persisted central report ID, committed state, server-generated receipt timestamp and replay outcome. Confirm committed persistence in the isolated backend and perform a separate authorized status readback. A generic HTTP 2xx, transmission, local timestamp or local ID alone provides no acknowledgement. Run the negative variants in TC-P1-043.
- **Dependencies and Limitations:** Select an endpoint and identity/authorization setup actually supported by the selected source revision; do not assume a dashboard route or permission not established there. Source-level integration is not runtime proof. `/auth/token` does not show user-held credential verification; do not treat it as production login. See TC-API-011 and TC-SEC-022.
- **Execution Status:** Not Executed

### TC-MOB-002 — Invalid report input

- **Module:** Mobile / backend API
- **Objective:** Check client and server handling of report inputs that violate documented validation rules.
- **Priority:** High (proposed)
- **Preconditions:** Non-production API endpoint available; applicable report schema and error contract selected.
- **Test Data:** Synthetic payloads with missing required values, invalid coordinate bounds, invalid enum values, over-limit strings, and an unknown field.
- **Test Steps:** 1. Submit each controlled invalid payload through the client/API boundary under test. 2. Record whether client validation blocks it or backend validation rejects it. 3. Capture the structured error without sensitive data.
- **Expected Result:** Inputs rejected by the applicable documented schema are rejected with controlled errors; no invalid report is treated as acknowledged. Exact errors follow the API contract.
- **Dependencies and Limitations:** Do not infer rules beyond the selected validator; unknown-field rejection applies to strict request schemas.
- **Execution Status:** Not Executed

### TC-MOB-003 — Location permission denied

- **Module:** Mobile
- **Objective:** Verify behavior when the user denies location permission.
- **Priority:** Medium (proposed)
- **Preconditions:** Supported mobile build and a test device or approved permission-control environment; location permission starts denied.
- **Test Data:** Synthetic report that does not require real personal location data.
- **Test Steps:** 1. Deny location permission. 2. Start report creation and invoke location capture. 3. Observe the prompt/error and report form behavior. 4. Check that no real coordinates are exposed in logs or test artifacts.
- **Expected Result:** The app handles denied permission without a crash and does not represent an unavailable or fallback coordinate as a verified current fix. Exact user flow and whether submission without location is allowed require contract/owner confirmation.
- **Dependencies and Limitations:** The inspected location service uses platform permissions; report code has a documented default-coordinate fallback that requires product review. Do not test with a real person's location.
- **Execution Status:** Not Executed

### TC-MOB-004 — Offline report creation

- **Module:** Mobile / offline reporting
- **Objective:** Verify a report created while the repository is marked offline receives a client-local pending state and is not represented as server received.
- **Priority:** High (proposed)
- **Preconditions:** Supported app build; repository offline state can be set using the approved test setup; local store configuration recorded.
- **Test Data:** Synthetic report with stable client ID.
- **Test Steps:** 1. Set the app/repository offline using the approved setup. 2. Create a report. 3. Inspect returned client state and pending count. 4. Confirm no server receipt is recorded for this offline branch.
- **Expected Result:** The offline branch transmits nothing and records no backend receipt. Show locally saved/pending retry only after a verified durable write and readback for the supported target. An unavailable or failed store must show that the report was not delivered and was not saved.
- **Dependencies and Limitations:** `_isOnline` is app/repository state; an OS connectivity monitor is not established. Durability depends on TC-OFF-005/006.
- **Execution Status:** Not Executed

## 4. Offline and synchronisation test cases

### TC-OFF-005 — Native JSON storage behavior

- **Module:** Mobile local storage (native)
- **Objective:** Check JSON-file save/load behavior and how persistence failures are surfaced on the tested native platform.
- **Priority:** High (proposed)
- **Preconditions:** Approved native build and platform; selected file path/fallback recorded; synthetic data only.
- **Test Data:** Synthetic report containing a stable client ID and representative supported fields; test both configured path and applicable fallback only if authorized and available.
- **Test Steps:** 1. Save a pending report. 2. Reload through the store/repository. 3. Compare restored fields/state. 4. Exercise a controlled unavailable/unwritable path only in an isolated test setup and observe error handling.
- **Expected Result:** Verify durable save by reading the stored record after the applicable restart. A failed write must produce a visible failure and no saved/pending-retry claim. An in-memory object or queue return value provides no durability evidence.
- **Dependencies and Limitations:** Native store uses JSON files; Android can fall back from app files to `Directory.systemTemp`. Read/write errors may be suppressed. Encryption at rest and secure deletion are not established.
- **Execution Status:** Not Executed

### TC-OFF-006 — Flutter Web in-memory storage behavior

- **Module:** Mobile local storage (Flutter Web)
- **Objective:** Verify memory-only store behavior and avoid claiming persistence across browser reloads.
- **Priority:** Medium (proposed)
- **Preconditions:** Approved Flutter Web build and browser environment; storage selected as `InMemoryReportStore`.
- **Test Data:** Synthetic pending report.
- **Test Steps:** 1. Save and load the report within the same running app context. 2. Record the in-memory state. 3. Reload/close the app context only if permitted by the test environment, then inspect the resulting state.
- **Expected Result:** In-context behavior is recorded; persistence after reload is not expected from the in-memory store. Do not describe web data as durable.
- **Dependencies and Limitations:** Browser/build environment and reload behavior must be recorded. Do not compare this result as equivalent to native file storage.
- **Execution Status:** Not Executed

### TC-OFF-007 — Manual retry and server acknowledgement

- **Module:** Mobile / backend API
- **Objective:** Verify an explicit retry uses the normal report endpoint and keeps client delivery state distinct from incident status.
- **Priority:** High (proposed)
- **Preconditions:** A pending synthetic report is available; repository is marked online; backend is reachable; approved test identity setup for endpoint access.
- **Test Data:** Existing stable client report ID and otherwise contract-valid report.
- **Test Steps:** 1. Invoke the individual retry operation. 2. Observe request path and payload ID. 3. Record HTTP response and local state. 4. Compare local delivery state with backend incident status/verification fields.
- **Expected Result:** Retry with the same scoped submission ID through the approved report route. Show backend received only with the validated committed receipt in TC-MOB-001. Confirm one committed record and authorized status readback. A generic 2xx leaves delivery unconfirmed. Receipt, status, assignment, dispatch and resolution are distinct.
- **Dependencies and Limitations:** No automatic/background retry is established. The mobile client does not call the backend batch-sync API.
- **Execution Status:** Not Executed

### TC-OFF-008 — Timeout after possible server persistence

- **Module:** Mobile / backend / synchronisation
- **Objective:** Exercise the uncertain outcome when a request may persist at the backend but the client does not receive a response.
- **Priority:** High (proposed)
- **Preconditions:** Isolated non-production setup capable of reproducing a response timeout without corrupting shared data; backend and client revisions recorded.
- **Test Data:** Synthetic report with stable ID reused for any retry.
- **Test Steps:** 1. Submit the report under a controlled timeout scenario. 2. Record client state and whether server persistence can be independently inspected. 3. If an approved retry procedure is available, retry with the same ID. 4. Compare resulting server records and response.
- **Expected Result:** After a lost response, keep delivery unconfirmed. Use the same scoped submission ID for retry. Reconcile the original committed receipt and one stored record, or show the approved conflict. A durable local save, when proved, remains distinct from pending synchronization and backend receipt.
- **Dependencies and Limitations:** Test setup and exact behavior depend on API revision. Backend duplicate comparison is limited; changed-content semantics beyond documented checks require contract/owner confirmation.
- **Execution Status:** Not Executed

### TC-OFF-009 — Duplicate submission and idempotency

- **Module:** Backend / mobile retry
- **Objective:** Check documented duplicate handling for compatible repeated submissions using a stable client submission ID.
- **Priority:** High (proposed)
- **Preconditions:** Isolated non-production backend/database; report-create API available; no production data.
- **Test Data:** One valid synthetic report and a repeat using the same ID and matching fields; changed-content variants only for fields explicitly compared by the selected backend revision.
- **Test Steps:** 1. Submit the initial report and record response/record identity. 2. Submit the compatible repeat with the same ID. 3. Compare response and stored records. 4. If testing conflict handling, vary only a field covered by the selected revision's comparison rules.
- **Expected Result:** A compatible repeat may return the existing report as a duplicate. Changed-content behavior is conditional on the exact comparison rules in the selected backend revision; do not imply comprehensive field comparison, exactly-once delivery, or conflict behavior for unexamined fields.
- **Dependencies and Limitations:** API docs record a unique `clientSubmissionId` and selected duplicate/conflict checks. Reconfirm the exact backend comparison implementation and tolerance at the selected revision before execution. Database inspection must use an authorized test environment.
- **Execution Status:** Not Executed

## 5. Backend, API, and database test cases

### TC-API-010 — Incident status update and invalid transition

- **Module:** Backend API / incident lifecycle
- **Objective:** Verify an allowed status update, rejection of a disallowed transition, and corresponding response/history behavior.
- **Priority:** High (proposed)
- **Preconditions:** Authenticated non-production caller permitted by the applicable service rules; incident records prepared in known states.
- **Test Data:** Synthetic incident in a state with a source-documented allowed next state and another case for a source-documented invalid transition. Use only status values and map from the selected API/source revision.
- **Test Steps:** 1. Submit an invalid transition and capture response. 2. Submit a permitted transition with required fields. 3. Read status/history using authorized access. 4. Verify actor, previous/new status, timestamp, reason, and request ID where supplied.
- **Expected Result:** Invalid transitions are rejected; permitted transitions update according to the API contract and record status history transactionally. Do not infer unlisted transitions.
- **Dependencies and Limitations:** Backend status routes require authentication. Exact authorization varies by caller role; `/auth/token` credential verification weakness remains a test dependency.
- **Execution Status:** Not Executed

### TC-API-011 — Role-based authorization

- **Module:** Backend API / authorization
- **Objective:** Verify route/service authorization for anonymous callers and actors explicitly restricted by the selected route middleware and service rules.
- **Priority:** High (proposed)
- **Preconditions:** Approved test accounts/tokens and role setup; non-production environment; authorization policy for any non-explicit role case confirmed.
- **Test Data:** Synthetic incident/assignment/offer; anonymous request and test identities for explicitly documented role restrictions.
- **Test Steps:** 1. Inspect the selected route middleware and service-level checks for the operation under test. 2. Call a required-auth operation anonymously. 3. Exercise only explicitly documented restricted-role cases, such as the documented CITIZEN status restriction or coordinator-only assignment creation. 4. Test other roles only where the selected source and approved policy define permission. 5. Capture responses and records.
- **Expected Result:** Access follows the exact route middleware and service-level authorization rules in the selected revision. Role names alone do not establish permissions; unspecified permissions are **Requires contract/owner confirmation**.
- **Dependencies and Limitations:** Recheck middleware and service code for each tested endpoint; do not infer a global role policy. `/auth/token` mints a token from an active user ID without visible credential verification; this is a critical weakness and not production-grade login. Avoid interpreting token acquisition as secure authentication.
- **Execution Status:** Not Executed

### TC-API-012 — Assistance offer creation and status update

- **Module:** Backend API / assistance
- **Objective:** Check assistance request validation, creation, actor authorization, and service-supported status transitions.
- **Priority:** Medium (proposed)
- **Preconditions:** Non-production API/database; caller identities and incident ownership configured according to approved contract.
- **Test Data:** Synthetic incident and valid offer body using fields accepted by the current validator; status values drawn only from the selected Prisma enum/service transition map.
- **Test Steps:** 1. Submit a valid offer. 2. Submit an invalid body and record validation details. 3. Attempt a documented status transition with an authorized actor. 4. Repeat with an actor the API explicitly disallows. 5. Read back the offer.
- **Expected Result:** Valid creation and transitions follow the source contract; invalid fields/transitions and unauthorized actors are rejected. Exact state names or transitions not enumerated in the inspected API docs are **Requires contract/owner confirmation**.
- **Dependencies and Limitations:** API docs state authentication and identity/coordinator rules for offer actions; use source-approved ownership/role setup. An offer is not a rescue assignment or proof of delivered assistance.
- **Execution Status:** Not Executed

### TC-API-013 — Rescue assignment creation and status update

- **Module:** Backend API / rescue assignments
- **Objective:** Check assignment validation, coordinator authorization, creation, and service-supported assignment status updates.
- **Priority:** High (proposed)
- **Preconditions:** Non-production API/database and synthetic incident/team. Before execution, inspect the selected source revision's exact assignment route middleware and service-level authorization checks, and confirm the approved authorization policy. Use as an authorized test identity only a role explicitly permitted by both the applicable checks and approved policy; the role names `ADMIN` and `OPERATOR` alone do not prove that both may create assignments.
- **Test Data:** Valid assignment body using current validator fields; status values and transitions drawn only from the current enum/service map.
- **Test Steps:** 1. Inspect the selected assignment route middleware and service-level authorization checks. 2. Attempt creation with invalid fields. 3. Create a valid assignment only with an identity whose role is permitted by those checks and the approved policy. 4. Attempt creation without required authorization. 5. Submit a source-supported status update and read back assignment/incident history where applicable.
- **Expected Result:** Creation and status updates follow the selected revision's validation and authorization rules; forbidden or invalid requests are rejected. Role names alone do not establish permissions. Any unspecified role permission or status value/transition is **Requires contract/owner confirmation**.
- **Dependencies and Limitations:** API docs state creation sets status to `ASSIGNED`; a verified incident may also advance to `ASSIGNED`. Reconfirm the exact route and service authorization before executing; do not assume both ADMIN and OPERATOR are authorized absent evidence and approved policy. Assignment CRUD does not implement AI-based Rescue Prioritisation or prove a team is dispatched.
- **Execution Status:** Not Executed

### TC-API-014 — Backend/database validation and persistence

- **Module:** Backend / database
- **Objective:** Check that valid report data is persisted and invalid request data is rejected at the API boundary.
- **Priority:** High (proposed)
- **Preconditions:** Isolated non-production database with documented schema/revision; API and test identity available as required.
- **Test Data:** Synthetic valid report; invalid coordinate/type/required-field variants; unique client submission IDs.
- **Test Steps:** 1. Submit valid data. 2. Read it back using the documented API. 3. Submit invalid cases. 4. Confirm rejected input is not treated as a created report. 5. Record persistence and error behavior.
- **Expected Result:** Valid data produces a committed report and initial history in the approved isolated database, with IDs and server receipt time matching TC-MOB-001. Invalid data produces no committed record or receipt. Verify authorized readback separately.
- **Dependencies and Limitations:** This case does not run or verify migrations. Migration tests require a separately authorized environment and procedure; migration state is otherwise unknown.
- **Execution Status:** Not Executed

### TC-API-015 — Pagination and controlled API errors

- **Module:** Backend API
- **Objective:** Cover root module checklist items for list pagination and controlled errors using documented endpoint contracts.
- **Priority:** Medium (proposed)
- **Preconditions:** Non-production API with enough synthetic records for more than one page; applicable authentication state prepared.
- **Test Data:** Synthetic records with known ordering; invalid cursor/limit and malformed request cases allowed by the specific endpoint schema.
- **Test Steps:** 1. Request a page using documented limit/cursor fields. 2. Follow the returned cursor if present. 3. Submit invalid requests. 4. Capture status, envelope, and request ID.
- **Expected Result:** Pagination and errors match the specific endpoint contract; no records outside authorized visibility are exposed. Exact boundary outcomes not specified by the contract are **Requires contract/owner confirmation**.
- **Dependencies and Limitations:** Do not assume every list validator is strict or accepts the same query fields. This case does not establish rate limiting or security monitoring.
- **Execution Status:** Not Executed

### TC-API-016 — Routing/API service unavailable and timeout

- **Module:** Backend API / routing integration
- **Objective:** Check documented backend error translation when the routing dependency cannot respond or returns a malformed/error response.
- **Priority:** Medium (proposed)
- **Preconditions:** Isolated non-production setup with controlled routing-service availability/timeout behavior; authenticated caller established through approved identity setup.
- **Test Data:** Valid routing request based on the Express contract; controlled unavailable, timeout, upstream 4xx/5xx, and malformed response conditions where the harness permits.
- **Test Steps:** 1. Submit a valid request with the routing service unavailable. 2. Repeat with a controlled timeout. 3. If supported, return malformed and upstream error responses. 4. Record HTTP status and standard Express error envelope.
- **Expected Result:** Verify behavior against the selected backend routing client and error-handling implementation before execution. The currently documented source-revision mappings are unavailable service 503, timeout 504, malformed response 502, and upstream 4xx translated to validation error 400; treat these as revision-specific expectations, not universal guarantees. No claim that a route was calculated on failure.
- **Dependencies and Limitations:** Requires controlled service conditions and inspection of the exact selected routing client, service translation, and central error handler. No services are run as part of authoring this case. Direct Python errors do not necessarily use the Express envelope.
- **Execution Status:** Not Executed

## 6. Dashboard test cases

### TC-DASH-017 — Dashboard report display

- **Module:** Dashboard / backend API
- **Objective:** Verify that an authorized dashboard view displays a server-received report and its status/timestamp accurately.
- **Priority:** High (proposed)
- **Preconditions:** Non-production backend with synthetic report; dashboard connected to the selected API revision; valid test authorization if needed.
- **Test Data:** Report created by TC-MOB-001 or equivalent synthetic API setup.
- **Test Steps:** 1. Inspect whether the selected dashboard revision provides a reliable indicator distinguishing live API data from mock/fallback data. 2. Load report list and detail under a controlled API response and, if in scope, a controlled API failure. 3. Find the report by documented identifier. 4. Compare displayed status, timestamps, and any source indication with the API response. 5. Confirm dashboard display does not imply further response progress.
- **Expected Result:** If the server returns the record, displayed values are consistent with the API response. Report display alone does not require verification, assignment, dispatch, or resolution unless an approved requirement explicitly says so. Presence of data on screen is not proof it came from the live backend; do not mark this case passed merely because a report appears.
- **Dependencies and Limitations:** Verify the live/mock distinction against the approved acceptance criteria. If the selected revision has no reliable indicator, record that as an observed limitation or defect against those criteria. Display and API behaviors are source-connected but not runtime-verified.
- **Execution Status:** Not Executed

### TC-DASH-018 — Mock-data fallback and live-data distinction

- **Module:** Dashboard
- **Objective:** Ensure fallback data after API failure is not mistaken for live backend records.
- **Priority:** High (proposed)
- **Preconditions:** Dashboard test environment with controlled API failure or unavailable endpoint; no real operational data.
- **Test Data:** Synthetic mock data plus a known unavailable/error condition.
- **Test Steps:** 1. Cause a read failure in the approved test environment. 2. Observe fallback content, any live/mock or error indicators, and source labels; `isLive` is only an example of a possible indicator name, not a verified field or feature in the current dashboard implementation. 3. Restore service if part of the approved case and observe source change.
- **Expected Result:** Verify the approved acceptance criterion that mock content is distinguishable from server data and failure is not presented as a successful live read. This is a behavior to test, not an assertion that the current dashboard already provides a fully reliable indicator. Exact UX acceptance wording requires contract/owner confirmation.
- **Dependencies and Limitations:** No dashboard service is run as part of this task. Inspect the selected dashboard revision's actual indicators and fallback behavior; role/session fallback is not backend authentication.
- **Execution Status:** Not Executed

### TC-DASH-019 — Dashboard loading, empty, error, role controls, and responsive layout

- **Module:** Dashboard
- **Objective:** Derive bounded coverage from the root dashboard checklist for non-data and interface states.
- **Priority:** Medium (proposed)
- **Preconditions:** Approved browser/platform matrix and dashboard test revision; test data can produce empty and populated responses.
- **Test Data:** Synthetic report records and empty dataset; role-specific accounts only if approved.
- **Test Steps:** 1. Observe loading and empty states. 2. Exercise an API error and stale-data display where supported. 3. Inspect role-based controls for the approved roles. 4. Check target screen sizes selected by the owner.
- **Expected Result:** States are distinguishable and layout behaves according to approved UI requirements. Any exact responsive breakpoints, role matrix, or copy are **Requires contract/owner confirmation**.
- **Dependencies and Limitations:** UI hiding is not server authorization; dashboard role types include values not present in the backend role enum. No target screen matrix is specified here.
- **Execution Status:** Not Executed

## 7. Weather and disaster information test cases

### TC-DATA-020 — Stale weather and road-closure information

- **Module:** Weather / road closures / dashboard
- **Objective:** Check that aged or unrefreshed information is not presented as confirmed current information.
- **Priority:** High (proposed)
- **Preconditions:** Non-production data source with controlled timestamps and an approved interpretation of freshness; dashboard/API available as needed.
- **Test Data:** Synthetic weather alert and road closure with old reported/retrieved timestamps; no real location/person data.
- **Test Steps:** 1. Load the records. 2. Prevent refresh or make the provider unavailable in the controlled setup. 3. Inspect status, source, and timestamps in API/UI. 4. Compare with approved freshness policy.
- **Expected Result:** Source and timestamps remain available where specified; stale/unknown freshness is not described as confirmed current. Exact threshold, label, and treatment of expiry require contract/owner confirmation where not documented.
- **Dependencies and Limitations:** Weather provider defaults to mock in ordinary service construction; live provider selection is unverified. Road-closure expiry does not itself prove a road is open in the routing policy.
- **Execution Status:** Not Executed

## 8. Security and privacy test cases

### TC-SEC-021 — Privacy and sensitive-data exposure

- **Module:** Mobile / backend / dashboard / logging
- **Objective:** Review handling and exposure of synthetic personal/location data across the scoped workflow.
- **Priority:** High (proposed)
- **Preconditions:** Approved data-handling policy, synthetic data, isolated environment, and access to relevant client/API outputs and logs.
- **Test Data:** Synthetic user/report identifiers, coarse or synthetic coordinates, and non-sensitive descriptions.
- **Test Steps:** 1. Submit/read a report using approved test accounts. 2. Compare fields visible to authorized and unauthorized callers where contract permits. 3. Inspect returned errors and available logs for secrets or unnecessary precise data. 4. Check data handling against approved retention/consent rules.
- **Expected Result:** Access and output match documented authorization and privacy requirements; secrets and unnecessary sensitive details are not exposed in observed artifacts. If no policy or expected visibility is defined, mark **Requires contract/owner confirmation**.
- **Dependencies and Limitations:** Source inspection does not establish deployed logging, encryption, retention, deletion, or consent controls. Do not use real citizen data.
- **Execution Status:** Not Executed

### TC-SEC-022 — Credential and role-flow limitation

- **Module:** Backend authentication / dashboard / mobile
- **Objective:** Preserve and assess the credential-verification dependency without treating the current user-ID token endpoint as production-grade authentication.
- **Priority:** High (proposed)
- **Preconditions:** Security owner-approved non-production test identity and explicit scope for examining the prototype endpoint.
- **Test Data:** Synthetic active and inactive user IDs; no real credentials.
- **Test Steps:** 1. Review or exercise only under an approved security test procedure how `/auth/token` handles user IDs. 2. Record whether any user-held credential is verified. 3. Test protected endpoint rejection/authorization only with authorized test identities and approved controls.
- **Expected Result:** Documented source finding remains visible: token issuance checks account existence/active state but no password or other credential proof is shown. Do not report this as secure login or claim the weakness resolved.
- **Dependencies and Limitations:** Do not attempt unauthorized access or use real accounts. The current flow's critical weakness must be addressed/contained before meaningful production authentication acceptance.
- **Execution Status:** Not Executed

## 9. Bluetooth test cases

### TC-BT-023 — Mock Bluetooth behavior (simulated only)

- **Module:** Mobile Bluetooth mock
- **Objective:** Confirm the scope of mock behavior without representing it as radio communication or peer receipt.
- **Priority:** Low (proposed)
- **Preconditions:** Approved test build/source path that explicitly instantiates the mock; its lack of production app wiring is recorded.
- **Test Data:** Synthetic message/report; no real personal information.
- **Test Steps:** 1. Invoke only the mock gateway in an approved test context. 2. Record simulated discovery, delayed send result, or injected message behavior supported by the mock. 3. Label all output simulated.
- **Expected Result:** Mock behavior is reported as simulation only. A simulated `isSent: true` is not evidence of transmission, peer receipt, persistence, or backend acknowledgement.
- **Dependencies and Limitations:** The inspected gateway is mock-only and not wired in app composition. This case does not test Bluetooth transport.
- **Execution Status:** Not Executed

### TC-BT-024 — Production Bluetooth real-device testing (conditional)

- **Module:** Bluetooth production transport
- **Objective:** If a production transport is implemented, plan real-device checks for transfer, acknowledgement, duplicates, malformed/expired messages, disconnection, and later backend submission.
- **Priority:** Medium (proposed; conditional on release scope)
- **Preconditions:** Production transport and protocol implemented; supported-device matrix, security/privacy design, acknowledgement semantics, test authority, and non-production environment approved.
- **Test Data:** Synthetic versioned messages, stable IDs, malformed/expired variants, and authorized test-device identities according to the approved protocol.
- **Test Steps:** 1. Transfer between approved devices. 2. Observe peer acknowledgement separately from send attempt and backend response. 3. Exercise duplicate, malformed/expired, interrupted, and later-sync scenarios in the approved protocol.
- **Expected Result:** Results match the approved protocol; peer receipt and server acknowledgement remain separate. Until prerequisites exist, mark applicability **Not Applicable** for releases excluding production Bluetooth; execution status remains `Not Executed`.
- **Dependencies and Limitations:** Production Bluetooth is not established in inspected source. This case is conditional and is not satisfied by TC-BT-023.
- **Execution Status:** Not Executed

## 10. Conditional AI/ML test cases

All cases below are separate and conditional. No AI/ML module implementation is established. Do not execute until a specification, implementation, authorized data policy, evaluation criteria, and human-oversight requirements are approved. If a module is outside the release scope, mark it not applicable; `Not Executed` does not mean completed.

### TC-AI-025 — Reinforcement Learning (conditional)

- **Module:** Reinforcement Learning
- **Objective:** If implemented, assess a defined simulation and learned allocation policy against approved allocation baselines.
- **Priority:** Low (proposed; conditional)
- **Preconditions:** Approved state/action/reward/environment definition, reproducible implementation, scenario/data authorization, safety constraints, and evaluation protocol.
- **Test Data:** Approved synthetic/authorized training and held-out disaster scenarios.
- **Test Steps:** 1. Record policy/configuration and scenario set. 2. Evaluate against the approved allocation baseline. 3. Measure only approved response, allocation, fairness, resource-use, and safety outcomes. 4. Record human review/override behavior.
- **Expected Result:** Compare results only against approved criteria and report limitations, reward risks, and simulation-to-reality uncertainty. Without defined criteria, **Requires contract/owner confirmation**.
- **Dependencies and Limitations:** RL is not implemented in audited source. A* routing is a separate conventional pathfinding service and is not an RL baseline for allocation.
- **Execution Status:** Not Executed

### TC-AI-026 — User Data Analysis and Report (conditional)

- **Module:** User Data Analysis and Report
- **Objective:** If implemented, evaluate analytical summaries against approved data, privacy, provenance, and correctness requirements.
- **Priority:** Low (proposed; conditional)
- **Preconditions:** Approved module implementation, lawful/authorized data scope, privacy controls, expected outputs, and review criteria.
- **Test Data:** Synthetic or explicitly authorized, minimized records with known expected analytical properties.
- **Test Steps:** 1. Submit/prepare the approved dataset. 2. Generate the report using the documented interface. 3. Compare output, provenance, freshness, uncertainty, and access behavior to approved criteria.
- **Expected Result:** Only approved data is processed and outputs meet the defined criteria; absent approved methods or thresholds, **Requires contract/owner confirmation**.
- **Dependencies and Limitations:** No analysis/report module is established. Incident CRUD or dashboard charts are not proof of this module.
- **Execution Status:** Not Executed

### TC-AI-027 — Rescue Prioritisation (conditional)

- **Module:** Rescue Prioritisation
- **Objective:** If implemented, evaluate incident priority recommendations separately from assignment CRUD and routing.
- **Priority:** Low (proposed; conditional)
- **Preconditions:** Approved prioritisation policy, implementation, authorized inputs, fairness/safety criteria, human-review and override rules.
- **Test Data:** Approved synthetic incidents/resources with documented expected ranking properties, not invented operational labels.
- **Test Steps:** 1. Provide the approved scenario. 2. Capture recommendations and rationale. 3. Compare to approved criteria. 4. Exercise human review/override and audit recording as specified.
- **Expected Result:** Recommendations and human controls conform to approved criteria; exact rankings without a policy are **Requires contract/owner confirmation**.
- **Dependencies and Limitations:** No Rescue Prioritisation implementation is established. Rescue assignment creation/status is CRUD workflow, not AI prioritisation.
- **Execution Status:** Not Executed

### TC-AI-028 — Central AI Integration (conditional)

- **Module:** Central AI Integration
- **Objective:** If implemented, evaluate its approved coordination boundary across separate AI/ML modules.
- **Priority:** Low (proposed; conditional)
- **Preconditions:** Approved integration design and implementation, module contracts, authorization, provenance, privacy, failure, and ownership policies.
- **Test Data:** Synthetic requests/results from separately approved module interfaces; do not fabricate module outputs as implementation evidence.
- **Test Steps:** 1. Exercise only documented interfaces. 2. Verify caller authorization and module-specific provenance. 3. Exercise an approved module failure and record isolation/fallback behavior.
- **Expected Result:** Behavior conforms to approved integration and failure contracts; undefined interfaces/outcomes are **Requires contract/owner confirmation**.
- **Dependencies and Limitations:** No central orchestrator or integration implementation is established. This case does not combine or replace the other three module tests.
- **Execution Status:** Not Executed

## 11. Routing and module checklist cases

### TC-ROUTE-029 — Routing known path and coordinate order

- **Module:** Routing service / backend client
- **Objective:** Verify a known path on an explicitly prepared graph and preserve the documented coordinate order.
- **Priority:** Medium (proposed)
- **Preconditions:** Repeatable non-production graph with a known path and approved request/response contract; routing service/client available in an authorized test environment.
- **Test Data:** Synthetic start/destination pair with expected graph path and corresponding `[longitude, latitude]` response coordinates defined by the fixture.
- **Test Steps:** 1. Submit the valid request through the selected boundary. 2. Compare path, coordinate tuples, distance/duration fields, and warnings against the fixture/contract.
- **Expected Result:** Output follows the fixture and contract; do not infer real-world coverage or safety from a synthetic route.
- **Dependencies and Limitations:** Inspected default graph is synthetic New Delhi; exact deterministic path depends on pinned graph/configuration. Requires contract/owner confirmation if fixture is unavailable.
- **Execution Status:** Not Executed

### TC-ROUTE-030 — Routing road-closure handling

- **Module:** Routing service / backend/database
- **Objective:** Check closure-to-edge exclusion and alternate route behavior on a controlled graph, separately from closure freshness/clearance policy.
- **Priority:** High (proposed)
- **Preconditions:** Repeatable graph with an explicitly mapped closure-affected edge; documented closure policy and test environment; closure record available if testing backend lookup.
- **Test Data:** Synthetic graph, closure ID/data, and start/destination with a known alternate path.
- **Test Steps:** 1. Calculate a baseline route. 2. Supply the closure through the supported contract. 3. Recalculate and inspect selected edges and warnings. 4. Confirm the configured closure-affected edge is excluded in the controlled fixture.
- **Expected Result:** Behavior matches the selected source contract/configuration; any alternate path avoids the configured excluded edge. Do not claim closure-to-edge mapping unless the fixture defines it.
- **Dependencies and Limitations:** Backend public validator and Python service support different fields; closure IDs/geometry and edge mapping are not fully resolved. This case does not test stale, expired, cleared, or unverified closure policy; see TC-ROUTE-032. Requires a closure-to-edge fixture.
- **Execution Status:** Not Executed

### TC-ROUTE-031 — Routing no-route and invalid-coordinate handling

- **Module:** Python routing service / Express routing API
- **Objective:** Check documented no-route output and invalid coordinate rejection at the selected API boundary.
- **Priority:** Medium (proposed)
- **Preconditions:** Controlled graph with no valid path for the selected pair; API/service revision and expected boundary recorded.
- **Test Data:** Synthetic disconnected-node pair and out-of-range coordinate values.
- **Test Steps:** 1. Submit valid coordinates that have no path. 2. Record status/body/HTTP result. 3. Submit out-of-range coordinates through Express and, if separately approved, directly to Python. 4. Compare error shapes at each boundary.
- **Expected Result:** Confirm the exact `NO_ROUTE_FOUND` response body and HTTP status at the selected Python service revision before execution. Existing API documentation describes an HTTP 200 result with empty coordinates and warnings, but that is revision-specific until rechecked. Request validation is checked at the selected boundary. Do not assume Python and Express return identical errors or envelopes.
- **Dependencies and Limitations:** Exact result requires a controlled graph and inspection of the selected Python app/model plus the selected Express client/controller/error handler if testing both boundaries. Python coordinate resolution and model validation may have different 400 bodies. No service is started for this document task.
- **Execution Status:** Not Executed

### TC-ROUTE-032 — Routing closure freshness, expiry, clearance, and verification

- **Module:** Routing service / backend/database
- **Objective:** Separately evaluate stale, expired, cleared, and unverified closure handling under an approved policy.
- **Priority:** Medium (proposed)
- **Preconditions:** Selected routing source revision and configuration recorded; approved freshness/clearance policy; isolated non-production setup.
- **Test Data:** Independent synthetic closure fixtures for each condition (stale, expired, cleared, unverified), with controlled timestamps, status/verification fields, and graph proximity. Do not combine conditions in one fixture.
- **Test Steps:** 1. For each condition, calculate a baseline on an otherwise identical controlled graph. 2. Apply only that condition's independent closure fixture. 3. Record edge exclusion, warnings, and route result. 4. Compare each result to the approved freshness/clearance policy and selected implementation.
- **Expected Result:** Results follow the approved policy and selected source revision. If expected treatment or thresholds are not approved, mark **Requires contract/owner confirmation**; do not infer that expiry means clear, or that unverified means either safe or blocked.
- **Dependencies and Limitations:** Routing source behavior and configuration may be conservative and revision-specific. Backend validator and Python payload capabilities differ; closure-to-edge mapping must be controlled. No policy is established by this test case itself.
- **Execution Status:** Not Executed

## 12. Traceability to testing plan

| Plan coverage | Test cases |
|---|---|
| Online and end-to-end report flow | TC-MOB-001, TC-DASH-017 |
| Validation, status, authorization, backend/database | TC-MOB-002, TC-API-010–016, TC-SEC-022 |
| Location permission, offline storage, retry, timeout, duplicate handling | TC-MOB-003–004, TC-OFF-005–009 |
| Dashboard live/mock, loading and display | TC-DASH-017–019 |
| Assistance offers and rescue assignments | TC-API-012–013 |
| Routing | TC-API-016, TC-ROUTE-029–032 |
| Stale disaster information | TC-DATA-020 |
| Privacy and security | TC-SEC-021–022 |
| Bluetooth mock and conditional production transport | TC-BT-023–024 |
| Four separate conditional AI/ML modules | TC-AI-025–028 |

## 13. Open questions and limitations

- Confirm the approved API/source revisions, non-production environment, test identities, and test data policy before execution.
- Resolve/contain the `/auth/token` credential-verification weakness and define account provisioning before treating protected-route tests as meaningful production authentication evidence.
- Confirm offline persistence criteria separately for native JSON storage and web in-memory storage; decide how suppressed file errors should affect acceptance.
- Confirm manual retry triggers and permanent-versus-transient error treatment. Do not assume automatic sync or exactly-once delivery.
- Confirm which incident, verification, assistance, assignment, weather, and freshness values/transitions are authoritative where not explicitly recorded in the API contract.
- Confirm routing fixtures, closure-to-edge mapping, and criteria for warnings/no-route outcomes.
- Confirm whether production Bluetooth is in release scope and, if so, implement/approve the transport, protocol, security model, and device matrix first.
- Confirm the specification, implementation, data permissions, evaluation thresholds, and human oversight independently for each AI/ML module.
- Migration verification remains conditional on an authorized environment and separate migration procedure; no migration is run or claimed here.
- Define reporting/issue-tracker conventions and approved priority interpretation; proposed test priority is not a defect severity taxonomy.

## 14. References

- [Testing plan](TEST_PLAN.md) — strategy, scope, prerequisites, and release-readiness process.
- [Test report](TEST_REPORT.md) — reserved for dated actual execution evidence; this file contains no results.
- [Root testing checklist](../TESTING.md) — retained source planning checklist.
- [API Documentation](../technical/API_DOCUMENTATION.md)
- [Sequence Diagrams](../architecture/SEQUENCE_DIAGRAMS.md)
- [Bluetooth and Offline Documentation](../technical/BLUETOOTH_OFFLINE.md)
- [Routing and Reinforcement Learning](../technical/ROUTING_RL.md)
- [Security Documentation](../technical/SECURITY.md)

## 15. Additional master-SRS cases — planned, not executed

The following cases close documentation coverage gaps found in the audit. Every status is **Not Executed**. The SRS is a proposed baseline; owner-approved contracts are prerequisites for definitive acceptance. Record actual outcomes only in [TEST_REPORT.md](TEST_REPORT.md).

### TC-SEC-033 — Credential proof and scoped authorization

- **Requirements:** NFR-SEC-01/05/07; FR-CIT-01; OD-02; B-02.
- **Preconditions:** Approved identity, role/jurisdiction and revocation contract; integrated test build with synthetic identities.
- **Steps:** Attempt token issuance with guessed user ID alone, valid proof, revoked/expired token and cross-resource/jurisdiction action.
- **Expected:** No usable token from ID knowledge alone; unauthorized actions fail without state change; authorized action is attributable. Exact status/error contract pending OD-02/15.
- **Status:** Not Executed.

### TC-LOC-034 — Unavailable and provenance-aware location

- **Requirements:** FR-LOC-01–04; FR-SOS-06; OD-03/16; B-01.
- **Preconditions:** Approved location DTO/schema and test build.
- **Steps:** Submit online, quick SOS and queued/retried reports with denied GPS, no coordinates, last-known and manually selected location; inspect backend record, map and assignment eligibility.
- **Expected:** No fabricated coordinate or current-GPS label; provenance persists; location-dependent dispatch obeys approved human confirmation. Exact eligibility pending OD-03.
- **Status:** Not Executed.

### TC-API-035 — Cross-client DTO and enum compatibility

- **Requirements:** FR-API-01–03; FR-INTG-01–04; OD-15; B-03.
- **Preconditions:** Approved version/alias and role/filter/request/response mappings; integrated mobile, dashboard, Express and routing revisions.
- **Steps:** Exercise mobile routing and assistance, dashboard list filtering and protected roles, backend aliases and error cases.
- **Expected:** Consumers parse typed live responses correctly; unsupported fields/roles are rejected or mapped under the approved contract; mock/straight-line fallback is visibly labelled.
- **Status:** Not Executed.

### TC-STATE-036 — Channel and operational acknowledgement boundaries

- **Requirements:** FR-SOS-01–06; FR-COM-05; NFR-SAFE-01–03; NFR-NOTIF-01; OD-05/06/15.
- **Preconditions:** Approved state/actor/evidence matrix and enabled channels.
- **Steps:** Simulate local save, failed transfer, peer/gateway receipt, backend receipt, provider/device delivery, authority/responder acknowledgement and completion claim independently.
- **Expected:** Each UI/API displays only evidenced state; no local/peer/provider receipt becomes official acceptance, dispatch or verified rescue. Mock-only transport cannot satisfy real-device receipt.
- **Status:** Not Executed.

### TC-REWARD-037 — Verification-linked points ledger

- **Requirements:** FR-VER-01–04; FR-WAL-04–10/13; OD-11/12.
- **Preconditions:** Approved category/policy, independent verifier roles and implemented ledger in a test build.
- **Steps:** Submit duplicate contribution, self-approval attempt, independent approval, concurrent credit retry and reversal.
- **Expected:** Only valid independently reviewed contribution yields one atomic non-monetary credit; original entry persists and balance reconciles; no direct balance edit.
- **Status:** Not Executed; conditional on implementation.

### TC-REWARD-038 — Penalty, appeal and optional recognition

- **Requirements:** FR-PEN-01–04; FR-LB-01–02; FR-WAL-11–12; OD-12/13.
- **Preconditions:** Approved notice/appeal, ranking-consent and conditional redemption policies; implemented test build.
- **Steps:** Reject a contribution, request appeal, review independently, reverse decision, opt out of ranking and attempt disabled redemption.
- **Expected:** Rejection alone does not impose penalty; appeal is auditable and independently reviewed; opt-out hides public ranking; redemption remains unavailable until OD-13 gates pass.
- **Status:** Not Executed; conditional on implementation.

### TC-OBS-039 — Privacy-safe correlation and failure signals

- **Requirements:** NFR-OBSERV-01; NFR-SEC-07; OD-14/17.
- **Preconditions:** Approved logging/retention policy and enabled components.
- **Steps:** Trigger controlled API, sync, notification, routing and approved AI failures; inspect correlation, alerts and redaction.
- **Expected:** Failures can be traced across enabled boundaries without secret or sensitive payload disclosure. Numeric alert/retention thresholds pending OD-17.
- **Status:** Not Executed; conditional on deployment design.

### TC-OPS-040 — Backup, restore and release evidence

- **Requirements:** NFR-AVAIL-01–02; FR-API-03; OD-16/17; B-08.
- **Preconditions:** Approved topology, representative synthetic data, backup/restore and rollback procedure.
- **Steps:** Restore a backup into an isolated environment; verify integrity, scoped access, migration/rollback and measured recovery.
- **Expected:** Results meet owner-approved targets; no production readiness claim follows without actual evidence and release decision.
- **Status:** Not Executed; conditional on approved deployment design.

| SRS gate | Planned cases |
|---|---|
| B-01 location | TC-MOB-003, TC-LOC-034 |
| B-02 identity | TC-API-011, TC-SEC-022, TC-SEC-033 |
| B-03 contracts | TC-API-016, TC-API-035 |
| Receipt/state safety | TC-OFF-007–009, TC-STATE-036 |
| Reward/appeal | TC-REWARD-037–038 |
| Observability/recovery | TC-OBS-039, TC-OPS-040 |


## 16. Phase 1 authorization-review cases

These planned cases use SRS 1.2 and the [Phase 1 evidence matrix](../project-overview/PHASE_1_IMPLEMENTATION_PLAN.md#5-requirement-to-task-traceability). Execute only under the applicable owner approvals. P1E-02 runs the required cases and P1E-03 consolidates evidence for each mapped ID. Existing Phase 2 and later case IDs remain in their assigned scope.

### TC-P1-041 — Phase 2 operational path isolation

- **Preconditions** — G-04 and G-09-approved Phase 1 targets, synthetic identities and records, route/alias inventory, and server-side scope controls. Use isolated test sinks for downstream effects.
- **Cases** — Attempt operational assignment as a Citizen, an out-of-grant operational action as an Operator, and a later-phase action as Admin outside the authorized Phase 1 slice. Include anonymous and invalid-credential direct requests and valid but insufficiently privileged roles. Exercise existing aliases for operational assignment/dispatch, assistance writes outside the foundation slice, Quick SOS, responder writes and resolution as applicable to the inventoried routes. Exercise the corresponding client controls and direct API calls independently.
- **Expected evidence** — Contract-defined denials, zero operational writes and zero downstream dispatch or delivery events. Allowed synthetic assignment read/control fixtures remain isolated and clearly labelled. Recommendations, actual assignments, dispatch and rescue remain distinct. Review redacted HTTP/UI results, before/after data counts and downstream test-sink results.
- **Status** — Not Executed.

### TC-P1-042 — Audit and recovery activation

- **Stage A** — In isolated synthetic fixtures, verify that Admin precise-location access and connected recovery remain closed. Check authorization denials, minimal field projections and protected error behavior. Record interim evidence without final acceptance.
- **Stage B** — After P1B-06 connects approved audit and throttling under G-06, exercise allowed reads, unauthorized attempts, dependency and audit failure, verified-email recovery, reset quota boundaries and attempted reuse. Use only approved targets and test mailbox.
- **Expected evidence** — Protected records show actor, action, resource, timestamp, allowed field classification and outcome for permitted, denied and failed actions where required. No token, credential or unnecessary coordinates appear. Reset quotas and negative outcomes are attributable. An unavailable audit dependency keeps affected paths closed. Both stages are required for final P1A-05/P1B-03 acceptance.
- **Status** — Not Executed.

### TC-P1-043 — Committed receipt and outage negatives

- **Preconditions** — G-04-approved receipt/error contract and G-09 isolated fixture environment, with instrumented persistence and local-store fixtures.
- **Cases** — Compare a valid committed receipt with a generic or malformed 2xx, missing/mismatched IDs, absent or invalid server timestamp, missing committed state or replay evidence, backend failure with durable local write, backend failure with local write failure, and a lost response after possible commit.
- **Expected evidence** — Only a validated receipt with matching committed identity and server metadata allows backend received, with independent committed-row proof and subsequent authorized status readback. Durable local write/readback supports a separate locally saved and pending retry state. Failed local persistence during backend failure shows not delivered without a saved or server-acknowledged claim. A possible commit after response loss remains unconfirmed until same-key reconciliation. Capture sanitized UI/API evidence and database or fixture state.
- **Status** — Not Executed.

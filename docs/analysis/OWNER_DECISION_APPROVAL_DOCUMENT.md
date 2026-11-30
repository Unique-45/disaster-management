# Owner Decision Approval Document — ResQ-Safe 360

**Prepared:** 30 November 2026. **Status of every decision below: PENDING.** This document requests decisions; it grants no authority to modify code, contracts, schema, branches or deployment. The proposed master SRS itself remains unapproved. No test, build, migration, device exercise or deployment was performed for this document.

## Reading and evidence basis

The complete contents of the eight requested documents were inspected: `docs/project-overview/SRS.md`, the SRS-to-code gap analysis, critical blockers, phase backlog, Phase 1 readiness review and checklist in `docs/analysis/`, plus `docs/DOCUMENTATION_CORRECTION_REPORT.md` and `docs/DOCUMENTATION_INVENTORY.md`. The SRS has 195 requirement statements and OD-01–18 all marked open. This document retains the SRS §22 wording exactly for the seven requested decision entries. **The SRS has no separate OD “title” field:** the headings below reproduce its full **“Decision and reason approval is required”** cell as the original decision title/definition. Its adjacent **“Recommended option, risks”** cell is also quoted verbatim. The more detailed options here are proposals, not SRS approvals.

Source observations were checked directly against read-only branch snapshots, not inferred from reports alone. The aliases below expand to the full branch-qualified source path; all paths and line references are from the indicated commit. These separate refs do not prove an integrated or running system.

| Alias | Branch-qualified prefix | Commit |
|---|---|---|
| `B:` | `origin/feature/backend:backend/` | `809cb67467e4c52a555cd888ecec0dd77cad986e` |
| `M:` | `origin/feature/mobile-app:mobile-app/` | `edf3d49e24a1fe811ded6373ab8e1870dc9e4c4a` |
| `D:` | `origin/feature/dashboard:dashboard/` | `46d7cb7c8550cd2658a778771cc6086b2782e6a1` |
| `R:` | `origin/feature/routing-rl:routing/` | `188463866b4bea77da2e218d10a19df2a4c3e451` |

An owner decision is effective only when the selected option, required missing particulars, approver/delegation, date, rationale, affected requirement IDs and residual risk are recorded. A “recommended” option below remains **PENDING** until then. An approval of a policy does not substitute for later schema-diff, test, release or deployment approval.

## Group A — Required before Phase 1 policy-dependent implementation

### OD-01 — MVP release scope and claims; determines what users may rely on.

- **Original SRS decision text:** “MVP release scope and claims; determines what users may rely on.”
- **Original SRS recommendation/risk:** “Connected reporting/authority workflow first; clearly disable incomplete offline/AI/reward claims. Risk: delayed full feature set versus unsafe overclaim.”
- **Original SRS affected requirements/phases and register status:** “FR-CIT/RES/ADM/SOS, NFR-SAFE; 1–2, 8” — **Open**.
- **Why now / source situation:** Phase 1 foundations depend on which users and claims they support. SRS §2.2.1 proposes an authenticated connected release, but no owner approval exists. Current `feature/documentation` HEAD contains no application source; `D:src/lib/api.ts:165–183,477–510` can show mock incidents and a simulated session, `M:lib/services/bluetooth_gateway.dart:81–145` simulates peer success, `M:lib/data/local/local_report_store.dart:39–105` cannot substantiate durable offline claims, and `R:graph.py:50–113` is synthetic. Source findings do not establish an integrated MVP.

| Option | Advantages | Disadvantages and risks |
|---|---|---|
| **A — Connected reporting/authority first; explicitly disable or label unverified features.** | Gives Phase 1/2 a bounded identity, location, receipt, status and authority target; keeps later capabilities represented in the SRS. | Delays full feature set; even connected scope remains unsafe until CB-01–03 and Phase 2 tests pass. Disabled screens/claims need explicit product review. |
| **B — Demonstration-only scope until all modules mature.** | Avoids asking users to rely on an unverified emergency service; permits isolated research and UI demonstration. | No usable emergency MVP; may not meet project timing or stakeholder expectations. All demo content must be unmistakably non-operational. |

**Recommendation and technical reason:** Choose **A**, conditional on Phase 1–2 safety gates and explicit “unavailable/demo” treatment for offline, Bluetooth, routing, official alerts, AI and rewards. A narrow contract and test surface is safer to integrate and easier to verify; it is not a release approval.

**Components and interface implications:** Flutter citizen flows and dashboard must expose only approved connected actions; Express report/auth/status interfaces and Prisma records form the central boundary. Route, assistance, gateway and AI APIs remain catalogued but not advertised as working. No new schema or API shape is approved merely by choosing scope. **Security/privacy/safety:** no emergency reliance on a mock, synthetic route, undurable queue or fabricated location; authorization and truthful receipt remain mandatory. **Related requirements:** SRS §2.2.1; FR-CIT/RES/ADM/SOS, FR-LOC-01–04, FR-INTG-01–04, NFR-SAFE-01–03. **Phase 1 tasks unlocked:** P1-00/01/12/14 planning and scoped client labeling, after their own dependent decisions. **If postponed:** the implementation target and “live” claims remain ambiguous; only read-only analysis, fixtures and design should proceed.

**Exact owner approval statement (complete all brackets before signature):** “I approve OD-01 Option [A/B/modified option with attached scope] for a [connected first release / demonstration only] target. Included capabilities: [list]. Disabled or clearly labeled capabilities: [list]. This approval does not authorize an emergency release or mark any test passed. Approver/delegation: [name]; date: [date]; rationale and accepted residual risk: [text].” **Owner decision: PENDING.**

### OD-02 — Credential proof, account recovery, roles/jurisdiction and responder client; high-impact access decision.

- **Original SRS decision text:** “Credential proof, account recovery, roles/jurisdiction and responder client; high-impact access decision.”
- **Original SRS recommendation/risk:** “Replace user-ID-only token issuance with verified identity; server-side least privilege. Risk: account exclusion, compromised identity or overbroad access.”
- **Original SRS affected requirements/phases and register status:** “FR-CIT-01, FR-ADM-08, NFR-SEC-01/05/07; 1–2” — **Open**.
- **Why now / source situation:** `B:src/validators/auth.validator.ts:3–6` accepts only `userId`; `B:src/controllers/auth.controller.ts:26–44` signs a role token after an active-user lookup, with no credential proof. `B:src/middleware/authenticate.ts:38–39,69–91` trusts token role without current grant/revocation lookup. `B:prisma/schema.prisma:113–127` has no credential/session model. `D:src/lib/api.ts:477–510` uses fixed known IDs and a simulated session. `B:src/services/incident.service.ts:392–419` exposes report description/location/photo reference in optional-auth reads. Existing role checks are useful but not sufficient for production access.

| Option | Advantages | Disadvantages and risks |
|---|---|---|
| **A — Approved external identity provider with server-validated proof plus project role/resource/jurisdiction grants.** | Offloads credential verification/recovery to a specialized system; backend retains least-privilege authorization and revocation checks. | Provider, procurement, availability, integration and account-exclusion policy are unknown; provider login alone does not solve resource/jurisdiction access. |
| **B — First-party credential/recovery service in the existing backend, with the same server-side grants.** | More deployment control and fewer external identity dependencies. | More credential, recovery, abuse and breach-response obligations; requires carefully reviewed schema and operations. |

**Responder-client subdecision within OD-02:** Use the existing authority dashboard for scoped responder access in the connected first release (less new client code, but field/mobile usability and jurisdiction controls must be tested), **or** commission a separate responder application (better tailored field workflow, but no such implementation was found and it increases Phase 1/2 scope). The recommended starting option is the dashboard **only if** approved responder tasks, connectivity and device needs fit it; otherwise defer responder-client enablement until the owner chooses a client. This choice cannot be inferred from the existing dashboard screens.

**Recommendation and technical reason:** Approve the **security outcome** now—verified proof before token issue, revocable/current session, server-side role/resource/jurisdiction enforcement—and prefer **A if an approved provider is available**. The provider choice, supported citizen/responder access method, recovery proof, role matrix and responder client cannot be guessed. If A is unavailable, B requires a separately reviewed credential design; the existing user-ID endpoint is not an acceptable operational option.

**Components and interface implications:** Express auth controller, middleware, token utility and protected routes; Prisma User and possible session/grant records subject to OD-16; Flutter session acquisition/storage and dashboard login/storage; responder dashboard versus separate client. API login/recovery, `/auth/me`, error and revoked-token semantics must be set under OD-15. **Security/privacy/safety:** guessed ID, stale role or cross-jurisdiction access could expose location and affect assignment; plan account recovery without unsafe bypass. **Related requirements:** FR-CIT-01, FR-ADM-01/08, FR-RES-01/08, NFR-SEC-01/04/05/07, NFR-PRIV-04, NFR-AUD-01. **Phase 1 tasks unlocked:** P1-02/07/08/13/14 once the concrete role matrix and identity mechanism are recorded. **If postponed:** no policy-dependent auth, protected dashboard or sensitive-data integration should proceed.

**Exact owner approval statement:** “I approve OD-02 identity approach [A/B/modified], with approved proof/provider [identify], account recovery method [identify], responder client [dashboard/separate/deferred], and attached role/resource/jurisdiction allow-deny matrix [reference]. Tokens shall not be issued from user ID alone; current grant/revocation behavior is [specify]. Approver/delegation: [name]; date: [date]; rationale and residual risk: [text].” **Owner decision: PENDING.**

### OD-03 — Missing-location acceptance, provenance/accuracy and dispatch eligibility; life-safety and schema impact.

- **Original SRS decision text:** “Missing-location acceptance, provenance/accuracy and dispatch eligibility; life-safety and schema impact.”
- **Original SRS recommendation/risk:** “Explicit unavailable state, no substitute coordinate; human location confirmation before location-dependent dispatch. Risk: unusable reports or false map point.”
- **Original SRS affected requirements/phases and register status:** “FR-LOC-01–04, FR-SOS-06, FR-ROUTE-01–08; 1–4” — **Open**.
- **Why now / source situation:** `M:lib/data/remote/remote_emergency_repository.dart:157–168` sends `28.6139,77.2090` when location is null; readback at `:281–306,361–381` can substitute `0,0`/inferred provenance. `B:src/validators/incident.validator.ts:16–21` requires both coordinates and `B:prisma/schema.prisma:137–138` stores non-null floats. `B:src/services/rescueAssignment.service.ts:80–145` does not check location quality before assignment. A location contract is needed before DTO/schema or dispatch-dependent code.

| Option | Advantages | Disadvantages and risks |
|---|---|---|
| **A — Accept permitted reports with explicit unavailable/unknown location and prohibit location-dependent dispatch until authorized confirmation.** | Avoids fabricated positions while retaining distress reports from users without GPS; preserves provenance for review. | Requires nullable/explicit state contract, schema migration and operator workflow; false or missing map positions must be handled visibly. |
| **B — Reject every report without a current GPS fix.** | Simpler immediate geospatial validation and no uncertain map point. | May exclude the users most affected by network/device failure; conflicts with SRS conditional no-current-GPS workflow unless owner revises scope. Does not solve stale/false fixes. |

**Recommendation and technical reason:** Choose **A**, with atomic “both coordinates or neither” validation, source/capture time/accuracy retained only when evidenced, and human confirmation before any location-dependent dispatch/routing. Define which reports can be accepted without location and which operations are blocked. **Unknown:** accuracy thresholds, manual entry eligibility, confirmation actor, historical-data volume and exact physical schema; do not infer fabricated records from coordinate equality alone.

**Components and interface implications:** Flutter location service, emergency repository, SOS/readback/maps; Express report validator/service, assignment gate and route input; Prisma IncidentReport and migration; dashboard unmappable-state display. OD-15 governs DTO/receipt compatibility; OD-16 governs schema/backfill. **Security/privacy/safety:** precise location collection/disclosure requires OD-14; false coordinates can misdirect responders. **Related requirements:** FR-CIT-05/06, FR-LOC-01–04, FR-SOS-06, FR-ROUTE-03/05, NFR-LOC-01, NFR-DATA-02, NFR-SAFE-01–03. **Phase 1 tasks unlocked:** P1-03/05/10 design, then implementation only after OD-15/16 where applicable. **If postponed:** no location DTO/schema change and no claim of safe reporting or dispatch; existing fallback remains a known blocker.

**Exact owner approval statement:** “I approve OD-03 Option [A/B/modified] for reports without current GPS. Accepted location states and required provenance/accuracy: [specify]. Location-dependent map/assignment/dispatch/routing eligibility and confirming actor: [specify]. Historical uncertain records shall [review policy]; no default coordinates shall be inserted. Approver/delegation: [name]; date: [date]; rationale and residual risk: [text].” **Owner decision: PENDING.**

### OD-14 — Consent, child/vulnerable-person authority, retention/deletion, evidence access, incident response and compensation authority; legal/privacy impact.

- **Original SRS decision text:** “Consent, child/vulnerable-person authority, retention/deletion, evidence access, incident response and compensation authority; legal/privacy impact.”
- **Original SRS recommendation/risk:** “Purpose-bound least privilege and explicit authority decisions before sensitive feature launch. Risk: disclosure or false benefit claim.”
- **Original SRS affected requirements/phases and register status:** “NFR-PRIV/SEC, FR-MP/COMP/REC; 1–8” — **Open**.
- **Scope of this request:** **Only the Phase 1 location-related portion**: purpose/notice and permission for location collection, field-level disclosure of report coordinates and source/accuracy/time, authorized access and audit, retention/deletion baseline, and treatment of unknown/historical location. Child/missing-person, compensation, broader evidence and incident-response decisions remain open under full OD-14; this proposal cannot approve them.
- **Why now / source situation:** `M:lib/services/location_service.dart` requests device location permission, but policy and complete provenance/readback are unresolved. `B:src/routes/incidents.routes.ts` uses optional authentication for report list/detail; `B:src/services/incident.service.ts:392–419` still includes coordinates, description and photoReference for unauthenticated callers. `D:src/lib/api.ts:148–162` displays received coordinates. `B:prisma/schema.prisma:130–155` retains precise coordinates without an approved location retention/access policy.

| Option | Advantages | Disadvantages and risks |
|---|---|---|
| **A — Purpose-bound location collection; deny detailed location by default except to owner/authorized jurisdiction, with a separately approved coarse public projection if needed.** | Limits precise-location disclosure and supports traceable emergency use; clear permission and audit boundary. | More policy, field-filtering and retention work; coarse public view requires geographic/privacy review. |
| **B — Publish a coarse, separately reviewed location projection for eligible incidents by default.** | Supports community situational awareness while hiding exact coordinates from general users. | Small-area or sparse-event data can still identify people; needs an approved precision, eligibility, consent and retention rule before use. |

**Recommendation and technical reason:** Choose **A** for Phase 1. Server-side field/resource/jurisdiction controls must govern data returned to Flutter/dashboard; client-side hiding cannot protect an API response. **Unknown:** lawful basis, consent/notice text, exact public precision, authorized roles, retention period, deletion/legal-hold policy and audit-retention period. These must be supplied by the owner or qualified delegate before the policy is implemented.

**Components and interface implications:** mobile permission/notice and unavailable state; backend read projections and access audit; Prisma retention/deletion handling; dashboard map scope; OD-03/15/16 coordinates and DTO migration. **Security/privacy/safety:** overbroad access exposes precise disaster locations, while underbroad authorized access can delay response; specify emergency override and audit if allowed. **Related requirements:** NFR-PRIV-01/03/04, NFR-SEC-01/04, NFR-AUD-01/02, FR-LOC-01–04, FR-ADM-01/03. **Phase 1 tasks unlocked:** P1-02/03/08/13; full OD-14 remains pending. **If postponed:** protected report/location reads and privacy-dependent client/map implementation cannot be accepted for a usable scope.

**Exact owner approval statement:** “I approve **only the Phase 1 location portion** of OD-14: location collection purpose/notice [specify], permitted precise-location readers and jurisdictions [attach matrix], public/coarse view [specify or none], retention/deletion and emergency override/audit rules [specify]. All other OD-14 topics remain PENDING. Approver/delegation: [name]; date: [date]; rationale and residual risk: [text].” **Owner decision: PENDING.**

### OD-15 — API ownership, version/aliases, roles/status enums and mismatch correction; cross-client compatibility.

- **Original SRS decision text:** “API ownership, version/aliases, roles/status enums and mismatch correction; cross-client compatibility.”
- **Original SRS recommendation/risk:** “Contract-first additive change and consumer tests; remove/replace aliases only after migration. Risk: client breakage or privilege drift.”
- **Original SRS affected requirements/phases and register status:** “FR-API-01–03, FR-INTG-01–04; 1–8” — **Open**.
- **Why now / source situation:** The backend has registered `/api/reports`, `/api/incidents` and `/api/emergencies` aliases in `B:src/routes/incidents.routes.ts`; the same endpoint is not a stable *approved* contract. `M:lib/data/remote/remote_route_repository.dart:22–51` sends `origin` and parses `route`/`distance`/`duration`, while `B:src/validators/routing.validator.ts:12–17` requires `start` and `B:src/integrations/routing/httpRoutingClient.ts:67–90` returns `coordinates`/`distanceMeters`/`estimatedDurationSeconds`. `M:lib/data/remote/remote_assistance_repository.dart:37–47` sends `offerType`/extras while `B:src/validators/assistance.validator.ts:4–15` strictly requires `assistanceType`. `D:src/lib/api.ts:129–139` sends `type`/`severity`, while `B:src/validators/incident.validator.ts:48–56` accepts `incidentType` and no severity filter. Dashboard role values include `VOLUNTEER`/`DISPATCHER` beyond backend enum (`D:src/types/index.ts:44–50`; `B:prisma/schema.prisma:10–16`).

| Option | Advantages | Disadvantages and risks |
|---|---|---|
| **A — Named contract owner, additive/versioned DTOs and aliases with a reviewed deprecation window and consumer tests.** | Allows safe migration of mobile/dashboard/routing and explicit status/receipt/auth semantics; protects existing clients. | Temporary dual contracts increase maintenance and test burden; exact version and deprecation policy must be decided. |
| **B — Replace current fields/routes in one breaking cutover.** | Simpler final API surface if every consumer can change at once. | Separate branch consumers and offline retries may fail; potential status/privilege drift and silent mock fallback. Requires a fully controlled rollout not evidenced here. |

**Recommendation and technical reason:** Choose **A**. Define one owner for each producing/consuming contract, inventory all active consumers, publish typed request/response/error/authorization/status/time/idempotency rules and test producer–consumer fixtures. Keep old aliases only for a stated compatibility period; do not silently treat the backend’s current DTO as the approved target. **Unknown:** deployed client versions, active gateway/relay users, version number, alias lifetime and final role/status mapping.

**Components and interface implications:** Flutter `ApiClient` and remote repositories, Next.js API adapter, Express controllers/validators/services, FastAPI routing boundary, batch sync; Prisma enum/location constraints under OD-16. Identity and location decisions OD-02/03/14 precede their contract freeze. **Security/privacy/safety:** an enum or response mismatch can grant wrong privileges or turn an unavailable route/receipt into success. **Related requirements:** FR-API-01–03, FR-INTG-01–04, FR-COM-05, NFR-INTEROP-01/02, NFR-SAFE-01–03. **Phase 1 tasks unlocked:** P1-04/09/11/14; route/assistance functional corrections remain gated in their phases unless OD-01 includes them. **If postponed:** cross-client integration and Phase 1 contract acceptance cannot be trusted.

**Exact owner approval statement:** “I approve OD-15 Option [A/B/modified] with contract owner(s) [names/roles], version/alias and deprecation rule [reference], role/status/error/receipt mapping [reference], affected consumer inventory [reference] and compatibility test gate [reference]. This does not approve a specific API change absent a reviewed DTO and rollout plan. Approver/delegation: [name]; date: [date]; rationale and residual risk: [text].” **Owner decision: PENDING.**

## Group B — Required before specific technical changes

### OD-16 — Physical schema, indexes, migration/backfill/rollback and historical location review; data integrity.

- **Original SRS decision text:** “Physical schema, indexes, migration/backfill/rollback and historical location review; data integrity.”
- **Original SRS recommendation/risk:** “Additive rehearsal with synthetic data and audited historical review. Risk: data loss or wrong location relabel.”
- **Original SRS affected requirements/phases and register status:** “FR-API-03, FR-LOC-04, all new entities; 1–8” — **Open**.
- **Why before a schema/migration change / source situation:** `B:prisma/schema.prisma:113–155` has a `User` with role/active state but no credential/session grant model, and an `IncidentReport` with required `latitude`/`longitude`; `B:prisma/migrations/0_init/migration.sql` is an initial migration file, not proof it was applied. Identity and no-location designs may require physical changes. A schema edit changes storage and cross-client behavior and can damage or misclassify historical incidents without a tested deployment/backfill/rollback sequence. The live database size, data quality, migration history and backup state were not verified.

| Option | Advantages | Disadvantages and risks |
|---|---|---|
| **A — Additive, staged schema change with explicit backfill review, compatibility window and rollback rehearsal.** | Preserves data and allows old/new clients to coexist while validated; location history remains reviewable. | More migration stages and temporary nullable/dual fields; needs a real deployment sequence and synthetic rehearsal. |
| **B — Introduce parallel versioned tables and migrate through a controlled dual-read/cutover.** | Isolates old records and can keep the original table intact during review and rollback. | More application complexity, possible divergent dual writes and longer reconciliation; still requires an exact migration/backfill/rollback approval. |

**Recommendation and technical reason:** Choose **A as the migration policy**, but do not treat this document as approval of an unknown SQL/Prisma diff. Before each actual schema/migration edit, the owner must review the exact fields, nullability, constraints/indexes, migration SQL, existing-data handling, deployment order, rollback and restore evidence. No coordinate-equality bulk correction. **Unknown:** applied migrations, existing rows, duplicate values, current backups, target identity provider requirements and exact location model.

**Components and interface implications:** Prisma models/migrations and MySQL, backend validators/services, mobile submission/readback, dashboard map/filter, possible authentication session/grant data, versioned API under OD-15. **Security/privacy/safety:** wrong nullability/backfill may fabricate location, hide records or weaken access; staged rollout and backup matter. **Related requirements:** FR-API-03, FR-LOC-01–04, FR-CIT-01, NFR-DATA-02, NFR-SEC-05, NFR-INTEROP-02. **Phase 1 tasks unlocked:** P1-05 migration proposal, and P1-10 physical change **only after** exact change-specific approval. **If postponed:** design and fixtures can proceed, but no Prisma schema/migration edit or backfill is authorized.

**Exact owner approval statement:** “I approve OD-16 Option [A/B/modified] as the schema-change policy. For the specific proposed change, I also approve reviewed schema/migration package [exact commit/diff and migration identifier], data assessment [reference], backfill [reference], deployment order [reference], backup/restore and rollback plan [reference]. This approval excludes destructive migration unless separately and explicitly stated. Approver/delegation: [name]; date: [date]; rationale and residual risk: [text].” **Owner decision: PENDING; specific migration approval: PENDING.**

## Group C — Required before relevant security/operational thresholds

### OD-17 — Performance, availability, concurrency, backup/recovery and deployment topology/owner; operational commitments.

- **Original SRS decision text:** “Performance, availability, concurrency, backup/recovery and deployment topology/owner; operational commitments.”
- **Original SRS recommendation/risk:** “Approve measured targets after workload and restore tests. Risk: unrealistic promises or unrecoverable service.”
- **Original SRS affected requirements/phases and register status:** “NFR-PERF/AVAIL/OBSERV, Phase 8” — **Open**.
- **Scope of this request:** Only Phase 1 policy for **abuse-control thresholds and privacy-safe telemetry**. The original OD-17 text does not explicitly name rate limiting; that Phase 1 need comes from SRS NFR-SEC-07, NFR-OBSERV-01, §13 and the Phase 1 readiness/checklist. This subset cannot approve full availability, RTO/RPO, backup/recovery, production topology or release commitments, which remain pending for Phase 8.
- **Why now / source situation:** `B:src/app.ts` has JSON parsing and `B:src/middleware/requestId.ts:4–8` sets a request ID, accepting a trimmed client-provided header. The inspected backend has no application rate-limit middleware or central telemetry/metric implementation; `B:src/services/incident.service.ts` records some history, which is not end-to-end operational monitoring. Exact deployment workload, legitimate SOS burst behavior, monitoring operator and retention are unknown.

| Option | Advantages | Disadvantages and risks |
|---|---|---|
| **A — SOS-aware abuse policy with bounded, separately tested limits and privacy-safe correlation/metrics.** | Protects services while preserving visible emergency failure and operational diagnosis; avoids logging sensitive payloads. | Requires threat/workload assumptions, tuning, storage/alert retention and an on-call response owner. Poor tuning can still reject legitimate traffic. |
| **B — Coarse ingress-level limits with minimal privacy-safe service metrics.** | Faster to operate with fewer application changes and less telemetry storage. | Less per-workflow visibility and control; a shared limit can still reject a legitimate SOS burst unless an approved emergency exception exists. |

**Recommendation and technical reason:** Choose **A**. Define distinct limits and response semantics for authentication, reads, report/SOS submissions and administrative actions, including safe failure and user-visible retry guidance; correlate attempts without recording secrets, precise coordinates or attachment payloads. **Unknown:** numeric thresholds, keying dimensions, alert severity, telemetry retention, hosting/tooling and accountable operator. Set numbers only after owner-approved workload assumptions and measurements; this document does not invent them.

**Components and interface implications:** Express middleware/error response, request-ID validation, auth/report endpoints and structured logs/metrics; mobile/dashboard interpretation of 429/503 and retry state; data store/telemetry retention and deployment configuration later. No new API contract or deployment target is approved here. **Security/privacy/safety:** abuse controls must not silently suppress SOS or disclose location in logs; telemetry failure must not become false submission success. **Related requirements:** NFR-SEC-07, NFR-OBSERV-01, NFR-PERF-01, NFR-AVAIL-01/02 (later), NFR-SAFE-01/02. **Phase 1 tasks unlocked:** P1-06/13 threshold-specific work; full operational targets and Phase 8 release remain pending. **If postponed:** generic code/design can proceed, but quantitative limits, retention/alerting configuration and acceptance claims must wait.

**Exact owner approval statement:** “I approve **only the Phase 1 abuse-control and telemetry portion** of OD-17: protected endpoint classes [list], SOS-aware limit/failure policy and thresholds [attach], correlation-ID handling [specify], prohibited log fields [list], telemetry retention/alert owner [specify]. Availability, RTO/RPO, backup/recovery and deployment topology remain PENDING. Approver/delegation: [name]; date: [date]; rationale and residual risk: [text].” **Owner decision: PENDING.**

## Project-owner approval matrix

| Decision ID | Exact SRS decision title/definition | Approval urgency | Recommended option | Project owner decision | Approval status | Dependencies | Implementation impact |
|---|---|---|---|---|---|---|---|
| OD-01 | MVP release scope and claims; determines what users may rely on. | **A: before Phase 1 scope-dependent implementation** | Connected first, incomplete features disabled/labeled | PENDING | PENDING | SRS baseline/scope; CB-01–03 | Defines Phase 1/2 target and permissible UI claims. |
| OD-02 | Credential proof, account recovery, roles/jurisdiction and responder client; high-impact access decision. | **A: before auth/access implementation** | Verified proof and least privilege; prefer approved provider if available | PENDING | PENDING | OD-01/14/15; CB-02 | Auth, sessions, role/resource/jurisdiction and clients. |
| OD-03 | Missing-location acceptance, provenance/accuracy and dispatch eligibility; life-safety and schema impact. | **A: before location contract implementation** | Explicit unavailable state and human dispatch gate | PENDING | PENDING | OD-14/15/16; CB-01 | Mobile/API/Prisma/map/assignment location handling. |
| OD-14 (Phase 1 location subset) | Consent, child/vulnerable-person authority, retention/deletion, evidence access, incident response and compensation authority; legal/privacy impact. | **A: before Phase 1 location collection/disclosure policy** | Purpose-bound, restricted precise-location access | PENDING | PENDING | OD-02/03/15; CB-02 | Field access, notice, retention, audit and map privacy. Full OD-14 remains open. |
| OD-15 | API ownership, version/aliases, roles/status enums and mismatch correction; cross-client compatibility. | **A: before shared contract implementation** | Owned additive/versioned contract with consumer tests | PENDING | PENDING | OD-01/02/03/14; CB-03 | DTOs, aliases, errors, roles, receipts and rollout. |
| OD-16 | Physical schema, indexes, migration/backfill/rollback and historical location review; data integrity. | **B: before each schema/migration change** | Additive staged migration plus exact-diff approval | PENDING | PENDING | OD-02/03/14/15; CB-01/08 | Prisma/MySQL change plan, data preservation and rollback. |
| OD-17 (Phase 1 abuse/telemetry subset) | Performance, availability, concurrency, backup/recovery and deployment topology/owner; operational commitments. | **C: before setting Phase 1 thresholds/retention/alerts** | SOS-aware limits and privacy-safe telemetry | PENDING | PENDING | OD-01/02/14/15; NFR-SEC-07/OBSERV-01 | Middleware, client error handling and operational signals. Full OD-17 remains open. |

**Matrix interpretation:** “A/B/C” denotes urgency group, not an approved option. `PENDING` in both owner-decision and status columns is intentional. Even if a subset of OD-14 or OD-17 is later approved, the remaining original OD stays open. The project owner may choose, modify or reject any proposal.

## Unknown information requiring owner or delegated specialist input

1. Approved SRS baseline and exact MVP features/claims, supported citizen/responder clients and whether anonymous emergency submission is allowed.
2. Identity provider or first-party proof, account recovery/MFA, provisioning, current-role and revocation model, and complete role/resource/jurisdiction matrix.
3. Permitted no-location reports, source/accuracy thresholds, human confirmation and dispatch/map/routing eligibility; status of historical records and live database.
4. Location consent/notice, lawful purpose, field-level public/authority visibility, retention/deletion/legal hold, emergency override and audit retention.
5. Contract owner(s), supported client versions, exact DTO/enums/errors/receipt vocabulary, API version and alias/deprecation window; whether gateway/relay consumers exist beyond inspected refs.
6. Exact Prisma/migration diff, applied migration state, dataset size/quality, backup/restore readiness, backfill ordering and rollback demonstration.
7. Expected auth/report/SOS workload, abuse thresholds and 429/503 behavior, telemetry redaction/retention, alert thresholds and operational owner.

These are decision inputs, not reasons to infer approval. Read-only design and synthetic fixtures can continue; policy-dependent source changes wait for the matching recorded decision and separate branch authorization.

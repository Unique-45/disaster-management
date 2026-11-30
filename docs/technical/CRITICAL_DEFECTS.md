# Critical Defect Specifications

## 1. Purpose and evidence scope

This document records a source-evidenced safety defect specification for ResQ-Safe 360. It is a **defect specification, not a test report**. It does not claim runtime reproduction, an actual emergency dispatch, affected production records, or verified remediation. Findings below describe inspected source snapshots; recommendations and acceptance criteria are proposed work, not completed changes.

| Component | Inspected source revision |
|---|---|
| Mobile | `origin/feature/mobile-app` — `edf3d49e24a1fe811ded6373ab8e1870dc9e4c4a` |
| Backend and database | `origin/feature/backend` — `809cb67467e4c52a555cd888ecec0dd77cad986e` |
| Dashboard | `origin/feature/dashboard` — `46d7cb7c8550cd2658a778771cc6086b2782e6a1` |
| Routing | `origin/feature/routing-rl` — `188463866b4bea77da2e218d10a19df2a4c3e451` |

These branch snapshots are inspected independently; source connections do not establish a deployed or integrated runtime. No database was queried. The actual population of any database and the presence of affected records are unknown.

## 2. Defect identification and severity

- **Defect ID:** `[Unassigned]`
- **Title:** Fabricated New Delhi coordinates submitted when an emergency report has no location
- **Proposed severity:** **Critical / safety-blocking**, subject to the project’s approved severity taxonomy and owner decision.
- **Implementation status:** **NOT IMPLEMENTED / NOT VERIFIED** — this document proposes requirements; it does not implement or verify a correction.

## 3. Safety impact

When a report has no location, the inspected online mobile repository submits `28.6139, 77.2090` as its latitude and longitude. The backend accepts these valid coordinates and stores them as the incident location. Dashboard and mobile consumers can display them as coordinates; the dashboard may label missing provenance as `GPS`; and the mobile map can use an incident’s coordinates as a route destination. Rescue-assignment details can return the stored coordinates.

The backend initially records the incident as `UNVERIFIED`, but this status does not prevent the inspected read paths from displaying or returning the coordinates. The assignment service’s verification condition controls an incident status transition, not whether an assignment is created. These are source-level findings, not evidence that an actual dispatch occurred.

The inspected source establishes a potentially unsafe location-data path; it does not establish that a rescue team acted on the incorrect location.

## 4. Source-derived defect scenario and report flows

### 4.1 Detailed emergency report

1. In the report form, leave location unavailable: the form displays “No location attached yet” and says submission without coordinates is allowed (`mobile-app/lib/features/report_emergency/report_emergency_screen.dart:228–236, 480–495`).
2. The controller leaves its location value null and creates an `EmergencyReport` with `location: _location` (`mobile-app/lib/features/report_emergency/report_emergency_controller.dart:127–152, 278–294`).
3. When the remote repository sends the report, it substitutes latitude `28.6139` and longitude `77.2090` (`mobile-app/lib/data/remote/remote_emergency_repository.dart:149–177`). It omits `locationSource` and `locationCapturedAt` because those fields are added only when the report location exists.
4. The request uses `/api/emergencies` (`mobile-app/lib/core/constants/api_paths.dart:5–10`; backend alias `backend/src/routes/incidents.routes.ts:24–29`).
5. The backend validates and stores the supplied coordinates as incident latitude and longitude (Sections 5.1–5.2 below).

### 4.2 Quick SOS and queued retry

Quick SOS also submits through `EmergencyRepository.createReport`. When no location is available, the quick SOS description says “Coordinates unavailable at submission time,” but its report still passes a null `location` to the repository (`mobile-app/lib/features/home/home_controller.dart:159–195`). The same repository fallback then sends the New Delhi coordinate pair.

Reports queued offline retain their local report data and are retried through `createReport`; on retry, the same null-location fallback applies (`mobile-app/lib/data/remote/remote_emergency_repository.dart:393–430`). Thus the affected flows include ordinary online submission, quick SOS, and later online synchronization of a report that still has no location.

## 5. Confirmed source findings

### 5.1 Mobile request and provenance

`RemoteEmergencyRepository._mapLocationSourceToBackend` maps GPS to `GPS`, manual entry to `USER_PIN`, and last-known to `LAST_KNOWN` (`mobile-app/lib/data/remote/remote_emergency_repository.dart:123–130`). In the request builder, however, null location is replaced by the fixed coordinates at lines 157–158. Location capture time and source are conditional at lines 163–170, so a missing location is sent as plausible coordinates with no corresponding source or capture time.

The mobile model includes nullable location plus accuracy, capture timestamp, source, and current/last-known state (`mobile-app/lib/models/location_snapshot.dart:31–55`). Accuracy and `isCurrent` are not included in this report request payload. The backend schema has no accuracy field. Current GPS versus last-known is represented on submission by the source value, but `isCurrent` itself is not transmitted.

On incident reads, the mobile repository creates `LocationSnapshot` values using the returned coordinates, the incident creation time, and a hard-coded `LocationSource.gps`; the list and details parsing paths do not preserve returned source/capture-time provenance in the snapshot (`mobile-app/lib/data/remote/remote_emergency_repository.dart:271–310, 349–385`). This is a separate provenance-loss issue that can make returned incident coordinates appear to be GPS data.

### 5.2 Backend validation, incident creation, and database fields

The backend incident validator requires numeric latitude and longitude within `[-90, 90]` and `[-180, 180]`. It accepts optional `locationCapturedAt` and optional `locationSource` (`backend/src/validators/incident.validator.ts:9–46`). The fallback pair is inside those ranges, so the validator has no safeguard against this value being used to represent an absent location.

`IncidentController.createReport` validates the request and passes it to the service (`backend/src/controllers/incident.controller.ts:14–37`). `IncidentService.createReport` stores the supplied latitude and longitude directly, stores optional source/time as null when absent, and creates the incident as `UNVERIFIED` (`backend/src/services/incident.service.ts:130–149`). The Prisma `IncidentReport` model requires `latitude` and `longitude`; `locationCapturedAt` and `locationSource` are nullable (`backend/prisma/schema.prisma:130–147`). The initial SQL migration has the same relevant nullability (`backend/prisma/migrations/0_init/migration.sql:20–29`).

Sanitized incident responses return latitude, longitude, capture time, and source (`backend/src/services/incident.service.ts:392–415`). The API therefore propagates the fallback coordinates as stored incident coordinates, with no source or capture timestamp to identify the absent-location case.

### 5.3 Dashboard and mobile consumers

| Consumer | Source evidence and interpretation |
|---|---|
| Dashboard incident API | List and detail parsing convert returned latitude/longitude to numbers and preserve source and capture time (`dashboard/src/lib/api.ts:141–163, 190–214`). |
| Dashboard map | In-range numeric coordinates other than `(0,0)` are mapped and passed to Leaflet markers; the New Delhi pair passes these checks (`dashboard/src/components/MapComponent.tsx:20–33, 101–103`). |
| Dashboard incident detail | Shows numeric coordinates and renders `GPS` when `locationSource` is absent; capture time displays `Unknown` if absent (`dashboard/src/components/IncidentDetailModal.tsx:299–319`). |
| Dashboard incident table | Displays numeric coordinate values if present (`dashboard/src/app/page.tsx:1548–1560`). |
| Mobile incident list/detail | Builds a location snapshot from API coordinates, sets source to GPS, and uses incident creation time for its captured time (`mobile-app/lib/data/remote/remote_emergency_repository.dart:271–310, 349–385`). |
| Mobile incident details | Displays the location snapshot’s coordinates, source, current/last-known label, and age (`mobile-app/lib/features/incident_details/incident_details_screen.dart:150–190`). |

### 5.4 Routing and rescue assignment

The mobile `MapController` selects the first incident whose location is non-null, without a verification-status check in that selection, then passes those coordinates as the route destination (`mobile-app/lib/features/map/map_controller.dart:57–90`). Consequently, a backend-returned fallback coordinate can be used as a route destination. The backend routing service forwards explicit start/destination coordinates to its routing client; it does not itself resolve incident IDs (`backend/src/services/routing.service.ts:48–108`).

No coordinate-based incident-prioritisation or automatic rescue-team recommendation was found in the inspected mobile, backend, or dashboard source. The dashboard provides manual team selection (`dashboard/src/components/IncidentDetailModal.tsx:432–499`). The backend assignment service loads an incident and creates an assignment; only the status transition is conditional on the incident being `VERIFIED` (`backend/src/services/rescueAssignment.service.ts:89–96, 111–145`). Assignment detail retrieval includes the incident latitude and longitude (`backend/src/services/rescueAssignment.service.ts:162–188`). This means the inspected workflow can return the fallback as assignment coordinates, and the verification condition alone does not prevent assignment creation.

## 6. Other occurrences and affected branches

Read-only searches of available local and remote refs found the exact null-location fallback expression in the mobile remote repository on `feature/mobile-app`, `origin/feature/mobile-app`, `origin/feature/dashboard`, and `backup-main-before-undo`. The `origin/feature/dashboard-integration` ref inspected earlier contained only a README and no Flutter source. No same remote-report fallback expression was found in the inspected backend or routing refs.

The same coordinate pair also occurs in other contexts, which must not be confused with the defect: `MockLocationService` returns it as simulated GPS (`mobile-app/lib/services/location_service.dart:250–260`); `MockEmergencyRepository` includes sample incidents at that point (`mobile-app/lib/mock/mock_emergency_repository.dart:66–92`); and seeds, route fixtures, or example payloads use it as sample data. Those are not evidence that every such coordinate is fabricated in an actual incident.

## 7. Historical-data considerations

It is possible that records submitted through the affected client path were stored with this coordinate pair and null source/time. **No database query was performed, and no affected historical record is confirmed.** The schema requires coordinates but permits null source and capture time. The backend also permits callers to omit those provenance fields.

The coordinate pair is a valid real-world location and appears in seed, mock, routing, and example data. Coordinate equality alone cannot establish fabrication. Null provenance plus the exact coordinate may identify candidates for review, but is not reliable proof. Do not automatically relabel, relocate, delete, or classify such records as fabricated. Treat provenance as unknown unless supported by independent evidence; preserve original values and audit any authorized correction. Operational use of a candidate location should require human review and independent confirmation under an approved procedure.

## 8. Proposed corrective requirements

The following are recommendations, not implemented or verified changes. Preserve the existing Flutter, Express, Prisma/MySQL, Next.js, and Python technology stack.

| Component | Proposed requirement |
|---|---|
| Mobile report and quick SOS | Never substitute plausible coordinates when location is absent. Preserve the absent state in online, quick SOS, offline-queue, and retry flows. Continue to distinguish GPS, last-known, and manually entered locations. |
| API/backend | Approve an explicit contract for unavailable location. Validate coordinate presence/provenance consistently; accept missing location only in a representation that cannot be mistaken for an actual point. Preserve source and capture time where supplied. |
| Database | Decide how unavailable coordinates and provenance are represented. Assess whether nullable coordinates and/or an explicit location state are required; do not select a schema or migration design in this specification. |
| Dashboard | Show unavailable/unknown provenance distinctly. Do not default missing source to GPS or create a map marker for unavailable coordinates. Make provenance visible wherever coordinates inform operational decisions. |
| Mobile read models and routing | Preserve missing coordinates and returned provenance on reads. Do not construct a GPS snapshot for unknown source. Exclude unavailable or policy-ineligible incident coordinates as route destinations. |
| Rescue assignment and operations | Surface location availability and provenance before assignment/dispatch. Enforce the approved rule for unverified, unknown, or unavailable locations consistently in UI and backend workflows. |
| Historical records | Establish an auditable review process for candidate records; do not infer fabrication from the coordinate pair alone or silently alter existing records. |

## 9. Acceptance criteria

These are proposed acceptance criteria; none has been executed.

1. A report with no location sends no fabricated latitude or longitude and carries the contract-approved unavailable-location representation.
2. The backend validates and stores unavailable location without assigning a plausible default coordinate.
3. Current GPS, last-known, and manually entered locations retain distinct provenance and capture timestamp through submission, persistence, and readback.
4. Location accuracy is either preserved end-to-end under an approved contract or explicitly out of scope; it is never implied when unavailable.
5. Dashboard list, detail, and map views represent unavailable or unknown-provenance location as such, do not show it as a real point, and do not label absent provenance GPS.
6. Mobile list and detail parsing preserves null coordinates and provenance; it does not substitute a default, `(0,0)`, GPS source, or report creation time as a location capture time.
7. Mobile route selection does not route to an incident with unavailable or policy-ineligible location, and the reason is visible to the user/operator.
8. Assignment creation, assignment details, and any dispatch workflow apply the approved location and verification policy and expose unknown provenance before operational use.
9. Direct submission and offline retry preserve missing location and do not introduce the fallback; retry/idempotency behavior remains consistent.
10. Historical records with uncertain provenance can be flagged and reviewed without automatic reclassification or coordinate changes; any correction is authorized and auditable.

## 10. Owner decisions and dependencies

The inspected mobile README assigns Member 1 to the citizen mobile application, Member 2 to backend/MySQL/API integration, Member 4 to routing, and Member 5 to dashboard/integration coordination (`origin/feature/mobile-app:mobile-app/README.md:13–22`). These source-listed roles are not confirmation of current ownership or approval authority.

Before implementation, confirm the current mobile, backend/API, database, dashboard, routing, rescue-operations, and release/safety owners. The backend/API and database owners must approve the contract and any migration plan; mobile and dashboard owners must approve client behavior and display semantics; routing and rescue-operations owners must approve route/assignment safeguards. The named approver for operational policy and historical-data remediation is not established in the inspected source.

Open decisions include whether a report can be accepted without coordinates, the exact representation of unavailable location, whether accuracy is persisted, how source/time are validated, what verification/provenance policy applies to routing and assignment, and how candidate historical records are reviewed. No exact API design, database migration, or approval is presumed here.

## 11. Recommended verification cases

The cases below are proposals, not execution records:

- Submit a detailed report online with no location; inspect request, stored representation, and response.
- Trigger quick SOS without location and confirm the same unavailable-location handling.
- Save a missing-location report offline and retry it online; confirm no fallback coordinate is introduced.
- Submit and read back current GPS, last-known, and manual coordinates; confirm source, timestamp, and agreed accuracy behavior.
- Check backend handling of valid, invalid, partial, and unavailable coordinate representations.
- Check dashboard incident list, detail, map, and source labels for unavailable and unknown-provenance records.
- Check mobile incident list/detail parsing for null coordinates and unknown source.
- Confirm mobile route selection cannot use an unavailable or policy-ineligible incident location.
- Confirm assignment creation, assignment detail, and dispatch UI enforce the approved location and verification safeguards.
- Review historical candidate records through an authorized, auditable process without automatic edits.

## 12. Related documentation

- [API documentation](API_DOCUMENTATION.md)
- [Database documentation](DATABASE_DOCUMENTATION.md)
- [Routing and Reinforcement Learning](ROUTING_RL.md)
- [Security documentation](SECURITY.md)
- [Offline reporting and Bluetooth](BLUETOOTH_OFFLINE.md)

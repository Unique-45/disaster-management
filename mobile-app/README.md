# Member 1 — Citizen Mobile Application
## Disaster Management System: Implementation README

> **Audience:** Member 1, the developer responsible for the citizen-facing mobile app  
> **Purpose:** A practical, beginner-friendly specification that can be followed by a human developer or supplied to an AI coding assistant.  
> **Proposed mobile framework:** Flutter (Dart)  
> **Status:** Initial implementation specification — shared API names and payloads must be confirmed by the whole team before production integration.

---

## 1. Read this first

You are responsible for the **citizen mobile application** in a five-member Disaster Management System project. The app must help a person report an emergency, receive relevant alerts, ask for or offer help, view routes and warnings, and continue to work when the internet is unavailable.

This is not a standalone app. It must integrate with:

- **Member 2:** Node.js + Express backend, MySQL database, Prisma, incident APIs and weather-data integration.
- **Member 3:** Bluetooth communication, offline message exchange, local message queue, relay/store-and-forward behaviour and synchronization support.
- **Member 4:** Python routing service, dynamic route recalculation, rescue allocation and later reinforcement-learning experiments.
- **Member 5:** Next.js government/rescue dashboard, integration coordination, testing and documentation.

The mobile app must be developed in a way that allows those modules to be built independently. Use clearly separated services, shared data models, mock data during early development, and agreed API contracts.

### The most important rule

**Do not wait for the backend or Bluetooth module to be completed before building the UI.** First create the app with mock data and interfaces. Then connect the real backend, local storage and Bluetooth implementations behind those interfaces.

### Important safety limitation

This is an academic/prototype system, not a replacement for official emergency services. Do not tell users that a report has reached authorities unless the app has received a meaningful acknowledgement. Clearly label unverified, stale, cached, or locally queued information. Do not present a suggested route as guaranteed safe.

---

## 2. Full project summary

### 2.1 Project goal

Build a disaster-response platform that helps citizens, nearby volunteers, rescue teams and authorities share time-sensitive information during floods, earthquakes, fires, severe weather and other emergencies.

Disasters can damage roads, power, mobile networks and internet connectivity. The platform therefore combines online services with offline-first mobile capabilities.

### 2.2 Main capabilities across the whole project

1. **Emergency reporting**
   - A citizen can report an incident such as a flood, fire, earthquake, building collapse, road blockage or another emergency.
   - The report may include a description, severity, optional photo, GPS coordinates and the time it was created.
   - The app must explain whether the report is saved only on the phone, queued for synchronization, received by the server, or acknowledged by the server.

2. **Nearby emergency communication**
   - Compatible nearby devices may exchange emergency messages through Bluetooth, even when internet access is unavailable.
   - A device may relay an unexpired message to another compatible device, according to Member 3's protocol.
   - Bluetooth communication must be treated as best-effort. It cannot guarantee delivery, range, background operation or compatibility with every phone.

3. **Offline-first operation**
   - Users can save a report locally without internet.
   - The app stores pending actions and synchronizes them when connectivity returns.
   - The UI displays the sync state and the last successful synchronization time.
   - Cached reports and alerts must show when they were last updated.

4. **Nearby assistance**
   - Users can view nearby incidents and, where appropriate, offer assistance.
   - An offer is not the same as confirmed help or a completed rescue.
   - The app must avoid implying that a volunteer has been vetted or is a trained rescuer unless the backend explicitly verifies that status.

5. **Location**
   - The app may capture the user's current location after permission is granted.
   - It may show a last-known location separately, with its timestamp and age.
   - Location sharing must be permission-based, visible to the user, and limited to what is necessary.
   - If GPS is unavailable or permission is denied, the user should still be able to submit a report manually, with an explicit “location unavailable/not provided” state.

6. **Maps and route information**
   - The app can display incident locations and routes returned by the routing service.
   - Road conditions may change. A route must show the time it was generated and warnings about unknown, unverified or stale road information.
   - The app should support recalculation when new road information arrives.
   - The mobile app displays route results; Member 4 owns the routing algorithm and safety constraints.

7. **Weather and official alerts**
   - Member 2 owns the weather integration and normalization of official source data, such as supported India Meteorological Department (IMD) feeds/APIs and other authorized official warning sources.
   - The app displays source, issue time, validity time and freshness state where available.
   - A weather warning indicates a possible hazard in an area; it is not proof that a particular road is blocked.
   - API access, credentials, usage terms and redistribution permissions must be checked by the responsible team member.

8. **Rescue coordination**
   - Rescue teams and authorities use the web dashboard built by Member 5.
   - The mobile app may show relevant incident status or help instructions returned by the backend.
   - Team assignments and authoritative incident-state changes belong to the backend/dashboard workflow, not to a locally invented mobile-only status.

9. **Reinforcement learning (RL)**
   - Member 4 develops the route/routing experiments, with Member 5 supporting simulation/testing as agreed.
   - RL is a later enhancement. The mobile app should call a stable route interface and must not contain the RL algorithm itself.
   - A conventional dynamic A* route can remain the fallback. Safety rules must be enforced separately from an RL reward score.

### 2.3 What Member 1 owns

**Member 1 owns:**
- Flutter application setup and navigation.
- Citizen-facing screens and UI state.
- Emergency report form and validation.
- Location permission flow and current/last-known location display.
- Local presentation of incidents, alerts, routes and help offers.
- API client integration with Member 2's backend.
- Local data/cache integration using the agreed local-storage implementation.
- Clear offline, pending, acknowledged, stale and error states.
- UI-level integration with Member 3's communication module through a documented interface.
- Basic mobile tests and setup documentation.

**Member 1 does not own:**
- The MySQL schema or backend business rules.
- Backend authentication/authorization implementation.
- The Bluetooth transport protocol implementation if Member 3 owns it.
- The actual routing algorithm or RL model.
- The government/rescue dashboard.
- Unapproved direct communication with a database.
- Claims that an incident is verified, a rescue is guaranteed, or a route is safe without authoritative data.

### 2.4 Definition of a successful first demo

The first integrated demo should demonstrate one complete workflow:

1. User A opens the app and creates a flood report.
2. If online, the app sends the report to the backend and shows the returned server acknowledgement.
3. If offline, the app saves it locally and shows **“Saved on this device — waiting to sync”**.
4. A nearby compatible device may receive an emergency alert through Member 3's Bluetooth module.
5. User B can view the alert and submit an assistance offer, if that feature is enabled.
6. The backend/dashboard can display the report once it reaches the server.
7. Member 4's route service can return a route or an explicit “no safe/available route found” response.
8. When the connection returns, queued actions synchronize without creating duplicate incidents.
9. The app displays timestamps and never presents old cached data as live data.

---

## 3. Technology choices and alternatives

### 3.1 Recommended starting stack

| Area | Recommended choice | Owner / notes |
|---|---|---|
| Mobile app | Flutter + Dart | Member 1 |
| Navigation | Flutter Navigator or a team-approved routing package | Choose one early; avoid unnecessary complexity |
| State management | Start with a simple, consistent pattern; Provider or Riverpod are reasonable options | Team must choose one; do not mix approaches casually |
| Network requests | A maintained HTTP client such as `dio` or `http` | Pick one and wrap it in a service |
| Local database | SQLite through a maintained Flutter package, or another agreed local database | Must support persistent offline records |
| Location | A maintained Flutter location/geolocation plugin | Handle permissions, denial and service-disabled cases |
| Maps | A supported map widget with a team-approved tile/data source | Confirm service terms and attribution |
| Image selection | A maintained image picker/camera package | Photo is optional; do not block reporting if photo fails |
| Bluetooth | Member 3 chooses and tests the actual package/platform approach | Confirm Android/iOS capabilities before locking architecture |
| Backend | Node.js + Express | Member 2 |
| Database | MySQL + Prisma | Member 2; mobile app does not connect directly |
| Routing/RL | Python service, likely HTTP API | Member 4 |
| Web dashboard | Next.js | Member 5 |

Package names and supported platform versions change. Before adding a package, check its current documentation, maintenance status, license, Android/iOS requirements and compatibility with the team's Flutter version. Do not blindly copy old package installation instructions from an AI response.

### 3.2 Is Flutter suitable?

Flutter is suitable for a cross-platform citizen app with location, forms, maps, offline persistence and backend APIs. The backend and dashboard do not need to be written in Flutter.

The main area of uncertainty is Bluetooth, especially background discovery, relaying and platform-specific restrictions. The team must test real devices early. If the required Bluetooth behaviour cannot be delivered reliably on the chosen platforms within the project timeline, agree on a documented demo fallback rather than claiming the feature works when it does not.

### 3.3 Avoid these architecture mistakes

- Do not connect Flutter directly to MySQL.
- Do not embed backend secrets, API keys or privileged credentials in the app.
- Do not implement routing/RL logic inside screen widgets.
- Do not put Bluetooth code directly in every screen.
- Do not assume the internet is available.
- Do not store all application state only in memory.
- Do not assume a successful HTTP request means an incident is verified or resolved.
- Do not use an unverified map tile service without checking its usage policy and attribution requirements.
- Do not claim background Bluetooth or automatic delivery works without device testing.

---

## 4. Repository and folder architecture

The whole team should use a shared repository. Suggested top-level structure:

```text
disaster-management/
├── README.md
├── .gitignore
├── docs/
│   ├── ARCHITECTURE.md
│   ├── API.md
│   ├── DATABASE_SCHEMA.md
│   ├── BLUETOOTH_PROTOCOL.md
│   ├── OFFLINE_SYNC.md
│   ├── ROUTING_CONTRACT.md
│   ├── STATUS_LIFECYCLE.md
│   ├── SECURITY_AND_PRIVACY.md
│   └── TESTING.md
├── mobile-app/                         # Member 1 owns this folder
│   ├── README.md
│   ├── pubspec.yaml
│   ├── analysis_options.yaml
│   ├── assets/
│   │   ├── images/
│   │   ├── icons/
│   │   └── sample_data/
│   ├── lib/
│   │   ├── main.dart
│   │   ├── app.dart
│   │   ├── core/
│   │   │   ├── config/
│   │   │   │   ├── app_config.dart
│   │   │   │   └── environment.dart
│   │   │   ├── constants/
│   │   │   │   ├── api_paths.dart
│   │   │   │   └── app_constants.dart
│   │   │   ├── errors/
│   │   │   │   ├── app_exception.dart
│   │   │   │   └── error_mapper.dart
│   │   │   ├── network/
│   │   │   │   ├── api_client.dart
│   │   │   │   ├── connectivity_service.dart
│   │   │   │   └── api_result.dart
│   │   │   ├── theme/
│   │   │   │   ├── app_theme.dart
│   │   │   │   └── app_colors.dart
│   │   │   ├── utils/
│   │   │   │   ├── date_time_utils.dart
│   │   │   │   ├── validators.dart
│   │   │   │   └── freshness_utils.dart
│   │   │   └── widgets/
│   │   │       ├── app_error_view.dart
│   │   │       ├── loading_view.dart
│   │   │       ├── offline_banner.dart
│   │   │       ├── freshness_badge.dart
│   │   │       └── status_badge.dart
│   │   ├── models/
│   │   │   ├── emergency.dart
│   │   │   ├── location_snapshot.dart
│   │   │   ├── weather_alert.dart
│   │   │   ├── road_report.dart
│   │   │   ├── route_result.dart
│   │   │   ├── assistance_offer.dart
│   │   │   ├── app_alert.dart
│   │   │   └── sync_state.dart
│   │   ├── data/
│   │   │   ├── repositories/
│   │   │   │   ├── emergency_repository.dart
│   │   │   │   ├── alert_repository.dart
│   │   │   │   ├── route_repository.dart
│   │   │   │   ├── assistance_repository.dart
│   │   │   │   └── location_repository.dart
│   │   │   ├── remote/
│   │   │   │   ├── emergency_api.dart
│   │   │   │   ├── alert_api.dart
│   │   │   │   ├── route_api.dart
│   │   │   │   └── assistance_api.dart
│   │   │   ├── local/
│   │   │   │   ├── local_database.dart
│   │   │   │   ├── emergency_dao.dart
│   │   │   │   ├── pending_action_dao.dart
│   │   │   │   └── cached_alert_dao.dart
│   │   │   └── mappers/
│   │   │       └── emergency_mapper.dart
│   │   ├── services/
│   │   │   ├── location_service.dart
│   │   │   ├── photo_service.dart
│   │   │   ├── sync_service.dart
│   │   │   ├── notification_service.dart
│   │   │   ├── bluetooth_gateway.dart
│   │   │   └── route_service.dart
│   │   ├── features/
│   │   │   ├── home/
│   │   │   │   ├── home_screen.dart
│   │   │   │   └── home_controller.dart
│   │   │   ├── report_emergency/
│   │   │   │   ├── report_emergency_screen.dart
│   │   │   │   ├── report_emergency_controller.dart
│   │   │   │   └── widgets/
│   │   │   ├── incident_details/
│   │   │   │   ├── incident_details_screen.dart
│   │   │   │   └── incident_details_controller.dart
│   │   │   ├── nearby_incidents/
│   │   │   │   ├── nearby_incidents_screen.dart
│   │   │   │   └── nearby_incidents_controller.dart
│   │   │   ├── map/
│   │   │   │   ├── map_screen.dart
│   │   │   │   └── map_controller.dart
│   │   │   ├── assistance/
│   │   │   │   ├── assistance_screen.dart
│   │   │   │   └── assistance_controller.dart
│   │   │   ├── alerts/
│   │   │   │   ├── alerts_screen.dart
│   │   │   │   └── alerts_controller.dart
│   │   │   ├── my_reports/
│   │   │   │   ├── my_reports_screen.dart
│   │   │   │   └── my_reports_controller.dart
│   │   │   └── settings/
│   │   │       └── settings_screen.dart
│   │   └── mock/
│   │       ├── mock_emergency_repository.dart
│   │       ├── mock_route_repository.dart
│   │       └── mock_alert_repository.dart
│   ├── test/
│   │   ├── models/
│   │   ├── repositories/
│   │   ├── services/
│   │   └── widgets/
│   └── integration_test/
│       └── app_workflow_test.dart
├── backend/                            # Member 2 owns this folder
├── communication/                      # Member 3 owns protocol/module
├── routing/                             # Member 4 owns routing service
├── reinforcement-learning/              # Member 4, with agreed support
├── dashboard/                           # Member 5 owns this folder
└── integration-tests/                   # Member 5 coordinates
```

This is a target structure, not a requirement to create every file on the first day. Start small and add files as features are implemented. Avoid empty files that imply functionality exists when it does not.

### 4.1 What the important mobile folders mean

- `core/`: app-wide configuration, themes, common widgets, network helpers and error handling.
- `models/`: typed representations of incidents, routes, alerts and other data.
- `data/remote/`: code that calls backend APIs.
- `data/local/`: local database access and persistent queues.
- `data/repositories/`: the layer that chooses between local data and remote data.
- `services/`: device capabilities such as GPS, photos, synchronization and the Bluetooth gateway.
- `features/`: user-facing screens and their state/controllers.
- `mock/`: predictable sample implementations for development before real services are ready.
- `test/`: unit and widget tests.
- `integration_test/`: tests that exercise a workflow across multiple screens/services.

### 4.2 Keep UI separate from business logic

A screen should not contain SQL statements, raw HTTP calls, Bluetooth protocol logic or routing algorithms. For example:

```text
ReportEmergencyScreen
        |
        v
ReportEmergencyController
        |
        v
EmergencyRepository
        |--------------------|
        v                    v
Remote API              Local Database
        |
        v
Node.js Backend
```

The repository hides the implementation details from the UI. This makes it easier to test with mock data and to replace one backend implementation without rewriting the screens.

---

## 5. Required mobile screens and behaviour

Keep the first version simple and accessible. The most important action—reporting an emergency—should be easy to find.

### 5.1 Home screen

Show:
- A clear **Report Emergency** action.
- Nearby incidents, if data is available.
- Active official/weather alerts.
- A connection indicator: Online, Offline or Connection uncertain.
- A pending-sync count.
- A shortcut to My Reports.
- A shortcut to the map.
- A short, visible reminder to contact official emergency services where appropriate.

Do not display invented “live” data. If using mock data, clearly mark it as demo/sample data in development builds.

### 5.2 Report Emergency screen

Fields:
- Emergency type: Flood, Fire, Earthquake, Building Collapse, Road Blockage, Severe Weather, Other.
- Severity: Low, Moderate, High, Critical, or the exact enum agreed by the team.
- Short description.
- Optional photo.
- Location: use current location if permission is granted; allow manual location selection or submission without coordinates when feasible.
- A location timestamp and accuracy indication if provided by the location service.
- Submit button.

Behaviour:
1. Validate required fields.
2. Explain why location permission is requested before or during the permission flow.
3. Do not require a photo.
4. Do not prevent a report merely because GPS is unavailable; clearly mark the location as unavailable or manually supplied.
5. Create a stable client-generated UUID/idempotency key before sending.
6. Persist the report locally before attempting network transmission.
7. If online, attempt submission.
8. If successful, store the server's incident ID and acknowledgement.
9. If offline or the request fails temporarily, retain the report and show “Waiting to sync”.
10. If a request times out, do not blindly create a second incident with a new ID. Retry using the same idempotency key, or reconcile with the backend.
11. Show the actual outcome in plain language.

Possible success states:
- **Saved on this device — waiting to sync**
- **Sent to server — awaiting review**
- **Received by server — not yet verified**
- **Submission failed — saved locally; retry available**

Do not use “Emergency resolved” just because the report was submitted.

### 5.3 My Reports screen

List reports created by the current device/user. For each report, display:
- Incident ID (or a short local ID before server acknowledgement).
- Emergency type and severity.
- Created time.
- Location status.
- Sync status.
- Verification status.
- Latest known incident status.
- Last update time.

Allow the user to open details and retry synchronization where safe. Avoid offering a destructive delete action for a critical queued report without a clear confirmation and explanation.

### 5.4 Incident Details screen

Display:
- Description and type.
- Severity.
- Location and location freshness.
- Report creation time.
- Source and verification status.
- Current server status and last update time.
- Nearby assistance offers, if returned by the backend.
- Related road reports or route information where available.
- A clear distinction between “help offered”, “help accepted/assigned” and “resolution confirmed”.

A user-generated report is not automatically verified. A volunteer's offer is not automatically a confirmed rescue.

### 5.5 Nearby Incidents screen

Display relevant incidents around the user if the location is available and the backend/local cache has data. Support:
- Loading state.
- Empty state.
- Offline cached state.
- Permission-denied state.
- Error and retry state.
- “Updated at” timestamp.
- Labels for unverified, stale and expired reports.

Do not expose sensitive personal information unnecessarily. Only display fields that are approved for citizen visibility.

### 5.6 Map screen

Show, where available:
- Current location, only with permission.
- Last-known location as a separate marker with timestamp/age.
- Incidents.
- Verified road closures and hazard reports.
- Route results.
- Weather warning areas, if supported by the map data.
- A legend that explains marker/status colours or icons.

The map must not imply every displayed road is open or safe. If the route response says road conditions are unknown or data is stale, display that limitation. Ensure map-provider attribution is visible when required.

### 5.7 Assistance screen

Possible actions:
- View assistance requests or offers.
- Offer help for an incident.
- View the status of an offer submitted by the user.

Before sending an offer, show a safety reminder. Do not encourage an untrained user to enter a dangerous area. Any offer must have a unique action ID and must be saved locally if offline, subject to the team's agreed synchronization rules.

### 5.8 Alerts screen

Show:
- Official weather/disaster alerts.
- Nearby emergency alerts.
- Source.
- Severity.
- Issued time and validity period, if provided.
- Freshness label: current, cached/stale, expired or unknown.
- Whether the alert came from the backend or a nearby-device message.

Do not treat a Bluetooth-relayed report as an official warning. Distinguish the origin and verification state.

### 5.9 Settings / permissions screen

Provide understandable information about:
- Location permission.
- Bluetooth permission and Bluetooth enabled/disabled state where relevant.
- Notifications.
- Local data/synchronization status.
- App version and demo mode.
- Privacy and location-sharing explanation.

Do not repeatedly prompt for permissions without explaining why. Handle denial gracefully.

---

## 6. Shared data contracts

**These examples are proposed contracts, not confirmed backend definitions.** Member 1 must review `docs/API.md` and coordinate with Members 2–5 before treating them as final. Once the team agrees, keep the names consistent across Flutter, backend, dashboard, Bluetooth and tests.

Use ISO 8601 timestamps with an explicit UTC marker (`Z`) for transmitted timestamps where possible. Use stable IDs, preferably UUIDs, for client-created records. Do not rely on the phone's clock being perfectly accurate.

### 6.1 Emergency report — proposed request

`POST /api/emergencies`

```json
{
  "client_report_id": "2f4c2a0d-7a14-4c42-a5e1-9b6dbbf2b001",
  "type": "FLOOD",
  "severity": "CRITICAL",
  "description": "Water is entering houses near the main road.",
  "location": {
    "latitude": 28.6139,
    "longitude": 77.2090,
    "accuracy_meters": 15.0,
    "captured_at": "2026-10-26T12:00:00Z",
    "source": "GPS"
  },
  "photo_upload_id": null,
  "created_at": "2026-10-26T12:00:00Z",
  "source_channel": "MOBILE_APP"
}
```

Coordinates and timestamps above are illustrative only. Do not hard-code them in the app. If location is unavailable, agree with the backend whether `location` should be `null` or omitted; do not fabricate coordinates.

Suggested headers:
- `Content-Type: application/json`
- Authorization header only if the team implements authentication.
- Idempotency key or `client_report_id` according to Member 2's agreed API design.

### 6.2 Example successful response

```json
{
  "success": true,
  "data": {
    "incident_id": "inc_123456",
    "client_report_id": "2f4c2a0d-7a14-4c42-a5e1-9b6dbbf2b001",
    "server_received_at": "2026-10-26T12:00:03Z",
    "verification_status": "UNVERIFIED",
    "incident_status": "REPORTED"
  },
  "message": "Report received by server."
}
```

The backend may choose a different response shape. The mobile app must implement the agreed shape, not assume this example is already live.

### 6.3 Proposed shared enums

Use exact strings agreed in `docs/API.md`. Suggested initial values:

```text
Emergency type:
FLOOD, FIRE, EARTHQUAKE, BUILDING_COLLAPSE,
ROAD_BLOCKAGE, SEVERE_WEATHER, OTHER

Severity:
LOW, MODERATE, HIGH, CRITICAL, UNKNOWN

Verification:
UNVERIFIED, UNDER_REVIEW, VERIFIED, DISPUTED, REJECTED, UNKNOWN

Incident status:
REPORTED, UNDER_VERIFICATION, HELP_REQUESTED, HELP_OFFERED,
HELP_IN_PROGRESS, RESOLUTION_REPORTED, RESOLUTION_CONFIRMED,
CANCELLED, EXPIRED, UNKNOWN

Local sync state:
LOCAL_ONLY, PENDING, SENDING, SERVER_ACKNOWLEDGED,
RETRY_REQUIRED, FAILED_PERMANENTLY

Freshness:
CURRENT, CACHED, STALE, EXPIRED, UNKNOWN
```

Do not invent new spellings in different modules. When the server adds an unknown enum value, the mobile app should not crash. Map unrecognized values to a safe “Unknown / other status” UI state and log enough diagnostic information for developers without leaking personal data.

### 6.4 Location snapshot model

A location is not just latitude and longitude. Track:
- Latitude and longitude.
- Capture timestamp.
- Accuracy when available.
- Source (`GPS`, `MANUAL`, `LAST_KNOWN`, or agreed equivalent).
- Whether the location is current or last-known.
- Permission/availability state.

**Never label an old location as current.** If using last-known location, show when it was captured and that it may no longer reflect the person's location. Do not continuously share a user's location without clear consent and a justified feature requirement.

### 6.5 Bluetooth message interface

Member 3 owns the final Bluetooth protocol. Member 1 should call a clean interface instead of writing raw Bluetooth logic in screens. Example conceptual interface:

```dart
abstract class BluetoothGateway {
  Stream<NearbyDevice> get nearbyDevices;
  Stream<ReceivedEmergencyMessage> get receivedMessages;

  Future<BluetoothAvailability> getAvailability();

  Future<SendMessageResult> sendEmergencyMessage(
    EmergencyMessage message,
  );

  Future<void> startDiscovery();
  Future<void> stopDiscovery();
}
```

This is illustrative Dart pseudocode; adapt it to the team's actual package and agreed implementation.

A message may contain:
- Unique `message_id`.
- `incident_id` or `client_report_id`.
- Message type.
- Severity and incident type.
- Coordinates if available and permitted.
- Created/expiry timestamps.
- Origin channel.
- Verification state.
- Relay metadata or hop limit, if specified by Member 3.

Never relay an unbounded message forever. Messages should have expiry, deduplication and size limits. Avoid sending personal details or photos over Bluetooth unless the team has explicitly designed and tested the privacy, integrity, size and consent implications. For the first version, a compact alert payload is safer and easier.

### 6.6 Route request — proposed contract

The exact route API must be agreed with Member 4 and Member 2. A possible request:

```json
{
  "request_id": "route_req_001",
  "origin": {
    "latitude": 28.6139,
    "longitude": 77.2090
  },
  "destination": {
    "latitude": 28.6200,
    "longitude": 77.2150
  },
  "travel_mode": "WALKING",
  "avoid_unverified_hazards": true
}
```

Possible response:

```json
{
  "request_id": "route_req_001",
  "status": "ROUTE_FOUND",
  "algorithm": "DYNAMIC_A_STAR",
  "generated_at": "2026-10-26T12:05:00Z",
  "data_freshness": "CURRENT",
  "warnings": [
    "Some nearby road reports are unverified."
  ],
  "distance_meters": 1200,
  "estimated_duration_seconds": 900,
  "geometry": [],
  "segments": [],
  "blocked_edges_excluded": true
}
```

`geometry` and `segments` need a shared format (for example, a GeoJSON LineString or an agreed coordinate list). Do not invent the format independently. The app must handle `NO_ROUTE_FOUND`, `STALE_DATA`, `INVALID_REQUEST`, `SERVICE_UNAVAILABLE` and unknown states.

### 6.7 Assistance offer — proposed request

`POST /api/emergencies/{incident_id}/assistance-offers`

```json
{
  "client_action_id": "d3e8d5c9-3b9c-4e1c-a28b-9fdb42e8a123",
  "offer_type": "SUPPLIES",
  "message": "I can provide drinking water from a nearby safe location.",
  "created_at": "2026-10-26T12:10:00Z"
}
```

The actual schema and authentication requirements must be agreed with Member 2. Do not send private phone numbers or other personal details unless necessary and approved.

---

## 7. API and service integration strategy

### 7.1 Keep base URLs configurable

Do not hard-code a production URL into screen code. Use a configuration layer for development, testing and production.

Example configuration idea:

```text
APP_ENV=development
API_BASE_URL=http://10.0.2.2:3000/api
```

This example host is commonly used by an Android emulator to reach the host computer, but it is not universal. A physical phone generally needs a reachable LAN IP or a deployed test server. iOS simulator networking can differ. Ask Member 2 for the team's actual setup.

Do not commit secrets or private credentials to Git. If the API is exposed over a network, use appropriate secure transport and authentication.

### 7.2 Repository pattern

The screen should call a controller/view-model, which calls a repository. The repository can use remote APIs and local storage.

For example:

```text
User taps Submit
    |
    v
ReportEmergencyController
    |
    v
EmergencyRepository.createReport()
    |
    +--> Save locally first
    |
    +--> If online, send to backend
    |
    +--> Save server response / sync state
    |
    v
Return a clear result to the UI
```

Keep the UI responsive. Show progress during network requests and allow safe navigation where possible.

### 7.3 API error handling

Handle at least:
- No internet connection.
- Timeout.
- Server unavailable (5xx).
- Validation error (4xx).
- Unauthorized/expired session if authentication exists.
- Malformed response.
- Duplicate/idempotent submission.
- Rate limiting if implemented.
- Unsupported/unknown status values.

Do not display raw stack traces or internal server errors to citizens. Give a clear message and keep technical details in developer logs, with sensitive values removed.

### 7.4 Mock mode

Before Member 2's API is ready:
- Create mock repositories with realistic but clearly labelled sample data.
- Use the same model classes and repository interfaces intended for production.
- Add a single configuration switch to choose mock or real data.
- Keep mock mode off in production builds.
- Do not duplicate all UI logic just to switch between mock and real services.

Mock data should include normal, empty, error, stale, offline and unverified cases so that the UI is tested realistically.

---

## 8. Offline-first design and synchronization

Offline support is a core requirement, not a last-minute add-on.

### 8.1 What must work offline?

At minimum:
- Open the app.
- View previously cached reports and alerts.
- Create and save a new emergency report.
- See which actions are waiting to sync.
- View the timestamp/freshness of cached information.
- Queue supported actions, such as a report or assistance offer, if the team approves that behaviour.
- Use Bluetooth features where the device/platform permits them and Member 3's module is available.

Features that may not work offline:
- Fetching new official weather alerts.
- Confirming that authorities received a report.
- Loading uncached map tiles.
- Obtaining a new server route result.
- Verifying an incident on the backend.

When a feature is unavailable, explain why and show the last cached information if safe to do so.

### 8.2 Suggested local tables

Member 1 should coordinate exact schema with Member 3. A basic design could include:

**`local_emergencies`**
- `client_report_id` (primary key / unique ID)
- `server_incident_id` (nullable)
- `type`
- `severity`
- `description`
- `latitude` (nullable)
- `longitude` (nullable)
- `location_captured_at` (nullable)
- `location_source`
- `photo_local_path` (nullable)
- `created_at`
- `updated_at`
- `sync_state`
- `verification_status`
- `incident_status`
- `last_sync_attempt_at` (nullable)
- `last_error_code` (nullable)

**`pending_actions`**
- `action_id` (unique)
- `entity_type`
- `entity_id`
- `action_type`
- `payload_json`
- `created_at`
- `retry_count`
- `next_retry_at` (nullable)
- `action_state`
- `last_error_code` (nullable)

**`cached_alerts`**
- `alert_id`
- `source`
- `payload_json`
- `issued_at` (nullable)
- `valid_until` (nullable)
- `received_at`
- `freshness_state`

This is a conceptual model, not a final SQL schema. Use the team's selected local database package and migration approach. Store only data that the app needs.

### 8.3 Sync process

A basic, safe synchronization loop:

1. Detect that network access may be available. Connectivity status is only a hint; a Wi-Fi connection does not guarantee the backend is reachable.
2. Read pending actions in creation order, with priority rules for urgent reports if the team agrees.
3. Send one action with its original stable ID/idempotency key.
4. On acknowledgement, save the server ID and response, and mark it acknowledged.
5. On a temporary error, retain it and schedule a retry with a capped backoff.
6. On a validation/permanent error, mark it for user/developer review rather than retrying forever.
7. Deduplicate received Bluetooth/backend messages using unique IDs.
8. Respect expiry times and avoid redistributing expired alerts.
9. Update the UI after the database transaction succeeds.
10. Preserve an audit-friendly timestamp for the last successful sync.

Do not delete a local report merely because an upload attempt started. Do not create a new client ID on every retry.

### 8.4 Conflicts

A report may be updated by the citizen, a relay device, a rescuer and an authority. Define which system owns each field.

Suggested principles:
- The server is authoritative for server-side verification and rescue assignment status.
- A local unsynced report remains locally available until safely acknowledged and retained according to the team's policy.
- Do not overwrite a newer server status with an older cached status.
- Record `updated_at` and source/sequence information where the backend supports it.
- If two updates conflict, show the authoritative state and preserve needed audit information instead of silently inventing a resolution.

### 8.5 Offline UI labels

Use explicit labels such as:
- `Offline`
- `Saved on this device`
- `Waiting to sync`
- `Sending`
- `Received by server`
- `Not yet verified`
- `Cached information`
- `Last updated 18 minutes ago`
- `Expired alert`
- `Location captured 25 minutes ago`

Never use a green “Success” badge for a locally queued report if the user could interpret it as authority acknowledgement.

---

## 9. Location, permissions and privacy

### 9.1 Location capture

- Ask for location permission only when the feature needs it.
- Explain that location helps identify where an emergency occurred.
- Handle permission granted, denied, permanently denied, services disabled and location unavailable.
- Provide manual location entry/selection if feasible.
- Record the capture time and accuracy when available.
- Keep current location and last-known location distinct.
- Do not repeatedly query GPS when not needed; this can drain battery.
- Avoid exposing exact location to unrelated users.
- Never use a fabricated fallback coordinate.

### 9.2 Last-known location

If the device provides a last-known location:
- Display it only with its timestamp/age.
- Label it as last-known, not current.
- If it is too old for the use case, warn the user or do not use it for routing.
- If location-sharing is optional, provide a clear way to stop sharing.
- Do not imply that the user's device is actively tracking them unless that is actually implemented and disclosed.

### 9.3 Photo handling

- Photos are optional.
- Ask permission when needed.
- Compress/resize large images where appropriate, while preserving enough detail for the use case.
- Do not embed personal metadata unnecessarily.
- Avoid transmitting photos over Bluetooth in the first version unless specifically agreed and tested.
- Handle failed upload without losing the local report.
- Make it clear if the photo remains only on the device and has not reached the server.

### 9.4 Security basics

- Do not hard-code passwords, signing secrets, admin tokens or API secrets.
- Do not log exact coordinates, descriptions, personal identifiers or tokens unnecessarily.
- Use HTTPS for deployed backend communication.
- Follow least-privilege permissions.
- Avoid collecting personal data that the feature does not need.
- Keep dependencies maintained and check package permissions.
- Treat all incoming Bluetooth messages as untrusted input. Validate types, field lengths, timestamps and IDs before displaying or relaying them.
- Do not execute content from incoming messages as code, HTML or commands.
- A message received from a nearby device is not automatically verified.

---

## 10. Bluetooth integration with Member 3

Member 3 owns the communication implementation and protocol. Member 1 owns the user-facing integration.

### 10.1 Agree on an interface before writing screens

Discuss with Member 3:
- Which platforms are in scope for the first demo.
- Which plugin/native approach is being used.
- Whether the app supports discovery, advertising, direct connection and relay.
- What happens when Bluetooth permission is denied.
- Whether the module runs in the foreground only or supports any background behaviour.
- Message schema, maximum payload size, expiry, deduplication and acknowledgements.
- How the mobile UI learns that a message was received or sent.
- How received alerts are stored locally and shown in the UI.

### 10.2 Suggested UI states

Bluetooth may be:
- Unsupported on this device.
- Permission not granted.
- Bluetooth disabled.
- Ready.
- Discovering nearby devices.
- Device found.
- Connecting.
- Connected.
- Sending.
- Sent to the connected device (not necessarily relayed farther).
- Failed / retry available.

Do not say “delivered to all nearby users.” Show only the result actually confirmed by the module.

### 10.3 Device testing

At minimum, test on two physical compatible phones:
1. Enable Bluetooth on both.
2. Grant required permissions.
3. Start discovery/advertising as the protocol requires.
4. Send a small test emergency alert.
5. Confirm the receiver displays source/time and the unverified state.
6. Send the same message twice and confirm it is deduplicated.
7. Send an expired message and confirm it is not treated as a current alert.
8. Turn off internet and repeat.
9. Turn off Bluetooth or revoke permission and confirm the app explains the failure.
10. Test the actual background/foreground behaviour that the project intends to claim.

If a full mesh/relay is not implemented, document the limitation honestly. A two-device direct exchange is not the same as a multi-hop mesh network.

---

## 11. Maps and dynamic routing integration

Member 4 owns the routing engine. Member 1 displays route requests/results and communicates route state to the user.

### 11.1 Mobile responsibilities

- Let the user select an origin/destination if the use case permits.
- Request current location only with permission.
- Call the agreed route endpoint through the repository.
- Render returned geometry using the selected map package.
- Display estimated time/distance only if returned.
- Display route algorithm/source and generation timestamp where useful.
- Show road/hazard warnings.
- Allow a user-triggered refresh/recalculation.
- Handle no-route and service-unavailable responses.
- Label stale/unknown road data.
- Avoid presenting a route as guaranteed safe.

### 11.2 Dynamic updates

When a new road blockage arrives:
- Refresh the relevant incident/road data using the agreed API or event mechanism.
- Determine whether the displayed route may be affected.
- Request recalculation if the API supports it.
- Show that a route was updated, with its timestamp.
- Do not silently change navigation without explaining a material change.

### 11.3 Safety rule

A route algorithm or RL model must not override an explicit hard safety constraint just because the numerical reward is high. The app should respect authoritative blocked-road information and display uncertainty for unverified reports.

---

## 12. Weather and alert integration

Member 2 owns the weather integration. Member 1 consumes normalized data.

For each alert, display fields available from the API:
- Source name.
- Alert/event type.
- Severity.
- Area/region.
- Issued time.
- Valid-until time.
- Last received/updated time.
- Verification/source status.
- Freshness state.

Do not assume the external provider always returns every field. Handle null/missing values gracefully.

### Alert handling rules

- Expired alerts must not be presented as active.
- Cached alerts must show their age.
- Official alerts and citizen/Bluetooth reports must have distinct source labels.
- A weather warning is not the same as a confirmed local road closure.
- Do not fabricate weather data when the API is unavailable.
- Keep the app usable when there are no alerts.
- The backend should normalize provider formats so the mobile app does not need to understand every external weather API.

---

## 13. User experience and accessibility

During a disaster, users may be stressed, moving, injured or using a low-end device. Keep the UI calm and clear.

- Put the primary emergency-report action where it is easy to find.
- Use readable text and large touch targets.
- Do not rely only on colour to communicate severity/status; include labels and icons.
- Keep forms short and avoid unnecessary mandatory fields.
- Show loading, empty, success, queued, stale and error states.
- Use plain language rather than technical terms.
- Make controls usable with screen readers where feasible.
- Avoid excessive animations and battery-heavy background work.
- Do not block all features behind login unless the project has a clear reason and agreed design.
- Make offline status visible without creating panic.
- Avoid false urgency: distinguish an official warning from an unverified nearby report.

---

## 14. Development plan for Member 1

### Phase 0 — Alignment before coding

Complete these first:
- Read the main project README and architecture docs.
- Confirm Flutter version and target platforms.
- Confirm state-management and HTTP packages.
- Agree on API fields/enums with Member 2.
- Agree on Bluetooth interface with Member 3.
- Agree on route request/response with Member 4.
- Agree on alert/status display requirements with Member 5.
- Create a small `mobile-app/README.md` with setup instructions.
- Record all unresolved assumptions in a short “Open Questions” section.

### Phase 1 — App skeleton

- Create the Flutter project in `mobile-app/`.
- Configure linting/formatting.
- Add app theme and navigation.
- Create placeholder screens.
- Add mock repositories.
- Build loading, empty, error and offline UI components.
- Run the app on at least one emulator and, if possible, one physical phone.

**Exit condition:** The app launches and navigation works without needing the backend.

### Phase 2 — Emergency reporting

- Implement the report form.
- Add validation and optional photo selection.
- Add location permission and manual/no-location state.
- Define the typed emergency model.
- Save a report locally using a stable ID.
- Show local queued state.
- Add unit/widget tests.

**Exit condition:** A report can be created and remains visible after the app is restarted, even without internet.

### Phase 3 — Backend integration

- Replace or switch mock repository to real API repository.
- Configure the development API base URL.
- Submit reports using the agreed payload.
- Parse server response.
- Save server ID/status.
- Handle timeouts, validation errors and duplicate retries.
- Verify that Member 2 can see the same incident in the backend/dashboard.

**Exit condition:** Online report submission is integrated and correctly distinguishes server acknowledgement from verification.

### Phase 4 — Offline synchronization

- Add a pending-action queue.
- Implement retry/backoff.
- Use stable IDs/idempotency.
- Add duplicate protection.
- Show sync status and last sync time.
- Test internet off/on cycles and app restarts.

**Exit condition:** Offline reports are preserved and eventually synchronize without duplicates in the agreed test scenario.

### Phase 5 — Bluetooth integration

- Integrate Member 3's gateway/interface.
- Build Bluetooth permission and status UI.
- Display received messages with source, age and verification label.
- Deduplicate messages.
- Test on two physical devices.
- Document unsupported cases.

**Exit condition:** The supported device-to-device workflow works in a real-device test. Do not claim mesh relay if only direct exchange has been tested.

### Phase 6 — Map, route and weather UI

- Integrate the agreed map package/data source.
- Display incident and user location markers.
- Add route request/result rendering.
- Handle no-route and stale-data states.
- Display normalized weather alerts from Member 2.
- Verify map attribution and provider terms.

**Exit condition:** The app can show an incident and a route/alert result from the shared contracts.

### Phase 7 — Final hardening

- Test permissions denied and services disabled.
- Test no internet, slow internet, server down and malformed response.
- Test app restart with pending reports.
- Test old/expired alerts.
- Test location unavailable and stale last-known location.
- Check accessibility and text readability.
- Remove debug-only mock data from release configuration.
- Update README and provide a short demo checklist.

---

## 15. Git and collaboration rules

Use feature branches; do not push unfinished changes directly to `main`.

Suggested branch names:
```text
feature/mobile-shell
feature/emergency-report-form
feature/location
feature/offline-database
feature/api-integration
feature/bluetooth-ui
feature/map-route-display
fix/sync-duplicate-report
```

Recommended workflow:
1. Pull the latest `main`.
2. Create a feature branch.
3. Make one focused change.
4. Run formatter, analyzer and relevant tests.
5. Commit with a descriptive message.
6. Push branch and open a pull request.
7. Ask another member to review interface or contract changes.
8. Merge only after the agreed checks pass.

Example commit messages:
```text
feat(mobile): add emergency report form
feat(mobile): persist reports locally
feat(mobile): display server acknowledgement state
fix(mobile): preserve client report id on retry
test(mobile): cover offline report creation
docs(mobile): add local setup instructions
```

Never commit:
- API secrets.
- Private keys.
- Personal data from real emergency reports.
- Real user photos or location histories.
- Local environment files containing credentials.

Use synthetic test data.

---

## 16. Testing checklist

### 16.1 Core flow
- [ ] App launches.
- [ ] Navigation to every implemented screen works.
- [ ] User can submit a valid report.
- [ ] Missing required fields produce clear validation.
- [ ] Photo is optional.
- [ ] Location is optional or has an agreed manual fallback.
- [ ] Local report remains after app restart.
- [ ] Online report receives server acknowledgement.
- [ ] Server acknowledgement is not mistaken for verification.

### 16.2 Offline and synchronization
- [ ] Create a report with internet disabled.
- [ ] App says it is saved locally and waiting to sync.
- [ ] Kill/restart the app; report remains.
- [ ] Restore connectivity; report synchronizes.
- [ ] Retry does not create duplicates.
- [ ] Server timeout does not delete the local record.
- [ ] Permanent validation error is surfaced instead of retrying forever.
- [ ] Cached data shows a timestamp/freshness label.

### 16.3 Location and privacy
- [ ] Permission granted.
- [ ] Permission denied.
- [ ] Permission permanently denied.
- [ ] Location services disabled.
- [ ] GPS unavailable.
- [ ] Last-known location is labelled with its age.
- [ ] No fake coordinates appear.
- [ ] Location is not shared without the agreed consent/feature rules.

### 16.4 Bluetooth
- [ ] Bluetooth unsupported/disabled state is handled.
- [ ] Permission denied state is handled.
- [ ] Message received from another compatible device is displayed.
- [ ] Duplicate message is ignored or safely merged.
- [ ] Expired message is not shown as a current alert.
- [ ] Offline direct exchange works in the supported test configuration.
- [ ] App does not claim delivery beyond what was acknowledged.
- [ ] Relay behaviour is tested separately from direct exchange.

### 16.5 Routing, maps and weather
- [ ] Route found.
- [ ] No route found.
- [ ] Routing service unavailable.
- [ ] Route is marked stale when appropriate.
- [ ] Road closure/unknown road data is shown clearly.
- [ ] Map source attribution is visible where required.
- [ ] Weather alert shows source and timestamp.
- [ ] Expired weather alert is not presented as active.
- [ ] Unverified user report is not styled as an official warning.

### 16.6 Basic quality commands

From `mobile-app/`, run the relevant commands for the installed Flutter SDK:
```bash
flutter pub get
dart format .
flutter analyze
flutter test
```

Run integration tests separately when configured:
```bash
flutter test integration_test
```

Command details can vary with project setup. Fix analyzer errors and failing tests before requesting integration review.

---

## 17. AI coding assistant workflow

AI can accelerate development, but it should not be asked to generate the entire application in one huge response. Work in small, reviewable tasks.

### Rules for using AI
1. Give the AI this README and the latest agreed API/architecture documents.
2. Ask it to inspect the existing folder structure before generating code.
3. Ask for one feature or small group of files at a time.
4. Require it to list files it will create or modify before making changes.
5. Ask it to explain how to run and test the change.
6. Require error, loading, offline and empty states—not only the happy path.
7. Require unit/widget tests for important behaviour.
8. Tell it not to invent API endpoints, response fields or package APIs.
9. Ask it to identify assumptions and ask questions when the contract is unclear.
10. Run the code and verify it yourself. AI-generated code can contain incorrect APIs, insecure choices and subtle bugs.
11. Do not paste credentials or real personal emergency information into an AI prompt.
12. Avoid replacing the whole project when only a small file needs changing.

### Master prompt for the mobile application

Copy this prompt into the AI coding assistant. Attach this README and any agreed API documents.

```text
You are a senior Flutter engineer helping implement Member 1's citizen mobile app
for a five-member Disaster Management System.

Read the supplied Member 1 README completely before writing code. Follow the
existing repository structure and shared contracts. Do not redesign the entire
system or invent APIs.

PROJECT:
- Flutter/Dart citizen mobile app.
- Node.js + Express backend, MySQL + Prisma, owned by Member 2.
- Bluetooth/offline messaging and relay protocol, owned by Member 3.
- Python dynamic routing and later RL service, owned by Member 4.
- Next.js government/rescue dashboard, owned by Member 5.
- Offline-first emergency reporting, cached information, clear freshness/sync
  states, GPS permission handling, optional photos, maps, routes and alerts.

ENGINEERING RULES:
1. Keep UI, controllers/state, repositories, remote API, local database and device
   services separate.
2. Use typed models and one agreed status/enum definition.
3. Do not connect directly to MySQL.
4. Do not put secrets in the mobile app.
5. Do not put Bluetooth protocol logic into screen widgets.
6. Save a report locally before attempting network delivery.
7. Preserve the same client-generated ID on retries and use the backend's
   agreed idempotency mechanism.
8. Distinguish local-only, pending, server-acknowledged, unverified, verified,
   stale, expired and resolved states.
9. Never call a last-known location “current”; display its timestamp/age.
10. Handle missing location, denied permissions, no internet, server errors,
    malformed responses, expired alerts and unknown enum values.
11. Do not claim an emergency is delivered, verified, resolved or safe unless
    the agreed service explicitly confirms that state.
12. Do not invent endpoint paths, payload fields, package methods or routing
    response formats. If a contract is missing, list the exact question first
    and use a mock interface until the team confirms it.
13. Use maintained packages and explain platform/permission requirements.
14. Provide tests and exact run commands for each feature.
15. Keep changes small and suitable for a Git feature branch.

Before coding, do the following:
A. Summarize the requested feature in your own words.
B. List the files you plan to create or modify.
C. Identify the API contracts and dependencies needed.
D. List assumptions and unresolved questions.
E. Propose a short implementation plan.

Then implement only the requested feature. At the end, provide:
- Files changed and what each does.
- Commands to run.
- Tests created and test results expected.
- Manual verification steps.
- Any limitations or unresolved integration requirements.

Do not claim that code has been run or tested unless it actually has been.
```

### Prompt 1 — create the project skeleton

```text
Using the supplied Member 1 README, create only the initial Flutter app skeleton
inside mobile-app/. Include app entry point, theme, navigation, placeholder
screens, common loading/error/offline widgets, typed model/repository interfaces
and mock repositories. Keep it simple and compile-ready.

Do not implement real Bluetooth, the live backend, maps or routing yet. Use the
chosen state-management approach consistently. First list the files you plan to
create. Include setup commands and basic widget tests. Do not invent API details.
```

### Prompt 2 — build the emergency report form

```text
Implement the emergency reporting feature described in the Member 1 README.

Requirements:
- Type, severity and description fields.
- Optional photo.
- Location permission flow with clear denial/unavailable handling.
- Manual/no-location fallback where feasible.
- Stable client-generated report ID.
- Validation and accessible UI.
- Save locally through a repository interface before attempting network delivery.
- Clear result states: local/pending, server acknowledged, error.
- Do not say the report is verified just because it was submitted.

Use mock repository implementations if the local database/API contracts are not
ready. Do not invent the final backend payload. Add tests for validation, no
location, and successful local save. List files before coding.
```

### Prompt 3 — implement local persistence and offline queue

```text
Implement offline-first local persistence for emergency reports according to
the Member 1 README.

Before coding, confirm the local database package and the agreed fields. If these
are not specified, propose a small schema and mark it as a proposal for team
approval.

Requirements:
- Reports survive app restart.
- Pending actions use stable unique IDs.
- Preserve the original ID during retry.
- Track sync state, retry count, timestamps and last error code.
- Do not delete records when a request starts.
- Expose repository methods to UI/controllers.
- Handle database errors.
- Add tests for create/read/update and pending queue behaviour.
- Explain any migrations and exact commands needed.
```

### Prompt 4 — connect to Member 2's backend

```text
Integrate the mobile emergency repository with Member 2's Node.js backend using
the supplied, team-approved docs/API.md. Treat that document as authoritative.

Do not invent endpoints or rename fields. Use a configurable base URL. Keep the
local-save-first flow, preserve the client report ID on retry, parse the server
acknowledgement and store the server incident ID. Handle offline state, timeout,
validation errors, server errors and duplicate/idempotent responses.

Add API/repository tests using a mock HTTP client or test server. Explain how to
configure the Android emulator, iOS simulator and physical-device base URL for
our actual development environment. Do not include secrets.
```

### Prompt 5 — integrate Member 3's Bluetooth module

```text
Integrate the citizen app with Member 3's approved Bluetooth gateway/protocol.
Use the exact interface and message schema in docs/BLUETOOTH_PROTOCOL.md.

Do not replace Member 3's transport implementation or put raw Bluetooth code in
screens. Add UI states for unsupported device, permission denied, Bluetooth off,
discovering, connected, sending, acknowledged and failed. Validate incoming
messages, deduplicate by message ID, respect expiry, and label relayed/unverified
reports correctly.

First inspect the existing module and list the required changes. If the protocol
or platform support is incomplete, state what is missing and use a mock gateway
for UI development. Do not claim mesh/background support unless it is implemented
and tested on physical devices.
```

### Prompt 6 — integrate maps and routing

```text
Implement the mobile map/route display using the agreed map provider and
docs/ROUTING_CONTRACT.md.

Member 4 owns the routing algorithm. The mobile app should request a route using
the agreed service/repository and render the returned geometry. It must handle
route found, no route, unavailable service, stale data and unverified hazard
warnings. Display the generation time and avoid claiming the route is guaranteed
safe.

Do not invent geometry formats or map-provider credentials. Check required
attribution and package platform requirements. Add tests for route states and
provide manual map/device test steps.
```

### Prompt 7 — integrate official weather alerts

```text
Implement the alerts UI using the normalized alert model and the agreed API
document. Member 2 owns external weather-provider integration; the Flutter app
must not directly depend on undocumented provider responses.

Display source, severity, area, issue time, expiry/validity and freshness where
available. Handle missing fields, cached/stale data and expired alerts. Clearly
distinguish official alerts from citizen/Bluetooth reports. Do not fabricate
data when the service is unavailable. Add tests for current, stale, expired and
empty alert lists.
```

### Prompt 8 — review the mobile app for integration readiness

```text
Review the existing mobile-app/ implementation against the supplied Member 1
README and the latest docs/API.md, docs/BLUETOOTH_PROTOCOL.md,
docs/OFFLINE_SYNC.md and docs/ROUTING_CONTRACT.md.

Do not rewrite files automatically. First produce a report with:
1. Contract mismatches.
2. Duplicate models/enums.
3. Direct HTTP/database/Bluetooth logic inside UI widgets.
4. Offline/retry/idempotency problems.
5. Incorrect claims about delivery, verification, location or route safety.
6. Missing permission/error/loading/stale states.
7. Missing tests.
8. Security/privacy risks.
9. Prioritized fixes (critical, high, medium, low).

For every finding, cite the file and relevant class/function. Then wait for
approval before making changes.
```

---

## 18. How Member 1 should coordinate with the other members

### With Member 2 (backend/database/weather)
Confirm:
- Exact base URL and development setup.
- API endpoint names and request/response formats.
- Authentication requirements.
- Allowed emergency types, severities and status enums.
- Idempotency mechanism.
- Photo upload approach and size limits.
- Which incident fields citizens are allowed to see.
- Weather alert model and freshness fields.
- Error response format and pagination/filtering conventions.

### With Member 3 (Bluetooth/offline)
Confirm:
- The gateway interface.
- Supported phones/platforms for the first demo.
- Message schema and size limits.
- Message expiry and deduplication rules.
- How the app receives messages while foregrounded/backgrounded.
- How Bluetooth events enter the local database.
- How received messages are synchronized with the backend.
- Which acknowledgement actually means sent, received or stored.

### With Member 4 (routing/RL)
Confirm:
- Route request and response schema.
- Coordinate order and coordinate reference system.
- Geometry format for map rendering.
- Route statuses and warning fields.
- How road closures are represented.
- What “unknown” road status means.
- How and when route recalculation is requested.
- How the app handles unavailable routing services.

### With Member 5 (dashboard/testing)
Confirm:
- Which statuses are shown to citizens versus authorities.
- The end-to-end demo workflow.
- Shared synthetic test cases and incident IDs.
- API contract tests and integration schedule.
- What counts as a verified report or confirmed resolution.
- Final demo limitations that must be disclosed.

### Daily update format

Member 1 can send this concise update to the team:

```text
Member 1 — Daily Update
Completed:
- ...

Currently working on:
- ...

Blocked by:
- ...

Contract questions:
- ...

Files/branch:
- ...

How to test:
- ...
```

Do not wait several days to report a blocked integration issue. Raise missing contracts early.

---

## 19. Open questions to resolve before final integration

Track answers in `docs/ARCHITECTURE.md` or `docs/API.md`.

- [ ] Are Android only, Android+iOS, or both required for the demo?
- [ ] Is Bluetooth direct exchange enough for the first milestone, or is multi-hop relay mandatory?
- [ ] Which Flutter SDK version will the team standardize on?
- [ ] Which state-management approach will be used?
- [ ] Which local database package and migration strategy will be used?
- [ ] Which map provider/data source will be used, and what attribution/usage terms apply?
- [ ] What is the exact emergency API endpoint and response schema?
- [ ] How does the backend deduplicate retries?
- [ ] What is the exact Bluetooth message format?
- [ ] Which route geometry format will Member 4 return?
- [ ] Which fields can anonymous citizens see?
- [ ] Will authentication be implemented? If yes, what is the agreed flow?
- [ ] How are photos uploaded and stored?
- [ ] Which weather alerts are available from authorized sources?
- [ ] What is the official policy for expired or disputed reports?
- [ ] What is the agreed definition of “verified” and “resolution confirmed”?

Do not silently guess answers to these questions. A temporary mock can unblock UI development, but the assumption must be documented.

---

## 20. Minimum acceptance criteria for Member 1

Member 1's work is ready for integration when:

- [ ] The Flutter app starts from the documented setup instructions.
- [ ] The folder structure is understandable and follows the team's agreement.
- [ ] Screens use repositories/controllers rather than embedding all logic.
- [ ] Emergency reports have stable client IDs.
- [ ] Reports can be saved locally and survive app restart.
- [ ] The app clearly distinguishes local save from server acknowledgement.
- [ ] Location permission denial and missing GPS do not crash the app.
- [ ] Last-known location is never shown as current without qualification.
- [ ] API base URL is configurable.
- [ ] Shared models/statuses match the approved contracts.
- [ ] Mock and real repository modes can be switched without rewriting screens.
- [ ] Bluetooth UI uses Member 3's agreed interface.
- [ ] Routing UI uses Member 4's agreed route contract.
- [ ] Cached/stale/expired/unverified information is clearly labelled.
- [ ] The app does not claim an incident is verified/resolved without confirmation.
- [ ] No secrets or real personal data are committed.
- [ ] `dart format`, `flutter analyze` and relevant tests pass.
- [ ] Physical-device tests cover the features that require actual hardware.
- [ ] The README explains setup, configuration, testing and known limitations.

---

## 21. Final advice to Member 1

Build a reliable, clear and testable mobile app before adding every advanced feature. A small end-to-end workflow that works is more valuable than many disconnected screens.

Your priorities should be:

1. App skeleton and navigation.
2. Emergency report form.
3. Local persistence and honest sync status.
4. Backend integration.
5. Bluetooth integration with real-device testing.
6. Location, maps, route results and weather alerts.
7. Testing, accessibility, documentation and polish.

Use mock repositories so your work can progress in parallel with the other members. Keep the agreed contracts stable, communicate changes immediately, and do not let AI invent interfaces that other members have not agreed to.

**The goal is not merely to make the Flutter screens look complete. The goal is to make the mobile app integrate predictably with the backend, offline storage, Bluetooth communication, routing service and government dashboard—even when the internet is unreliable.**

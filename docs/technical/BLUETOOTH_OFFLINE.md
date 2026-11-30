# Offline Reporting and Bluetooth Communication

## 1. Purpose and scope

This document distinguishes the source-implemented offline report path from Bluetooth communication that remains proposed. Offline reporting allows the inspected mobile client to keep a report pending when it is explicitly offline or a request fails, then retry through the backend's normal report creation API. Bluetooth store-and-forward would be a separate future transport for moving reports between nearby devices when they cannot reach the backend.

The source review uses these remote-tracking revisions, which were available locally and inspected read-only:

| Component | Branch and commit | Relevant evidence |
|---|---|---|
| Mobile | `origin/feature/mobile-app` — `edf3d49e24a1fe811ded6373ab8e1870dc9e4c4a` | Flutter API client, local report store, remote emergency repository, app composition, and mock gateway. |
| Backend | `origin/feature/backend` — `809cb67467e4c52a555cd888ecec0dd77cad986e` | Report routes/controller/service, batch-sync route/controller/service, validators, and Prisma schema. |
| Dashboard | `origin/feature/dashboard` — `46d7cb7c8550cd2658a778771cc6086b2782e6a1` | Inspected for client API context; it is not the mobile offline queue or Bluetooth implementation. |
| Bluetooth/offline | `origin/feature/bluetooth-offline` — `e2de85c10990c10312ed69ca00706ae27792c82b` | Initial commit contains only a root `README.md`; no Bluetooth transport source was found in that ref. |

Source inspection establishes code structure and declared behavior, not successful runtime delivery, platform durability, deployment configuration, or real emergency outcomes. Status labels used here are **Implemented in inspected source**, **Partially implemented**, **Mock/simulated**, **Proposed**, and **Not verified**. No real Bluetooth communication, guaranteed delivery, or background synchronization is established.

## 2. Current implementation status

| Capability | Evidence and status |
|---|---|
| Bluetooth interface | `mobile-app/lib/services/bluetooth_gateway.dart` defines `BluetoothGateway`, streams for nearby devices/messages/state, availability, discovery start/stop, and `sendEmergencyMessage`. This is an interface only. |
| Mock gateway | The same file defines `MockBluetoothGateway`. It emits a hard-coded simulated device after a delay, simulates a send delay and returns `isSent: true`, and can inject a simulated incoming message. It does not use a Bluetooth radio or transfer data between devices. **Mock/simulated.** |
| Production Bluetooth | No production implementation was found in the inspected mobile source or the Bluetooth/offline ref. **Not found in inspected source.** |
| App invocation of Bluetooth | `mobile-app/lib/main.dart` wires repositories, location, photo, and speech services; it does not construct or provide a `BluetoothGateway`. No inspected application composition path invokes the gateway. |
| Native local report storage | `FileReportStore` writes JSON containing reports to a file. `defaultStore()` attempts an Android files path, then falls back to `Directory.systemTemp`; a custom path can also be provided. **Partially implemented.** |
| Web report storage | `defaultStore()` returns `InMemoryReportStore` on Flutter Web. Data is memory-only and not durable across page reloads. |
| Pending queue | `RemoteEmergencyRepository` tracks reports in `_localMyReports`; pending count includes `pending`, `localOnly`, and `retryRequired`. It loads persisted reports at initialization when a store is supplied. |
| Individual retry | `retrySyncReport(clientReportId)` finds one local report and calls `createReport(report)` when online. |
| Sequential retry | `syncPendingReports()` copies pending/local-only/retry-required reports and calls `createReport` for each in a sequential loop. This is an explicit repository operation; background scheduling is not established. |
| Backend batch sync | Backend exposes authenticated `POST /api/sync/reports` plus aliases `/api/reports/sync` and `/api/sync`; validation caps a batch at 50 reports. **Implemented in backend source.** |
| Mobile batch integration | The inspected mobile repository retries via `ApiPaths.emergencies` (`/api/emergencies`) and contains no call to the batch-sync paths. **Integration gap.** |

## 3. Existing offline reporting architecture

The inspected workflow in `mobile-app/lib/data/remote/remote_emergency_repository.dart` is:

1. `createReport(report)` ensures the repository has loaded its store.
2. If `_isOnline` is false, it marks the report `pending` with `OFFLINE_QUEUED`, upserts it in local in-memory state, then asks the configured store to save the report list. No HTTP request is made in this branch.
3. If online, it builds the backend report payload and posts to `ApiPaths.emergencies` (`/api/emergencies`).
4. On a successful 2xx response, it extracts response values where available, marks the local report `serverAcknowledged`, records a server ID/receipt time, and upserts it locally. Missing fields use client-side fallbacks; the code does not require a separately validated acknowledgement schema before this status change.
5. On an `AppException` or another caught error, it marks the report pending with an error code and upserts it locally.
6. `_upsertLocal` updates/inserts by `clientReportId`, emits the pending count, and saves the list when a `LocalReportStore` exists.
7. `retrySyncReport(clientReportId)` can retry one report through `createReport`; `syncPendingReports()` retries the pending selection one by one, sequentially, through the same normal report endpoint. The inspected My Reports controller calls the individual retry operation; the Settings screen offers “Sync Now,” and its connection-simulation toggle triggers `HomeController.setConnectivity`, which calls `syncPendingReports()` on an offline-to-online state change.
8. The backend controller returns HTTP 201 for a new report and HTTP 200 for an idempotent duplicate, with `{success:true,data:...,requestId}`. The mobile repository treats a successful 2xx parse as acknowledgement and updates local state.

The local save is best-effort: `FileReportStore.saveReports` catches and suppresses filesystem errors. `_upsertLocal` updates the repository's memory state before asking the store to persist, so a returned pending report does not prove it survived a process exit. Conversely, `serverAcknowledged` represents a successful HTTP response as handled by the client; it does not mean the report was verified, assigned, dispatched, or that help has been sent. The backend initially records a report as `RECEIVED` and `UNVERIFIED`.

`_isOnline` is repository state controlled by `setOnline`; the inspected Settings screen exposes a connection simulation toggle, not an operating-system connectivity monitor. The reconnect-triggered sync is driven by that app-level state change, not verified network restoration. No guaranteed delivery, retry schedule, background worker, or continuous eventual-sync behavior is established.

## 4. Existing offline storage design

`mobile-app/lib/data/local/local_report_store.dart` defines `LocalReportStore` with `loadReports`, `saveReports`, and `clear` operations.

| Store | Platform/use | Representation and behavior |
|---|---|---|
| `FileReportStore` | Native file-backed implementation; `defaultStore()` on Android tries `/data/data/com.example.mobile_app/files/pending_emergency_reports.json`; if unavailable or errors occur in that check, it uses `Directory.systemTemp/pending_emergency_reports.json`. A custom path may be passed to `defaultStore`. | Reads/writes a JSON-encoded list using `EmergencyReport.toJson()` / `fromJson()`. Creates parent directories if needed. Read errors return an empty list; write/delete errors are swallowed. This is not database- or SQLite-backed in inspected code. |
| `InMemoryReportStore` | Flutter Web and tests/filesystem-unavailable contexts. | Holds a list in process memory. It is lost when the running app context is discarded, such as a browser reload or process exit. |

`EmergencyReport` carries a client report ID, optional server incident ID, incident fields/location, local photo paths/references, timestamps, sync state, verification and incident status, optional server receipt time, and last error code. Its `toJson()` format uses snake-case keys such as `client_report_id`, `sync_state`, and `server_received_at`. This JSON shape is local persistence data, not the backend API contract.

`RemoteEmergencyRepository` identifies a report locally by `clientReportId`; `_upsertLocal` replaces an entry with the same ID or inserts a new entry. On initialization, persisted reports are merged into `_localMyReports` without duplicating an ID already in memory. The normal submission payload sends that same client ID as both backend `id` and `clientSubmissionId`, along with mapped type, description, coordinates, severity, creation time, and optional location/photo reference metadata.

Limitations include swallowed persistence errors, memory-only web storage, a system-temp fallback path, no encryption shown by the store, and no verified cross-platform durability guarantee. If no store is injected, repository state is only in memory. A pending counter reports in-memory queue state and is not evidence of durable storage or server receipt.

The root-level `OFFLINE_SYNC.md` proposes, but does not implement, a local record/queue/cache schema (for example `local_reports` and `sync_queue`). Its candidate report fields include the stable report ID, incident fields, coordinates, severity, client creation time, location capture time/source, a local-only photo path, local sync state, last attempt time, a non-sensitive error code, and nullable server receipt time. These are design suggestions only; `EmergencyReport.toJson()` is the inspected local JSON representation and uses its own model fields. Do not treat the proposed fields or SQLite tables as part of the Prisma/MySQL schema.

## 5. Existing synchronisation behaviour

### Mobile individual retry

- `retrySyncReport(clientReportId)` does nothing when `_isOnline` is false; otherwise it locates the report in `_localMyReports` and calls `createReport`.
- `syncPendingReports()` returns an empty list when offline. When online, it selects `pending`, `retryRequired`, and `localOnly` reports, then sequentially awaits `createReport` for each. Successfully acknowledged reports are returned in its result list.
- Retry calls use `POST /api/emergencies`, not a batch endpoint. No automatic timer, operating-system background task, exponential backoff, retry limit, or queue persistence guarantee was found in this flow.

### Backend batch API and idempotency

The backend exposes authenticated `POST /api/sync/reports`, with aliases `/api/reports/sync` and `/api/sync` (`backend/src/routes/sync.routes.ts`). `syncBatchSchema` accepts at most 50 reports. `SyncService.syncReports` processes items sequentially and delegates report creation to `IncidentService.createReport`; a batch may partially succeed and is not one all-or-nothing transaction. Each report creation and its initial status history are written together in a Prisma transaction.

`IncidentService.createReport` looks up the unique `clientSubmissionId`. If an existing record has matching incident type and coordinates within the service tolerance, it returns that record as a duplicate; materially different type/location is a conflict. If a concurrent insert raises Prisma `P2002`, it re-reads and returns the concurrent record when found. The client reuses `clientReportId` as `clientSubmissionId`, which supports backend duplicate handling for repeat submissions. This is not exactly-once delivery, cross-device deduplication, or proof that the mobile application used batch sync.

The mobile app does **not** call the backend batch-sync endpoint in the inspected revision. Backend batch sync is implemented, while mobile synchronization remains individual report retries through the normal report API: this is an integration gap, not a missing backend endpoint.

### Proposed offline synchronization behavior and user-facing status

The legacy design recommends persisting a report before upload, retaining pending records across app restarts, retrying transient failures with bounded backoff, and reusing the same stable ID. These are **Proposed — not verified as implemented**: current persistence can fail silently, retries are explicitly invoked, and no timer, backoff, operating-system background task, or restart-durability guarantee was found. A timeout is uncertain because the backend may have stored the report even when the client did not receive its response; retrying with the same submission ID lets the existing backend idempotency path handle compatible repeats, but does not guarantee exactly-once delivery. Permanent validation/authentication errors should not be retried indefinitely; a future policy should distinguish correction/sign-in actions from transient retry. The current client instead maps caught application and other exceptions to pending state without a verified permanent/transient classification.

Suggested labels from the legacy proposal include “Saved on this device,” “Waiting to sync,” “Uploading,” “Received by server,” “Could not sync; will retry,” and “Needs your attention.” These are recommendations, not a claim that the inspected UI presents each state. Only report `serverAcknowledged` after the current client processes a successful 2xx response; local save/pending state is not server receipt, and server receipt is not review, assignment, dispatch, or resolution.

Offline edits to existing reports are not established. The proposed initial scope is to upload new client-created reports; a stale offline client should not overwrite server-owned verification, incident, assignment, or resolution status. Conflict detection/resolution, merge rules, and whether offline edits are in scope remain undecided; the existing create retry check is not a general offline conflict-resolution system.

### Proposed attachment and location handling

The legacy proposal recommends keeping local photo paths distinct from server references, defining file-size limits, permissions, upload retries, and a separate user-visible photo state when metadata can sync without the photo. The inspected app uses a mock photo service and the report repository may send a `photoReference`; real upload and attachment synchronization are not established. The Bluetooth proposal excludes photos from its initial prototype unless explicitly approved.

If a fresh location fix is unavailable, the proposal recommends explaining that limitation; if last-known location is used, retain its capture time/source and label it as last-known rather than fabricating coordinates. The inspected report repository currently substitutes default coordinates when location is absent, so this documented source behavior needs product/contract review and must not be presented as validated last-known handling. Permission, consent, precision, and retention rules remain pending. Cache expiry and retention also require an explicit policy; no server-side local-cache schema is implemented.

## 6. Proposed Bluetooth communication architecture

The following is a proposal only. It does not describe behavior of `MockBluetoothGateway` or an implemented production Bluetooth path. Dashed arrows mark proposed interactions; the solid upload path is the existing mobile-to-backend report submission path when the app can reach the API.

```mermaid
flowchart LR
    A[Device A: report created]
    QA[(Local pending store)]
    B[Nearby compatible device B]
    QB[(Device B local store)]
    G[Device with backend connectivity]
    API[Existing backend report API]
    DB[(Backend database)]

    A -->|Existing local save when explicitly offline or after request failure| QA
    QA -.->|Proposed peer discovery and transfer| B
    B -.->|Proposed validated storage| QB
    QB -.->|Proposed store-and-forward to gateway| G
    G -->|Existing POST /api/emergencies when online| API
    API --> DB
```

Proposed flow: a device creates and stores a report; compatible devices may discover one another; a validated message may be transferred and retained by a receiving device; a device with backend connectivity may later submit the report using the existing report API. Peer discovery, transfer, validation, receiving-store integration, store-and-forward, and Bluetooth acknowledgements are all unimplemented in inspected source. The existing solid client/API/database path does not imply that a peer transfer occurred or that any particular device is a gateway.

## 7. Proposed Bluetooth message format

No production Bluetooth wire format or versioned peer-message schema was found. The following JSON-like shape is a **proposal for discussion**, not a mobile model, backend API payload, or database record:

```json
{
  "schemaVersion": 1,
  "messageId": "stable-message-identifier",
  "clientSubmissionId": "stable-report-submission-identifier",
  "messageType": "EMERGENCY_REPORT",
  "incident": {
    "type": "FLOOD",
    "severity": "HIGH",
    "description": "Example report text",
    "latitude": 0.0,
    "longitude": 0.0,
    "accuracyMeters": 25.0,
    "createdAt": "2026-01-01T00:00:00Z",
    "locationCapturedAt": "2026-01-01T00:00:00Z"
  },
  "expiresAt": "2026-01-02T00:00:00Z",
  "originDeviceId": "pseudonymous-device-identifier",
  "hopCount": 0,
  "evidenceReferences": [],
  "integrity": {
    "algorithm": "to-be-decided",
    "value": "to-be-computed"
  }
}
```

The root-level proposal used `protocolVersion`, `messageType`, and a `payload` wrapper; this draft uses `schemaVersion` and `incident`. These are competing provisional names/shapes, not a resolved contract. The example preserves the root proposal's core emergency-report fields, including severity and location-capture time, while showing candidate accuracy, evidence-reference, and integrity metadata. No final schema or wire encoding is selected. The root document also proposes message types `EMERGENCY_REPORT` and `ACK`; `STATUS_UPDATE` is deferred until authority and stale-update rules are defined. Unknown versions or message types should be rejected or safely handled, subject to a finalized compatibility policy.

Potential fields such as device identity, accuracy, expiry, hop count, evidence references, and integrity metadata require decisions about privacy, authenticity, size, and trust. The backend report API currently accepts `incidentType`, `description`, `latitude`, `longitude`, `severity`, `createdAt`, optional location metadata, and `photoReference`, plus an `id` or `clientSubmissionId`. It does not accept this wrapper object directly; a gateway would need an agreed mapping and validation step. No proposal field should be assumed to be persisted by the current Prisma schema.

### 7.1 Candidate mobile gateway interfaces

The existing source interface is `BluetoothGateway`: it exposes `nearbyDevices`, `receivedMessages`, and `stateStream`, plus `getAvailability()`, `sendEmergencyMessage(EmergencyReport)`, `startDiscovery()`, and `stopDiscovery()`. `MockBluetoothGateway` implements these methods with simulated data and send success; the app does not wire or invoke it.

The root proposal additionally names candidate operations/callbacks `startDiscovery()`, `stopDiscovery()`, `sendMessage(message)`, `onMessageReceived`, `onDeliveryStatusChanged`, and `getQueuedMessages()`. These are design examples only; the two discovery names overlap existing methods, but the proposed send/callback/queue forms are not established Flutter APIs. Exact types, lifecycle, asynchronous behavior, errors, platform support, and queue ownership remain open.

## 8. Local Wi-Fi Emergency Communication (Proposed)

This is a proposed communication capability for citizens and authorised rescue-team devices on a reachable local Wi-Fi network when internet access is unavailable. It is separate from the existing central HTTP/API synchronisation path and the proposed Bluetooth peer transport. The inspected mobile/backend source does not implement Wi-Fi message discovery, a local emergency communication endpoint, or Wi-Fi message relay. Mobile development configuration defaults its existing HTTP API base URL to a Mac Wi-Fi IP for physical Android testing. This is ordinary API configuration; source inspection does not establish that the backend is hosted/reachable on that LAN or that reports synchronize there without internet, and it does not provide discovery, gateway queueing, or a local rescue-team workflow.

### 8.1 Same-network communication

Proposed workflow:

1. Multiple citizen devices and authorised rescue-team devices connect to the same Wi-Fi access point or otherwise reachable local network.
2. Internet connectivity is unavailable, while the router and local network may remain operational.
3. A citizen creates a report; the application saves it locally and queues it under an agreed policy.
4. The application discovers or connects to an authorised local communication endpoint using a discovery/addressing method that remains to be selected.
5. The report is validated and transmitted locally.
6. Other authorised devices on that reachable network can receive, validate, deduplicate, store, and acknowledge it.
7. A rescue-team device on the same local network can receive the report and record a local receipt or field update under an approved authority policy.
8. Reports and permitted updates remain queued for central synchronisation until internet access and the backend become reachable.

Local Wi-Fi and internet connectivity are different. A Wi-Fi LAN may remain usable after its internet uplink fails if the access point, power, local addressing/routing, and required endpoint remain available. Wi-Fi association alone does not guarantee peer or endpoint reachability. The workflow, endpoint, queue, and acknowledgements are **Proposed — not verified as implemented**.

### 8.2 Proposed local Wi-Fi components

The future design may define these logical responsibilities without implying that repository classes or services already exist:

- Local Wi-Fi transport adapter.
- Local device discovery or endpoint resolution.
- Authorised local communication endpoint.
- Emergency-message sender and receiver.
- Local persistent message queue.
- Message validation and deduplication.
- Acknowledgement handling.
- Expiry and retention management.
- Internet synchronisation adapter to the existing backend contract.

No Wi-Fi message schema, backend endpoint, database model, transport library, or implementation class is selected here.

### 8.3 Emergency Wi-Fi Gateway (Proposed)

An emergency gateway could be hosted by a rescue vehicle, an emergency response centre, or an authorised temporary disaster-relief communication station. This is a proposed capability only; no gateway application, hardware, operating system, database, or network library is established by the inspected source.

Proposed components are a Wi-Fi access point/hotspot; local communication service; local persistent message storage; device authentication and authorisation; message validation and deduplication; a local API or communication interface; an adapter for synchronisation with the central backend; and audit/delivery-status management. Technology selection, ownership, provisioning, and operation remain pending.

Proposed gateway workflow:

1. An authorised rescue vehicle, response centre, or temporary station activates an approved local Wi-Fi hotspot/network.
2. Nearby citizens and authorised rescue-team devices connect to that network, subject to access policy.
3. A citizen submits an SOS/report without requiring internet access; the client retains a local copy pending gateway acknowledgement.
4. The client authenticates and transmits the message to the local gateway service.
5. The gateway validates the message and identity, deduplicates it, and stores it in a bounded local queue with IDs, timestamps, expiry, and delivery/audit metadata.
6. Authorised rescue-team devices retrieve eligible reports and may return peer receipt acknowledgements or field updates under defined permissions.
7. The gateway retains eligible reports and permitted updates while central service is unavailable.
8. When internet connectivity returns, the gateway submits eligible items through an approved central API mapping and records backend responses.
9. If another authorised gateway is reachable over a supported network connection, messages may be forwarded only under configured relay, expiry, hop-limit, and deduplication policies.

A local gateway receipt acknowledgement means only that the gateway accepted or stored a message according to its local protocol. It does not mean central backend acceptance, official incident verification, rescue-team assignment, dispatch, or resolution. A rescue-team acknowledgement is likewise not proof that assistance has been dispatched.

### 8.4 Rescue-team participation and authority

Authorised rescue-team devices could join an approved local network, retrieve locally received reports, acknowledge receipt, and queue permitted status/field updates for later central synchronisation. Local authority and trust policies must prevent unauthorised devices from issuing official assignments or rescue commands merely because they joined the network. Existing backend assignment routes have their own authentication/role controls; no rescue-team local Wi-Fi client or offline authority workflow was found.

### 8.5 Multi-hop communication and relay (Future proposal)

An exploratory relay chain could be:

`Citizen A → Local Wi-Fi Gateway A → Connected Relay/Gateway B → Rescue Team`

This is future research/design, not a current network topology or delivery guarantee. A device can relay only when it has a usable route or link to the next device/network. Same-Wi-Fi membership does not itself provide multi-hop connectivity. Router client or access-point isolation may block peer traffic; firewalls, subnet boundaries, routing policy, or network segmentation may also prevent discovery or delivery. True multi-hop operation requires additional routing or relay capability and an available supported connection. Phones must not be assumed to act as unrestricted routers.

Any relay design needs configured hop and storage limits, expiry, message-ID deduplication, replay protection, bounded retries, and loop prevention. Relay records should retain provenance and transport history. A forwarding attempt must not be treated as peer receipt or backend acceptance.

### 8.6 Network security, privacy, and failures

Joining the same Wi-Fi network does not make a device trustworthy. A future design must address device and local-endpoint authentication, role-based access control, message integrity and encryption in transit, replay protection, deduplication, expiry, sensitive location protection, secure queued-message storage, and auditable relay provenance. Unauthorised devices must not issue official rescue-team commands.

| Scenario | Current evidence | Proposed handling |
|---|---|---|
| Router or gateway loses power | No local Wi-Fi communication or gateway exists in inspected source. | Retain reports on the client where local persistence succeeds; LAN delivery is unavailable until service is restored. |
| Wi-Fi remains active but internet is unavailable | Not an implemented offline messaging path. | Use only the proposed reachable local endpoint and queue items for later central sync. |
| Device disconnects from Wi-Fi | No local Wi-Fi message transport exists. | Keep pending data locally where possible and retry under an agreed bounded policy after reconnection. |
| Client isolation blocks peer communication | No device discovery/transfer implementation exists. | Surface local endpoint unavailability and fall back to queueing; do not imply reachability. |
| Different subnets prevent discovery | No local discovery mechanism exists. | Require an approved routed/discovery path or retain pending messages. |
| Rescue-team device is on another network | No cross-network relay exists. | Delivery requires a supported routed/relay connection; otherwise retain queued reports. |
| Local endpoint unavailable or storage fails | No local Wi-Fi endpoint/store exists. | Do not acknowledge durable receipt if validation/storage failed; keep sender state pending and expose failure. |
| Duplicate or expired message | No Wi-Fi message processor exists. | Deduplicate stable IDs and reject/quarantine expired messages under an agreed clock-skew policy. |
| Relay gateway goes offline | No gateway relay exists. | Bound relay state and retries; prevent loops and stop forwarding at hop/expiry limits. |
| Internet returns | Existing mobile source supports explicit individual HTTP retry; it does not call batch sync. | Submit eligible queued items through an approved API mapping and record central response separately from local receipt. |

## 9. Shared emergency-message and transport semantics

Different communication mechanisms may carry a common logical emergency message, but the canonical envelope remains unresolved. Candidate concepts—not a final schema or claims about implemented fields—include message ID, incident/client submission ID, sender/device ID and role, message type, creation/expiry timestamps, hop count and maximum hop count, origin/current transport, payload, and integrity/authentication metadata. These concepts do not define a new backend contract, database model, Wi-Fi protocol, or second competing JSON schema. Field names, required values, serialization, signing, versioning, and transport mapping remain pending.

| Mechanism | Current status | Delivery meaning |
|---|---|---|
| Internet/API synchronisation | Implemented in inspected source for individual report creation; mobile does not use the backend batch endpoint. | A client-handled successful HTTP response marks the report `serverAcknowledged`; it does not mean verified, assigned, dispatched, or resolved. |
| Bluetooth | Mock gateway exists but is not wired into app composition; production peer transfer is not implemented. | Mock `isSent` is simulated; proposed peer acknowledgement is separate from backend receipt. |
| Local Wi-Fi | Proposed; no local message endpoint or Wi-Fi transfer implementation found. | Proposed local endpoint/gateway receipt is separate from central backend acceptance. |
| Multi-hop forwarding | Future proposal requiring real routing/relay connectivity and policies. | Each peer/relay receipt and the final backend response require distinct acknowledgement records. |

Conceptual states must remain separate: saved locally; queued; sent through Bluetooth; sent through local Wi-Fi; received by another device; acknowledged by a peer or gateway; submitted to central backend; accepted/acknowledged by backend; reviewed or assigned by authority; and dispatched or resolved. Only local report state and client handling of a successful HTTP response are evidenced in current source. No Wi-Fi or multi-hop state is implemented. A peer acknowledgement does not prove an emergency authority received or accepted a report.

The new Wi-Fi proposal is not described in the listed API, database, Bluetooth protocol, sequence, component, or system architecture documents. Cross-document scope, contracts, security, data ownership, and integration updates are pending review; none of those documents was modified here.

## 10. Reliability and duplicate prevention

### Existing source-supported behavior

- Mobile reports retain a stable `clientReportId` locally and reuse it for backend `id` and `clientSubmissionId` during normal report creation.
- The backend has a unique `IncidentReport.clientSubmissionId`, checks for an existing submission, compares selected material fields, and handles a concurrent unique-key conflict by re-reading the report.
- A repeated compatible submission can receive HTTP 200 with `duplicate: true`; a newly inserted report receives HTTP 201. A materially different type/location for the same submission ID raises a conflict in the normal create path.
- Mobile retries locally selected reports sequentially. The backend batch service also processes reports sequentially, but independently per item.

### Proposed safeguards requiring design

For peer transfer, consider stable message and submission IDs, deduplication across devices, expired/stale-message rejection, hop and storage limits, bounded retry policies, integrity/authenticity checks, and clear acknowledgement states. Define conflict behavior when a message ID is reused with changed content. Define whether a peer receipt means only “stored on this device,” while backend receipt is acknowledged separately. Current source does not implement these Bluetooth safeguards, and the backend's existing idempotency check only compares type and coordinate tolerance on the initial lookup; it does not provide complete conflict detection for every report field or exactly-once semantics.

### Proposed delivery states and ACK semantics

The root proposal supplies these candidate labels; they are not current Bluetooth application states:

- `CREATED`: created locally.
- `QUEUED`: waiting to transmit.
- `SENT`: a transport send attempt was reported; this alone is not peer receipt.
- `RECEIVED_BY_DEVICE`: a receiving peer acknowledged the message.
- `SYNCED_TO_SERVER`: the backend acknowledged report storage.
- `DELIVERY_FAILED`: an attempt failed or timed out.
- `EXPIRED`: no longer eligible for delivery or relay.

These events must remain distinct: local save, queueing, attempted transfer, peer acknowledgement/storage, peer forwarding, upload attempt, successful backend response, incident verification, and assignment/dispatch. A future `ACK` message should identify the acknowledged message ID and protocol version. Transport-level send success is not application acknowledgement unless the selected implementation guarantees that meaning. Backend acknowledgement still does not imply verification, assignment, dispatch, or completed response.

## 11. Bluetooth security and privacy

No security controls for real peer transport were found because no production BLE transport was found. Before implementing one, the design should address:

- Peer/device authentication and protection against device impersonation.
- Message integrity, authenticated encryption, and key provisioning, rotation, and recovery.
- Replay and duplicate-message handling, including expiry, nonces/identifiers, and hop limits.
- Validation of received data and safe rejection of malformed or modified messages.
- Consent and platform permission behavior for discovery, nearby-device access, and location sharing.
- Minimization of incident descriptions and precise location data exposed to nearby peers.
- Retention, expiry, deletion, storage limits, and the effects of lost or shared devices.
- Clear distinction between peer receipt, durable local save, backend receipt, incident verification, and dispatch.

These are design considerations, not existing protections. The current mock gateway's simulated `isSent` result does not establish peer authentication, encryption, integrity, or receipt by another device.

## 12. Platform and operational constraints

### Repository evidence

The inspected `BluetoothGateway` interface enumerates `unsupported`, `permissionNotGranted`, `bluetoothDisabled`, and `ready` states, but the mock simply returns an in-memory availability value. No production BLE permission declarations or runtime permission flow were established by the mock implementation. The mobile location service separately checks location permissions; that is not evidence of Bluetooth permission handling. `main.dart` defaults to mock repositories on web and does not wire a Bluetooth gateway.

### General considerations for a future implementation

Actual Bluetooth behavior depends on supported operating systems/devices, permission policies, whether the operating system permits background execution, radio range, interference, battery state, and available local storage. These are general engineering constraints; the inspected source does not establish a supported production BLE platform matrix, tested range, battery profile, or background transfer behavior. Users may disable Bluetooth or revoke permissions at any time, so a future design would need clear fallback to local storage and ordinary network synchronization.

## 13. Backend integration

Bluetooth peer transfer, local storage, gateway upload, backend receipt, and backend acknowledgement are separate events:

1. A peer transfer, if later implemented, would deliver a candidate report to a receiving device; no current backend endpoint is involved at that stage.
2. A receiving device would need to validate and store it locally under an agreed queue policy; current store code persists only reports created/managed by the existing emergency repository and does not wire `ReceivedEmergencyMessage` into that repository.
3. A device with network access could map the accepted report to existing `POST /api/emergencies` (backend alias for report creation). The backend controller returns a response envelope and a new/duplicate status, and the service uses `clientSubmissionId` for retry handling.
4. The gateway/client should mark backend receipt only after processing the backend response. The mobile implementation currently marks a report `serverAcknowledged` after a successful 2xx response through `createReport`.

The backend also offers authenticated `POST /api/sync/reports` for batches of up to 50; the mobile app does not call it in the inspected revision. No new endpoint is needed to describe the existing report upload path, and no backend support for Bluetooth peers is evidenced. A server acknowledgement is not assignment, dispatch, verification, or a delivery guarantee to responders.

## 14. Failure scenarios and graceful degradation

| Scenario | Verified current behavior | Proposed handling / limitation |
|---|---|---|
| No internet / app set offline | When `_isOnline` is false, `createReport` skips HTTP and queues locally as pending. If `_isOnline` remains true but the request fails, the caught error path also marks it pending and attempts a local save. | Keep local pending state visible; retry when connectivity is available. No automatic network monitor or background retry is established. |
| Bluetooth disabled | Mock availability can be changed in memory; no production Bluetooth behavior exists. | Continue local/network reporting and explain that peer transfer is unavailable. |
| No nearby compatible device | Mock discovery emits a simulated device; no real peer discovery exists. | Retain report locally and allow later retry; no peer wait/delivery guarantee. |
| Permission denied | Mobile location service handles location permissions; no BLE permission flow is established. | Request only required permissions and allow non-Bluetooth reporting. |
| Device out of range | Not applicable to the mock; real range behavior is unimplemented. | Keep queued data and retry only under a defined, bounded policy. |
| Transfer interrupted | No Bluetooth transfer exists. | Proposed design should retain sender data until receiver/backend acknowledgements are distinguished and defined. |
| Duplicate report | Backend handles duplicate normal submissions using `clientSubmissionId`; no peer-level deduplication exists. | Use stable message/submission IDs and define duplicate/conflict handling across peers. |
| Expired report | `ReceivedEmergencyMessage` model has `expiresAt` and `isExpired`, but it is a model/interface concept; the mock does not implement relay/expiry policy. | Define expiry validation and user-visible stale-message behavior before transport implementation. |
| Storage full | File writes catch and suppress errors; caller does not receive a persistence failure signal. | Surface storage failure and avoid claiming a report is durably queued. Define capacity/eviction policy. |
| Application closed | Web memory is lost; native file data may remain if writes succeeded. No background sync is established. | On restart, reload persisted entries; design platform-specific background behavior separately. |
| Device restart | Same native/web distinction; native persistence is best-effort and web memory is lost. | Reconcile persisted reports and distinguish local save from server acknowledgement. |
| Gateway unavailable | There is no implemented Bluetooth gateway in app composition; the backend routing/weather availability is unrelated. | Continue normal individual backend retry when online; do not block report entry on an unimplemented gateway. |
| Backend unavailable | Mobile catches API errors and makes the report pending locally; a local store write can still fail silently. | Retry through the normal report endpoint; show whether persistence succeeded. |
| Invalid/corrupted message | Local JSON read errors return an empty list; no Bluetooth message receiver/validator is wired into the report store. | Validate schema/version/signature and quarantine or reject corrupt peer messages; preserve diagnostics without leaking report contents. |
| Excessive hop count | No Bluetooth relay or hop-limit enforcement exists in inspected source. | Reject or stop forwarding beyond an agreed hop limit; define how received hop counts are validated. |

## 15. Proposed test and evaluation scenarios

These are future verification scenarios, not test results. No tests were run for this documentation update.

| Category | Proposed scenarios |
|---|---|
| Protocol validation | Accept supported versions/types; safely reject unknown versions/types, malformed, oversized, or invalid-field messages. |
| Message integrity and security | Detect modified data; assess peer authentication, impersonation, replay, and untrusted-device cases against an approved threat model. |
| Peer discovery and platform compatibility | Exercise discovery/connect on supported real devices; cover Bluetooth disabled, permission denial, unsupported devices, background/foreground states, and no nearby peer. |
| Transfer reliability | Test successful transfer, interrupted transfer, timeout, out-of-range behavior, and gateway unavailability without overstating receipt. |
| Duplicate prevention | Deliver duplicate IDs and changed-content ID conflicts; verify idempotent handling at peer and backend boundaries. |
| Expiry and hop limits | Reject expired/stale messages; test clock skew, maximum hop count, and prevention of indefinite relay. |
| Offline persistence | Test storage limits/full storage, app closure/restart, and platform-specific persistence failure reporting. |
| Offline report workflow | Create in airplane mode, restart, restore connectivity, retry pending reports, and verify local save remains distinct from acknowledged receipt. |
| Timeout and duplicate retry | Simulate timeout after server storage; retry with the same submission ID and check duplicate handling without claiming exactly-once delivery. |
| Permanent failures and conflicts | Exercise invalid payload/authentication errors, stale offline edits to server-owned status, and the agreed correction/conflict policy. |
| Location and attachments | Cover denied GPS permission, stale/last-known location labeling, missing-location behavior, and photo upload failure/independent status if supported. |
| Local Wi-Fi and gateway | Test same-LAN transfer with no internet; gateway power/storage failure; device disconnection; local endpoint outage; router isolation; subnets; and rescue-team authorization. |
| Multi-hop relay | Test gateway-to-gateway connectivity, relay disconnects/loops, duplicate/replayed messages, expiry, hop limits, and eventual central sync. |
| Gateway upload | Verify accepted peer messages map through validation to the normal report endpoint; separately verify backend response handling and batch-sync integration if selected. |
| Privacy and retention | Review consent, location/data minimization, access, expiry, deletion, and logs for sensitive data exposure. |

## 16. Implementation maturity matrix

| Capability | Current evidence | Status | Limitation | Verification needed |
|---|---|---|---|---|
| Local native storage | `FileReportStore` writes JSON to a selected file. | Partially implemented | Errors are swallowed; storage is not shown encrypted or guaranteed durable. | Verify target platform paths, permissions, persistence, and failure reporting. |
| Web storage | `InMemoryReportStore` selected on web. | Implemented in source | Memory-only; lost on reload/close. | Confirm expected web behavior with product requirements. |
| Pending queue | In-memory repository list plus optional persisted report list; pending count is observable. | Partially implemented | Depends on save success and explicit repository setup; no guarantee of durable queue. | Validate queue lifecycle on supported builds. |
| Individual retry | `retrySyncReport` calls `createReport` for a selected report. | Implemented in source | Explicit call only; no automatic schedule or bounded backoff. | Identify UI/operational trigger and retry policy. |
| Backend batch-sync API | Authenticated `/api/sync/reports` and aliases; batch maximum 50. | Implemented in backend source | Batch can partially succeed; endpoint is separate from mobile retry flow. | Runtime/deployment integration not verified. |
| Mobile batch-sync integration | Mobile retries via `/api/emergencies`. | Not implemented in inspected source | Does not call batch endpoint. | Decide whether individual or batch sync is intended. |
| Bluetooth interface | `BluetoothGateway` abstract interface exists. | Implemented in source | Interface alone performs no transport. | Define lifecycle and consumers. |
| Mock Bluetooth gateway | `MockBluetoothGateway` emits simulated devices/messages and delayed send success. | Mock/simulated | No radio interaction or actual peer receipt. | Do not treat mock output as delivery. |
| Production Bluetooth transport | No implementation found in inspected refs. | Not found | No real BLE communication shown. | Select transport/platforms and implement only after design. |
| Peer discovery | Mock emits a hard-coded nearby device. | Mock/simulated | No scanning or device discovery. | Define protocol and permission behavior. |
| Peer transfer | Mock send returns success after delay. | Mock/simulated | No payload transfer to another device. | Define message framing, integrity, and failure handling. |
| Store-and-forward | No peer message is integrated with local report queue. | Proposed | No relay path or hop policy. | Define queue ownership, expiry, hop and storage limits. |
| Acknowledgement | HTTP success is mapped to local `serverAcknowledged`. | Partially implemented for backend | Mock Bluetooth “sent” is simulated; peer receipt and backend receipt are different events. | Define separate acknowledgement states for any future peer path. |
| Backend deduplication | Unique `clientSubmissionId` and report creation duplicate handling. | Implemented in backend source | No cross-peer deduplication protocol; comparison is limited. | Define stable ID and conflict rules for peer-delivered messages. |
| Encryption and peer authentication | No production peer transport/security code found. | Not implemented in inspected source | Confidentiality, integrity, and peer identity are unestablished. | Threat model, key management, and protocol review. |
| Local Wi-Fi communication/gateway | No Wi-Fi message endpoint or gateway implementation found; mobile config has a development API IP comment only. | Proposed | No local message transfer, gateway persistence, or offline rescue workflow established. | Define endpoint/network model, security, storage, authority, and central-sync mapping. |
| Multi-hop forwarding | No relay/routing implementation for emergency messages found. | Proposed | Same-network connectivity does not create a routed multi-hop path. | Define supported links, gateway interoperability, hop/loop limits, expiry, and failure behavior. |

## 17. Open technical decisions

- Bluetooth transport, supported mobile platforms, and production ownership.
- Peer discovery protocol, connection lifecycle, and permission behavior.
- Message schema, versioning, required/optional fields, and compatibility policy.
- Message expiry, stale-message rejection, hop limits, retry limits, and queue/storage limits.
- Peer identity/authentication, encryption, integrity checks, and key management.
- Peer and gateway acknowledgement semantics, including what counts as receipt or durable storage.
- Deduplication identifiers and conflict handling when repeated IDs carry changed content.
- Gateway upload behavior and mapping to the existing normal report endpoint versus backend batch-sync endpoint.
- Local queue durability, data retention/deletion, and user consent/privacy requirements.
- How invalid, malicious, or corrupted peer messages are rejected and reported.
- Whether mobile synchronization should remain individual or integrate with backend batch sync.
- Local queue schema/storage, persistence-before-upload, retry/backoff, permanent-versus-transient failure handling, and cache expiry/retention.
- Whether offline edits to existing incidents are in scope and what conflict policy protects server-owned status fields.
- Photo/evidence limits, upload/retry lifecycle, and whether attachment state is separate from report metadata.
- Last-known location labeling, stale-location handling, and missing-location behavior; the current report source's default-coordinate fallback needs owner review.
- Local Wi-Fi endpoint discovery/addressing, authorisation, client isolation/subnet support, and graceful fallback when LAN or gateway is unavailable.
- Emergency Wi-Fi Gateway hosting/ownership, hotspot access policy, local storage, authentication, audit, power resilience, and central synchronisation contract.
- Gateway-to-gateway connectivity, relay trust, transport compatibility, loop prevention, hop/expiry/storage limits, and offline field-update authority.

These decisions are unresolved in the inspected source. No Bluetooth feature is assigned to any AI/ML module. The four modules remain separate: Reinforcement Learning; User Data Analysis and Report; Rescue Prioritisation; and Central AI Integration.

**Related-document discrepancy — pending reconciliation:** `docs/project-overview/PROJECT_SCOPE.md` still describes MySQL/Prisma as proposed pending repository verification and local SQLite as proposed pending verification. The audited source revisions verify Prisma/MySQL for the backend and JSON-file native plus in-memory web storage for mobile; SQLite is not evidenced. The new local Wi-Fi and emergency gateway proposal is also absent from the listed related documents and needs cross-document review. Those documents were not changed.

## SRS decision boundary — 30 November 2026

The master SRS §20 recommends native encrypted SQLite as a future durable queue, conditional web IndexedDB, and separately evidenced peer/gateway/backend receipts. OD-04 and OD-05 are **pending**, so this reference continues to describe audited native JSON/web memory and mock Bluetooth as current source snapshots. The root [Bluetooth Protocol](../BLUETOOTH_PROTOCOL.md) is a candidate message format; [Offline Sync](../OFFLINE_SYNC.md) is a candidate user-state/retry proposal. No real-device delivery or guaranteed eventual synchronization follows from either proposal.

## 18. References

- [System Architecture](../architecture/SYSTEM_ARCHITECTURE.md)
- [Component Diagram](../architecture/COMPONENT_DIAGRAM.md)
- [Sequence Diagrams](../architecture/SEQUENCE_DIAGRAMS.md)
- [API Documentation](API_DOCUMENTATION.md)
- [Database Documentation](DATABASE_DOCUMENTATION.md)
- [Security Documentation](SECURITY.md)
- [Software Requirements Specification](../project-overview/SRS.md)
- [Project Scope](../project-overview/PROJECT_SCOPE.md)

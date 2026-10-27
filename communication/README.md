# Member 3 README --- Bluetooth Communication & Offline Message Relay

> **Audience:** Member 3 of the Disaster Management System team\
> **Purpose:** Explain your responsibilities, the complete project, the
> Bluetooth/offline communication design, integration contracts, testing
> plan, and how to use an AI coding assistant effectively.\
> **Status:** Proposed implementation guide. Confirm shared contracts
> with the team before treating any example as final.

------------------------------------------------------------------------

## 1. Full project summary

We are building a **Disaster Management System** to help citizens report
emergencies and help rescue teams coordinate responses. Disasters may
damage roads and interrupt mobile networks, internet access, or
electricity. The system must work as reliably as possible under these
conditions and must clearly communicate what is known, what is pending,
and what has actually been delivered.

### Main capabilities

1.  **Citizen emergency reporting:** People create reports containing an
    incident type, description, severity, time, GPS coordinates, and
    optionally a photo.
2.  **Offline local storage:** The mobile app saves reports on the
    device when the internet is unavailable. It queues them for later
    synchronization.
3.  **Bluetooth communication:** Nearby compatible devices may exchange
    emergency messages directly without internet. A device may relay an
    eligible message to another device, allowing it to travel farther
    over time.
4.  **Nearby assistance:** Users may offer help. An offer is not the
    same as accepted help, help in progress, or a confirmed resolution.
5.  **Central backend:** Node.js + Express with MySQL + Prisma stores
    and coordinates reports once devices can reach the server.
6.  **Road conditions and routing:** Users/responders may report blocked
    roads. Member 4 builds dynamic A\* routing first and may later test
    reinforcement learning against that baseline.
7.  **Rescue coordination:** Authorized operators can assign incidents
    to rescue teams and track progress.
8.  **Weather/disaster alerts:** The system can show alerts from
    approved official sources, with source and freshness information.
9.  **Government/rescue dashboard:** A Next.js dashboard allows
    authorized staff to view incidents, road conditions, alerts, teams,
    and assignments.

### Team architecture

``` text
Member 1: Flutter Citizen App
  - Report form, GPS, map, local SQLite, offline UI
  - Calls backend APIs when internet is available
  - Uses the Bluetooth module through an agreed interface
             |
             | HTTPS/JSON when online
             v
Member 2: Node.js + Express Backend ---- MySQL + Prisma
  - Validate/store reports, sync retries, statuses, weather APIs
             ^
             |
Member 5: Next.js Dashboard
  - Displays incidents and coordinates authorized response

Member 3: Bluetooth / Offline Communication
  Phone A <---- Bluetooth ----> Phone B <---- Bluetooth ----> Phone C
  - Local message queue, acknowledgements, deduplication, expiry, relay
  - Does not require the central server for a nearby device exchange

Member 4: Python Routing Service
  - Road graph, dynamic A*, road closures, optional later RL experiment
```

**Your ownership:** Bluetooth communication between compatible devices,
the transport-independent message protocol, local outgoing/incoming
queues or the interface to Member 1's local storage, message validation,
acknowledgements, deduplication, expiry, controlled relaying, and
real-device tests.

**You do not own:** the main Flutter screens, backend database/API
implementation, route algorithm, or dashboard. Coordinate with Members 1
and 2 so the Bluetooth module can be integrated without inventing
separate data formats.

------------------------------------------------------------------------

## 2. Your mission

Build a small, testable module that allows nearby compatible devices to
exchange emergency messages without relying on internet connectivity.

The module should: - discover compatible nearby devices when the
operating system permits it; - establish a connection and send/receive
protocol messages; - validate every received message; - keep a message
queued if delivery is not possible; - distinguish local queueing,
Bluetooth sending, device receipt, and server synchronization; - use
acknowledgements that clearly state what they confirm; - prevent
duplicate processing; - reject expired messages and messages that exceed
the permitted relay count; - avoid infinite message loops; - relay only
eligible message types under agreed rules; - avoid leaking unnecessary
private data; - expose a clean interface for Member 1's Flutter app; -
provide message metadata that Member 2's backend can process safely; -
include automated tests and real-device test instructions.

### Definition of done

Your part is ready for integration when: 1. Two physical, supported
devices can exchange a test message without internet. 2. The receiver
validates and stores/queues the message according to the agreed design.
3. The sender can distinguish a failed attempt from a confirmed
Bluetooth receipt. 4. Sending the same message again does not create a
duplicate logical record. 5. Expired and malformed messages are rejected
safely. 6. A relayed message retains its original ID, origin metadata,
creation time, and expiry. 7. Relay limits prevent unlimited loops. 8.
The module can be called from Member 1's Flutter app through a
documented interface. 9. Tests cover connection failure, retries,
duplicate messages, expiry, malformed input, and permission denial. 10.
Known platform limitations are documented honestly.

------------------------------------------------------------------------

## 3. Read the shared documentation first

Read these files from the shared repository:

1.  `docs/ARCHITECTURE.md` --- overall system design and module
    boundaries.
2.  `docs/BLUETOOTH_PROTOCOL.md` --- message envelope, message types,
    acknowledgement semantics, expiry, and relay rules.
3.  `docs/OFFLINE_SYNC.md` --- local persistence and later
    synchronization.
4.  `docs/API.md` --- backend contract and what happens when a message
    is uploaded.
5.  `docs/STATUS_LIFECYCLE.md` --- incident status, Bluetooth delivery
    status, sync status, and assistance status.
6.  `docs/SECURITY_AND_PRIVACY.md` --- trust boundaries and privacy
    rules.
7.  `docs/TESTING.md` --- shared failure scenarios.
8.  `docs/DATABASE_SCHEMA.md` --- useful context for the fields the
    backend will store.

These are proposed specifications. If a required field or behavior is
unclear, ask the team and update the relevant document before
implementation. Do not silently create a different protocol.

### Core contract rules

-   Keep one agreed message-envelope format.
-   Do not invent message types or change status names independently.
-   Preserve the original message ID through every relay.
-   Use a separate ID for each transmission attempt only if the protocol
    needs one; do not replace the logical message ID.
-   Keep the source/origin separate from the immediate sender/relay.
-   Use UTC ISO 8601 timestamps in serialized messages, unless the
    shared contract specifies another format.
-   Set and enforce a maximum message size.
-   Agree on the coordinate representation before exchanging location
    data.
-   Clearly document which message types may be relayed.
-   A Bluetooth acknowledgement must never be interpreted as a
    backend/server acknowledgement.

------------------------------------------------------------------------

## 4. Reality check: Bluetooth limitations

Bluetooth is not a universal offline internet connection. Its behavior
depends on the phone, operating system, permissions, radio mode, app
lifecycle, and selected Bluetooth technology.

### Important distinctions

-   **Bluetooth Classic** and **Bluetooth Low Energy (BLE)** have
    different capabilities and APIs.
-   A phone may not be discoverable all the time.
-   iOS and Android impose different restrictions on discovery,
    background execution, and advertising.
-   Browser Bluetooth support is limited and is not a reliable
    foundation for a disaster app that must work in the background.
-   A device may need the app open, permissions granted, Bluetooth
    enabled, and sometimes location-related permissions enabled
    depending on platform/API.
-   Bluetooth range and reliability vary with walls, crowds,
    interference, phone models, and battery state.
-   A phone-to-phone relay is a prototype capability, not guaranteed
    delivery across a city.
-   Bluetooth communication is not automatically encrypted or
    trustworthy merely because devices are nearby. Use secure transport
    capabilities and application-level validation where appropriate.
-   Do not claim that the app will work during every network outage or
    on every phone until tested.

### Practical scope recommendation

To finish early, implement a **small real-device proof of concept
first**, preferably Android-to-Android if that is the easiest supported
test setup. Then integrate it with the Flutter application and expand
platform support only after the team confirms feasibility.

Before choosing a package/library, verify: 1. Current maintenance and
platform support. 2. Whether it supports the exact phone-to-phone mode
required. 3. Android/iOS permissions and restrictions. 4. Whether the
required behavior works while the app is foregrounded, backgrounded, or
terminated. 5. Whether it can transfer the required payload size. 6.
Whether it can acknowledge receipt and recover from interrupted
connections.

Do not assume that a library supporting BLE scanning can automatically
transfer arbitrary messages between two phones. Confirm the exact
transport pattern.

------------------------------------------------------------------------

## 5. Choose and isolate the transport

The protocol should not depend on a specific Bluetooth library. Keep a
transport adapter behind a stable interface so the message logic can be
tested without radio hardware.

A conceptual interface might look like this:

``` text
BluetoothTransport
  start()
  stop()
  discoverNearbyDevices()
  connect(deviceId)
  disconnect(deviceId)
  sendBytes(deviceId, bytes)
  onBytesReceived(callback)
  onConnectionStateChanged(callback)
```

This is conceptual pseudocode, not a finalized Dart API. Member 1 and
Member 3 must agree on actual names, types, error handling, and
lifecycle.

### Separate responsibilities

-   **Transport layer:** scan/connect/send/receive using the selected
    library.
-   **Protocol layer:** serialize/parse the agreed envelope and validate
    fields.
-   **Message service:** deduplicate, queue, expire, acknowledge, and
    relay messages.
-   **Storage adapter:** persist pending and received messages, either
    in the agreed shared local SQLite database or a clearly separated
    module store.
-   **Flutter integration layer:** exposes safe methods and state to the
    mobile UI.

Avoid mixing Flutter widget code, Bluetooth callbacks, serialization,
database writes, and relay policy in one file.

### Suggested folder structure

Coordinate this with the shared repo and Member 1 before creating it:

``` text
communication/
├── README.md
├── protocol/
│   ├── envelope.schema.json       # if JSON Schema is used
│   ├── message_types.md
│   └── examples/
├── mobile/
│   └── README.md                  # integration notes if Dart code lives here
├── src/
│   ├── transport/
│   ├── protocol/
│   ├── services/
│   ├── queue/
│   ├── relay/
│   ├── validation/
│   └── types/
├── tests/
│   ├── unit/
│   ├── integration/
│   └── fixtures/
└── docs/
    └── DEVICE_TESTING.md
```

If the Bluetooth library must live inside the Flutter app, place its
Dart code in the agreed `mobile-app/` location instead of maintaining a
separate package that the app cannot import. The top-level
`communication/` folder may then contain protocol documentation, test
fixtures, and transport-independent logic. **Agree on the physical code
location before implementing.**

------------------------------------------------------------------------

## 6. Message envelope and types

Follow `docs/BLUETOOTH_PROTOCOL.md` as the source of truth. The
following is a conceptual example, not a final schema:

``` json
{
  "protocolVersion": 1,
  "messageId": "stable-unique-logical-message-id",
  "messageType": "INCIDENT_REPORT",
  "createdAt": "2026-10-27T10:30:00Z",
  "expiresAt": "2026-10-27T12:30:00Z",
  "originDeviceId": "pseudonymous-origin-id",
  "hopCount": 0,
  "payload": {
    "incidentType": "FLOOD",
    "severity": "HIGH",
    "description": "Water has covered the road"
  }
}
```

Do not use this sample verbatim until the team confirms field names,
allowed values, payload requirements, maximum sizes, and privacy rules.

### Potential message categories

Agree on a small initial set, for example: - `INCIDENT_REPORT` -
`ROAD_CONDITION_REPORT` - `ASSISTANCE_OFFER` (only if the team agrees it
is safe and useful to relay) - `ACK` - `SYNC_HINT` or another explicit
synchronization-related message if needed

Do not automatically relay every message. User profiles, authentication
tokens, private conversations, and unnecessary personal information
should not be broadcast to nearby devices.

### Validation requirements

On receipt, validate at least: - supported protocol version; - known
message type; - stable message ID format and length; - required
fields; - maximum serialized size; - valid timestamps and expiry; -
coordinate ranges, if location is included; - allowed severity/type
values; - hop count within the configured limit; - payload schema for
that message type; - any required integrity/authentication metadata.

Reject invalid messages without crashing. Log only safe metadata; do not
log sensitive payloads unnecessarily.

------------------------------------------------------------------------

## 7. Message lifecycle and acknowledgements

The team status document includes proposed Bluetooth delivery states
such as:

-   `CREATED`
-   `QUEUED`
-   `SENT`
-   `RECEIVED_BY_DEVICE`
-   `RELAYED`
-   `SYNCED_TO_SERVER`
-   `DELIVERY_FAILED`
-   `EXPIRED`

Confirm exact meanings in `docs/STATUS_LIFECYCLE.md`. These are delivery
states, not incident verification states.

### Example lifecycle

``` text
Message created
     |
     v
Persisted in local outgoing queue
     |
     v
Bluetooth send attempted
     |
     +---- failure/timeout ----> keep queued and retry under policy
     |
     v
Receiver validates message
     |
     v
Receiver persists/deduplicates message
     |
     v
Receiver sends receipt acknowledgement
     |
     v
Sender records RECEIVED_BY_DEVICE
     |
     +---- receiver may relay eligible message to another device
     |
     +---- receiver later uploads report when internet is available
                                      |
                                      v
                              Backend confirms server sync
```

### Critical acknowledgement rule

An ACK should define exactly what it confirms. Prefer acknowledging
receipt only after the receiver has validated and persisted the message.
If the message is merely read into memory but not saved, the receiver
must not claim durable receipt.

-   Bluetooth ACK: a compatible device accepted/persisted the message
    under the agreed protocol.
-   Backend acknowledgement: the central server accepted/persisted the
    report.
-   Rescue confirmation: an authorized responder or trusted process
    confirms the relevant action.

These are different events. Do not collapse them into one "delivered"
status.

------------------------------------------------------------------------

## 8. Queueing, retries, deduplication, and expiry

### Outgoing queue

-   Persist messages before attempting to send.
-   Keep a message queued if no compatible device is found.
-   Use bounded retries and sensible delays; do not loop continuously
    and drain battery.
-   Record last-attempt time and a safe error category where useful.
-   Remove or archive expired messages according to the agreed retention
    policy.
-   Do not mark a message as delivered just because the Bluetooth API
    returned success for writing bytes.

### Incoming queue

-   Parse and validate before processing.
-   Persist a valid message before acknowledging it as durably received.
-   Deduplicate by stable logical message ID.
-   Keep track of processing state so a crash/restart does not
    repeatedly apply side effects.
-   Apply message-type-specific policy before displaying or relaying.
-   Keep the original creation/expiry metadata through relay.

### Deduplication

The receiver needs a persistent deduplication record or equivalent
durable mechanism. An in-memory set alone is insufficient because it
disappears when the app restarts.

When a duplicate arrives: - do not create a second logical incident; -
if appropriate, send an ACK for the already persisted message; - do not
repeat notifications or other side effects without policy; - do not
reset its original expiry time.

### Expiry and relay limit

-   Reject expired messages according to the protocol's time policy.
-   Never refresh `createdAt` or `expiresAt` simply to make an old
    message appear new.
-   Enforce a configured maximum hop count.
-   Increment the hop count only as specified by the shared protocol.
-   Do not relay a message to a peer known to have already received it,
    if that information is available.
-   Set limits for queue size, message size, and relay frequency.
-   Device clocks may be wrong; use conservative, documented handling
    for implausible timestamps.

------------------------------------------------------------------------

## 9. Store-and-forward relay behavior

A store-and-forward relay lets a device receive a message, retain it,
and offer it to another compatible device later. This can help a message
move beyond the first Bluetooth connection, but delivery is never
guaranteed.

### Proposed flow

1.  Device A creates a report and stores it locally.
2.  A connects to nearby compatible device B.
3.  B receives the message, validates it, and persists it.
4.  B acknowledges receipt only after the required persistence condition
    is met.
5.  B later encounters device C.
6.  If the message is still valid and eligible for relay, B sends it to
    C.
7.  C validates, persists, deduplicates, and acknowledges it.
8.  If any device later gains internet, the appropriate app/backend sync
    process uploads the report.
9.  The backend acknowledgement is stored separately from Bluetooth
    acknowledgements.

### Relay policy decisions to agree with the team

-   Which message types may be relayed?
-   Maximum hop count?
-   Maximum message age?
-   Maximum number of stored messages?
-   How long to retain delivered/expired message IDs for deduplication?
-   What should happen when a device is nearly out of storage?
-   Can a report be relayed if its source is unverified?
-   How should conflicting reports be displayed?
-   Which fields are allowed in relay payloads?
-   Is any authenticity/signature mechanism required for the prototype?

The first version should be simple and conservative. Do not build a
complicated routing protocol between phones before a basic two-device
send/receive flow works.

------------------------------------------------------------------------

## 10. How the Bluetooth module connects to Member 1's Flutter app

Member 1 owns the citizen app UI and offline SQLite integration. You own
the communication service and must coordinate the public interface.

Agree on: - package and folder location; - actual Dart types and method
names; - how the app requests scanning and stops scanning; -
permission-denied and Bluetooth-disabled states; - how outgoing messages
enter the queue; - how received messages are exposed to the UI/local
database; - how the UI observes queue/delivery states; - which component
owns each SQLite table; - how cancellation, disposal, and app lifecycle
work; - whether the first version only supports Android; - how the app
distinguishes local, Bluetooth, and backend states.

### Conceptual public API

The following method names are examples only:

``` text
initialize()
startDiscovery()
stopDiscovery()
sendMessage(message)
getPendingMessages()
getRecentReceivedMessages()
retryPendingMessages()
getCommunicationStatus()
dispose()
```

Define the actual interface with Member 1 before implementing it. Do not
have both members independently create competing tables or message
models.

### UI states the app should be able to show

-   Bluetooth unavailable/disabled
-   Permission required/denied
-   Searching for nearby devices
-   No compatible devices found
-   Sending/attempting delivery
-   Received by a nearby device
-   Waiting for a relay opportunity
-   Waiting for internet/server sync
-   Synced to server
-   Failed/retry pending
-   Expired

Use clear language. For example, "Received by a nearby device" is more
honest than "Emergency services notified."

------------------------------------------------------------------------

## 11. How the module connects to Member 2's backend

Bluetooth does not need the central server to exchange messages between
nearby devices. When internet access becomes available, the Flutter app
or another agreed component submits eligible stored reports to Member
2's backend.

Coordinate with Member 2 on: - the API request schema; - how original
message ID/client submission ID maps to the backend idempotency key; -
how relayed reports identify their source channel; - how timestamps are
preserved; - how expired messages are treated; - how duplicate arrivals
from multiple devices are handled; - what the backend response means; -
whether the server stores a relay path or only origin/source metadata.

**Important:** Do not create a second, incompatible backend payload just
for Bluetooth. Use the shared incident data model and transform the
envelope to the backend API format in one clearly owned location.

------------------------------------------------------------------------

## 12. Security and privacy

A nearby device is not automatically trusted. Attackers may send fake
messages, replay old reports, impersonate devices, or flood a queue.

### Minimum safeguards

-   Validate all incoming messages.
-   Enforce size, rate, queue, hop, and expiry limits.
-   Treat incoming descriptions and fields as untrusted text.
-   Never execute content received over Bluetooth.
-   Never include passwords, API tokens, private keys, or session
    cookies in messages.
-   Minimize exact personal data and do not broadcast a user's live
    location unless the feature and consent model explicitly require it.
-   Prefer pseudonymous device identifiers rather than exposing hardware
    identifiers.
-   Use authenticated/encrypted transport features when supported and
    appropriate.
-   Consider application-level integrity/authenticity for critical
    messages; document limitations if the prototype does not implement
    cryptographic verification.
-   Do not present unverified relayed reports as official or verified.
-   Keep source, verification, and freshness indicators.
-   Protect local stored data according to the agreed mobile privacy
    design.
-   Avoid verbose logs containing location or full report payloads.
-   Provide safe behavior when permission is denied or Bluetooth is
    disabled.
-   Do not let message parsing failures crash the app.
-   Do not claim a message reached rescuers or authorities unless the
    backend confirms it.

Bluetooth receipt alone cannot prove that a report is true. The app and
dashboard should retain the unverified state until an authorized process
verifies it.

------------------------------------------------------------------------

## 13. Development plan: implement in this order

### Stage 0 --- Confirm feasibility and contracts

1.  Read the shared docs listed in Section 3.
2.  Talk to Member 1 about the Flutter integration point.
3.  Confirm the first supported platform/device pair.
4.  Choose the exact Bluetooth library/transport after checking its
    capabilities.
5.  Agree on the envelope, message types, ACK semantics, maximum size,
    expiry, hop count, and storage ownership.
6.  Write down known platform limitations.

**Deliverable:** agreed protocol and a short proof-of-concept plan.

### Stage 1 --- Two-device proof of concept

1.  Create a tiny sender and receiver test flow.
2.  Discover/connect between two physical devices using the chosen
    transport.
3.  Send a small text/JSON test message.
4.  Receive and validate it.
5.  Return a clear acknowledgement.
6.  Test with internet disabled on both devices.
7.  Document exactly which devices/OS versions were tested.

**Deliverable:** real-device send/receive works without internet in the
supported test setup.

### Stage 2 --- Protocol and validation

1.  Implement serialization/deserialization.
2.  Validate required fields, types, versions, size, timestamps, and
    expiry.
3.  Reject malformed or unsupported messages safely.
4.  Add protocol fixtures and unit tests.
5.  Confirm the format with Members 1 and 2.

**Deliverable:** transport-independent protocol code with tests.

### Stage 3 --- Durable queue and deduplication

1.  Persist outgoing messages before sending.
2.  Persist incoming messages before durable ACK.
3.  Add stable message IDs and duplicate detection.
4.  Add retry/backoff and expiry.
5.  Test process restart and lost ACK scenarios.
6.  Coordinate local database ownership with Member 1.

**Deliverable:** message handling survives retries and app restarts
within documented platform limits.

### Stage 4 --- Controlled relay

1.  Add a bounded relay queue.
2.  Relay only approved message types.
3.  Enforce hop count and expiry.
4.  Avoid known duplicate relay attempts where feasible.
5.  Test a three-device sequence A → B → C.
6.  Confirm origin ID and timestamps are preserved.

**Deliverable:** a controlled store-and-forward demonstration with three
compatible devices, if hardware is available.

### Stage 5 --- Flutter integration

1.  Expose the agreed public interface.
2.  Provide permission/connection/delivery states.
3.  Integrate with Member 1's UI and SQLite model.
4.  Confirm offline reports can enter the Bluetooth queue.
5.  Confirm received reports appear with source and verification labels.
6.  Test app lifecycle and permission denial.

**Deliverable:** the mobile app can use the Bluetooth module without
duplicating UI or persistence logic.

### Stage 6 --- Backend sync integration

1.  Agree with Member 2 on mapping IDs and payload fields.
2.  Test a received/relayed report being uploaded when internet returns.
3.  Verify duplicate arrivals do not create duplicate backend incidents.
4.  Keep Bluetooth receipt and server sync separate.
5.  Test backend outage and retry behavior.

**Deliverable:** offline reports can move from device-to-device
communication into the central system when connectivity returns.

### Stage 7 --- Hardening and documentation

1.  Test malformed, oversized, stale, duplicate, and unauthorized
    messages.
2.  Test connection interruption, no peers, radio disabled, and
    permissions denied.
3.  Document supported platforms and limitations.
4.  Update `docs/BLUETOOTH_PROTOCOL.md`, `docs/OFFLINE_SYNC.md`, and
    `docs/TESTING.md` if the team approves changes.
5.  Submit a focused pull request and share test evidence.

------------------------------------------------------------------------

## 14. GitHub workflow

Use the team's shared repository and work on an agreed branch, for
example:

``` bash
git clone YOUR_SHARED_REPOSITORY_URL
cd disaster-management
git switch -c feature/bluetooth-offline
git status
```

Make small changes and commit them:

``` bash
git add communication/
git commit -m "feat(bluetooth): add message envelope validation"
git push -u origin feature/bluetooth-offline
```

Then open a pull request into `main` and include: - what changed; - the
platform/device setup; - tests run; - real-device results; -
limitations; - any contract changes requiring review.

If the Bluetooth Dart implementation belongs under `mobile-app/`, stage
that agreed path instead of `communication/`.

### Git safety rules

-   Do not commit credentials, private keys, personal reports, or real
    users' location history.
-   Do not rewrite shared contracts without coordinating with affected
    members.
-   Do not merge generated code without reading it and running tests.
-   Keep the transport library and platform-specific code isolated.
-   Do not delete another member's code to make your branch compile.

------------------------------------------------------------------------

## 15. AI assistant context: paste this into any AI tool

Your AI may not know the earlier project discussion. Paste the following
summary and attach the shared docs relevant to the task.

``` text
PROJECT: Disaster Management System

We are five team members building a prototype to help citizens report emergencies and coordinate disaster response during disasters, including times when internet/mobile data is unavailable.

TEAM:
1. Member 1: Flutter/Dart citizen mobile app, GPS, UI, local SQLite and offline UI.
2. Member 2: Node.js + Express backend, MySQL + Prisma, APIs, duplicate-safe synchronization and weather integration.
3. Member 3 (me): Bluetooth/offline device communication, message protocol, durable queues, acknowledgements, deduplication, expiry, bounded store-and-forward relay, tests.
4. Member 4: Python routing using NetworkX and dynamic A* initially; optional RL experiment later.
5. Member 5: Next.js government/rescue dashboard, integration tests and demo.

MAIN FEATURES:
- Emergency reports with type, description, severity, timestamp, location and optional photo.
- Local offline saving and later synchronization to the backend.
- Bluetooth message exchange between compatible nearby devices without internet.
- Controlled store-and-forward relay, subject to expiry and hop limits.
- Nearby assistance offers with separate offer/acceptance/progress/completion states.
- Road closures, dynamic routes, rescue team assignments and official-source weather alerts.
- Dashboard for authorized operators.
- Status/freshness indicators; never claim delivery, verification, or rescue without evidence.

MY ROLE:
Build the Bluetooth/offline communication component. Coordinate its interface and storage ownership with Member 1, message format and sync semantics with Member 2, and shared tests/docs with Member 5.

RULES:
1. Read docs/BLUETOOTH_PROTOCOL.md, docs/OFFLINE_SYNC.md, docs/STATUS_LIFECYCLE.md, docs/API.md, docs/SECURITY_AND_PRIVACY.md, and docs/TESTING.md when supplied.
2. The shared docs are the contract. Do not invent or silently change fields, message types, states, or interfaces.
3. First verify the selected Bluetooth library supports the exact phone-to-phone mode needed. Do not assume browser Bluetooth or a BLE scanning package solves message transfer.
4. Build and test a real-device two-phone proof of concept before implementing complex relay behavior.
5. Separate transport, protocol parsing/validation, durable queue, deduplication, relay policy, and Flutter UI integration.
6. Preserve the logical message ID, origin, creation time, and expiry through relays.
7. Enforce size, rate, expiry, and hop limits. Prevent infinite relay loops.
8. Persist a valid incoming message before acknowledging durable receipt.
9. Bluetooth receipt is not server sync. Server sync is not report verification. Report verification is not proof of rescue.
10. Treat all received content as untrusted. Do not broadcast secrets or unnecessary personal data.
11. Coordinate database/table ownership with Member 1. Do not build a competing local storage system without agreement.
12. Make small changes, add tests, and explain platform permissions and limitations.
13. If repository files are not supplied, do not pretend to have read them.
14. Before large changes, list planned files and decisions. Ask about missing contracts rather than guessing.
15. After implementation, summarize changed files, setup/run/test commands, real devices tested, assumptions, and limitations.

TASK FOR THIS SESSION:
[Replace with one small task, e.g. "Review the current repository and propose the smallest Android-to-Android Bluetooth proof of concept. Do not edit files yet."]
```

------------------------------------------------------------------------

## 16. Suggested prompts for your AI assistant

Use one prompt at a time. Provide the relevant shared docs whenever
possible.

### Prompt 1 --- Check feasibility first

``` text
I am Member 3, responsible for Bluetooth/offline communication. Inspect the supplied repository and docs. Do not edit files yet. Identify the current mobile framework, existing Bluetooth code, supported platforms, and the shared message contract. Evaluate candidate Bluetooth libraries for the exact phone-to-phone communication requirement. List Android/iOS permissions and limitations. Do not claim a library works unless its actual capabilities are supported by evidence. Recommend the smallest real-device proof of concept.
```

### Prompt 2 --- Design the protocol

``` text
Read docs/BLUETOOTH_PROTOCOL.md, docs/OFFLINE_SYNC.md, and docs/STATUS_LIFECYCLE.md. Compare the current protocol with the project needs. Identify missing or contradictory decisions about message IDs, origin vs relay, timestamps, expiry, hop limits, ACK meaning, deduplication, payload size, and allowed message types. Do not change code yet. Produce a short list of decisions for team approval.
```

### Prompt 3 --- Implement the first send/receive test

``` text
Implement only a minimal two-device Bluetooth send/receive proof of concept for the agreed platform and chosen library. First list the files to change and required permissions. Send a small test message, validate it, and return an explicit acknowledgement. Keep the implementation isolated from the full UI and backend. Add a manual test guide. Do not implement multi-hop relay yet. Do not claim it works on physical devices unless it has actually been tested there.
```

### Prompt 4 --- Add message validation

``` text
Implement serialization and validation for the exact agreed message envelope. Validate protocol version, message type, ID, size, required payload fields, timestamps, expiry, coordinates if present, and hop count. Invalid data must fail safely without crashing. Add unit tests using valid, malformed, oversized, unsupported-version, expired, and invalid-coordinate fixtures. Do not alter the shared contract without approval.
```

### Prompt 5 --- Add durable queue and duplicate handling

``` text
Read docs/OFFLINE_SYNC.md and docs/BLUETOOTH_PROTOCOL.md. Implement the agreed durable outgoing/incoming queue and deduplication strategy. Persist a valid incoming message before sending a durable-receipt ACK. Repeated delivery must not create duplicate logical messages or repeat unsafe side effects. Add tests for app restart, duplicate arrival, lost ACK, expiry, retry, and queue limits. Coordinate local database ownership with Member 1 rather than creating conflicting tables.
```

### Prompt 6 --- Add bounded relay

``` text
Implement store-and-forward relay only after the two-device flow and durable queue tests pass. Relay only approved message types. Preserve original message ID, origin, creation time and expiry. Enforce the agreed hop limit, message size, queue limit, and expiry rules. Prevent infinite loops. Add a simulated A-to-B-to-C test and a physical-device test guide. Do not claim guaranteed delivery.
```

### Prompt 7 --- Integrate with Flutter

``` text
Read the current Flutter code and the agreed Member 1 interface. Integrate the Bluetooth service without duplicating UI, models, or SQLite ownership. Expose clear communication states: unavailable, permission required, scanning, queued, sent, received by nearby device, awaiting server sync, synced to server, failed, and expired as appropriate. Ensure the UI does not label Bluetooth receipt as emergency services notification. Add tests and document platform limitations.
```

### Prompt 8 --- Security review

``` text
Review the Bluetooth/offline module against docs/SECURITY_AND_PRIVACY.md. Check malformed and oversized payloads, replayed/expired messages, duplicate IDs, relay loops, flooding, location privacy, secrets, logging, permissions, and unverified reports. Report risks first, then implement only agreed fixes with tests. Clearly state any security properties the prototype does not provide.
```

------------------------------------------------------------------------

## 17. Testing checklist

### Real-device connectivity

-   [ ] Two supported physical devices can discover/connect using the
    selected transport.
-   [ ] A small message can be sent with internet disabled.
-   [ ] Receiver validates and persists it.
-   [ ] ACK is returned only at the documented stage.
-   [ ] Bluetooth disabled/permission denied/no peer cases show a clear
    state.
-   [ ] Connection interruption does not crash the app.
-   [ ] Device/OS versions and foreground/background behavior are
    recorded.

### Protocol

-   [ ] Valid message is parsed.
-   [ ] Unknown protocol version is handled safely.
-   [ ] Unknown message type is rejected or safely ignored according to
    policy.
-   [ ] Malformed JSON/payload does not crash the app.
-   [ ] Oversized message is rejected.
-   [ ] Invalid coordinates/timestamps are rejected.
-   [ ] Expired messages are not relayed.
-   [ ] Original ID and origin survive relays.

### Queue/retry

-   [ ] Outgoing message is persisted before transmission.
-   [ ] Failed attempts leave a retryable queued message.
-   [ ] Duplicate arrivals do not create duplicate records.
-   [ ] Process restart does not erase pending messages unexpectedly.
-   [ ] Lost ACK followed by retry is safe.
-   [ ] Queue limits are enforced.
-   [ ] Retries do not continuously drain the battery.

### Relay

-   [ ] A message can move A → B → C in a supported test setup.
-   [ ] Hop count is incremented according to the protocol.
-   [ ] Relay limit is enforced.
-   [ ] Expiry remains unchanged.
-   [ ] Duplicate relay loops are limited.
-   [ ] Only approved message types are relayed.

### Integration and privacy

-   [ ] Member 1 can call the agreed interface.
-   [ ] Storage ownership is unambiguous.
-   [ ] Member 2 accepts the mapped report according to the backend
    contract.
-   [ ] Bluetooth receipt and server sync are separate statuses.
-   [ ] Unverified relayed reports remain visibly unverified.
-   [ ] No secrets or unnecessary location data are broadcast/logged.
-   [ ] Documentation matches tested behavior.

------------------------------------------------------------------------

## 18. What to do first

To avoid wasting time, follow this exact order:

1.  Read the shared Bluetooth, offline sync, status, API, security, and
    testing documents.
2.  Agree with Member 1 on where the Dart code will live and who owns
    local storage.
3.  Verify the selected transport/library supports real phone-to-phone
    messaging.
4.  Make a two-physical-device proof of concept with internet disabled.
5.  Add protocol validation and acknowledgement semantics.
6.  Add durable queues and deduplication.
7.  Add bounded store-and-forward relay.
8.  Integrate with the Flutter app.
9.  Integrate later upload with Member 2's backend.
10. Run failure/security tests and document the actual supported
    platform.

**Do not start with multi-hop relay or background operation.** Those are
harder than basic send/receive and vary across mobile platforms. Prove
the smallest useful capability first, then extend it.

**Your goal is a dependable, bounded, testable offline communication
component---not a promise that every emergency message will always reach
every device or rescue team.**

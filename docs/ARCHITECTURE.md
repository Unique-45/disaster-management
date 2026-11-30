# System Architecture — Disaster Management System

**Documentation role (30 November 2026):** Preserved initial architecture and team plan. [System Architecture](architecture/SYSTEM_ARCHITECTURE.md) owns the current source-snapshot/target view; [master SRS](project-overview/SRS.md) §§2.2.1, 16 and 21 govern proposed release scope and development responsibility. The first working route workflow, five-member assignments, SQLite, automatic sync and Bluetooth below are historical proposals, not approved or verified capability. OD-01 and OD-04 remain pending.

**Document status:** Initial design  
**Audience:** All five project members  
**Purpose:** Explain the complete system, its modules, technologies, and how the modules communicate.

> This is the initial proposed design as recorded historically. If a change affects another module, discuss it with the affected members and update this document through a reviewed pull request.

## 1. Project Overview

The Disaster Management System helps citizens report emergencies and helps authorized responders coordinate assistance during disasters.

The system aims to support:

- Emergency reporting with incident type, severity, description, location, time, and optional photo.
- Offline report storage on the citizen's phone.
- Automatic synchronization when internet connectivity returns.
- Bluetooth communication between nearby compatible devices when internet access is unavailable.
- Assistance offers from nearby users.
- Incident monitoring through a government/rescue dashboard.
- Last-known location tracking with timestamps and appropriate permissions.
- Weather alerts from approved sources.
- Dynamic route calculation when roads are reported blocked.
- Rescue-team coordination.
- Reinforcement learning (RL) experiments for routing, evaluated against a conventional baseline.

**Safety principle:** The system must not claim that a message was delivered, an incident was verified, a route is safe, or a rescue was completed unless the relevant confirmation exists.

## 2. Project Goals

### First working version

This was the original demonstration sequence. The proposed first usable release is the connected reporting and authority scope in the master SRS §2.2.1; routing belongs to a later phase unless OD-01 approves otherwise.

The first end-to-end version should allow the team to demonstrate this workflow:

1. A citizen creates an emergency report.
2. The app saves the report locally.
3. The app submits the report to the backend when internet is available.
4. The backend validates and stores the report.
5. The dashboard displays the report to an authorized user.
6. An authorized operator updates the report's status.
7. The mobile app retrieves permitted status updates.
8. The routing module returns a route or a clear no-route response.

### Features to add in later stages

- Bluetooth discovery and message exchange between compatible devices.
- Store-and-forward relaying, if feasible and tested.
- More robust offline conflict handling.
- Weather alert integration.
- Assistance coordination and rescue-team allocation.
- RL-based routing experiments.

Do not make RL a requirement for the first working application. Implement and test a conventional A* routing baseline first.

## 3. Technology Stack

| Component | Technology | Responsibility |
|---|---|---|
| Citizen mobile app | Flutter and Dart | Emergency reporting, local storage, location and citizen-facing UI |
| Local mobile storage | SQLite | Store reports and pending synchronization records |
| Backend API | Node.js and Express | Validate requests, enforce business rules and coordinate services |
| Database | MySQL with Prisma | Store reports, users/roles, road closures, assistance and assignments |
| Government/rescue dashboard | Next.js | Display incidents, maps, alerts and team information |
| Routing service | Python, NetworkX and A* initially | Calculate routes and account for road closures |
| RL experiments | Python and suitable RL libraries | Compare RL with the conventional routing baseline |
| Map display | Leaflet and an approved map-data provider | Display incidents and routes |
| Bluetooth | Mobile-compatible Bluetooth implementation | Exchange messages between nearby compatible devices |
| Weather integration | Backend adapter for an approved source | Retrieve and normalize weather alerts |

The team must check external providers' terms, access requirements, rate limits and attribution rules before integrating map or weather services.

## 4. High-Level Architecture

```text
                CITIZEN MOBILE APP
                   Flutter/Dart
                        |
             +----------+----------+
             |                     |
       Internet available      Offline mode
             |                     |
             v                     v
       Node.js Backend        Local SQLite
             |                Pending Sync
             v                     |
          MySQL DB             Bluetooth
             |                     |
       +-----+------+        Nearby compatible
       |            |        devices, if supported
       v            v
   Routing API   Weather API
       |
       v
 Dynamic A* / RL experiment

           GOVERNMENT/RESCUE DASHBOARD
                       Next.js
                          |
                          v
                  Node.js Backend
```

This diagram is conceptual. Exact deployment details may change, but the interfaces between modules must be documented.

## 5. Historical Responsibilities of Team Members

The assignments below record the earlier team plan. SRS §21 describes Codex as the current development agent and reserves high-impact approvals to the project owner.

### Member 1 — Citizen Mobile App
- Build the Flutter application.
- Create emergency-reporting screens.
- Collect incident type, description, severity, optional photo and permitted location.
- Save reports locally using SQLite.
- Show synchronization state and data freshness.
- Call the agreed backend API.
- Display permitted incident and weather information.
- Integrate the agreed Bluetooth interface.
- Test offline behaviour, app restarts and denied permissions.

### Member 2 — Backend, Database and Weather
- Build the Node.js/Express API.
- Implement MySQL tables using Prisma.
- Validate requests and enforce authorization.
- Implement report, status, road-closure, assistance and read APIs.
- Support safe retries and duplicate prevention.
- Integrate an approved weather source.
- Keep API documentation consistent with the implementation.

### Member 3 — Bluetooth and Offline Communication
- Prototype Bluetooth communication on real supported devices early.
- Implement discovery, message exchange, acknowledgements, retries, deduplication and expiry as feasible.
- Follow the agreed Bluetooth message format.
- Distinguish sent, received, relayed and server-synchronized messages.
- Coordinate integration with Members 1 and 2.
- Document platform and background-operation limitations.

### Member 4 — Routing, Rescue Coordination and RL
- Build the road graph and conventional A* baseline.
- Represent road closures and avoid blocked edges.
- Return a route or a clear no-route/error result.
- Coordinate the routing interface with Member 2.
- Implement basic rescue allocation after core incident handling works.
- Run RL experiments in a simulation and compare results with the baseline.
- Keep hard safety constraints independent of the learned reward function.

### Member 5 — Dashboard and Integration Testing
- Build the Next.js dashboard.
- Display authorized reports, locations, road closures, weather alerts and assignments as features become available.
- Use the agreed backend API.
- Coordinate integration tests.
- Test complete workflows and failure cases.
- Maintain testing instructions and demo steps.

### Team Leader
- Maintain the shared repository and documentation.
- Coordinate decisions affecting multiple modules.
- Review pull requests before merging.
- Ensure interface changes are discussed and documented.
- Keep a working end-to-end version available during development.

## 6. Main Data Flows

### 6.1 Online emergency report

1. Citizen enters incident details.
2. The app validates basic inputs and creates a stable report ID.
3. The app submits the report to the backend.
4. The backend validates the request and permissions.
5. The backend stores the report and acknowledges it.
6. The dashboard retrieves and displays the report according to access permissions.

### 6.2 Offline emergency report

1. Citizen creates a report without internet.
2. The app saves it locally with a synchronization state such as `PENDING_SYNC`.
3. The app does not claim that the server has received the report.
4. When internet returns, the app submits the report using the same report ID.
5. The backend handles retries without creating duplicate reports.
6. After a valid acknowledgement, the app marks the report as synchronized.

### 6.3 Bluetooth exchange

1. A compatible device creates an emergency message.
2. It attempts to send the message using the agreed protocol.
3. The receiver validates the message and checks its expiry and ID.
4. The receiver acknowledges receipt when supported.
5. Relaying is allowed only according to the protocol.
6. A device with internet may later submit an eligible message to the backend.

Bluetooth receipt does not mean the backend has received or verified the report.

### 6.4 Road closures and routing

1. A road closure is reported or received from an approved source.
2. The system records its source, timestamp and verification/freshness status.
3. The routing service receives a route request and applicable closure data.
4. It returns a route or a clear no-route response.
5. The UI presents the result as a calculated suggestion, not a guarantee of safety.

## 7. Common Design Rules

- The backend is the source of truth for server-managed incident records.
- Locally created records use stable IDs so retries do not create duplicates.
- The app must handle missing or denied GPS permission.
- Store the time of a location fix and distinguish current from last-known location.
- Protect location information with appropriate permissions and access controls.
- Treat user reports and Bluetooth messages as unverified until assessed.
- Keep synchronization, incident, verification, delivery and assistance statuses separate.
- Label stale, expired, unknown and offline data clearly.
- Use UTC ISO 8601 timestamps in API payloads.
- For coordinate arrays, use `[longitude, latitude]`. For named fields, use `latitude` and `longitude`.
- Never commit secrets to GitHub.
- Do not commit real private user data or local databases containing personal information.
- Prefer small, testable pull requests.
- Build the basic system first and add advanced features incrementally.

## 8. Integration Strategy

1. Agree on architecture, API fields and status values.
2. Implement a minimal report API and database table.
3. Connect the mobile report form to the API.
4. Display reports on the dashboard.
5. Add offline storage and synchronization.
6. Test Bluetooth on real devices and integrate it.
7. Add road closures and routing.
8. Add weather integration and rescue coordination.
9. Compare RL against the routing baseline.
10. Run end-to-end, failure, privacy and usability tests.

Mock data may be used during independent development, but it must be clearly labelled. A mock test does not prove that two real modules have integrated successfully.

## 9. Definition of Done

A feature is ready for review when:
- Its behaviour and changed files are described.
- Relevant tests have been run.
- Documentation is updated if a shared contract changed.
- Expected errors are handled.
- No credentials or real private data are committed.
- Remaining limitations are documented.
- The pull request has been reviewed and approved before merging into `main`.

## 10. Decisions to Finalize

The team must agree on:
- Authentication and role permissions.
- Final API endpoint list and schemas.
- Database relationships and data-retention rules.
- Mobile platforms supported for Bluetooth.
- Bluetooth message size, expiry, relay limits and security.
- Approved weather source and access method.
- Map-data source and attribution.
- Road graph source and closure-verification policy.
- Routing evaluation metrics and RL experiment design.
- Deployment environment and secret management.
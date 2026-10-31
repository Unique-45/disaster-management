# Backend Foundation & Database (Stage 0 & Stage 1)

This service provides the TypeScript + Express backend foundation and Prisma-managed MySQL database layer for the Disaster Management System.

## Requirements

- Node.js LTS (Node.js 20 or newer recommended)
- npm
- MySQL Server 8.0+

## Setup & Configuration

From this directory (`backend/`):

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and set your MySQL database connection:
   ```env
   PORT=3000
   NODE_ENV=development
   DATABASE_URL="mysql://<user>:<password>@localhost:3306/disaster_management"
   ```

3. **Generate Prisma Client:**
   ```bash
   npm run prisma:generate
   ```

4. **Run database migrations:**
   ```bash
   npm run prisma:migrate
   ```
   *(Creates database tables, foreign keys, enums, unique constraints, and indexes)*

5. **Seed development database:**
   ```bash
   npm run db:seed
   ```
   *(Populates clean, synthetic demo users, teams, incidents, status history, road closures, assistance offers, assignments, and weather alerts)*

## Run

```bash
npm run dev
```

The service listens on `http://localhost:3000` by default. Verify it with:
```bash
curl http://localhost:3000/api/health
```

For production build & run:
```bash
npm run build
npm start
```

## Test

```bash
npm test
```

## Database Schema (Prisma)

The Prisma schema is defined at `prisma/schema.prisma` and implements all entities from `docs/DATABASE_SCHEMA.md`:
- `User`: Citizens, responders, operators, admins.
- `IncidentReport`: Citizen emergency reports with stable client-generated submission IDs (`clientSubmissionId @unique`).
- `IncidentStatusHistory`: Immutable audit trail of incident status changes.
- `RoadClosure`: Blocked/damaged road segments and conditions.
- `AssistanceOffer`: Offers of nearby mutual aid.
- `RescueTeam`: Formal response teams and capabilities.
- `RescueAssignment`: Official incident assignments given to rescue teams.
- `WeatherAlert`: Normalized meteorological and disaster warnings with source metadata and freshness.

---

# Member 2 README --- Backend, Database, APIs & Weather Integration

> **Audience:** Member 2 of the Disaster Management System team\
> **Purpose:** This document explains what to build, how it connects to
> the other members' work, and how to use an AI coding assistant without
> creating integration problems.\
> **Status:** This is the proposed implementation guide. Shared
> contracts must be checked against the team's current `docs/` files
> before code is written.

------------------------------------------------------------------------

## 1. First, understand the complete project

We are building a **Disaster Management System** that helps people
report emergencies and helps rescue teams and authorities coordinate a
response.

During a disaster, internet access, mobile networks, electricity, and
roads may fail. The system must therefore distinguish between
information saved on a user's device, information exchanged with nearby
devices, and information successfully received by the central server.

### Main system capabilities

1.  **Citizen emergency reporting**
    -   A citizen creates an incident report with incident type,
        description, severity, time, and GPS coordinates.
    -   A photo may be attached when available.
    -   Reports should have unique IDs and clear verification/status
        information.
2.  **Offline-first mobile operation**
    -   The mobile app can save reports locally when internet access is
        unavailable.
    -   Reports are queued and synchronized when connectivity returns.
    -   The backend must tolerate retries and duplicate submissions
        safely.
3.  **Nearby communication over Bluetooth**
    -   Compatible nearby devices may exchange emergency messages
        without internet.
    -   Messages can be queued and relayed, subject to expiry, duplicate
        prevention, and security checks.
    -   Bluetooth delivery does **not** mean that the central server
        received the report.
4.  **Nearby assistance**
    -   People may offer help to a person in need.
    -   An offer, acceptance, help in progress, and completed assistance
        are separate states.
    -   An offer must not be presented as a confirmed rescue.
5.  **Road conditions and dynamic routing**
    -   Users or authorized responders may report blocked/damaged roads.
    -   The routing module calculates routes using a road graph and
        dynamic A\* first.
    -   A later reinforcement-learning (RL) experiment may compare its
        results with the A\* baseline.
6.  **Rescue-team coordination**
    -   Authorized users can assign incidents to rescue teams and track
        assignment progress.
    -   Assignment and incident status must be recorded clearly.
7.  **Weather and official alerts**
    -   The system can display weather/disaster warnings from authorized
        sources.
    -   Source, issue time, expiry time, and freshness must be retained.
    -   Never invent a warning or imply that a third-party feed is
        official unless verified.
8.  **Government/rescue dashboard**
    -   The web dashboard shows incidents, maps, statuses, road
        closures, weather alerts, teams, and assignments.
    -   The dashboard calls the backend API; it must not connect
        directly to the production database.

### Team architecture

``` text
Flutter Citizen Mobile App (Member 1)
        |
        | HTTPS/JSON API when online
        v
Node.js + Express Backend (Member 2) ---- MySQL + Prisma
        |                                  central database
        |
        +---- Weather-source integration
        |
        +---- Routing service API -------- Python / NetworkX / A* (Member 4)
        |
        +---- APIs for rescue dashboard --- Next.js (Member 5)

Nearby compatible phones <---- Bluetooth ----> Nearby compatible phones
                         (Member 3)

Mobile local SQLite stores reports and pending actions while offline.
The mobile app syncs them to the backend when connectivity returns.
```

**Your ownership:** Node.js/Express backend, central MySQL database and
Prisma schema/migrations, core APIs, sync-safe server behavior, weather
integration, validation, and backend tests.

**You do not own:** Flutter screen implementation, low-level Bluetooth
transport, the Python route algorithm, or the Next.js dashboard UI. You
must define stable interfaces with those members and provide API
documentation and sample responses.

------------------------------------------------------------------------

## 2. Your mission as Member 2

Build a backend that acts as the **trusted central coordination layer**
when connectivity is available.

Your backend should: - accept and validate reports; - store central
records in MySQL; - return predictable JSON responses; - safely handle
retries from offline devices; - expose incidents and status history to
authorized users; - manage road-condition reports and assistance
offers; - support rescue-team and assignment data; - retrieve,
normalize, and expose weather alerts; - support routing requests through
an agreed service contract; - enforce authentication, authorization,
validation, and audit logging; - provide useful errors and tests so
other members can integrate independently.

### Definition of done

Your part is ready for integration when: - another developer can run the
backend using documented steps; - database migrations work on a clean
development database; - API request and response examples match
`docs/API.md`; - mobile and dashboard developers can use the API without
guessing field names; - retrying the same client submission does not
create duplicate incidents; - server-side status changes are validated
and recorded; - weather data carries its source and freshness
metadata; - tests cover normal, invalid, duplicate, unauthorized, and
failure cases; - secrets are not committed to GitHub; - the README
explains how to configure and run the service.

------------------------------------------------------------------------

## 3. Read the shared project documents first

Before coding, open the repository's `docs/` folder and read:

1.  `docs/ARCHITECTURE.md` --- system components and their
    responsibilities.
2.  `docs/API.md` --- agreed endpoints and JSON contracts.
3.  `docs/STATUS_LIFECYCLE.md` --- allowed statuses and transitions.
4.  `docs/DATABASE_SCHEMA.md` --- proposed entities and relationships.
5.  `docs/OFFLINE_SYNC.md` --- client IDs, retries, idempotency, and
    synchronization.
6.  `docs/ROUTING_CONTRACT.md` --- interface with Member 4's routing
    service.
7.  `docs/SECURITY_AND_PRIVACY.md` --- privacy and access-control rules.
8.  `docs/TESTING.md` --- minimum test scenarios.
9.  `docs/BLUETOOTH_PROTOCOL.md` --- useful context for messages that
    may arrive after offline Bluetooth relaying.

These documents are initial specifications, not proof that a feature has
already been implemented. If two documents conflict, **do not silently
choose one**. Raise the conflict with the team, agree on a decision,
update the relevant document, and then implement it.

### Important contract rules

-   Treat the shared API document as the source of truth.
-   Do not invent new endpoint paths or change field names
    independently.
-   Use consistent names for incident IDs, timestamps, coordinates, and
    statuses.
-   Use ISO 8601 timestamps in UTC for server/API timestamps, unless the
    contract explicitly says otherwise.
-   Agree whether coordinates are represented as
    `{ "latitude": ..., "longitude": ... }` or GeoJSON
    `[longitude, latitude]`. Do not mix the two formats.
-   Return a consistent error format.
-   Document any intentional contract change and inform the mobile,
    dashboard, and routing members before merging it.

------------------------------------------------------------------------

## 4. Recommended technology stack

Use the following stack unless the team has already agreed to a
different one:

  -----------------------------------------------------------------------
  Area                    Recommendation          Purpose
  ----------------------- ----------------------- -----------------------
  Runtime                 Node.js LTS             Run the backend

  Language                TypeScript preferred;   Backend implementation
                          JavaScript acceptable   
                          if the team has agreed  

  HTTP framework          Express                 REST APIs

  Database                MySQL                   Central persistent data

  ORM and migrations      Prisma                  Database access and
                                                  schema management

  Validation              Zod or another agreed   Validate request bodies
                          validation library      and query parameters

  Authentication          An agreed secure        Identify users and
                          authentication approach roles

  Testing                 Node test               API and service tests
                          runner/Jest/Vitest plus 
                          Supertest, depending on 
                          setup                   

  Environment config      `.env` for local        Store local
                          development             configuration without
                                                  committing secrets

  API documentation       `docs/API.md`,          Keep integration
                          optionally OpenAPI      contracts explicit
  -----------------------------------------------------------------------

Keep the first implementation small. Do not introduce microservices,
message brokers, Kubernetes, or complex infrastructure unless a
demonstrated requirement justifies it.

------------------------------------------------------------------------

## 5. Suggested backend folder structure

Coordinate this with the shared repository before creating files. A
practical starting point is:

``` text
backend/
├── README.md
├── package.json
├── package-lock.json
├── tsconfig.json                  # if using TypeScript
├── .env.example
├── .gitignore
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── src/
│   ├── app.ts                     # configure Express and middleware
│   ├── server.ts                  # start listening
│   ├── config/
│   │   └── env.ts
│   ├── middleware/
│   │   ├── authenticate.ts
│   │   ├── authorize.ts
│   │   ├── errorHandler.ts
│   │   └── notFound.ts
│   ├── routes/
│   │   ├── health.routes.ts
│   │   ├── incidents.routes.ts
│   │   ├── roadConditions.routes.ts
│   │   ├── assistance.routes.ts
│   │   ├── rescueTeams.routes.ts
│   │   ├── assignments.routes.ts
│   │   ├── weather.routes.ts
│   │   └── sync.routes.ts
│   ├── controllers/
│   ├── services/
│   ├── repositories/
│   ├── validators/
│   ├── integrations/
│   │   ├── weather/
│   │   └── routing/
│   ├── utils/
│   └── types/
└── tests/
    ├── unit/
    ├── integration/
    └── fixtures/
```

This is a suggested layout, not a reason to create empty files for every
possible feature immediately. Start with health checks and incident
reporting, then add modules as their contracts are agreed.

### Responsibility of each layer

-   **Routes:** connect URL + HTTP method to middleware/controller.
-   **Controllers:** translate HTTP requests into service calls and
    format responses.
-   **Services:** implement business rules and coordinate database
    operations.
-   **Repositories:** encapsulate database queries where useful.
-   **Validators:** validate external input before business logic.
-   **Integrations:** isolate external weather and routing services.
-   **Middleware:** authentication, authorization, request IDs, and
    centralized errors.
-   **Tests:** verify business rules and API behavior.

Do not put all database queries, validation, and business logic in one
enormous route file.

------------------------------------------------------------------------

## 6. Database design: proposed entities

Follow `docs/DATABASE_SCHEMA.md` and make the final Prisma schema agree
with the team. The entities below describe the intended domain; they are
not a demand to implement everything on day one.

### Core entities

1.  **User**
    -   Internal ID
    -   Display name or other minimum required profile information
    -   Role, such as citizen, responder, or administrator
    -   Authentication-related fields appropriate to the chosen auth
        method
    -   Created/updated timestamps
2.  **IncidentReport**
    -   Server-side ID
    -   Client-generated stable ID / idempotency key
    -   Reporter reference when available
    -   Incident type
    -   Description
    -   Severity
    -   Latitude and longitude, or the team's agreed coordinate
        representation
    -   Reported-at time and server-received time
    -   Optional media reference
    -   Incident status and verification status
    -   Source channel, such as app, sync, or relayed message, where
        useful
    -   Created/updated timestamps
3.  **IncidentStatusHistory**
    -   Incident reference
    -   Previous status and new status
    -   Actor who made the change, where known
    -   Time and optional reason
    -   Supports an audit trail rather than silently overwriting history
4.  **RoadClosure / RoadCondition**
    -   Location or affected road segment
    -   Condition type and description
    -   Report source and verification state
    -   Observed-at time, expiry/freshness metadata, and status
5.  **AssistanceOffer**
    -   Incident reference
    -   Offerer reference or suitable privacy-preserving identifier
    -   Type of help offered and optional message
    -   Offer status and timestamps
    -   Do not expose a helper's private details to everyone by default
6.  **RescueTeam**
    -   Team identifier/name
    -   Capability or team type
    -   Availability/status
    -   Location only if operationally necessary and authorized
    -   Last update time
7.  **RescueAssignment**
    -   Incident and team references
    -   Assignment status
    -   Assigned-by and assigned-at information
    -   Acknowledgement/progress/completion timestamps as needed
8.  **WeatherAlert**
    -   Source/provider identifier
    -   External alert ID when available
    -   Alert type, region/geometry, severity, and message
    -   Issued-at, starts-at, and expires-at times when provided
    -   Last fetched/updated time
    -   Freshness/status and source attribution

### Data-model rules

-   Use proper foreign keys and appropriate indexes.
-   Enforce uniqueness for stable client submission IDs where the design
    allows it.
-   Store timestamps consistently.
-   Keep report status, verification status, sync status, Bluetooth
    delivery status, and freshness as **different concepts**. A central
    backend record normally does not need to copy a mobile-only
    `LOCAL_ONLY` state as if it were a server incident status.
-   A report being stored is not proof it is verified.
-   A weather alert being stored is not proof it is current.
-   A helper offering assistance is not proof that the person was
    reached.
-   A team assignment is not proof the team acknowledged it.
-   Avoid storing unnecessary sensitive data.
-   Do not store image binaries in MySQL by default. Use an agreed
    file/object-storage strategy and store a protected
    reference/metadata in MySQL. For an early prototype, document any
    temporary local or development-only approach.

------------------------------------------------------------------------

## 7. API design and integration rules

**The exact endpoint list and field names must match `docs/API.md`.**
The route names below are examples of logical areas, not permission to
implement a conflicting API.

Likely API areas: - Health/status check - Create and list incident
reports - Retrieve an incident by ID - Update an incident through a
validated status transition - Submit road-condition/closure reports -
Create and update assistance offers - List rescue teams and manage
assignments - Retrieve weather alerts - Synchronize pending mobile
submissions - Request route calculation through the agreed routing
service

### Example: incident submission

The precise body must match the shared API contract. Conceptually, a
submission may contain:

``` json
{
  "clientSubmissionId": "stable-client-generated-id",
  "incidentType": "FLOOD",
  "description": "Water has covered the road",
  "severity": "HIGH",
  "location": {
    "latitude": 28.6,
    "longitude": 77.2
  },
  "reportedAt": "2026-10-27T10:30:00Z"
}
```

This is an illustrative example only. Confirm the project's actual enum
values, coordinate structure, required fields, and timestamps in
`docs/API.md` before using it.

### Response requirements

Successful responses should: - use predictable JSON; - return the server
incident ID and current accepted status; - distinguish a new record from
a previously accepted duplicate when useful; - include timestamps as
documented; - avoid leaking private information.

Error responses should: - use a consistent shape, for example an agreed
`code`, safe `message`, and optional field-level `details`; - use
meaningful HTTP status codes; - avoid stack traces or secrets in
production responses; - be documented so mobile and dashboard developers
can handle errors.

### HTTP semantics

Use standard semantics consistently: - `400` for malformed input where
appropriate; - `401` for missing/invalid authentication; - `403` for
authenticated users lacking permission; - `404` for
unavailable/nonexistent resources; - `409` for conflicts where
appropriate; - `422` for semantically invalid input if the team chooses
this convention; - `429` for rate limiting; - `500` for unexpected
server errors; - `503` when a required dependency is temporarily
unavailable.

The team should settle on one validation/error convention and document
it.

------------------------------------------------------------------------

## 8. Offline synchronization: one of your most important responsibilities

The mobile app must be usable when there is no internet. Member 1 will
store reports locally in SQLite and manage the local pending queue.
Member 3 may receive or relay Bluetooth messages. Your backend must
accept delayed submissions safely.

### Required behavior

1.  A client creates a stable unique submission ID **before** the first
    upload attempt.
2.  The client saves the report locally.
3.  When internet is available, the client submits the report with that
    same ID.
4.  If the server accepts it, the server returns the canonical incident
    ID and status.
5.  If the response is lost, the client may retry the same submission.
6.  The server recognizes the repeated ID and does not create a second
    incident.
7.  If the same ID is reused with materially different data, reject it
    as a conflict or handle it using the explicitly agreed policy.
8.  The client marks its item synced only after a valid server
    acknowledgement.
9.  Failed submissions remain retryable and receive useful error
    information.
10. Old or expired relayed messages are handled according to the shared
    protocol and policy.

### Implementation guidance

-   Use a database uniqueness constraint for the idempotency/client ID;
    an application-level "check then insert" alone is not enough under
    concurrent requests.
-   Use transactions where multiple related records must be created
    consistently.
-   Do not rely on an in-memory set to detect duplicates; it disappears
    when the server restarts.
-   Return the same canonical record for a safe repeat submission, or
    use the exact behavior documented in the API contract.
-   Record source and received timestamps when useful, but do not
    silently replace the original report time with the server receive
    time.
-   Do not assume client device time is perfectly accurate.
-   Protect the sync endpoint against oversized payloads, malicious
    data, and abuse.
-   Do not claim that the backend can sync while the device is offline;
    the client must retry when connectivity returns.

### Test cases you must cover

-   First submission creates one record.
-   Same submission ID sent twice creates only one record.
-   Simultaneous duplicate submissions still create only one record.
-   Server commits a record but the client times out; retry remains
    safe.
-   Same ID with conflicting content follows documented behavior.
-   Invalid coordinates or missing required fields are rejected.
-   Expired relayed messages follow the agreed policy.
-   A failed database transaction does not leave partial related
    records.

------------------------------------------------------------------------

## 9. Weather and official alert integration

Start with **one approved source** and a clearly documented fallback.
Before using a provider, check its official access instructions, terms,
authentication requirements, rate limits, and data attribution rules. Do
not assume a public endpoint is stable or unrestricted.

### Suggested integration flow

``` text
Scheduled fetch or authorized refresh
            |
            v
Weather provider adapter
            |
            v
Parse and validate source response
            |
            v
Normalize into internal WeatherAlert model
            |
            v
Store/update alert with provider ID and timestamps
            |
            v
Expose alert through backend API
            |
            v
Mobile app and dashboard display source + freshness
```

### Keep provider-specific logic isolated

Create an adapter/service for each provider rather than mixing provider
response fields into every API controller. The internal model should be
stable even if a provider's JSON changes.

Keep, where available: - source name/ID; - provider alert ID; - alert
category/severity; - affected region or geometry; - issue/start/expiry
times; - last successful fetch time; - validation/freshness status; -
source URL or attribution metadata when permitted.

### Failure and freshness rules

-   If the provider is unavailable, do not fabricate new alerts.
-   A failed refresh must not make old data appear newly issued.
-   Preserve the original issue time and last-fetch time separately.
-   Mark alerts stale/expired according to the documented policy.
-   Do not display an old warning as live without a visible stale
    indicator.
-   Do not remove a valid alert merely because one refresh failed.
-   If source data cannot be parsed safely, log a sanitized error and
    avoid publishing a malformed alert.
-   Use retries with backoff and respect provider rate limits.
-   Do not expose API keys to the mobile app or dashboard.

For an Indian disaster-management demo, the team may evaluate official
sources such as the India Meteorological Department and NDMA's SACHET
alert system, but Member 2 must verify current official
integration/access instructions before selecting and implementing a
provider.

------------------------------------------------------------------------

## 10. Routing service integration

Member 4 owns the route algorithm. You own the backend boundary that
lets the rest of the system request a route if the team decides the
backend should proxy/orchestrate it.

Agree with Member 4 on: - service URL/configuration; - request/response
schema; - coordinate order and units; - road closure inputs and
freshness; - timeout behavior; - error/no-route representation; -
whether the service is called directly by the client or through the
backend; - authentication or internal network protections.

### Reliability requirements

-   Do not let a route-service outage crash incident reporting.
-   Use timeouts and safe error handling.
-   Do not return a fake route as if it were computed.
-   Distinguish "no route found" from "routing service unavailable."
-   Do not claim a route is safe merely because the algorithm returned
    it.
-   Route results should disclose data freshness and limitations where
    appropriate.
-   The routing module must enforce safety constraints independently of
    any RL reward.

------------------------------------------------------------------------

## 11. Authentication, authorization, and privacy

This is a disaster-management application. Bad data, data leakage, or
false claims can harm people.

### Minimum rules

-   Validate all incoming request data on the server.
-   Authenticate protected operations.
-   Check permissions on every sensitive action, not only in the
    frontend.
-   Define who can verify/reject reports, assign teams, close roads, or
    mark incidents resolved.
-   Never trust a role value supplied in a request body.
-   Do not expose phone numbers, exact personal location history,
    private photos, or identity data to every dashboard user.
-   Avoid logging tokens, passwords, private photo URLs, or unnecessary
    precise location data.
-   Keep secrets in environment configuration or a secrets manager;
    commit only `.env.example`.
-   Add request-size limits and rate limiting appropriate to the
    prototype.
-   Treat Bluetooth-relayed content as untrusted input, just like
    internet input.
-   Use parameterized ORM/database operations; never build SQL by
    concatenating user input.
-   Log important administrative/status changes without recording
    excessive personal data.
-   Use HTTPS in deployed environments.
-   Define a retention/deletion policy for sensitive information.
-   Do not make a real emergency service or official government service
    claim unless the project is formally authorized for that role.

### Role-based examples

The exact role names and permissions must be agreed in the shared
documents. For example: - Citizen: submit a report and see permitted
public/own report information. - Responder: view assigned incidents and
update permitted progress states. - Verifier/operator: review reports
and manage permitted road-condition data. - Administrator: manage
users/teams and authorized system configuration.

These are examples, not a final permission matrix. Document and test the
actual policy.

------------------------------------------------------------------------

## 12. Development order: build in small, testable stages

**Do not try to implement every feature in one AI prompt or one huge
pull request.**

### Stage 0 --- Contract and environment

1.  Join the shared GitHub repository.
2.  Read the shared documents listed in Section 3.
3.  Confirm the API, statuses, and database fields with the team.
4.  Confirm Node.js version and package manager.
5.  Confirm the MySQL development database is available.
6.  Add a `.env.example`; do not commit real credentials.
7.  Create the backend folder and a minimal runnable server.

**Deliverable:** a service that starts and has a health endpoint.

### Stage 1 --- Database foundation

1.  Create the initial Prisma schema for users (as needed), incidents,
    and status history.
2.  Add constraints and indexes.
3.  Create and run migrations on a development database.
4.  Add a documented seed script with fake demo data only.
5.  Test the schema from a clean database.

**Deliverable:** database setup and migrations work for another
teammate.

### Stage 2 --- First end-to-end workflow

1.  Implement incident creation and incident retrieval using the shared
    API contract.
2.  Validate required fields and coordinates.
3.  Store records through Prisma.
4.  Add authentication/authorization appropriate to the team's current
    setup.
5.  Add duplicate-safe submission IDs.
6.  Add unit and integration tests.
7.  Share sample requests/responses with Member 1 and Member 5.

**Deliverable:** a mobile developer can submit a report and the
dashboard developer can retrieve it from the same backend.

### Stage 3 --- Status, road conditions, assistance

1.  Implement status transition rules from `docs/STATUS_LIFECYCLE.md`.
2.  Save status history.
3.  Add road-condition/closure endpoints.
4.  Add assistance offer lifecycle endpoints.
5.  Add rescue team and assignment endpoints according to agreed
    priorities.
6.  Test permission checks and invalid transitions.

**Deliverable:** the backend prevents unauthorized or invalid status
changes.

### Stage 4 --- Offline sync and relayed reports

1.  Verify client-generated IDs and idempotency behavior with Member 1.
2.  Verify relayed message/source metadata with Member 3.
3.  Implement safe retry/duplicate handling.
4.  Decide how conflicts and expired messages are handled.
5.  Test lost responses and repeated uploads.

**Deliverable:** the same offline report can be retried without creating
duplicate incidents.

### Stage 5 --- Weather integration

1.  Select an authorized provider after checking its current access
    rules.
2.  Implement a provider adapter and normalized internal model.
3.  Save provider identifiers and relevant timestamps.
4.  Add freshness/expiry behavior and safe failure handling.
5.  Add tests with fixture responses; do not depend on a live provider
    for every automated test.

**Deliverable:** the mobile app and dashboard can show source-labelled
weather alerts with freshness information.

### Stage 6 --- Routing integration

1.  Agree on the routing contract with Member 4.
2.  Implement a small service/client adapter with timeouts.
3.  Map errors consistently.
4.  Test success, no-route, timeout, malformed response, and
    service-unavailable cases.

**Deliverable:** routing integration is isolated and does not break core
report APIs.

### Stage 7 --- Integration and handoff

1.  Run the shared test plan.
2.  Confirm Member 1 and Member 5 can use the latest API.
3.  Test role permissions and data privacy.
4.  Update API and setup docs to match the real implementation.
5.  Demonstrate the workflow from report creation to dashboard
    visibility.
6.  Record known limitations honestly.

------------------------------------------------------------------------

## 13. GitHub workflow

Work mainly inside `backend/` and any shared documentation changes you
coordinate.

Example workflow:

``` bash
git clone YOUR_SHARED_REPOSITORY_URL
cd disaster-management
git switch -c feature/backend-foundation

# Make small changes, then inspect them
git status
git diff

git add backend/
git commit -m "feat(backend): add health endpoint"

git push -u origin feature/backend-foundation
```

Then open a pull request to `main`, describe what changed, list tests
run, and ask for review. Use the repository's actual branch policy. Do
not commit directly to `main` unless the team has explicitly agreed to
that workflow.

### Git safety rules

-   Never commit `.env`, passwords, API keys, private user data, or real
    emergency records.
-   Keep changes focused so conflicts are easy to resolve.
-   If changing a shared API or status, update the relevant docs and
    notify affected members.
-   Do not overwrite another member's work to resolve a conflict without
    understanding the change.
-   Review generated AI code before committing it.
-   Use fake test data, not real people's personal information.

------------------------------------------------------------------------

## 14. How to use an AI coding assistant effectively

The AI assistant you use may not know this project's earlier
conversations. **Give it the project summary and the relevant shared
documents at the start of each new task.** If it supports project-level
instructions or files, add the project summary and the
API/database/status contracts there.

### Paste this project context into your AI assistant

``` text
PROJECT: Disaster Management System

We are a team of five building a prototype to help citizens report emergencies and help responders coordinate disaster response. The system must account for poor or unavailable internet.

ARCHITECTURE:
- Citizen mobile app: Flutter/Dart (Member 1)
- Backend REST API: Node.js + Express (Member 2)
- Central database: MySQL + Prisma (Member 2)
- Nearby offline messaging: Bluetooth module (Member 3)
- Routing: Python + NetworkX + dynamic A* initially; RL experiment later (Member 4)
- Government/rescue dashboard: Next.js (Member 5)
- Mobile offline storage: SQLite
- Shared code repository: one GitHub monorepo

MAIN FEATURES:
- Emergency reports with incident type, description, severity, timestamp, location, optional photo
- Offline local saving and retry-safe synchronization when internet returns
- Bluetooth exchange/relay of emergency messages between compatible devices
- Nearby assistance offers with separate offer/acceptance/progress/completion states
- Road-condition reports and dynamic route calculations
- Rescue teams and incident assignments
- Official-source weather/disaster alerts with freshness metadata
- Dashboard for authorized operators/responders

MY ROLE:
I am working on Member 2: backend, database, API contracts, synchronization-safe ingestion, weather integration, validation, and backend tests.

IMPORTANT RULES:
1. Read the supplied docs/API.md, docs/STATUS_LIFECYCLE.md, docs/DATABASE_SCHEMA.md, docs/OFFLINE_SYNC.md, docs/ROUTING_CONTRACT.md, docs/SECURITY_AND_PRIVACY.md, and docs/TESTING.md before changing related code.
2. Shared documents are the contract. Do not invent endpoints, fields, status names, or coordinate formats.
3. If a contract is missing or contradictory, identify the question and propose an explicit decision before implementing it.
4. Make small, testable changes. Do not generate the whole backend in one response.
5. Validate all external input on the server. Use consistent errors and appropriate authorization.
6. Use Prisma/database uniqueness constraints and transactions where appropriate. Repeated offline submissions must not create duplicate incidents.
7. Keep incident status, verification status, sync status, Bluetooth delivery status, and data freshness separate.
8. Never claim that a report is verified, delivered, or rescued without evidence/confirmation.
9. Do not expose secrets or unnecessary personal/location data. Never commit .env.
10. Add tests for normal behavior, invalid input, duplicates, permissions, and dependency failures.
11. Explain which files you intend to create/change before making a large change.
12. Do not alter files owned by another member unless the interface requires a coordinated change.
13. When done, summarize files changed, commands to run, tests performed, assumptions, and remaining tasks.
14. If the current repository files are not supplied, do not pretend you have read them. Ask me to provide the relevant files or work only from the context I supplied.

TASK FOR THIS SESSION:
[Replace this line with one small task, e.g. "Set up the Express server and health endpoint only."]
```

### Recommended way to work with AI

For each feature, ask for one small deliverable: 1. Explain the plan and
files to be changed. 2. Review the plan for consistency with shared
contracts. 3. Implement only that part. 4. Generate or update tests. 5.
Explain setup/run commands. 6. Review the diff for security, duplicates,
and contract mismatches. 7. Run tests locally and fix errors. 8. Commit
only after reviewing the code yourself.

**Do not blindly trust generated code.** AI may create plausible
endpoints or status values that do not match the mobile app. Contract
consistency is more important than generating code quickly.

------------------------------------------------------------------------

## 15. Suggested first prompts for your AI assistant

Use one prompt at a time and attach the relevant shared docs.

### Prompt 1 --- Inspect the project before coding

``` text
I am Member 2, responsible for backend and database. Inspect the current repository and the supplied shared docs. Do not edit any files yet. Report:
1. Existing backend files and current state
2. Required Node.js/package versions, if visible
3. Missing setup decisions
4. Conflicts between API, schema, and status documents
5. The smallest safe next implementation step
Do not invent facts about files you cannot access.
```

### Prompt 2 --- Set up the backend foundation

``` text
Implement only the minimal Node.js + Express backend foundation in backend/.
Follow the repository's existing language and package-manager conventions. If none exist, propose TypeScript and explain why before generating many files.
Include environment validation, a health endpoint, centralized error handling, a .env.example, and a README with run instructions. Do not implement incidents or weather yet. Add a small test for the health endpoint. Do not commit secrets or modify another member's folders.
```

### Prompt 3 --- Build the first incident API

``` text
Implement the incident-create and incident-read endpoints only, using the exact supplied docs/API.md and docs/DATABASE_SCHEMA.md. First list the endpoint, schema, validation, and authorization assumptions. Do not invent fields or enum values. Use Prisma migrations and server-side validation. Add tests for valid input, invalid input, not-found, and unauthorized access as appropriate. Ensure clientSubmissionId/idempotency behavior matches docs/OFFLINE_SYNC.md. Report the commands to migrate, seed, run, and test.
```

### Prompt 4 --- Audit duplicate-safe offline sync

``` text
Review the incident submission path against docs/OFFLINE_SYNC.md. Identify race conditions and failure cases. Verify that a duplicate client submission ID cannot create duplicate incidents even under concurrent requests, and that the behavior for the same ID with conflicting content is explicit. Propose changes first; then implement only the agreed fixes and add tests.
```

### Prompt 5 --- Add weather adapter

``` text
Read docs/API.md and docs/SECURITY_AND_PRIVACY.md. Design a provider-independent weather-alert adapter and normalized internal model. Before implementing a live provider, identify the official provider access requirements and required configuration. Never put provider keys in client code. Keep source, issue time, expiry, last-fetch time, and freshness separate. Add fixture-based tests for valid data, malformed data, expired alerts, and provider failure. Do not fabricate alerts.
```

### Prompt 6 --- Prepare integration for other members

``` text
Prepare the backend for integration with Member 1's Flutter app and Member 5's Next.js dashboard. Compare the implemented routes and JSON responses against docs/API.md. Produce a concise endpoint table with authentication requirements, request examples, response examples, and errors. Identify mismatches before changing shared contracts. Do not claim an endpoint works unless it exists and has been tested.
```

------------------------------------------------------------------------

## 16. Test checklist before saying "done"

### Basic operation

-   [ ] A new teammate can install dependencies using the README.
-   [ ] Environment variables are documented.
-   [ ] The health endpoint works.
-   [ ] The backend fails clearly when required configuration is
    missing.
-   [ ] Migrations work on a clean development database.

### Incident API

-   [ ] Valid incident data is accepted.
-   [ ] Missing/invalid fields are rejected.
-   [ ] Invalid latitude/longitude is rejected.
-   [ ] IDs and timestamps follow the contract.
-   [ ] An incident can be retrieved using its ID.
-   [ ] Status transitions are validated and audited.
-   [ ] Unauthorized users cannot perform privileged operations.

### Offline/retry behavior

-   [ ] Repeated identical submission IDs do not create duplicate
    incidents.
-   [ ] Concurrent retries are safe.
-   [ ] Conflicting reuse of an ID follows a documented rule.
-   [ ] A lost response followed by retry is safe.
-   [ ] Server acknowledgement is only returned after the agreed
    persistence condition.
-   [ ] Bluetooth-relayed messages are treated as untrusted input.

### Weather and routing

-   [ ] Weather alerts identify their source.
-   [ ] Old alerts can be marked stale/expired.
-   [ ] A failed weather fetch does not fabricate new information.
-   [ ] Routing timeout/no-route/error outcomes are distinct.
-   [ ] A routing-service failure does not take down incident reporting.

### Security and quality

-   [ ] Secrets are absent from Git history and source code.
-   [ ] Validation and authorization tests pass.
-   [ ] Error responses do not leak stack traces or secrets.
-   [ ] Logs avoid unnecessary personal data.
-   [ ] API docs match the implementation.
-   [ ] No test requires real personal information or a live weather
    provider.

------------------------------------------------------------------------

## 17. How the team should integrate your work

1.  **With Member 1 (Flutter):** share API examples early. Agree on
    incident submission IDs, JSON fields, error responses, and when a
    local report can be marked synced.
2.  **With Member 3 (Bluetooth):** agree how relayed reports are
    represented, how origin/message IDs are retained, how expiry is
    checked, and how the backend handles repeated arrivals. Do not
    confuse Bluetooth receipt with server receipt.
3.  **With Member 4 (routing/RL):** agree on the route-service contract,
    coordinate format, road-condition input, timeout, and no-route
    behavior. Keep routing failure independent from report submission.
4.  **With Member 5 (dashboard):** share authentication,
    pagination/filtering, status, and incident-list contracts. Provide a
    development seed dataset with fake records.
5.  **With the whole team:** update the shared docs whenever an agreed
    contract changes. Ask the affected members to confirm the change
    before merging.

### Minimum integration demo

A good first demo is: 1. The mobile app creates an emergency report. 2.
The backend validates and saves it to MySQL. 3. The backend returns an
acknowledgement and canonical incident ID. 4. The dashboard retrieves
and displays the incident. 5. The same report is submitted again to
simulate a retry, and no duplicate appears.

After that works, integrate offline sync, Bluetooth, weather, road
closures, assignments, and routing incrementally.

------------------------------------------------------------------------

## 18. Final priorities

When time is limited, build in this order:

1.  Runnable backend + database connection
2.  Incident create/read APIs
3.  Validation, authentication/authorization, and duplicate-safe
    submission
4.  Status history and road-condition APIs
5.  Mobile offline synchronization
6.  Dashboard integration
7.  Assistance and rescue assignments
8.  Weather integration with clear freshness
9.  Routing-service integration
10. Hardening, tests, and documentation

Do not delay the first end-to-end report workflow while trying to
perfect every advanced feature. But do not postpone duplicate handling,
basic access control, or clear status semantics, because they affect the
design of the first APIs.

**The goal is not merely to make endpoints return JSON. The goal is to
make a reliable, testable backend that the other four members can
integrate without guessing how it behaves.**

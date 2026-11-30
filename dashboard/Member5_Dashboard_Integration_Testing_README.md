# Member 5 — Government/Rescue Dashboard, Integration & Testing

> **Audience:** A teammate who is new to this project and may be new to web development.  
> **Main responsibility:** Build the web dashboard used by rescue teams and authorized authorities, and help the whole team connect and test the separate modules.  
> **Important rule:** Build a working, simple version first. Do not wait for every other member to finish.

---

## 1. Project Overview

We are building a **Disaster Management System** to help citizens, rescue teams, and authorized authorities coordinate during disasters such as floods, earthquakes, fires, storms, and other emergencies.

The system should help people report incidents, share information when internet access is unavailable, find safer routes, offer help to nearby people, and let rescue teams monitor incidents.

The project has several connected parts:

1. **Citizen mobile app — Member 1:** Flutter app for reporting incidents, viewing alerts, saving information offline, and requesting or offering help.
2. **Backend and database — Member 2:** Node.js + Express API, MySQL database, and Prisma ORM. It handles reports, users/roles, assistance offers, road reports, weather data, and syncing.
3. **Bluetooth/offline communication — Member 3:** Communication between nearby compatible devices when internet is unavailable.
4. **Routing and reinforcement learning — Member 4:** Dynamic route calculation, road closures, rescue coordination, and an optional later RL experiment.
5. **Dashboard, integration, and testing — Member 5 (you):** Web dashboard for authorized rescue teams/authorities, plus integration tests and end-to-end testing.

Your dashboard is **not** a replacement for the citizen mobile app. It is a separate web application that communicates with the backend through agreed APIs.

## 2. What You Are Building

Build a web dashboard that allows authorized users to understand the current situation and coordinate a response.

### Main dashboard features

- Show a list of emergency incidents.
- Show incidents on a map when valid coordinates are available.
- Filter incidents by status, severity, incident type, and time.
- Open an incident to view its description, location, report time, verification state, and update history.
- Show whether information is current, stale, expired, or unknown.
- Show road-blockage reports and available route information, when the backend/routing service supports it.
- Show rescue teams and their assignments, if that API is available.
- Let authorized users update incident status or assign a team, subject to backend permissions.
- Show weather alerts supplied by the backend.
- Show whether reports are synced to the server or are still local/pending, where this information is available.
- Provide loading, empty, offline, and error states instead of a blank page.
- Keep an audit/history trail of important actions if the backend exposes it.

### Important safety rule

A report is not automatically verified just because it appears on the dashboard. Clearly distinguish **unverified reports**, **verified incidents**, **stale information**, and **confirmed resolution**. Do not display a help offer as if rescue has arrived. Do not claim a route is safe unless the routing service provides that status and the data is sufficiently fresh.

## 3. Recommended Technology Stack

Use the following stack unless the team has already agreed on a different one:

- **Next.js + TypeScript:** Dashboard web application.
- **React:** UI components (included with Next.js).
- **Leaflet + OpenStreetMap-based map data:** Interactive map. Check tile-provider usage limits and attribution requirements before deployment.
- **Fetch or a small API client:** Calls to the Node.js backend.
- **CSS Modules, plain CSS, or the team's agreed styling system:** Keep styling consistent and simple.
- **Jest/Vitest and React Testing Library:** Unit/component tests, depending on the chosen setup.
- **Playwright:** Optional browser-based end-to-end tests.
- **Git and GitHub:** Branches, pull requests, issue tracking, and review.

Do not introduce a large state-management library or extra UI framework unless there is a clear need. Keep the first version understandable.

### What communicates with what?

```text
Your Dashboard (Next.js)
          |
          | HTTP requests to agreed API endpoints
          v
Backend API (Node.js + Express)
          |
          +---- MySQL database through Prisma
          |
          +---- Weather provider integration
          |
          +---- Routing service (Python), if exposed by backend/API
```

The dashboard should normally call the **backend API**, not connect directly to MySQL. Never place database credentials or secret API keys in frontend code.

## 4. Repository Layout

The team is using one shared repository (monorepo). Work primarily inside your own folder:

```text
disaster-management/
├── README.md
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
├── mobile-app/                 # Member 1
├── backend/                    # Member 2
├── communication/              # Member 3
├── routing/                    # Member 4
├── reinforcement-learning/     # Member 4, later phase
├── dashboard/                  # YOUR MAIN FOLDER
└── integration-tests/          # Coordinate with the team; you lead this
```

Before coding, read at least:

- `docs/ARCHITECTURE.md`
- `docs/API.md`
- `docs/DATABASE_SCHEMA.md`
- `docs/STATUS_LIFECYCLE.md`
- `docs/ROUTING_CONTRACT.md`
- `docs/SECURITY_AND_PRIVACY.md`
- `docs/TESTING.md`

If a file is missing from the repository, ask the teammate coordinating the repository to add the agreed version. Do not silently invent a new endpoint, status value, or data structure.

## 5. Your Responsibilities

### A. Dashboard development

- Create the Next.js app in `dashboard/`.
- Build the page layout and navigation.
- Build the incident table/list and incident detail view.
- Add the map and incident markers.
- Add filters and search.
- Build weather, road-closure, and rescue-team panels as the relevant API contracts become available.
- Add role-aware actions such as verifying an incident or assigning a rescue team.
- Add clear status badges and timestamps.
- Handle API loading, error, empty, and stale-data states.
- Make the layout usable on a laptop and reasonably responsive on smaller screens.

### B. Integration coordination

- Coordinate with Member 2 about API endpoints and response formats.
- Coordinate with Member 4 about routing responses, road closures, and rescue-team assignments.
- Coordinate with Member 1 on what a citizen sees after a report is submitted and later synced.
- Coordinate with Member 3 on what the system can honestly claim about Bluetooth-delivered or relayed messages.
- Keep the shared API/status documentation aligned with the implementation.
- Use mock data while another module is incomplete, but label it as mock data and replace it when the real API is ready.

### C. Testing and final demo

- Create a test checklist and sample test data.
- Test the dashboard using the real backend when available.
- Test invalid data, missing coordinates, stale reports, API failure, and permission errors.
- Help run an end-to-end scenario across the mobile app, backend, routing service, and dashboard.
- Record bugs as GitHub Issues with steps to reproduce.
- Confirm that the project can be started by another teammate using the README instructions.

---

## 6. Suggested Dashboard Pages

Start with a small number of useful pages. You can add more after the basic workflow works.

### Page 1 — Overview

Show a compact operational summary:

- Total reports received.
- Reports awaiting review.
- Verified active incidents.
- High-severity incidents.
- Incidents currently assigned to rescue teams.
- Recent weather alerts.
- Latest report/update time.

Only calculate counts from real API data once available. During UI development, use clearly identified sample data.

### Page 2 — Incident Management

Display incidents in a table or list with fields such as:

- Incident ID
- Incident type
- Severity
- Current incident status
- Verification status
- Reported time
- Location or coordinates
- Data freshness
- Assigned team, if any

Useful filters:

- Incident type
- Severity
- Incident status
- Verification status
- Time range
- Assigned/unassigned
- Current/stale/expired information

Provide a detail view with the full description, location, available image reference, timestamps, and status history. Avoid downloading or exposing more personal information than the user role needs.

### Page 3 — Live Map

Show incident markers only when valid coordinates exist. Use different marker styles for different severity or statuses, and include a visible legend.

Map requirements:

- Display a marker's incident ID/type, severity, status, and report time.
- Let a user select a marker and open incident details.
- Handle incidents with no coordinates gracefully.
- Display stale information with a warning.
- Display road closures only when supported by data.
- Do not imply that the map is continuously live unless the dashboard is actually receiving updates at that frequency.

For the first version, periodic refresh or a manual refresh button is sufficient. Add WebSockets or server-sent events only if the backend implements them and the team has time.

### Page 4 — Rescue Team Coordination

If the backend supports it, display:

- Team ID/name
- Availability/status
- Current assignment
- Last update time
- Assignment acknowledgement
- Assignment progress

Authorized actions may include assigning a team, cancelling an assignment, or changing a status. The backend must validate that the user is allowed to perform the action. The dashboard must not be the only place where permissions are enforced.

### Page 5 — Weather and Warnings

Show weather alerts received from the backend, including:

- Source/provider
- Alert title/type
- Affected area
- Severity
- Start/end time, if supplied
- Last updated time
- Status such as active, upcoming, expired, stale, or unknown

Do not treat an old weather response as a current warning. Keep provider integration and secret credentials on the backend, not in browser code.

### Page 6 — Road and Route Information

If available, show:

- Reported road closure or hazard
- Location/road segment
- Report time and source
- Verification/freshness status
- Route result status (for example, route found or no route found)
- Last calculated time

A route result is an estimate based on the available road graph and reports. Show warnings when road information is incomplete or stale. Do not label a route “safe” merely because the algorithm found a path.

### Page 7 — Activity/Audit History

If supported by the backend, show important events such as:

- Incident status changed
- Incident verified or rejected
- Rescue team assigned
- Assignment acknowledged
- Road closure added or updated

Display the actor/role, action, time, and relevant record ID, subject to the access rules. Do not invent audit entries on the frontend.

---

## 7. Statuses: Use the Shared Contract

Read `docs/STATUS_LIFECYCLE.md` and use the exact agreed values. These are different concepts and must not be mixed together.

Examples:

- **Incident status:** `RECEIVED`, `UNDER_REVIEW`, `VERIFIED`, `ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, `REJECTED`, `DUPLICATE`
- **Verification status:** `UNVERIFIED`, `VERIFIED`, `REJECTED`, `NEEDS_MORE_INFORMATION`, `UNKNOWN`
- **Freshness:** `CURRENT`, `STALE`, `EXPIRED`, `UNKNOWN`
- **Weather alert status:** `ACTIVE`, `UPCOMING`, `EXPIRED`, `STALE`, `UNKNOWN`
- **Rescue assignment status:** `UNASSIGNED`, `ASSIGNED`, `ACKNOWLEDGED`, `EN_ROUTE`, `ON_SCENE`, `COMPLETED`, `CANCELLED`, `UNABLE_TO_RESPOND`
- **Sync status:** `LOCAL_ONLY`, `PENDING_SYNC`, `SYNC_IN_PROGRESS`, `SYNCED`, `SYNC_FAILED`

These are examples from the shared project contract. Check the actual file in the repository before implementing them.

**Do not use one generic `status` field for everything.** An incident can be `VERIFIED` while its sync status is `SYNCED` and its freshness is `STALE`. Those fields describe different things.

---

## 8. Agree on the API Before Connecting the UI

The dashboard depends on Member 2's backend. Arrange a short contract meeting early.

Agree on:

- API base URL and versioning
- Endpoint paths and HTTP methods
- Request/response JSON
- Error response format
- Authentication method and role permissions
- Pagination and filtering
- Date/time format (prefer ISO 8601 timestamps with timezone)
- Coordinate order and coordinate reference system
- Allowed status values
- How missing fields and unavailable services are represented
- Whether updates are returned immediately or need a refresh

Possible endpoint *examples* are shown below to help the team discuss the contract. They are **not confirmed endpoints** until Member 2 adds them to `docs/API.md`.

```text
GET    /api/incidents
GET    /api/incidents/:id
PATCH  /api/incidents/:id/status
GET    /api/weather/alerts
GET    /api/roads/closures
GET    /api/rescue-teams
POST   /api/assignments
GET    /api/assignments
```

Do not build the final API client around these examples until the backend teammate confirms the actual paths and payloads.

### Example incident object for discussion

```json
{
  "id": "incident-example-001",
  "type": "FLOOD",
  "severity": "HIGH",
  "description": "Water entering the ground floor",
  "location": {
    "latitude": 28.6139,
    "longitude": 77.2090
  },
  "reportedAt": "2026-10-27T10:30:00Z",
  "incidentStatus": "RECEIVED",
  "verificationStatus": "UNVERIFIED",
  "freshness": "CURRENT",
  "syncStatus": "SYNCED"
}
```

This is illustrative data only. Use the real API schema when agreed. Do not copy this example into production data or assume all fields will always exist.

---

## 9. Build an API Client Instead of Scattering Requests

Keep backend calls in one place, for example:

```text
dashboard/
  src/
    app/
    components/
    features/
      incidents/
      map/
      weather/
      rescue-teams/
      roads/
    lib/
      api/
        client.ts
        incidents.ts
        weather.ts
        rescue-teams.ts
    types/
      incident.ts
      weather.ts
```

Use the folder conventions generated by the team's Next.js version if they differ. The names above are a suggested organization, not a strict requirement.

A small client should:

- Read the backend base URL from an environment variable.
- Set a reasonable request timeout where practical.
- Check `response.ok`.
- Parse errors safely.
- Avoid logging private incident details or credentials.
- Return typed data where possible.
- Make API errors visible to the UI.

Example environment variable:

```text
NEXT_PUBLIC_API_BASE_URL=http://localhost:3001
```

Use a local `.env.local` file for local development and keep it out of Git. Only values safe to expose in a browser should use the `NEXT_PUBLIC_` prefix. **Never put secrets or database credentials in `NEXT_PUBLIC_` variables.**

Example of the intended pattern (adjust types and error handling to the actual API contract):

```ts
const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

export async function getIncidents() {
  if (!API_BASE_URL) {
    throw new Error("Dashboard API URL is not configured.");
  }

  const response = await fetch(`${API_BASE_URL}/api/incidents`);

  if (!response.ok) {
    throw new Error(`Could not load incidents (HTTP ${response.status}).`);
  }

  return response.json();
}
```

This code is only a small illustration. It assumes the endpoint exists; confirm the real endpoint with Member 2 before using it.

---

## 10. Start With Mock Data, Then Replace It

You do not need to wait for the backend to create the first dashboard screen.

### Phase A — Mock UI

Create a small local fixture containing a few fictional incidents:

- One high-severity unverified report
- One verified incident
- One stale report
- One incident without coordinates
- One resolved incident

Use an explicit name such as `mockIncidents.ts` and a visible “Demo data” banner. Never mix mock records with real incident records without a clear distinction.

### Phase B — API connection

When Member 2 confirms the API:

1. Implement the API client.
2. Replace the mock data provider with real API calls.
3. Keep loading, empty, and error states.
4. Test with the backend's sample data.
5. Remove the demo banner only when the dashboard is truly using the intended live backend.

A repository or service interface can make this switch easier, but do not over-engineer it.

---

## 11. Integration Plan for the Whole Team

Your job includes helping the modules connect, but each module owner remains responsible for their own code.

### Integration milestone 1 — Dashboard runs

- Create the Next.js project.
- Commit a minimal page.
- Add the dashboard start command to the README.
- Make sure another teammate can run it.

### Integration milestone 2 — Dashboard with mock incidents

- Show the incident list.
- Show status and severity.
- Add filters.
- Show an incident detail panel.
- Add a basic map with fictional markers.

### Integration milestone 3 — Real backend

- Connect to Member 2's API.
- Confirm CORS and environment configuration.
- Display real incident data.
- Test API errors and missing data.
- Confirm that the dashboard never connects directly to MySQL.

### Integration milestone 4 — Incident updates

- Add authorized status updates.
- Refresh the data after a successful update.
- Show a clear error if the backend rejects the operation.
- Confirm status transitions are validated by the backend.

### Integration milestone 5 — Weather, roads, and teams

Integrate these panels as each endpoint becomes available. Use mock fixtures until then, clearly marked as demo data.

### Integration milestone 6 — End-to-end test

Run a full scenario:

1. A citizen submits a report in the mobile app.
2. The report is stored locally if offline.
3. When internet returns, the app syncs the report to the backend.
4. The backend stores the report and returns an acknowledgement.
5. The dashboard displays the report and its actual status.
6. An authorized reviewer verifies or rejects it.
7. If a rescue team is assigned, the assignment is recorded and its acknowledgement/progress is shown when available.
8. A road hazard is added and the routing service returns an updated route or a clear no-route result.
9. The UI shows timestamps and stale/unknown information correctly.

Not every step will work on Day 1. Track each dependency and test the steps as the corresponding modules become available.

---

## 12. Testing Checklist

Create a test plan in `docs/TESTING.md` or add a dashboard section to it. Cover at least the following.

### UI and data tests

- Incident list renders with valid data.
- Empty API response displays a useful empty state.
- Missing description or coordinates does not crash the page.
- Unknown enum values are handled gracefully.
- Filters work together correctly.
- Selecting a map marker opens the correct incident.
- Stale/expired reports are visibly labelled.
- Timestamps are formatted consistently.
- Loading state appears while a request is pending.
- API failure produces an error message and retry option.
- Double-clicking an action does not accidentally create duplicate assignments.

### Permissions and safety tests

- A viewer cannot see or use actions reserved for an authorized responder/admin.
- A failed or unauthorized status update is not shown as successful.
- A report marked `UNVERIFIED` is not presented as verified.
- A help offer is not presented as a confirmed rescue.
- A route result is not described as guaranteed safe.
- A stale weather alert is not presented as current.
- Private information is not shown to roles that should not have access.
- Secrets are not present in frontend bundles or Git history.

The backend must enforce permissions and valid transitions; frontend checks are for user experience, not the security boundary.

### Integration tests

- Dashboard can fetch incident data from the backend.
- Dashboard handles backend downtime.
- Dashboard displays a newly created incident after refresh or the agreed update mechanism.
- A status change is reflected only after backend success.
- Dashboard uses the exact agreed response fields.
- Weather, road, routing, and team panels handle unavailable endpoints.
- Mobile report sync produces one server incident, not duplicates, when the same queued item is retried.

### Browser/manual tests

At minimum, test the browser and viewport used for the demo. If time allows, also test another major browser and a narrower screen width.

---

## 13. GitHub Workflow

Use the shared repository and work in your own branch. Do not push directly to `main`.

Suggested branch:

```bash
git switch -c feature/dashboard-integration
```

Typical workflow:

```bash
git status
git add dashboard docs/TESTING.md
git commit -m "feat: add incident dashboard"
git push -u origin feature/dashboard-integration
```

Then open a pull request into `main`. Ask at least one teammate to review it. Run the relevant checks before merging.

### Team rules

- Do not commit `.env.local`, API secrets, passwords, tokens, or private user data.
- Keep commits small and descriptive.
- Do not modify another member's module without coordinating first.
- If a shared API or status contract must change, discuss it with the owner and update the shared docs in the same pull request.
- Do not merge code that breaks the agreed build or tests without discussing it with the team.
- Use GitHub Issues to record bugs and dependencies.

---

## 14. Suggested Work Schedule

Adjust this to the team's actual deadline. The aim is to produce a working demo early, not to build every optional feature before testing.

### Day 1 — Understand and start

- Read the shared docs.
- Confirm the dashboard stack and API contracts.
- Create the Next.js app.
- Push a minimal working page.
- Ask Member 2 for the expected local backend URL and sample response.

### Day 2 — Basic UI

- Build overview cards.
- Build incident list and filters.
- Add incident detail view.
- Add fictional mock data and a demo-data label.

### Day 3 — Map and statuses

- Add a map and marker selection.
- Add status/severity/freshness badges.
- Test missing coordinates and stale information.

### Day 4 — Backend integration

- Connect to the real incident API.
- Add loading, empty, error, and retry states.
- Test API failures and permissions.

### Day 5 — Coordination features

- Add status-update actions.
- Add weather, road, or rescue-team sections when APIs are ready.
- Write integration tests.

### Day 6 and onward — Stabilize the demo

- Run the end-to-end scenario with the team.
- Fix high-priority bugs.
- Verify setup instructions on a clean checkout.
- Prepare a short demonstration and document limitations honestly.

If the deadline is very short, prioritize: **incident list → incident detail → map → real API → permissions/status correctness → end-to-end demo**. Add advanced charts and live streaming only after these work.

---

## 15. How to Use AI to Help You Code

You can use an AI coding assistant, but give it project context and make it follow the agreed contracts.

### Context prompt to paste into your coding AI

```text
I am Member 5 of a five-member Disaster Management System project.

My responsibilities are:
1. Build the government/rescue-team web dashboard in Next.js and TypeScript.
2. Integrate the dashboard with the Node.js + Express backend through the agreed HTTP API.
3. Show incidents, status, severity, verification, timestamps, freshness, map markers, weather alerts, road closures, and rescue-team assignments when the corresponding API exists.
4. Coordinate end-to-end testing and document integration issues.

The other modules are:
- Member 1: Flutter citizen mobile app.
- Member 2: Node.js/Express backend, MySQL, Prisma, weather integration and sync APIs.
- Member 3: Bluetooth/offline communication.
- Member 4: Python routing with dynamic A*, rescue coordination, and a later optional RL experiment.

Before changing code, read the relevant files in docs/, especially API.md,
STATUS_LIFECYCLE.md, ARCHITECTURE.md, SECURITY_AND_PRIVACY.md, and TESTING.md.

Rules:
- Do not invent or rename API endpoints, fields, enum values, or permissions.
- If a contract is missing, ask me or use clearly labelled mock data.
- Do not connect the frontend directly to MySQL.
- Never expose secret credentials in browser code.
- Distinguish incident status, verification status, sync status, and freshness.
- Never present an unverified report as verified or a calculated route as guaranteed safe.
- Include loading, empty, error, and missing-data states.
- Write readable code and tests.
- Explain which files you will change before making a large change.
- Do not rewrite unrelated files or change another member's module without approval.

First inspect the existing dashboard folder and report what is already present.
Then propose the smallest next implementation step.
```

### Useful task prompts

**Prompt 1 — Project setup**

```text
Set up a minimal Next.js + TypeScript dashboard inside the existing dashboard/
folder. Inspect the repository first. Do not overwrite existing files blindly.
Add a simple home page, clear run instructions, and any necessary scripts.
Tell me the exact commands to run and how to verify it works.
```

**Prompt 2 — Incident list**

```text
Implement the incident list using the project's existing types and API contract.
If the real API is not ready, use a separate mock fixture and label it as demo data.
Include severity, incident status, verification status, freshness, reported time,
filters, loading state, empty state, error state, and missing-field handling.
Add tests for the important cases.
```

**Prompt 3 — Map**

```text
Add an interactive map using the map library already selected by the team.
Read the project's map/coordinate conventions first. Handle missing or invalid
coordinates, show a marker legend, and open incident details when a marker is selected.
Respect map-provider attribution and usage requirements. Do not claim routes are safe.
```

**Prompt 4 — Backend integration**

```text
Read docs/API.md and the backend implementation. Connect the incident UI to the
confirmed endpoint and exact response schema. Do not guess endpoint paths or fields.
Keep the API calls in the shared API client. Add loading, error, retry, and empty states.
Tell me how to test this against the local backend.
```

**Prompt 5 — Review and tests**

```text
Review the dashboard against docs/STATUS_LIFECYCLE.md,
docs/SECURITY_AND_PRIVACY.md, and docs/TESTING.md.
Find bugs involving permissions, stale data, missing coordinates, incorrect status
labels, API failures, duplicate actions, and exposed secrets. Fix only the issues
you can verify, add tests, and report anything that still depends on another member.
```

---

## 16. Common Problems and How to Handle Them

### “The backend is not ready.”

Build the UI using a separate mock fixture and continue. Ask Member 2 for the expected contract and a target date. Do not pretend mock data proves integration.

### “The endpoint returns a different field name.”

Do not silently patch around it in several components. Discuss the mismatch with Member 2 and update the agreed contract or add one clear mapping in the API client.

### “The map is blank.”

Check that coordinates are valid numbers, that latitude/longitude are in the agreed order, and that the tile provider is reachable and configured. Check browser console errors and provider usage/attribution requirements.

### “The dashboard says an action succeeded, but the backend failed.”

Only show success after the API confirms it. If the request fails, keep the old status and show the error.

### “A report is old but still visible.”

That can be correct if it is clearly marked stale or expired. Do not erase useful historical information merely because it is old, and do not present it as current.

### “The app works on my laptop but not for teammates.”

Check the README, Node.js version, environment variables, dependency lockfile, and backend URL. Test from a clean clone. Never commit your personal `.env.local` file.

### “We want live updates.”

Start with manual refresh or a modest polling interval. Only use WebSockets/server-sent events if the backend supports them and the team has time to test reconnects and stale connections.

---

## 17. Definition of Done

Your first useful version is complete when:

- [ ] The dashboard starts using documented commands.
- [ ] The overview and incident list render correctly.
- [ ] Users can filter and open incident details.
- [ ] The map shows valid incident locations and handles missing coordinates.
- [ ] Incident status, verification, sync, and freshness are distinct.
- [ ] Mock data is clearly identified and can be replaced by the real API.
- [ ] The dashboard can fetch real incident data from the agreed backend endpoint.
- [ ] Loading, empty, error, and retry states work.
- [ ] Authorized actions are only shown to appropriate roles and are confirmed by the backend.
- [ ] Stale data, unverified reports, and route uncertainty are clearly communicated.
- [ ] Basic tests pass.
- [ ] No secrets or private data are committed.
- [ ] `docs/TESTING.md` contains the integration test plan/results.
- [ ] A teammate can run the dashboard from a clean checkout.
- [ ] Known limitations are written down for the final demo.

---

## 18. Your First Five Actions

Do these in order:

1. **Open the shared repository** and read the documentation listed in Section 4.
2. **Contact Member 2** and confirm the backend URL, authentication plan, incident endpoint, and example JSON response.
3. **Create and run the Next.js app** inside `dashboard/`, then push your first branch.
4. **Build the incident list with clearly labelled mock data** so you can work before the backend is ready.
5. **Coordinate with the other four members** and maintain a short integration checklist with each dependency, owner, status, and blocker.

The best contribution you can make is to keep the dashboard simple, make integration visible early, and test the complete system regularly. A small working end-to-end demo is more valuable than several unfinished advanced screens.

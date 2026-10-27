# Member 4 README --- Dynamic Routing, Rescue Coordination & Reinforcement Learning

> **Audience:** Member 4 of the Disaster Management System team\
> **Purpose:** Give you a beginner-friendly implementation guide for the
> routing and optimization component, explain how it fits into the full
> project, and provide reusable context and prompts for AI coding
> assistants.\
> **Status:** Proposed guide. Confirm contracts with the team before
> treating example fields or behavior as final.

------------------------------------------------------------------------

## 1. Full project summary

We are building a **Disaster Management System** that helps citizens
report emergencies and helps rescue teams coordinate their response.
Disasters may block roads, change which routes are usable, and disrupt
internet/mobile connectivity. The system must show uncertainty and stale
information clearly rather than pretending that every report or route is
accurate.

### Main system capabilities

1.  **Citizen emergency reporting:** Flutter app for incident type,
    description, severity, time, location, and optional photo.
2.  **Offline-first storage:** Mobile app stores reports locally in
    SQLite and syncs them when internet returns.
3.  **Bluetooth communication:** Compatible nearby phones may exchange
    and relay emergency messages offline.
4.  **Nearby assistance:** People can offer help; offers, acceptance,
    active help, and completion are distinct states.
5.  **Backend and database:** Node.js + Express with MySQL + Prisma
    stores reports and coordinates online workflows.
6.  **Road-condition reporting:** Citizens/responders report road
    closures or damage, with source, verification, and freshness.
7.  **Dynamic routing:** Your module calculates a route that accounts
    for known road closures or costs.
8.  **Rescue coordination:** Authorized operators assign incidents to
    rescue teams and track progress.
9.  **Weather/disaster alerts:** The system shows alerts from approved
    sources with source and freshness metadata.
10. **Government/rescue dashboard:** Next.js dashboard displays
    incidents, maps, road conditions, alerts, teams, and assignments.

### Team architecture

``` text
Member 1: Flutter Citizen App
  - Reports, GPS, map, offline SQLite, user-facing route display
            |
            | HTTPS/JSON when online
            v
Member 2: Node.js + Express Backend ---- MySQL + Prisma
  - Incidents, road-condition data, assignments, weather and APIs
            |
            | Agreed route request/response interface
            v
Member 4: Python Routing Service
  - Road graph, dynamic A*, route metrics, optional RL experiment

Member 3: Bluetooth/Offline Communication
  - Nearby device messages, durable queue, bounded relay, deduplication

Member 5: Next.js Government/Rescue Dashboard
  - Incident monitoring, road closures, team assignments, integration tests
```

**Your ownership:** Python routing service, road-network representation,
dynamic A\* baseline, route scoring and metrics, handling road closures
and freshness, route-service API, simulations, and an optional
reinforcement-learning (RL) experiment after the baseline works. You may
also prototype basic rescue-team assignment logic if the team agrees on
scope.

**You do not own:** the Flutter UI, Bluetooth transport, main
backend/database, or dashboard UI. Agree on the routing contract with
Member 2 and the display needs with Members 1 and 5.

------------------------------------------------------------------------

## 2. Your mission

Build a routing module that can answer:

> Given a start point, destination, and the best currently available
> road/closure data, what route should be considered, and what
> limitations or risks must the user see?

The first implementation should be a dependable **dynamic A\*
baseline**. RL is a later experiment, not a replacement for safety rules
or the first task.

Your module should: - represent a road network as a graph; - find a path
between start and destination; - account for road length/travel cost and
known closures; - avoid roads marked closed under the agreed policy; -
return "no route found" rather than inventing a path; - identify the
graph/data version or freshness where practical; - return a useful
distance/cost and route geometry; - handle invalid coordinates, unknown
nodes, and unavailable routing data; - expose a stable API/service
interface; - include reproducible tests and simulation scenarios; -
compare RL with A\* using the same scenarios and metrics if RL is
implemented; - explain limitations and never label a route "safe"
without evidence.

### Definition of done

The routing component is ready for integration when: 1. A known graph
produces the expected route. 2. A closure changes the selected route or
results in no route. 3. A route is not returned through a road marked
fully closed under the policy. 4. Invalid input and unknown/no-route
cases produce documented errors. 5. Coordinate order and units match the
shared contract. 6. The backend can call the service using the
documented request/response schema. 7. Tests are deterministic and do
not require a live map service. 8. Any RL result is compared with the
baseline using documented metrics. 9. The service does not claim a route
is safe or guaranteed to remain open. 10. Setup, data sources,
assumptions, and known limitations are documented.

------------------------------------------------------------------------

## 3. Read the shared documentation first

Read the repository documents before coding:

1.  `docs/ARCHITECTURE.md` --- where routing fits into the system.
2.  `docs/ROUTING_CONTRACT.md` --- route request/response, coordinate
    order, road closures, and error behavior.
3.  `docs/API.md` --- how the backend and other modules communicate.
4.  `docs/STATUS_LIFECYCLE.md` --- road-condition, assignment, and
    freshness states.
5.  `docs/DATABASE_SCHEMA.md` --- how road conditions, incidents, teams,
    and assignments are represented centrally.
6.  `docs/SECURITY_AND_PRIVACY.md` --- protect sensitive locations and
    reject untrusted input.
7.  `docs/TESTING.md` --- expected closure, failure, and integration
    tests.

The shared docs are initial specifications. If they conflict or omit a
decision, discuss it with the team and update the relevant document. Do
not silently invent new fields or status names.

### Contract rules

-   Confirm whether the route service is called by the backend or
    directly by the mobile app/dashboard. Prefer a single agreed
    integration path.
-   Use the agreed coordinate format consistently. The current routing
    proposal uses GeoJSON-style coordinate arrays
    `[longitude, latitude]` for geometry, but request objects may use
    named latitude/longitude fields. Confirm the exact contract.
-   Confirm distance units, cost units, travel-speed assumptions, and
    time units.
-   Confirm how a road closure maps to a graph edge or road segment.
-   Distinguish `NO_ROUTE_FOUND` from `ROUTING_SERVICE_UNAVAILABLE`.
-   Include data freshness/limitations where the API allows it.
-   Never silently treat missing closure data as proof that a road is
    open.

------------------------------------------------------------------------

## 4. Recommended technology stack

  ------------------------------------------------------------------------
  Area                    Recommendation          Purpose
  ----------------------- ----------------------- ------------------------
  Language                Python 3                Routing, simulation, RL

  Graph library           NetworkX                Graph data structures
                                                  and algorithms

  Baseline                A\* search              Find low-cost routes

  API framework           FastAPI                 Expose route calculation
                                                  to the backend if an
                                                  HTTP service is agreed

  Validation              Pydantic (via FastAPI)  Validate
                          or another agreed       requests/responses
                          validator               

  Testing                 pytest                  Unit and integration
                                                  tests

  RL environment          Gymnasium               Define simulation
                                                  states/actions/rewards

  RL algorithm            Stable-Baselines3 PPO,  Experiment with a policy
                          if suitable             in simulation

  Data processing         Standard Python; add    Analyze route metrics
                          pandas only if needed   

  Maps/network data       An approved,            Represent roads and
                          appropriately licensed  closures
                          road dataset or small   
                          synthetic graph         
  ------------------------------------------------------------------------

Keep the first version small. Do not begin by downloading a huge map
dataset or training a model. A tiny synthetic road graph makes it easier
to prove correctness.

------------------------------------------------------------------------

## 5. Suggested folder structure

Coordinate the physical location with the team. A practical starting
point is:

``` text
routing/
├── README.md
├── pyproject.toml                 # or requirements.txt, choose one convention
├── .env.example                   # if configuration is required
├── app/
│   ├── main.py                    # FastAPI entry point if using HTTP
│   ├── schemas.py                 # request/response models
│   ├── service.py                 # public route service
│   ├── graph_loader.py            # load/build road graph
│   ├── astar.py                   # A* baseline
│   ├── closures.py                # apply closure/cost updates
│   ├── metrics.py                 # distance, time, route cost
│   ├── data_freshness.py           # closure freshness policy
│   └── errors.py
├── data/
│   ├── README.md                  # data source, license, version
│   └── sample_graph.json          # small fake/test graph only
├── tests/
│   ├── test_astar.py
│   ├── test_closures.py
│   ├── test_validation.py
│   ├── test_api.py
│   └── fixtures/
├── simulations/
│   ├── scenarios.py
│   ├── evaluate_baseline.py
│   └── results/
└── reinforcement-learning/
    ├── README.md
    ├── environment.py
    ├── train.py
    ├── evaluate.py
    └── models/                    # do not commit large model files unless agreed
```

If the team prefers `reinforcement-learning/` at the repository root,
use that layout instead. Agree before creating duplicate or competing
folders. Keep trained models and generated results separate from
production routing code.

------------------------------------------------------------------------

## 6. Understand graph routing from scratch

### What is a road graph?

Represent the road network as: - **Nodes:** intersections, junctions,
entrances, or other routing points. - **Edges:** road segments
connecting nodes. - **Edge attributes:** distance, estimated travel
time, road type, directionality, status, and other agreed costs.

Example:

``` text
A ---- 4 ---- B
|             |
2             2
|             |
C ---- 3 ---- D
```

Numbers are example edge costs. The best route depends on the cost
definition. If A→B costs 4 and A→C costs 2, the algorithm compares
complete path costs rather than simply choosing the nearest next node.

Roads may be **directed**: a one-way road from A to B does not
automatically allow travel from B to A. Represent directionality
correctly.

### Choose the optimization objective

Pick one clear baseline objective: - shortest distance; - estimated
travel time; - or a defined combined cost.

Do not add arbitrary weights without explaining them. If the route is
optimized for estimated travel time, use consistent time units and
documented speed assumptions. If safety/closure risk is part of the
cost, explain the evidence and policy behind it.

### A\* in simple terms

A\* selects promising nodes using:

`f(n) = g(n) + h(n)`

-   `g(n)`: cost from the start to node `n`.
-   `h(n)`: estimate of remaining cost from `n` to the destination.
-   `f(n)`: estimated total route cost through `n`.

For distance-based routing, a straight-line/geodesic distance can be a
heuristic if it never overestimates the actual remaining distance under
the chosen edge-cost model. For time-based routing, scale the distance
heuristic using a defensible maximum speed. If the heuristic is not
admissible/consistent for the selected costs, document the implications
or use a zero heuristic (which reduces A\* to Dijkstra-like behavior).

### Baseline requirements

-   Use an explicit edge cost.
-   Handle missing nodes and disconnected graphs.
-   Handle directed edges correctly.
-   Ensure the heuristic matches the objective.
-   Avoid negative edge costs.
-   Apply closures before or during route search according to the
    design.
-   Return a clear no-route outcome.
-   Include tests for multiple possible paths and tie cases.

------------------------------------------------------------------------

## 7. Dynamic routing and road closures

A static route may become unusable after a road is blocked. The routing
service must use the latest available road-condition data that passes
the project's policy.

### Proposed road-condition concepts

The exact schema comes from the shared documents, but road conditions
may include: - affected road segment or edge ID; - condition, such as
closed, damaged, flooded, or uncertain; - severity or restriction
level; - source and verification state; - observed-at time; -
received-at time; - expiry or freshness metadata.

### Suggested routing policy

Agree on a clear policy with the team, for example:

-   **Verified full closure:** exclude the edge from route search.
-   **Partially restricted road:** apply an agreed penalty only if the
    data provides enough information to justify it.
-   **Unverified closure report:** do not silently treat it as confirmed
    truth. Depending on the project's safety policy, flag it, penalize
    it conservatively, or calculate alternative scenarios.
-   **Stale report:** do not assume it remains accurate indefinitely;
    mark the data stale and apply the documented fallback.
-   **No closure information:** it means unknown status, not proof that
    a road is safe/open.

These are design options that must be agreed; do not make a high-stakes
safety policy decision alone.

### Recalculation

When relevant road data changes: 1. update the graph's effective edge
state/cost; 2. recalculate routes affected by the change; 3. return the
new route and its data freshness; 4. explain why the route changed when
possible; 5. if no route is available, return that outcome instead of
inventing a detour.

The first version can recalculate on request rather than implementing a
complex live-streaming engine.

------------------------------------------------------------------------

## 8. Route service contract and API

Follow `docs/ROUTING_CONTRACT.md` exactly. The example below is
illustrative and must be reconciled with the shared document.

### Example request

``` json
{
  "requestId": "route-request-001",
  "start": {
    "latitude": 28.6000,
    "longitude": 77.2000
  },
  "destination": {
    "latitude": 28.6100,
    "longitude": 77.2100
  },
  "objective": "TRAVEL_TIME",
  "avoidKnownClosures": true
}
```

### Example response

``` json
{
  "requestId": "route-request-001",
  "status": "ROUTE_FOUND",
  "algorithm": "ASTAR",
  "route": {
    "coordinates": [
      [77.2000, 28.6000],
      [77.2050, 28.6050],
      [77.2100, 28.6100]
    ],
    "distanceMeters": 1800,
    "estimatedTravelTimeSeconds": 420
  },
  "dataFreshness": "CURRENT",
  "warnings": [
    "Route depends on currently available road-condition data."
  ]
}
```

The values above are fake examples, not a real route. Actual fields,
enums, geometry, units, and warning semantics must match the shared
contract.

### Required response distinctions

-   `ROUTE_FOUND`: a route was computed.
-   `NO_ROUTE_FOUND`: the graph is reachable only through
    unavailable/closed edges or is disconnected.
-   `INVALID_REQUEST`: request data fails validation.
-   `ROUTING_DATA_UNAVAILABLE`: required graph/data could not be loaded.
-   `ROUTING_SERVICE_UNAVAILABLE`: the caller could not obtain a valid
    result from the service.
-   Timeout and internal failure should be represented according to the
    shared error contract.

Do not return a straight line or an old cached route as if it were a
newly computed safe route. If the system later supports cached results,
label them clearly with their age and limitations.

### Coordinate and geometry rules

-   Validate latitude in `[-90, 90]` and longitude in `[-180, 180]`.
-   Confirm the order of every coordinate array.
-   Keep meters, seconds, and other units explicit in field names or
    documentation.
-   Confirm whether the input points must match graph nodes or be
    snapped to the nearest eligible road node.
-   If snapping is supported, return or log the snapped points as
    documented.
-   Do not mix local planar distances with geodesic distances without a
    clear coordinate-system policy.

------------------------------------------------------------------------

## 9. Rescue-team assignment (optional scope)

The team's central backend owns incident/team records and the dashboard
displays assignments. Member 4 may develop a basic assignment
recommendation algorithm if the team agrees it is needed and the
data/contract is available.

Start with a transparent baseline, for example: - filter teams by
availability and capability; - estimate travel cost from team location
to incident; - rank feasible teams by travel time, capability, and
agreed priority; - provide a recommendation with reasons; - let an
authorized operator confirm or override the assignment.

Do not automatically dispatch a real team based only on an experimental
model. A recommendation is not the same as an authorized assignment.

Keep assignment rules explainable and test cases deterministic. If team
locations are missing or stale, the algorithm should say so rather than
assuming a team is nearby.

------------------------------------------------------------------------

## 10. Reinforcement learning: do this only after A\* works

### What RL is for in this project

Reinforcement learning trains an agent through repeated interaction with
a simulation. The agent observes a state, chooses an action, receives a
reward, and learns a policy intended to improve long-term outcomes.

For routing, an RL agent might learn how to choose among next road
segments when travel costs or closures change over time. But RL is not
automatically better than A*. On a fixed, known graph with a
well-defined cost, A* is usually a strong and simpler baseline.

### The correct order

1.  Implement and test A\*.
2.  Create reproducible synthetic road-network scenarios.
3.  Add dynamic closures/traffic-like cost changes in the simulation.
4.  Define the RL state, action space, transition rules, and rewards.
5.  Train a model on simulation data only.
6.  Evaluate it on scenarios it did not train on.
7.  Compare with A\* using the same starting points, destinations, road
    conditions, and safety rules.
8.  Keep RL optional unless it shows meaningful benefit.

### Possible RL formulation

**State (observation):** - current node or current route position; -
destination or destination features; - local outgoing road options; -
edge costs; - closure/restriction indicators; - data freshness or
uncertainty features where useful; - optionally a bounded representation
of traffic/dynamic conditions.

**Action:** - choose an eligible outgoing edge/neighbor from the current
node.

**Transition:** - move to the next node and update simulated conditions
according to the environment.

**Reward (example structure):** - negative travel cost per step; - a
terminal bonus for reaching the destination; - a penalty for dead ends
or failed routes; - a large penalty for attempting a forbidden closed
edge in the simulation.

Reward values must be designed and tested, not guessed blindly. Keep
safety constraints outside the reward as hard action filters/validation
rules. A sufficiently negative reward does not guarantee that a learned
policy will never choose an unsafe action.

### Important RL design cautions

-   Avoid reward designs that encourage loops, short-term gains at the
    expense of completion, or exploiting a simulation bug.
-   Define a maximum episode length.
-   Ensure the destination condition is correct.
-   Prevent invalid/closed edges through action masking or explicit
    environment constraints.
-   Normalize or scale rewards thoughtfully.
-   Track training seeds and configuration.
-   Do not train on private or live emergency-location data.
-   Do not claim the model is safer or more effective without
    evaluation.
-   Save a simple reproducible baseline and compare fairly.
-   If RL performs worse than A\*, report that result honestly.
-   Do not use an experimental policy to direct real emergency
    responders in the prototype.

### Metrics for comparison

Measure at least: - successful route completion rate; - route
cost/distance; - estimated travel time under the same assumptions; -
number of forbidden-edge/closure violations (target: zero by design); -
no-route/failure rate; - computation time; - performance when closures
change; - performance on unseen network layouts/scenarios.

Run the same test scenarios for A\* and RL. Compare averages and
variability across multiple seeds rather than reporting one favorable
example.

------------------------------------------------------------------------

## 11. Simulation design

Start with small, deterministic networks: - a graph with two alternative
paths; - a graph where a closure blocks the shortest path; - a graph
where all paths are blocked; - a graph with one-way edges; - a graph
with stale/unverified closure data; - a graph with changing edge costs.

Each scenario should define: - graph topology; - edge lengths/costs; -
start and destination; - closure state and timestamp; - expected
baseline behavior; - evaluation metrics.

Use fixed seeds for reproducibility. Keep synthetic test scenarios
separate from real map data. The first RL environment should be simple
enough to inspect and debug visually or through logs.

------------------------------------------------------------------------

## 12. Data sources and map limitations

If the project uses real road data: - use an authorized data source and
check its current license and attribution requirements; - document the
download date, geographic coverage, version, coordinate reference
system, and preprocessing; - do not assume a road map includes current
flood damage, temporary closures, or passability; - keep road geometry
separate from live condition reports; - do not scrape services in
violation of their terms; - do not expose API keys in mobile code or
public repositories; - keep a small synthetic dataset so tests work
without internet.

For a student prototype, a small synthetic graph is sufficient to
demonstrate algorithm correctness. Real map data can be added once the
route contract and baseline are stable.

------------------------------------------------------------------------

## 13. Security, reliability, and safety

-   Validate all routing requests.
-   Set reasonable limits on request size, graph size, and computation
    time.
-   Handle invalid coordinates and unknown graph nodes safely.
-   Avoid leaking sensitive origin/destination information through logs.
-   Treat user-submitted road reports as untrusted.
-   Keep closure verification and freshness visible to callers.
-   Never claim that a computed route is guaranteed safe or open.
-   Distinguish a route-service failure from a legitimate no-route
    result.
-   Use timeouts and safe error responses.
-   Do not silently fall back to an unverified or stale route.
-   Keep safety constraints independent from RL reward optimization.
-   Ensure route recommendations are reviewed under the project's agreed
    response workflow.

------------------------------------------------------------------------

## 14. Development plan

### Stage 0 --- Agree on the contract

1.  Read `docs/ROUTING_CONTRACT.md` and related docs.
2.  Agree with Member 2 on how the route service is called.
3.  Agree with Members 1 and 5 on what route geometry and warnings they
    need.
4.  Decide the initial objective (distance or estimated travel time).
5.  Decide how road closures map to graph edges and how stale/unverified
    reports are treated.
6.  Confirm the coordinate format, units, and errors.

**Deliverable:** a route contract that all affected members accept.

### Stage 1 --- Small graph + A\* baseline

1.  Create a tiny synthetic graph.
2.  Implement A\* with a documented cost function and heuristic.
3.  Add tests for a known best path, directed roads, disconnected nodes,
    and ties.
4.  Add closure handling.
5.  Return no-route outcomes correctly.

**Deliverable:** tested routing logic independent of a live map service.

### Stage 2 --- Service API

1.  Add request/response schemas.
2.  Add a small FastAPI endpoint if the team has agreed to HTTP service
    integration.
3.  Validate inputs and return documented errors.
4.  Add health check and service setup instructions.
5.  Test the endpoint with fixed requests.

**Deliverable:** Member 2 can call the routing service with the agreed
contract.

### Stage 3 --- Dynamic conditions

1.  Load road conditions from a fixture or agreed API input.
2.  Apply verified closures and the agreed uncertainty policy.
3.  Return data freshness and warnings.
4.  Recalculate on request when conditions change.
5.  Test closures, stale reports, and all-paths-blocked scenarios.

**Deliverable:** routes respond predictably to road-condition changes.

### Stage 4 --- Evaluation and optional assignment

1.  Create repeatable routing scenarios.
2.  Measure A\* route cost, success rate, and computation time.
3.  If agreed, implement basic explainable rescue-team ranking.
4.  Document assumptions and limitations.

**Deliverable:** a reproducible baseline and clear performance metrics.

### Stage 5 --- Optional RL experiment

1.  Define the Gymnasium environment.
2.  Define state/action/reward and hard action constraints.
3.  Train PPO or another justified algorithm in simulation.
4.  Evaluate on unseen scenarios and multiple seeds.
5.  Compare against A\* fairly.
6.  Document whether RL adds value and why.

**Deliverable:** an experimental comparison, not an unsupported claim
that RL is superior.

### Stage 6 --- Integration and handoff

1.  Test the service from Member 2's backend.
2.  Confirm route response rendering with Members 1 and 5.
3.  Test no-route, timeout, bad input, and unavailable data.
4.  Update docs and share a sample request/response.
5.  Record tested versions and known limitations.

------------------------------------------------------------------------

## 15. GitHub workflow

Use the shared repository and a feature branch such as:

``` bash
git clone YOUR_SHARED_REPOSITORY_URL
cd disaster-management
git switch -c feature/routing-rl
git status
```

Commit small, focused changes:

``` bash
git add routing/
git commit -m "feat(routing): add tested A-star baseline"
git push -u origin feature/routing-rl
```

Open a pull request to `main` and include: - summary of the algorithm
and cost function; - data source or synthetic graph description; - tests
and commands run; - sample request/response; - evaluation results; -
assumptions and limitations; - any proposed contract changes.

Do not commit large trained models or sensitive map/location datasets
unless the team agrees on repository storage and licensing. Never commit
secrets.

------------------------------------------------------------------------

## 16. AI assistant context: paste into any AI tool

Your AI assistant may not know previous project conversations. Paste
this context and attach the relevant repository files before asking it
to code.

``` text
PROJECT: Disaster Management System

We are five members building a prototype for citizen emergency reporting and rescue coordination. The system must account for disasters that disrupt roads, internet, and mobile networks.

TEAM:
1. Member 1: Flutter citizen app, GPS, maps, offline SQLite, report UI.
2. Member 2: Node.js + Express backend, MySQL + Prisma, APIs, offline sync, weather.
3. Member 3: Bluetooth/offline device messaging, queues, acknowledgements, deduplication, bounded relay.
4. Member 4 (me): Python routing, road graph, dynamic A* baseline, route API, simulations, optional RL comparison.
5. Member 5: Next.js government/rescue dashboard, integration testing and demo.

MAIN FEATURES:
- Emergency reports with type, description, severity, time, location, optional photo.
- Offline local saving and later backend sync.
- Bluetooth exchange/relay between compatible nearby devices.
- Nearby assistance offers with distinct lifecycle states.
- Road closures/damage and dynamic route calculation.
- Rescue team assignments.
- Official-source weather alerts with source/freshness metadata.
- Authorized dashboard for incident monitoring.

MY ROLE:
Build a tested Python routing module using a road graph and dynamic A* first. Optionally evaluate RL in simulation only after the baseline works. Coordinate the route request/response contract with Member 2 and route display needs with Members 1 and 5.

RULES:
1. Read docs/ROUTING_CONTRACT.md, docs/API.md, docs/STATUS_LIFECYCLE.md, docs/DATABASE_SCHEMA.md, docs/SECURITY_AND_PRIVACY.md, and docs/TESTING.md when supplied.
2. Shared docs are the contract. Do not invent field names, status values, coordinate order, or API behavior.
3. Build a small synthetic graph and test A* before downloading large map data or training RL.
4. State the optimization objective and use a suitable heuristic. Avoid negative costs.
5. Apply agreed closure and freshness rules. Missing data does not prove a road is open.
6. Distinguish NO_ROUTE_FOUND from service/data failures.
7. Do not claim a computed route is guaranteed safe.
8. Keep safety constraints independent of RL rewards; forbidden actions should be prevented by the environment/policy.
9. Compare RL with A* on the same unseen test scenarios and metrics. If RL is worse, report that honestly.
10. Do not use experimental RL to direct real emergency responders in this prototype.
11. Add deterministic tests for known paths, closures, no route, invalid input, directed edges, and service failures.
12. Do not alter shared contracts without coordinating with affected members.
13. Make small changes and explain files/tests/commands.
14. If repository files are not supplied, do not pretend to have read them.
15. After implementation, summarize changed files, run instructions, tests, assumptions, results, and limitations.

TASK FOR THIS SESSION:
[Replace with one small task, e.g. "Inspect the supplied routing contract and design a minimal A* implementation plan. Do not edit files yet."]
```

------------------------------------------------------------------------

## 17. Suggested AI coding prompts

Use one prompt at a time and attach the relevant shared documents.

### Prompt 1 --- Inspect and plan

``` text
I am Member 4, responsible for routing and an optional RL experiment. Inspect the supplied repository and docs. Do not edit files yet. Identify the existing routing code, agreed API contract, coordinate formats, cost objective, closure schema, and test setup. List missing decisions and propose the smallest next implementation step. Do not assume files exist if they were not supplied.
```

### Prompt 2 --- Implement A\* only

``` text
Implement a small, testable Python A* route finder over a synthetic road graph. First explain the graph representation, edge-cost objective, heuristic, and files to change. Handle directed edges, invalid nodes, disconnected graphs, and no-route results. Add deterministic pytest tests for multiple paths, closures, and invalid input. Do not add RL or live map APIs yet. Follow docs/ROUTING_CONTRACT.md.
```

### Prompt 3 --- Add closure handling

``` text
Read docs/ROUTING_CONTRACT.md and docs/STATUS_LIFECYCLE.md. Implement the agreed road-closure/freshness policy without inventing status values. Verified full closures must be excluded if that is the agreed policy. Treat unverified/stale data according to the explicit project decision. Add tests where a closure changes the best path and where all routes are blocked. Report assumptions and unresolved policy decisions rather than guessing.
```

### Prompt 4 --- Add FastAPI service

``` text
Expose the existing tested routing logic through a small FastAPI service using the exact request/response contract in docs/ROUTING_CONTRACT.md. Add schema validation, a health endpoint, timeouts or computation limits as appropriate, and consistent error outcomes. Test successful route, no route, invalid request, missing graph data, and internal failure. Do not change shared fields without approval.
```

### Prompt 5 --- Evaluate baseline

``` text
Create a reproducible evaluation harness for A* using synthetic networks and fixed random seeds. Measure route success, route cost, estimated time if available, closure violations, and computation time. Keep training/test scenarios separate if an RL experiment is planned. Produce machine-readable results and a concise report of assumptions. Do not make unsupported claims.
```

### Prompt 6 --- Design RL environment

``` text
Only after the A* baseline and tests pass, design a small Gymnasium routing environment. First propose the observation/state, action space, transition logic, terminal conditions, reward components, hard safety/action constraints, and evaluation metrics. Identify how loops, dead ends, and reward exploitation will be prevented. Do not train a model until the environment passes basic tests and the team approves the design.
```

### Prompt 7 --- Train and compare RL fairly

``` text
Using the approved Gymnasium environment, train a small PPO agent only in simulation. Record seeds, hyperparameters, training configuration, and model version. Evaluate on the same held-out scenarios as A*. Compare route success, cost, travel time if modeled, forbidden-edge violations, and computation time over multiple seeds. Do not claim RL is better unless results support it. Do not use the learned policy for real emergency dispatch.
```

### Prompt 8 --- Integration audit

``` text
Compare the implemented route service with docs/ROUTING_CONTRACT.md and the backend's actual call. Check request/response fields, coordinate order, units, error distinctions, timeout behavior, and freshness metadata. Produce a mismatch report first. Do not modify the shared contract without coordination. Add integration tests for success, no route, timeout, and unavailable routing data.
```

------------------------------------------------------------------------

## 18. Testing checklist

### A\* baseline

-   [ ] Returns the expected least-cost path on a known graph.
-   [ ] Chooses the alternate path when the shortest path is closed.
-   [ ] Returns no route when all eligible paths are blocked.
-   [ ] Handles directed/one-way roads correctly.
-   [ ] Handles start equals destination according to the contract.
-   [ ] Rejects unknown nodes and invalid costs.
-   [ ] Heuristic matches the cost objective.
-   [ ] No negative edge costs are accepted.

### Dynamic road data

-   [ ] Verified closures follow the agreed policy.
-   [ ] Unverified reports follow the agreed uncertainty policy.
-   [ ] Stale closure data is not silently treated as current.
-   [ ] Data updates cause recalculation on the next route request.
-   [ ] The response communicates freshness/limitations.

### API and integration

-   [ ] Valid request returns the documented schema.
-   [ ] Invalid coordinates are rejected.
-   [ ] Coordinate order and units are correct.
-   [ ] No-route and service-unavailable are distinct.
-   [ ] Backend can call the service.
-   [ ] Timeout or malformed dependency response is handled safely.
-   [ ] Service does not crash on bad input.

### RL (only if implemented)

-   [ ] Environment reset/step behavior passes tests.
-   [ ] Episode termination and maximum steps are correct.
-   [ ] Forbidden actions are masked/rejected independently of reward.
-   [ ] No unintended infinite loops.
-   [ ] Fixed seeds give reproducible evaluation setup.
-   [ ] RL and A\* use the same held-out scenarios.
-   [ ] Multiple seeds are evaluated.
-   [ ] Negative or inconclusive results are reported honestly.

### Safety and documentation

-   [ ] No claim of guaranteed route safety.
-   [ ] Assumptions and data source/license are documented.
-   [ ] Synthetic fixtures make tests runnable offline.
-   [ ] No private user locations are committed.
-   [ ] API docs match the actual implementation.
-   [ ] Known limitations are visible to the team.

------------------------------------------------------------------------

## 19. What to do first

Follow this order to finish early without creating avoidable integration
work:

1.  Read the shared routing and architecture docs.
2.  Confirm the request/response contract and route objective with
    Member 2.
3.  Build a tiny synthetic road graph.
4.  Implement and test A\*.
5.  Add closure and no-route behavior.
6.  Expose the agreed route API.
7.  Integrate with the backend and confirm route display with Members 1
    and 5.
8.  Build a reproducible simulation/evaluation suite.
9.  Only then implement RL if time and measurable value justify it.
10. Document actual results, limitations, and tested behavior.

**Your first success milestone is a correct dynamic A\* baseline that
the rest of the system can call. RL is a research experiment after that
milestone, not a blocker for the core disaster-management workflow.**

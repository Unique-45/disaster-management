# Routing and Reinforcement Learning

## 1. Purpose, scope, and evidence

This document consolidates the routing proposal in [`docs/ROUTING_CONTRACT.md`](../ROUTING_CONTRACT.md) with source-level observations from the audited routing, backend, mobile, and dashboard revisions. It distinguishes implemented source behavior from proposed design. Source inspection does not prove runtime deployment or successful cross-service operation. No tests, builds, migrations, or services were run for this documentation work.

Audited source revisions: routing `188463866b4bea77da2e218d10a19df2a4c3e451`, backend `809cb67467e4c52a555cd888ecec0dd77cad986e`, mobile `edf3d49e24a1fe811ded6373ab8e1870dc9e4c4a`, and dashboard `46d7cb7c8550cd2658a778771cc6086b2782e6a1`.

Related documentation: [API Documentation](API_DOCUMENTATION.md), [System Architecture](../architecture/SYSTEM_ARCHITECTURE.md), [Component Diagram](../architecture/COMPONENT_DIAGRAM.md), [Sequence Diagrams](../architecture/SEQUENCE_DIAGRAMS.md), [Database Documentation](DATABASE_DOCUMENTATION.md), [Project Scope](../project-overview/PROJECT_SCOPE.md), and [SRS](../project-overview/SRS.md).

## 2. Module boundaries and implementation status

These are separate responsibilities:

| Capability | Question answered | Status in inspected source |
|---|---|---|
| Routing | Which feasible path connects these locations under the supplied graph and constraints? | A Python/FastAPI service implements conventional A* over a synthetic graph. Runtime and operational suitability are unverified. |
| Rescue prioritisation | Which incident should receive attention first? | No AI prioritisation implementation was established. |
| Rescue allocation | Which team or resource is assigned to an incident? | Backend assignment records and APIs exist; this is not proof of AI prioritisation. |
| Reinforcement Learning (RL) | Can a policy learn an allocation strategy in a validated simulation? | Proposed/research only; no environment, trained policy, or production RL model was established. |
| User Data Analysis and Report | How can report/user data be analysed and summarized? | Separate proposed module; no AI analysis implementation was established. |
| Central AI Integration | How might separate AI modules be coordinated? | Proposed only; no central orchestrator or model registry was established. |

The four AI/ML modules remain distinct: (1) Reinforcement Learning, (2) User Data Analysis and Report, (3) Rescue Prioritisation, and (4) Central AI Integration. A routing algorithm must not decide which citizen deserves rescue priority. Routing, prioritisation, assignment, and learned allocation are not interchangeable.

## 3. Existing routing architecture

The inspected routing source (`routing/app.py`, `models.py`, `astar.py`, `closure_manager.py`, `graph.py`, `config.py`) is a Python 3/FastAPI service using Pydantic models and NetworkX. It exposes `GET /health` and `POST /routes`. The health response reports status, service, algorithm, node count, and edge count. `routing/config.py` defaults `ROUTING_HOST` to `0.0.0.0` and `ROUTING_PORT` to `5001`; these are process configuration defaults only and do not establish that the service is deployed or running.

`POST /routes` returns HTTP 200 with the `RouteResult` JSON model for both `ROUTE_FOUND` and `NO_ROUTE_FOUND`. Successful geometry includes requested endpoints and graph points as `[longitude, latitude]` pairs. Named locations in request objects use `latitude` and `longitude`. The response includes `status`, `algorithm`, `coordinates`, `distanceMeters`, `estimatedDurationSeconds`, `calculatedAt`, and `warnings`. No-route results contain empty coordinates and zero distance/duration with a warning. The custom request-validation handler returns HTTP 400 with a direct JSON body containing `status: "INVALID_REQUEST"`, algorithm, empty coordinates, zero distance, timestamp, and warnings (duration is omitted). Coordinate-to-graph resolution errors raise HTTP 400 and use FastAPI's `{"detail": ...}` HTTP-exception body. These Python responses are not wrapped in the Express envelope.

The graph is deterministic, synthetic New Delhi data centered around Connaught Place, with 10 nodes and directed edges (including one-way roads). Distances use Haversine calculations; edge speeds are assigned values. It is not imported from a real road network. No live traffic feed, broad geographic coverage, or real-world road access guarantee was established. A calculated route is not a safety guarantee.

## 4. A* and route costs

The implemented search uses A* (`f = g + h`) over a NetworkX directed graph. It supports `DISTANCE` and `TRAVEL_TIME` cost objectives. Distance uses edge distance; travel time uses edge travel-time values and a Haversine-based heuristic whose maximum speed is configured as 120 km/h. Nonpositive edge costs are rejected. Search returns a path and accumulated distance/time, or no path.

This is conventional pathfinding, not Reinforcement Learning. The root proposal’s sequence—establish and evaluate a conventional A* baseline before considering RL—is retained as a proposed development approach, not a claim that a baseline evaluation has passed.

## 5. Road closures and safety behavior

The backend can look up selected `RoadClosure` rows when `avoidRoadClosureIds` is supplied, then maps closure metadata for the routing request. The inspected database model is point-based (latitude/longitude), rather than a road geometry model. The routing service buffers closures by a configured radius (default 100 m) and excludes affected edges, including edges near nodes or whose midpoint falls within the radius. The graph code supports an edge `closure_id` attribute, but the synthetic graph does not establish a populated closure-to-edge mapping.

The closure manager treats `CLEARED`, a `clearedAt` timestamp, or `REJECTED` verification as cleared. Expired closures can generate a warning but expiry alone does not unblock them. Stale closures generate warnings and remain blocking. Unverified closures generate warnings and are avoided by default (`avoid_unverified` configuration is true). Thus the current code does not automatically treat unverified reports as confirmed facts, but does apply a conservative routing exclusion; age, expiry, and verification policy may cause over-blocking and require owner review. The request’s `avoidUnverified` field is not applied by the inspected app configuration. The service also carries a safety disclaimer.

Hard route validity constraints must not be overridden by a learned reward. Unknown road conditions, emergency access restrictions, stale data, and missing coverage remain risks. Preserve closure provenance and freshness, show warnings, provide human review/override policy, and represent no-route explicitly. Alternative routes, closure trust rules, and operational authorization remain decisions; no assumption of safe access should be made.

## 6. Backend integration and actual contracts

The Express backend registers authenticated `POST /api/routes` and alias `POST /api/route`; there is no route-role restriction in the inspected registration. Its Zod validator accepts strict `start`, `destination`, optional `avoidRoadClosureIds`, and optional `algorithm`. Named coordinates use numeric latitude/longitude with geographic bounds. Unknown fields are rejected. The backend fetches closure records only for requested IDs; if lookup fails, it continues with IDs alone. The service forwards the request through an HTTP client to `{ROUTING_SERVICE_URL}/routes` with a 5-second default timeout.

The backend does not pass `costObjective`, closure objects supplied by a caller, or `avoidUnverified`. Although the Python Pydantic model includes `closures`, `costObjective` (`DISTANCE`/`TRAVEL_TIME`), and `avoidUnverified`, the Express public validator does not expose those fields. The Python service itself has no authentication in the inspected FastAPI source; network isolation or another protective boundary is not established here. Backend authentication therefore does not by itself establish protection of direct access to the routing service.

For a successful route calculation, Express returns HTTP 200 with `{success:true,data:<RouteResult>,requestId}`. Its centralized errors use `{success:false,error:{code,message,details},requestId}`. Route validation and upstream 4xx errors become HTTP 400 (`VALIDATION_ERROR`); authentication failures are 401 and inactive accounts are 403. The HTTP client treats a routing-service 5xx or connection failure as unavailable, translated to HTTP 503 (`SERVICE_UNAVAILABLE`); timeout becomes HTTP 504 (`GATEWAY_TIMEOUT`); invalid JSON or malformed required response fields become HTTP 502 (`BAD_GATEWAY`). Other upstream 4xx responses are translated to validation errors (HTTP 400). The Python service's custom validation response and coordinate-resolution `HTTPException` body are not the Express envelope. These behaviors describe source handling, not tested endpoint responses. This source-level connection across audited branch snapshots is not runtime verification.

## 7. Proposed routing contract (not the complete current API)

The following retains the useful root-document example as a proposal. It reflects the backend’s named-point and closure-ID fields, but does not expose Python-only options through the inspected backend contract:

```json
{
  "start": { "latitude": 28.6139, "longitude": 77.209 },
  "destination": { "latitude": 28.62, "longitude": 77.215 },
  "avoidRoadClosureIds": ["closure-123"]
}
```

The root proposal’s illustrative response uses `ROUTE_FOUND`, `algorithm: "A_STAR"`, `[longitude, latitude]` coordinates, `distanceMeters`, `calculatedAt`, and `warnings`. The source response additionally carries `estimatedDurationSeconds`; Express wraps it in `data`. Proposed outcomes distinguish route found, no route, and invalid input/service errors. Do not interpret a receipt or calculated route as dispatch, incident acceptance, or a safety guarantee. Internal service closure IDs, normalized closure records, and graph-version semantics need confirmation.

## 8. Mobile contract comparison and integration gaps

The inspected mobile routing repository sends `origin` rather than backend-required `start`, and includes `vehicleType` and `avoidUnverified`; the strict backend schema rejects unknown fields and requires `start`. The client parses fields such as `distance`, `duration`, `route`, and `blockedSegmentsExcluded`, while the backend response uses `distanceMeters`, `estimatedDurationSeconds`, and `coordinates` inside `data`. These differences are unresolved source-level contract mismatches, not confirmed runtime outcomes.

If any exception occurs while requesting or parsing a routing response, the mobile repository returns a two-point straight-line preview from origin to destination: `distanceMeters: 1500`, `estimatedDurationSeconds: 600`, `dataFreshness: cached`, and `algorithm: "LOCAL_FALLBACK"`. It sets status to route found and includes the warning `Direct connection to routing service unavailable. Displaying straight-line preview.` The source assigns this warning for caught exceptions generally, not only a proven connection outage. This fixed-value client fallback is not a route-service result or verified safe route. The inspected dashboard source did not establish a routing endpoint call. Reconcile request/response contracts and make fallback provenance and limitations visible before treating the mobile flow as integrated.

## 9. Reinforcement Learning — proposed research design

No RL environment, trained policy, or production inference path was established in the inspected source. If pursued, first define and review a reproducible simulation; do not replace the A* route planner with an allocation policy.

| Design element | Proposed scope; requires owner definition |
|---|---|
| State | Time-bounded simulated incidents, resource/team availability and capabilities, locations, constraints, and verified scenario conditions. Define permitted data and uncertainty explicitly. |
| Actions | Candidate resource-allocation decisions, subject to hard eligibility, capacity, and safety rules. Routing remains a separate path calculation. |
| Reward | A reviewed balance of response delay, coverage, resource use, fairness, and constraint violations. Document reward tradeoffs and gaming risks; safety constraints cannot be softened by reward. |
| Environment | Versioned, repeatable disaster scenarios with explicit transition rules and synthetic/authorized data. Simulation-to-reality limits must be reported. |
| Training | Controlled experiments with reproducible configuration and held-out scenarios; no training approach or policy is currently selected. |
| Evaluation | Compare allocation against suitable allocation baselines; compare A* only for pathfinding tasks. Measure response time, allocation quality, fairness, utilization, and safety violations. |
| Authorization | Outputs remain advisory until validated and explicitly authorized by responsible humans; retain override and auditability. |

Rescue Prioritisation should separately recommend incident order. User Data Analysis and Report should separately produce analytical summaries. Central AI Integration, if approved, may coordinate interfaces but must not be assumed to exist or to erase module boundaries.

### Task-matched RL baseline and authority

The audited A* service computes paths on a synthetic graph. It is a conventional, non-RL routing baseline and cannot establish rescue-priority or resource-allocation quality. The master SRS FR-AI-RL-01–03 and OD-09 leave the RL task, environment, state, actions, rewards, constraints, data and acceptance thresholds open. If a routing policy is approved, compare it with A* under the same routing objective and constraints; if an allocation policy is approved, select a comparable allocation baseline. No trained policy or operational dispatch authority is evidenced.

## 10. Evaluation and future test scenarios

These are proposed scenarios, not completed tests. Conventional routing evaluation should measure route distance, estimated travel time, feasibility, closure avoidance, no-route handling, response latency, and behavior across graph sizes. Include known-path and alternative-path graphs, blocked edges, no path, invalid coordinates, missing graph, coordinate order, stale/expired/cleared/unverified closure cases, lookup failure, routing timeout/unavailability, and API compatibility.

Safety evaluation should separately examine confirmed closure avoidance, uncertain and stale reports, unknown roads, warning generation, emergency access limitations, provenance/freshness, and human override. RL evaluation, only if approved, should use held-out disaster scenarios, suitable allocation baselines, reward-design review, reproducible metrics, safety violations, and simulation-to-reality limitations. No test result is asserted here.

## 11. Preserved proposal responsibilities and decisions

The root proposal assigned graph/A*, closure handling, no-route behavior, metrics, and RL comparison to “Member 4”; backend adapter, validation, closure retrieval, timeouts, and public API to “Member 2”; API/display/warnings/time to “Member 1”; and route/closure API testing to “Member 5”. These are historical proposed responsibilities only; current owners and approval are unverified.

Open decisions include road-graph source and coverage; closure identity, geometry, provenance, trust, expiry/staleness, and verification policy; whether closure IDs map to graph edges; supported objectives and travel-time assumptions; API/mobile contract and fallback semantics; service network protection; alternative-route behavior; latency/quality targets; metrics and test data; and whether RL is appropriate for an allocation problem. Do not silently resolve these decisions or imply live traffic, real-road coverage, or operational approval.

## 12. Cross-document discrepancies and source references

The API documentation and sequence diagrams describe the Express-to-FastAPI source connection and A* behavior. The system architecture likewise identifies the synthetic New Delhi graph, and the database documentation describes stored closure records rather than a routable road geometry dataset. Project Scope and SRS describe routing objectives and AI/ML work as requirements/proposals, not evidence of deployed capabilities. The root `ROUTING_CONTRACT.md` is proposal material; its ownership, contract details, and evaluation plan require confirmation. Mobile request/response shape differs from the backend contract as described above. Preserve these differences until owners reconcile them.

Primary routing source: `origin/feature/routing-rl` at `188463866b4bea77da2e218d10a19df2a4c3e451`, especially `routing/app.py`, `models.py`, `config.py`, `astar.py`, `closure_manager.py`, and `graph.py`. Backend source: `origin/feature/backend` at `809cb67467e4c52a555cd888ecec0dd77cad986e`, especially `backend/src/routes/routing.routes.ts`, `controllers/routing.controller.ts`, `validators/routing.validator.ts`, `services/routing.service.ts`, and `integrations/routing/httpRoutingClient.ts`. Client sources: mobile revision `edf3d49e24a1fe811ded6373ab8e1870dc9e4c4a` routing repository and dashboard revision `46d7cb7c8550cd2658a778771cc6086b2782e6a1` API client.

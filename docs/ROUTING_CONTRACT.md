# Routing Contract — Disaster Management System

**Documentation role (30 November 2026):** Candidate route request/response and test ideas. [Routing and RL technical reference](technical/ROUTING_RL.md) owns inspected FastAPI/A* behavior and client mismatches. This file is not an approved cross-client DTO. A* is not RL; an RL baseline must match the chosen task. OD-08, OD-09 and OD-15 remain pending.

**Status:** Proposed interface. Confirm with Members 2 and 4.

## Purpose
Calculate a route between a start and destination using a road graph and applicable road-closure information. Implement conventional A* first. RL is a later experiment, not a prerequisite. A calculated route is not a guarantee of safety.

## Responsibilities
- **Member 4:** road graph, A* baseline, closure handling, no-route response, metrics, repeatable RL comparison.
- **Member 2:** backend adapter, input validation, closure data, timeouts, public route API.
- **Member 1:** request route through the agreed API and display route, warnings and calculation time.
- **Member 5:** test route and closure display through the API.

## Proposed request
The public request is defined in `API.md`:
```json
{
  "start": {"latitude": 28.6139, "longitude": 77.209},
  "destination": {"latitude": 28.62, "longitude": 77.215},
  "avoidRoadClosureIds": ["closure-123"]
}
```
Agree whether the internal routing service receives closure IDs, normalized closure records, a graph version, or another representation.

## Proposed response
```json
{
  "status": "ROUTE_FOUND",
  "algorithm": "A_STAR",
  "coordinates": [[77.209, 28.6139], [77.211, 28.616], [77.215, 28.62]],
  "distanceMeters": 1200,
  "calculatedAt": "2026-10-27T10:05:00Z",
  "warnings": []
}
```
Coordinate arrays use `[longitude, latitude]`. Outcomes include `ROUTE_FOUND` and `NO_ROUTE_FOUND`. Invalid input and service failures must have distinct error responses.

## Road closures and uncertainty
Preserve closure ID, source, reported/received time, expiry, verification status, and agreed geometry/segment representation. Define how the router treats stale, expired and unverified closures. If graph/closure data is missing or stale, expose that limitation.

## Baseline before RL
1. Build a small test graph.
2. Verify A* on known paths.
3. Test blocked edges and alternate paths.
4. Test no-route cases.
5. Record baseline metrics.
6. Create a repeatable simulation.
7. Compare RL with a task-matched baseline only after OD-09 defines the environment, states, actions, rewards and objective. A* can be a baseline for a comparable routing task; it is not automatically a baseline for allocation.

Potential metrics: route cost/distance, estimated travel time if valid, computation time, success rate, constraint violations, and performance under changing closures. Do not claim RL is better unless results support it.

## Safety and tests
Never let a reward override hard route-validity constraints. Test known path, alternate path, no route, invalid coordinates, missing graph, stale closures, service timeout, coordinate order, and API compatibility. Never describe a route as guaranteed safe.

## Decisions required
Graph/data source, closure representation and trust policy, route cost, service transport, timeouts, evaluation metrics, and RL experiment scope.

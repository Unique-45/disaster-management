"""Read-only road routing over operator-provisioned graph and condition snapshots."""
import hashlib
import hmac
import json
import math
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, TypeAdapter

from pipeline import ROUTE_POLICY_VERSION, a_star_path, rollout_route_policy

MAX_SNAP_METERS = 50
MAX_NODES = 20_000
MAX_EDGES = 60_000
MAX_FILE_BYTES = 32 * 1024 * 1024
Coordinate = tuple[float, float]


class StrictInput(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Position(StrictInput):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)

    def point(self):
        return self.longitude, self.latitude


class RoadRequest(StrictInput):
    start: Position
    destination: Position
    algorithm: Literal["A_STAR", "RL"] = "A_STAR"
    previousRevision: str | None = Field(default=None, pattern=r"^[a-f0-9]{64}$")


class Edge(StrictInput):
    start: str = Field(min_length=1, max_length=191)
    end: str = Field(min_length=1, max_length=191)
    meters: float = Field(gt=0, le=100_000)
    seconds: int = Field(gt=0, le=86_400)
    permitted: bool
    geometry: list[Coordinate] = Field(min_length=2, max_length=500)


class Graph(StrictInput):
    source: str = Field(min_length=1, max_length=160)
    version: str = Field(min_length=1, max_length=100)
    dataMode: Literal["APPROVED_ROAD_NETWORK", "SIMULATED"]
    license: str = Field(min_length=1, max_length=160)
    importedAt: AwareDatetime
    validUntil: AwareDatetime
    travelMode: Literal["RESCUE_MOTOR_VEHICLE"]
    nodes: dict[str, Position] = Field(min_length=2, max_length=MAX_NODES)
    edges: list[Edge] = Field(max_length=MAX_EDGES)


class Condition(StrictInput):
    start: str = Field(min_length=1, max_length=191)
    end: str = Field(min_length=1, max_length=191)
    kind: Literal["CLOSURE", "FLOOD", "DISASTER_HAZARD"]
    status: Literal["VERIFIED_PROHIBITED", "VERIFIED_ADVISORY", "REPORTED", "STALE"]
    source: str = Field(min_length=1, max_length=160)
    observedAt: AwareDatetime
    validUntil: AwareDatetime


class Snapshot(StrictInput):
    id: str = Field(min_length=1, max_length=100)
    graphSha256: str
    source: str = Field(min_length=1, max_length=160)
    observedAt: AwareDatetime
    validUntil: AwareDatetime
    conditions: list[Condition] = Field(max_length=5000)


class PolicyAction(StrictInput):
    start: str = Field(min_length=1, max_length=191)
    end: str = Field(min_length=1, max_length=191)
    value: float


ActionTable = Annotated[list[PolicyAction], Field(min_length=1, max_length=MAX_EDGES)]


class FrozenPolicy(StrictInput):
    graphSha256: str
    version: str = Field(min_length=1, max_length=100)
    modelVersion: Literal[ROUTE_POLICY_VERSION]
    destination: str
    actions: ActionTable


class FrozenPolicyBundle(StrictInput):
    graphSha256: str
    version: str = Field(min_length=1, max_length=100)
    modelVersion: Literal[ROUTE_POLICY_VERSION]
    destinations: dict[str, ActionTable] = Field(min_length=1, max_length=MAX_NODES)


policy_format = TypeAdapter(FrozenPolicy | FrozenPolicyBundle)


class FieldApproval(StrictInput):
    graphSha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    policySha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    ownerDecisionRef: str = Field(min_length=1, max_length=160, pattern=r"^[a-zA-Z0-9.:/_-]+$")
    independentValidationRef: str = Field(min_length=1, max_length=160, pattern=r"^[a-zA-Z0-9.:/_-]+$")
    safetyReviewRef: str = Field(min_length=1, max_length=160, pattern=r"^[a-zA-Z0-9.:/_-]+$")
    validFrom: AwareDatetime
    validUntil: AwareDatetime


def approved_field_policy(graph, digest, now):
    raw = os.environ.get("RESQ_MODEL4_FIELD_APPROVAL", "")
    if graph.dataMode != "APPROVED_ROAD_NETWORK" or len(raw) > 2048:
        return None
    try:
        approval = FieldApproval.model_validate_json(raw)
    except (ValueError, RecursionError):
        return None
    return approval if approval.graphSha256 == digest and approval.validFrom <= now < approval.validUntil else None

def read_artifact(path):
    with Path(path).open("rb") as stream:
        data = stream.read(MAX_FILE_BYTES + 1)
    if len(data) > MAX_FILE_BYTES:
        raise ValueError("Routing artifact exceeds the size limit")
    return data


def distance(a, b):
    lon1, lat1, lon2, lat2 = map(math.radians, (*a, *b))
    chord = math.sin((lat1-lat2)/2)**2 + math.cos(lat1)*math.cos(lat2)*math.sin((lon1-lon2)/2)**2
    return 12_742_000 * math.asin(math.sqrt(min(1, chord)))


def load_network(now):
    raw = read_artifact(os.environ["ROUTING_APPROVED_GRAPH_FILE"])
    digest = hashlib.sha256(raw).hexdigest()
    if not hmac.compare_digest(digest, os.environ["RESQ_ASSIGNED_ROUTING_GRAPH_SHA256"]):
        raise ValueError("Unexpected graph digest")
    graph = Graph.model_validate_json(raw)
    if graph.dataMode == "SIMULATED" and (os.environ.get("RESQ_LOCAL_DEMO") != "true"
                                           or os.environ.get("NODE_ENV") == "production"):
        raise ValueError("Simulation graph is disabled")
    snapshot = Snapshot.model_validate_json(read_artifact(os.environ["ROUTING_CONDITION_SNAPSHOT_FILE"]))
    if (not graph.importedAt <= now < graph.validUntil or snapshot.graphSha256 != digest
            or not snapshot.observedAt <= now < snapshot.validUntil
            or now - snapshot.observedAt >= timedelta(hours=1)):
        raise ValueError("Road data is stale or incompatible")
    return graph, snapshot, digest


def index_edges(graph):
    edges = {}
    for edge in graph.edges:
        key = (edge.start, edge.end)
        if (edge.start == edge.end or key in edges or edge.start not in graph.nodes or edge.end not in graph.nodes
                or edge.geometry[0] != graph.nodes[edge.start].point() or edge.geometry[-1] != graph.nodes[edge.end].point()
                or any(not (-180 <= lon <= 180 and -90 <= lat <= 90) for lon, lat in edge.geometry)
                or sum(distance(a, b) for a, b in zip(edge.geometry, edge.geometry[1:])) > edge.meters + 1):
            raise ValueError("Invalid directed road geometry")
        edges[key] = edge
    return edges


def path_edges(path, start, goal, edges, excluded):
    if not path or path[0] != start or path[-1] != goal or len(set(path)) != len(path):
        return None
    keys = list(zip(path, path[1:]))
    if any(key not in edges or key in excluded for key in keys):
        return None
    return keys


def load_policy(path, pin=None):
    if not path:
        return None, None, "POLICY_MISSING"
    try:
        raw = read_artifact(path)
        fingerprint = hashlib.sha256(raw).hexdigest()
        if pin and not hmac.compare_digest(pin, fingerprint):
            return None, None, "POLICY_INVALID"
        return policy_format.validate_json(raw), fingerprint, None
    except FileNotFoundError:
        return None, None, "POLICY_MISSING"
    except (OSError, ValueError, RecursionError):
        return None, None, "POLICY_INVALID"


def policy_route(policy, digest, start, goal, neighbors, edges, excluded, baseline_cost):
    if policy.graphSha256 != digest:
        return None, "POLICY_INVALID"
    actions = (policy.destinations.get(goal) if isinstance(policy, FrozenPolicyBundle)
               else policy.actions if policy.destination == goal else None)
    if not actions:
        return None, "POLICY_DESTINATION_NOT_COVERED"
    q = {(action.start, action.end): action.value for action in actions}
    if len(q) != len(actions) or not q.keys() <= edges.keys():
        return None, "POLICY_INVALID"
    try:
        route = rollout_route_policy(start, goal, neighbors, q)
        keys = path_edges(route, start, goal, edges, excluded)
        if keys is None:
            return None, "POLICY_ROUTE_INVALID"
        if sum(edges[key].seconds for key in keys) > baseline_cost:
            return None, "POLICY_HIGHER_COST"
        return keys, None
    except Exception:
        return None, "POLICY_INFERENCE_FAILED"


def route_on_network(request, graph, snapshot, digest, now, *, simulation_policy=None, field_approval=None, field_policy=None, revision_key=None):
    edges = index_edges(graph)
    excluded = {key for key, edge in edges.items() if not edge.permitted}
    notices = []
    valid_until = min(graph.validUntil, snapshot.validUntil, snapshot.observedAt + timedelta(hours=1))
    for condition in snapshot.conditions:
        key = (condition.start, condition.end)
        if (key not in edges or condition.observedAt > now or condition.validUntil <= condition.observedAt
                or (condition.kind == "CLOSURE" and condition.status == "VERIFIED_ADVISORY")):
            raise ValueError("Invalid condition evidence")
        status = condition.status
        if condition.validUntil <= now or now - condition.observedAt >= timedelta(hours=1):
            status = "STALE"
        else:
            valid_until = min(valid_until, condition.validUntil, condition.observedAt + timedelta(hours=1))
        if status != "VERIFIED_ADVISORY":
            excluded.add(key)
        notices.append({"kind": condition.kind, "status": status, "source": condition.source,
                        "observedAt": condition.observedAt.isoformat(), "validUntil": condition.validUntil.isoformat(),
                        "segment": key,
                        "coordinate": edges[key].geometry[len(edges[key].geometry) // 2]})

    policy, policy_digest, fallback = None, None, "RL_SIMULATION_ONLY"
    if field_approval:
        policy, policy_digest, fallback = load_policy(field_policy, field_approval.policySha256)
        valid_until = min(valid_until, field_approval.validUntil)
    elif simulation_policy is not None:
        policy, policy_digest, fallback = load_policy(simulation_policy)

    revision = None
    if revision_key:
        revision_data = [digest, snapshot.model_dump(mode="json"), request.start.point(),
                         request.destination.point(), [notice["status"] for notice in notices],
                         request.algorithm, policy_digest, fallback,
                         field_approval.model_dump(mode="json") if field_approval else None]
        revision = hmac.digest(revision_key, json.dumps(revision_data, sort_keys=True).encode(), "sha256").hex()
        if request.previousRevision == revision:
            return {"status": "UNCHANGED", "revision": revision}

    points = {node: position.point() for node, position in graph.nodes.items()}
    start, goal = (min(points, key=lambda n: (distance(point, points[n]), n))
                   for point in (request.start.point(), request.destination.point()))
    snap = [round(distance(point, points[node]), 1) for point, node in
            ((request.start.point(), start), (request.destination.point(), goal))]
    provenance = {"graphSha256": digest, "graphSource": graph.source, "graphVersion": graph.version,
                  "graphLicense": graph.license,
                  "graphImportedAt": graph.importedAt.isoformat(), "closureSnapshotId": snapshot.id,
                  "closureSource": snapshot.source, "closureObservedAt": snapshot.observedAt.isoformat(),
                  "validUntil": valid_until.isoformat()}
    result = {"status": "NO_ROUTE_FOUND", "algorithm": "A_STAR", "dataMode": graph.dataMode, "revision": revision, "coordinates": [], "distanceMeters": 0,
              "calculatedAt": now.isoformat(), "provenance": provenance, "conditions": notices,
              "alternatives": [], "fallbackReason": fallback or "NO_FEASIBLE_ROAD_PATH", "mapRoads": [],
              "warnings": ["Road conditions may change. The snapshot cannot establish that unreported roads are clear.",
                           "Travel time uses the graph's road speeds and excludes the gaps to matched road nodes.",
                           "Authorized personnel decide whether to use a route."]}
    if field_approval:
        result["approval"] = field_approval.model_dump(mode="json")
    if simulation_policy is not None or field_approval:
        result.update(modelVersion=ROUTE_POLICY_VERSION, policyVersion=policy.version if policy else None,
                      policySha256=policy_digest)
    if simulation_policy is not None:
        result["dataMode"] = "SIMULATED"
    if max(distance(p, points[n]) for p, n in ((request.start.point(), start),
                                              (request.destination.point(), goal))) > MAX_SNAP_METERS:
        return {**result, "reason": "OUTSIDE_ROAD_COVERAGE"}
    # Nearby graph edges provide geographic context without relying on remote map tiles.
    vicinity = {node for node, point in points.items()
                if min(distance(point, points[start]), distance(point, points[goal])) <= 300}
    result["mapRoads"] = [edge.geometry for edge in sorted(edges.values(), key=lambda e: (e.start, e.end))
                          if edge.start in vicinity or edge.end in vicinity][:24]
    if start == goal:
        return {**result, "reason": "SAME_MATCHED_ROAD_NODE"}

    neighbors = {node: [] for node in points}
    for a, b in sorted(edges.keys() - excluded):
        neighbors[a].append(b)
    # Derive a consistent lower bound from the maximum edge speed in this graph.
    max_speed = max((distance(points[a], points[b]) / edge.seconds
                     for (a, b), edge in edges.items()), default=0)

    def solve(adjacency):
        return a_star_path(start, goal, adjacency, lambda a, b: edges[a, b].seconds,
                           lambda a, b: distance(points[a], points[b]) / max_speed if max_speed else 0)

    baseline = solve(neighbors)
    keys = path_edges(baseline[0], start, goal, edges, excluded) if baseline else None
    if keys is None:
        return {**result, "reason": "NO_FEASIBLE_ROAD_PATH",
                "fallbackReason": fallback or "NO_FEASIBLE_ROAD_PATH"}

    def describe(path):
        coordinates = list(edges[path[0]].geometry)
        for key in path[1:]:
            coordinates.extend(edges[key].geometry[1:])
        if len(coordinates) > 12_000:
            raise ValueError("Route geometry exceeds the response limit")
        return {"coordinates": coordinates, "distanceMeters": round(sum(edges[k].meters for k in path), 1),
                "estimatedDurationSeconds": sum(edges[k].seconds for k in path)}

    primary = keys
    if policy:
        candidate, reason = policy_route(policy, digest, start, goal, neighbors, edges, excluded, baseline[1])
        result["fallbackReason"] = reason
        if candidate:
            primary = candidate
            result["algorithm"] = "RL"

    alternatives = []
    accepted = [set(primary)]
    # Bound the number of repeated searches even for long primary routes.
    for a, b in sorted(primary, key=lambda k: -edges[k].meters)[:6]:
        modified = {**neighbors, a: [node for node in neighbors[a] if node != b]}
        option = solve(modified)
        alternative = path_edges(option[0], start, goal, edges, excluded | {(a, b)}) if option else None
        if not alternative:
            continue
        length = sum(edges[k].meters for k in alternative)
        if all(sum(edges[k].meters for k in alternative if k not in prior) >= length * .2 for prior in accepted):
            alternatives.append({"algorithm": "A_STAR", **describe(alternative)})
            accepted.append(set(alternative))
        if len(alternatives) == 2:
            break

    selected_path = (hmac.digest(revision_key, json.dumps([digest, primary]).encode(), "sha256").hex()
                     if revision_key else None)
    return {**result, **describe(primary), "status": "ROUTE_FOUND", "snapDistanceMeters": snap,
            "alternatives": alternatives, "pathFingerprint": selected_path}

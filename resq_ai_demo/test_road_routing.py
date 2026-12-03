"""Directed road and frozen-policy tests on generated synthetic data."""
import hashlib
import json
import os
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from itertools import combinations
from tempfile import TemporaryDirectory
from unittest.mock import patch

from pipeline import a_star_path
from road_routing import (Graph, RoadRequest, Snapshot, distance, load_network, path_edges,
                          route_on_network, ROUTE_POLICY_VERSION)

NOW = datetime(2026, 12, 2, 10, tzinfo=timezone.utc)
POSITIONS = {"a": (0, 0), "b": (.001, 0), "c": (.001, .001), "d": (.002, 0)}


def fixture(now=NOW):
    nodes = {n: {"longitude": latlon[0], "latitude": latlon[1]} for n, latlon in POSITIONS.items()}
    edges = [{"start": a, "end": b, "seconds": seconds, "permitted": allowed,
              "geometry": [POSITIONS[a], POSITIONS[b]],
              "meters": round(distance(POSITIONS[a], POSITIONS[b]), 1) + 1}
             for a, b, seconds, allowed in [("a", "b", 10, True), ("b", "d", 10, True),
                                            ("a", "c", 20, True), ("c", "d", 20, True),
                                            ("a", "d", 1, False)]]
    graph = Graph(source="generated graph", version="synthetic-v1", dataMode="SIMULATED",
                  license="test fixture", importedAt=now-timedelta(days=1), validUntil=now+timedelta(days=1),
                  travelMode="RESCUE_MOTOR_VEHICLE", nodes=nodes, edges=edges)
    digest = hashlib.sha256(graph.model_dump_json().encode()).hexdigest()
    snapshot = Snapshot(id="road-evidence-1", source="simulated authority", graphSha256=digest,
                        observedAt=now-timedelta(minutes=1), validUntil=now+timedelta(minutes=20), conditions=[])
    return graph, snapshot, digest


class RoadRoutingTest(unittest.TestCase):
    def setUp(self):
        self.graph, self.snapshot, self.digest = fixture()
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name)
        self.request = RoadRequest(start=self.graph.nodes["a"], destination=self.graph.nodes["d"])

    def solve(self, snapshot=None, **kwargs):
        return route_on_network(self.request, self.graph, snapshot or self.snapshot, self.digest, NOW, **kwargs)

    def policy(self, preferred="b"):
        path = self.directory / "policy.json"
        path.write_text(json.dumps({"graphSha256": self.digest, "modelVersion": ROUTE_POLICY_VERSION,
                                   "destination": "d", "version": "fixture-policy-1",
                                   "actions": [{"start": "a", "end": preferred, "value": 3},
                                               {"start": preferred, "end": "d", "value": 4}]}))
        return path

    def condition(self, start="a", end="b", kind="CLOSURE", status="VERIFIED_PROHIBITED"):
        return {"start": start, "end": end, "kind": kind, "status": status, "source": "fixture report",
                "observedAt": NOW-timedelta(minutes=3), "validUntil": NOW+timedelta(minutes=5)}

    def snapshot_with(self, *conditions):
        return Snapshot.model_validate({**self.snapshot.model_dump(), "conditions": conditions})

    def test_private_field_gate_requires_current_reviews_and_the_exact_policy(self):
        with patch.dict(os.environ, {"RESQ_AI_SHARED_KEY": "test-only-local-demo-key-00000000"}):
            from private_api import approved_road_route

        policy = self.policy()
        reviewed_graph = self.graph.model_copy(update={"dataMode": "APPROVED_ROAD_NETWORK"})
        fields = {
            "graphSha256": self.digest, "policySha256": hashlib.sha256(policy.read_bytes()).hexdigest(),
            "ownerDecisionRef": "test/owner", "independentValidationRef": "test/evaluation",
            "safetyReviewRef": "test/safety",
            "validFrom": (NOW-timedelta(minutes=1)).isoformat(),
            "validUntil": (NOW+timedelta(minutes=1)).isoformat(),
        }
        self.request.algorithm = "RL"
        with patch.dict(os.environ, {"ROUTING_FROZEN_POLICY_FILE": str(policy),
                                     "RESQ_ASSIGNED_ROUTING_EXERCISE_RL": "false"}), patch(
            "private_api.load_network", return_value=(reviewed_graph, self.snapshot, self.digest)
        ), patch("private_api.datetime") as clock:
            clock.now.return_value = NOW
            for inactive in ({}, {**fields, "ownerDecisionRef": ""},
                             {**fields, "graphSha256": "c" * 64}, {**fields, "validUntil": NOW.isoformat()}):
                with self.subTest(inactive=inactive), patch.dict(
                    os.environ, {"RESQ_MODEL4_FIELD_APPROVAL": json.dumps(inactive)}
                ):
                    self.assertEqual(approved_road_route(self.request)["fallbackReason"], "RL_SIMULATION_ONLY")
            with patch.dict(os.environ, {"RESQ_MODEL4_FIELD_APPROVAL": json.dumps(fields)}):
                approved = approved_road_route(self.request)
                self.assertEqual(approved["algorithm"], "RL")
                self.assertEqual(approved["approval"]["policySha256"], fields["policySha256"])
                self.assertEqual(datetime.fromisoformat(approved["provenance"]["validUntil"]),
                                 datetime.fromisoformat(fields["validUntil"]))
                self.request.previousRevision = approved["revision"]
                self.assertEqual(approved_road_route(self.request)["status"], "UNCHANGED")
                policy.write_text(policy.read_text() + " ")
                fallback = approved_road_route(self.request)
                self.assertEqual(fallback["fallbackReason"], "POLICY_INVALID")
                self.assertNotEqual(fallback["revision"], approved["revision"])

    def test_road_cost_extent_restriction_and_alternative(self):
        result = self.solve()
        self.assertEqual(result["status"], "ROUTE_FOUND")
        self.assertEqual(result["coordinates"], [POSITIONS[n] for n in ("a", "b", "d")])
        self.assertEqual(result["estimatedDurationSeconds"], 20)
        self.assertEqual(result["alternatives"][0]["estimatedDurationSeconds"], 40)
        self.assertEqual(result["fallbackReason"], "RL_SIMULATION_ONLY")
        self.assertEqual(result["provenance"]["graphSha256"], self.digest)

    def test_frozen_policy_is_deterministic_reports_version_and_never_trains(self):
        with patch("pipeline.fit_route_policy", side_effect=AssertionError("inference attempted to train")):
            path = self.policy()
            first = self.solve(simulation_policy=path)
            self.assertEqual(first, self.solve(simulation_policy=path))
        self.assertEqual(first["algorithm"], "RL")
        self.assertEqual(first["estimatedDurationSeconds"], 20)
        self.assertEqual(first["modelVersion"], ROUTE_POLICY_VERSION)
        self.assertEqual(first["policyVersion"], "fixture-policy-1")

    def test_frozen_bundle_routes_to_more_than_one_covered_destination(self):
        path = self.policy()
        bundle = json.loads(path.read_text())
        first_actions = bundle.pop("actions")
        bundle.pop("destination")
        bundle["destinations"] = {"d": first_actions, "b": [{"start": "a", "end": "b", "value": 9}]}
        path.write_text(json.dumps(bundle))
        self.assertEqual(self.solve(simulation_policy=path)["algorithm"], "RL")
        self.request.destination = self.graph.nodes["b"]
        self.assertEqual(self.solve(simulation_policy=path)["estimatedDurationSeconds"], 10)
        self.assertEqual(self.solve(simulation_policy=path)["algorithm"], "RL")
        self.request.destination = self.graph.nodes["c"]
        self.assertEqual(self.solve(simulation_policy=path)["fallbackReason"], "POLICY_DESTINATION_NOT_COVERED")

    def test_invalid_missing_higher_cost_and_failed_policy_fall_back(self):
        path = self.policy("c")
        self.assertEqual(self.solve(simulation_policy=path)["fallbackReason"], "POLICY_HIGHER_COST")
        path.write_text("malformed")
        self.assertEqual(self.solve(simulation_policy=path)["fallbackReason"], "POLICY_INVALID")
        self.assertEqual(self.solve(simulation_policy=self.directory/"missing")["fallbackReason"], "POLICY_MISSING")
        with patch("road_routing.rollout_route_policy", side_effect=RuntimeError("model error")):
            self.assertEqual(self.solve(simulation_policy=self.policy())["fallbackReason"], "POLICY_INFERENCE_FAILED")
        with patch("road_routing.rollout_route_policy", return_value=["a", "b", "a", "d"]):
            self.assertEqual(self.solve(simulation_policy=self.policy())["fallbackReason"], "POLICY_ROUTE_INVALID")

    def test_active_closure_hard_block_with_fallback(self):
        snapshot = self.snapshot_with(self.condition())
        result = self.solve(snapshot, simulation_policy=self.policy())
        self.assertEqual(result["fallbackReason"], "POLICY_ROUTE_INVALID")
        self.assertEqual(result["coordinates"], [POSITIONS[n] for n in ("a", "c", "d")])
        self.assertEqual(result["conditions"][0]["status"], "VERIFIED_PROHIBITED")
        self.assertEqual(result["alternatives"], [])

    def test_disconnection_with_reported_flood_preserves_uncertainty(self):
        snapshot = self.snapshot_with(self.condition(), self.condition(end="c", kind="FLOOD", status="REPORTED"))
        result = self.solve(snapshot, simulation_policy=self.policy())
        self.assertEqual(result["status"], "NO_ROUTE_FOUND")
        self.assertEqual(result["conditions"][1]["status"], "REPORTED")

    def test_directed_out_of_coverage_and_hard_transition_checks(self):
        self.request = RoadRequest(start=self.graph.nodes["d"], destination=self.graph.nodes["a"])
        self.assertEqual(self.solve()["status"], "NO_ROUTE_FOUND")
        self.request = RoadRequest(start=self.graph.nodes["a"], destination={"latitude": 2, "longitude": 3})
        self.assertEqual(self.solve()["reason"], "OUTSIDE_ROAD_COVERAGE")
        for nodes in (["a", "b", "d"], ["a", "b", "a", "d"], ["b", "d"], ["a", "b"]):
            self.assertIsNone(path_edges(nodes, "a", "d", {("a", "b"): 1, ("b", "d"): 1}, {("b", "d")}))

    def test_astar_cost_matches_dijkstra_under_each_fixture_closure_combination(self):
        permitted = {(edge.start, edge.end): edge.seconds for edge in self.graph.edges if edge.permitted}
        for count in range(len(permitted) + 1):
            for closed in combinations(permitted, count):
                with self.subTest(closed=closed):
                    neighbors = {node: [] for node in self.graph.nodes}
                    for start, end in permitted.keys() - set(closed):
                        neighbors[start].append(end)
                    baseline = a_star_path("a", "d", neighbors, lambda a, b: permitted[a, b], lambda _a, _b: 0)
                    snapshot = self.snapshot_with(*(self.condition(start=a, end=b) for a, b in closed))
                    result = self.solve(snapshot)
                    self.assertEqual(result.get("estimatedDurationSeconds"), baseline[1] if baseline else None)

    def test_version_rechecks_respond_to_closure_and_destination_changes(self):
        key = b"test"
        first = self.solve(revision_key=key)
        self.request.previousRevision = first["revision"]
        self.assertEqual(self.solve(revision_key=key)["status"], "UNCHANGED")
        self.assertEqual(self.solve(self.snapshot_with(self.condition()), revision_key=key)["estimatedDurationSeconds"], 40)
        self.request.destination = self.graph.nodes["b"]
        self.assertEqual(self.solve(revision_key=key)["estimatedDurationSeconds"], 10)

    def test_expired_conditions_are_marked_stale_and_excluded(self):
        expired = self.condition()
        expired["validUntil"] = NOW - timedelta(minutes=1)
        result = self.solve(self.snapshot_with(expired))
        self.assertEqual(result["conditions"][0]["status"], "STALE")
        self.assertEqual(result["estimatedDurationSeconds"], 40)

    def test_verified_flood_advisory_remains_visible_and_ambiguous_closure_is_rejected(self):
        advisory = self.snapshot_with(self.condition(kind="FLOOD", status="VERIFIED_ADVISORY"))
        self.assertEqual(self.solve(advisory)["estimatedDurationSeconds"], 20)
        self.assertEqual(self.solve(advisory)["conditions"][0]["status"], "VERIFIED_ADVISORY")
        with self.assertRaises(ValueError):
            self.solve(self.snapshot_with(self.condition(status="VERIFIED_ADVISORY")))

    def test_missing_and_expired_graph_are_unavailable_even_with_fresh_conditions(self):
        graph_path = self.directory / "graph.json"
        snapshot_path = self.directory / "snapshot.json"
        expired = self.graph.model_copy(update={"validUntil": NOW})
        raw = expired.model_dump_json()
        pin = hashlib.sha256(raw.encode()).hexdigest()
        snapshot_path.write_text(self.snapshot.model_copy(update={"graphSha256": pin}).model_dump_json())
        with patch.dict(os.environ, {"ROUTING_APPROVED_GRAPH_FILE": str(graph_path),
                                     "RESQ_ASSIGNED_ROUTING_GRAPH_SHA256": pin,
                                     "ROUTING_CONDITION_SNAPSHOT_FILE": str(snapshot_path),
                                     "RESQ_LOCAL_DEMO": "true", "NODE_ENV": "test"}):
            with self.assertRaises(FileNotFoundError):
                load_network(NOW)
            graph_path.write_text(raw)
            with self.assertRaisesRegex(ValueError, "stale"):
                load_network(NOW)

    def test_pinned_graph_and_current_matching_closure_snapshot_are_required(self):
        graph, snapshot = (self.directory / name for name in ("graph.json", "snapshot.json"))
        graph.write_text(self.graph.model_dump_json())
        snapshot.write_text(self.snapshot.model_dump_json())
        with patch.dict(os.environ, {"ROUTING_APPROVED_GRAPH_FILE": str(graph),
                                     "RESQ_ASSIGNED_ROUTING_GRAPH_SHA256": self.digest,
                                     "ROUTING_CONDITION_SNAPSHOT_FILE": str(snapshot),
                                     "RESQ_LOCAL_DEMO": "true", "NODE_ENV": "test"}):
            self.assertEqual(load_network(NOW)[2], self.digest)
            with patch.dict(os.environ, {"NODE_ENV": "production"}):
                with self.assertRaises(ValueError):
                    load_network(NOW)
            with self.assertRaises(ValueError):
                load_network(NOW + timedelta(hours=1))
            graph.write_text(graph.read_text() + " ")
            with self.assertRaises(ValueError):
                load_network(NOW)


class FrozenExerciseTest(unittest.TestCase):
    def test_private_demo_reads_frozen_policy_without_training(self):
        from train_route_exercise_policy import train

        with patch.dict(os.environ, {"RESQ_AI_SHARED_KEY": "test-only-local-demo-key-00000000", "NODE_ENV": "test"}):
            from private_api import RouteExercise, route_exercise
            saved = json.loads(Path(__file__).with_name("route_exercise_policy.json").read_bytes())
            self.assertEqual(saved, train())
            body = RouteExercise(start="station", goal="hospital", asOf=NOW, evidenceAt=NOW)
            with patch("pipeline.fit_route_policy", side_effect=AssertionError("request attempted training")):
                self.assertEqual(route_exercise(body)["chosen"], "rl")
                self.assertEqual(route_exercise(body)["policyVersion"], ROUTE_POLICY_VERSION)
                with patch("private_api.Path.read_bytes", side_effect=FileNotFoundError):
                    self.assertEqual(route_exercise(body)["chosen"], "a_star")

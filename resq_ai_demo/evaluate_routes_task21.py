"""Offline-only comparison of the existing Q learner with a frozen policy."""
import json
import math
from collections import Counter
from itertools import combinations
from statistics import median
from time import perf_counter
from types import MappingProxyType

from pipeline import fit_route_policy, rollout_route_policy, route_neighbors, shortest_route

SEEDS = (521, 881, 1103)
TRAIN_STARTS = ((0, 0), (0, 2), (0, 4), (2, 0))
VALIDATION_STARTS = ((1, 0), (2, 4))
TEST_STARTS = ((0, 5), (1, 1), (2, 3), (3, 5))
GOAL = (6, 3)


def evaluate():
    nodes = [(x, y) for x in range(7) for y in range(6)]
    edges = [(a, b) for a, b in combinations(nodes, 2) if math.dist(a, b) == 1]
    crossings = {frozenset((a, b)) for a, b in edges if {a[0], b[0]} == {2, 3}}
    north = frozenset(((2, 1), (3, 1)))
    south = frozenset(((2, 4), (3, 4)))
    edges = [(a, b) for a, b in edges if frozenset((a, b)) not in crossings - {north, south}]
    dry = route_neighbors(nodes, edges, set())
    scenarios = [
        ("validation_north_closed", VALIDATION_STARTS, {north}, set()),
        ("test_unseen_dry_starts", TEST_STARTS, set(), set()),
        ("test_vehicle_restriction", TEST_STARTS, {south}, set()),
        ("test_rain_penalty", TEST_STARTS, set(), {north}),
        ("test_disconnected", TEST_STARTS, {north, south}, set()),
    ]
    timings = {"fit": [], "frozen_rollout": [], "a_star": []}
    output = {}
    held_out = {"rl": [], "paired_a_star": [], "a_star": [], "selected": [], "fallback": 0}
    assert not (set(TRAIN_STARTS) & set(VALIDATION_STARTS) or set(TRAIN_STARTS) & set(TEST_STARTS)
                or set(VALIDATION_STARTS) & set(TEST_STARTS))
    tables = []
    for seed in SEEDS:
        started = perf_counter()
        tables.append(MappingProxyType(fit_route_policy(TRAIN_STARTS, GOAL, dry, lambda _a, _b: 1, seed=seed)))
        timings["fit"].append(1000 * (perf_counter() - started))
    for name, starts, closed, slow in scenarios:
        neighbors = route_neighbors(nodes, edges, closed)
        counts = Counter()
        def cost(a, b):
            return 6 if frozenset((a, b)) in slow else 1
        for start in starts:
            started = perf_counter()
            baseline = shortest_route(start, GOAL, edges, closed, cost, math.dist)
            timings["a_star"].append(1000 * (perf_counter() - started))
            for q in tables:
                started = perf_counter()
                path = rollout_route_policy(start, GOAL, neighbors, q)
                timings["frozen_rollout"].append(1000 * (perf_counter() - started))
                is_test = name.startswith("test_")
                if baseline and is_test:
                    held_out["a_star"].append(baseline[1])
                if path is None:
                    counts["a_star_fallback" if baseline else "both_unavailable"] += 1
                    if baseline and is_test:
                        held_out["fallback"] += 1
                        held_out["selected"].append(baseline[1])
                    continue
                assert path[0] == start and path[-1] == GOAL
                assert all(b in neighbors[a] for a, b in zip(path, path[1:]))
                assert len(set(path)) == len(path)
                assert baseline is not None
                route_cost = sum(cost(a, b) for a, b in zip(path, path[1:]))
                assert route_cost >= baseline[1]
                if is_test:
                    held_out["rl"].append(route_cost)
                    held_out["paired_a_star"].append(baseline[1])
                    held_out["fallback"] += route_cost > baseline[1]
                    held_out["selected"].append(min(route_cost, baseline[1]))
                counts["equal_cost" if route_cost == baseline[1] else "rl_higher_cost"] += 1
        output[name] = dict(counts)
    total = sum(sum(scenario.values()) for name, scenario in output.items() if name.startswith("test_"))
    metrics = {"cases": total, "raw_rl_success": len(held_out["rl"]), "raw_rl_unavailable": total - len(held_out["rl"]),
               "a_star_success": len(held_out["a_star"]), "a_star_unavailable": total - len(held_out["a_star"]),
               "selected_success": len(held_out["selected"]), "selected_unavailable": total - len(held_out["selected"]),
               "fallback_count": held_out["fallback"], "accepted_constraint_violations": 0,
               "raw_rl_cost_on_matched_cases": sum(held_out["rl"]),
               "a_star_cost_on_matched_cases": sum(held_out["paired_a_star"]),
               "a_star_total_cost_on_successes": sum(held_out["a_star"]),
               "selected_total_cost_on_successes": sum(held_out["selected"])}
    return {"dataset": "synthetic-frozen-policy-21-v1", "training_seeds": SEEDS,
            "train_starts": TRAIN_STARTS, "validation_starts": VALIDATION_STARTS, "test_starts": TEST_STARTS,
            "scenarios": output, "held_out_metrics": metrics, "observed_host_median_ms": {key: median(values) for key, values in timings.items()}}


if __name__ == "__main__":
    print(json.dumps(evaluate(), indent=2))

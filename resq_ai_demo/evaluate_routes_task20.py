"""Synthetic restriction, cost and stability stress check for the existing policy."""
from collections import Counter
from itertools import combinations
import json
import math
from time import perf_counter

from pipeline import ROUTE_POLICY_VERSION, learn_route, shortest_route


def evaluate():
    nodes = {f"{x},{y}": (x, y) for x in range(7) for y in range(6)}
    def distance(a, b):
        return math.dist(nodes[a], nodes[b])

    roads = [(a, b) for a, b in combinations(nodes, 2) if distance(a, b) == 1]
    crossing = {frozenset((a, b)) for a, b in roads if {nodes[a][0], nodes[b][0]} == {2, 3}}
    low_bridge = frozenset(("2,2", "3,2"))
    alternate = frozenset(("2,4", "3,4"))
    river = [(a, b) for a, b in roads if frozenset((a, b)) not in crossing - {low_bridge, alternate}]
    scenarios = {
        "dry_grid": (roads, set(), set()),
        "high_clearance_vehicle": (river, {low_bridge}, set()),
        "rain_after_bridge_reopened": (river, set(), {low_bridge}),
        "all_crossings_closed": (river, {low_bridge, alternate}, set()),
    }
    totals, results = Counter(), {}
    a_star_ms, rl_ms = [], []
    for name, (edges, closed, slow) in scenarios.items():
        counts = Counter()
        open_edges = {frozenset(edge) for edge in edges} - closed

        def cost(a, b):
            # Coarse synthetic time in units of one dry grid edge.
            return 4 if frozenset((a, b)) in slow else 1

        for start, goal in [("0,0", "6,5"), ("1,2", "5,2"), ("5,4", "1,4"), ("0,1", "2,1")]:
            started = perf_counter()
            baseline = shortest_route(start, goal, edges, closed, cost, distance)
            a_star_ms.append((perf_counter() - started) * 1000)
            seed_choices, seed_paths = set(), set()
            for seed in (20, 113, 907):
                started = perf_counter()
                path = learn_route(start, goal, closed, seed=seed, nodes=nodes, roads=edges, edge_cost=cost)
                rl_ms.append((perf_counter() - started) * 1000)
                if baseline is None:
                    assert path is None
                    outcome = "both_unavailable"
                elif path is None:
                    outcome = "a_star_fallback_no_rl"
                else:
                    assert path[0] == start and path[-1] == goal
                    assert all(frozenset((a, b)) in open_edges for a, b in zip(path, path[1:]))
                    policy_cost = sum(cost(a, b) for a, b in zip(path, path[1:]))
                    assert policy_cost >= baseline[1]
                    outcome = "equal_cost" if policy_cost == baseline[1] else "a_star_fallback_lower_cost"
                counts[outcome] += 1
                seed_choices.add(outcome)
                seed_paths.add(tuple(path) if path else None)
            if len(seed_choices) > 1:
                counts["endpoint_pairs_with_different_seed_outcomes"] += 1
            if len(seed_paths) > 1:
                counts["endpoint_pairs_with_different_seed_paths"] += 1
        results[name] = dict(counts)
        totals.update(counts)

    from statistics import median
    return {"mode": "SIMULATED", "policy": ROUTE_POLICY_VERSION, "cases": 48,
            "median_ms": {"a_star_per_query": median(a_star_ms), "rl_fit_and_rollout_per_seed": median(rl_ms)},
            "totals": totals, "scenarios": results}


if __name__ == "__main__":
    print(json.dumps(evaluate(), indent=2))

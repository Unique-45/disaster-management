"""Replay the rescue Q-learning policy on synthetic scenario families, seed set 19-v1."""
import itertools
import json
import math
from collections import Counter

from pipeline import ROUTE_POLICY_VERSION, learn_route, shortest_route


def evaluate():
    results = Counter()
    details = {}
    positions = {f"{x},{y}": (x, y) for x in range(4) for y in range(4)}
    def straight(a, b):
        return math.dist(positions[a], positions[b])
    grid = [(a, b) for a, b in itertools.combinations(positions, 2) if straight(a, b) == 1]
    bridges = [(a, b) for a, b in grid if
               not (sorted((positions[a][0], positions[b][0])) == [1, 2] and positions[b][1] not in (0, 3))]
    river_bridges = {frozenset((f"1,{y}", f"2,{y}")) for y in (0, 3)}
    full_station_closure = {frozenset(edge) for edge in grid if "0,0" in edge}
    scenarios = {
        "street_grid": (grid, set(), set()),
        "one_bridge_closed": (bridges, {frozenset(("1,0", "2,0"))}, set()),
        "all_bridges_closed": (bridges, river_bridges, set()),
        "rain_slowdown": (grid, set(), {frozenset(edge) for edge in grid if positions[edge[0]][1] == 0}),
        "road_reopened_with_traffic": (bridges, set(), river_bridges),
        "station_disconnected": (grid, full_station_closure, set())
    }
    for name, (roads, closed, slow) in scenarios.items():
        outcomes = Counter()
        def edge_cost(a, b):
            return straight(a, b) * (3 if frozenset((a, b)) in slow else 1)
        for start, goal in (("0,0", "3,3"), ("0,0", "3,0"), ("3,3", "0,0"), ("0,1", "3,1")):
            baseline = shortest_route(start, goal, roads, closed, edge_cost, straight)
            for seed in (19, 71, 144):
                path = learn_route(start, goal, closed, seed=seed, nodes=positions, roads=roads, edge_cost=edge_cost)
                if baseline is None:
                    assert path is None
                    outcomes["no_route"] += 1
                    continue
                if path is None:
                    outcomes["fallback_no_rl_route"] += 1
                    continue
                edges = list(zip(path, path[1:]))
                assert path[0] == start and path[-1] == goal
                open_roads = {frozenset(road) for road in roads} - closed
                assert all(frozenset(edge) in open_roads for edge in edges)
                cost = sum(edge_cost(*edge) for edge in edges)
                assert cost >= baseline[1]
                outcomes["matched_a_star" if cost == baseline[1] else "fallback_lower_a_star_cost"] += 1
        results.update(outcomes)
        details[name] = dict(outcomes)
    return {"policyVersion": ROUTE_POLICY_VERSION, "suite": "synthetic-grid-bridges-v1",
            "seedSet": [19, 71, 144], "total": sum(results.values()), "outcomes": results, "scenarios": details}


if __name__ == "__main__":
    print(json.dumps(evaluate(), indent=2))

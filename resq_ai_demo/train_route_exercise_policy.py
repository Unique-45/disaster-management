"""Emit the frozen five-node exercise policy. This script has no service entry point."""
import json

from pipeline import NODES, ROADS, ROUTE_POLICY_VERSION, fit_route_policy, gap, route_neighbors


def train():
    neighbors = route_neighbors(NODES, ROADS, set())
    tables = {}
    for goal in NODES:
        policy = fit_route_policy([node for node in NODES if node != goal], goal, neighbors, gap,
                                  episodes=1500, seed=0)
        tables[goal] = [[a, b, value] for (a, b), value in sorted(policy.items())]
    return {"modelVersion": ROUTE_POLICY_VERSION, "graphVersion": "five-node-demo-v1",
            "episodesPerGoal": 1500, "seed": 0, "tables": tables}


if __name__ == "__main__":
    print(json.dumps(train(), sort_keys=True, separators=(",", ":")))

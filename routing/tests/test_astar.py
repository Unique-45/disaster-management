"""
Unit tests for A* Pathfinding Algorithm (Conventional A*).
Strictly verifies requirements 1, 2, 3, 4, 7, 8 from USER_REQUEST.
"""
import pytest
import networkx as nx
from astar import a_star_search, compute_heuristic


def test_1_known_shortest_route(linear_graph):
    """1. Shortest route discovery: verifies A* picks shortest path A -> B -> D over A -> C -> D."""
    path, dist, time = a_star_search(linear_graph, "A", "D", cost_objective="DISTANCE")
    assert path == ["A", "B", "D"]
    assert dist == 200.0
    assert time == 18.0


def test_2_alternative_route_after_closure(linear_graph):
    """2. Alternative route: when edge (A, B) is blocked, A* dynamically reroutes via A -> C -> D."""
    excluded = {("A", "B")}
    path, dist, time = a_star_search(linear_graph, "A", "D", cost_objective="DISTANCE", excluded_edges=excluded)
    assert path == ["A", "C", "D"]
    assert dist == 300.0
    assert time == 27.0


def test_3_all_routes_blocked(linear_graph):
    """3. All routes blocked: when both paths are blocked, returns None and 0.0 distance."""
    excluded = {("A", "B"), ("A", "C")}
    path, dist, time = a_star_search(linear_graph, "A", "D", cost_objective="DISTANCE", excluded_edges=excluded)
    assert path is None
    assert dist == 0.0
    assert time == 0.0


def test_4_directed_roads_and_one_way_restrictions(default_graph):
    """4. Directed roads: verifies router respects one-way restrictions."""
    # In default_graph, BHAI_VIR_SINGH -> CP_NORTH is one-way.
    # Moving in the forward direction is possible:
    path_fwd, _, _ = a_star_search(default_graph, "BHAI_VIR_SINGH", "CP_NORTH")
    assert path_fwd == ["BHAI_VIR_SINGH", "CP_NORTH"]

    # Moving in reverse CP_NORTH -> BHAI_VIR_SINGH cannot directly use that edge:
    path_rev, _, _ = a_star_search(default_graph, "CP_NORTH", "BHAI_VIR_SINGH")
    assert path_rev is not None
    # Must route through two-way ring road instead of reversing on one-way
    assert path_rev[1] != "BHAI_VIR_SINGH"


def test_7_negative_edge_costs_rejected(linear_graph):
    """7. Negative edge costs: algorithm strictly rejects negative costs."""
    linear_graph["A"]["B"]["distance_meters"] = -50.0
    with pytest.raises(ValueError, match="Invalid non-positive distance cost"):
        a_star_search(linear_graph, "A", "D")


def test_7_zero_edge_costs_rejected(linear_graph):
    """7. Zero edge costs: algorithm strictly rejects zero costs."""
    linear_graph["A"]["B"]["distance_meters"] = 0.0
    with pytest.raises(ValueError, match="Invalid non-positive distance cost"):
        a_star_search(linear_graph, "A", "D")


def test_8_start_equals_destination(linear_graph):
    """8. Start equals destination: returns immediate path [node], 0.0 distance, 0.0 time."""
    path, dist, time = a_star_search(linear_graph, "A", "A")
    assert path == ["A"]
    assert dist == 0.0
    assert time == 0.0


def test_disconnected_graph():
    """Disconnected graph: when destination is on a disconnected component, returns None."""
    G = nx.DiGraph()
    G.add_node("N1", latitude=28.61, longitude=77.20)
    G.add_node("N2", latitude=28.62, longitude=77.21)
    G.add_node("ISOLATED", latitude=28.70, longitude=77.30)
    G.add_edge("N1", "N2", distance_meters=100.0, speed_kmh=40.0, travel_time_seconds=9.0)

    path, dist, time = a_star_search(G, "N1", "ISOLATED")
    assert path is None
    assert dist == 0.0


def test_unknown_nodes(linear_graph):
    """Unknown nodes: raises ValueError when start or goal not in graph."""
    with pytest.raises(ValueError, match="Start node 'NON_EXISTENT' not found"):
        a_star_search(linear_graph, "NON_EXISTENT", "D")

    with pytest.raises(ValueError, match="Goal node 'NON_EXISTENT' not found"):
        a_star_search(linear_graph, "A", "NON_EXISTENT")


def test_travel_time_cost_objective(linear_graph):
    """Verifies TRAVEL_TIME cost objective: faster road preferred even if longer distance."""
    # Path A -> B -> D has distance 200m at 40 km/h = 18s
    # Make Path A -> C -> D have distance 220m at 100 km/h = 7.92s
    linear_graph["A"]["C"]["distance_meters"] = 110.0
    linear_graph["A"]["C"]["travel_time_seconds"] = 3.96
    linear_graph["C"]["D"]["distance_meters"] = 110.0
    linear_graph["C"]["D"]["travel_time_seconds"] = 3.96

    # With DISTANCE objective, A -> B -> D is chosen (200m < 220m)
    path_dist, d, _ = a_star_search(linear_graph, "A", "D", cost_objective="DISTANCE")
    assert path_dist == ["A", "B", "D"]

    # With TRAVEL_TIME objective, A -> C -> D is chosen (7.92s < 18s)
    path_time, _, t = a_star_search(linear_graph, "A", "D", cost_objective="TRAVEL_TIME")
    assert path_time == ["A", "C", "D"]

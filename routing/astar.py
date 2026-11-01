"""
A* (A-Star) Pathfinding Algorithm Implementation for Road Graphs.
Formula: f(n) = g(n) + h(n)
Strictly adheres to docs/ROUTING_CONTRACT.md and docs/API.md.
"""
import heapq
import networkx as nx
from typing import Optional, List, Tuple, Dict
from graph import haversine_distance


MAX_NETWORK_SPEED_MPS = 120.0 * 1000.0 / 3600.0  # 33.33 m/s upper bound for time heuristic


def compute_heuristic(
    graph: nx.DiGraph,
    node: str,
    goal: str,
    cost_objective: str = "DISTANCE"
) -> float:
    """
    Computes admissible heuristic h(n) for node towards goal.
    - For DISTANCE: Haversine distance in meters (never overestimates spherical distance).
    - For TRAVEL_TIME: Haversine distance / max_network_speed_mps (never overestimates travel time).
    """
    node_data = graph.nodes[node]
    goal_data = graph.nodes[goal]
    h_dist = haversine_distance(
        node_data["latitude"], node_data["longitude"],
        goal_data["latitude"], goal_data["longitude"]
    )

    if cost_objective == "TRAVEL_TIME":
        return h_dist / MAX_NETWORK_SPEED_MPS
    return h_dist


def a_star_search(
    graph: nx.DiGraph,
    start_node: str,
    goal_node: str,
    cost_objective: str = "DISTANCE",
    excluded_edges: Optional[set] = None
) -> Tuple[Optional[List[str]], float, float]:
    """
    Performs A* search from start_node to goal_node on graph.
    
    Returns:
        (path_nodes, total_distance_meters, total_travel_time_seconds)
        If no route found, returns (None, 0.0, 0.0).
    
    Raises:
        ValueError: If start/goal not in graph, or negative edge costs detected.
    """
    if start_node not in graph:
        raise ValueError(f"Start node '{start_node}' not found in road graph")
    if goal_node not in graph:
        raise ValueError(f"Goal node '{goal_node}' not found in road graph")

    excluded_edges = excluded_edges or set()

    # Edge Case: Start equals Destination
    if start_node == goal_node:
        return [start_node], 0.0, 0.0

    # Priority queue stores tuples: (f_score, tie_breaker_counter, current_node)
    counter = 0
    open_set = []
    
    h_start = compute_heuristic(graph, start_node, goal_node, cost_objective)
    heapq.heappush(open_set, (h_start, counter, start_node))

    came_from: Dict[str, str] = {}
    g_score: Dict[str, float] = {node: float("inf") for node in graph.nodes}
    g_score[start_node] = 0.0

    dist_accum: Dict[str, float] = {start_node: 0.0}
    time_accum: Dict[str, float] = {start_node: 0.0}

    visited = set()

    while open_set:
        current_f, _, current = heapq.heappop(open_set)

        if current == goal_node:
            # Reconstruct path
            path = [current]
            while current in came_from:
                current = came_from[current]
                path.append(current)
            path.reverse()
            return path, dist_accum[goal_node], time_accum[goal_node]

        if current in visited:
            continue
        visited.add(current)

        for neighbor in graph.neighbors(current):
            # Check if edge is dynamically blocked or closed
            if (current, neighbor) in excluded_edges:
                continue

            edge_data = graph[current][neighbor]
            if edge_data.get("is_closed", False):
                continue

            edge_dist = edge_data.get("distance_meters", 0.0)
            edge_time = edge_data.get("travel_time_seconds", 0.0)

            # Strict validation: reject negative or zero edge traversal costs
            if edge_dist <= 0:
                raise ValueError(
                    f"Invalid non-positive distance cost ({edge_dist}) on edge ({current}, {neighbor})"
                )
            if edge_time <= 0:
                raise ValueError(
                    f"Invalid non-positive time cost ({edge_time}) on edge ({current}, {neighbor})"
                )

            edge_cost = edge_dist if cost_objective == "DISTANCE" else edge_time
            tentative_g = g_score[current] + edge_cost

            if tentative_g < g_score[neighbor]:
                came_from[neighbor] = current
                g_score[neighbor] = tentative_g
                dist_accum[neighbor] = dist_accum[current] + edge_dist
                time_accum[neighbor] = time_accum[current] + edge_time

                h_val = compute_heuristic(graph, neighbor, goal_node, cost_objective)
                f_score = tentative_g + h_val

                counter += 1
                heapq.heappush(open_set, (f_score, counter, neighbor))

    # Queue exhausted without reaching goal
    return None, 0.0, 0.0

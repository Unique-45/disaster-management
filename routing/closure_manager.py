"""
Road Closure and Obstacle Management for Dynamic Routing.
Adheres strictly to docs/ROUTING_CONTRACT.md and docs/STATUS_LIFECYCLE.md.
"""
from datetime import datetime, timezone
import math
import networkx as nx
from typing import List, Set, Tuple, Optional
from models import RouteObstacleClosure
from graph import haversine_distance


def is_closure_expired(closure: RouteObstacleClosure, now: Optional[datetime] = None) -> bool:
    """
    Checks if a road closure has expired based on its expiresAt timestamp.
    """
    if not closure.expiresAt:
        return False

    now = now or datetime.now(timezone.utc)
    try:
        # Support ISO 8601 parsing
        exp_time = datetime.fromisoformat(closure.expiresAt.replace("Z", "+00:00"))
        return now > exp_time
    except Exception:
        return False


def is_closure_stale(
    closure: RouteObstacleClosure,
    stale_threshold_hours: float = 24.0,
    now: Optional[datetime] = None
) -> bool:
    """
    Checks if a closure report is older than stale_threshold_hours.
    """
    if not closure.reportedAt:
        return False

    now = now or datetime.now(timezone.utc)
    try:
        rep_time = datetime.fromisoformat(closure.reportedAt.replace("Z", "+00:00"))
        age_hours = (now - rep_time).total_seconds() / 3600.0
        return age_hours > stale_threshold_hours
    except Exception:
        return False


def identify_blocked_edges(
    graph: nx.DiGraph,
    closures: List[RouteObstacleClosure],
    avoid_closure_ids: Optional[List[str]] = None,
    hazard_radius_meters: float = 100.0,
    avoid_unverified: bool = True,
    stale_threshold_hours: float = 24.0
) -> Tuple[Set[Tuple[str, str]], List[str]]:
    """
    Identifies edges to be excluded during A* search based on road closures.
    
    Returns:
        (excluded_edges_set, warnings_list)
    """
    excluded_edges: Set[Tuple[str, str]] = set()
    warnings: List[str] = []
    avoid_closure_ids_set = set(avoid_closure_ids or [])

    now = datetime.now(timezone.utc)

    for closure in closures:
        # Check explicit avoidance by ID
        is_requested = closure.id in avoid_closure_ids_set
        
        # 1. Skip expired closures
        if is_closure_expired(closure, now=now):
            warnings.append(f"Ignored expired road closure '{closure.id}'.")
            continue

        # 2. Check stale closure condition
        if is_closure_stale(closure, stale_threshold_hours=stale_threshold_hours, now=now):
            warnings.append(
                f"Closure '{closure.id}' is older than {stale_threshold_hours} hours (stale data policy)."
            )

        # 3. Check verification policy
        is_unverified = (closure.verificationStatus or "").upper() == "UNVERIFIED"
        if is_unverified:
            if not avoid_unverified and not is_requested:
                warnings.append(
                    f"Permitted transit near unverified road closure '{closure.id}' per policy."
                )
                continue
            else:
                warnings.append(
                    f"Rerouting to avoid unverified citizen hazard report '{closure.id}'."
                )

        # 4. Find graph nodes / edges within hazard radius
        closure_lat = closure.latitude
        closure_lon = closure.longitude
        effective_radius = (
            closure.radiusMeters
            if closure.radiusMeters is not None and closure.radiusMeters > 0
            else hazard_radius_meters
        )
        matched_nodes = set()

        for node, data in graph.nodes(data=True):
            dist = haversine_distance(closure_lat, closure_lon, data["latitude"], data["longitude"])
            if dist <= effective_radius:
                matched_nodes.add(node)

        # Exclude all incoming and outgoing edges to affected nodes
        for node in matched_nodes:
            for neighbor in graph.successors(node):
                excluded_edges.add((node, neighbor))
            for predecessor in graph.predecessors(node):
                excluded_edges.add((predecessor, node))

        # Also check edges whose midpoint or endpoints match closure
        for u, v, edata in graph.edges(data=True):
            u_data = graph.nodes[u]
            v_data = graph.nodes[v]
            mid_lat = (u_data["latitude"] + v_data["latitude"]) / 2.0
            mid_lon = (u_data["longitude"] + v_data["longitude"]) / 2.0
            if haversine_distance(closure_lat, closure_lon, mid_lat, mid_lon) <= effective_radius:
                excluded_edges.add((u, v))

            # Match explicit closure_id attribute on edges if present
            if edata.get("closure_id") == closure.id:
                excluded_edges.add((u, v))

    return excluded_edges, warnings

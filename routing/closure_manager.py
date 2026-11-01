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


def is_closure_cleared(closure: RouteObstacleClosure) -> bool:
    """
    Checks if there is explicit evidence that the road closure has been cleared or invalidated.
    Per project schema and lifecycle contracts:
    - Prisma status == 'CLEARED'
    - clearedAt timestamp is set
    - verificationStatus == 'REJECTED' (operator invalidated the report)
    """
    if (closure.status or "").upper() == "CLEARED":
        return True
    if closure.clearedAt:
        return True
    if (closure.verificationStatus or "").upper() == "REJECTED":
        return True
    return False


def is_closure_expired(closure: RouteObstacleClosure, now: Optional[datetime] = None) -> bool:
    """
    Checks if a road closure has expired based on its expiresAt timestamp.
    """
    if not closure.expiresAt:
        return False

    now = now or datetime.now(timezone.utc)
    try:
        # Support ISO 8601 parsing with timezone offsets
        exp_time = datetime.fromisoformat(closure.expiresAt.replace("Z", "+00:00"))
        # Ensure now is timezone-aware for comparison
        if exp_time.tzinfo is not None and now.tzinfo is None:
            now = now.replace(tzinfo=timezone.utc)
        elif exp_time.tzinfo is None and now.tzinfo is not None:
            exp_time = exp_time.replace(tzinfo=timezone.utc)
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
        if rep_time.tzinfo is not None and now.tzinfo is None:
            now = now.replace(tzinfo=timezone.utc)
        elif rep_time.tzinfo is None and now.tzinfo is not None:
            rep_time = rep_time.replace(tzinfo=timezone.utc)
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
    stale_threshold_hours: float = 24.0,
    now: Optional[datetime] = None
) -> Tuple[Set[Tuple[str, str]], List[str]]:
    """
    Identifies edges to be excluded during A* search based on road closures.
    
    Enforces the four approved safety policies:
    Policy A: Default 100m buffer radius, overridable by explicit radiusMeters.
    Policy B: Stale closures (>24h) continue blocking roads with warning.
    Policy C: Unverified closures are avoided by default.
    Policy D: Expired closures continue blocking unless explicit clearance is established.
    
    Returns:
        (excluded_edges_set, warnings_list)
    """
    excluded_edges: Set[Tuple[str, str]] = set()
    warnings: List[str] = []
    avoid_closure_ids_set = set(avoid_closure_ids or [])

    now = now or datetime.now(timezone.utc)

    for closure in closures:
        # 1. Check if hazard has been explicitly cleared under project contracts
        if is_closure_cleared(closure):
            warnings.append(
                f"Road closure '{closure.id}' is confirmed cleared; transit permitted."
            )
            continue

        # 2. Check expired closure condition (Policy D)
        # Expiry alone must NOT automatically reopen a road without confirmed clearance
        if is_closure_expired(closure, now=now):
            warnings.append(
                f"Closure '{closure.id}' is past its scheduled expiry time, but retains active blocking until clearance is confirmed."
            )

        # 3. Check stale closure condition (Policy B)
        # Closures older than 24 hours must continue blocking roads with warning
        if is_closure_stale(closure, stale_threshold_hours=stale_threshold_hours, now=now):
            warnings.append(
                f"Closure '{closure.id}' is older than {stale_threshold_hours} hours (stale data policy); road remains blocked."
            )

        # 4. Check verification policy (Policy C)
        # Avoid unverified citizen closures by default
        is_unverified = (closure.verificationStatus or "").upper() == "UNVERIFIED"
        if is_unverified:
            warnings.append(
                f"Rerouting to avoid unverified citizen hazard report '{closure.id}'."
            )

        # 5. Determine effective hazard buffer radius (Policy A)
        effective_radius = (
            closure.radiusMeters
            if closure.radiusMeters is not None and closure.radiusMeters > 0
            else hazard_radius_meters
        )

        closure_lat = closure.latitude
        closure_lon = closure.longitude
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

        # Also check edges whose midpoint matches closure buffer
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

    return excluded_edges, warnings

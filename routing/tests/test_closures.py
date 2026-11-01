"""
Unit tests for Road Closure Management and Hazard Filtering.
Strictly verifies requirements 2, 9, 10 from USER_REQUEST.
"""
from datetime import datetime, timezone, timedelta
from models import RouteObstacleClosure
from closure_manager import (
    identify_blocked_edges,
    is_closure_expired,
    is_closure_stale,
)
from astar import a_star_search


def test_closure_identification_and_exclusion(linear_graph):
    """Verifies that a closure near node B identifies incident edges."""
    closure = RouteObstacleClosure(
        id="clos-1",
        latitude=28.6110,
        longitude=77.2005,  # Coordinates of Node B
        description="Waterlogged road",
        verificationStatus="VERIFIED"
    )

    excluded, warnings = identify_blocked_edges(
        graph=linear_graph,
        closures=[closure],
        hazard_radius_meters=100.0
    )

    # Both incoming (A, B) and outgoing (B, D) must be excluded
    assert ("A", "B") in excluded
    assert ("B", "D") in excluded

    # Pathfinding then avoids B and routes via C
    path, dist, _ = a_star_search(linear_graph, "A", "D", excluded_edges=excluded)
    assert path == ["A", "C", "D"]


def test_9_stale_closure_policy(linear_graph):
    """9. Stale closure policy: closures older than threshold generate an explicit warning."""
    past_26h = (datetime.now(timezone.utc) - timedelta(hours=26)).isoformat()
    stale_closure = RouteObstacleClosure(
        id="stale-1",
        latitude=28.6110,
        longitude=77.2005,
        reportedAt=past_26h,
        verificationStatus="VERIFIED"
    )

    assert is_closure_stale(stale_closure, stale_threshold_hours=24.0) is True

    excluded, warnings = identify_blocked_edges(
        graph=linear_graph,
        closures=[stale_closure],
        stale_threshold_hours=24.0
    )

    # Still avoids the hazard, but includes warning
    assert ("A", "B") in excluded
    assert any("older than 24.0 hours" in w for w in warnings)


def test_10_unverified_closure_policy(linear_graph):
    """10. Unverified closure policy: respects avoid_unverified flag."""
    unverified_closure = RouteObstacleClosure(
        id="unverified-1",
        latitude=28.6110,
        longitude=77.2005,
        description="Unconfirmed debris",
        verificationStatus="UNVERIFIED"
    )

    # When avoid_unverified is True: blocks the road and notes avoidance
    excluded_avoid, warnings_avoid = identify_blocked_edges(
        graph=linear_graph,
        closures=[unverified_closure],
        avoid_unverified=True
    )
    assert ("A", "B") in excluded_avoid
    assert any("avoid unverified" in w.lower() for w in warnings_avoid)

    # When avoid_unverified is False: does not block the road, notes transit permitted
    excluded_permit, warnings_permit = identify_blocked_edges(
        graph=linear_graph,
        closures=[unverified_closure],
        avoid_unverified=False
    )
    assert ("A", "B") not in excluded_permit
    assert any("permitted transit" in w.lower() for w in warnings_permit)


def test_expired_closure_policy(linear_graph):
    """Expired closures: past expiry closures are ignored."""
    past_1h = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    expired_closure = RouteObstacleClosure(
        id="exp-1",
        latitude=28.6110,
        longitude=77.2005,
        expiresAt=past_1h,
        verificationStatus="VERIFIED"
    )

    assert is_closure_expired(expired_closure) is True

    excluded, warnings = identify_blocked_edges(
        graph=linear_graph,
        closures=[expired_closure]
    )
    # Node B should not be excluded because closure expired
    assert ("A", "B") not in excluded
    assert any("expired" in w.lower() for w in warnings)

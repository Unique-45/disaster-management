"""
Unit tests for Road Closure Management and Hazard Filtering Policies.
Strictly verifies team-approved policies:
- Policy A: Hazard Buffer (Default 100m, explicit radiusMeters override)
- Policy B: Stale Closure (24h threshold, continues blocking roads)
- Policy C: Unverified Closures (Avoid by default)
- Policy D: Expired Closures (Continues blocking unless explicitly cleared)
"""
from datetime import datetime, timezone, timedelta
from models import RouteObstacleClosure
from closure_manager import (
    identify_blocked_edges,
    is_closure_expired,
    is_closure_stale,
    is_closure_cleared,
)
from astar import a_star_search


def test_default_hazard_buffer_100m(linear_graph):
    """Policy A: Verifies default 100m buffer blocks edges incident to Node B."""
    closure = RouteObstacleClosure(
        id="clos-default-100",
        latitude=28.6110,
        longitude=77.2005,  # Coordinates of Node B
        description="Hazard at Node B",
        verificationStatus="VERIFIED",
    )

    excluded, warnings = identify_blocked_edges(
        graph=linear_graph,
        closures=[closure],
        hazard_radius_meters=100.0,
    )

    assert ("A", "B") in excluded
    assert ("B", "D") in excluded
    # Pathfinding avoids B and uses C
    path, dist, _ = a_star_search(linear_graph, "A", "D", excluded_edges=excluded)
    assert path == ["A", "C", "D"]


def test_explicit_radius_meters_override(linear_graph):
    """Policy A: Explicit radiusMeters overrides the default hazard buffer."""
    # Point located ~50 meters north of Node B (lat +0.00045 is approx 50m)
    offset_lat = 28.6110 + 0.00045
    offset_lon = 77.2005

    # With a small 20m radius, Node B is outside the buffer
    small_buffer_closure = RouteObstacleClosure(
        id="clos-small-20m",
        latitude=offset_lat,
        longitude=offset_lon,
        radiusMeters=20.0,
        verificationStatus="VERIFIED",
    )
    excluded_small, _ = identify_blocked_edges(
        graph=linear_graph,
        closures=[small_buffer_closure],
        hazard_radius_meters=100.0,
    )
    assert ("A", "B") not in excluded_small

    # With a larger 100m radius override, Node B is inside the buffer
    large_buffer_closure = RouteObstacleClosure(
        id="clos-large-100m",
        latitude=offset_lat,
        longitude=offset_lon,
        radiusMeters=100.0,
        verificationStatus="VERIFIED",
    )
    excluded_large, _ = identify_blocked_edges(
        graph=linear_graph,
        closures=[large_buffer_closure],
        hazard_radius_meters=100.0,
    )
    assert ("A", "B") in excluded_large


def test_stale_closure_still_blocks_roads(linear_graph):
    """Policy B: Closures older than 24h must continue blocking roads with warning."""
    past_26h = (datetime.now(timezone.utc) - timedelta(hours=26)).isoformat()
    stale_closure = RouteObstacleClosure(
        id="stale-closure-1",
        latitude=28.6110,
        longitude=77.2005,
        reportedAt=past_26h,
        verificationStatus="VERIFIED",
    )

    assert is_closure_stale(stale_closure, stale_threshold_hours=24.0) is True

    excluded, warnings = identify_blocked_edges(
        graph=linear_graph,
        closures=[stale_closure],
        stale_threshold_hours=24.0,
    )

    # Road MUST remain blocked per Policy B
    assert ("A", "B") in excluded
    assert ("B", "D") in excluded
    assert any("older than 24.0 hours" in w and "remains blocked" in w for w in warnings)


def test_unverified_closure_blocks_roads_by_default(linear_graph):
    """Policy C: Avoid unverified citizen closures by default."""
    unverified_closure = RouteObstacleClosure(
        id="unverified-hazard-1",
        latitude=28.6110,
        longitude=77.2005,
        description="Unverified citizen debris report",
        verificationStatus="UNVERIFIED",
    )

    excluded, warnings = identify_blocked_edges(
        graph=linear_graph,
        closures=[unverified_closure],
        avoid_unverified=True,
    )

    # Road MUST be blocked
    assert ("A", "B") in excluded
    assert any("avoid unverified" in w.lower() for w in warnings)


def test_expired_uncleared_closure_still_blocks_roads(linear_graph):
    """Policy D: Expired closures without explicit clearance MUST continue blocking."""
    past_2h = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
    expired_uncleared = RouteObstacleClosure(
        id="expired-uncleared-1",
        latitude=28.6110,
        longitude=77.2005,
        expiresAt=past_2h,
        status="ACTIVE",
        verificationStatus="VERIFIED",
    )

    assert is_closure_expired(expired_uncleared) is True
    assert is_closure_cleared(expired_uncleared) is False

    excluded, warnings = identify_blocked_edges(
        graph=linear_graph,
        closures=[expired_uncleared],
    )

    # Road MUST remain blocked per approved Policy D
    assert ("A", "B") in excluded
    assert ("B", "D") in excluded
    assert any("past its scheduled expiry time" in w and "retains active blocking" in w for w in warnings)


def test_cleared_closure_reopens_road_prisma_status(linear_graph):
    """Policy D: Closure with status == 'CLEARED' in Prisma contract reopens the road."""
    past_2h = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
    cleared_closure = RouteObstacleClosure(
        id="cleared-prisma-1",
        latitude=28.6110,
        longitude=77.2005,
        expiresAt=past_2h,
        status="CLEARED",
        verificationStatus="VERIFIED",
    )

    assert is_closure_cleared(cleared_closure) is True

    excluded, warnings = identify_blocked_edges(
        graph=linear_graph,
        closures=[cleared_closure],
    )

    # Road is unblocked because it was explicitly confirmed cleared
    assert ("A", "B") not in excluded
    assert any("confirmed cleared; transit permitted" in w for w in warnings)


def test_cleared_closure_reopens_road_cleared_at(linear_graph):
    """Policy D: Closure with clearedAt timestamp set reopens the road."""
    cleared_timestamp_closure = RouteObstacleClosure(
        id="cleared-at-1",
        latitude=28.6110,
        longitude=77.2005,
        clearedAt=datetime.now(timezone.utc).isoformat(),
        status="EXPIRED",
        verificationStatus="VERIFIED",
    )

    assert is_closure_cleared(cleared_timestamp_closure) is True

    excluded, warnings = identify_blocked_edges(
        graph=linear_graph,
        closures=[cleared_timestamp_closure],
    )

    assert ("A", "B") not in excluded
    assert any("confirmed cleared; transit permitted" in w for w in warnings)


def test_cleared_closure_reopens_road_rejected_verification(linear_graph):
    """Policy D: Operator invalidation (verificationStatus == 'REJECTED') reopens road."""
    rejected_closure = RouteObstacleClosure(
        id="rejected-closure-1",
        latitude=28.6110,
        longitude=77.2005,
        status="ACTIVE",
        verificationStatus="REJECTED",
    )

    assert is_closure_cleared(rejected_closure) is True

    excluded, warnings = identify_blocked_edges(
        graph=linear_graph,
        closures=[rejected_closure],
    )

    assert ("A", "B") not in excluded
    assert any("confirmed cleared; transit permitted" in w for w in warnings)


def test_missing_expiry_timestamp():
    """Validates missing expiresAt is handled safely."""
    closure_no_expiry = RouteObstacleClosure(
        id="no-expiry-1",
        latitude=28.6110,
        longitude=77.2005,
        expiresAt=None,
    )
    assert is_closure_expired(closure_no_expiry) is False


def test_timezone_aware_expiry_timestamps():
    """Validates timezone-aware string parsing with offsets like +05:30 and -04:00."""
    now_utc = datetime(2026, 11, 1, 12, 0, 0, tzinfo=timezone.utc)

    # 11:00 UTC represented with +05:30 offset is 16:30 (+05:30)
    past_offset = "2026-11-01T16:30:00+05:30"
    closure_past = RouteObstacleClosure(
        id="tz-past",
        latitude=28.6110,
        longitude=77.2005,
        expiresAt=past_offset,
    )
    assert is_closure_expired(closure_past, now=now_utc) is True

    # 13:00 UTC represented with +05:30 offset is 18:30 (+05:30)
    future_offset = "2026-11-01T18:30:00+05:30"
    closure_future = RouteObstacleClosure(
        id="tz-future",
        latitude=28.6110,
        longitude=77.2005,
        expiresAt=future_offset,
    )
    assert is_closure_expired(closure_future, now=now_utc) is False


def test_alternative_route_after_closure(linear_graph):
    """Verifies A* pathfinding calculates alternative route when primary path is blocked."""
    # Active hazard blocks Node B
    closure = RouteObstacleClosure(
        id="block-b",
        latitude=28.6110,
        longitude=77.2005,
        verificationStatus="VERIFIED",
    )
    excluded, _ = identify_blocked_edges(linear_graph, [closure])

    path, dist, travel_time = a_star_search(linear_graph, "A", "D", excluded_edges=excluded)
    assert path == ["A", "C", "D"]
    assert dist == 300.0  # Path 2 length


def test_no_route_found_when_all_routes_are_blocked(linear_graph):
    """Verifies A* returns (None, 0.0, 0.0) when all viable paths are blocked."""
    closure_b = RouteObstacleClosure(id="block-b", latitude=28.6110, longitude=77.2005)
    closure_c = RouteObstacleClosure(id="block-c", latitude=28.6090, longitude=77.2005)

    excluded, _ = identify_blocked_edges(linear_graph, [closure_b, closure_c])

    path, dist, travel_time = a_star_search(linear_graph, "A", "D", excluded_edges=excluded)
    assert path is None
    assert dist == 0.0
    assert travel_time == 0.0

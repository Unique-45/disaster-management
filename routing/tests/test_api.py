"""
Integration tests for FastAPI Routing Service HTTP endpoints.
Tests /health and POST /routes endpoints.
Strictly verifies requirements 5, 6, 7 from USER_REQUEST.
"""
import pytest
from fastapi.testclient import TestClient
from app import app
from graph import find_nearest_node, build_default_road_network


client = TestClient(app)


def test_get_health():
    """Verifies GET /health endpoint."""
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["service"] == "routing-service"
    assert data["algorithm"] == "A_STAR"
    assert data["nodesCount"] >= 10
    assert data["edgesCount"] >= 20


def test_post_routes_valid_request():
    """Verifies POST /routes with valid coordinates returns ROUTE_FOUND."""
    payload = {
        "start": {"latitude": 28.6139, "longitude": 77.2090},  # CP_CENTER
        "destination": {"latitude": 28.6129, "longitude": 77.2295},  # INDIA_GATE
        "algorithm": "A_STAR"
    }

    response = client.post("/routes", json=payload)
    assert response.status_code == 200
    data = response.json()

    assert data["status"] == "ROUTE_FOUND"
    assert data["algorithm"] == "A_STAR"
    assert isinstance(data["distanceMeters"], (int, float))
    assert data["distanceMeters"] > 0
    assert isinstance(data["coordinates"], list)
    assert len(data["coordinates"]) >= 2

    # Verify coordinate convention: [longitude, latitude]
    for pt in data["coordinates"]:
        assert isinstance(pt, list)
        assert len(pt) == 2
        lng, lat = pt[0], pt[1]
        assert -180 <= lng <= 180
        assert -90 <= lat <= 90

    # Verify safety disclaimer presence
    assert any("not a guarantee of safety" in w for w in data["warnings"])


def test_5_spatial_snapping():
    """5. Spatial snapping: arbitrary GPS coordinates snap to nearest road intersections."""
    G = build_default_road_network()
    # Point slightly offset from CP_CENTER (28.6139, 77.2090)
    offset_lat, offset_lon = 28.6145, 77.2095
    nearest_node, snap_dist = find_nearest_node(G, offset_lat, offset_lon)
    assert nearest_node == "CP_CENTER"
    assert snap_dist < 100.0  # within 100 meters


def test_6_invalid_coordinates_rejected():
    """6. Invalid coordinates: rejected with HTTP 400."""
    payload_invalid_lat = {
        "start": {"latitude": 95.0, "longitude": 77.2090},  # Lat > 90
        "destination": {"latitude": 28.6129, "longitude": 77.2295}
    }
    res_lat = client.post("/routes", json=payload_invalid_lat)
    assert res_lat.status_code == 400
    assert res_lat.json()["status"] == "INVALID_REQUEST"

    payload_invalid_lng = {
        "start": {"latitude": 28.6139, "longitude": -190.0},  # Lng < -180
        "destination": {"latitude": 28.6129, "longitude": 77.2295}
    }
    res_lng = client.post("/routes", json=payload_invalid_lng)
    assert res_lng.status_code == 400
    assert res_lng.json()["status"] == "INVALID_REQUEST"


def test_post_routes_with_closure_rerouting():
    """Verifies that injecting an active road closure reroutes the path."""
    # Baseline without closure
    base_payload = {
        "start": {"latitude": 28.6139, "longitude": 77.2090},  # CP_CENTER
        "destination": {"latitude": 28.6200, "longitude": 77.2350},  # PRAGATI_MAIDAN
    }
    base_res = client.post("/routes", json=base_payload)
    assert base_res.status_code == 200
    base_data = base_res.json()
    assert base_data["status"] == "ROUTE_FOUND"

    # Inject closure at Mandi House (primary corridor)
    closure_payload = {
        **base_payload,
        "closures": [
            {
                "id": "clos-mandi",
                "latitude": 28.6200,
                "longitude": 77.2200,  # MANDI_HOUSE
                "description": "High water submergence",
                "verificationStatus": "VERIFIED"
            }
        ]
    }
    closure_res = client.post("/routes", json=closure_payload)
    assert closure_res.status_code == 200
    closure_data = closure_res.json()

    assert closure_data["status"] == "ROUTE_FOUND"
    # Route must avoid Mandi House coordinates ([77.22, 28.62])
    for pt in closure_data["coordinates"]:
        assert not (round(pt[0], 4) == 77.2200 and round(pt[1], 4) == 28.6200)


def test_post_routes_no_route_found_when_completely_blocked():
    """Verifies that completely isolating destination returns NO_ROUTE_FOUND."""
    payload = {
        "start": {"latitude": 28.6139, "longitude": 77.2090},
        "destination": {"latitude": 28.6129, "longitude": 77.2295},  # INDIA_GATE
        "closures": [
            # Block both access roads to India Gate (KG Marg & Mandi House)
            {"id": "c1", "latitude": 28.6100, "longitude": 77.2150, "verificationStatus": "VERIFIED"},
            {"id": "c2", "latitude": 28.6200, "longitude": 77.2200, "verificationStatus": "VERIFIED"},
            {"id": "c3", "latitude": 28.6200, "longitude": 77.2350, "verificationStatus": "VERIFIED"}
        ]
    }

    response = client.post("/routes", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "NO_ROUTE_FOUND"
    assert data["coordinates"] == []
    assert data["distanceMeters"] == 0.0
    assert any("No viable route found" in w for w in data["warnings"])

"""
Road Network Graph builder and spatial operations using NetworkX.
Implements deterministic New Delhi synthetic road network.
"""
import math
import networkx as nx
from typing import Tuple, Dict, Any, Optional


def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """
    Computes great-circle distance in meters between two (latitude, longitude) coordinates.
    """
    R = 6371000.0  # Earth's radius in meters
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(delta_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return R * c


def find_nearest_node(graph: nx.DiGraph, lat: float, lon: float) -> Tuple[str, float]:
    """
    Snaps an arbitrary (latitude, longitude) to the nearest node in the graph.
    Returns (node_id, distance_in_meters).
    """
    if len(graph) == 0:
        raise ValueError("Graph has no nodes for spatial snapping")

    nearest_node = None
    min_dist = float("inf")

    for node, data in graph.nodes(data=True):
        n_lat = data["latitude"]
        n_lon = data["longitude"]
        dist = haversine_distance(lat, lon, n_lat, n_lon)
        if dist < min_dist:
            min_dist = dist
            nearest_node = node

    return nearest_node, min_dist


def build_default_road_network() -> nx.DiGraph:
    """
    Builds a deterministic synthetic road network for New Delhi central region
    centered on Connaught Place (28.6139, 77.2090).
    Features parallel corridors, one-way roads, arterial bypasses, and choke points.
    """
    G = nx.DiGraph()

    # Core Intersections (Nodes)
    nodes = {
        "CP_CENTER": {"latitude": 28.6139, "longitude": 77.2090, "name": "Connaught Place Inner Circle"},
        "CP_NORTH":  {"latitude": 28.6180, "longitude": 77.2090, "name": "CP Radial 1 North"},
        "CP_EAST":   {"latitude": 28.6139, "longitude": 77.2150, "name": "Barakhamba Intersection"},
        "CP_SOUTH":  {"latitude": 28.6100, "longitude": 77.2090, "name": "Janpath Intersection"},
        "CP_WEST":   {"latitude": 28.6139, "longitude": 77.2030, "name": "Baba Kharak Singh Marg"},
        "MANDI_HOUSE": {"latitude": 28.6200, "longitude": 77.2200, "name": "Mandi House Roundabout"},
        "INDIA_GATE":  {"latitude": 28.6129, "longitude": 77.2295, "name": "India Gate Hexagon"},
        "PRAGATI_MAIDAN": {"latitude": 28.6200, "longitude": 77.2350, "name": "Pragati Maidan Corridor"},
        "BHAI_VIR_SINGH": {"latitude": 28.6180, "longitude": 77.2030, "name": "Bhai Vir Singh Marg"},
        "KASTURBA_GANDHI": {"latitude": 28.6100, "longitude": 77.2150, "name": "KG Marg Crossing"}
    }

    for node_id, attrs in nodes.items():
        G.add_node(node_id, **attrs)

    # Road Segments (Edges)
    # (u, v, speed_kmh, road_type, is_one_way)
    edges = [
        # CP Inner Connections (Two-way)
        ("CP_CENTER", "CP_NORTH", 40.0, "PRIMARY", False),
        ("CP_CENTER", "CP_EAST", 40.0, "PRIMARY", False),
        ("CP_CENTER", "CP_SOUTH", 40.0, "PRIMARY", False),
        ("CP_CENTER", "CP_WEST", 40.0, "PRIMARY", False),

        # Outer ring arterial segments
        ("CP_NORTH", "CP_EAST", 50.0, "PRIMARY", False),
        ("CP_EAST", "CP_SOUTH", 50.0, "PRIMARY", False),
        ("CP_SOUTH", "CP_WEST", 50.0, "PRIMARY", False),
        ("CP_WEST", "CP_NORTH", 50.0, "PRIMARY", False),

        # Radial Arterial to East & South-East
        ("CP_EAST", "MANDI_HOUSE", 60.0, "HIGHWAY", False),
        ("CP_SOUTH", "KASTURBA_GANDHI", 40.0, "SECONDARY", False),
        ("KASTURBA_GANDHI", "INDIA_GATE", 50.0, "PRIMARY", False),
        ("MANDI_HOUSE", "INDIA_GATE", 60.0, "HIGHWAY", False),
        ("MANDI_HOUSE", "PRAGATI_MAIDAN", 60.0, "HIGHWAY", False),
        ("INDIA_GATE", "PRAGATI_MAIDAN", 60.0, "HIGHWAY", False),

        # One-Way Bypass Corridor (Strictly One-Way: BHAI_VIR_SINGH -> CP_NORTH)
        ("BHAI_VIR_SINGH", "CP_NORTH", 40.0, "LOCAL", True),
        ("CP_WEST", "BHAI_VIR_SINGH", 40.0, "LOCAL", True),
    ]

    for u, v, speed, rtype, one_way in edges:
        u_data = nodes[u]
        v_data = nodes[v]
        dist = haversine_distance(u_data["latitude"], u_data["longitude"], v_data["latitude"], v_data["longitude"])
        # Ensure positive non-zero distance
        dist = max(dist, 10.0)
        time_sec = dist / (speed * 1000.0 / 3600.0)

        G.add_edge(
            u, v,
            distance_meters=dist,
            speed_kmh=speed,
            travel_time_seconds=time_sec,
            road_type=rtype,
            one_way=one_way,
            is_closed=False
        )

        if not one_way:
            G.add_edge(
                v, u,
                distance_meters=dist,
                speed_kmh=speed,
                travel_time_seconds=time_sec,
                road_type=rtype,
                one_way=one_way,
                is_closed=False
            )

    return G

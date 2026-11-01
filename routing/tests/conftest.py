"""
Pytest configuration and shared test fixtures for Member 4 Routing.
"""
import pytest
import networkx as nx
import sys
import os

# Add routing module to sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from graph import build_default_road_network


@pytest.fixture
def default_graph() -> nx.DiGraph:
    """Returns the default New Delhi synthetic road graph."""
    return build_default_road_network()


@pytest.fixture
def linear_graph() -> nx.DiGraph:
    """
    Creates a simple 4-node diamond graph:
    A -> B -> D (length 100 + 100 = 200)
    A -> C -> D (length 150 + 150 = 300)
    """
    G = nx.DiGraph()
    G.add_node("A", latitude=28.6100, longitude=77.2000, name="Node A")
    G.add_node("B", latitude=28.6110, longitude=77.2005, name="Node B")
    G.add_node("C", latitude=28.6090, longitude=77.2005, name="Node C")
    G.add_node("D", latitude=28.6100, longitude=77.2010, name="Node D")

    # Path 1: A -> B -> D (shorter)
    G.add_edge("A", "B", distance_meters=100.0, speed_kmh=40.0, travel_time_seconds=9.0, is_closed=False)
    G.add_edge("B", "D", distance_meters=100.0, speed_kmh=40.0, travel_time_seconds=9.0, is_closed=False)

    # Path 2: A -> C -> D (longer)
    G.add_edge("A", "C", distance_meters=150.0, speed_kmh=40.0, travel_time_seconds=13.5, is_closed=False)
    G.add_edge("C", "D", distance_meters=150.0, speed_kmh=40.0, travel_time_seconds=13.5, is_closed=False)

    return G

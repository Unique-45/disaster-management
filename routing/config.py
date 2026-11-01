"""
Configuration and constants for Member 4 Dynamic Routing Module.
Strictly adheres to docs/ROUTING_CONTRACT.md and docs/API.md.
"""
from dataclasses import dataclass
import os

@dataclass(frozen=True)
class RoutingConfig:
    # Service Network Configuration
    HOST: str = os.getenv("ROUTING_HOST", "0.0.0.0")
    PORT: int = int(os.getenv("ROUTING_PORT", "5001"))
    
    # Default Algorithm
    DEFAULT_ALGORITHM: str = "A_STAR"
    
    # Speed & Traversal Defaults
    DEFAULT_CITY_SPEED_KMH: float = 40.0
    HIGHWAY_SPEED_KMH: float = 60.0
    
    # Closure Detection & Policy Defaults
    # Documented in docs/ROUTING_CONTRACT.md as configuration requiring agreement
    HAZARD_BUFFER_RADIUS_METERS: float = float(os.getenv("ROUTING_HAZARD_RADIUS_METERS", "100.0"))
    STALE_CLOSURE_THRESHOLD_HOURS: float = float(os.getenv("ROUTING_STALE_THRESHOLD_HOURS", "24.0"))
    AVOID_UNVERIFIED_CLOSURES: bool = True
    
    # Admissibility Safety
    SAFETY_DISCLAIMER: str = (
        "Calculated route is not a guarantee of safety. Emergency conditions may change rapidly."
    )

CONFIG = RoutingConfig()

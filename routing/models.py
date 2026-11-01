"""
Strict Pydantic models for Routing Service.
Directly aligns with backend/src/integrations/routing/routingClient.interface.ts,
docs/ROUTING_CONTRACT.md, and docs/API.md.
"""
from typing import List, Optional, Literal
from pydantic import BaseModel, Field, field_validator
from datetime import datetime, timezone


class NamedCoordinates(BaseModel):
    latitude: float = Field(..., description="Latitude coordinate between -90 and 90")
    longitude: float = Field(..., description="Longitude coordinate between -180 and 180")

    @field_validator("latitude")
    @classmethod
    def validate_latitude(cls, v: float) -> float:
        if v < -90.0 or v > 90.0:
            raise ValueError("Latitude must be between -90 and 90 degrees")
        return v

    @field_validator("longitude")
    @classmethod
    def validate_longitude(cls, v: float) -> float:
        if v < -180.0 or v > 180.0:
            raise ValueError("Longitude must be between -180 and 180 degrees")
        return v


class RouteObstacleClosure(BaseModel):
    id: str = Field(..., description="Unique closure ID")
    latitude: float = Field(..., description="Latitude of closed segment/point")
    longitude: float = Field(..., description="Longitude of closed segment/point")
    radiusMeters: Optional[float] = Field(default=None, description="Hazard buffer radius in meters")
    description: Optional[str] = None
    locationDescription: Optional[str] = None
    source: Optional[str] = None
    status: Optional[str] = Field(default="ACTIVE", description="Road condition status: ACTIVE, CLEARED, EXPIRED")
    verificationStatus: Optional[str] = Field(default="UNVERIFIED")
    reportedAt: Optional[str] = None
    expiresAt: Optional[str] = None
    clearedAt: Optional[str] = None


class RouteRequestPayload(BaseModel):
    start: NamedCoordinates
    destination: NamedCoordinates
    avoidRoadClosureIds: Optional[List[str]] = Field(default_factory=list)
    closures: Optional[List[RouteObstacleClosure]] = Field(default_factory=list)
    algorithm: Optional[str] = Field(default="A_STAR")
    costObjective: Optional[Literal["DISTANCE", "TRAVEL_TIME"]] = Field(default="DISTANCE")
    avoidUnverified: Optional[bool] = Field(default=True)


class RouteResult(BaseModel):
    status: Literal["ROUTE_FOUND", "NO_ROUTE_FOUND"]
    algorithm: str = "A_STAR"
    # Strict coordinate convention: [[longitude, latitude], ...] per docs/API.md §4.9
    coordinates: List[List[float]] = Field(default_factory=list)
    distanceMeters: float = 0.0
    estimatedDurationSeconds: float = 0.0
    calculatedAt: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    warnings: List[str] = Field(default_factory=list)


class HealthResponse(BaseModel):
    status: str = "ok"
    service: str = "routing-service"
    algorithm: str = "A_STAR"
    nodesCount: int = 0
    edgesCount: int = 0

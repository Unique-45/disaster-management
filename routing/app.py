"""
FastAPI Routing Service for Member 4 Dynamic Routing Module.
Strictly implements docs/ROUTING_CONTRACT.md and docs/API.md.
Listens on port 5001.
"""
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from datetime import datetime, timezone
from contextlib import asynccontextmanager

from config import CONFIG
from models import (
    RouteRequestPayload,
    RouteResult,
    HealthResponse,
)
from graph import build_default_road_network, find_nearest_node
from astar import a_star_search
from closure_manager import identify_blocked_edges


# Global Graph Instance
road_graph = None


def get_graph():
    global road_graph
    if road_graph is None:
        road_graph = build_default_road_network()
    return road_graph


@asynccontextmanager
async def lifespan(app: FastAPI):
    get_graph()
    yield


app = FastAPI(
    title="Disaster Management System - Routing Service",
    description="Python Dynamic Routing Service using A* algorithm.",
    version="1.0.0",
    lifespan=lifespan,
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={
            "status": "INVALID_REQUEST",
            "algorithm": CONFIG.DEFAULT_ALGORITHM,
            "coordinates": [],
            "distanceMeters": 0.0,
            "calculatedAt": datetime.now(timezone.utc).isoformat(),
            "warnings": [f"Validation error: {err['msg']} at {'.'.join(map(str, err['loc']))}" for err in exc.errors()],
        },
    )


@app.get("/health", response_model=HealthResponse)
def get_health():
    """
    Service health check endpoint.
    """
    graph = get_graph()
    nodes_cnt = len(graph)
    edges_cnt = graph.number_of_edges()
    return HealthResponse(
        status="ok",
        service="routing-service",
        algorithm=CONFIG.DEFAULT_ALGORITHM,
        nodesCount=nodes_cnt,
        edgesCount=edges_cnt,
    )


@app.post("/routes", response_model=RouteResult)
def calculate_route(payload: RouteRequestPayload):
    """
    Main route calculation endpoint.
    Called by backend/src/integrations/routing/httpRoutingClient.ts.
    Coordinate convention: [longitude, latitude] tuples.
    """
    graph = get_graph()

    warnings = [CONFIG.SAFETY_DISCLAIMER]

    # 1. Snap start and destination to nearest road network nodes
    try:
        start_node, start_snap_dist = find_nearest_node(
            graph, payload.start.latitude, payload.start.longitude
        )
        goal_node, goal_snap_dist = find_nearest_node(
            graph, payload.destination.latitude, payload.destination.longitude
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Failed to resolve coordinates on road network: {str(e)}",
        )

    # 2. Check road closures and identify blocked edges
    closures = payload.closures or []
    excluded_edges, closure_warnings = identify_blocked_edges(
        graph=graph,
        closures=closures,
        avoid_closure_ids=payload.avoidRoadClosureIds,
        hazard_radius_meters=CONFIG.HAZARD_BUFFER_RADIUS_METERS,
        avoid_unverified=payload.avoidUnverified if payload.avoidUnverified is not None else True,
        stale_threshold_hours=CONFIG.STALE_CLOSURE_THRESHOLD_HOURS,
    )
    warnings.extend(closure_warnings)

    # 3. Execute A* search
    cost_objective = payload.costObjective or "DISTANCE"
    path_nodes, distance_meters, travel_time_seconds = a_star_search(
        graph=graph,
        start_node=start_node,
        goal_node=goal_node,
        cost_objective=cost_objective,
        excluded_edges=excluded_edges,
    )

    now_utc = datetime.now(timezone.utc).isoformat()

    # 4. Handle NO_ROUTE_FOUND
    if path_nodes is None:
        warnings.append("No viable route found connecting the requested coordinates with active road conditions.")
        return RouteResult(
            status="NO_ROUTE_FOUND",
            algorithm=CONFIG.DEFAULT_ALGORITHM,
            coordinates=[],
            distanceMeters=0.0,
            estimatedDurationSeconds=0.0,
            calculatedAt=now_utc,
            warnings=warnings,
        )

    # 5. Build coordinate geometry conforming to [longitude, latitude]
    coordinates = []
    # If starting coordinate is slightly offset from start_node, include start coordinate first
    start_point = [round(payload.start.longitude, 6), round(payload.start.latitude, 6)]
    coordinates.append(start_point)

    for node in path_nodes:
        n_data = graph.nodes[node]
        pt = [round(n_data["longitude"], 6), round(n_data["latitude"], 6)]
        if pt != coordinates[-1]:
            coordinates.append(pt)

    dest_point = [round(payload.destination.longitude, 6), round(payload.destination.latitude, 6)]
    if dest_point != coordinates[-1]:
        coordinates.append(dest_point)

    # Include snap distance in distance total if offset
    total_distance = distance_meters + start_snap_dist + goal_snap_dist

    return RouteResult(
        status="ROUTE_FOUND",
        algorithm=CONFIG.DEFAULT_ALGORITHM,
        coordinates=coordinates,
        distanceMeters=round(total_distance, 1),
        estimatedDurationSeconds=round(travel_time_seconds, 1),
        calculatedAt=now_utc,
        warnings=warnings,
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app:app", host=CONFIG.HOST, port=CONFIG.PORT, reload=False)

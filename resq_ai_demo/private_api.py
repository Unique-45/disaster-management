"""Private loopback adapter for the faculty demo's saved models."""
import hashlib
import hmac
import json
import logging
import math
import os
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator

from app import VERSION, MatchIn, Report, ValidateIn, match, validate
from road_routing import RoadRequest, approved_field_policy, load_network, route_on_network
from pipeline import (Source, WeatherIntelIn, estimate_weather, SosPreviewIn,
                      sos_model_preview, RouteIn, evaluate_route_solution, ROUTE_POLICY_VERSION,
                      NODES, ROADS, route_neighbors, rollout_route_policy)


@asynccontextmanager
async def lifespan(_app):
    if os.environ.get("RESQ_PRELOAD_GROUND_MODEL") == "true":
        from pipeline import image_model
        try:
            image_model()
        except Exception as error:
            logging.getLogger(__name__).warning("Pinned vision preload unavailable (%s)", type(error).__name__)
    yield


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
shared_key = os.environ.get("RESQ_AI_SHARED_KEY", "").encode()
if len(shared_key) < 32:
    raise RuntimeError("Configure a private demo model service key before startup.")


def artifact(name, filename):
    path = Path(__file__).with_name(filename)
    return {"name": name, "version": VERSION, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}


validation_model = artifact("Report validation", "validator.joblib")
priority_model = artifact("Incident priority", "priority.joblib")


class TextFeatures(BaseModel):
    model_config = ConfigDict(extra="forbid")
    description: str = Field(min_length=1, max_length=2000)


class PriorityFeatures(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    category: Literal["FLOOD", "FIRE", "EARTHQUAKE", "ACCIDENT", "MEDICAL"]
    severity: int = Field(ge=1, le=4)
    people: int = Field(ge=0, le=20)
    competing: int = Field(ge=0, le=5)


@app.middleware("http")
async def authenticate(request: Request, call_next):
    supplied = request.headers.get("authorization", "").encode()
    if not hmac.compare_digest(supplied, b"Bearer " + shared_key):
        return JSONResponse({"detail": "Unauthorized"}, status_code=401)
    return await call_next(request)


@app.get("/v1/health")
def health():
    return {"status": "AVAILABLE", "trainingData": "SIMULATED", "models": [validation_model, priority_model]}


def prediction(model, features, label, score):
    return {"model": model, "trainingData": "SIMULATED", "generatedAt": datetime.now(timezone.utc),
            "features": features.model_dump(), "label": label, "score": score}


@app.post("/v1/validation")
def validation(features: TextFeatures):
    report = Report(id="demo-sample", category="UNSPECIFIED", description=features.description,
                    createdAt=datetime.now(timezone.utc))
    result = validate(ValidateIn(report=report, recent=[]))
    return {**prediction(validation_model, features, result["label"], result["confidence"]),
            "indicators": result["indicators"]}


@app.post("/v1/priority")
def priority(features: PriorityFeatures):
    result = match(MatchIn(**features.model_dump(), teams=[]))
    return prediction(priority_model, features, result["priority"], result["confidence"])


class GroundPhoto(BaseModel):
    model_config = ConfigDict(extra="forbid")
    position: int = Field(ge=1, le=5)
    sha256: str | None = Field(pattern="^[a-f0-9]{64}$")
    jpeg: str | None = Field(max_length=4_000_000)


class GroundFeatures(TextFeatures):
    photos: list[GroundPhoto] = Field(max_length=5)

    @field_validator("photos")
    @classmethod
    def ordered_positions(cls, photos):
        if [photo.position for photo in photos] != list(range(1, len(photos) + 1)):
            raise ValueError("Supply one ordered slot per declared photograph")
        return photos


@app.post("/v1/ground-assessment")
def ground_assessment(features: GroundFeatures):
    from ground_evidence import compare, observations, image_findings, image_provenance
    text = validation(TextFeatures(description=features.description))
    observed, ambiguous = observations(features.description)
    images = [image_findings(photo) for photo in features.photos]
    outcome, reason = compare(observed, ambiguous, images)
    combined = {}
    for name in observed:
        combined[name] = {"condition": name, "mentionedInText": True, "photoPositions": []}
    for image in images:
        name = image.get("condition")
        if image.get("quality") == "acceptable" and name and name not in ("unclear", "none_visible"):
            combined.setdefault(name, {"condition": name, "mentionedInText": False,
                                       "photoPositions": []})["photoPositions"].append(image["position"])
    return {**text, "textGeneratedAt": text["generatedAt"], "generatedAt": datetime.now(timezone.utc),
            "combinedObservations": list(combined.values()),
            "schemaVersion": "ground-model-1/v1", "images": images,
            "textObservations": observed, "imageModel": image_provenance(images),
            "consistency": outcome, "explanation": reason, "needsHumanReview": True,
            "limitations": ["Text training data is simulated. English condition mentions are rules.",
                            "Visual scores rank the configured prompts. Category reliability is unvalidated.",
                            "Waterlogging and flooding share a prompt, as do fallen trees and storm damage, and road/bridge damage.",
                            "Capture time, location, authenticity and intent cannot be inferred."]}

class WeatherPreviewPoint(BaseModel):
    model_config = ConfigDict(extra="forbid")
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


@app.post("/v1/weather-preview")
def weather_preview(point: WeatherPreviewPoint):
    user_agent = os.environ.get("RESQ_WEATHER_PREVIEW_USER_AGENT", "").strip()
    if not user_agent:
        raise HTTPException(503, "Model 2 provider preview is unavailable")
    from weather_sources import preview
    return preview(point.latitude, point.longitude, user_agent)


# Scoped requests carry only a sanitized report summary, never photos or identity.
@app.post("/v1/area-assessment")
def area_assessment(body: WeatherIntelIn):
    if body.sources or body.kind != "forecast":
        raise HTTPException(422, "The assessment service owns forecast source selection")
    if os.environ.get("RESQ_PHASE5_WEATHER_FIXTURE") == "true":
        period = body.asOf.replace(minute=0, second=0, microsecond=0)
        sources = [Source(name=f"Synthetic provider {n}", validAt=period, fetchedAt=body.asOf,
                          kind="forecast", rain_mm=8 + n, wind_kmh=30, temp_c=24)
                   for n in (1, 2)]
        return estimate_weather(body.model_copy(update={"sources": sources}), data_mode="SIMULATED")
    user_agent = os.environ.get("RESQ_WEATHER_PREVIEW_USER_AGENT", "").strip()
    if not user_agent:
        raise HTTPException(503, "Forecast preview requires provider configuration")
    from weather_sources import preview
    return preview(body.latitude, body.longitude, user_agent, now=body.asOf, reports=body.reports,
                   radius_km=body.radiusKm)


@app.post("/v1/sos-model-preview")
def private_sos_preview(body: SosPreviewIn):
    return sos_model_preview(body)


class RouteExercise(RouteIn):
    evidenceAt: AwareDatetime
    asOf: AwareDatetime


@app.post("/v1/route-exercise")
def route_exercise(body: RouteExercise):
    if os.environ.get("NODE_ENV") == "production":
        raise HTTPException(404, "Route exercise is unavailable")
    if not timedelta(0) <= body.asOf - body.evidenceAt <= timedelta(minutes=15):
        return {"chosen": "none", "reason": "stale or future scenario conditions", "dataMode": "SIMULATED",
                "experimental": True, "policyVersion": ROUTE_POLICY_VERSION, "graphVersion": "five-node-demo-v1",
                "rlRoute": None, "baseline": {"found": False}, "baselineMethod": "a_star"}
    return evaluate_route_solution(body, frozen_exercise_rollout)


def frozen_exercise_rollout(start, goal, closed):
    try:
        artifact = Path(__file__).with_name("route_exercise_policy.json").read_bytes()
        if len(artifact) > 32_768:
            return None
        saved = json.loads(artifact)
        if saved["modelVersion"] != ROUTE_POLICY_VERSION or saved["graphVersion"] != "five-node-demo-v1":
            return None
        entries = saved["tables"][goal]
        values = {(a, b): value for a, b, value in entries}
        adjacency = route_neighbors(NODES, ROADS, set())
        if (len(values) != len(entries) or values.keys() != {(a, b) for a in adjacency for b in adjacency[a]}
                or any(type(value) not in (float, int) or not math.isfinite(value) for value in values.values())):
            return None
        return rollout_route_policy(start, goal, route_neighbors(NODES, ROADS, closed), values)
    except (KeyError, OSError, TypeError, ValueError, RecursionError):
        return None


@app.post("/routes")
def approved_road_route(body: RoadRequest):
    now = datetime.now(timezone.utc)
    try:
        graph, snapshot, digest = load_network(now)
        approval = approved_field_policy(graph, digest, now) if body.algorithm == "RL" else None
        policy_file = os.environ.get("ROUTING_FROZEN_POLICY_FILE")
        exercise = (body.algorithm == "RL" and graph.dataMode == "SIMULATED"
                    and os.environ.get("RESQ_ASSIGNED_ROUTING_EXERCISE_RL") == "true")
        return route_on_network(body, graph, snapshot, digest, now, revision_key=shared_key,
                                field_approval=approval, field_policy=policy_file,
                                simulation_policy=(policy_file or "") if exercise else None)
    except (KeyError, OSError, ValueError, RecursionError):
        raise HTTPException(503, "Approved road or condition data is unavailable") from None

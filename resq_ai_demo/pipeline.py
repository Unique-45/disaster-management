"""Full demo structure. Run: python3 -m uvicorn pipeline:app --port 8001

Model 1 /ground, SOS triage /triage, Model 2 /risk, Model 3 /route.
Scores and thresholds are DEMO values, not approved disaster criteria.
"""
import base64
import heapq
import io
import json
import re
import urllib.request
from functools import lru_cache
from types import SimpleNamespace
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app import Report, ValidateIn, app, distance_km, validate

LEVELS = ["LOW", "MEDIUM", "HIGH", "CRITICAL"]
WEATHER_WORDS = {
    "heavy_rain": r"heavy rain|cloudburst|raining heavily",
    "flooding": r"flood|water ?logging|water entering|water level",
    "strong_wind": r"storm|strong wind|cyclone|trees? fell",
    "heat": r"heat ?wave|extreme heat",
}
IMAGE_LABELS = {
    "FLOOD": "a photo of a flood", "FIRE": "a photo of a fire",
    "EARTHQUAKE": "a photo of earthquake damage", "ACCIDENT": "a photo of a road accident",
    "MEDICAL": "a photo of an injured or sick person",
    "OTHER": "a photo unrelated to any emergency",
}


# ---------- Model 1: report text, image and ground data ----------
@lru_cache(maxsize=1)
def image_model():
    from transformers import pipeline  # optional: pip install transformers torch pillow
    return pipeline("zero-shot-image-classification", model="openai/clip-vit-base-patch32")


def check_image(image_base64, category):
    if not image_base64:
        return {"status": "no_image"}
    if category not in IMAGE_LABELS:
        return {"status": "not_checked", "reason": "unknown category"}
    try:
        from PIL import Image
        image = Image.open(io.BytesIO(base64.b64decode(image_base64))).convert("RGB")
        best = image_model()(image, candidate_labels=list(IMAGE_LABELS.values()))[0]
    except Exception as err:  # missing package, download failure or bad image
        return {"status": "not_checked", "reason": type(err).__name__}
    expected = best["label"] == IMAGE_LABELS[category]
    return {"status": "matches_type" if expected else "does_not_match",
            "seen": best["label"], "score": round(float(best["score"]), 2)}


class GroundIn(BaseModel):
    report: Report
    recent: list[Report] = []
    image_base64: Optional[str] = None


@app.post("/ground")
def ground(body: GroundIn):
    result = validate(ValidateIn(report=body.report, recent=body.recent))
    text = (body.report.description or "").lower()
    result["groundData"] = [k for k, p in WEATHER_WORDS.items() if re.search(p, text)]
    result["image"] = check_image(body.image_base64, body.report.category)
    if result["image"]["status"] == "does_not_match" and result["label"] == "likely_genuine":
        result["label"] = "uncertain"
    result["note"] = "An image match does not prove the photo is real or recent."
    return result


# ---------- Pipeline B: emergency triage ----------
class TriageIn(BaseModel):
    category: str
    details: Optional[str] = None
    people: Optional[int] = Field(default=None, ge=0)


@app.post("/triage")
def triage(body: TriageIn):
    text = (body.details or "").lower()
    level, reasons = 2, ["SOS starts at HIGH"]
    danger = re.findall(r"trapped|not breathing|unconscious|bleeding|drowning|collapsed|child", text)
    if danger:
        level, reasons = 3, reasons + [f"danger words: {', '.join(sorted(set(danger)))}"]
    if body.people is not None and body.people >= 5:
        level, reasons = 3, reasons + [f"{body.people} people affected"]
    return {"priority": LEVELS[level], "reasons": reasons, "method": "rules"}


# ---------- Model 2: area risk ----------
def fetch_weather(lat, lon):
    url = ("https://api.open-meteo.com/v1/forecast"
           f"?latitude={lat}&longitude={lon}&current=precipitation,wind_speed_10m,temperature_2m")
    try:
        with urllib.request.urlopen(url, timeout=3) as res:
            now = json.load(res)["current"]
        return {"source": "open-meteo", "time": now["time"], "rain_mm": now["precipitation"],
                "wind_kmh": now["wind_speed_10m"], "temp_c": now["temperature_2m"]}
    except Exception:
        return None


class Weather(BaseModel):
    rain_mm: float
    wind_kmh: float
    temp_c: float


class GroundSummary(BaseModel):
    label: Literal["likely_genuine", "suspicious", "possible_duplicate", "uncertain"]
    groundData: list[str] = []


class RiskIn(BaseModel):
    latitude: float
    longitude: float
    reports: list[GroundSummary] = []
    sosPriorities: list[Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]] = []
    demoWeather: Optional[Weather] = None  # for rehearsing; shown as SIMULATED


@app.post("/risk")
def risk(body: RiskIn):
    if body.demoWeather:
        weather = {"source": "SIMULATED", **body.demoWeather.model_dump()}
    else:
        weather = fetch_weather(body.latitude, body.longitude)
    score, reasons = 0, []

    def add(points, why):
        nonlocal score
        score += points
        reasons.append(f"+{points} {why}")

    if weather is None:
        reasons.append("weather unavailable (not treated as safe)")
    else:
        if weather["rain_mm"] >= 7:
            add(3, "heavy rain")
        if weather["wind_kmh"] >= 50:
            add(2, "strong wind")
        if weather["temp_c"] >= 45:
            add(2, "extreme heat")
    genuine = sum(r.label == "likely_genuine" for r in body.reports)
    uncertain = sum(r.label == "uncertain" for r in body.reports)
    if genuine:
        add(min(genuine, 4), f"{genuine} likely genuine report(s)")
    if uncertain:
        add(1, f"{uncertain} uncertain report(s)")
    if any(r.groundData for r in body.reports if r.label != "suspicious"):
        add(1, "ground conditions mentioned in reports")
    if body.sosPriorities:
        add(min(len(body.sosPriorities) * 2, 4), f"{len(body.sosPriorities)} SOS")

    level = 0 if score < 3 else 1 if score < 5 else 2 if score < 8 else 3
    # An SOS can raise the area priority but weather can never lower it.
    level = max([level] + [LEVELS.index(p) for p in body.sosPriorities])
    return {"risk": LEVELS[level], "score": score, "reasons": reasons,
            "weather": weather, "method": "rules (demo thresholds)"}


# ---------- Model 3: A* routing on a small DEMO road map ----------
NODES = {
    "station": (28.600, 77.200), "market": (28.610, 77.205), "bridge": (28.608, 77.220),
    "school": (28.620, 77.212), "hospital": (28.622, 77.228),
}
ROADS = [("station", "market"), ("station", "bridge"), ("market", "school"),
         ("market", "bridge"), ("bridge", "hospital"), ("school", "hospital")]


def gap(a, b):
    pa, pb = (SimpleNamespace(latitude=NODES[n][0], longitude=NODES[n][1]) for n in (a, b))
    return distance_km(pa, pb)


class RouteIn(BaseModel):
    start: str
    goal: str
    blocked: list[tuple[str, str]] = []


@app.post("/route")
def route(body: RouteIn):
    if body.start not in NODES or body.goal not in NODES:
        return {"found": False, "reason": "unknown place", "places": list(NODES)}
    closed = {frozenset(road) for road in body.blocked}
    queue = [(gap(body.start, body.goal), 0.0, body.start, [body.start])]
    best = {body.start: 0.0}
    while queue:
        _, cost, node, path = heapq.heappop(queue)
        if node == body.goal:
            return {"found": True, "path": path, "distanceKm": round(cost, 2),
                    "coordinates": [NODES[n] for n in path], "map": "DEMO road map"}
        for a, b in ROADS:
            if node not in (a, b) or frozenset((a, b)) in closed:
                continue
            nxt = b if node == a else a
            new_cost = cost + gap(a, b)
            if new_cost < best.get(nxt, float("inf")):
                best[nxt] = new_cost
                heapq.heappush(queue, (new_cost + gap(nxt, body.goal), new_cost, nxt, path + [nxt]))
    return {"found": False, "reason": "no open route on the demo map"}

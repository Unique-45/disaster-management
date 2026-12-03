"""Full demo structure. Run: python3 -m uvicorn pipeline:app --port 8001

Model 1 /ground, Model 2 /weather-intel, Model 3 /triage and /match,
Model 4 /route-rl. /risk and /route are legacy conventional demo endpoints.
Scores and thresholds are DEMO values, not approved disaster criteria.
"""
import base64
import hashlib
import heapq
import io
import json
import os
import re
import urllib.request
from datetime import timedelta
from functools import lru_cache
from pathlib import Path
from types import SimpleNamespace
from typing import Literal, Optional

from pydantic import AwareDatetime, BaseModel, Field

from app import Report, ValidateIn, app, distance_km, validate

LEVELS = ["LOW", "MEDIUM", "HIGH", "CRITICAL"]

# ---------- Model 1: multimodal ground intelligence ----------
# condition: (words looked for in text, description given to the image model)
CONDITIONS = {
    "waterlogging_flooding": (r"flood|water ?logg|water entering|water level|submerged",
                              "a photo of a flooded or waterlogged road"),
    "heavy_rain": (r"heavy rain|cloudburst|raining heavily|downpour",
                   "a photo of heavy rainfall"),
    "storm_damage": (r"storm|strong wind|cyclone|fallen tree|trees? fell",
                     "a photo of fallen trees after a storm"),
    "infrastructure_damage": (r"crack|erosion|(bridge|road|building|wall)\W+(\w+\W+){0,2}(damaged|broken|collapsed)|damaged (bridge|road|building|wall)",
                              "a photo of a damaged bridge, road or building"),
    "fire": (r"\bfire\b|smoke|burning", "a photo of a fire or smoke"),
    "landslide": (r"landslide|mudslide|rocks? fell", "a photo of a landslide"),
    "drainage_overflow": (r"drain|sewer|gutter", "a photo of an overflowing drain"),
    "debris": (r"debris|rubble", "a photo of debris blocking a street"),
}
NOTHING = "a photo with no disaster or bad weather"


CLIP_NAME = "openai/clip-vit-base-patch32"
CLIP_REVISION = "3d74acf9a28c67741b2f4f2ea7635f0aaf6f0268"
CLIP_SHA256 = "a63082132ba4f97a80bea76823f544493bffa8082296d62d71581a4feff1576f"

CLIP_FILES = {
    "pytorch_model.bin": CLIP_SHA256,
    "config.json": "b575ef3c36f2a057fa19e221650105052d61cc9c1a972ec15019c6261ec98770",
    "merges.txt": "f526393189112391ce6f9795d4695f704121ce452c3aad1f5335cc41337eba85",
    "preprocessor_config.json": "910e70b3956ac9879ebc90b22fb3bc8a75b6a0677814500101a4c072bd7857bd",
    "special_tokens_map.json": "f8c0d6c39aee3f8431078ef6646567b0aba7f2246e9c54b8b99d55c22b707cbf",
    "tokenizer.json": "b556ac8c99757ffb677208af34bc8c6721572114111a6e0aaf5fa69ff0b8d842",
    "tokenizer_config.json": "34b7336e4bee12e0a9730eaf5189f582ef3c3eea5027f65730e5717256755aad",
    "vocab.json": "5047b556ce86ccaf6aa22b3ffccfc52d391ea4accdab9c2f2407da5b742d4363",
}


@lru_cache(maxsize=1)
def image_model():
    from transformers import pipeline
    from huggingface_hub import snapshot_download
    configured = os.environ.get("RESQ_CLIP_DIR")
    bundled_cache = Path.home() / ".cache" / "resq-safe" / CLIP_REVISION
    folder = configured or (str(bundled_cache) if bundled_cache.is_dir() else snapshot_download(
        CLIP_NAME, revision=CLIP_REVISION, local_files_only=True))
    for filename, expected in CLIP_FILES.items():
        with (Path(folder) / filename).open("rb") as handle:
            if hashlib.file_digest(handle, "sha256").hexdigest() != expected:
                raise ValueError("Unrecognized CLIP artifact: " + filename)
    return pipeline("zero-shot-image-classification", model=folder, device=-1, framework="pt")


def image_hash(image):
    """Small average hash: similar pictures give similar bits."""
    pixels = list(image.convert("L").resize((8, 8)).tobytes())
    mean = sum(pixels) / 64
    return f"{sum(1 << i for i, p in enumerate(pixels) if p > mean):016x}"


def assess_image(image_base64):
    if not image_base64:
        return {"status": "no_image"}
    try:
        from PIL import Image, ImageFilter, ImageStat
    except ImportError:
        return {"status": "not_classified", "reason": "Image decoder unavailable"}
    try:
        with Image.open(io.BytesIO(base64.b64decode(image_base64, validate=True))) as source:
            if source.format not in ("JPEG", "PNG") or source.width * source.height > 12_000_000:
                raise ValueError("Unsupported image")
            image = source.convert("RGB")
    except Exception as err:
        return {"status": "unreadable", "reason": type(err).__name__}

    grey = image.convert("L")
    problems = []
    if min(image.size) < 300:
        problems.append("low resolution")
    brightness = ImageStat.Stat(grey).mean[0]
    if brightness < 40:
        problems.append("very dark")
    if brightness > 220:
        problems.append("very bright")
    grey.thumbnail((512, 512))
    edges = grey.filter(ImageFilter.FIND_EDGES)
    if min(edges.size) < 3 or ImageStat.Stat(edges.crop((1, 1, edges.width - 1, edges.height - 1))).var[0] < 100:
        problems.append("possibly blurred or featureless")

    result = {"status": "not_classified", "hash": image_hash(image),
              "quality": "poor" if problems else "acceptable", "problems": problems}
    try:
        labels = [c[1] for c in CONDITIONS.values()] + [NOTHING]
        best = image_model()(image, candidate_labels=labels)[0]
    except Exception as err:  # package missing or model download failed
        result["reason"] = type(err).__name__
        return result
    names = {c[1]: name for name, c in CONDITIONS.items()}
    score = float(best["score"])
    condition = "unclear" if score < 0.40 else names.get(best["label"], "none_visible")
    result.update(status="classified", condition=condition, topPrompt=best["label"], score=score)
    return result


def check_consistency(observed, image):
    condition = image.get("condition")
    if not observed or condition in (None, "unclear"):
        return "cannot_assess"
    if condition in observed:
        return "consistent"
    water = {"waterlogging_flooding", "heavy_rain", "drainage_overflow"}
    if condition in water and water & set(observed):
        return "related"
    return "inconsistent"


class GroundIn(BaseModel):
    report: Report
    recent: list[Report] = []
    image_base64: Optional[str] = None
    recentImageHashes: list[str] = []  # saved from earlier results


@app.post("/ground")
def ground(body: GroundIn):
    result = validate(ValidateIn(report=body.report, recent=body.recent))
    text_label, text_conf = result["label"], result["confidence"]
    text = (body.report.description or "").lower()
    observed = [name for name, (words, _) in CONDITIONS.items() if re.search(words, text)]
    image = assess_image(body.image_base64)
    consistency = check_consistency(observed, image)
    basis = {"text": {"label": text_label, "confidence": text_conf}, "image": [], "rule": []}

    conf = text_conf
    if image["status"] == "classified":
        basis["image"].append(f"photo looks like: {image['condition']} (score {image['score']})")
        if image["quality"] == "poor":
            basis["image"].append("poor photo quality: " + ", ".join(image["problems"]))
            if conf is not None:
                conf -= 0.10
        if consistency == "consistent" and conf is not None:
            conf += 0.05
            basis["image"].append("photo matches the description: confidence +0.05")
        elif consistency == "related" and conf is not None:
            conf += 0.02
            basis["image"].append("photo is related to the description: confidence +0.02")
    elif image["status"] in ("not_classified", "unreadable"):
        basis["image"].append(f"photo could not be analysed ({image['status']}); text only")
    else:
        basis["image"].append("no photo; text only")

    label = text_label
    if conf is not None:
        conf = round(min(max(conf, 0.0), 0.99), 2)
        if label == "likely_genuine" and conf < 0.70:
            label = "uncertain"
            basis["rule"].append("confidence fell below 0.70 after the photo check")
    if consistency == "inconsistent" and label == "likely_genuine":
        label = "uncertain"
        basis["rule"].append("photo and description disagree")
    if "hash" in image and "featureless" not in " ".join(image["problems"]):
        value = int(image["hash"], 16)
        if any(bin(value ^ int(h, 16)).count("1") <= 5 for h in body.recentImageHashes):
            label = "possible_duplicate"
            basis["rule"].append("photo looks like an earlier report's photo")
    basis["rule"].append("a photo can lower trust or raise confidence, but never makes a suspicious text report genuine")

    seen = image.get("condition")
    result.update(
        label=label, confidence=conf,
        indicators=result["indicators"] + basis["image"] + basis["rule"][:-1],
        decisionBasis=basis,
        textObservations=observed,
        image=image,
        consistency=consistency,
        groundData=sorted(set(observed) | ({seen} if seen in CONDITIONS else set())),
        needsHumanReview=True,
        limitations=[
            "Text classifier is trained on simulated data; text rules are English only",
            "Keyword extraction ignores negation, such as 'no flooding'",
            "Cannot tell whether a photo is original, recent or taken at this location",
            "Water depth is not measured",
        ],
    )
    result["classification"] = {
        "likely_genuine": "CORRECT", "suspicious": "FAKE"
    }.get(label, "UNCERTAIN")
    result["possibleDuplicate"] = label == "possible_duplicate"
    return result


# ---------- Model 3: SOS priority (matching is in app.py) ----------
class TriageIn(BaseModel):
    category: str
    details: Optional[str] = None
    people: Optional[int] = Field(default=None, ge=0)


@app.post("/triage")
def triage(body: TriageIn):
    text = (body.details or "").lower()
    level, reasons = 2, ["SOS starts at HIGH"]
    danger = re.findall(r"\b(?:trapped|not breathing|unconscious|bleeding|drowning|collapsed|child)\b", text)
    if danger:
        level, reasons = 3, reasons + [f"danger words: {', '.join(sorted(set(danger)))}"]
    if body.people is not None and body.people >= 5:
        level, reasons = 3, reasons + [f"{body.people} people affected"]
    return {"priority": LEVELS[level], "reasons": reasons, "method": "rules",
            "version": "simulated-triage-rules-v1", "dataMode": "SIMULATED",
            "limitations": ["English keyword exercise. Context and negation are not reliably interpreted."]}


class RescueCandidate(BaseModel):
    teamId: str = Field(min_length=1, max_length=80)
    jurisdiction: str = Field(min_length=1, max_length=80)
    specializations: set[str]
    available: bool
    remainingCapacity: int = Field(ge=0)
    asOf: AwareDatetime
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    feasibleRouteSeconds: int | None = Field(default=None, gt=0)


class SosPreviewIn(TriageIn):
    incidentId: str = Field(min_length=1, max_length=80)
    incidentTime: AwareDatetime
    asOf: AwareDatetime
    jurisdiction: str = Field(min_length=1, max_length=80)
    initialPriority: Literal["HIGH", "CRITICAL"]
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    teams: list[RescueCandidate] = Field(default_factory=list, max_length=250)


@app.post("/sos-model-preview")
def sos_model_preview(body: SosPreviewIn):
    assessment = triage(body)
    priority = max((body.initialPriority, assessment["priority"]), key=LEVELS.index)
    candidates, reasons = [], []
    if body.latitude is None or body.longitude is None:
        reasons.append("Incident location unavailable")
    elif body.incidentTime > body.asOf:
        reasons.append("Incident time is after the assessment time")
    else:
        seen = set()
        duplicate_ids = set()
        for team in body.teams:
            if team.teamId in seen:
                duplicate_ids.add(team.teamId)
            seen.add(team.teamId)
        for team in body.teams:
            if (team.teamId not in duplicate_ids and team.available
                    and team.remainingCapacity > 0 and team.jurisdiction == body.jurisdiction
                    and body.category in team.specializations and team.feasibleRouteSeconds is not None
                    and timedelta(0) <= body.asOf - team.asOf <= timedelta(minutes=15)):
                candidates.append({"teamId": team.teamId, "etaSeconds": team.feasibleRouteSeconds,
                                   "distanceKm": round(distance_km(body, team), 3),
                                   "reasons": ["Current availability, jurisdiction and specialization match",
                                               "Fixture provides a feasible route and remaining capacity"]})
        candidates.sort(key=lambda team: (team["etaSeconds"], team["distanceKm"], team["teamId"]))
        if not candidates:
            reasons.append("No candidate with current eligible inputs and a feasible route")
    return {**assessment, "incidentId": body.incidentId, "assessedAt": body.asOf,
            "initialPriority": body.initialPriority, "priority": priority,
            "reasons": assessment["reasons"] + reasons, "candidates": candidates[:3],
            "matchingVersion": "simulated-team-eligibility-v1", "advisoryOnly": True}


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


# ---------- Conventional A* comparator on a small demo road map ----------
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
    blocked: list[tuple[str, str]] = Field(default_factory=list, max_length=len(ROADS))


@app.post("/route")
def route(body: RouteIn):
    if body.start not in NODES or body.goal not in NODES:
        return {"found": False, "reason": "unknown place", "places": list(NODES)}
    closed = {frozenset(road) for road in body.blocked}
    if closed - {frozenset(road) for road in ROADS}:
        return {"found": False, "reason": "unknown blocked road"}
    result = shortest_route(body.start, body.goal, ROADS, closed, gap, gap)
    if result is None:
        return {"found": False, "reason": "no open route on the demo map"}
    path, cost = result
    return {"found": True, "path": path, "distanceKm": round(cost, 2),
            "coordinates": [NODES[n] for n in path], "map": "DEMO road map"}


def shortest_route(start, goal, roads, closed, edge_cost, heuristic):
    neighbors = route_neighbors({node for edge in roads for node in edge}, roads, closed)
    return a_star_path(start, goal, neighbors, edge_cost, heuristic)


def a_star_path(start, goal, neighbors, edge_cost, heuristic):
    queue = [(heuristic(start, goal), 0.0, start)]
    best = {start: 0.0}
    previous = {}
    while queue:
        _, cost, node = heapq.heappop(queue)
        if cost > best[node]:
            continue
        if node == goal:
            path = [node]
            while node in previous:
                node = previous[node]
                path.append(node)
            return path[::-1], cost
        for nxt in neighbors.get(node, ()):
            new_cost = cost + edge_cost(node, nxt)
            if new_cost < best.get(nxt, float("inf")):
                best[nxt] = new_cost
                previous[nxt] = node
                heapq.heappush(queue, (new_cost + heuristic(nxt, goal), new_cost, nxt))
    return None


# ---------- Model 2: weather intelligence (several sources + accepted reports) ----------
RAIN_CLASSES = [(0.1, "none"), (2.5, "light"), (7.6, "moderate"), (float("inf"), "heavy")]  # mm per hour
ORDER = ["none", "light", "moderate", "heavy"]


def rain_class(mm):
    return next(name for limit, name in RAIN_CLASSES if mm < limit)


WEATHER_VERSION = "simulated-weather-fusion-v3"
MAX_REPORT_AGE = timedelta(hours=2)


class Source(Weather):
    """A normalized, co-located hourly observation or forecast fixture."""
    name: str = Field(min_length=1, max_length=80)
    validAt: AwareDatetime
    kind: Literal["measured", "forecast"]
    fetchedAt: AwareDatetime | None = None
    rain_mm: float = Field(ge=0, le=500)
    wind_kmh: float = Field(ge=0, le=400)
    temp_c: float = Field(ge=-60, le=60)


class ReviewedGround(GroundSummary):
    reportId: str = Field(min_length=1, max_length=80)
    observedAt: AwareDatetime
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    reviewedAccepted: bool


class WeatherIntelIn(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    asOf: AwareDatetime
    kind: Literal["measured", "forecast"]
    reports: list[ReviewedGround] = Field(default_factory=list, max_length=250)
    sources: list[Source] = Field(default_factory=list, max_length=20)
    radiusKm: float = Field(default=5, gt=0, le=50)


def usable_sources(body):
    # Each source contributes one equally weighted value within the same hourly window.
    # Multiple entries for one provider must never increase its weight.
    by_provider = {}
    for source in sorted(body.sources, key=lambda item: item.validAt):
        if source.kind != body.kind or not timedelta(0) <= body.asOf - source.validAt < timedelta(hours=1):
            continue
        if source.fetchedAt is not None and not timedelta(0) <= body.asOf - source.fetchedAt < timedelta(hours=1):
            continue
        by_provider[source.name.strip().casefold()] = source
    return list(by_provider.values())


def fuse_sources(sources):
    """Equal-weight estimate for comparable fixtures within a common time window."""
    def mix(key):
        return sum(getattr(source, key) for source in sources) / len(sources)
    rain = [s.rain_mm for s in sources]
    return {"rain_mm": round(mix("rain_mm"), 1), "wind_kmh": round(mix("wind_kmh"), 1),
            "temp_c": round(mix("temp_c"), 1),
            "range": {"rain_mm": [min(rain), max(rain)],
                      "temp_c": [min(s.temp_c for s in sources), max(s.temp_c for s in sources)],
                      "wind_kmh": [min(s.wind_kmh for s in sources), max(s.wind_kmh for s in sources)]}}


@app.post("/weather-intel")
def weather_intel(body: WeatherIntelIn):
    return estimate_weather(body, data_mode="SIMULATED")


def estimate_weather(body: WeatherIntelIn, *, data_mode: str):
    sources = usable_sources(body)
    accepted_by_id = {}
    # Any conflicting or unaccepted revision excludes that ID from this fixture window.
    rejected_ids = {
        report.reportId for report in body.reports
        if not report.reviewedAccepted or report.label != "likely_genuine"
    }
    for report in body.reports:
        if (report.reportId not in rejected_ids
                and timedelta(0) <= body.asOf - report.observedAt < MAX_REPORT_AGE
                and distance_km(report, body) <= body.radiusKm):
            existing = accepted_by_id.setdefault(report.reportId, report)
            if existing != report:
                rejected_ids.add(report.reportId)
    accepted = [report for key, report in accepted_by_id.items() if key not in rejected_ids]
    wet_reports = sum(any(g in ("waterlogging_flooding", "heavy_rain") for g in r.groundData)
                      for r in accepted)

    estimate, notes = None, []
    if sources:
        estimate = fuse_sources(sources)
        estimate["rainClass"] = rain_class(estimate["rain_mm"])
        estimate["sources"] = [s.name for s in sources]
        ranges = estimate["range"]
        conflicts = [key for key, limit in (("rain_mm", 2.5), ("wind_kmh", 15), ("temp_c", 5))
                     if ranges[key][1] - ranges[key][0] >= limit]
        estimate["conflicts"] = conflicts
        estimate["evidenceStrength"] = "LIMITED" if conflicts or len(sources) < 2 else "MULTIPLE_SOURCES_AGREE"
        if conflicts:
            notes.append("weather sources disagree on " + ", ".join(conflicts))
        if len(sources) == 1:
            notes.append("only one weather source")
        # Citizens cannot give millimetres, but several accepted wet reports raise the class one step.
        if wet_reports >= 2 and ORDER.index(estimate["rainClass"]) < 2:
            estimate["rainClass"] = ORDER[ORDER.index(estimate["rainClass"]) + 1]
            estimate["adjustedByReports"] = True
            notes.append(f"{wet_reports} accepted reports describe water or heavy rain, so class raised one level")
        elif wet_reports and estimate["rainClass"] in ("moderate", "heavy"):
            notes.append("reports agree with weather data")
        elif wet_reports == 1 and estimate["rainClass"] in ("none", "light"):
            notes.append("one report of water conflicts with weather data; may be local drainage")
    else:
        notes.append("no comparable fresh weather sources; weather is unavailable")

    # Always pass an explicit fixture when scoring. Missing evidence must not cause a live fetch.
    base = risk(RiskIn(latitude=body.latitude, longitude=body.longitude, reports=accepted,
                       demoWeather=Weather(rain_mm=estimate["rain_mm"], wind_kmh=estimate["wind_kmh"],
                                           temp_c=estimate["temp_c"]))) if estimate else None
    level = base["risk"] if base else "UNAVAILABLE"
    if estimate and estimate.get("adjustedByReports"):
        level = LEVELS[max(LEVELS.index(level), 1)]
    hazard = estimate is not None and (estimate["rainClass"] in ("moderate", "heavy")
                                       or estimate["wind_kmh"] >= 50 or wet_reports >= 2)
    notify = data_mode == "SIMULATED" and level in ("HIGH", "CRITICAL") and hazard
    return {
        "estimatedWeather": estimate, "areaRisk": level, "notes": notes,
        "version": WEATHER_VERSION, "dataMode": data_mode,
        "asOf": body.asOf, "sourceEvidence": sources,
        "acceptedReportsUsed": len(accepted), "reportsHeldForReview": len(body.reports) - len(accepted),
        "reasons": base["reasons"] if base else [],
        "notification": {
            "draft": f"SIMULATED: {level} weather risk within {body.radiusKm:g} km "
                     f"({estimate['rainClass']} rain). Stay alert and avoid flooded roads." if notify else None,
            "areaCenter": [body.latitude, body.longitude], "radiusKm": body.radiusKm,
            "status": ("DRAFT_FOR_ADMIN_APPROVAL" if notify else
                       "UNAVAILABLE" if estimate is None else
                       "PREVIEW_ONLY" if data_mode != "SIMULATED" else "NOT_NEEDED")},
        "limitations": ["Estimate, not an official measurement or warning",
                        "Official alerts from the weather authority override this result",
                        "Rain is mm per hour at a point; local conditions can differ"],
    }


# ---------- Model 4: RL route optimisation (Q-learning on the DEMO map) ----------
ROUTE_POLICY_VERSION = "tabular-q-route-v2"
def route_neighbors(nodes, roads, closed):
    neighbors = {node: [] for node in nodes}
    for a, b in roads:
        if frozenset((a, b)) not in closed:
            neighbors[a].append(b)
            neighbors[b].append(a)
    return neighbors


def fit_route_policy(starts, goal, neighbors, edge_cost, episodes=1500, seed=0):
    import random
    rng = random.Random(seed)
    q = {(node, nxt): 0.0 for node in neighbors for nxt in neighbors[node]}
    for episode in range(episodes):
        node = starts[episode % len(starts)]
        epsilon = max(0.05, 1 - episode / (episodes * 0.7))
        for _ in range(20):
            if node == goal or not neighbors[node]:
                break
            nxt = (rng.choice(neighbors[node]) if rng.random() < epsilon
                   else max(neighbors[node], key=lambda target: q[(node, target)]))
            reward = -edge_cost(node, nxt) + (20 if nxt == goal else 0)
            future = 0 if nxt == goal or not neighbors[nxt] else max(q[(nxt, target)] for target in neighbors[nxt])
            q[(node, nxt)] += 0.3 * (reward + 0.95 * future - q[(node, nxt)])
            node = nxt
    return q


def rollout_route_policy(start, goal, neighbors, q):
    path, visited, node = [start], {start}, start
    while node != goal and len(path) < len(neighbors):
        # Restrict to open edges represented in the trained table. A changed
        # network can invalidate a frozen policy and require the fallback.
        actions = [target for target in neighbors[node] if (node, target) in q]
        if not actions:
            return None
        node = max(actions, key=lambda target: q[(path[-1], target)])
        if node in visited:
            return None
        path.append(node)
        visited.add(node)
    return path if node == goal else None


def learn_route(start, goal, closed, episodes=1500, seed=0, *, nodes=NODES, roads=ROADS, edge_cost=gap):
    neighbors = route_neighbors(nodes, roads, closed)
    q = fit_route_policy([start], goal, neighbors, edge_cost, episodes, seed)
    return rollout_route_policy(start, goal, neighbors, q)


@app.post("/route-rl")
def route_rl(body: RouteIn):
    return evaluate_route_solution(body, learn_route)


def evaluate_route_solution(body, infer):
    baseline = route(body)
    result = {
        "experimental": True, "dataMode": "SIMULATED",
        "policyVersion": ROUTE_POLICY_VERSION, "graphVersion": "five-node-demo-v1",
        "input": body.model_dump(), "baseline": baseline, "baselineMethod": "a_star",
    }
    if not baseline.get("found"):
        return {**result, "rlRoute": None, "chosen": "none", "reason": baseline["reason"]}
    path = infer(body.start, body.goal, {frozenset(r) for r in body.blocked})
    if path is None:
        return {**result, "rlRoute": None, "chosen": "a_star",
                "reason": "RL did not find a valid route"}
    km = round(sum(gap(a, b) for a, b in zip(path, path[1:])), 2)
    rl = {"path": path, "distanceKm": km, "coordinates": [NODES[n] for n in path]}
    chosen = "rl" if km <= baseline["distanceKm"] + 1e-9 else "a_star"
    return {**result, "rlRoute": rl, "chosen": chosen,
            "reason": "RL route is no longer than A*" if chosen == "rl"
                      else "RL route is longer, so the A* route is shown",
            "note": "Simulation-based suggestion on a demo map. A human decides."}

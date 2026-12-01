"""Full demo structure. Run: python3 -m uvicorn pipeline:app --port 8001

Model 1 /ground, SOS triage /triage, Model 2 /risk, Model 3 /route.
Scores and thresholds are DEMO values, not approved disaster criteria.
"""
import base64
import hashlib
import os
from pathlib import Path
import heapq
import io
import re
from functools import lru_cache
from types import SimpleNamespace
from typing import Literal, Optional

from pydantic import BaseModel, Field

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
    text = (body.report.description or "").lower()
    observed = [name for name, (words, _) in CONDITIONS.items() if re.search(words, text)]
    image = assess_image(body.image_base64)
    consistency = check_consistency(observed, image)

    if "hash" in image and "featureless" not in " ".join(image["problems"]):
        value = int(image["hash"], 16)
        if any(bin(value ^ int(h, 16)).count("1") <= 5 for h in body.recentImageHashes):
            result["label"] = "possible_duplicate"
            result["indicators"].append("image looks like an earlier one")
    if consistency == "inconsistent" and result["label"] == "likely_genuine":
        result["label"] = "uncertain"
        result["indicators"].append("text and image disagree")

    seen = image.get("condition")
    result.update(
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
    # Legacy inputs contain classifier labels but no reviewed, dated observations
    # or forecast validity. Express evaluates the versioned area exercise contract.
    return {
        "risk": "UNAVAILABLE", "score": None,
        "reasons": ["Reviewed observation provenance, coverage and forecast validity are required."],
        "weather": {"source": "SIMULATED", **body.demoWeather.model_dump()} if body.demoWeather else None,
        "method": "legacy demo input", "operational": False,
    }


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
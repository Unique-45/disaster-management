"""Demo AI API. Run: uvicorn app:app --port 8001"""
from datetime import datetime
from difflib import SequenceMatcher
from pathlib import Path
from math import asin, cos, radians, sin, sqrt
from typing import Optional

import joblib
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI(title="ResQ-Safe AI demo")
artifact_dir = Path(__file__).resolve().parent
validator = joblib.load(artifact_dir / "validator.joblib")
priority_model = joblib.load(artifact_dir / "priority.joblib")
CATEGORIES = ["FLOOD", "FIRE", "EARTHQUAKE", "ACCIDENT", "MEDICAL"]
VERSION = "demo-1 (SIMULATED data)"


class Report(BaseModel):
    id: str
    category: str
    description: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    createdAt: datetime


class ValidateIn(BaseModel):
    report: Report
    recent: list[Report] = []


class Team(BaseModel):
    id: str
    name: str
    specialization: str
    available: bool
    capacity: int
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class MatchIn(BaseModel):
    category: str
    severity: int = Field(ge=1, le=4)
    people: int = Field(default=1, ge=0)
    competing: int = Field(default=0, ge=0)
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    teams: list[Team]


def distance_km(a, b):
    """Straight-line distance, or None if either location is unknown."""
    if None in (a.latitude, a.longitude, b.latitude, b.longitude):
        return None
    la1, lo1, la2, lo2 = map(radians, (a.latitude, a.longitude, b.latitude, b.longitude))
    h = sin((la2 - la1) / 2) ** 2 + cos(la1) * cos(la2) * sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371 * asin(sqrt(min(1.0, h)))


@app.post("/validate")
def validate(body: ValidateIn):
    r = body.report
    text = (r.description or "").strip()
    for other in body.recent:
        d = distance_km(r, other)
        minutes = abs(r.createdAt.timestamp() - other.createdAt.timestamp()) / 60
        similar = SequenceMatcher(None, text.lower(), (other.description or "").lower()).ratio()
        if (other.id != r.id and other.category == r.category and d is not None
                and d <= 0.3 and minutes <= 30 and text and similar >= 0.6):
            return {"label": "possible_duplicate", "confidence": round(similar, 2),
                    "indicators": [f"{d * 1000:.0f} m and {minutes:.0f} min from report {other.id}"],
                    "version": VERSION}
    if not text:
        return {"label": "uncertain", "confidence": None,
                "indicators": ["no description"], "version": VERSION}
    probs = validator.predict_proba([text])[0]
    best = probs.argmax()
    confidence = float(probs[best])
    label = str(validator.classes_[best]) if confidence >= 0.70 else "uncertain"
    return {"label": label, "confidence": round(confidence, 2),
            "indicators": ["based on report text only"], "version": VERSION}


@app.post("/match")
def match(body: MatchIn):
    priority, confidence = None, None
    if body.category in CATEGORIES:
        row = pd.DataFrame([{"category": CATEGORIES.index(body.category),
                             "severity": body.severity, "people": body.people,
                             "competing": body.competing}])
        probs = priority_model.predict_proba(row)[0]
        priority = str(priority_model.classes_[probs.argmax()])
        confidence = round(float(probs.max()), 2)

    ranked = []
    for team in body.teams:
        if not team.available or team.capacity <= 0:
            continue
        d = distance_km(body, team)
        specialist = team.specialization == body.category
        score = (50 if specialist else 0) + min(team.capacity, 10) * 2
        score += max(0, 30 - d * 3) if d is not None else 0
        reasons = ["specialization matches" if specialist else "different specialization",
                   f"capacity {team.capacity}",
                   f"{d:.1f} km straight line" if d is not None else "distance unknown"]
        ranked.append({"teamId": team.id, "name": team.name,
                       "score": round(score, 1), "reasons": reasons})
    ranked.sort(key=lambda t: (-t["score"], t["teamId"]))
    return {"priority": priority, "confidence": confidence, "teams": ranked[:3],
            "note": "Recommendation only. An Operator must decide.", "version": VERSION}

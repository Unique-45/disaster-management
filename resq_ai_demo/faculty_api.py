"""Private loopback adapter for the faculty demo's saved models."""
import hashlib
import hmac
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from app import VERSION, MatchIn, Report, ValidateIn, match, validate

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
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

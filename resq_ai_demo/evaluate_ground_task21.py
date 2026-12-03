"""Offline evaluation of the existing Model 1 against an adjudicated local manifest."""
import argparse
import base64
import csv
import hashlib
import json
import unicodedata
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field

from evaluate_ground_task20 import LABELS, combine, scores
from evaluate_ground_task19 import GroundFeatures, ground_assessment
from pipeline import CLIP_NAME, CLIP_REVISION, CLIP_SHA256

Mode = Literal["SYNTHETIC", "DECLARED_FIELD"]
Outcome = Literal["CORRECT", "FAKE", "UNCERTAIN"]
SPLITS = {"train", "validation", "test"}


class Photo(BaseModel):
    file: str
    expected_condition: str = Field(min_length=1, max_length=100)


class Case(BaseModel):
    split: Literal["train", "validation", "test"]
    event_group: str = Field(min_length=1)
    contributor_group: str = Field(min_length=1)
    source_group: str = Field(min_length=1)
    description: str = Field(min_length=1, max_length=2000)
    expected: Outcome
    photos: list[Photo] = Field(max_length=5)
    duplicate_indicators: bool = False


class Manifest(BaseModel):
    dataset_id: str = Field(min_length=1, max_length=100)
    provenance: str = Field(min_length=1, max_length=300)
    mode: Mode
    cases: list[Case]


def normalized_text(text):
    return " ".join(unicodedata.normalize("NFKC", text).casefold().split())


def prepare(manifest, root, original_training):
    """Check exact overlap on images/text and cross-split ownership on groups."""
    if {case.split for case in manifest.cases} != SPLITS:
        raise ValueError("Provide separate train, validation and test partitions.")
    seen = {}
    test = []
    for index, case in enumerate(manifest.cases):
        text = normalized_text(case.description)
        if not text:
            raise ValueError("An empty description is not evaluable.")
        if case.split == "test" and text in original_training:
            raise ValueError("A test description overlaps the saved text training corpus.")
        fingerprints = [("event", case.event_group), ("contributor", case.contributor_group),
                        ("source", case.source_group), ("text", text)]
        fingerprints = [(kind, normalized_text(key)) for kind, key in fingerprints]
        if any(not key for _kind, key in fingerprints):
            raise ValueError("Event, contributor and source groups must be nonblank.")
        photos = []
        for position, photo in enumerate(case.photos, 1):
            path = (root / photo.file).resolve()
            if not path.is_relative_to(root) or not path.is_file():
                raise ValueError("Every photo must be a local file inside the manifest directory.")
            if not 0 < path.stat().st_size <= 600_000:
                raise ValueError("Every photo must fit the intake size limit.")
            data = path.read_bytes()
            digest = hashlib.sha256(data).hexdigest()
            fingerprints.append(("photo", digest))
            if case.split == "test":
                photos.append({"position": position, "sha256": digest, "jpeg": base64.b64encode(data).decode()})
        for kind, key in fingerprints:
            prior = seen.setdefault((kind, key), case.split)
            if prior != case.split:
                raise ValueError(f"Cross-split overlap at case {index + 1} ({kind}).")
        if case.split == "test":
            test.append((case, photos))
    return test


def evaluate(path):
    manifest_bytes = path.read_bytes()
    manifest = Manifest.model_validate_json(manifest_bytes)
    with Path(__file__).with_name("reports_simulated.csv").open() as stream:
        original = {normalized_text(row["description"]) for row in csv.DictReader(stream)}
    tests = prepare(manifest, path.parent.resolve(), original)
    expected, text_decisions, image_gold, image_decisions, outputs, binary_errors = [], [], [], [], [], []
    text_map = {"likely_genuine": "CORRECT", "suspicious": "FAKE", "uncertain": "UNCERTAIN"}
    for case, photos in tests:
        result = ground_assessment(GroundFeatures(description=case.description, photos=photos))
        expected.append(case.expected)
        text_decisions.append(text_map[result["label"]])
        outputs.append({**{key: result[key] for key in ("label", "images", "consistency")},
                        "hasDuplicateIndicators": case.duplicate_indicators})
        for labelled, result_photo in zip(case.photos, result["images"]):
            image_gold.append(labelled.expected_condition)
            image_decisions.append(result_photo.get("condition", "unavailable"))
        # Top-class scores for classified, unambiguous pairs only. Report coverage.
        if case.expected != "UNCERTAIN" and result["label"] != "uncertain" and result["score"] is not None:
            probability = result["score"] if result["label"] == "likely_genuine" else 1 - result["score"]
            binary_errors.append((probability - (case.expected == "CORRECT")) ** 2)
    composite = combine(outputs)["current"]
    return {
        "dataset_id": manifest.dataset_id, "provenance": manifest.provenance, "declared_mode": manifest.mode,
        "promotion": "REVIEW_REQUIRED", "test_cases": len(tests),
        "manifest_sha256": hashlib.sha256(manifest_bytes).hexdigest(),
        "artifacts": {name: hashlib.sha256(Path(__file__).with_name(name).read_bytes()).hexdigest()
                      for name in ("validator.joblib", "reports_simulated.csv")},
        "visual_model": {"name": CLIP_NAME, "version": CLIP_REVISION, "pinned_weights_sha256": CLIP_SHA256},
        "advisory_rule": "ground-advisory-v3",
        "text": scores(expected, text_decisions, LABELS),
        "images": scores(image_gold, image_decisions, sorted(set(image_gold) | set(image_decisions))) if image_gold else None,
        "composite": scores(expected, composite, LABELS),
        "text_selective_brier": {"covered": len(binary_errors), "unambiguous": sum(v != "UNCERTAIN" for v in expected),
                                 "mse": sum(binary_errors) / len(binary_errors) if binary_errors else None}
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    args = parser.parse_args()
    try:
        print(json.dumps(evaluate(args.manifest), indent=2))
    except ValueError as exc:
        # Split errors are safe to display. Avoid printing raw report text from schema errors.
        parser.exit(2, f"Manifest validation failed ({type(exc).__name__}).\n")

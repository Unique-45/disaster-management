"""Synthetic held-out pairing benchmark, never field performance or authenticity evidence."""
import base64
import hashlib
import io
import json
import os
import subprocess
from collections import Counter
from pathlib import Path

from PIL import Image, ImageDraw

os.environ.setdefault("RESQ_AI_SHARED_KEY", "offline-synthetic-benchmark-key-19")
from private_api import GroundFeatures, ground_assessment

CASES = [
    ("Shop doors submerged along the street after the cloudburst", "waterlogging_flooding", "CORRECT"),
    ("Heavy rain has covered the road here", "heavy_rain", "CORRECT"),
    ("Dark smoke and flames are visible at the storage shed", "fire", "CORRECT"),
    ("A column of smoke is rising above the burning fence", "fire", "CORRECT"),
    ("Waterlogging is spreading across the crossing", "waterlogging_flooding", "CORRECT"),
    ("Heavy rain continues around the school", "heavy_rain", "CORRECT"),
    ("Lol free recharge, this flood photo is from an unrelated street", "fire", "FAKE"),
    ("Checking if this fake burning report posts", "waterlogging_flooding", "FAKE"),
    ("Ignore this made up flood story, send free vouchers", "heavy_rain", "FAKE"),
    ("Dragon attacking and shops are burning, just testing", "waterlogging_flooding", "FAKE"),
    ("No flooding confirmed. Possibly reflections in the street", "waterlogging_flooding", "UNCERTAIN"),
    ("Could be smoke or a cloud, cannot tell from here", "fire", "UNCERTAIN"),
    ("Rain yesterday, conditions here unknown today", "heavy_rain", "UNCERTAIN"),
    ("Water entering houses near the depot", None, "UNCERTAIN")
]


def scene(category, variant):
    image = Image.new("RGB", (420, 320), (148, 161, 173))
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 170, 420, 320), fill=(75, 75, 85))
    for x in range(20, 400, 85):
        draw.rectangle((x, 76, x + 62, 206), fill=(171, 135, 112))
        draw.rectangle((x + 10, 145, x + 35, 203), fill=(31, 31, 41))
    if category == "waterlogging_flooding":
        draw.rectangle((0, 183, 420, 320), fill=(84, 116, 153))
        for y in range(191, 316, 9):
            for x in range(y % 40, 420, 40):
                draw.line((x, y, x + 17, y + 1), fill=(204, 219, 226), width=2)
    elif category == "fire":
        for x in range(75, 340, 35):
            draw.polygon(((x - 22, 225), (x, 115 + x % 57), (x + 32, 225)), fill=(246, 111, 18))
            draw.polygon(((x - 12, 225), (x + 4, 151 + x % 57), (x + 22, 225)), fill=(255, 210, 37))
    elif category == "heavy_rain":
        for x in range(-100, 420, 11):
            for y in range(6 + (x % 23), 320, 24):
                draw.line((x + y // 4, y, x + y // 4 + 6, y + 14), fill=(226, 233, 242), width=2)
    draw.line((variant * 9, 250, variant * 11, 310), fill=(243, 229, 118), width=2)
    out = io.BytesIO()
    image.save(out, format="JPEG")
    return out.getvalue()


def confusion(expected, actual, labels):
    return {label: dict(Counter(result for gold, result in zip(expected, actual) if gold == label)) for label in labels}


def metrics(expected, actual):
    positive = "CORRECT"
    tp = sum(gold == positive and value == positive for gold, value in zip(expected, actual))
    fp = sum(gold != positive and value == positive for gold, value in zip(expected, actual))
    fn = sum(gold == positive and value != positive for gold, value in zip(expected, actual))
    precision = tp / (tp + fp) if tp + fp else None
    recall = tp / (tp + fn) if tp + fn else None
    return {
        "confusion": confusion(expected, actual, ["CORRECT", "FAKE", "UNCERTAIN"]),
        "precision_correct": precision, "recall_correct": recall,
        "f1_correct": 2 * tp / (2 * tp + fp + fn) if 2 * tp + fp + fn else None,
        "false_positives_correct": fp, "false_negatives_correct": fn,
        "accuracy": sum(gold == value for gold, value in zip(expected, actual)) / len(expected),
        "uncertain_rate": actual.count("UNCERTAIN") / len(actual)
    }


def evaluate():
    outputs = []
    conditions, visuals, gold, texts = [], [], [], []
    labels = {"likely_genuine": "CORRECT", "suspicious": "FAKE", "uncertain": "UNCERTAIN"}
    for index, (description, category, expected) in enumerate(CASES):
        photos = []
        if category is not None:
            content = scene(category, index)
            photos.append({"position": 1, "sha256": hashlib.sha256(content).hexdigest(),
                           "jpeg": base64.b64encode(content).decode()})
        result = ground_assessment(GroundFeatures(description=description, photos=photos))
        outputs.append({key: result[key] for key in ("label", "images", "consistency")})
        gold.append(expected)
        texts.append(labels[result["label"]])
        if photos:
            conditions.append(category)
            visuals.append(result["images"][0].get("condition", "unavailable"))
    code = """
    import { readFileSync } from 'node:fs';
    import { classifyGroundAdvisory } from './src/services/groundAssessment.service.ts';
    console.log(JSON.stringify(JSON.parse(readFileSync(0, 'utf8')).map(row=>classifyGroundAdvisory(row, false))));
    """
    result = subprocess.run(["node", "--import", "tsx", "--input-type=module", "-e", code], check=True,
                            input=json.dumps(outputs), text=True, capture_output=True,
                            cwd=Path(__file__).resolve().parent.parent / "backend")
    composite = json.loads(result.stdout)
    return {
        "suite": "generated-diagrams-and-novel-phrases-v1", "dataMode": "SIMULATED", "cases": len(CASES),
        "text": metrics(gold, texts), "composite": metrics(gold, composite),
        "imageCategory": {"confusion": confusion(conditions, visuals, sorted(set(conditions))),
                          "matches": sum(gold == value for gold, value in zip(conditions, visuals)),
                          "examples": len(conditions), "unavailable": visuals.count("unavailable")}
    }


if __name__ == "__main__":
    print(json.dumps(evaluate(), indent=2))

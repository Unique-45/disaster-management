"""Compare both fusion policies on the same synthetic evidence and report per-class metrics."""
import base64
import hashlib
import json
import subprocess
from pathlib import Path

from evaluate_ground_task19 import CASES, GroundFeatures, confusion, ground_assessment, scene
from ground_evidence import compare, observations

LABELS = ["CORRECT", "FAKE", "UNCERTAIN"]


def scores(expected, actual, labels=LABELS):
    counts = confusion(expected, actual, labels)
    per_class = {}
    for value in labels:
        tp = counts[value].get(value, 0)
        fn = sum(counts[value].values()) - tp
        fp = actual.count(value) - tp
        tn = len(expected) - tp - fn - fp
        ratio = lambda numerator, denominator: numerator / denominator if denominator else None
        per_class[value] = dict(precision=ratio(tp, tp + fp), recall=ratio(tp, tp + fn),
                               f1=ratio(2 * tp, 2 * tp + fp + fn), fp=fp, fn=fn,
                               false_positive_rate=ratio(fp, fp + tn), false_negative_rate=ratio(fn, fn + tp))
    return {"confusion": counts, "per_class": per_class,
            "accuracy": sum(a == b for a, b in zip(expected, actual)) / len(expected)}


def combine(results):
    code = """
    import { readFileSync } from 'node:fs';
    import { classifyGroundAdvisory } from './src/services/groundAssessment.service.ts';
    const rows = JSON.parse(readFileSync(0, 'utf8'));
    const current = rows.map(row=>classifyGroundAdvisory(row, Boolean(row.hasDuplicateIndicators)));
    const baseline = rows.map(row=>classifyGroundAdvisory(row.consistency === 'PARTIALLY_CORROBORATED' ?
      {...row, consistency:'MANUAL_REVIEW_REQUIRED'} : row, Boolean(row.hasDuplicateIndicators)));
    console.log(JSON.stringify({ baseline, current }));
    """
    node = subprocess.run(["node", "--import", "tsx", "--input-type=module", "-e", code], check=True,
                          input=json.dumps(results), text=True, capture_output=True,
                          cwd=Path(__file__).resolve().parent.parent / "backend")
    return json.loads(node.stdout)


def evaluate():
    expected, text_predictions, image_gold, image_predictions, results = [], [], [], [], []
    text_labels = {"likely_genuine": "CORRECT", "suspicious": "FAKE", "uncertain": "UNCERTAIN"}
    for index, (description, category, outcome) in enumerate(CASES):
        photos = []
        if category:
            data = scene(category, index)
            photos = [{"position": 1, "sha256": hashlib.sha256(data).hexdigest(),
                       "jpeg": base64.b64encode(data).decode()}]
        result = ground_assessment(GroundFeatures(description=description, photos=photos))
        expected.append(outcome)
        text_predictions.append(text_labels[result["label"]])
        results.append({key: result[key] for key in ("label", "images", "consistency")})
        if category:
            image_gold.append(category)
            image_predictions.append(result["images"][0].get("condition", "unavailable"))
    composite = combine(results)

    # Fixed classifier-output cases isolate the change. They are not an accuracy sample.
    fixed_cases = [
        ("Heavy rain and flooding at the depot", ["waterlogging_flooding"], "CORRECT"),
        ("Flooding began during heavy rain outside the station", ["heavy_rain"], "CORRECT"),
        ("Flooding beside the market", ["waterlogging_flooding"], "CORRECT"),
        ("Heavy rain only", ["drainage_overflow"], "UNCERTAIN"),
        ("Flooding and fire", ["waterlogging_flooding"], "UNCERTAIN"),
        ("Possibly heavy rain and flooding", ["waterlogging_flooding"], "UNCERTAIN"),
        ("Heavy rain and flooding", ["waterlogging_flooding", "fire"], "UNCERTAIN"),
        ("Heavy rain and flooding", ["waterlogging_flooding", "unclear"], "UNCERTAIN"),
    ]
    fixed = []
    for description, visual, _ in fixed_cases:
        claims, ambiguous = observations(description)
        images = [{"status": "classified", "quality": "acceptable", "condition": condition} for condition in visual]
        fixed.append({"label": "likely_genuine", "images": images, "consistency": compare(claims, ambiguous, images)[0]})
    fixed_predictions = combine(fixed)
    return {"mode": "SIMULATED", "paired_benchmark": len(expected), "controlled_fusion_cases": len(fixed_cases),
            "text": scores(expected, text_predictions),
            "image": scores(image_gold, image_predictions, sorted(set(image_gold) | set(image_predictions))),
            "paired": {key: scores(expected, value) for key, value in composite.items()},
            "fixed": {key: scores([row[2] for row in fixed_cases], value) for key, value in fixed_predictions.items()}}


if __name__ == "__main__":
    print(json.dumps(evaluate(), indent=2))

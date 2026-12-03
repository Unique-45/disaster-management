"""Advisory comparison of attributed observations and the prototype's CLIP outputs."""
import base64
import hashlib
import re
from threading import Lock

from pipeline import CONDITIONS, CLIP_NAME, CLIP_REVISION, CLIP_SHA256, assess_image

# Bound CPU/model memory and serialize initial weight verification in this service.
_classifier_lock = Lock()


def observations(description):
    text = description.lower()
    mentions = [name for name, (words, _) in CONDITIONS.items() if re.search(words, text)]
    ambiguous = bool(re.search(
        r"\b(?:no|not|never|without|possibly|maybe|might|could|cannot|unsure|unknown|unconfirmed|"
        r"yesterday|previously|last night|earlier)\b|\b(?:ca|could)n[’']t\b", text))
    return mentions, ambiguous


def image_findings(photo):
    result = {"position": photo.position, "sha256": photo.sha256}
    if photo.jpeg is None:
        return {**result, "status": "no_image"}
    try:
        actual = hashlib.sha256(base64.b64decode(photo.jpeg, validate=True)).hexdigest()
    except ValueError:
        actual = None
    if actual is None or actual != photo.sha256:
        return {**result, "status": "unreadable", "reason": "Integrity mismatch"}
    with _classifier_lock:
        findings = assess_image(photo.jpeg)
    findings.pop("hash", None)  # Exact source-byte duplicates are checked by the custody worker.
    return {**result, **findings}


def image_provenance(images):
    used = any(image["status"] == "classified" for image in images)
    return {"name": CLIP_NAME, "version": CLIP_REVISION, "sha256": CLIP_SHA256 if used else None,
            "prompts": "ground-conditions-v1"}


def compare(mentions, ambiguous, images):
    if not images or all(x["status"] != "classified" for x in images):
        return "IMAGE_UNAVAILABLE", "No image classification was available."
    if any(x["status"] != "classified" for x in images) or ambiguous:
        return "MANUAL_REVIEW_REQUIRED", "Incomplete image coverage or qualified text requires interpretation."
    if not mentions or any(x["quality"] == "poor" or x["condition"] == "unclear" for x in images):
        return "INSUFFICIENT_EVIDENCE", "The text, image quality or visual ranking is insufficient."
    visual = {x["condition"] for x in images}
    claimed = set(mentions)
    if visual == claimed:
        return "CONSISTENT", "The text mentions and top visual categories agree across the submitted set."
    # A photo of a flooded road need not show the rainfall (and vice versa).
    # The linked observations carry only conditions with an exact visual match.
    if visual < claimed <= {"heavy_rain", "waterlogging_flooding"}:
        return "PARTIALLY_CORROBORATED", "Photos support the matching weather condition only. Review the remaining claim."
    if visual.isdisjoint(claimed) and "none_visible" not in visual and not (
            visual & {"heavy_rain", "waterlogging_flooding", "drainage_overflow"} and
            claimed & {"heavy_rain", "waterlogging_flooding", "drainage_overflow"}):
        return "INCONSISTENT", "The top visual categories differ from the described conditions. They may coexist."
    return "MANUAL_REVIEW_REQUIRED", "Partial, related or inconclusive visual findings require human interpretation."

"""Contract tests use synthetic bytes and explicit comparison inputs, without training."""
import base64
import hashlib
import os
import secrets
import unittest

from pydantic import ValidationError

os.environ.setdefault("RESQ_AI_SHARED_KEY", secrets.token_hex(32))
from faculty_api import GroundFeatures, ground_assessment
from multimodal import compare, observations


class MultimodalTest(unittest.TestCase):
    def test_corrupt_missing_and_integrity_failure(self):
        data = b"synthetic non-image"
        digest = hashlib.sha256(data).hexdigest()
        encoded = base64.b64encode(data).decode()
        result = ground_assessment(GroundFeatures(description="synthetic flooding report", photos=[
            {"position": 1, "sha256": digest, "jpeg": encoded},
            {"position": 2, "sha256": None, "jpeg": None},
            {"position": 3, "sha256": "0"*64, "jpeg": encoded}]))
        self.assertEqual([x["status"] for x in result["images"]], ["unreadable", "no_image", "unreadable"])
        self.assertEqual(result["consistency"], "IMAGE_UNAVAILABLE")
        self.assertTrue(result["needsHumanReview"])
        self.assertEqual(result["imageModel"]["sha256"], None)

    def test_unsupported_and_qualified_text(self):
        mentions, qualified = observations("Telephone service is unavailable.")
        image = {"status": "classified", "quality": "acceptable", "condition": "fire"}
        self.assertEqual(compare(mentions, qualified, [image])[0], "INSUFFICIENT_EVIDENCE")
        mentions, qualified = observations("There is no fire here.")
        self.assertEqual(compare(mentions, qualified, [image])[0], "MANUAL_REVIEW_REQUIRED")

    def test_partial_and_related_evidence(self):
        image = {"status": "classified", "quality": "acceptable", "condition": "waterlogging_flooding"}
        self.assertEqual(compare(["heavy_rain"], False, [image])[0], "MANUAL_REVIEW_REQUIRED")
        self.assertEqual(compare(["waterlogging_flooding"], False, [image, {"status":"no_image"}])[0],
                         "MANUAL_REVIEW_REQUIRED")

    def test_reject_sixth_photo(self):
        with self.assertRaises(ValidationError):
            GroundFeatures(description="Synthetic report", photos=[
                {"position":1, "sha256":None, "jpeg":None}]*6)

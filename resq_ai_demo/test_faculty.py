"""Exercise the saved faculty models using synthetic input, without retraining."""
import os
import secrets
import unittest

from pydantic import ValidationError

# The adapter requires a service key even in a direct function test.
os.environ.setdefault("RESQ_AI_SHARED_KEY", secrets.token_hex(32))
from faculty_api import PriorityFeatures, TextFeatures, health, priority, validation


class FacultyModelsTest(unittest.TestCase):
    def test_legacy_area_risk_abstains_without_reviewed_area_evidence(self):
        from pipeline import RiskIn, risk
        for weather in [None, {"rain_mm": 12, "wind_kmh": 68, "temp_c": 25}]:
            result = risk(RiskIn(latitude=0, longitude=0, demoWeather=weather,
                                 reports=[{"label": "likely_genuine"}], sosPriorities=["CRITICAL"]))
            self.assertEqual(result["risk"], "UNAVAILABLE")
            self.assertIsNone(result["score"])
            self.assertFalse(result["operational"])

    def test_model_provenance(self):
        status = health()
        self.assertEqual(status["trainingData"], "SIMULATED")
        self.assertEqual(len(status["models"]), 2)
        for artifact in status["models"]:
            self.assertRegex(artifact["sha256"], r"^[a-f0-9]{64}$")

    def test_text_assessment(self):
        result = validation(TextFeatures(description="water entering houses near the market"))
        self.assertEqual(result["label"], "likely_genuine")
        self.assertTrue(0 <= result["score"] <= 1)

    def test_incident_priority(self):
        result = priority(PriorityFeatures(category="FLOOD", severity=4, people=12, competing=1))
        self.assertEqual(result["label"], "CRITICAL")
        self.assertEqual(result["trainingData"], "SIMULATED")

    def test_invalid_input(self):
        with self.assertRaises(ValidationError):
            PriorityFeatures(category="FLOOD", severity=5, people=12, competing=1)

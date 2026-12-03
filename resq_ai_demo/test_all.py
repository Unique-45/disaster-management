"""Synthetic component regression tests. Run with python3 -B -m unittest test_all."""
import base64
import hashlib
import os
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from app import MatchIn, match
from ground_evidence import compare, observations
from weather_sources import ProviderCache, preview
from pipeline import (GroundIn, RouteIn, SosPreviewIn, TriageIn, WeatherIntelIn, ground, route_rl,
                      sos_model_preview, triage, weather_intel)

with patch.dict(os.environ, {"RESQ_AI_SHARED_KEY": "test-only-local-demo-key-00000000"}):
    from private_api import GroundFeatures, ground_assessment, health

NOW = datetime(2026, 12, 2, 10, tzinfo=timezone.utc)
REPORT = {"id": "1", "category": "FLOOD", "createdAt": NOW,
          "description": "heavy rain and road is flooded near the market please send help"}
POINT = {"latitude": 28.6, "longitude": 77.2}


class ModelsTest(unittest.TestCase):
    def test_verification_outcomes_and_duplicate(self):
        def assess(description, recent=()):
            return ground(GroundIn(report={**REPORT, **POINT, "description": description},
                                   recent=list(recent)))

        self.assertEqual(assess(REPORT["description"])["classification"], "CORRECT")
        self.assertEqual(assess("just testing the app lol")["classification"], "FAKE")
        self.assertEqual(assess("")["classification"], "UNCERTAIN")
        result = assess(REPORT["description"], [{**REPORT, **POINT, "id": "earlier"}])
        self.assertTrue(result["possibleDuplicate"])
        self.assertTrue(result["needsHumanReview"])

    def test_qualified_text_requires_review_despite_matching_photo(self):
        image = {"status": "classified", "quality": "acceptable", "condition": "fire"}
        for text in ("Could be smoke here", "Smoke sighting is unconfirmed", "I can't confirm the smoke"):
            with self.subTest(text=text):
                mentions, ambiguous = observations(text)
                self.assertEqual(compare(mentions, ambiguous, [image])[0], "MANUAL_REVIEW_REQUIRED")
        mentions, ambiguous = observations("Smoke appears at the crossing")
        self.assertEqual(compare(mentions, ambiguous, [image])[0], "CONSISTENT")

    def test_partial_weather_corroboration_requires_exact_overlap_and_usable_photos(self):
        def image(condition):
            return {"status": "classified", "quality": "acceptable", "condition": condition}
        rain = "heavy_rain"
        flood = "waterlogging_flooding"
        for condition in (rain, flood):
            self.assertEqual(compare([rain, flood], False, [image(condition)])[0], "PARTIALLY_CORROBORATED")
        for claims, qualified, photos in [
            ([rain], False, [image("drainage_overflow")]),
            ([rain, flood, "fire"], False, [image(flood)]),
            ([rain, flood], True, [image(flood)]),
            ([rain, flood], False, [image(flood), image("fire")]),
            ([rain, flood], False, [image(flood), image("unclear")]),
        ]:
            self.assertNotIn(compare(claims, qualified, photos)[0], ("CONSISTENT", "PARTIALLY_CORROBORATED"))

    def test_private_adapter_preserves_photo_slots_and_digest_validation(self):
        jpeg = base64.b64encode(b"demo derivative").decode()
        digest = hashlib.sha256(b"demo derivative").hexdigest()
        photos = [{"position": i, "sha256": digest, "jpeg": jpeg} for i in range(1, 6)]
        photos[2]["sha256"] = "0" * 64
        with patch("ground_evidence.assess_image", return_value={
                "status": "classified", "condition": "heavy_rain", "quality": "acceptable", "score": 0.8
        }) as classifier:
            result = ground_assessment(GroundFeatures(description="Heavy rain", photos=photos))
        self.assertEqual(classifier.call_count, 4)
        self.assertEqual([photo["position"] for photo in result["images"]], [1, 2, 3, 4, 5])
        self.assertEqual(result["images"][2]["reason"], "Integrity mismatch")
        self.assertEqual(result["consistency"], "MANUAL_REVIEW_REQUIRED")
        self.assertEqual(result["schemaVersion"], "ground-model-1/v1")
        self.assertEqual(len(health()["models"]), 2)

    def test_weather_rejects_unaccepted_duplicate_stale_and_mixed_kind_inputs(self):
        source = {"kind": "forecast", "validAt": NOW, "rain_mm": 8, "wind_kmh": 20, "temp_c": 26}
        report = {**POINT, "observedAt": NOW, "label": "likely_genuine",
                  "reviewedAccepted": True, "groundData": ["heavy_rain"]}
        result = weather_intel(WeatherIntelIn(**POINT, asOf=NOW, kind="forecast", sources=[
            {**source, "name": "A"}, {**source, "name": "a"}, {**source, "name": "B", "rain_mm": 12},
            {**source, "name": "stale", "validAt": NOW - timedelta(hours=4)},
            {**source, "name": "measured", "kind": "measured"}
        ], reports=[
            {**report, "reportId": "1"}, {**report, "reportId": "1"},
            {**report, "reportId": "2", "label": "suspicious"},
            {**report, "reportId": "3", "label": "uncertain"},
            {**report, "reportId": "4", "reviewedAccepted": False},
            {**report, "reportId": "5", "latitude": 29},
        ]))
        self.assertEqual(result["estimatedWeather"]["rain_mm"], 10)
        self.assertIn("rain_mm", result["estimatedWeather"]["conflicts"])
        self.assertEqual(len(result["sourceEvidence"]), 2)
        self.assertEqual(result["acceptedReportsUsed"], 1)
        self.assertEqual(result["dataMode"], "SIMULATED")
        self.assertEqual(result["notification"]["status"], "DRAFT_FOR_ADMIN_APPROVAL")

    def test_old_retrieval_cannot_corroborate_current_forecast(self):
        fresh = {"name": "current", "kind": "forecast", "validAt": NOW, "fetchedAt": NOW,
                 "rain_mm": 2, "wind_kmh": 12, "temp_c": 20}
        old = {**fresh, "name": "stale retrieval", "fetchedAt": NOW - timedelta(hours=2), "rain_mm": 48}
        future = {**fresh, "name": "future retrieval", "fetchedAt": NOW + timedelta(minutes=1)}
        data = weather_intel(WeatherIntelIn(**POINT, asOf=NOW, kind="forecast", sources=[old, fresh, future]))
        self.assertEqual([source.name for source in data["sourceEvidence"]], ["current"])
        self.assertEqual(data["estimatedWeather"]["evidenceStrength"], "LIMITED")
        self.assertEqual(data["estimatedWeather"]["rain_mm"], 2)

    def test_missing_weather_is_unavailable_and_never_refetches(self):
        with patch("pipeline.fetch_weather") as fetch:
            result = weather_intel(WeatherIntelIn(**POINT, asOf=NOW, kind="forecast"))
        fetch.assert_not_called()
        self.assertEqual(result["areaRisk"], "UNAVAILABLE")
        self.assertIsNone(result["estimatedWeather"])
        self.assertIsNone(result["notification"]["draft"])

    def test_provider_preview_aligns_precipitation_intervals_and_units(self):
        om = {"utc_offset_seconds": 0, "hourly_units": {
            "precipitation": "mm", "wind_speed_10m": "km/h", "temperature_2m": "°C"
        }, "hourly": {"time": ["2026-12-02T10:00", "2026-12-02T11:00"],
                      "precipitation": [100, 5], "wind_speed_10m": [18, 0], "temperature_2m": [24, 0]}}
        met = {"properties": {"meta": {"units": {
            "precipitation_amount": "mm", "wind_speed": "m/s", "air_temperature": "celsius"
        }}, "timeseries": [{"time": "2026-12-02T10:00:00Z", "data": {
            "instant": {"details": {"wind_speed": 5, "air_temperature": 26}},
            "next_1_hours": {"details": {"precipitation_amount": 7}}
        }}]}}

        def fixture(url, _):
            return om if "open-meteo.com" in url else met

        with patch("weather_sources.read_json", side_effect=fixture):
            result = preview(**POINT, user_agent="Fixture", now=NOW, cache=ProviderCache())
        self.assertEqual(result["dataMode"], "PROVIDER_FORECAST_PREVIEW")
        self.assertEqual(result["estimatedWeather"]["rain_mm"], 6)
        self.assertEqual(result["estimatedWeather"]["wind_kmh"], 18)
        self.assertEqual(result["estimatedWeather"]["temp_c"], 25)
        self.assertEqual(result["unavailableProviders"], [])
        self.assertEqual(result["notification"]["status"], "PREVIEW_ONLY")
        self.assertIsNone(result["notification"]["draft"])

    def test_provider_preview_missing_precipitation_yields_unavailable(self):
        with patch("weather_sources.read_json", return_value={}):
            result = preview(**POINT, user_agent="Fixture", now=NOW, cache=ProviderCache())
        self.assertEqual(result["areaRisk"], "UNAVAILABLE")
        self.assertEqual(result["unavailableProviders"], ["Open-Meteo", "MET Norway"])

    def test_provider_timeout_reuses_only_same_hour_cache_and_backs_off(self):
        cache = ProviderCache()

        def fixture(_lat, _lon, hour, fetched_at, _agent):
            from pipeline import Source
            return Source(name="Open-Meteo", validAt=hour, fetchedAt=fetched_at,
                          kind="forecast", rain_mm=2, wind_kmh=10, temp_c=27)

        with patch("weather_sources.open_meteo", side_effect=fixture), patch(
                "weather_sources.met_norway", side_effect=TimeoutError):
            initial = preview(**POINT, user_agent="Fixture", now=NOW, cache=cache)
        self.assertEqual([p["status"] for p in initial["providerStates"]], ["FETCHED", "UNAVAILABLE"])
        with patch("weather_sources.open_meteo", side_effect=TimeoutError) as first, patch(
                "weather_sources.met_norway", side_effect=TimeoutError):
            later = NOW + timedelta(minutes=6)
            fallback = preview(**POINT, user_agent="Fixture", now=later, cache=cache)
            preview(**POINT, user_agent="Fixture", now=later + timedelta(seconds=5), cache=cache)
            self.assertEqual(first.call_count, 1)
            stale = preview(**POINT, user_agent="Fixture", now=NOW + timedelta(hours=1), cache=cache)
        self.assertEqual(fallback["providerStates"][0]["status"], "CACHED")
        self.assertEqual(fallback["sourceEvidence"][0].fetchedAt, NOW)
        self.assertIsNone(stale["estimatedWeather"])

    def test_sos_and_matching_demo(self):
        result = triage(TriageIn(category="FIRE", details="people trapped"))
        self.assertEqual(result["priority"], "CRITICAL")
        self.assertEqual(result["dataMode"], "SIMULATED")
        result = match(MatchIn(category="FIRE", severity=4, people=8, teams=[
            {"id": "closed", "name": "Unavailable", "specialization": "FIRE", "available": False, "capacity": 8},
            {"id": "full", "name": "Full", "specialization": "FIRE", "available": True, "capacity": 0},
            {"id": "available", "name": "Available", "specialization": "FIRE", "available": True, "capacity": 5},
        ]))
        self.assertEqual([team["teamId"] for team in result["teams"]], ["available"])

    def test_combined_sos_preview_keeps_initial_urgency_and_excludes_ineligible_teams(self):
        team = {**POINT, "teamId": "eligible", "jurisdiction": "local", "specializations": ["FIRE"],
                "available": True, "remainingCapacity": 2, "asOf": NOW, "feasibleRouteSeconds": 120}
        result = sos_model_preview(SosPreviewIn(**POINT, category="FIRE", incidentId="fixture-sos",
            initialPriority="CRITICAL", jurisdiction="local", asOf=NOW, incidentTime=NOW, teams=[
                team, {**team, "teamId": "other", "jurisdiction": "other"},
                {**team, "teamId": "stale", "asOf": NOW - timedelta(hours=1)},
                {**team, "teamId": "missing-route", "feasibleRouteSeconds": None},
                {**team, "teamId": "wrong-skill", "specializations": ["MEDICAL"]},
                {**team, "teamId": "duplicate"}, {**team, "teamId": "duplicate"},
            ]))
        self.assertEqual(result["priority"], "CRITICAL")
        self.assertEqual(result["initialPriority"], "CRITICAL")
        self.assertEqual([item["teamId"] for item in result["candidates"]], ["eligible"])
        self.assertTrue(result["advisoryOnly"])

    def test_rl_route_recalculates_and_respects_closures(self):
        body = RouteIn(start="station", goal="hospital", blocked=[("station", "bridge")])
        result = route_rl(body)
        self.assertEqual(result, route_rl(body))
        self.assertEqual(result["dataMode"], "SIMULATED")
        self.assertEqual(result["baselineMethod"], "a_star")
        self.assertIsNotNone(result["rlRoute"])
        for route in (result["rlRoute"], result["baseline"]):
            self.assertEqual(route["path"][0], "station")
            self.assertEqual(route["path"][-1], "hospital")
            self.assertNotEqual(route["path"][1], "bridge")
        updated = route_rl(RouteIn(start="station", goal="hospital", blocked=[
            ("station", "bridge"), ("station", "market")
        ]))
        self.assertEqual(updated["chosen"], "none")
        self.assertIsNone(updated["rlRoute"])
        invalid = route_rl(RouteIn(start="station", goal="hospital", blocked=[("station", "unknown")]))
        self.assertEqual(invalid["reason"], "unknown blocked road")

    def test_rl_failure_uses_explicit_conventional_fallback(self):
        with patch("pipeline.learn_route", return_value=None):
            result = route_rl(RouteIn(start="station", goal="hospital"))
        self.assertIsNone(result["rlRoute"])
        self.assertEqual(result["chosen"], "a_star")
        self.assertEqual(result["baselineMethod"], "a_star")


class Task21ValidationTest(unittest.TestCase):
    def test_frozen_rl_rollout_respects_new_closure_without_mutating_policy(self):
        from types import MappingProxyType
        from pipeline import fit_route_policy, rollout_route_policy, route_neighbors

        roads = [("a", "b"), ("b", "c")]
        nodes = ("a", "b", "c")
        dry = route_neighbors(nodes, roads, set())
        q = MappingProxyType(fit_route_policy(("a",), "c", dry, lambda _a, _b: 1, seed=521))
        self.assertEqual(rollout_route_policy("a", "c", dry, q), ["a", "b", "c"])
        closed = route_neighbors(nodes, roads, {frozenset(("b", "c"))})
        self.assertIsNone(rollout_route_policy("a", "c", closed, q))
        self.assertEqual(rollout_route_policy("a", "c", dry, q), ["a", "b", "c"])

    def test_field_manifest_blocks_cross_split_event_and_saved_training_text(self):
        from pathlib import Path
        from evaluate_ground_task21 import Manifest, prepare

        rows = [{"split": split, "event_group": split, "contributor_group": split, "source_group": split,
                 "description": f"Observation from {split}", "expected": "UNCERTAIN", "photos": []}
                for split in ("train", "validation", "test")]
        manifest = Manifest(dataset_id="fixture", provenance="Synthetic test", mode="SYNTHETIC", cases=rows)
        self.assertEqual(len(prepare(manifest, Path.cwd(), set())), 1)
        with self.assertRaisesRegex(ValueError, "saved text training"):
            prepare(manifest, Path.cwd(), {"observation from test"})
        manifest.cases[2].event_group = "train"
        with self.assertRaisesRegex(ValueError, "Cross-split overlap"):
            prepare(manifest, Path.cwd(), set())

    def test_field_manifest_rejects_compatibility_text_and_padded_groups(self):
        from pathlib import Path
        from evaluate_ground_task21 import Manifest, prepare

        rows = [{"split": split, "event_group": split, "contributor_group": split,
                 "source_group": split, "description": f"Observation from {split}",
                 "expected": "UNCERTAIN", "photos": []} for split in ("train", "validation", "test")]
        manifest = Manifest(dataset_id="fixture", provenance="Synthetic test", mode="SYNTHETIC", cases=rows)
        manifest.cases[2].description = "Ｏｂｓｅｒｖａｔｉｏｎ from train"
        with self.assertRaisesRegex(ValueError, "overlap.*text"):
            prepare(manifest, Path.cwd(), set())
        manifest.cases[2].description = "Independent description"
        manifest.cases[2].event_group = " TRAIN "
        with self.assertRaisesRegex(ValueError, "overlap.*event"):
            prepare(manifest, Path.cwd(), set())
        manifest.cases[2].event_group = "   "
        with self.assertRaisesRegex(ValueError, "nonblank"):
            prepare(manifest, Path.cwd(), set())

    def test_field_manifest_detects_same_photo_bytes_with_distinct_paths(self):
        from pathlib import Path
        from tempfile import TemporaryDirectory
        from evaluate_ground_task21 import Manifest, prepare

        with TemporaryDirectory() as directory:
            root = Path(directory).resolve()
            (root / "train.jpg").write_bytes(b"shared synthetic evidence")
            (root / "test.jpg").write_bytes(b"shared synthetic evidence")
            rows = [{"split": split, "event_group": split, "contributor_group": split, "source_group": split,
                     "description": f"Observation from {split}", "expected": "UNCERTAIN", "photos": (
                         [{"file": f"{split}.jpg", "expected_condition": "fire"}] if split != "validation" else []
                     )} for split in ("train", "validation", "test")]
            manifest = Manifest(dataset_id="fixture", provenance="Synthetic test", mode="SYNTHETIC", cases=rows)
            with self.assertRaisesRegex(ValueError, "Cross-split overlap.*photo"):
                prepare(manifest, root, set())


if __name__ == "__main__":
    unittest.main()

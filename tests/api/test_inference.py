"""Tests for the inference layer — these guard the contract that the FastAPI
backend (and the demo script) rely on. If you change the JSON shape returned
by classify_event(), these tests will catch the breakage."""

from __future__ import annotations

import json
from pathlib import Path

import pytest


class TestClassifyEventContract:
    """Validates the JSON contract that's the API contract for /api/classify
    and the Evidence/Investigation screens of the frontend."""

    def test_returns_required_keys(self):
        from app.inference import classify_event
        out = classify_event(
            lat=29.9, lon=73.7, frp=12.4, bright_t31=305.2, confidence_score=0.9,
            dist_to_industrial_m=210, dist_to_power_m=450, dist_to_mining_m=8000,
            dist_to_cropland_m=15000, dist_to_forest_m=20000,
            persistence_count_30d=14, hour_of_day=13, month=8, is_daynight=1,
        )
        # Backwards-compat shape
        assert "class" in out
        assert "confidence" in out
        assert "all_class_probs" in out
        assert "top_features" in out
        # Phase 1 additions
        assert "model_version" in out
        assert "inference_latency_ms" in out
        # Echoed context (frontend wants these for placing markers)
        assert out["latitude"] == 29.9
        assert out["longitude"] == 73.7

    def test_class_is_one_of_known_labels(self):
        from app.inference import classify_event, _load_model
        model = _load_model()
        valid_classes = set(model.inverse_label_map.values())
        out = classify_event(
            lat=22.5, lon=70.0, frp=20.0, bright_t31=320.0, confidence_score=0.95,
            dist_to_industrial_m=200, dist_to_power_m=300, dist_to_mining_m=5000,
            dist_to_cropland_m=20000, dist_to_forest_m=5000,
            persistence_count_30d=2, hour_of_day=14, month=11, is_daynight=1,
        )
        assert out["class"] in valid_classes

    def test_probabilities_sum_to_one(self):
        from app.inference import classify_event
        out = classify_event(
            lat=29.9, lon=73.7, frp=12.4, bright_t31=305.2, confidence_score=0.9,
            dist_to_industrial_m=210, dist_to_power_m=450, dist_to_mining_m=8000,
            dist_to_cropland_m=15000, dist_to_forest_m=20000,
            persistence_count_30d=14, hour_of_day=13, month=8, is_daynight=1,
        )
        total = sum(out["all_class_probs"].values())
        assert 0.999 <= total <= 1.001, f"Probabilities did not sum to 1: {total}"

    def test_top_features_is_list_of_dicts(self):
        from app.inference import classify_event
        out = classify_event(
            lat=29.9, lon=73.7, frp=12.4, bright_t31=305.2, confidence_score=0.9,
            dist_to_industrial_m=210, dist_to_power_m=450, dist_to_mining_m=8000,
            dist_to_cropland_m=15000, dist_to_forest_m=20000,
            persistence_count_30d=14, hour_of_day=13, month=8, is_daynight=1,
        )
        for feat in out["top_features"]:
            assert "feature" in feat
            assert "value" in feat
            assert "contribution" in feat

    def test_latency_is_positive(self):
        from app.inference import classify_event
        out = classify_event(
            lat=29.9, lon=73.7, frp=12.4, bright_t31=305.2, confidence_score=0.9,
            dist_to_industrial_m=210, dist_to_power_m=450, dist_to_mining_m=8000,
            dist_to_cropland_m=15000, dist_to_forest_m=20000,
            persistence_count_30d=14, hour_of_day=13, month=8, is_daynight=1,
        )
        assert out["inference_latency_ms"] > 0
        assert out["inference_latency_ms"] < 5000  # generous upper bound

"""Tests for ml.training.train — guarding the training pipeline so a future
config tweak doesn't silently break the model artifact contract.
"""

from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import pytest

from ml.training.train import (
    compute_sample_weights,
    load_config,
    load_dataframe,
    train,
)


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture(scope="module")
def config():
    cfg_path = Path(__file__).resolve().parents[2] / "ml" / "training" / "config.yaml"
    return load_config(cfg_path)


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

class TestComputeSampleWeights:
    def test_balanced_when_uniform(self):
        y = np.array([0, 0, 1, 1, 2, 2])
        w = compute_sample_weights(y)
        # All classes have equal count -> all weights should be 1.0
        np.testing.assert_allclose(w, np.ones_like(y, dtype=float), atol=1e-9)

    def test_inverse_proportional(self):
        y = np.array([0, 0, 0, 1, 1, 2])  # class 0 has the most
        w = compute_sample_weights(y)
        # weight(0) < weight(1) < weight(2)
        assert w[0] < w[3] < w[5]
        # and the ratios should match N / (n_classes * count)
        n, k = 6, 3
        expected_0 = n / (k * 3)
        expected_1 = n / (k * 2)
        np.testing.assert_allclose(w[0], expected_0)


class TestLoadDataframe:
    def test_csv_load_and_aliases(self, config, tmp_path):
        # Build a small fake CSV matching the format we expect
        df = pd.DataFrame({
            "latitude": [29.9, 23.0],
            "longitude": [73.7, 72.6],
            "bright_ti4": [340, 320],   # ignored
            "scan": [1, 1],
            "track": [1, 1],
            "acq_date": ["2026-07-20", "2026-07-21"],
            "acq_time": ["0801", "0741"],
            "satellite": ["N", "N"],
            "instrument": ["VIIRS", "VIIRS"],
            "confidence": ["n", "h"],
            "version": ["2.0NRT", "2.0NRT"],
            "bright_ti5": [296.0, 295.0],          # <- this should become bright_t31
            "frp": [6.0, 8.6],
            "daynight": ["D", "N"],
            "acq_datetime": pd.to_datetime(["2026-07-20 08:01:00", "2026-07-21 07:41:00"]),
            "confidence_score": [0.6, 0.9],
            "event_id": ["194_2026-07-20", "195_2026-07-21"],
            "persistence_count_30d": [0, 12],
            "dist_to_industrial_m": [20963.0, 250.0],
            "dist_to_power_m": [15083.0, 460.0],
            "dist_to_mining_m": [138713.0, 9000.0],
            "dist_to_cropland_m": [18473.0, 15000.0],
            "dist_to_forest_m": [31856.0, 20000.0],
            "label": [4, 1],
            "label_name": ["other_unclassified", "persistent_industrial"],
        })
        csv_path = tmp_path / "tiny.csv"
        df.to_csv(csv_path, index=False)

        # Patch the config path to point at our tiny CSV
        feat_cols = config["features"]["columns"]
        out = load_dataframe(csv_path, feat_cols)
        assert "bright_t31" in out.columns, "bright_ti5 must be aliased to bright_t31"
        assert "hour_of_day" in out.columns
        assert "month" in out.columns
        assert "is_daynight" in out.columns


class TestEndToEndTrain:
    def test_train_produces_artifacts(self, tmp_path):
        """Train on the real labeled CSV in a sandbox model_dir and verify
        that the four promised artifacts (model, metadata, report, importance)
        land on disk and parse as JSON / load as joblib."""
        cfg_path = Path(__file__).resolve().parents[2] / "ml" / "training" / "config.yaml"
        config = load_config(cfg_path)
        config["training_root"] = str(Path(__file__).resolve().parents[2])
        config["output"]["model_dir"] = str(tmp_path / "models")
        result = train(config)

        out_dir = tmp_path / "models"
        # joblib files (one versioned + one 'latest' alias)
        assert any(out_dir.glob("classifier_v1.*.joblib"))
        assert (out_dir / "classifier_latest.joblib").exists()

        model = joblib.load(out_dir / "classifier_latest.joblib")
        # Must have predict_proba (XGBoost does)
        assert hasattr(model, "predict_proba")

        # Metadata must be valid JSON
        meta = json.loads((out_dir / "classifier_latest_metadata.json").read_text())
        assert "feature_columns" in meta
        assert "label_map" in meta
        assert "trained_at_utc" in meta

        # Report must contain per-class metrics
        report_files = list(out_dir.glob("classifier_v1.*_report.json"))
        assert report_files
        report = json.loads(report_files[0].read_text())
        assert "per_class" in report
        assert "confusion_matrix" in report

        # Feature importance JSON
        imp_files = list(out_dir.glob("classifier_v1.*_feature_importance.json"))
        assert imp_files

        # And the in-memory result has the same shape
        assert "feature_importance" in result
        assert "metrics" in result
        assert "model_path" in result

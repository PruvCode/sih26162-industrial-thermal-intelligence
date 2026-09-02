"""Tests for ml.training.augment — guards the synthetic-data generator so a
config tweak doesn't accidentally re-introduce the imbalance we're fixing.
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from ml.training.augment import TARGET_COUNTS, augment, generate_one


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

class TestGenerateOne:
    def test_returns_all_required_columns(self):
        rng = np.random.default_rng(0)
        row = generate_one(rng, klass=0)
        expected = {
            "frp", "bright_t31", "confidence_score", "dist_to_industrial_m",
            "dist_to_power_m", "dist_to_mining_m", "dist_to_cropland_m",
            "dist_to_forest_m", "persistence_count_30d", "hour_of_day",
            "month", "is_daynight",
        }
        assert expected.issubset(row.keys())

    def test_distances_are_nonnegative(self):
        rng = np.random.default_rng(0)
        for klass in range(5):
            row = generate_one(rng, klass)
            for k, v in row.items():
                if k.startswith("dist_to_") and k.endswith("_m"):
                    assert v >= 0, f"{k} must be >= 0, got {v}"

    def test_persistence_is_nonnegative_integer(self):
        rng = np.random.default_rng(0)
        for klass in range(5):
            row = generate_one(rng, klass)
            assert isinstance(row["persistence_count_30d"], int)
            assert row["persistence_count_30d"] >= 0


class TestAugment:
    def _make_fake_real(self, n_per_class: dict[int, int]) -> pd.DataFrame:
        rows = []
        for klass, n in n_per_class.items():
            for _ in range(n):
                rows.append({
                    "latitude": 29.0, "longitude": 73.0,
                    "bright_ti4": 320.0, "scan": 0.5, "track": 0.5,
                    "acq_date": "2026-07-20", "acq_time": "0801",
                    "satellite": "N", "instrument": "VIIRS", "confidence": "n",
                    "version": "2.0NRT", "bright_ti5": 296.0, "frp": 5.0,
                    "daynight": "D",
                    "acq_datetime": pd.Timestamp("2026-07-20 08:01:00"),
                    "confidence_score": 0.7, "event_id": f"R_{klass}_1",
                    "persistence_count_30d": 0,
                    "dist_to_industrial_m": 10000.0,
                    "dist_to_power_m": 10000.0,
                    "dist_to_mining_m": 100000.0,
                    "dist_to_cropland_m": 10000.0,
                    "dist_to_forest_m": 10000.0,
                    "label": klass,
                    "label_name": ["industrial_fire", "persistent_industrial",
                                    "agricultural_burn", "wildfire",
                                    "other_unclassified"][klass],
                })
        return pd.DataFrame(rows)

    def test_augment_preserves_real_rows(self):
        real = self._make_fake_real({0: 10, 1: 10, 2: 2, 3: 3, 4: 10})
        out = augment(real)
        real_rows_in_out = out[out["source"] == "real"]
        assert len(real_rows_in_out) == len(real)

    def test_augment_reaches_target_counts(self):
        real = self._make_fake_real({0: 10, 1: 10, 2: 2, 3: 3, 4: 10})
        out = augment(real)
        counts = out.groupby(["label", "source"]).size().unstack(fill_value=0)
        for klass, target in TARGET_COUNTS.items():
            total = counts.loc[klass].sum()
            assert total >= target - 5, (
                f"class {klass}: got {total}, target {target}"
            )

    def test_synthetic_rows_are_clearly_tagged(self):
        real = self._make_fake_real({2: 2, 3: 3})  # only minorities
        out = augment(real)
        synth = out[out["source"] == "synthetic"]
        assert (synth["event_id"].str.startswith("SYNTH_")).all()

    def test_deterministic_with_same_seed(self):
        real = self._make_fake_real({0: 5, 1: 5, 2: 1, 3: 1, 4: 5})
        a = augment(real, seed=42)
        b = augment(real, seed=42)
        pd.testing.assert_frame_equal(a, b)

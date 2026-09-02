"""Tests for ml.ingestion.* — guards the real-data pipeline."""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from ml.ingestion.osm_distances import DIST_COLS, add_distances
from ml.ingestion.persistence import add_persistence
from ml.ingestion.sites_seed import load_seed_sites


# ---------------------------------------------------------------------------
# sites_seed
# ---------------------------------------------------------------------------

class TestSitesSeed:
    def test_loads_at_least_thirty_sites(self):
        sites = load_seed_sites()
        assert len(sites) >= 30, f"expected >= 30 sites, got {len(sites)}"

    def test_has_required_columns(self):
        sites = load_seed_sites()
        for c in ("name", "site_type", "geometry"):
            assert c in sites.columns

    def test_all_geometries_are_points(self):
        sites = load_seed_sites()
        assert (sites.geometry.geom_type == "Point").all()

    def test_crs_is_wgs84(self):
        sites = load_seed_sites()
        assert sites.crs.to_epsg() == 4326


# ---------------------------------------------------------------------------
# persistence
# ---------------------------------------------------------------------------

class TestPersistence:
    def _make_fake(self) -> pd.DataFrame:
        return pd.DataFrame({
            "latitude":  [29.0, 29.0001, 29.0002, 30.0, 30.0001],
            "longitude": [70.0, 70.0001, 70.0002, 75.0, 75.0001],
            "acq_datetime": pd.to_datetime([
                "2026-07-20 08:00:00",
                "2026-07-25 08:00:00",
                "2026-07-30 08:00:00",
                "2026-08-10 08:00:00",
                "2026-08-15 08:00:00",
            ]),
        })

    def test_persistence_counts_only_neighbours(self):
        df = self._make_fake()
        # window_days=60 -> adds column persistence_count_60d
        out = add_persistence(df, radius_m=2000, window_days=60)
        # Two clusters: (lat 29, events 0/1/2) and (lat 30, events 3/4)
        # Lat 29 vs Lat 30 ~ 111km apart, well outside 2km radius.
        # Within lat 29 cluster, events are within ~30m of each other -> all in 2km radius.
        # Going chronologically:
        #   Event 0 (Jul 20): looks back 60d -> no earlier events. Count=0.
        #   Event 1 (Jul 25): past 60d -> sees Event 0 (~11m, 5d back). Count=1.
        #   Event 2 (Jul 30): past 60d -> sees Events 0,1. Count=2.
        #   Event 3 (Aug 10, lat 30): far from cluster 1, no neighbours. Count=0.
        #   Event 4 (Aug 15, lat 30): sees Event 3 (~11m). Count=1.
        assert out.iloc[0]["persistence_count_60d"] == 0
        assert out.iloc[1]["persistence_count_60d"] == 1
        assert out.iloc[2]["persistence_count_60d"] == 2
        assert out.iloc[3]["persistence_count_60d"] == 0
        assert out.iloc[4]["persistence_count_60d"] == 1

    def test_window_excludes_old_events(self):
        df = self._make_fake()
        # Now with window_days=3, only events within 3 days look back
        # Event 0 (Jul 20): no earlier events. Count=0.
        # Event 1 (Jul 25): looks back 3d -> Event 0 (Jul 20) is 5 days back, EXCLUDED. Count=0.
        # Event 2 (Jul 30): looks back 3d -> Events 0 (10d back), 1 (5d back) both EXCLUDED. Count=0.
        # Event 3 (Aug 10): same logic, count=0.
        # Event 4 (Aug 15): looks back 3d -> Event 3 (5d back) is EXCLUDED. Count=0.
        out = add_persistence(df, radius_m=2000, window_days=3)
        for i in range(5):
            assert out.iloc[i]["persistence_count_3d"] == 0, (
                f"row {i} should have 0 neighbours within 3d, got {out.iloc[i]['persistence_count_3d']}"
            )

    def test_excludes_self(self):
        df = pd.DataFrame({
            "latitude": [29.0],
            "longitude": [70.0],
            "acq_datetime": pd.to_datetime(["2026-07-20 08:00:00"]),
        })
        out = add_persistence(df, radius_m=10000, window_days=30)
        assert out.iloc[0]["persistence_count_30d"] == 0


# ---------------------------------------------------------------------------
# osm_distances
# ---------------------------------------------------------------------------

@pytest.fixture
def sample_sites():
    """A 3-site fixture: refinery, coal power, mine."""
    import geopandas as gpd
    from shapely.geometry import Point
    return gpd.GeoDataFrame({
        "name": ["Refinery A", "Power Plant B", "Mine C"],
        "site_type": ["refinery", "power_plant_coal", "extractive"],
        "geometry": [Point(70.0, 22.0), Point(71.0, 22.0), Point(72.0, 22.0)],
    }, crs="EPSG:4326")


class TestDistances:
    def test_required_columns_present(self, sample_sites):
        events = pd.DataFrame({"latitude": [22.0], "longitude": [70.0]})
        out = add_distances(events, sample_sites)
        for col in DIST_COLS:
            assert col in out.columns

    def test_individual_columns_route_to_correct_site_types(self, sample_sites):
        events = pd.DataFrame({"latitude": [22.0], "longitude": [70.0]})
        out = add_distances(events, sample_sites)
        # Event at (70, 22): on top of refinery
        # dist_to_industrial_m -> nearest refinery/site: ~0m
        # dist_to_power_m -> nearest power plant at (71, 22): ~111km
        # dist_to_mining_m -> nearest mine at (72, 22): ~222km
        # dist_to_cropland_m / dist_to_forest_m -> sentinel 50km
        assert out.iloc[0]["dist_to_industrial_m"] < 5_000
        assert out.iloc[0]["dist_to_power_m"] > 100_000
        assert out.iloc[0]["dist_to_mining_m"] > 200_000
        assert out.iloc[0]["dist_to_cropland_m"] == 50_000
        assert out.iloc[0]["dist_to_forest_m"] == 50_000

    def test_far_away_sentinel_used_for_no_sites(self, sample_sites):
        empty = sample_sites.iloc[0:0]
        events = pd.DataFrame({"latitude": [22.0, 23.0], "longitude": [70.0, 71.0]})
        out = add_distances(events, empty)
        for col in DIST_COLS:
            assert (out[col] == 50_000).all()

    def test_distance_known_point(self, sample_sites):
        # Event at exactly (71.0, 22.0) -> dist_to_power_m should be ~0
        events = pd.DataFrame({"latitude": [22.0], "longitude": [71.0]})
        out = add_distances(events, sample_sites)
        assert out.iloc[0]["dist_to_power_m"] < 5_000

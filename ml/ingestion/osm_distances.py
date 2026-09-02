"""
SIH26162 — compute distance-to-nearest-asset for each FIRMS hotspot.

The Phase 2/3 model uses these columns as features:
    dist_to_industrial_m
    dist_to_power_m       (currently also counts as industrial; alias)
    dist_to_mining_m      (currently also counts as industrial; alias)
    dist_to_cropland_m    (we don't have this in our seed; uses a large placeholder)
    dist_to_forest_m      (we don't have this in our seed; uses a large placeholder)

For the SIH demo we use the parsed seed at
database/seeds/01_industrial_sites.sql. Each row has a `site_type`
that we map to one of the model's distance features. For site types not
in the training rules (cropland, forest) we return a large "far away"
sentinel that matches what `pipeline.build_feature_table()` would produce
when the OSM query found nothing — that way the model is fed values from
the same distribution as if OSM had run and produced an empty layer.

Distance
--------
We use Web Mercator math (1 deg lat ~ 111,320 m; lon scales by cos(lat)).
Good enough for industrial-scale (we care about the order of magnitude).
For sub-100m accuracy we'd hand off to PostGIS ST_Distance on GEOGRAPHY.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

# Mapping from seed site_type -> model feature column name
SITE_TYPE_TO_FEATURE = {
    "refinery":            "dist_to_industrial_m",
    "chemical":            "dist_to_industrial_m",
    "steel":               "dist_to_industrial_m",
    "extractive":          "dist_to_mining_m",
    "aluminum":            "dist_to_industrial_m",
    "industrial_area":     "dist_to_industrial_m",
    "power_plant_coal":    "dist_to_power_m",
    "high_temp_process":   "dist_to_industrial_m",
    "flare":               "dist_to_industrial_m",
}

DIST_COLS = [
    "dist_to_industrial_m",
    "dist_to_power_m",
    "dist_to_mining_m",
    "dist_to_cropland_m",
    "dist_to_forest_m",
]


def _haversine_m(lat1, lon1, lat2, lon2):
    """Vectorised haversine distance in meters between two (lat,lon) arrays.
    Using meters-as-output keeps the units identical to PostGIS GEOGRAPHY
    so the model doesn't see distribution shift when we eventually move the
    distance computation into PostGIS."""
    R = 6_371_000.0
    lat1r = np.deg2rad(lat1)
    lat2r = np.deg2rad(lat2)
    dlat = np.deg2rad(lat2 - lat1)
    dlon = np.deg2rad(lon2 - lon1)
    a = np.sin(dlat / 2) ** 2 + np.cos(lat1r) * np.cos(lat2r) * np.sin(dlon / 2) ** 2
    return 2 * R * np.arcsin(np.sqrt(a))


def add_distances(
    events: pd.DataFrame,
    sites: "gpd.GeoDataFrame",  # noqa: F821
    site_type_col: str = "site_type",
    lon_col: str = "longitude",
    lat_col: str = "latitude",
    far_away_sentinel_m: float = 50000.0,
) -> pd.DataFrame:
    """For each event, attach distance-to-nearest-site for each OSM layer.

    sites must be a GeoDataFrame with site_type_col and a geometry column.
    Distances not modelled by the seed (cropland, forest) are set to the
    far-away sentinel so downstream capping in build_feature_table keeps them
    capped rather than NaN.
    """
    events = events.copy()

    # Initialise every column to the sentinel
    for col in DIST_COLS:
        events[col] = far_away_sentinel_m

    # Pre-extract site arrays per target column
    site_cols = {}
    for _, row in sites.iterrows():
        feat_col = SITE_TYPE_TO_FEATURE.get(row[site_type_col], "dist_to_industrial_m")
        geom = row.geometry
        site_cols.setdefault(feat_col, []).append((geom.y, geom.x))

    # Compute per column
    for feat_col, points in site_cols.items():
        lats = np.array([p[0] for p in points])
        lons = np.array([p[1] for p in points])
        # distance from every event to every site -> min per event
        # Vectorised: events_arr of shape (n_events, 2)
        e_lat = events[lat_col].values
        e_lon = events[lon_col].values
        n_events = len(events)
        n_sites = len(points)
        # broadcast: shape (n_events, n_sites)
        d = _haversine_m(
            e_lat[:, None],
            e_lon[:, None],
            lats[None, :],
            lons[None, :],
        )
        events[feat_col] = d.min(axis=1)

    return events


if __name__ == "__main__":
    from ml.ingestion.sites_seed import load_seed_sites

    events = pd.read_csv("firms_north.csv")
    sites = load_seed_sites()
    print(f"events: {len(events)}, sites: {len(sites)}")

    out = add_distances(events, sites)
    print(out[["latitude", "longitude"] + DIST_COLS].head())
    print()
    print("Stats per distance column:")
    print(out[DIST_COLS].describe().round(0))

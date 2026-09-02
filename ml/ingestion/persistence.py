"""
SIH26162 — compute a per-event "persistence" feature.

For each FIRMS hotspot we count how many OTHER hotspots occurred within
`radius_m` of it during the preceding `window_days`. This is the single most
discriminating signal in the model: a single high-brightness pixel that
re-appears at the same location week after week is almost certainly a
persistent industrial source (flare / kiln / kiln stack), not a wildfire.

This is a simple in-memory KDTree over the dataset. For multi-million-row
production datasets swap for a PostGIS ST_DWithin query — same logic.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from scipy.spatial import cKDTree


def add_persistence(
    df: pd.DataFrame,
    radius_m: int = 750,
    window_days: int = 30,
    lon_col: str = "longitude",
    lat_col: str = "latitude",
    datetime_col: str = "acq_datetime",
) -> pd.DataFrame:
    """Count hotspots within radius_m in the [now - window_days, now - 1s] window.

    Adds column `persistence_count_30d` (when window_days=30) — or whatever
    window you set. Setting window_days=30 matches the production pipeline
    and the model's default feature name.
    """
    df = df.copy()

    # Web Mercator (EPSG:3857) uses meters as units - perfect for distance math.
    x = df[lon_col].values
    y = df[lat_col].values
    # crude lat-lon -> meters: 1 deg lat ~ 111,320 m; lon scales by cos(lat)
    lat_rad = np.deg2rad(y)
    x_m = x * 111_320 * np.cos(lat_rad)
    y_m = y * 111_320

    times = pd.to_datetime(df[datetime_col]).values
    coords = np.column_stack([x_m, y_m])

    tree = cKDTree(coords)
    counts = np.zeros(len(df), dtype=int)

    for i in range(len(df)):
        neighbours = tree.query_ball_point(coords[i], r=radius_m)
        # exclude self
        neighbours = [j for j in neighbours if j != i]
        if not neighbours:
            counts[i] = 0
            continue
        t0 = times[i]
        window_start = t0 - np.timedelta64(window_days, "D")
        # only count events strictly *before* this one (or at the same minute,
        # since FIRMS may report the same hotspot multiple times within a minute
        # across sensors)
        nb_times = times[neighbours]
        in_window = (nb_times >= window_start) & (nb_times <= t0)
        counts[i] = int(in_window.sum())

    df[f"persistence_count_{window_days}d"] = counts
    return df


if __name__ == "__main__":
    df = pd.read_csv("firms_north.csv", parse_dates=["acq_datetime"])
    print(f"Loaded {len(df)} hotspots")
    out = add_persistence(df)
    print(f"persistence_count_30d distribution:")
    print(out["persistence_count_30d"].value_counts().sort_index().head(15))
    print()
    print("Top 5 most 'persistent' events:")
    print(
        out.nlargest(5, "persistence_count_30d")[
            ["acq_datetime", "latitude", "longitude", "persistence_count_30d", "frp"]
        ]
    )

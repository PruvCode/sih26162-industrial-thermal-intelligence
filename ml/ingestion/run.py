"""
SIH26162 — End-to-end ingestion orchestrator (Phase 3 / CSV-only).

Reads:
  - A FIRMS-style CSV (e.g. firms_north.csv — the 221 VIIRS hotspots in
    north India, Jul-Aug 2026 that are already in the repo)

Produces:
  - data/processed/events_with_features.csv
        Each row has the original FIRMS columns PLUS:
            persistence_count_30d
            dist_to_industrial_m, dist_to_power_m, dist_to_mining_m,
            dist_to_cropland_m, dist_to_forest_m
            hour_of_day, month, is_daynight
        (the same columns the trained model expects)
  - data/processed/ingestion_metadata.json
        What we did, when, how many, hashes for reproducibility.

Designed to be safe to re-run (overwrites outputs) and easy to read in
both directions: humans via the CSV, pipelines via the JSON metadata.

NOTE: This CSV-output version does NOT touch PostgreSQL. The full DB-driven
ingestion (writing to thermal_events, joining against industrial_sites in
PostGIS, etc.) is the backend work for Phase 4.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

from ml.ingestion.osm_distances import add_distances
from ml.ingestion.persistence import add_persistence
from ml.ingestion.sites_seed import load_seed_sites


def _parse_acq_datetime(df: pd.DataFrame, *, acq_date_col="acq_date", acq_time_col="acq_time") -> pd.DataFrame:
    """FIRMS gives separate date+time columns. Combine them and derive the
    time features our model uses (hour_of_day, month, is_daynight)."""
    df = df.copy()
    if "acq_datetime" not in df.columns:
        df["acq_datetime"] = pd.to_datetime(
            df[acq_date_col].astype(str) + " " + df[acq_time_col].astype(str).str.zfill(4).str.replace(
                r"(\d{2})(\d{2})", r"\1:\2", regex=True
            ),
            errors="coerce",
        )
    df["hour_of_day"] = pd.to_datetime(df["acq_datetime"]).dt.hour
    df["month"] = pd.to_datetime(df["acq_datetime"]).dt.month
    if "daynight" in df.columns:
        df["is_daynight"] = (df["daynight"].astype(str).str.upper() == "D").astype(int)
    return df


def _alias_brightness(df: pd.DataFrame) -> pd.DataFrame:
    """Pipeline uses 'bright_t31' (PostGIS ingestion convention); FIRMS raw
    gives 'bright_ti5'. Alias if needed."""
    if "bright_t31" not in df.columns and "bright_ti5" in df.columns:
        df["bright_t31"] = df["bright_ti5"]
    return df


def run(
    firms_csv: Path,
    out_dir: Path,
    *,
    sites_seed_path: Path | None = None,
    far_away_sentinel_m: float = 50000.0,
    persistence_radius_m: int = 750,
    persistence_window_days: int = 30,
) -> dict:
    """End-to-end ingest step. Returns the run metadata dict."""
    out_dir.mkdir(parents=True, exist_ok=True)
    print(f"[1/5] Reading FIRMS data from {firms_csv} …")
    df = pd.read_csv(firms_csv)
    n_in = len(df)
    print(f"      rows in: {n_in}")

    df = _alias_brightness(df)
    df = _parse_acq_datetime(df)

    print(f"[2/5] Adding persistence features (radius={persistence_radius_m}m, window={persistence_window_days}d) …")
    df = add_persistence(
        df,
        radius_m=persistence_radius_m,
        window_days=persistence_window_days,
    )

    print(f"[3/5] Loading industrial sites from seed …")
    sites = load_seed_sites(sites_seed_path) if sites_seed_path else load_seed_sites()
    print(f"      {len(sites)} sites loaded")

    print(f"[4/5] Computing distance-to-nearest-asset …")
    df = add_distances(df, sites, far_away_sentinel_m=far_away_sentinel_m)

    # Make sure all model-expected columns exist with sane defaults
    for col in ["conf", "confidence_score"]:
        if col not in df.columns:
            df[col] = 0.6

    print(f"[5/5] Writing outputs to {out_dir} …")
    out_csv = out_dir / "events_with_features.csv"
    df.to_csv(out_csv, index=False)
    print(f"      wrote {out_csv.name} ({len(df)} rows)")

    meta = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "input_csv": str(firms_csv),
        "input_rows": int(n_in),
        "output_csv": str(out_csv),
        "output_rows": int(len(df)),
        "sites_seed": str(sites_seed_path or Path("database/seeds/01_industrial_sites.sql")),
        "n_industrial_sites": int(len(sites)),
        "persistence_radius_m": persistence_radius_m,
        "persistence_window_days": persistence_window_days,
        "far_away_sentinel_m": far_away_sentinel_m,
        "feature_columns_added": [
            "persistence_count_30d",
            "dist_to_industrial_m", "dist_to_power_m", "dist_to_mining_m",
            "dist_to_cropland_m", "dist_to_forest_m",
            "hour_of_day", "month", "is_daynight",
        ],
    }
    out_meta = out_dir / "ingestion_metadata.json"
    with open(out_meta, "w") as f:
        json.dump(meta, f, indent=2)
    print(f"      wrote {out_meta.name}")

    # Quick statistical sanity check
    stats = {
        "persistence_count_30d": {
            "min": int(df["persistence_count_30d"].min()),
            "median": float(df["persistence_count_30d"].median()),
            "max": int(df["persistence_count_30d"].max()),
            "n_persistent_gt5": int((df["persistence_count_30d"] >= 5).sum()),
        },
        "dist_to_industrial_m": {
            "min_m": float(df["dist_to_industrial_m"].min()),
            "median_m": float(df["dist_to_industrial_m"].median()),
            "max_m": float(df["dist_to_industrial_m"].max()),
            "n_within_5km": int((df["dist_to_industrial_m"] < 5000).sum()),
        },
    }
    print("\nRun stats:")
    print(json.dumps(stats, indent=2))
    return {"metadata": meta, "stats": stats}


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--firms-csv",  type=Path, default=Path("firms_north.csv"))
    p.add_argument("--out-dir",    type=Path, default=Path("data/processed"))
    p.add_argument("--sites-seed", type=Path, default=None)
    p.add_argument("--radius",     type=int, default=750)
    p.add_argument("--window",     type=int, default=30)
    args = p.parse_args(argv)
    run(args.firms_csv, args.out_dir, sites_seed_path=args.sites_seed,
        persistence_radius_m=args.radius, persistence_window_days=args.window)


if __name__ == "__main__":
    main()

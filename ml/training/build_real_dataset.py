"""
SIH26162 — Build the final training CSV: real enriched data + synthetic
augmentations for minority classes.

Pipeline
--------
1. Start with ml/training/firms_north_labeled_v2.csv (the 221 hotspots with
   hand-curated labels)
2. Replace each row's synthetic distance features with values computed from
   the actual companies seeded under database/seeds/01_industrial_sites.sql.
   (They're synthetic sites but they're real lat/lons — so the model gets
   distances to actual Indian industrial locations.)
3. Run ml/training/augment.py to add ~150 synthetic rows for minority classes
   (wildfire, agricultural_burn).

Output
------
ml/training/real_plus_aug.csv — used as the training data by `make ml-train`.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import pandas as pd

from ml.ingestion.osm_distances import add_distances
from ml.ingestion.persistence import add_persistence
from ml.ingestion.sites_seed import load_seed_sites

from ml.training.augment import augment as augment_synth


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument(
        "--labeled-csv",
        type=Path,
        default=Path("firms_north_labeled_v2.csv"),
        help="Hand-curated labels for the firms_north.csv hotspots",
    )
    p.add_argument(
        "--out",
        type=Path,
        default=Path("ml/training/real_plus_aug.csv"),
    )
    args = p.parse_args(argv)

    print(f"[1/4] Reading labeled hotspots from {args.labeled_csv} …")
    df = pd.read_csv(args.labeled_csv, parse_dates=["acq_datetime"])
    print(f"      rows: {len(df)}")
    print(f"      class distribution: {df['label_name'].value_counts().to_dict()}")

    print(f"[2/4] Computing real distance features from site seed …")
    sites = load_seed_sites()
    print(f"      {len(sites)} sites loaded")
    df = add_distances(df, sites)

    print(f"[3/4] Computing persistence features …")
    df = add_persistence(df, radius_m=750, window_days=30)

    print(f"[4/4] Augmenting minority classes …")
    out = augment_synth(df)
    print(f"      rows: {len(out)}  (real: {(out['source']=='real').sum()}, synth: {(out['source']=='synthetic').sum()})")
    print(f"      class distribution: {out['label_name'].value_counts().to_dict()}")

    args.out.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(args.out, index=False)
    print(f"Wrote {args.out}")


if __name__ == "__main__":
    main()

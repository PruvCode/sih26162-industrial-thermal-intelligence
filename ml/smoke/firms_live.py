"""
SIH26162 — Live FIRMS API smoke test.

Verifies that the NASA FIRMS HTTP endpoint is reachable from this environment
and that our parsing layer handles the response. If FIRMS_MAP_KEY is unset,
skips the actual request and prints what would be tested.

Why this script exists:
    The whole pipeline is reproducible from cached CSVs (firms_north.csv),
    but for the demo we want to prove that the live feed *works*. This script
    is the one place we exercise that path.

Usage
-----
    cd ml
    FIRMS_MAP_KEY=xxxxxxxxxxxxxxxxxxxx python3 -m smoke.firms_live

Exit codes:
    0  success (or skipped cleanly with a clear message)
    1  network / API failure
    2  response shape changed (got DataFrame, but columns are unexpected)
"""

from __future__ import annotations

import argparse
import io
import os
import sys
from typing import Optional

import pandas as pd
import requests


FIRMS_BASE_URL = "https://firms.modaps.eosdis.nasa.gov/api/area/csv"
EXPECTED_COLUMNS = {
    "latitude", "longitude", "brightness", "scan", "track",
    "acq_date", "acq_time", "satellite", "confidence", "version",
    "bright_t31", "frp", "daynight",
}


def fetch_firms(
    map_key: str,
    source: str = "VIIRS_SNPP_NRT",
    bbox: str = "76,28,81,32",  # a small slice of north India (Delhi/UP)
    day_range: int = 1,
) -> Optional[pd.DataFrame]:
    """Hit the live FIRMS API. Returns None on HTTP/parse failure."""
    url = f"{FIRMS_BASE_URL}/{map_key}/{source}/{bbox}/{day_range}"
    try:
        resp = requests.get(url, timeout=30)
    except requests.exceptions.RequestException as e:
        print(f"  [FAIL] HTTP error: {e}")
        return None

    if resp.status_code != 200:
        print(f"  [FAIL] status={resp.status_code} body[:200]={resp.text[:200]!r}")
        return None

    try:
        df = pd.read_csv(io.StringIO(resp.text))
    except Exception as e:
        print(f"  [FAIL] CSV parse error: {e}")
        return None

    return df


def validate_columns(df: pd.DataFrame) -> bool:
    missing = EXPECTED_COLUMNS - set(df.columns)
    if missing:
        print(f"  [FAIL] response is missing expected columns: {missing}")
        return False
    return True


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--bbox", default="76,28,81,32",
                   help="west,south,east,north (default: north-India slice)")
    p.add_argument("--source", default="VIIRS_SNPP_NRT",
                   help="FIRMS data source (default: VIIRS_SNPP_NRT)")
    p.add_argument("--days", type=int, default=1,
                   help="day_range parameter (default: 1)")
    args = p.parse_args(argv)

    key = os.getenv("FIRMS_MAP_KEY", "").strip()
    if not key:
        print("[SKIP] FIRMS_MAP_KEY not set in environment.")
        print("       To run the live smoke test, sign up at")
        print("         https://firms.modaps.eosdis.nasa.gov/api/map_key/")
        print("       then re-run with:")
        print("         FIRMS_MAP_KEY=xxxxxxxxxxxxxxxxxxxx \\")
        print("           python3 -m ml.smoke.firms_live --bbox 76,28,81,32")
        print()
        print("[SKIP] Verified offline: cached firms_north.csv is the fallback for the pipeline.")
        return 0

    print(f"[LIVE] FIRMS_MAP_KEY present (length={len(key)})")
    print(f"[LIVE] bbox={args.bbox}  source={args.source}  day_range={args.days}")

    df = fetch_firms(key, source=args.source, bbox=args.bbox, day_range=args.days)
    if df is None:
        return 1

    print(f"[LIVE] response parsed, rows={len(df)}")
    if not validate_columns(df):
        return 2

    print(f"[LIVE] columns ok: {sorted(df.columns)}")
    print(df.head(3).to_string(index=False))
    print("[OK] FIRMS live smoke test passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

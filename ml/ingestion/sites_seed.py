"""
SIH26162 — load the demo industrial-sites seed as a GeoDataFrame.

Parses the multi-row INSERT statements in
database/seeds/01_industrial_sites.sql into a uniform point GeoDataFrame so
the rest of the ingestion pipeline can compute "distance to nearest
industrial site" without hitting Overpass.

Strategy
--------
We don't try to parse the whole SQL. Instead we run three regex sweeps over
the file text:
- one for SITE_TYPE / NAME / OSM_ID triplets (the first three VALUES fields)
- one for ST_GeogFromText('SRID=4326;POINT(lon lat)') flares
- one for ST_GeogFromText('SRID=4326;POLYGON(...)) sites

and join them by ordinal position.

This is a small one-off file so the regexes are kept simple.
"""

from __future__ import annotations

import re
from pathlib import Path

import geopandas as gpd
import pandas as pd
from shapely.geometry import Point

DEFAULT_SEED = (
    Path(__file__).resolve().parents[2] / "database" / "seeds" / "01_industrial_sites.sql"
)


def _site_centroid(polygon_text: str) -> tuple[float, float]:
    """Average all (lon, lat) coordinate pairs in a POLYGON((...)) string."""
    nums = re.findall(r"[\d\.]+", polygon_text)
    coords = [(float(nums[i]), float(nums[i + 1])) for i in range(0, len(nums), 2)]
    cx = sum(c[0] for c in coords) / len(coords)
    cy = sum(c[1] for c in coords) / len(coords)
    return cx, cy


def load_seed_sites(path: Path | str = DEFAULT_SEED) -> gpd.GeoDataFrame:
    """Parse the SQL seed and return a GeoDataFrame of industrial sites.

    Each row has columns: name, site_type, geometry (POINT in WGS84).
    """
    text = Path(path).read_text()

    # Strip SQL comments (-- to EOL)
    text = re.sub(r"--[^\n]*", "", text)
    # Strip the TRUNCATE statement (doesn't have an INSERT INTO industrial_sites row)
    text = re.sub(r"TRUNCATE[^;]*;", "", text, flags=re.IGNORECASE)

    # Per row: capture (industrial_type, name, osm_id) from the VALUES triplet.
    # The file uses single-quoted strings.
    row_re = re.compile(
        r"""
        \(\s*                       # opening paren of VALUES row
        '(?P<name>[^']+)',\s*       # site name
        '(?P<type>[^']+)',\s*       # industrial_type (e.g. 'refinery')
        '[^']+'                     # osm_id (we don't need it for distances)
        """,
        re.VERBOSE,
    )

    # Catch the GEOMETRY for each row (regardless of being polygon or point).
    # We grab the inside of the SRID=4326;... expression.
    geom_re = re.compile(r"ST_GeogFromText\('SRID=4326;(?P<geom>[^']+)'\)")

    name_type_iter = row_re.finditer(text)
    geom_iter = geom_re.finditer(text)

    rows: list[dict] = []
    for row_match, geom_match in zip(name_type_iter, geom_iter):
        name = row_match.group("name")
        site_type = row_match.group("type")
        geom_text = geom_match.group("geom")

        if geom_text.startswith("POINT"):
            lon, lat = re.search(r"POINT\(([\d\.]+) ([\d\.]+)\)", geom_text).groups()
        else:
            # POLYGON(...) - take centroid
            lon, lat = _site_centroid(geom_text)
        rows.append(
            {
                "name": name,
                "site_type": site_type,
                "geometry": Point(float(lon), float(lat)),
            }
        )

    if not rows:
        raise RuntimeError(f"No industrial sites parsed from {path}")

    gdf = gpd.GeoDataFrame(rows, geometry="geometry", crs="EPSG:4326")
    return gdf


if __name__ == "__main__":
    gdf = load_seed_sites()
    print(f"Loaded {len(gdf)} industrial sites")
    print(f"Site types: {gdf['site_type'].value_counts().to_dict()}")
    print(gdf[["name", "site_type", "geometry"]].head())

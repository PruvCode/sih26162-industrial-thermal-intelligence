"""
SIH26162 - Industrial Thermal Intelligence
ML Pipeline: FIRMS ingestion -> OSM context -> weak labeling -> features -> model -> explainability

DEPRECATED (kept for backwards-compatibility with old notebooks).
The live code paths now live under `ml/`:

  - FIRMS CSV ingestion + OSM distance + persistence features:
        ml/ingestion/run.py
        ml/ingestion/osm_distances.py
        ml/ingestion/persistence.py
        ml/ingestion/sites_seed.py
  - Synthetic minority-class augmentation:
        ml/training/augment.py
  - Real + augmented dataset assembly:
        ml/training/build_real_dataset.py
  - Model training (XGBoost + isotonic calibration + SHAP):
        ml/training/train.py
  - Human-readable evaluation report:
        ml/training/report.py

See ml/README.md (or `make help`) for the end-to-end workflow.

Run stages independently or end-to-end. See README.md for setup.
"""

import io
import os
import json
import time
import requests
import numpy as np
import pandas as pd
import geopandas as gpd
from shapely.geometry import Point
from datetime import datetime, timedelta
from dotenv import load_dotenv

load_dotenv()  # reads .env in the project root, populates os.environ
FIRMS_MAP_KEY = os.getenv("FIRMS_MAP_KEY")  # use this instead of hardcoding your key

pd.set_option("display.max_columns", None)

# ---------------------------------------------------------------------------
# STAGE 1: FIRMS INGESTION
# ---------------------------------------------------------------------------

FIRMS_BASE_URL = "https://firms.modaps.eosdis.nasa.gov/api/area/csv"

def fetch_firms_data(map_key: str, source: str, bbox: str, day_range: int = 30, date: str = None) -> pd.DataFrame:
    """
    Fetch FIRMS hotspot data.

    map_key   : your FIRMS API key (https://firms.modaps.eosdis.nasa.gov/api/map_key/)
    source    : e.g. 'VIIRS_SNPP_NRT', 'VIIRS_NOAA20_NRT', 'MODIS_NRT'
                VIIRS is preferred: 375m resolution vs MODIS's 1km, better for
                distinguishing small industrial sources from large wildfires.
    bbox      : 'west,south,east,north' e.g. '68,6,97,37' for India
    day_range : number of days of data to pull (max 10 per FIRMS API call for NRT;
                loop over date windows for longer history)
    date      : start date 'YYYY-MM-DD', defaults to today

    Returns a DataFrame with columns:
    latitude, longitude, brightness, scan, track, acq_date, acq_time,
    satellite, confidence, version, bright_t31, frp, daynight
    """
    url = f"{FIRMS_BASE_URL}/{map_key}/{source}/{bbox}/{day_range}"
    if date:
        url += f"/{date}"

    resp = requests.get(url, timeout=60)
    resp.raise_for_status()
    df = pd.read_csv(io.StringIO(resp.text))
    return df


def fetch_firms_data_multi_window(map_key: str, source: str, bbox: str,
                                   total_days: int = 60, window: int = 10) -> pd.DataFrame:
    """
    FIRMS NRT API caps day_range per call. This loops backwards in `window`-day
    chunks to build a longer history, which you need for persistence detection.
    """
    frames = []
    end_date = datetime.utcnow().date()
    days_pulled = 0
    while days_pulled < total_days:
        chunk = min(window, total_days - days_pulled)
        date_str = (end_date - timedelta(days=days_pulled)).isoformat()
        try:
            df = fetch_firms_data(map_key, source, bbox, day_range=chunk, date=date_str)
            frames.append(df)
        except Exception as e:
            print(f"  warning: failed window at {date_str}: {e}")
        days_pulled += chunk
        time.sleep(1)  # be polite to the API
    out = pd.concat(frames, ignore_index=True).drop_duplicates()
    return out


def clean_firms(df: pd.DataFrame) -> pd.DataFrame:
    """Normalize FIRMS output: parse datetime, filter low-quality detections."""
    df = df.copy()
    df["acq_time"] = df["acq_time"].astype(str).str.zfill(4)
    df["acq_datetime"] = pd.to_datetime(
        df["acq_date"] + " " + df["acq_time"].str[:2] + ":" + df["acq_time"].str[2:],
        errors="coerce"
    )
    # confidence field differs: VIIRS uses l/n/h (low/nominal/high), MODIS uses 0-100
    if df["confidence"].dtype == object:
        conf_map = {"l": 0.3, "n": 0.6, "h": 0.9}
        df["confidence_score"] = df["confidence"].str.lower().map(conf_map).fillna(0.5)
    else:
        df["confidence_score"] = df["confidence"] / 100.0

    df = df.dropna(subset=["latitude", "longitude", "acq_datetime"])
    df["event_id"] = df.index.astype(str) + "_" + df["acq_date"].astype(str)
    return df


# ---------------------------------------------------------------------------
# STAGE 2: OSM INDUSTRIAL CONTEXT
# ---------------------------------------------------------------------------

OVERPASS_URL = "https://overpass-api.de/api/interpreter"

def fetch_osm_context(bbox: str) -> dict:
    """
    Pull industrial/infra context layers from OSM via Overpass.
    bbox: 'south,west,north,east' (NOTE: different order from FIRMS bbox!)

    Returns dict of GeoDataFrames: industrial, power, mining, cropland, forest
    """
    south, west, north, east = bbox.split(",")
    bbox_str = f"{south},{west},{north},{east}"

    queries = {
        "industrial": f"""
            [out:json][timeout:60];
            (
              way["landuse"="industrial"]({bbox_str});
              node["man_made"="works"]({bbox_str});
              way["man_made"="works"]({bbox_str});
            );
            out center;
        """,
        "power": f"""
            [out:json][timeout:60];
            (
              node["power"="plant"]({bbox_str});
              way["power"="plant"]({bbox_str});
              node["power"="generator"]({bbox_str});
            );
            out center;
        """,
        "mining": f"""
            [out:json][timeout:60];
            (
              node["landuse"="quarry"]({bbox_str});
              way["landuse"="quarry"]({bbox_str});
              node["man_made"="mineshaft"]({bbox_str});
            );
            out center;
        """,
        "cropland": f"""
            [out:json][timeout:60];
            (
              way["landuse"="farmland"]({bbox_str});
            );
            out center;
        """,
        "forest": f"""
            [out:json][timeout:60];
            (
              way["natural"="wood"]({bbox_str});
              way["landuse"="forest"]({bbox_str});
            );
            out center;
        """,
    }

    headers = {
        "User-Agent": "SIH26162-IndustrialThermalIntelligence/1.0 (student project)",
        "Accept": "application/json",
    }

    results = {}
    for name, q in queries.items():
        try:
            resp = requests.post(OVERPASS_URL, data={"data": q}, headers=headers, timeout=90)
            resp.raise_for_status()
            elements = resp.json().get("elements", [])
        except requests.exceptions.RequestException as e:
            print(f"  OSM {name}: FAILED ({e}) - skipping, treating as no features")
            results[name] = gpd.GeoDataFrame(geometry=[], crs="EPSG:4326")
            time.sleep(2)
            continue

        pts = []
        for el in elements:
            if "center" in el:
                pts.append(Point(el["center"]["lon"], el["center"]["lat"]))
            elif el.get("type") == "node":
                pts.append(Point(el["lon"], el["lat"]))
        gdf = gpd.GeoDataFrame(geometry=pts, crs="EPSG:4326")
        results[name] = gdf
        print(f"  OSM {name}: {len(gdf)} features")
        time.sleep(1)

    return results


# ---------------------------------------------------------------------------
# STAGE 3: WEAK / HEURISTIC LABELING
# ---------------------------------------------------------------------------
#
# We have no ground-truth labels. These rules turn FIRMS + OSM context into
# training labels. This is also your explainability story: the same evidence
# used to label is what the model learns to weigh, and what SHAP will surface
# back to the analyst as "why".
#
# Classes:
#   0 = industrial_fire        (acute event near industrial asset)
#   1 = persistent_industrial  (repeated heat at an industrial site - flares, kilns)
#   2 = agricultural_burn      (cropland, seasonal, low persistence)
#   3 = wildfire                (forest/vegetation, spreading cluster pattern)
#   4 = other_unclassified      (doesn't fit cleanly - keep, don't force)

LABELS = {
    0: "industrial_fire",
    1: "persistent_industrial",
    2: "agricultural_burn",
    3: "wildfire",
    4: "other_unclassified",
}

def add_persistence_features(df: pd.DataFrame, radius_m: int = 750, window_days: int = 30) -> pd.DataFrame:
    """
    For each event, count how many other detections occurred within `radius_m`
    of it in the preceding `window_days`. This is the core "is it persistent?"
    signal from the brief.
    """
    df = df.copy().sort_values("acq_datetime").reset_index(drop=True)
    gdf = gpd.GeoDataFrame(
        df, geometry=gpd.points_from_xy(df.longitude, df.latitude), crs="EPSG:4326"
    ).to_crs("EPSG:3857")  # meters

    coords = np.vstack([gdf.geometry.x, gdf.geometry.y]).T
    times = df["acq_datetime"].values

    from scipy.spatial import cKDTree
    tree = cKDTree(coords)

    counts = np.zeros(len(df), dtype=int)
    for i in range(len(df)):
        idx = tree.query_ball_point(coords[i], r=radius_m)
        t0 = times[i]
        window_start = t0 - np.timedelta64(window_days, "D")
        same_window = [j for j in idx if window_start <= times[j] <= t0]
        counts[i] = len(same_window) - 1  # exclude self

    df["persistence_count_30d"] = counts
    return df


def spatial_join_nearest(df: pd.DataFrame, osm_layers: dict) -> pd.DataFrame:
    """Attach distance-to-nearest-feature for each OSM layer."""
    df = df.copy()
    events_gdf = gpd.GeoDataFrame(
        df, geometry=gpd.points_from_xy(df.longitude, df.latitude), crs="EPSG:4326"
    ).to_crs("EPSG:3857")

    for name, layer in osm_layers.items():
        col = f"dist_to_{name}_m"
        if len(layer) == 0:
            df[col] = np.nan
            continue
        layer_m = layer.to_crs("EPSG:3857")
        joined = gpd.sjoin_nearest(events_gdf, layer_m, distance_col=col, how="left")
        # sjoin_nearest can duplicate rows on ties; keep first per event
        joined = joined.groupby(joined.index).first()
        df[col] = joined[col].values

    return df


def apply_weak_labels(df: pd.DataFrame,
                       industrial_thresh_m: float = 500,
                       agri_thresh_m: float = 300,
                       forest_thresh_m: float = 500,
                       persistence_thresh: int = 5,
                       frp_high_thresh: float = 15.0) -> pd.DataFrame:
    """
    Rule-based labeling. Tune thresholds against a sample of real events before
    trusting this at scale - eyeball 30-50 labeled rows on the map first.
    """
    df = df.copy()

    near_industrial = (df.get("dist_to_industrial_m", np.inf) < industrial_thresh_m) | \
                       (df.get("dist_to_power_m", np.inf) < industrial_thresh_m) | \
                       (df.get("dist_to_mining_m", np.inf) < industrial_thresh_m)
    near_cropland = df.get("dist_to_cropland_m", np.inf) < agri_thresh_m
    near_forest = df.get("dist_to_forest_m", np.inf) < forest_thresh_m
    persistent = df["persistence_count_30d"] >= persistence_thresh
    high_frp = df["frp"] >= frp_high_thresh

    label = np.full(len(df), 4)  # default: other_unclassified
    label[near_industrial & persistent] = 1                       # persistent_industrial
    label[near_industrial & ~persistent] = 0                       # industrial_fire
    label[(~near_industrial) & near_cropland & ~persistent] = 2    # agricultural_burn
    label[(~near_industrial) & near_forest & ~near_cropland] = 3   # wildfire

    df["label"] = label
    df["label_name"] = df["label"].map(LABELS)
    return df


# ---------------------------------------------------------------------------
# STAGE 4: FEATURE ENGINEERING
# ---------------------------------------------------------------------------

FEATURE_COLUMNS = [
    "frp", "bright_t31", "confidence_score",
    "dist_to_industrial_m", "dist_to_power_m", "dist_to_mining_m",
    "dist_to_cropland_m", "dist_to_forest_m",
    "persistence_count_30d",
    "hour_of_day", "month", "is_daynight",
]

def build_feature_table(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["hour_of_day"] = df["acq_datetime"].dt.hour
    df["month"] = df["acq_datetime"].dt.month
    df["is_daynight"] = (df["daynight"].astype(str).str.upper() == "D").astype(int)

    for col in FEATURE_COLUMNS:
        if col not in df.columns:
            df[col] = np.nan

    # cap distances (avoid huge outliers dominating splits); fill missing with
    # a large "far away" sentinel rather than 0 (0 would mean "right on top of it")
    dist_cols = [c for c in FEATURE_COLUMNS if c.startswith("dist_to_")]
    for c in dist_cols:
        df[c] = df[c].fillna(50000).clip(upper=50000)

    df["frp"] = df["frp"].fillna(df["frp"].median())
    df["bright_t31"] = df["bright_t31"].fillna(df["bright_t31"].median())

    return df


# ---------------------------------------------------------------------------
# STAGE 5: MODEL + EXPLAINABILITY
# ---------------------------------------------------------------------------

def train_model(df: pd.DataFrame, feature_cols=FEATURE_COLUMNS):
    from sklearn.model_selection import train_test_split
    from sklearn.metrics import classification_report, confusion_matrix
    from xgboost import XGBClassifier

    X = df[feature_cols]
    y = df["label"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, stratify=y, random_state=42
    )

    model = XGBClassifier(
        n_estimators=200, max_depth=5, learning_rate=0.08,
        subsample=0.8, colsample_bytree=0.8,
        objective="multi:softprob", num_class=len(LABELS),
        eval_metric="mlogloss", random_state=42
    )
    model.fit(X_train, y_train)

    preds = model.predict(X_test)
    print(classification_report(y_test, preds, target_names=list(LABELS.values())))
    print("Confusion matrix:")
    print(confusion_matrix(y_test, preds))

    return model, X_train, X_test, y_train, y_test


def explain_prediction(model, X_row: pd.DataFrame, feature_cols=FEATURE_COLUMNS, top_k=3) -> dict:
    """
    Returns the JSON contract for the Evidence/Explainability screen:
    {class, confidence, top_features: [{feature, value, contribution}]}
    Share this schema with backend/frontend early.
    """
    import shap

    explainer = shap.TreeExplainer(model)
    shap_values = explainer.shap_values(X_row)  # shape: (n_classes, 1, n_features) for multiclass in newer shap
    proba = model.predict_proba(X_row)[0]
    pred_class = int(np.argmax(proba))

    # handle both shap API shapes across versions
    if isinstance(shap_values, list):
        sv = shap_values[pred_class][0]
    else:
        sv = shap_values[0, :, pred_class] if shap_values.ndim == 3 else shap_values[0]

    contributions = sorted(
        zip(feature_cols, sv, X_row.iloc[0].values),
        key=lambda x: abs(x[1]), reverse=True
    )[:top_k]

    return {
        "class": LABELS[pred_class],
        "confidence": round(float(proba[pred_class]), 3),
        "all_class_probs": {LABELS[i]: round(float(p), 3) for i, p in enumerate(proba)},
        "top_features": [
            {"feature": f, "value": float(v), "contribution": round(float(c), 4)}
            for f, c, v in contributions
        ],
    }


# ---------------------------------------------------------------------------
# END-TO-END RUN (example)
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    print("This script is meant to be imported / run stage-by-stage.")
    print("See README.md for how to run against real FIRMS + OSM data,")
    print("and test_pipeline.py for a synthetic end-to-end smoke test.")
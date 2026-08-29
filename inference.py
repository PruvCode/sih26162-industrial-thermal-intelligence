"""
SIH26162 - Inference wrapper for backend integration.

This is the ONE function backend needs to call. It wraps the trained model
+ explain_prediction() behind a simple interface that takes raw event
attributes and returns the classification JSON contract.

Usage from backend (FastAPI or otherwise):
    from inference import classify_event
    result = classify_event(
        lat=29.9, lon=73.7, frp=12.4, bright_t31=305.2, confidence_score=0.9,
        dist_to_industrial_m=210, dist_to_power_m=450, dist_to_mining_m=8000,
        dist_to_cropland_m=15000, dist_to_forest_m=20000,
        persistence_count_30d=14, hour_of_day=13, month=8, is_daynight=1
    )
"""

import pandas as pd
from pipeline import build_feature_table, train_model, explain_prediction, FEATURE_COLUMNS

# --- One-time model load / train at import time ---
# For the SIH demo, retraining on import is fine (dataset is small, trains in
# ~1 second). For production this would load a saved model file instead
# (e.g. via joblib.dump / joblib.load) rather than retraining every time.

_TRAINING_DATA_PATH = "firms_north_labeled_v2.csv"
_model = None


def _get_model():
    """Lazily train (once) and cache the model."""
    global _model
    if _model is None:
        df = pd.read_csv(_TRAINING_DATA_PATH, parse_dates=["acq_datetime"])
        features_df = build_feature_table(df)
        _model, _, _, _, _ = train_model(features_df)
    return _model


def classify_event(
    lat: float,
    lon: float,
    frp: float,
    bright_t31: float,
    confidence_score: float,
    dist_to_industrial_m: float,
    dist_to_power_m: float,
    dist_to_mining_m: float,
    dist_to_cropland_m: float,
    dist_to_forest_m: float,
    persistence_count_30d: int,
    hour_of_day: int,
    month: int,
    is_daynight: int,
) -> dict:
    """
    Single-event classification for backend integration.

    Returns the JSON contract used by the Evidence/Investigation screens:
    {
      "class": str,
      "confidence": float,
      "all_class_probs": {class_name: float, ...},
      "top_features": [{"feature": str, "value": float, "contribution": float}, ...]
    }

    lat/lon are accepted for logging/context but are not model features
    themselves (the model uses derived distances/persistence, not raw
    coordinates - this keeps the model generalizable across regions).
    """
    model = _get_model()

    row = pd.DataFrame([{
        "frp": frp,
        "bright_t31": bright_t31,
        "confidence_score": confidence_score,
        "dist_to_industrial_m": dist_to_industrial_m,
        "dist_to_power_m": dist_to_power_m,
        "dist_to_mining_m": dist_to_mining_m,
        "dist_to_cropland_m": dist_to_cropland_m,
        "dist_to_forest_m": dist_to_forest_m,
        "persistence_count_30d": persistence_count_30d,
        "hour_of_day": hour_of_day,
        "month": month,
        "is_daynight": is_daynight,
    }])[FEATURE_COLUMNS]

    result = explain_prediction(model, row)
    result["latitude"] = lat
    result["longitude"] = lon
    return result


if __name__ == "__main__":
    # Quick smoke test - run this file directly to confirm it works standalone
    example = classify_event(
        lat=29.9, lon=73.7, frp=12.4, bright_t31=305.2, confidence_score=0.9,
        dist_to_industrial_m=210, dist_to_power_m=450, dist_to_mining_m=8000,
        dist_to_cropland_m=15000, dist_to_forest_m=20000,
        persistence_count_30d=14, hour_of_day=13, month=8, is_daynight=1
    )
    import json
    print(json.dumps(example, indent=2))
"""
SIH26162 - Top-level inference shim.

The canonical implementation lives in apps/api/app/inference.py and loads
the trained model from models/classifier_latest.joblib. This file exists
to keep any legacy scripts (e.g. demo / notebook code) that did
`from inference import classify_event` working.
"""

from app.inference import classify_event  # re-export

__all__ = ["classify_event"]


if __name__ == "__main__":
    import json
    example = classify_event(
        lat=29.9, lon=73.7, frp=12.4, bright_t31=305.2, confidence_score=0.9,
        dist_to_industrial_m=210, dist_to_power_m=450, dist_to_mining_m=8000,
        dist_to_cropland_m=15000, dist_to_forest_m=20000,
        persistence_count_30d=14, hour_of_day=13, month=8, is_daynight=1,
    )
    print(json.dumps(example, indent=2))

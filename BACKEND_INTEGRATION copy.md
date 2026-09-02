# Backend Integration Guide - ML Classification Endpoint

This explains exactly what to do to wire the ML model into the API.

## Files you need
Copy these three files into your backend folder (e.g. `apps/api/`):
- `pipeline.py` - core ML logic (feature building, model training, explainability)
- `inference.py` - the function you'll actually call
- `firms_north_labeled_v2.csv` - training data (the model trains itself from this file the first time it's called)

## What `classify_event()` does
It's the single entry point. Give it an event's raw attributes, it returns a
classification with confidence and reasoning - ready to send straight to the
frontend's Evidence/Investigation screen.

```python
from inference import classify_event

result = classify_event(
    lat=29.9, lon=73.7,
    frp=12.4,                      # Fire Radiative Power from FIRMS
    bright_t31=305.2,              # brightness temp from FIRMS
    confidence_score=0.9,          # FIRMS confidence, normalized 0-1
    dist_to_industrial_m=210,      # meters to nearest industrial OSM feature
    dist_to_power_m=450,
    dist_to_mining_m=8000,
    dist_to_cropland_m=15000,
    dist_to_forest_m=20000,
    persistence_count_30d=14,      # how many detections nearby in last 30 days
    hour_of_day=13,
    month=8,
    is_daynight=1                  # 1 = day, 0 = night
)
```

Returns:
```json
{
  "class": "persistent_industrial",
  "confidence": 0.99,
  "all_class_probs": {
    "industrial_fire": 0.008,
    "persistent_industrial": 0.99,
    "agricultural_burn": 0.001,
    "wildfire": 0.001,
    "other_unclassified": 0.001
  },
  "top_features": [
    {"feature": "persistence_count_30d", "value": 14.0, "contribution": 2.08},
    {"feature": "dist_to_industrial_m", "value": 210.0, "contribution": 1.39}
  ],
  "latitude": 29.9,
  "longitude": 73.7
}
```

## IMPORTANT: this function does NOT fetch data itself
`classify_event()` expects the distances and persistence count to already be
computed. It does not call FIRMS or OSM itself. Someone (backend's ingestion
job, or a scheduled task) needs to run `pipeline.py`'s
`add_persistence_features()` and `spatial_join_nearest()` on incoming FIRMS
data first, to produce these numbers, before calling `classify_event()`.

If your ingestion pipeline isn't built yet and you just need to demo this
quickly: pull a few example rows straight from `firms_north_labeled_v2.csv`
(it already has all these columns computed) and pass those values in directly
- that's enough to prove the endpoint works end-to-end for the demo.

## Example FastAPI route

```python
from fastapi import APIRouter
from pydantic import BaseModel
from inference import classify_event

router = APIRouter()

class EventInput(BaseModel):
    lat: float
    lon: float
    frp: float
    bright_t31: float
    confidence_score: float
    dist_to_industrial_m: float
    dist_to_power_m: float
    dist_to_mining_m: float
    dist_to_cropland_m: float
    dist_to_forest_m: float
    persistence_count_30d: int
    hour_of_day: int
    month: int
    is_daynight: int

@router.post("/api/classify")
def classify(event: EventInput):
    return classify_event(**event.dict())
```

## Setup - packages you need installed
```bash
pip install pandas numpy geopandas shapely scikit-learn xgboost shap scipy
```

**Mac users**: if you get an XGBoost error mentioning `libomp.dylib`, run:
```bash
brew install libomp
```
This is a known one-time setup step - not a bug in the code.

## Questions / issues
Ping the ML track (Vivek) if `classify_event()` throws errors or the output
looks wrong - test it standalone first with `python3 inference.py`, which
runs a working example and prints the result. If that works, the function
itself is fine and the issue is likely in how it's being called.

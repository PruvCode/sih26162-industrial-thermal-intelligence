"""
SIH26162 - Inference wrapper for backend integration.

Single entry point: classify_event(...) returns the JSON contract used by the
Evidence/Investigation screens. We *load* the trained model from disk on first
call (rather than retraining on import) so that FastAPI cold-start is fast and
the model that's running in the API matches what was reported in the eval.

Phase 2 additions: when calibration is enabled we load BOTH the calibrated
wrapper (for honest probability estimates) and the underlying XGBoost (for
SHAP tree-path explanations). The frontend's Evidence screen expects real
per-feature contributions, not just values.

Outputs the JSON contract:
    {
      "class":              str,
      "confidence":         float,            # P(predicted class) -- calibrated
      "all_class_probs":    {class_name: float},
      "top_features":       [{"feature": str, "value": float, "contribution": float}],
      "model_version":      str,
      "calibration_enabled": bool,
      "inference_latency_ms": float
    }
"""

from __future__ import annotations

import json
import logging
import os
import time
from functools import lru_cache
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

log = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Resolve paths. We allow override via env so the backend can pin to a
# specific model file in production:
#   MODEL_PATH=/models/classifier_v1.20260831T175517Z.joblib
# ---------------------------------------------------------------------------
_REPO_ROOT = Path(os.getenv("SIH26162_REPO_ROOT", Path(__file__).resolve().parents[3]))
_DEFAULT_MODEL_DIR = _REPO_ROOT / "models"

MODEL_PATH = Path(os.getenv("SIH26162_MODEL_PATH", _DEFAULT_MODEL_DIR / "classifier_latest.joblib"))
METADATA_PATH = MODEL_PATH.with_name(MODEL_PATH.stem + "_metadata.json")

# Underlying XGB estimator (loaded only when calibration is enabled).
# Defaults to classifier_latest_xgb.joblib next to the main model.
XGB_MODEL_PATH = MODEL_PATH.with_name("classifier_latest_xgb.joblib")


# ---------------------------------------------------------------------------
# Model loading (cached)
# ---------------------------------------------------------------------------

class LoadedModel:
    """Container for the calibrated classifier (or raw XGBoost if calibration
    is disabled) plus the metadata we need at inference time."""

    def __init__(self, estimator, metadata: dict[str, Any], xgb_estimator=None):
        self.estimator = estimator
        self.metadata = metadata
        self.xgb_estimator = xgb_estimator
        self.feature_columns: list[str] = metadata["feature_columns"]
        self.inverse_label_map: dict[int, str] = {
            int(k): v for k, v in metadata["inverse_label_map"].items()
        }
        self.model_version: str = metadata.get("trained_at_utc", "unknown")
        self.calibration_enabled: bool = bool(metadata.get("calibration_enabled", False))


@lru_cache(maxsize=1)
def _load_model() -> LoadedModel:
    """Load model(s) + metadata once, cache for the process lifetime."""
    log.info("Loading classifier from %s", MODEL_PATH)
    if not MODEL_PATH.exists():
        raise FileNotFoundError(
            f"No trained model found at {MODEL_PATH}. "
            f"Run `make ml-train` (or `python -m ml.training.train`) first."
        )

    estimator = joblib.load(MODEL_PATH)
    with open(METADATA_PATH) as f:
        metadata = json.load(f)

    xgb = None
    if metadata.get("calibration_enabled"):
        # Need raw XGBoost for SHAP TreeExplainer
        if not XGB_MODEL_PATH.exists():
            log.warning(
                "Calibration enabled but no underlying XGBoost at %s — "
                "SHAP explanations will be value-only.",
                XGB_MODEL_PATH,
            )
        else:
            xgb = joblib.load(XGB_MODEL_PATH)

    return LoadedModel(estimator=estimator, metadata=metadata, xgb_estimator=xgb)


# ---------------------------------------------------------------------------
# Lazy SHAP — imported only on first explain call so cold-start stays fast.
# ---------------------------------------------------------------------------

@lru_cache(maxsize=1)
def _shap_explainer(model):
    """Build a SHAP TreeExplainer once per model."""
    import shap
    target = model.xgb_estimator or model.estimator
    return shap.TreeExplainer(target)


def _explain(model, X_row: pd.DataFrame, top_k: int = 5) -> list[dict[str, Any]]:
    """Return the top-K features that contributed to the predicted class.
    Uses the underlying XGBoost (when present) for real SHAP contributions;
    falls back to value-only output otherwise.
    """
    try:
        explainer = _shap_explainer(model)
        shap_values = explainer.shap_values(X_row)

        proba = model.estimator.predict_proba(X_row)[0]
        pred_class = int(np.argmax(proba))

        if isinstance(shap_values, list):
            sv = shap_values[pred_class][0]
        else:
            sv = shap_values[0, :, pred_class] if shap_values.ndim == 3 else shap_values[0]

        contributions = sorted(
            zip(model.feature_columns, sv, X_row.iloc[0].values),
            key=lambda x: abs(x[1]),
            reverse=True,
        )[:top_k]
        return [
            {"feature": f, "value": float(v), "contribution": round(float(c), 4)}
            for f, c, v in contributions
        ]
    except Exception as exc:
        log.warning("SHAP explain failed (%s); returning value-only fallback", exc)
        return [{"feature": f, "value": float(X_row.iloc[0][f]), "contribution": 0.0}
                for f in model.feature_columns[:top_k]]


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def classify_event(
    lat: float,
    lon: float,
    frp: float,
    bright_t31: float,
    confidence_score: float,        # kept for API contract backwards compat
    dist_to_industrial_m: float,
    dist_to_power_m: float,
    dist_to_mining_m: float,
    dist_to_cropland_m: float,
    dist_to_forest_m: float,
    persistence_count_30d: int,
    hour_of_day: int,
    month: int,
    is_daynight: int,               # kept for API contract backwards compat
) -> dict[str, Any]:
    """Classify one thermal event. Returns the backend JSON contract.

    lat/lon are accepted for context but are not model features (the model is
    deliberately region-agnostic — it uses distances, persistence, radiometry).
    confidence_score / is_daynight are accepted for API backwards compat but
    are not used by the Phase 2 model (zero gain in importance).
    """
    t0 = time.perf_counter()
    model = _load_model()

    row = pd.DataFrame(
        [{
            "frp": float(frp),
            "bright_t31": float(bright_t31),
            "dist_to_industrial_m": float(dist_to_industrial_m),
            "dist_to_power_m": float(dist_to_power_m),
            "dist_to_mining_m": float(dist_to_mining_m),
            "dist_to_cropland_m": float(dist_to_cropland_m),
            "dist_to_forest_m": float(dist_to_forest_m),
            "persistence_count_30d": int(persistence_count_30d),
            "hour_of_day": int(hour_of_day),
            "month": int(month),
        }],
        columns=model.feature_columns,
    )

    proba = model.estimator.predict_proba(row)[0]
    pred_class = int(np.argmax(proba))

    result = {
        "class": model.inverse_label_map[pred_class],
        "confidence": round(float(proba[pred_class]), 4),
        "all_class_probs": {
            model.inverse_label_map[i]: round(float(p), 4)
            for i, p in enumerate(proba)
        },
        "top_features": _explain(model, row),
        "model_version": model.model_version,
        "calibration_enabled": model.calibration_enabled,
        "inference_latency_ms": round((time.perf_counter() - t0) * 1000, 2),
    }
    result["latitude"] = float(lat)
    result["longitude"] = float(lon)
    return result


# ---------------------------------------------------------------------------
# Self-test
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import json
    example = classify_event(
        lat=29.9, lon=73.7, frp=12.4, bright_t31=305.2, confidence_score=0.9,
        dist_to_industrial_m=210, dist_to_power_m=450, dist_to_mining_m=8000,
        dist_to_cropland_m=15000, dist_to_forest_m=20000,
        persistence_count_30d=14, hour_of_day=13, month=8, is_daynight=1,
    )
    print(json.dumps(example, indent=2))

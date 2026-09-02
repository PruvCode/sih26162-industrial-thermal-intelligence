"""
SIH26162 — Train the XGBoost classifier on (real + augmented) labeled data.

Replaces the lazy-retrain-on-import hack in apps/api/app/inference.py.

Inputs
------
- CSV at the path in ml/training/config.yaml (default: augmented_train.csv)
- Config-driven hyperparameters + class balancing + optional isotonic calibration

Outputs (in models/)
---------------------
- classifier_v{version}.joblib          — fitted XGBoost estimator
- classifier_v{version}_metadata.json   — feature list, label map, training date, metrics
- classifier_v{version}_report.json     — per-class precision/recall/F1, confusion matrix
- classifier_v{version}_importance.png  — SHAP global feature importance bar chart
- classifier_v{version}_waterfall.png   — SHAP waterfall for one test example
- classifier_v{version}_feature_importance.json — gain-based importance
- (latest aliases for the inference wrapper to consume)

Run
---
    cd ml/training
    python -m train                                   # uses config.yaml defaults
    python -m train --config ../training/config.yaml
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import matplotlib

matplotlib.use("Agg")  # headless
import matplotlib.pyplot as plt
import mlflow
import numpy as np
import pandas as pd
import shap
import yaml
from sklearn.calibration import CalibratedClassifierCV
from sklearn.metrics import (
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import StratifiedKFold, train_test_split
from xgboost import XGBClassifier

log = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Config loading
# ---------------------------------------------------------------------------

DEFAULT_CONFIG_PATH = Path(__file__).parent / "config.yaml"


def load_config(path: Path | str = DEFAULT_CONFIG_PATH) -> dict[str, Any]:
    with open(path, "r") as f:
        return yaml.safe_load(f)


# ---------------------------------------------------------------------------
# Data loading + class balancing
# ---------------------------------------------------------------------------

def load_dataframe(csv_path: Path, feature_cols: list[str], label_col: str = "label") -> pd.DataFrame:
    df = pd.read_csv(csv_path, parse_dates=["acq_datetime"])
    # Some exports use the FIRMS-native column name (bright_ti4 / bright_ti5)
    # while the pipeline uses bright_t31. Alias them so the same feature
    # list works in both layers.
    if "bright_t31" not in df.columns and "bright_ti5" in df.columns:
        df["bright_t31"] = df["bright_ti5"]

    # Time features may not be pre-computed; derive them.
    if "hour_of_day" not in df.columns and "acq_datetime" in df.columns:
        df["hour_of_day"] = pd.to_datetime(df["acq_datetime"]).dt.hour
    if "month" not in df.columns and "acq_datetime" in df.columns:
        df["month"] = pd.to_datetime(df["acq_datetime"]).dt.month
    if "is_daynight" not in df.columns and "daynight" in df.columns:
        df["is_daynight"] = (df["daynight"].astype(str).str.upper() == "D").astype(int)

    missing = [c for c in feature_cols + [label_col] if c not in df.columns]
    if missing:
        raise ValueError(f"Training data is missing required columns: {missing}")
    return df


def compute_sample_weights(y: np.ndarray) -> np.ndarray:
    """Balanced weighting: w_i = N / (n_classes * count(class_i))."""
    classes, counts = np.unique(y, return_counts=True)
    n = len(y)
    n_classes = len(classes)
    class_weight = {c: n / (n_classes * cnt) for c, cnt in zip(classes, counts)}
    return np.array([class_weight[v] for v in y])


# ---------------------------------------------------------------------------
# Training
# ---------------------------------------------------------------------------

def add_time_features(df: pd.DataFrame) -> pd.DataFrame:
    """Add hour_of_day, month, is_daynight if not present."""
    df = df.copy()
    if "hour_of_day" not in df.columns and "acq_datetime" in df.columns:
        df["hour_of_day"] = pd.to_datetime(df["acq_datetime"]).dt.hour
    if "month" not in df.columns and "acq_datetime" in df.columns:
        df["month"] = pd.to_datetime(df["acq_datetime"]).dt.month
    if "is_daynight" not in df.columns and "daynight" in df.columns:
        df["is_daynight"] = (df["daynight"].astype(str).str.upper() == "D").astype(int)
    return df


def train(config: dict[str, Any]) -> dict[str, Any]:
    data_cfg = config["data"]
    feat_cols = config["features"]["columns"]
    model_cfg = config["model"]["params"]
    out_cfg = config["output"]
    balance_mode = config.get("balance", "none")
    calib_cfg = config.get("calibration", {"enabled": False})

    csv_path = Path(config["training_root"]) / data_cfg["path"]
    out_dir = Path(config["training_root"]) / out_cfg["model_dir"]
    out_dir.mkdir(parents=True, exist_ok=True)

    # -----------------------------------------------------------------------
    # MLflow experiment tracking (phase 4)
    # -----------------------------------------------------------------------
    tracking_cfg = config.get("tracking", {})
    mlflow_enabled = tracking_cfg.get("enabled", False)
    mlflow_uri = tracking_cfg.get("tracking_uri")  # optional — file:// or http://
    mlflow_experiment = tracking_cfg.get("experiment_name", "sih26162-industrial-thermal")

    if mlflow_enabled:
        if mlflow_uri:
            mlflow.set_tracking_uri(mlflow_uri)
        mlflow.set_experiment(mlflow_experiment)
        run_name = tracking_cfg.get("run_name") or f"train-{_ts()}"
        mlflow.start_run(run_name=run_name)
        # Log config as params (flat, scalars only)
        mlflow.log_param("dataset", str(csv_path.name))
        mlflow.log_param("n_features", len(feat_cols))
        mlflow.log_param("balance_mode", balance_mode)
        mlflow.log_param("calibration_enabled", bool(calib_cfg.get("enabled", False)))
        if calib_cfg.get("enabled"):
            mlflow.log_param("calibration_method", calib_cfg.get("method", "isotonic"))
            mlflow.log_param("calibration_cv_folds", int(calib_cfg.get("cv_folds", 5)))
        for k, v in model_cfg.items():
            mlflow.log_param(f"xgb_{k}", v)
        mlflow.log_param("feature_columns", ",".join(feat_cols))

    print(f"[1/8] Loading training data from {csv_path} …")
    df = load_dataframe(csv_path, feat_cols)
    print(f"      rows={len(df)}, columns ok")

    df = df.dropna(subset=feat_cols + ["label"]).reset_index(drop=True)
    print(f"      class distribution: {df['label'].value_counts().to_dict()}")

    if mlflow_enabled:
        for cls, cnt in df['label'].value_counts().items():
            mlflow.log_param(f"class_count_label_{cls}", int(cnt))

    df = add_time_features(df)
    X = df[feat_cols].astype(float)
    y = df["label"].astype(int).values

    sample_weight = (
        compute_sample_weights(y) if balance_mode == "balanced" else None
    )

    print(f"[2/8] Train/test split ({data_cfg['test_size']:.0%}, stratify=y) …")
    X_train, X_test, y_train, y_test = train_test_split(
        X, y,
        test_size=data_cfg["test_size"],
        stratify=y,
        random_state=data_cfg["random_state"],
    )

    if sample_weight is not None:
        full_weight = pd.Series(sample_weight, index=range(len(y)))
        w_train = full_weight.loc[X_train.index].values
    else:
        w_train = None

    n_classes = len(config["labels"])

    # -----------------------------------------------------------------------
    # Build the base estimator (with optional calibration wrapper)
    # -----------------------------------------------------------------------
    print(f"[3/8] Training XGBoost (n_classes={n_classes}) …")

    base = XGBClassifier(**model_cfg, num_class=n_classes)
    fit_kwargs = {}
    if w_train is not None:
        fit_kwargs["sample_weight"] = w_train

    if calib_cfg.get("enabled"):
        method = calib_cfg.get("method", "isotonic")
        cv_folds = int(calib_cfg.get("cv_folds", 5))
        print(f"[4/8] Wrapping in {method!r} calibration (cv={cv_folds}) …")
        calibrated = CalibratedClassifierCV(
            estimator=base,
            method=method,
            cv=cv_folds,
        )
        calibrated.fit(X_train, y_train)
        # Underlying XGBoost we keep for SHAP explanations (it has tree
        # structure; the CalibratedClassifierCV wrap obscures it).
        base.fit(X_train, y_train, **{k: v for k, v in fit_kwargs.items() if k == "sample_weight"})
        model = calibrated
        xgb_for_shap = base
    else:
        base.fit(X_train, y_train, **fit_kwargs)
        model = base
        xgb_for_shap = base

    # -----------------------------------------------------------------------
    # Evaluation on held-out test set
    # -----------------------------------------------------------------------
    print(f"[5/8] Evaluating on held-out test set …")
    y_pred = model.predict(X_test)
    y_proba = model.predict_proba(X_test)

    labels = config["labels"]
    sorted_class_ids = sorted(labels.values())
    target_names = [k for k, _ in sorted(labels.items(), key=lambda kv: kv[1])]

    report = classification_report(
        y_test, y_pred,
        labels=sorted_class_ids,
        target_names=target_names,
        output_dict=True,
        zero_division=0,
    )
    cm = confusion_matrix(y_test, y_pred, labels=sorted_class_ids)
    macro_f1 = f1_score(y_test, y_pred, labels=sorted_class_ids, average="macro", zero_division=0)

    # Per-class predicted-probability calibration stats
    correct_mask = (y_test == y_pred)
    avg_max_proba_correct = (
        float(y_proba[correct_mask].max(axis=1).mean()) if correct_mask.any() else None
    )
    avg_max_proba_wrong = (
        float(y_proba[~correct_mask].max(axis=1).mean()) if (~correct_mask).any() else None
    )

    # Calibration quality: Brier score per class (lower is better)
    from sklearn.metrics import brier_score_loss
    brier_per_class = {
        target_names[i]: float(brier_score_loss((y_test == c).astype(int), y_proba[:, i]))
        for i, c in enumerate(sorted_class_ids)
    }
    mean_brier = float(np.mean(list(brier_per_class.values())))

    metrics_summary = {
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
        "accuracy": float((y_test == y_pred).mean()),
        "macro_f1": float(macro_f1),
        "weighted_f1": float(f1_score(y_test, y_pred, average="weighted", zero_division=0)),
        "macro_precision": float(precision_score(y_test, y_pred, average="macro", zero_division=0)),
        "macro_recall": float(recall_score(y_test, y_pred, average="macro", zero_division=0)),
        "avg_max_proba_when_correct": avg_max_proba_correct,
        "avg_max_proba_when_wrong": avg_max_proba_wrong,
        "mean_brier_score": mean_brier,
        "brier_per_class": brier_per_class,
        "balance_mode": balance_mode,
        "calibration_enabled": bool(calib_cfg.get("enabled", False)),
        "calibration_method": calib_cfg.get("method", None) if calib_cfg.get("enabled") else None,
    }
    print(json.dumps(metrics_summary, indent=2, default=str))

    if mlflow_enabled:
        # Aggregate metrics
        mlflow.log_metric("accuracy", metrics_summary["accuracy"])
        mlflow.log_metric("macro_f1", metrics_summary["macro_f1"])
        mlflow.log_metric("weighted_f1", metrics_summary["weighted_f1"])
        mlflow.log_metric("macro_precision", metrics_summary["macro_precision"])
        mlflow.log_metric("macro_recall", metrics_summary["macro_recall"])
        mlflow.log_metric("mean_brier_score", metrics_summary["mean_brier_score"])
        mlflow.log_metric("n_train", metrics_summary["n_train"])
        mlflow.log_metric("n_test", metrics_summary["n_test"])
        # Per-class F1 / precision / recall
        for cls_name in target_names:
            if cls_name in report:
                mlflow.log_metric(f"f1_{cls_name}", report[cls_name]["f1-score"])
                mlflow.log_metric(f"precision_{cls_name}", report[cls_name]["precision"])
                mlflow.log_metric(f"recall_{cls_name}", report[cls_name]["recall"])
        # Per-class Brier (calibration quality)
        for cls_name, brier in brier_per_class.items():
            mlflow.log_metric(f"brier_{cls_name}", brier)

    # -----------------------------------------------------------------------
    # SHAP visualizations (phase 2)
    # -----------------------------------------------------------------------
    print(f"[6/8] Computing SHAP values & plots …")

    explainer = shap.TreeExplainer(xgb_for_shap)
    # Use a representative subset of training data for SHAP background
    bg_sample = X_train.sample(min(len(X_train), 100), random_state=42)
    shap_values = explainer.shap_values(bg_sample, check_additivity=False)

    # Bar plot of mean(|SHAP|) per feature (global importance)
    if isinstance(shap_values, list):
        # Older shap returns a list per class
        sv = np.mean([np.abs(s) for s in shap_values], axis=(0, 1))
    else:
        # Newer shap returns ndarray (n_samples, n_features, n_classes)
        sv = np.abs(shap_values).mean(axis=(0, 2))

    global_imp = (
        pd.Series(sv, index=feat_cols).sort_values(ascending=True)
    )

    importance_png = out_dir / f"classifier_v1.{_ts()}_importance.png"
    fig, ax = plt.subplots(figsize=(9, 6))
    ax.barh(global_imp.index, global_imp.values, color="#00D9FF")
    ax.set_xlabel("mean(|SHAP value|) — average impact on model output magnitude")
    ax.set_title("SIH26162 — Global feature importance (SHAP)")
    plt.tight_layout()
    fig.savefig(importance_png, dpi=140)
    plt.close(fig)
    print(f"      wrote {importance_png.name}")

    # Waterfall plot for one test example
    waterfall_png = out_dir / f"classifier_v1.{_ts()}_waterfall.png"
    try:
        sample_idx = 0  # first test example
        sample_X = X_test.iloc[[sample_idx]]
        sample_proba = model.predict_proba(sample_X)[0]
        sample_pred = int(np.argmax(sample_proba))

        if isinstance(shap_values, list):
            sample_sv = explainer.shap_values(sample_X)
            sv_one = sample_sv[sample_pred][0]
            base_value = float(explainer.expected_value[sample_pred])
        else:
            sample_sv = explainer.shap_values(sample_X, check_additivity=False)
            if sample_sv.ndim == 3:
                sv_one = sample_sv[0, :, sample_pred]
            else:
                sv_one = sample_sv[0]
            base_value = (
                float(explainer.expected_value[sample_pred])
                if hasattr(explainer.expected_value, "__len__")
                else float(explainer.expected_value)
            )

        shap.waterfall_plot(
            shap.Explanation(
                values=sv_one,
                base_values=base_value,
                data=sample_X.iloc[0].values,
                feature_names=feat_cols,
            ),
            show=False,
        )
        plt.title(
            f"SIH26162 — SHAP waterfall for one event\n"
            f"predicted={target_names[sample_pred]} ({sample_proba[sample_pred]:.2f})"
        )
        plt.tight_layout()
        plt.savefig(waterfall_png, dpi=140)
        plt.close()
        print(f"      wrote {waterfall_png.name}")
    except Exception as e:
        log.warning("Skipping waterfall plot: %s", e)

    # -----------------------------------------------------------------------
    # Persist everything
    # -----------------------------------------------------------------------
    print(f"[7/8] Saving artefacts to {out_dir} …")
    timestamp = _ts()
    version_tag = f"v1.{timestamp}"

    model_path = out_dir / f"classifier_{version_tag}.joblib"
    metadata_path = out_dir / f"classifier_{version_tag}_metadata.json"
    report_path = out_dir / f"classifier_{version_tag}_report.json"
    importance_path = out_dir / f"classifier_{version_tag}_feature_importance.json"

    # "latest" aliases the inference wrapper consumes
    latest_model = out_dir / "classifier_latest.joblib"
    latest_meta = out_dir / "classifier_latest_metadata.json"

    joblib.dump(model, model_path)
    joblib.dump(model, latest_model)

    # Save the underlying XGBoost estimator separately so SHAP
    # TreeExplainer can read tree structure (it can't introspect the
    # sklearn CalibratedClassifierCV wrapper).
    xgb_path = out_dir / f"classifier_{version_tag}_xgb.joblib"
    latest_xgb = out_dir / "classifier_latest_xgb.joblib"
    joblib.dump(xgb_for_shap, xgb_path)
    joblib.dump(xgb_for_shap, latest_xgb)

    metadata = {
        "model_path": str(model_path),
        "xgb_path": str(xgb_path),
        "feature_columns": feat_cols,
        "label_map": labels,
        "inverse_label_map": {v: k for k, v in labels.items()},
        "trained_at_utc": timestamp,
        "training_rows": int(len(df)),
        "model_type": config["model"]["type"],
        "hyperparameters": model_cfg,
        "calibration_enabled": bool(calib_cfg.get("enabled", False)),
        "calibration_method": calib_cfg.get("method", None) if calib_cfg.get("enabled") else None,
    }
    metadata["metrics"] = metrics_summary

    with open(metadata_path, "w") as f:
        json.dump(metadata, f, indent=2)
    with open(latest_meta, "w") as f:
        json.dump(metadata, f, indent=2)

    with open(report_path, "w") as f:
        json.dump(
            {
                "per_class": report,
                "confusion_matrix": {
                    "labels": target_names,
                    "matrix": cm.tolist(),
                },
                "summary": metrics_summary,
            },
            f, indent=2,
        )
    # Mirror report.json to a stable `latest` path for the report generator
    latest_report = out_dir / "classifier_latest_report.json"
    with open(latest_report, "w") as f:
        json.dump(
            {
                "per_class": report,
                "confusion_matrix": {
                    "labels": target_names,
                    "matrix": cm.tolist(),
                },
                "summary": metrics_summary,
            },
            f, indent=2,
        )

    importance_serializable = {
        feat: float(v) for feat, v in global_imp.sort_values(ascending=False).items()
    }
    with open(importance_path, "w") as f:
        json.dump(importance_serializable, f, indent=2)

    print(f"[8/8] Done.")
    print("Artifacts:")
    print(f"  - {model_path}")
    print(f"  - {metadata_path}")
    print(f"  - {report_path}")
    print(f"  - {importance_path}")
    print(f"  - {importance_png}")
    print(f"  - {waterfall_png if waterfall_png.exists() else '(skipped)'}")
    print(f"  - {latest_model}  (inference loads this)")

    if mlflow_enabled:
        # Log every artifact we produced
        try:
            mlflow.log_artifact(str(model_path), artifact_path="model")
            mlflow.log_artifact(str(xgb_path), artifact_path="model")
            mlflow.log_artifact(str(metadata_path), artifact_path="reports")
            mlflow.log_artifact(str(report_path), artifact_path="reports")
            mlflow.log_artifact(str(importance_path), artifact_path="reports")
            if importance_png.exists():
                mlflow.log_artifact(str(importance_png), artifact_path="plots")
            if waterfall_png.exists():
                mlflow.log_artifact(str(waterfall_png), artifact_path="plots")
        except Exception as e:
            log.warning("MLflow artifact logging failed: %s", e)
        mlflow.end_run()

    return {
        "model_path": str(model_path),
        "metadata": metadata,
        "metrics": metrics_summary,
        "confusion_matrix": cm.tolist(),
        "feature_importance": importance_serializable,
    }


def _ts() -> str:
    return datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument(
        "--config",
        type=Path,
        default=DEFAULT_CONFIG_PATH,
        help="Path to config.yaml",
    )
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    config = load_config(args.config)
    # Resolve training_root from the config file (../..)
    config["training_root"] = str(args.config.resolve().parent.parent.parent)
    train(config)
    return 0


if __name__ == "__main__":
    sys.exit(main())

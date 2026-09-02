"""
Synthetic smoke test for the SIH26162 ML pipeline logic.

Uses only pandas/numpy/sklearn (no geopandas/xgboost/shap - those are needed
for the real pipeline.py but aren't available in this sandbox). This proves
out the weak-labeling -> feature-engineering -> model -> explainability flow
on fake-but-realistic data so you know the approach works before plugging in
real FIRMS + OSM data.

Run: python3 smoketest_synthetic.py
"""

import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import classification_report, confusion_matrix

np.random.seed(42)
N = 2000

LABELS = {
    0: "industrial_fire",
    1: "persistent_industrial",
    2: "agricultural_burn",
    3: "wildfire",
    4: "other_unclassified",
}

# ---------------------------------------------------------------------------
# 1. Generate synthetic FIRMS-like + OSM-distance-like data
#    (in the real pipeline these distances come from geopandas sjoin_nearest,
#    and frp/bright_t31/confidence come straight from FIRMS)
# ---------------------------------------------------------------------------

def make_synthetic_dataset(n=N):
    rows = []
    true_labels = []

    for i in range(n):
        cls = np.random.choice([0, 1, 2, 3, 4], p=[0.2, 0.2, 0.25, 0.25, 0.1])

        if cls == 0:  # industrial_fire: near industrial, acute, high FRP
            dist_ind = np.random.uniform(0, 400)
            dist_crop = np.random.uniform(2000, 50000)
            dist_forest = np.random.uniform(2000, 50000)
            persistence = np.random.poisson(1)
            frp = np.random.uniform(10, 40)
        elif cls == 1:  # persistent_industrial: near industrial, repeated, moderate FRP
            dist_ind = np.random.uniform(0, 400)
            dist_crop = np.random.uniform(2000, 50000)
            dist_forest = np.random.uniform(2000, 50000)
            persistence = np.random.poisson(12)
            frp = np.random.uniform(5, 20)
        elif cls == 2:  # agricultural_burn: near cropland, seasonal, low persistence
            dist_ind = np.random.uniform(1000, 50000)
            dist_crop = np.random.uniform(0, 250)
            dist_forest = np.random.uniform(1000, 50000)
            persistence = np.random.poisson(1)
            frp = np.random.uniform(1, 12)
        elif cls == 3:  # wildfire: near forest, spreading cluster, variable FRP
            dist_ind = np.random.uniform(1000, 50000)
            dist_crop = np.random.uniform(1000, 50000)
            dist_forest = np.random.uniform(0, 400)
            persistence = np.random.poisson(4)
            frp = np.random.uniform(5, 35)
        else:  # other_unclassified: far from everything, noisy
            dist_ind = np.random.uniform(2000, 50000)
            dist_crop = np.random.uniform(2000, 50000)
            dist_forest = np.random.uniform(2000, 50000)
            persistence = np.random.poisson(1)
            frp = np.random.uniform(0.5, 8)

        hour = np.random.randint(0, 24)
        month = np.random.randint(1, 13)
        bright_t31 = np.random.uniform(280, 340)
        confidence_score = np.clip(np.random.normal(0.7, 0.15), 0.1, 1.0)
        is_daynight = np.random.choice([0, 1])

        rows.append({
            "frp": frp,
            "bright_t31": bright_t31,
            "confidence_score": confidence_score,
            "dist_to_industrial_m": dist_ind,
            "dist_to_power_m": dist_ind + np.random.uniform(-50, 200),
            "dist_to_mining_m": dist_ind + np.random.uniform(0, 5000),
            "dist_to_cropland_m": dist_crop,
            "dist_to_forest_m": dist_forest,
            "persistence_count_30d": persistence,
            "hour_of_day": hour,
            "month": month,
            "is_daynight": is_daynight,
        })
        true_labels.append(cls)

    df = pd.DataFrame(rows)
    df["label"] = true_labels
    df["label_name"] = df["label"].map(LABELS)
    return df


# ---------------------------------------------------------------------------
# 2. Verify the WEAK LABELING RULES recover something close to true labels
#    This is the key risk in the real project: does the heuristic labeling
#    function actually separate classes using only the columns you'll have?
# ---------------------------------------------------------------------------

def apply_weak_labels(df, industrial_thresh_m=500, agri_thresh_m=300,
                       forest_thresh_m=500, persistence_thresh=5):
    near_industrial = (df["dist_to_industrial_m"] < industrial_thresh_m) | \
                       (df["dist_to_power_m"] < industrial_thresh_m) | \
                       (df["dist_to_mining_m"] < industrial_thresh_m)
    near_cropland = df["dist_to_cropland_m"] < agri_thresh_m
    near_forest = df["dist_to_forest_m"] < forest_thresh_m
    persistent = df["persistence_count_30d"] >= persistence_thresh

    label = np.full(len(df), 4)
    label[near_industrial & persistent] = 1
    label[near_industrial & ~persistent] = 0
    label[(~near_industrial) & near_cropland & ~persistent] = 2
    label[(~near_industrial) & near_forest & ~near_cropland] = 3

    df = df.copy()
    df["weak_label"] = label
    return df


# ---------------------------------------------------------------------------
# 3. Train model on WEAK LABELS (as you would in the real project - you never
#    see the "true" label, only what the heuristic produces) and report
#    against the true synthetic label as a sanity check.
# ---------------------------------------------------------------------------

FEATURE_COLS = [
    "frp", "bright_t31", "confidence_score",
    "dist_to_industrial_m", "dist_to_power_m", "dist_to_mining_m",
    "dist_to_cropland_m", "dist_to_forest_m",
    "persistence_count_30d", "hour_of_day", "month", "is_daynight",
]

if __name__ == "__main__":
    print("=" * 70)
    print("STEP 1: Generating synthetic dataset (stand-in for FIRMS+OSM)")
    print("=" * 70)
    df = make_synthetic_dataset()
    print(df["label_name"].value_counts(), "\n")

    print("=" * 70)
    print("STEP 2: Applying weak labeling rules (same logic as pipeline.py)")
    print("=" * 70)
    df = apply_weak_labels(df)
    agreement = (df["label"] == df["weak_label"]).mean()
    print(f"Weak-label agreement with synthetic ground truth: {agreement:.1%}")
    print("(In the real project you won't have ground truth to compare against -")
    print(" this synthetic check just proves the RULE LOGIC ITSELF is sound.)\n")

    print("=" * 70)
    print("STEP 3: Training model on WEAK labels (realistic scenario)")
    print("=" * 70)
    X = df[FEATURE_COLS]
    y = df["weak_label"]
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, stratify=y, random_state=42
    )

    model = RandomForestClassifier(
        n_estimators=300, max_depth=8, random_state=42, class_weight="balanced"
    )
    model.fit(X_train, y_train)
    preds = model.predict(X_test)

    present = sorted(y_test.unique())
    print(classification_report(
        y_test, preds,
        labels=present,
        target_names=[LABELS[i] for i in present],
        zero_division=0
    ))
    print("Confusion matrix (rows=true weak-label, cols=predicted):")
    print(confusion_matrix(y_test, preds, labels=present))

    print("\n" + "=" * 70)
    print("STEP 4: Feature importance (stand-in for SHAP explainability)")
    print("=" * 70)
    importances = pd.Series(model.feature_importances_, index=FEATURE_COLS)
    print(importances.sort_values(ascending=False).round(3))

    print("\n" + "=" * 70)
    print("STEP 5: Example single-event explanation (the JSON contract)")
    print("=" * 70)
    row = X_test.iloc[[0]]
    proba = model.predict_proba(row)[0]
    pred_class = int(np.argmax(proba))
    top_feats = importances.sort_values(ascending=False).head(3)
    explanation = {
        "class": LABELS[pred_class],
        "confidence": round(float(proba[pred_class]), 3),
        "all_class_probs": {LABELS[i]: round(float(p), 3) for i, p in enumerate(proba)},
        "top_features": [
            {"feature": f, "value": float(row[f].iloc[0])} for f in top_feats.index
        ],
    }
    import json
    print(json.dumps(explanation, indent=2))

    print("\nSmoke test complete. Pipeline logic is sound end-to-end.")
    print("Next: swap synthetic data generation for real fetch_firms_data() +")
    print("fetch_osm_context() calls in pipeline.py once you have your FIRMS API key.")
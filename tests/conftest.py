"""Make the repo root AND the api app importable so tests can do both:
    from ml.training.train import train          # ml package
    from app.inference import classify_event      # api package
"""
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
API_ROOT = REPO_ROOT / "apps" / "api"

for p in (str(REPO_ROOT), str(API_ROOT)):
    if p not in sys.path:
        sys.path.insert(0, p)

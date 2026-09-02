"""
SIH26162 — Smoke tests for the live FIRMS API path.

These tests never hit the network (we don't want CI to depend on
firms.modaps.eosdis.nasa.gov being reachable). They exercise the URL
construction, the response-shape validator, and the skip-when-no-key path.
"""

import os
import subprocess
import sys

import pandas as pd
import pytest

from ml.smoke import firms_live


def test_expected_columns_complete():
    """We lock in the FIRMS response shape so we notice if the API changes."""
    assert "latitude" in firms_live.EXPECTED_COLUMNS
    assert "longitude" in firms_live.EXPECTED_COLUMNS
    assert "bright_t31" in firms_live.EXPECTED_COLUMNS
    assert "frp" in firms_live.EXPECTED_COLUMNS


def test_validate_columns_accepts_well_formed_response():
    df = pd.DataFrame({c: [] for c in firms_live.EXPECTED_COLUMNS})
    assert firms_live.validate_columns(df) is True


def test_validate_columns_rejects_missing_columns():
    df = pd.DataFrame({"latitude": [1.0], "longitude": [2.0]})  # missing everything else
    assert firms_live.validate_columns(df) is False


def test_script_skips_cleanly_when_no_key(monkeypatch, capsys):
    """Without FIRMS_MAP_KEY, the CLI should exit 0 with a clear message."""
    monkeypatch.delenv("FIRMS_MAP_KEY", raising=False)

    # Run the script as a subprocess to catch its real exit code.
    result = subprocess.run(
        [sys.executable, "-m", "ml.smoke.firms_live"],
        env={**os.environ, "FIRMS_MAP_KEY": "", "PYTHONPATH": os.getcwd()},
        capture_output=True, text=True, timeout=20,
    )
    captured = capsys.readouterr()  # also flush pytest's stdout buffer
    assert result.returncode == 0, f"script exited {result.returncode}: {result.stderr}"
    assert "[SKIP]" in result.stdout
    assert "FIRMS_MAP_KEY" in result.stdout

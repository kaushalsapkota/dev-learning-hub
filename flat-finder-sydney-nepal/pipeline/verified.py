"""Hand-checked research rows: data/verified/<city>.json.

Each row is something a person read on a primary source, with the link:
  {"area": "Baneshwor" | "<area id>", "home": "<optional building name>", "bedrooms": 2,
   "rent": 35000, "period": "month", "currency": "NPR", "source": "https://...", "checked": "2026-11-29", "note": "..."}
Rows without a source link are rejected.
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).parent.parent / "data" / "verified"


def load(city):
    f = ROOT / f"{city}.json"
    if not f.exists():
        return []
    rows = json.loads(f.read_text())
    bad = [r for r in rows if not str(r.get("source", "")).startswith("http")]
    if bad:
        raise SystemExit(f"{f}: {len(bad)} rows have no source link")
    return rows

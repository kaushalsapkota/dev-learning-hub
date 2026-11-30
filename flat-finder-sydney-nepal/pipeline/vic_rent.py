"""Parse Homes Victoria's "Moving Annual Rents by Suburb and Town" workbook into suburb lookups.

Source: Rental Report (quarterly), Department of Families, Fairness and Housing, Victoria
        https://www.dffh.vic.gov.au/publications/rental-report  (also listed on discover.data.vic.gov.au)
The figures are moving annual medians of weekly rents for NEW lettings, by suburb group, for
1-3 bedroom flats, 2-4 bedroom houses and all properties. A dash means too few lettings to publish;
it stays missing, never guessed.

usage: python vic_rent.py raw/vic/<moving-annual-rents-by-suburb>.xlsx  -> out/vic_rent.json

The workbook layout has changed a little over the years, so the reader looks for its landmarks
(a row of quarter dates, then a row of Count / Median) instead of fixed cell positions.
"""
import datetime
import json
import pathlib
import re
import sys

import openpyxl

ROOT = pathlib.Path(__file__).parent
SOURCE = "https://www.dffh.vic.gov.au/publications/rental-report"
MONTHS = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}


def quarter_of(v):
    """A header cell -> (year, month) if it names a quarter (a date, or text like 'Jun 2026' / 'June 2026')."""
    if isinstance(v, (datetime.date, datetime.datetime)):
        return v.year, v.month
    m = re.match(r"^\s*([A-Za-z]{3})[a-z]*\.?\s+(\d{4})\s*$", str(v or ""))
    if m and m.group(1).lower() in MONTHS:
        return int(m.group(2)), MONTHS[m.group(1).lower()]
    return None


def kind_of(sheet):
    t = sheet.lower()
    m = re.search(r"(\d)\s*b(?:ed)?r?(?:oom)?s?\s*(flat|unit|house)", t)
    if m:
        return ("unit" if m.group(2) in ("flat", "unit") else "house"), m.group(1)
    if "all" in t:
        return "all", "all"
    return None


def num(v):
    try:
        x = float(str(v).replace(",", "").replace("$", "").strip())
        return x if x > 0 else None
    except (TypeError, ValueError):
        return None


def suburb_key(name):
    return re.sub(r"[^a-z0-9]+", " ", (name or "").lower().replace("saint ", "st ")).strip()


def keys_for(part):
    """'West St Kilda' also matches OSM's 'St Kilda West'."""
    k = suburb_key(part)
    out = {k}
    m = re.match(r"^(north|south|east|west)\s+(.+)$", k)
    if m:
        out.add(f"{m.group(2)} {m.group(1)}")
    m = re.match(r"^(.+)\s+(north|south|east|west)$", k)
    if m:
        out.add(f"{m.group(2)} {m.group(1)}")
    return out


def parse_sheet(ws):
    rows = list(ws.iter_rows(values_only=True))
    hdr = next((i for i, r in enumerate(rows) if sum(1 for v in r if quarter_of(v)) >= 4), None)
    if hdr is None:
        return None
    # quarter columns: a date cell, with 'Count' and 'Median' beneath it (the date may span both)
    sub = rows[hdr + 1] if hdr + 1 < len(rows) else ()
    qcols = []
    last_q = None
    for j, v in enumerate(rows[hdr]):
        q = quarter_of(v)
        if q:
            last_q = q
        label = str(sub[j] if j < len(sub) else "").strip().lower()
        if last_q and label.startswith("median"):
            cnt = j - 1 if j > 0 and str(sub[j - 1] or "").strip().lower().startswith("count") else None
            qcols.append((last_q, j, cnt))
    if not qcols:  # some years have no Count/Median row: the date column itself holds the median
        qcols = [(quarter_of(v), j, None) for j, v in enumerate(rows[hdr]) if quarter_of(v)]
    latest = qcols[-1]
    year_ago = next((c for c in qcols if c[0] == (latest[0][0] - 1, latest[0][1])), None)
    first_data = min(c[1] for c in qcols) - (1 if latest[2] is not None else 0)
    out = {}
    region = None
    for r in rows[hdr + 2:]:
        texts = [str(v).strip() for v in r[:first_data] if isinstance(v, str) and v.strip()]
        if not texts:
            continue
        name = texts[-1]
        if len(texts) > 1:
            region = texts[0]
        if re.search(r"\b(total|group|metro|regional|victoria)\b", name, re.I) and len(texts) == 1:
            continue
        med = num(r[latest[1]]) if latest[1] < len(r) else None
        cnt = num(r[latest[2]]) if latest[2] is not None and latest[2] < len(r) else None
        prev = num(r[year_ago[1]]) if year_ago and year_ago[1] < len(r) else None
        out[name] = {"median": med, "count": cnt, "yoy": round(med / prev - 1, 4) if med and prev else None, "region": region}
    return latest[0], out


def parse(path):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    rent, period = {}, None
    for ws in wb.worksheets:
        kind = kind_of(ws.title)
        if not kind:
            continue
        got = parse_sheet(ws)
        if not got:
            continue
        q, table = got
        period = q
        t, beds = kind
        for group, rec in table.items():
            if rec["median"] is None and rec["count"] is None:
                continue
            for part in re.split(r"\s*-\s*|\s*/\s*", group):
                for k in keys_for(part):
                    e = rent.setdefault(k, {"group": group, "rent": {}})
                    e["rent"].setdefault(t, {})[beds] = {"median": rec["median"], "new_bonds": rec["count"], "yoy": rec["yoy"],
                                                         "q1": None, "q3": None}
    if not period:
        raise SystemExit(f"{path}: no quarter columns found; send this file to be checked")
    y, m = period
    month = datetime.date(y, m, 1).strftime("%B")
    return {"source": SOURCE, "rent_period": f"year to {month} {y}", "rent": rent}


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    data = parse(sys.argv[1])
    (ROOT / "out").mkdir(exist_ok=True)
    (ROOT / "out" / "vic_rent.json").write_text(json.dumps(data))
    print("suburbs", len(data["rent"]), data["rent_period"])

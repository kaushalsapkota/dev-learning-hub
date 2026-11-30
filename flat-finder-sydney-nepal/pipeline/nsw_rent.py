"""Parse the NSW Government Rent and Sales Report (DCJ) tables into postcode lookups.

Source: https://dcj.nsw.gov.au/about-us/families-and-communities-statistics/housing-rent-and-sales/rent-and-sales-report.html
Rents are weekly rents of NEW bonds lodged with NSW Fair Trading (private market). Sales are settled sale prices.
Cells marked 's' or '-' are suppressed by the publisher (too few bonds/sales) and are kept as missing, never guessed.

usage: python nsw_rent.py [rent.xlsx sales.xlsx]  -> out/nsw_rent.json
"""
import json
import pathlib
import sys

import openpyxl

ROOT = pathlib.Path(__file__).parent
RAW = ROOT / "raw" / "nsw"
DCJ = "https://dcj.nsw.gov.au/about-us/families-and-communities-statistics/housing-rent-and-sales/rent-and-sales-report.html"

BEDS = {"Bedsitter": "studio", "1 Bedroom": "1", "2 Bedrooms": "2", "3 Bedrooms": "3", "4 or more Bedrooms": "4", "Total": "all"}
TYPES = {"Total": "all", "Flat/Unit": "unit", "House": "house", "Townhouse": "townhouse", "Other": "other"}


def num(v):
    if v is None:
        return None
    s = str(v).replace(",", "").replace("$", "").strip()
    if s in ("", "s", "-", "na", "n/a"):
        return None
    try:
        return float(s)
    except ValueError:
        return None


def pct(v):
    s = str(v or "").strip()
    if not s.endswith("%"):
        return None
    try:
        return round(float(s[:-1]) / 100, 4)
    except ValueError:
        return None


def table(ws):
    rows = list(ws.iter_rows(values_only=True))
    period = next((r[0] for r in rows[:4] if r[0] and str(r[0]).startswith("Reporting period")), "")
    head = next(i for i, r in enumerate(rows) if r[0] == "Postcode")
    return period.replace("Reporting period:", "").strip(), rows[head + 1:]


def parse(rent_xlsx, sales_xlsx):
    out = {"source": DCJ, "rent": {}, "sales": {}}
    wb = openpyxl.load_workbook(rent_xlsx, read_only=True)
    out["rent_period"], rows = table(wb["Postcode"])
    for r in rows:
        if r[0] is None:
            continue
        pc, t, b = str(r[0]).strip(), TYPES.get(r[1]), BEDS.get(r[2])
        if not t or not b:
            continue
        rec = {"q1": num(r[3]), "median": num(r[4]), "q3": num(r[5]), "new_bonds": num(r[6]),
               "bonds_held": num(r[7]), "qoq": pct(r[8]), "yoy": pct(r[9])}
        if rec["median"] is None and rec["bonds_held"] is None:
            continue
        out["rent"].setdefault(pc, {}).setdefault(t, {})[b] = rec
    wb = openpyxl.load_workbook(sales_xlsx, read_only=True)
    out["sales_period"], rows = table(wb["Postcode"])
    stype = {"Total": "all", "Strata": "unit", "Non-Strata": "house"}
    for r in rows:
        if r[0] is None or r[1] not in stype:
            continue
        rec = {"q1": num(r[2]), "median": num(r[3]), "q3": num(r[4]), "mean": num(r[5]), "count": num(r[6]),
               "qoq": pct(r[7]), "yoy": pct(r[8])}
        for k in ("q1", "median", "q3", "mean"):
            if rec[k] is not None:
                rec[k] *= 1000  # published in $'000s
        if rec["median"] is None:
            continue
        out["sales"].setdefault(str(r[0]).strip(), {})[stype[r[1]]] = rec
    return out


if __name__ == "__main__":
    a = sys.argv[1:] or [RAW / "rent.xlsx", RAW / "sales.xlsx"]
    data = parse(*a)
    (ROOT / "out").mkdir(exist_ok=True)
    (ROOT / "out" / "nsw_rent.json").write_text(json.dumps(data))
    print("rent postcodes", len(data["rent"]), data["rent_period"], "| sales postcodes", len(data["sales"]), data["sales_period"])

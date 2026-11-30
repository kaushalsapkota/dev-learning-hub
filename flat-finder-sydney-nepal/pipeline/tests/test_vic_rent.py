"""vic_rent reads the Homes Victoria layout: quarter dates, then Count / Median pairs, suburb groups joined by '-'."""
import datetime
import pathlib
import sys

import openpyxl

sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
import vic_rent  # noqa: E402


def make(tmp):
    wb = openpyxl.Workbook()
    wb.remove(wb.active)
    for title, base in (("2 bedroom flat", 500), ("3 bedroom house", 700), ("All properties", 600)):
        ws = wb.create_sheet(title)
        ws.append(["Moving annual median weekly rent for " + title])
        ws.append([])
        quarters = [datetime.datetime(2025, 3, 1), datetime.datetime(2025, 6, 1), datetime.datetime(2025, 9, 1),
                    datetime.datetime(2025, 12, 1), datetime.datetime(2026, 3, 1), datetime.datetime(2026, 6, 1)]
        hdr, sub = ["", ""], ["", ""]
        for q in quarters:
            hdr += [q, None]
            sub += ["Count", "Median"]
        ws.append(hdr)
        ws.append(sub)
        ws.append(["Inner Melbourne", "Albert Park-Middle Park-West St Kilda"] + sum([[120, base + i * 5] for i in range(6)], []))
        ws.append(["", "Carlton North"] + sum([[80, base + 50 + i * 5] for i in range(6)], []))
        ws.append(["", "Docklands"] + sum([[5, "-"] for i in range(6)], []))
        ws.append(["Group Total", ""] + [1] * 12)
    p = tmp / "mar.xlsx"
    wb.save(p)
    return p


def test_parse(tmp_path):
    d = vic_rent.parse(make(tmp_path))
    assert d["rent_period"] == "year to June 2026"
    r = d["rent"]
    # every suburb in the group gets the group's figures; 'West St Kilda' also matches 'St Kilda West'
    for k in ("albert park", "middle park", "west st kilda", "st kilda west"):
        assert r[k]["group"] == "Albert Park-Middle Park-West St Kilda"
    assert r["albert park"]["rent"]["unit"]["2"]["median"] == 525
    assert r["albert park"]["rent"]["unit"]["2"]["new_bonds"] == 120
    assert r["albert park"]["rent"]["house"]["3"]["median"] == 725
    assert r["albert park"]["rent"]["all"]["all"]["median"] == 625
    assert abs(r["albert park"]["rent"]["unit"]["2"]["yoy"] - (525 / 505 - 1)) < 1e-3   # vs June 2025
    assert r["carlton north"]["rent"]["unit"]["2"]["median"] == 575
    # a dash stays missing, never guessed
    assert r["docklands"]["rent"]["unit"]["2"]["median"] is None
    assert "group total" not in r

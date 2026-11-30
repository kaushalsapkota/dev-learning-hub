"""Flat Finder Weekly: one brief per city per week, from the built data (no estimates, every figure sourced).

usage: python weekly.py [city ...]     (default: every built city)
-> web/public/weekly/<city>.json            this week's issue
   web/public/weekly/<city>/<monday>.json   the archive (one file per week; reruns in a week replace it)
   web/public/weekly/<city>.xml             an RSS feed of the issues
   web/public/weekly/index.json             cities and their latest issue

Sections: rent watch (official rents: biggest yearly rises and falls, the cheapest 2-bedroom units near a station,
the busiest markets) or, where no rents are published (Nepal), where the homes and everyday places are; the week
ahead (public holidays; the page adds the live 7-day forecast); getting around (every line with its length, height
range and stations); 3D landmarks; new on the map (data/changelog.json); jobs, homes and transport links.
"""
import datetime
import json
import math
import os
import pathlib
import sys
import time
import urllib.request
from email.utils import format_datetime
from xml.sax.saxutils import escape
from zoneinfo import ZoneInfo

import holidays

ROOT = pathlib.Path(__file__).parent
WEB = ROOT.parent / "web" / "public"
OUT = WEB / "weekly"
CACHE = ROOT / "cache"
SITE = os.environ.get("SITE_URL", "https://kaushalsapkota.github.io/dev-learning-hub/")
STATE_NAME = {"NSW": "New South Wales", "VIC": "Victoria", "QLD": "Queensland", "WA": "Western Australia", "SA": "South Australia",
              "ACT": "Australian Capital Territory", "TAS": "Tasmania", "NT": "Northern Territory"}
RENT_SOURCES = {  # where each state publishes official rents (for states whose figures are not in the map yet)
    "VIC": ("Homes Victoria Rental Report", "https://www.dffh.vic.gov.au/publications/rental-report"),
    "QLD": ("Residential Tenancies Authority median rents", "https://www.rta.qld.gov.au/forms-resources/median-rents-quarterly-data"),
    "WA": ("Department of Communities rental data", "https://www.wa.gov.au/organisation/department-of-communities"),
    "SA": ("SA Government private rent report", "https://data.sa.gov.au/data/dataset/private-rent-report"),
    "ACT": ("ACT Government rental data", "https://www.act.gov.au/housing-planning-and-property"),
}
TRANSPORT = {
    "NSW": ("Transport for NSW trip planner", "https://transportnsw.info/trip"),
    "VIC": ("PTV journey planner", "https://www.ptv.vic.gov.au/journey"),
    "QLD": ("Translink journey planner", "https://jp.translink.com.au/plan-your-journey/journey-planner"),
    "WA": ("Transperth journey planner", "https://www.transperth.wa.gov.au/journey-planner"),
    "SA": ("Adelaide Metro journey planner", "https://www.adelaidemetro.com.au/planner"),
    "ACT": ("Transport Canberra journey planner", "https://www.transport.act.gov.au/"),
}


def monday(today):
    return today - datetime.timedelta(days=today.weekday())


def pct(v):
    return None if v is None else round(v * 100, 1)


def line_heights(city, runs):
    """Lowest and highest ground along each line (50 heights per line from Open-Meteo), cached per city."""
    f = CACHE / city / "line_heights.json"
    cache = json.loads(f.read_text()) if f.exists() else {}
    for key, coords in runs.items():
        if key in cache or len(coords) < 2:
            continue
        cum = [0.0]
        for a, b in zip(coords, coords[1:]):
            kx = 111320 * math.cos(math.radians(a[1]))
            cum.append(cum[-1] + math.hypot((b[0] - a[0]) * kx, (b[1] - a[1]) * 110540))
        pts, j = [], 0
        for k in range(50):
            d = cum[-1] * k / 49
            while j < len(cum) - 2 and cum[j + 1] < d:
                j += 1
            t = min(1, (d - cum[j]) / ((cum[j + 1] - cum[j]) or 1))
            a, b = coords[j], coords[j + 1]
            pts.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
        url = ("https://api.open-meteo.com/v1/elevation?latitude=" + ",".join(f"{p[1]:.5f}" for p in pts)
               + "&longitude=" + ",".join(f"{p[0]:.5f}" for p in pts))
        for attempt in range(4):  # Open-Meteo's free tier answers 429 to bursts: pace and retry
            try:
                time.sleep(1.5 + attempt * 6)
                e = [v for v in json.load(urllib.request.urlopen(url, timeout=60))["elevation"] if v is not None]
                cache[key] = [round(min(e)), round(max(e))]
                break
            except Exception as ex:  # noqa: BLE001 - heights are a bonus; the line still appears
                if attempt == 3:
                    print("   heights failed for", key, ex, flush=True)
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(cache))
    return cache


def rent_watch(d):
    rows = []
    for a in d["areas"]:
        r = (a.get("rent") or {}).get("all", {}).get("all") or {}
        if r.get("median"):
            rows.append((a, r))
    # NSW publishes rents per postcode: suburbs sharing one share its figures, so they are listed together
    by_pc = {}
    for a, r in rows:
        by_pc.setdefault(a.get("postcode") or a["id"], []).append((a, r))
    groups = []
    for pc, members in by_pc.items():
        members.sort(key=lambda x: -(x[0].get("homes") or 0))
        a, r = members[0]
        groups.append(({"id": a["id"], "name": a["name"], "also": [m[0]["name"] for m in members[1:]], "postcode": a.get("postcode")}, r))
    pick = lambda a, r: {**a, "median": r["median"], "yoy": pct(r.get("yoy")), "qoq": pct(r.get("qoq")), "leases": r.get("new_bonds")}  # noqa: E731
    solid = [(a, r) for a, r in groups if (r.get("new_bonds") or 0) >= 30 and r.get("yoy") is not None]
    rises = [pick(a, r) for a, r in sorted(solid, key=lambda x: -x[1]["yoy"])[:6] if r["yoy"] > 0]
    falls = [pick(a, r) for a, r in sorted(solid, key=lambda x: x[1]["yoy"])[:6] if r["yoy"] < 0]
    busiest = [pick(a, r) for a, r in sorted(groups, key=lambda x: -(x[1].get("new_bonds") or 0))[:6]]
    near_station = []
    for a in d["areas"]:
        u2 = ((a.get("rent") or {}).get("unit") or {}).get("2") or {}
        st = (a.get("near") or {}).get("train") or (a.get("near") or {}).get("light_rail")
        if u2.get("median") and st and st["m"] <= 1000:
            near_station.append({"id": a["id"], "name": a["name"], "postcode": a.get("postcode"), "median": u2["median"],
                                 "station": st.get("name"), "walk_m": st["m"], "leases": u2.get("new_bonds")})
    near_station.sort(key=lambda x: (x["median"], x["walk_m"]))
    seen, uniq = set(), []
    for x in near_station:  # one suburb per postcode (the one closest to its station)
        if x["postcode"] not in seen:
            seen.add(x["postcode"])
            uniq.append(x)
    near_station = uniq
    allr = sorted(r["median"] for _, r in rows)
    return {"period": d["rent_meta"].get("period"), "source": d["rent_meta"].get("url"), "publisher": d["rent_meta"].get("publisher"),
            "measure": d["rent_meta"].get("measure"), "suburbs": len(rows),
            "median_of_medians": allr[len(allr) // 2] if allr else None, "postcodes": len(by_pc),
            "rises": rises, "falls": falls, "cheap_2bed_near_station": near_station[:8], "busiest": busiest}


def where_homes(d):
    by_blocks = sorted((a for a in d["areas"] if a.get("apartment_blocks")), key=lambda a: -a["apartment_blocks"])[:8]
    by_life = sorted(d["areas"], key=lambda a: -sum((a.get("counts") or {}).values()))[:8]
    row = lambda a: {"id": a["id"], "name": a["name"], "muni": a.get("muni"), "blocks": a.get("apartment_blocks", 0),  # noqa: E731
                     "places": sum((a.get("counts") or {}).values())}
    return {"most_blocks": [row(a) for a in by_blocks], "most_places": [row(a) for a in by_life]}


def getting_around(city, d):
    t = d.get("transit")
    if not t:
        return None
    lines = json.loads((WEB / t["file"]).read_text())
    runs = {f["properties"]["key"]: f["geometry"]["coordinates"] for f in lines["features"] if f["properties"].get("run")}
    run_m = {f["properties"]["key"]: f["properties"].get("m") for f in lines["features"] if f["properties"].get("run")}
    heights = line_heights(city, runs)
    stations = {}
    for p in d["pois"]:
        for l in p.get("lines") or []:
            stations[(l["b"], l["m"])] = stations.get((l["b"], l["m"]), 0) + 1
    out = []
    for l in t["legend"]:
        h = heights.get(l["k"])
        out.append({**l, "km": round((run_m.get(l["k"]) or 0) / 1000, 1) or None, "low": h[0] if h else None, "high": h[1] if h else None,
                    "stations": stations.get((l["b"], l["m"]), 0)})
    hub = max((p for p in d["pois"] if p.get("lines")), key=lambda p: len(p["lines"]), default=None)
    facts = {}
    with_km = [x for x in out if x["km"]]
    if with_km:
        facts["longest"] = max(with_km, key=lambda x: x["km"])
    with_h = [x for x in out if x["high"] is not None]
    if with_h:
        facts["highest"] = max(with_h, key=lambda x: x["high"])
    if hub:
        facts["hub"] = {"name": hub["name"], "lines": hub["lines"]}
    return {"lines": out, "facts": facts}


def week_ahead(meta, start):
    country, state = meta["country"], meta.get("state")
    years = [start.year, start.year + 1]
    try:
        h = holidays.AU(subdiv=state, years=years) if country == "Australia" else holidays.NP(years=years, language="en_US")
    except Exception:  # noqa: BLE001 - an unknown subdivision falls back to national holidays
        h = holidays.AU(years=years) if country == "Australia" else {}
    soon = sorted((dt, name) for dt, name in h.items() if start <= dt <= start + datetime.timedelta(days=45))
    return {"from": start.isoformat(), "to": (start + datetime.timedelta(days=6)).isoformat(),
            "holidays": [{"date": dt.isoformat(), "name": name, "this_week": dt <= start + datetime.timedelta(days=6)} for dt, name in soon]}


def links(meta):
    name, st = meta["name"].replace(" Valley", ""), meta.get("state")
    q = urllib.request.quote
    if meta["country"] == "Australia":
        jobs = [("SEEK", f"https://www.seek.com.au/jobs/in-All-{q(name).replace('%20', '-')}-{st}"),
                ("Indeed", f"https://au.indeed.com/jobs?l={q(f'{name} {st}')}"),
                ("LinkedIn", f"https://www.linkedin.com/jobs/search/?location={q(f'{name}, {STATE_NAME.get(st, st)}, Australia')}"),
                ("Jora", f"https://au.jora.com/j?l={q(f'{name} {st}')}")]
        homes = [("realestate.com.au", f"https://www.realestate.com.au/rent/in-{q(f'{name}, {st.lower()}').replace('%20', '+')}/list-1"),
                 ("Domain", f"https://www.domain.com.au/rent/?suburb={q(name.lower())}-{st.lower()}"),
                 ("Flatmates", f"https://flatmates.com.au/rooms/{name.lower().replace(' ', '-')}")]
        move = [TRANSPORT[st]] if st in TRANSPORT else []
    else:
        jobs = [("merojob", "https://merojob.com/"), ("Kumari Job", "https://www.kumarijob.com/"), ("JobsNepal", "https://www.jobsnepal.com/"),
                ("LinkedIn", f"https://www.linkedin.com/jobs/search/?location={q(f'{name}, Nepal')}")]
        homes = [("Nepal Homes", f"https://www.nepalhomes.com/search?find_property_purpose=rent&q={q(name)}"),
                 ("Hamrobazaar", f"https://hamrobazaar.com/search?q={q(f'flat rent {name}')}")]
        move = []
    lab = lambda xs: [{"label": a, "url": b} for a, b in xs]  # noqa: E731
    return {"jobs": lab(jobs), "homes": lab(homes), "transport": lab(move)}


def build(city, changelog, models):
    d = json.loads((WEB / "data" / f"{city}.json").read_text())
    meta = d["city"]
    tz = ZoneInfo(meta.get("tz") or ("Asia/Kathmandu" if meta["country"] == "Nepal" else "Australia/Sydney"))
    today = datetime.datetime.now(tz).date()
    start = monday(today)
    has_rents = bool(d.get("rent_meta") and not d["rent_meta"].get("pending"))
    news = [c for c in changelog if c["city"] in (city, "all") and (start - datetime.date.fromisoformat(c["date"])).days <= 35]
    issue = {
        "city": city, "name": meta["name"], "country": meta["country"], "state": meta.get("state"), "currency": meta["currency"],
        "rent_period": meta["rent_period"], "area_word": meta.get("area_word", "suburb"), "center": meta["center"],
        "date": start.isoformat(), "generated": datetime.datetime.now(tz).isoformat(timespec="minutes"),
        "counts": {"areas": d["counts"]["areas"], "homes": d["counts"]["homes"], "pois": d["counts"]["pois"],
                   "areas_with_rent": d["counts"].get("areas_with_rent", 0), "lines": (d.get("transit") or {}).get("lines", 0)},
        "rents": rent_watch(d) if has_rents else None,
        "rent_source": None if has_rents or meta["country"] != "Australia" else dict(zip(("name", "url"), RENT_SOURCES.get(meta.get("state"), ("", "")))),
        "homes": None if has_rents else where_homes(d),
        "week": week_ahead(meta, start),
        "lines": getting_around(city, d),
        "landmarks": [{"id": k, "name": m["name"], "origin": m["origin"]} for k, m in models.items() if m["city"] == city],
        "new": news,
        "links": links(meta),
    }
    (OUT / city).mkdir(parents=True, exist_ok=True)
    body = json.dumps(issue, separators=(",", ":"), ensure_ascii=False)
    (OUT / city / f"{start.isoformat()}.json").write_text(body)
    past = sorted((p.stem for p in (OUT / city).glob("*.json")), reverse=True)
    issue["past"] = past
    (OUT / f"{city}.json").write_text(json.dumps(issue, separators=(",", ":"), ensure_ascii=False))
    rss(city, meta, past)
    print(f"{city}: issue {start} · rents {'yes' if has_rents else 'no'} · {len(issue['lines']['lines']) if issue['lines'] else 0} lines · "
          f"{len(issue['week']['holidays'])} holidays ahead · {len(news)} new", flush=True)
    return {"name": meta["name"], "country": meta["country"], "latest": start.isoformat(), "issues": len(past)}


def summary(i):
    parts = [f"{i['counts']['areas']:,} {i['area_word']}s mapped"]
    if i["rents"]:
        r = i["rents"]
        if r["rises"]:
            parts.append(f"biggest yearly rent rise {r['rises'][0]['name']} (+{r['rises'][0]['yoy']}%)")
        if r["cheap_2bed_near_station"]:
            c = r["cheap_2bed_near_station"][0]
            parts.append(f"cheapest 2-bed unit near a station {c['name']} (${c['median']:.0f}/wk)")
    if i["lines"]:
        parts.append(f"{len(i['lines']['lines'])} lines")
    if i["week"]["holidays"]:
        h = i["week"]["holidays"][0]
        parts.append(f"next public holiday {h['name']} ({h['date']})")
    return "; ".join(parts) + "."


def rss(city, meta, past):
    items = []
    for day in past[:20]:
        i = json.loads((OUT / city / f"{day}.json").read_text())
        when = datetime.datetime.combine(datetime.date.fromisoformat(day), datetime.time(7, 0), tzinfo=datetime.timezone.utc)
        link = f"{SITE}weekly.html#{city}/{day}"
        items.append(f"<item><title>{escape(meta['name'])} · week of {day}</title><link>{escape(link)}</link><guid>{escape(link)}</guid>"
                     f"<pubDate>{format_datetime(when)}</pubDate><description>{escape(summary(i))}</description></item>")
    (OUT / f"{city}.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel>'
        f"<title>Flat Finder Weekly · {escape(meta['name'])}</title><link>{escape(SITE)}weekly.html#{city}</link>"
        f"<description>Rents that moved, the week ahead, every line and what is new on the map in {escape(meta['name'])}.</description>"
        f"<language>en</language>{''.join(items)}</channel></rss>\n")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    changelog = json.loads((ROOT.parent / "data" / "changelog.json").read_text())
    mf = WEB / "models" / "models.json"
    models = json.loads(mf.read_text()) if mf.exists() else {}
    built = json.loads((WEB / "data" / "cities.json").read_text())
    idx_f = OUT / "index.json"
    idx = json.loads(idx_f.read_text()) if idx_f.exists() else {}
    for c in sys.argv[1:] or list(built):
        if (WEB / "data" / f"{c}.json").exists():
            idx[c] = build(c, changelog, models)
    idx_f.write_text(json.dumps(idx, ensure_ascii=False))

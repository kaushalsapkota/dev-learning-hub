"""Turn OSM public-transport route relations into map lines and per-stop line badges.

usage: python transit.py <city>   (reads cache/<city>/routes.json from fetch_extra.py) -> out/<city>_transit.json

Keeps the city's own network: Sydney Trains (T1-T9), Sydney Metro, Sydney Light Rail and the intercity lines
through Sydney; Melbourne's Metro trains, V/Line regional trains and Yarra Trams. Long-distance and heritage
services are left out. Colours are the networks' own, as tagged in OpenStreetMap.
"""
import json
import pathlib
import re
import sys

import geo

ROOT = pathlib.Path(__file__).parent


# long-distance and tourist services that only pass through a city
FAR = re.compile(r"XPT|Indian Pacific|Ghan|Overland|Spirit of|Traveltrain|Journey Beyond|Great Southern|Westlander|Inlander|"
                 r"Prospector|AvonLink|MerredinLink|Australind|Tilt Train|Kuranda|Heritage|Tourist|Steam|Puffing|Nightlink|Queensland Rail Travel", re.I)


def keep(city, t):
    ref, net, route = t.get("ref") or "", t.get("network") or "", t.get("route")
    if city == "sydney":
        return bool(re.fullmatch(r"(T\d|M\d|L\d|BMT|CCN|SCO|SHL|HUN)", ref))
    if city == "newcastle":
        return bool(re.fullmatch(r"(CCN|HUN|NLR|L\d)", ref)) or route in ("light_rail", "tram")
    if city == "wollongong":
        return bool(re.fullmatch(r"(SCO|SHL|T4)", ref))
    if city == "melbourne":
        if route == "tram":
            return bool(ref) and "Heritage" not in (t.get("name") or "")
        return net.startswith("PTV") or net == "V/Line"
    text = " ".join(t.get(k) or "" for k in ("name", "network", "operator", "service"))
    numbered = re.match(r"^(Train|Service|Tilt)\s*\d+", t.get("name") or "")  # long-distance timetable numbers ("Train 31")
    return (route in ("train", "subway", "light_rail", "tram") and not FAR.search(text) and not numbered
            and t.get("service") not in ("long_distance", "night", "tourism"))


# Melbourne station codes used in the refs of group services ("SUY=>EPH") -> the line they belong to
MEL_CODES = {"SUY": "Sunbury", "WGS": "Sunbury", "WFY": "Sunbury", "CBE": "Cranbourne", "PKM": "Pakenham",
             "EPH": "Pakenham", "WTL": "Pakenham", "WER": "Werribee", "LAV": "Werribee", "NPT": "Werribee",
             "WIL": "Williamstown", "SHM": "Sandringham", "FKN": "Frankston", "STY": "Stony Point"}
MEL_TERMINI = ("Southern Cross", "Flinders Street", "Melbourne")


# Adelaide Metro's service codes -> the line names on its maps (Gawler Central is the Gawler line's end)
ADL = {"BEL": "Belair", "FLNDRS": "Flinders", "GAW": "Gawler", "GAWC": "Gawler", "GRNG": "Grange", "NOAR": "Noarlunga",
       "OSBORN": "Osborne", "OUTHA": "Outer Harbor", "PTDOCK": "Port Dock", "SALIS": "Salisbury", "SEAFRD": "Seaford",
       "BTANIC": "Botanic", "FESTVL": "Festival", "GLNELG": "Glenelg"}


def line_keys(city, t):
    """The line(s) a route relation belongs to, as (key, badge, label); both directions and all variants together."""
    route, ref, name = t.get("route"), (t.get("ref") or "").strip(), t.get("name") or ""
    if city == "adelaide" and ref in ADL:
        n = ADL[ref]
        return [(f"{route} {n}", n, f"{n} {'tram' if route == 'tram' else 'line'}")]
    if route == "tram":
        return [(f"tram {ref}", ref, f"Tram {ref}")]
    if city in ("sydney", "newcastle", "wollongong") and ref:
        return [(f"{route} {ref}", ref, name.split(":")[0].strip() or ref)]
    if city != "melbourne":
        # elsewhere: one line per route name, directions and variants together ("Ferny Grove Line: Roma St => Ferny Grove")
        head = re.sub(r"\s*\(.*\)$", "", name.split(":")[0].strip())
        head = re.split(r"\s*(?:=>|->|→)\s*", head)[0].strip()
        label = re.sub(r"\s+(Line|line|Railway|Service)$", "", head) or ref or route
        badge = ref if ref and len(ref) <= 4 else label
        return [(f"{route} {label}", badge, label)]
    head = name.split(":")[0].strip()
    if head in ("Metro Tunnel", "Cross City", "Cross City Group"):
        names = sorted({MEL_CODES[c] for c in re.findall(r"[A-Z]{3}", ref) if c in MEL_CODES})
        if not names:
            by_name = {"Sunbury": "Sunbury", "Watergardens": "Sunbury", "West Footscray": "Sunbury", "Cranbourne": "Cranbourne",
                       "Pakenham": "Pakenham", "Dandenong": "Pakenham", "Westall": "Pakenham", "Werribee": "Werribee",
                       "Williamstown": "Williamstown", "Sandringham": "Sandringham"}
            names = sorted({v for k, v in by_name.items() if k in name}) or [head]
        return [(f"{route} {n}", n, n) for n in names]
    if head.startswith("V/Line") or head.startswith("Melbourne - "):
        ends = re.split(r"\s*(?:=>|->| - )\s*", name.split(":")[-1])
        ends = [re.sub(r"\s+via\s+.*$", "", e).strip() for e in ends]
        head = next((e for e in reversed(ends) if e and e not in MEL_TERMINI), head)
    if "Racecourse" in name:
        head = "Flemington Racecourse"
    label = re.sub(r"\s*\(.*\)$", "", head)
    label = re.split(r"\s*(?:=>|->)\s*", label)[0].strip()
    label = re.sub(r"\s+(Line|Group)$", "", label) or ref
    return [(f"{route} {label}", label, label)]


PALETTE = ["#e4572e", "#2e86ab", "#76b041", "#a23b72", "#f18f01", "#3b1f2b", "#17bebb", "#c73e1d", "#6a4c93", "#1982c4"]


def fallback_colour(key, route):
    """Lines OpenStreetMap gives no colour still get a distinct, stable one."""
    if route == "tram":
        return "#78be20"
    return PALETTE[sum(map(ord, key)) % len(PALETTE)]


def mode_of(t):
    return {"subway": "metro", "light_rail": "light_rail", "tram": "tram"}.get(t.get("route"), "train")


def stitch(ways):
    """Chain a route's ways (in member order) into continuous pieces; return the longest piece and its length in metres."""
    pieces, cur, single = [], None, False
    for w in ways:
        if len(w) < 2:
            continue
        if cur is None:
            cur, single = list(w), True
            continue
        if cur[-1] == w[0]:
            cur += w[1:]
        elif cur[-1] == w[-1]:
            cur += w[-2::-1]
        elif single and cur[0] == w[0]:
            cur = cur[::-1] + w[1:]
        elif single and cur[0] == w[-1]:
            cur = cur[::-1] + w[-2::-1]
        else:
            pieces.append(cur)
            cur, single = list(w), True
            continue
        single = False
    if cur:
        pieces.append(cur)
    if not pieces:
        return [], 0
    def length(p):
        return sum(geo.dist_m(p[i - 1], p[i]) for i in range(1, len(p)))
    best = max(pieces, key=length)
    return best, length(best)


def build(city):
    rels = json.loads((ROOT / "cache" / city / "routes.json").read_text())["elements"]
    lines = {}   # key -> {badge, label, colour, mode, ways: {id: coords}}
    stops = []
    for r in rels:
        t = r.get("tags", {})
        if not keep(city, t):
            continue
        colour = t.get("colour") or fallback_colour(line_keys(city, t)[0][0], t.get("route"))
        ordered = [[(round(p["lon"], 6), round(p["lat"], 6)) for p in m["geometry"]] for m in r.get("members", [])
                   if m["type"] == "way" and m.get("geometry") and not (m.get("role") or "").startswith("platform")]
        run, run_m = stitch(ordered)
        for key, badge, label in line_keys(city, t):
            L = lines.setdefault(key, {"badge": badge, "label": label, "colour": colour, "mode": mode_of(t), "ways": {}, "run": [], "run_m": 0})
            if run_m > L["run_m"]:
                L["run"], L["run_m"] = run, run_m
            for m in r.get("members", []):
                if m["type"] == "way" and m.get("geometry") and not (m.get("role") or "").startswith("platform"):
                    L["ways"][m["ref"]] = [(round(p["lon"], 6), round(p["lat"], 6)) for p in m["geometry"]]
                elif m["type"] == "node" and (m.get("role") or "").startswith("stop") and m.get("lat") is not None:
                    stops.append({"lng": round(m["lon"], 6), "lat": round(m["lat"], 6), "key": key})
    feats = []
    for key, L in lines.items():
        for wid, coords in L["ways"].items():
            pts = geo.simplify(coords, 0.00003) if len(coords) > 6 else [[x, y] for x, y in coords]
            if len(pts) < 2:
                continue
            feats.append({"type": "Feature", "properties": {"key": key, "badge": L["badge"], "colour": L["colour"], "mode": L["mode"]},
                          "geometry": {"type": "LineString", "coordinates": pts}})
    # one continuous run per line, for the moving trains (drawn by no line layer)
    for key, L in lines.items():
        if len(L["run"]) > 1:
            pts = geo.simplify(L["run"], 0.00004) if len(L["run"]) > 6 else [list(p) for p in L["run"]]
            feats.append({"type": "Feature", "properties": {"key": key, "colour": L["colour"], "mode": L["mode"], "run": 1, "m": round(L["run_m"])},
                          "geometry": {"type": "LineString", "coordinates": pts}})
    # one badge list per stop position
    by_pos = {}
    for s in stops:
        k = (round(s["lng"], 4), round(s["lat"], 4))
        e = by_pos.setdefault(k, {"lng": s["lng"], "lat": s["lat"], "keys": set()})
        e["keys"].add(s["key"])
    badges = {key: {"b": L["badge"], "c": L["colour"], "m": L["mode"], "n": L["label"]} for key, L in lines.items()}
    out = {"lines": {"type": "FeatureCollection", "features": feats},
           "stops": [{"lng": e["lng"], "lat": e["lat"], "keys": sorted(e["keys"])} for e in by_pos.values()],
           "badges": badges}
    (ROOT / "out").mkdir(exist_ok=True)
    (ROOT / "out" / f"{city}_transit.json").write_text(json.dumps(out, separators=(",", ":")))
    print(city, len(lines), "lines,", len(feats), "segments,", len(out["stops"]), "stop positions")
    for key, L in sorted(lines.items()):
        print("  ", key, L["colour"], len(L["ways"]), "ways, run", round(L["run_m"] / 1000, 1), "km")


if __name__ == "__main__":
    for c in sys.argv[1:]:
        build(c)

"""Turn cached OSM + rent data into the web app's data files.

usage: python build.py <city> [...]   -> ../web/public/data/<city>.json, <city>-areas.geojson, <city>-homes.csv, <city>-areas.csv, cities.json

Rules (same spirit as the original Flat Finder): every number keeps its source, nothing is estimated.
Where a source has no number (suppressed NSW cells, Nepal rents), the field stays empty and the app says so.
"""
import csv
import datetime
import json
import math
import pathlib
import re
import statistics
import sys
from collections import Counter, defaultdict

import geo
import verified

ROOT = pathlib.Path(__file__).parent
CACHE = ROOT / "cache"
WEB = ROOT.parent / "web" / "public" / "data"
CITIES = json.loads((ROOT.parent / "data" / "cities.json").read_text())
OSM = "https://www.openstreetmap.org/"

# ---------- classify points of interest ----------
KINDS = {
    "train": "Train / metro station", "light_rail": "Light rail stop", "ferry": "Ferry wharf", "bus_station": "Bus station",
    "bus_stop": "Bus stop", "park": "Park", "beach": "Beach", "playground": "Playground", "school": "School",
    "kindergarten": "Kindergarten / childcare", "uni": "University / college", "hospital": "Hospital", "clinic": "Clinic / GP",
    "pharmacy": "Pharmacy", "supermarket": "Supermarket", "mall": "Shopping centre", "convenience": "Convenience store",
    "food": "Cafe / restaurant", "gym": "Gym / pool / sports", "bank": "Bank / ATM", "police": "Police",
    "library": "Library", "worship": "Temple / place of worship", "fuel": "Fuel",
}
# kinds shipped to the browser as map markers (the rest are only counted / measured)
MARKERS = {"train", "light_rail", "ferry", "bus_station", "park", "beach", "school", "uni", "hospital", "supermarket", "mall"}
# kinds every home gets a "nearest" distance for
NEAREST = ["train", "light_rail", "ferry", "bus_stop", "bus_station", "park", "beach", "school", "kindergarten", "uni",
           "hospital", "clinic", "pharmacy", "supermarket", "mall", "gym", "food", "bank"]


def poi_kind(t):
    a, s, l, r = t.get("amenity"), t.get("shop"), t.get("leisure"), t.get("railway")
    if r in ("station", "halt") or (t.get("public_transport") == "station" and t.get("train") == "yes") or t.get("station") in ("subway", "train"):
        if t.get("station") == "light_rail" or t.get("light_rail") == "yes" and t.get("train") != "yes":
            return "light_rail"
        if t.get("usage") == "tourism" or t.get("railway:preserved") == "yes":
            return None
        return "train"
    if r == "tram_stop" or t.get("station") == "light_rail":
        return "light_rail"
    if t.get("public_transport") == "station" and t.get("bus") == "yes":
        return "bus_station"
    if a == "ferry_terminal":
        return "ferry"
    if a == "bus_station":
        return "bus_station"
    if t.get("highway") == "bus_stop":
        return "bus_stop"
    if t.get("natural") == "beach":
        return "beach"
    if l == "park":
        return "park"
    if l == "playground":
        return "playground"
    if l in ("fitness_centre", "sports_centre", "swimming_pool"):
        return "gym"
    if a == "school":
        return "school"
    if a == "kindergarten":
        return "kindergarten"
    if a in ("college", "university"):
        return "uni"
    if a == "hospital":
        return "hospital"
    if a in ("clinic", "doctors"):
        return "clinic"
    if a in ("pharmacy", "police", "library"):
        return a
    if s in ("supermarket", "department_store"):
        return "supermarket"
    if s == "mall":
        return "mall"
    if s == "convenience":
        return "convenience"
    if a in ("cafe", "restaurant", "fast_food"):
        return "food"
    if a in ("bank", "atm"):
        return "bank"
    if a == "place_of_worship":
        return "worship"
    if a == "fuel":
        return "fuel"
    return None


def center(el):
    c = el.get("center") or ({"lat": el["lat"], "lon": el["lon"]} if "lat" in el else None)
    return (round(c["lon"], 6), round(c["lat"], 6)) if c else None


def en_name(t):
    return t.get("name:en") or t.get("int_name") or t.get("name")


# extra Overpass fetches that widen a city beyond its .pbf extract (fetch_extra.py): Greater Sydney's west, south and north
OUTER = ["bluemountains", "hawkesbury", "centralcoast", "wollondilly"]
EXTRA = {"areas": ["x_areas"] + [f"x_areas_{p}" for p in OUTER], "munis": ["x_munis", "x_munis_outer"],
         "homes": ["x_homes_west", "x_homes_south", "x_homes_north"] + [f"x_homes_{p}" for p in OUTER],
         "pois": ["x_pois_west", "x_pois_south", "x_pois_north"] + [f"x_pois_{p}" for p in OUTER]}


def load(city, name):
    """A cache file's elements, merged with any wider fetches of the same kind (one copy of each OSM element)."""
    els, seen = [], {}
    for part in [name] + EXTRA.get(name, []):
        f = CACHE / city / f"{part}.json"
        if not f.exists():
            continue
        for el in json.loads(f.read_text())["elements"]:
            k = (el["type"], el["id"])
            if k not in seen:
                seen[k] = len(els)
                els.append(el)
            elif part.startswith("x_") and name in ("areas", "munis"):
                els[seen[k]] = el  # Overpass outlines are whole; an extract clips the ones crossing its edge
    return els


def norm_name(n):
    n = re.sub(r"[\u2019']", "", (n or "").upper())
    n = re.sub(r"^SAINT ", "ST ", n)
    return re.sub(r"\s+", " ", n).strip()


# ---------- areas ----------
def build_areas(city, nepal):
    areas = []
    for el in load(city, "areas"):
        t = el.get("tags", {})
        rings = geo.rings_from_relation(el)
        if not rings:
            continue
        name = en_name(t) or f"Area {el['id']}"
        outer = max(rings, key=geo.area_m2)
        c = geo.centroid(outer)
        areas.append({
            "id": f"a{el['id']}", "osm": f"relation/{el['id']}", "name": name, "name_local": t.get("name") if t.get("name") != name else None,
            "postcode": t.get("postal_code"), "rings": rings, "bbox": geo.bbox(rings), "lng": round(c[0], 5), "lat": round(c[1], 5),
            "area_km2": round(sum(geo.area_m2(r) for r in rings) / 1e6, 2), "wikipedia": t.get("wikipedia"),
        })
    # municipality / council each area belongs to (outlines when we have them, else centre points)
    munis = []
    for m in load(city, "munis"):
        rings = geo.rings_from_relation(m) if m.get("members") else []
        if center(m) or rings:
            munis.append({"name": en_name(m["tags"]), "c": center(m) or geo.centroid(rings[0]), "rings": rings})
    # postcodes: OSM suburb tag if present, else the most common addr:postcode mapped inside the suburb
    grid = AreaGrid(areas)
    votes = defaultdict(Counter)
    for el in load(city, "postcodes"):
        pt = center(el)
        a = find_area(pt, grid) if pt else None
        pc = (el["tags"].get("addr:postcode") or "").strip()
        if a and re.fullmatch(r"\d{4}", pc):
            votes[a["id"]][pc] += 1
    # official postcodes from NSW Spatial Services' suburb boundaries (fetched once into cache/<city>/nsw_suburbs.json)
    off = CACHE / city / "nsw_suburbs.json"
    if off.exists():
        byname = defaultdict(list)
        for f in json.loads(off.read_text()).get("features", []):
            at, c = f["attributes"], f.get("centroid") or {}
            if at.get("postcode") and "x" in c:
                byname[norm_name(at["suburbname"])].append(((c["x"], c["y"]), int(at["postcode"])))
        n_off = 0
        for a in areas:
            cands = byname.get(norm_name(a["name"]))
            if cands:
                c, pc = min(cands, key=lambda x: geo.dist_m(x[0], (a["lng"], a["lat"])))
                if geo.dist_m(c, (a["lng"], a["lat"])) < 15000:
                    a["postcode"], a["postcode_from"] = f"{pc:04d}", "official suburb boundary, NSW Spatial Services"
                    n_off += 1
        print(f"  official postcodes for {n_off} of {len(areas)} suburbs", flush=True)
    for a in areas:
        if not a.get("postcode") and votes[a["id"]]:
            pc, n = votes[a["id"]].most_common(1)[0]
            a["postcode"], a["postcode_from"] = pc, f"most common of {sum(votes[a['id']].values())} mapped addresses ({n})"
    return areas, munis


def find_area(pt, grid):
    for a in grid.near(pt, 2):
        b = a["bbox"]
        if b[0] <= pt[0] <= b[2] and b[1] <= pt[1] <= b[3] and any(geo.point_in_ring(pt, r) for r in a["rings"]):
            return a
    return None


class AreaGrid:
    def __init__(self, areas, cell=0.02):
        self.cell, self.cells = cell, defaultdict(list)
        for a in areas:
            b = a["bbox"]
            for x in range(int(math.floor(b[0] / cell)), int(math.floor(b[2] / cell)) + 1):
                for y in range(int(math.floor(b[1] / cell)), int(math.floor(b[3] / cell)) + 1):
                    self.cells[(x, y)].append(a)

    def near(self, pt, _r=0):
        return self.cells.get((int(math.floor(pt[0] / self.cell)), int(math.floor(pt[1] / self.cell))), [])


# ---------- homes ----------
HOUSING = re.compile(r"(apart|appart|homes?\b|colony|residen|tower|height|housing|enclave|villa|city|complex|quarter|quater|flats?\b|court|garden|park|hights|niketan|awas|aawas|abas|basti|township)", re.I)
PERSONAL = re.compile(r"(\bhome\b|'s\b|_|\bof\b|proposed|damage|residence|niwas|niwash|nivas|sadan|'s\s+(house|home)|\bhouse\b|\bresidence\b|ghar\b)", re.I)


def home_kind(t):
    if t.get("building") == "apartments":
        return "Apartment building"
    if t.get("building") == "residential":
        return "Residential building"
    if t.get("building") == "house":
        return "House"
    if t.get("residential") == "gated":
        return "Gated community"
    if t.get("landuse") == "residential":
        return "Housing area / colony"
    return "Residential"


def levels(t):
    for k in ("building:levels", "levels"):
        v = t.get(k)
        if v:
            m = re.match(r"\d+(\.\d+)?", str(v))
            if m:
                return float(m.group())
    return None


def height_m(t):
    try:
        if t.get("height"):
            return float(str(t["height"]).split()[0])
    except ValueError:
        pass
    lv = levels(t)
    return lv * 3.66 if lv else None  # same rule as OpenMapTiles render_height, so our blocks line up with the world's buildings


def geom_ring(el):
    g = el.get("geometry")
    if not g:
        return None
    r = [[round(p["lon"], 6), round(p["lat"], 6)] for p in g]
    return r if len(r) >= 4 else None


def square(lng, lat, half_m):
    dy = half_m / 111320
    dx = half_m / (111320 * math.cos(math.radians(lat)))
    return [[round(lng - dx, 6), round(lat - dy, 6)], [round(lng + dx, 6), round(lat - dy, 6)], [round(lng + dx, 6), round(lat + dy, 6)],
            [round(lng - dx, 6), round(lat + dy, 6)], [round(lng - dx, 6), round(lat - dy, 6)]]


def address(t):
    hn, st = t.get("addr:housenumber"), t.get("addr:street")
    parts = [f"{hn} {st}" if hn and st else st, t.get("addr:suburb") or t.get("addr:city")]
    return ", ".join(p for p in parts if p) or None


def build(city):
    cfg = CITIES[city]
    nepal = cfg["country"] == "Nepal"
    print("build", city, flush=True)
    areas, munis = build_areas(city, nepal)
    flt = re.compile(cfg["area_filter"]) if cfg.get("area_filter") else None
    city_center, city_zoom = cfg["center"], cfg["zoom"]
    if flt:
        # keep only this municipality's wards (neighbouring towns share the download box)
        areas = [a for a in areas if flt.search(a["name"])]
        if not areas:
            raise SystemExit(f"{city}: no areas match {cfg['area_filter']}")
        xs = [p[0] for a in areas for r in a["rings"] for p in r]
        ys = [p[1] for a in areas for r in a["rings"] for p in r]
        city_center = [round((min(xs) + max(xs)) / 2, 4), round((min(ys) + max(ys)) / 2, 4)]
        span = max(max(xs) - min(xs), (max(ys) - min(ys)) * 1.3)
        city_zoom = round(max(10.5, min(14.0, math.log2(360 / span) + 1.3)), 1)  # fits the wards in a ~1000 px wide map
    grid = AreaGrid(areas)

    # neighbourhood names inside each area (Nepal wards are numbered; tole names make them findable)
    for el in load(city, "places"):
        pt = center(el)
        a = find_area(pt, grid) if pt else None
        if a:
            a.setdefault("places", []).append(en_name(el["tags"]))

    # points of interest
    pois = []
    for el in load(city, "pois"):
        pt = center(el)
        k = poi_kind(el.get("tags", {}))
        if pt and k:
            pois.append({"k": k, "name": en_name(el["tags"]), "lng": pt[0], "lat": pt[1], "osm": f"{el['type']}/{el['id']}"})
    pois = dedupe_stations(pois)
    by_kind = defaultdict(list)
    for p in pois:
        by_kind[p["k"]].append(p)
    pgrid = {k: geo.Grid(v, lambda p: (p["lng"], p["lat"])) for k, v in by_kind.items()}

    # homes
    homes, seen = [], set()
    for el in load(city, "homes"):
        t, pt = el.get("tags", {}), center(el)
        if not pt:
            continue
        key = (el["type"], el["id"])
        if key in seen:
            continue
        seen.add(key)
        name = en_name(t)
        kind = home_kind(t)
        if kind == "House":
            continue  # single private houses are not flats, and their OSM names are often the owner's family name
        if name and nepal and not HOUSING.search(name):
            name = None  # Nepal OSM often names a building after its owner; show only project names
        if name and PERSONAL.search(name):
            name = None  # "<family> niwas", "X's house": keep the building, drop the private name
        lv = levels(t)
        if kind == "Residential building" and not nepal and (lv or 0) < 3:
            continue  # houses tagged 'residential'; Sydney only keeps multi-storey blocks
        a = find_area(pt, grid)
        if flt and not a:
            continue  # outside this city's wards
        homes.append({"id": f"h{el['type'][0]}{el['id']}", "osm": f"{el['type']}/{el['id']}", "name": name, "addr": address(t),
                      "kind": kind, "levels": lv, "lng": pt[0], "lat": pt[1], "area": a["id"] if a else None,
                      "year": t.get("start_date") or t.get("building:year") or t.get("construction_date"),
                      "operator": t.get("operator") or t.get("brand") or t.get("developer"),
                      "units": num(t.get("building:flats") or t.get("flats")), "website": t.get("website") or t.get("contact:website"),
                      "height": height_m(t), "outline": el.get("outline") or geom_ring(el)})
    named = {"train", "light_rail", "ferry", "bus_station", "park", "beach", "supermarket", "mall", "school", "uni", "hospital"}
    for h in homes:
        h["near"] = {k: (v if k in named and v["name"] else {"m": v["m"]}) for k, v in nearest(h, pgrid).items()}
    print(f"  {len(areas)} areas, {len(homes)} homes, {len(pois)} pois", Counter(p['k'] for p in pois).most_common(), flush=True)

    # rents and sales
    state = cfg.get("state")
    rent, rent_meta = None, None
    if state == "NSW":
        rent = json.loads((ROOT / "out" / "nsw_rent.json").read_text())
        rent_meta = {"name": "NSW Rent and Sales Report", "publisher": "NSW Government, DCJ", "url": rent["source"], "basis": "postcode",
                     "period": rent["rent_period"], "sales_period": rent["sales_period"],
                     "measure": "median weekly rent of new bonds lodged with NSW Fair Trading", "has_quartiles": True}
    elif state == "VIC":
        vf = ROOT / "out" / "vic_rent.json"
        if vf.exists():
            rent = json.loads(vf.read_text())
            rent_meta = {"name": "Rental Report", "publisher": "Homes Victoria (DFFH)", "url": rent["source"], "basis": "suburb",
                         "period": rent["rent_period"], "sales_period": rent.get("sales_period"),
                         "measure": "moving annual median weekly rent of new lettings", "has_quartiles": False}
        else:
            rent_meta = {"pending": True, "name": "Rental Report", "publisher": "Homes Victoria (DFFH)",
                         "url": "https://www.dffh.vic.gov.au/publications/rental-report", "basis": "suburb"}
    vrows = verified.load(city)
    out_areas = []
    poi_by_area = defaultdict(Counter)
    for p in pois:
        a = find_area((p["lng"], p["lat"]), grid)
        if a:
            poi_by_area[a["id"]][p["k"]] += 1
    homes_by_area = defaultdict(list)
    for h in homes:
        if h["area"]:
            homes_by_area[h["area"]].append(h)

    for a in areas:
        hs = homes_by_area.get(a["id"], [])
        muni = nearest_muni(a, munis)
        rec = {"id": a["id"], "name": a["name"], "name_local": a.get("name_local"), "muni": muni, "postcode": a.get("postcode"), "postcode_from": a.get("postcode_from"),
               "lng": a["lng"], "lat": a["lat"], "area_km2": a["area_km2"], "osm": a["osm"], "wikipedia": a.get("wikipedia"),
               "places": sorted(set(p for p in a.get("places", []) if p))[:12],
               "homes": len(hs), "apartment_blocks": sum(1 for h in hs if h["kind"] == "Apartment building"),
               "tallest": max((h["levels"] or 0 for h in hs), default=0) or None,
               "counts": dict(poi_by_area.get(a["id"], {})), "near": nearest(a, pgrid)}
        if rent and state == "NSW" and a.get("postcode"):
            rec["rent"] = rent["rent"].get(a["postcode"])
            rec["sales"] = rent["sales"].get(a["postcode"])
        elif rent and state == "VIC":
            key = suburb_key(a["name"])
            if key in rent["rent"]:
                rec["rent"], rec["rent_group"] = rent["rent"][key]["rent"], rent["rent"][key]["group"]
            if key in rent.get("sales", {}):
                rec["sales"] = rent["sales"][key]
        rec["verified"] = [v for v in vrows if v.get("area") in (a["name"], a["id"])]
        out_areas.append(rec)

    city_meta = {"id": city, **{k: cfg[k] for k in ("name", "country", "currency", "rent_period", "area_word")},
                 "center": city_center, "zoom": city_zoom, "state": state, "tz": cfg.get("tz")}
    kinds = dict(KINDS)
    if state in ("VIC", "SA"):  # Melbourne's and Adelaide's light rail is trams
        kinds["light_rail"] = "Tram stop"
    sources = [{"name": "OpenStreetMap contributors (ODbL)", "url": "https://www.openstreetmap.org/copyright",
                "what": "suburb/ward outlines, buildings, housing areas, stations, parks, schools, hospitals, shops"}]
    if rent_meta and not rent_meta.get("pending"):
        sources.append({"name": f"{rent_meta['publisher']}, {rent_meta['name']}", "url": rent_meta["url"],
                        "what": f"{rent_meta['measure']} by {rent_meta['basis']}, home type and bedrooms ({rent_meta['period']})"
                                + (f"; median sale prices ({rent_meta['sales_period']})" if rent_meta.get("sales_period") else "")})
    if vrows:
        sources.append({"name": "Verified research rows", "url": f"data/verified/{city}.json", "what": f"{len(vrows)} rows checked by hand"})
    data = {
        "city": city_meta, "generated": datetime.date.today().isoformat(), "sources": sources,
        "rent_meta": rent_meta,
        "kinds": kinds, "areas": out_areas,
        "homes": [{k: v for k, v in h.items() if v not in (None, "", [], {}) and k not in ("outline", "height")} for h in homes],
        "pois": [p for p in pois if p["k"] in MARKERS and (p["name"] or p["k"] in ("train", "light_rail", "ferry", "beach"))],
        "verified": vrows,
        "counts": {"areas": len(out_areas), "homes": len(homes), "pois": len(pois),
                   "areas_with_rent": sum(1 for a in out_areas if a.get("rent")), "poi_kinds": dict(Counter(p["k"] for p in pois))},
    }
    WEB.mkdir(parents=True, exist_ok=True)
    (WEB / f"{city}.json").write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))
    feats = [{"type": "Feature", "id": i, "properties": {"id": a["id"], "name": a["name"]},
              "geometry": {"type": "MultiPolygon", "coordinates": [[geo.simplify(r, 0.00012)] for r in a["rings"]]}}
             for i, a in enumerate(areas)]
    (WEB / f"{city}-areas.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": feats}, separators=(",", ":")))
    write_shapes(city, homes)
    write_transit(city, data)
    events = build_events(out_areas, homes, rent_meta)
    data["events"] = events
    (WEB / f"{city}.json").write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))
    write_csvs(city, out_areas, homes, rent is not None)
    print("  wrote", WEB / f"{city}.json", round((WEB / f"{city}.json").stat().st_size / 1e6, 1), "MB", flush=True)
    import pack  # a smaller file for the browser: compact distances, the research log in its own file
    pack.pack(city)
    return city_meta


def grow(ring, metres):
    """Push every vertex of a footprint about `metres` away from its centre (no z-fighting with the basemap's building)."""
    n = len(ring) - 1 if ring[0] == ring[-1] else len(ring)
    cx = sum(p[0] for p in ring[:n]) / n
    cy = sum(p[1] for p in ring[:n]) / n
    kx, ky = 111320 * math.cos(math.radians(cy)), 110540
    out = []
    for x, y in ring:
        dx, dy = (x - cx) * kx, (y - cy) * ky
        d = math.hypot(dx, dy) or 1
        f = (d + metres) / d
        out.append([round(cx + dx * f / kx, 7), round(cy + dy * f / ky, 7)])
    return out


def write_shapes(city, homes):
    """3D footprints: real OSM outlines where mapped, else a small square marked approximate. Shapes are visual only."""
    feats = []
    for h in homes:
        ring = h.get("outline")
        approx = False
        landuse = h["kind"] in ("Housing area / colony", "Gated community")
        if not ring or len(ring) < 4:
            if landuse:
                continue
            ring, approx = square(h["lng"], h["lat"], 9), True
        if ring[0] != ring[-1]:
            ring = ring + [ring[0]]
        ring = geo.simplify([tuple(p) for p in ring], 0.000008) if len(ring) > 12 else [[round(x, 6), round(y, 6)] for x, y in ring]
        hgt = h.get("height") or (h["levels"] * 3.66 if h.get("levels") else (6 if h["kind"] == "House" else 12))
        if not landuse:
            ring = grow(ring, 0.6)  # sit just outside the basemap's copy of the same building
            hgt += 0.6
        feats.append({"type": "Feature", "properties": {"id": h["id"], "role": "site" if landuse else "bld", "h": round(min(hgt, 320), 1),
                                                         "approx": 1 if approx else 0},
                      "geometry": {"type": "Polygon", "coordinates": [ring]}})
    (WEB / f"{city}-shapes.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": feats}, separators=(",", ":")))
    print("  shapes", len(feats), round((WEB / f"{city}-shapes.geojson").stat().st_size / 1e6, 1), "MB", flush=True)


def write_transit(city, data):
    """Train / metro / light-rail / tram lines (from transit.py) as a map layer, and line badges on each station."""
    f = ROOT / "out" / f"{city}_transit.json"
    if not f.exists():
        return
    t = json.loads(f.read_text())
    (WEB / f"{city}-lines.geojson").write_text(json.dumps(t["lines"], separators=(",", ":")))
    stops = t["stops"]
    grid = geo.Grid(stops, lambda s: (s["lng"], s["lat"]))
    order = {k: i for i, k in enumerate(sorted(t["badges"], key=lambda k: (t["badges"][k]["m"] != "train", t["badges"][k]["b"])))}
    n = 0
    for p in data["pois"]:
        if p["k"] not in ("train", "light_rail"):
            continue
        keys = set()
        for s in grid.near((p["lng"], p["lat"]), 1):
            if geo.dist_m((p["lng"], p["lat"]), (s["lng"], s["lat"])) <= 220:
                keys.update(s["keys"])
        if keys:
            p["lines"] = [{"b": t["badges"][k]["b"], "c": t["badges"][k]["c"], "m": t["badges"][k]["m"]} for k in sorted(keys, key=lambda k: order[k])][:10]
            n += 1
    data["transit"] = {"lines": len(t["badges"]), "file": f"data/{city}-lines.geojson",
                       "legend": sorted(({"k": k, "b": v["b"], "c": v["c"], "m": v["m"], "n": v["n"]} for k, v in t["badges"].items()),
                                         key=lambda v: (v["m"] != "train", v["m"], v["b"].zfill(4) if v["b"].isdigit() else v["b"]))}
    print(f"  transit: {len(t['badges'])} lines, badges on {n} stations")


def build_events(areas, homes, rent_meta):
    """Research-log lines. Every line is a fact already in the data, with its source link. Nothing invented."""
    ev = []
    osm = "https://www.openstreetmap.org/"
    for a in areas:
        sid = a["id"]
        ev.append({"sid": sid, "step": "Outline read", "finding": f"{a['area_km2']} km²" + (f" · {a['muni']}" if a.get("muni") else ""), "url": osm + a["osm"]})
        if a.get("postcode") and a.get("postcode_from"):
            ev.append({"sid": sid, "step": "Postcode matched", "finding": f"{a['postcode']} · {a['postcode_from']}", "url": osm + a["osm"]})
        if a["homes"]:
            ev.append({"sid": sid, "step": "Buildings counted", "finding": f"{a['homes']} blocks and housing areas" + (f", tallest {int(a['tallest'])} floors" if a.get("tallest") else ""), "url": osm + a["osm"]})
        n = a["near"].get("train") or a["near"].get("bus_station")
        if n:
            ev.append({"sid": sid, "step": "Nearest station", "finding": f"{n['name'] or 'unnamed'} · {n['m']} m", "url": osm + a["osm"]})
        r = (a.get("rent") or {}).get("unit") or {}
        for b, lbl in (("1", "1 bed"), ("2", "2 bed"), ("3", "3 bed")):
            if (r.get(b) or {}).get("median"):
                x = r[b]
                ev.append({"sid": sid, "step": f"Rent read · {lbl} unit", "finding": f"${int(x['median'])}/wk median" + (f" · {int(x['new_bonds'])} new leases" if x.get("new_bonds") else ""),
                           "url": rent_meta["url"], "verified": True})
        s = (a.get("sales") or {}).get("unit")
        if s:
            ev.append({"sid": sid, "step": "Sales read · units", "finding": f"${s['median'] / 1e3:,.0f}k median" + (f" · {int(s['count'])} sales" if s.get("count") else ""), "url": rent_meta["url"], "verified": True})
        for v in a.get("verified") or []:
            ev.append({"sid": sid, "step": "Verified listing", "finding": f"{v.get('bedrooms', '')} bed · {v.get('rent')} {v.get('currency', '')}/{v.get('period', '')}", "url": v["source"], "verified": True})
    return ev


def suburb_key(name):
    """Normalised suburb name for joining official tables to OSM outlines ('St Kilda East' == 'ST KILDA EAST')."""
    return re.sub(r"[^a-z0-9]+", " ", (name or "").lower().replace("saint ", "st ")).strip()


def num(v):
    try:
        return int(str(v).strip())
    except (TypeError, ValueError):
        return None


def dedupe_stations(pois):
    """OSM often has several nodes per station (platforms, entrances); keep one per name within 400 m."""
    out, kept = [], defaultdict(list)
    for p in pois:
        if p["k"] in ("train", "light_rail", "ferry", "bus_station") and p["name"]:
            key = (p["k"], re.sub(r"\b(station|railway|metro|light rail|wharf|platform \d+)\b", "", p["name"].lower()).strip())
            if any(geo.dist_m((p["lng"], p["lat"]), (q["lng"], q["lat"])) < 400 for q in kept[key]):
                continue
            kept[key].append(p)
        out.append(p)
    return out


def nearest(item, pgrid):
    pt = (item["lng"], item["lat"])
    res = {}
    for k in NEAREST:
        g = pgrid.get(k)
        if not g:
            continue
        best = None
        for r in (1, 3, 8):
            for p in g.near(pt, r):
                d = geo.dist_m(pt, (p["lng"], p["lat"]))
                if best is None or d < best[0]:
                    best = (d, p)
            if best and best[0] < r * 900:
                break
        if best and best[0] <= 8000:
            res[k] = {"m": int(round(best[0], -1)), "name": best[1]["name"]}
    return res


def nearest_muni(a, munis):
    m = re.match(r"(.+?)-\d+$", a["name"])
    if m:  # Nepal ward names are "<Municipality>-<ward>"
        return m.group(1)
    pt = (a["lng"], a["lat"])
    for mu in munis:
        if mu["rings"] and any(geo.point_in_ring(pt, r) for r in mu["rings"]):
            return mu["name"]
    if any(mu["rings"] for mu in munis):
        return None  # outlines exist but none contains it (council cut off at the data edge): say nothing rather than guess
    best = None
    for mu in munis:
        n, c = mu["name"], mu["c"]
        d = geo.dist_m(pt, c)
        if best is None or d < best[0]:
            best = (d, n)
    return best[1] if best else None


def write_csvs(city, areas, homes, has_rent):
    with open(WEB / f"{city}-areas.csv", "w", newline="") as f:
        w = csv.writer(f)
        head = ["id", "name", "council_or_municipality", "postcode", "lat", "lng", "area_km2", "homes_mapped", "apartment_blocks"]
        if has_rent:
            head += [f"rent_unit_{b}_median_week" for b in ("studio", "1", "2", "3", "4")] + \
                    [f"rent_house_{b}_median_week" for b in ("2", "3", "4")] + ["sale_unit_median", "sale_house_median"]
        head += [f"nearest_{k}_m" for k in ("train", "park", "school", "supermarket", "hospital", "beach")]
        w.writerow(head)
        for a in areas:
            row = [a["id"], a["name"], a["muni"], a["postcode"], a["lat"], a["lng"], a["area_km2"], a["homes"], a["apartment_blocks"]]
            if has_rent:
                r, s = a.get("rent") or {}, a.get("sales") or {}
                row += [((r.get("unit") or {}).get(b) or {}).get("median") for b in ("studio", "1", "2", "3", "4")]
                row += [((r.get("house") or {}).get(b) or {}).get("median") for b in ("2", "3", "4")]
                row += [(s.get("unit") or {}).get("median"), (s.get("house") or {}).get("median")]
            row += [(a["near"].get(k) or {}).get("m") for k in ("train", "park", "school", "supermarket", "hospital", "beach")]
            w.writerow(row)
    with open(WEB / f"{city}-homes.csv", "w", newline="") as f:
        w = csv.writer(f)
        ks = ("train", "bus_stop", "park", "school", "supermarket", "hospital", "beach")
        w.writerow(["id", "name", "address", "kind", "levels", "lat", "lng", "area_id", "osm_url"] + [f"nearest_{k}_m" for k in ks])
        for h in homes:
            w.writerow([h["id"], h["name"], h["addr"], h["kind"], h["levels"], h["lat"], h["lng"], h["area"], OSM + h["osm"]] +
                       [(h["near"].get(k) or {}).get("m") for k in ks])


def transit_only(city):
    """Refresh just the transit lines and station badges of a built city (after transit.py)."""
    f = WEB / f"{city}.json"
    data = json.loads(f.read_text())
    for p in data["pois"]:
        p.pop("lines", None)
    write_transit(city, data)
    f.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))


if __name__ == "__main__":
    if sys.argv[1:2] == ["--transit"]:
        for c in sys.argv[2:]:
            transit_only(c)
        sys.exit()
    built = {}
    for c in sys.argv[1:] or CITIES:
        if (CACHE / c / "pois.json").exists():
            built[c] = build(c)
    idx = WEB / "cities.json"
    allc = json.loads(idx.read_text()) if idx.exists() else {}
    allc.update({k: {"name": v["name"], "country": v["country"], "center": v["center"], "zoom": v["zoom"]} for k, v in built.items()})
    idx.write_text(json.dumps(allc))

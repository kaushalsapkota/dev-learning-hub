"""Read an OSM .pbf extract and write the same cache files fetch.py would get from Overpass.

usage: python pbf_extract.py <city> <file.osm.pbf>
Use when Overpass is slow: BBBike (https://download.bbbike.org/osm/bbbike/) and Geofabrik publish fresh city/country extracts.
"""
import json
import pathlib
import re
import sys

import osmium

ROOT = pathlib.Path(__file__).parent
CITIES = json.loads((ROOT.parent / "data" / "cities.json").read_text())

RAIL = re.compile(r"^(station|halt|tram_stop)$")
SCHOOLISH = re.compile(r"^(school|kindergarten|college|university|hospital|clinic|doctors|pharmacy|police|library)$")
SCHOOLISH_WAY = re.compile(r"^(school|kindergarten|college|university|hospital|clinic|library)$")
SHOP_N = re.compile(r"^(supermarket|mall|convenience|department_store)$")
SHOP_W = re.compile(r"^(supermarket|mall|department_store)$")
AMEN_N = re.compile(r"^(cafe|restaurant|fast_food|bank|atm|fuel|place_of_worship)$")
LEIS_N = re.compile(r"^(fitness_centre|sports_centre|swimming_pool|playground)$")
LEIS_W = re.compile(r"^(sports_centre|playground)$")
PLACE = re.compile(r"^(suburb|neighbourhood|quarter|village|town)$")


def poi_node(t):
    return bool(RAIL.match(t.get("railway", "")) or t.get("public_transport") == "station" or t.get("amenity") in ("ferry_terminal", "bus_station")
                or t.get("highway") == "bus_stop" or t.get("leisure") == "park" or SCHOOLISH.match(t.get("amenity", ""))
                or SHOP_N.match(t.get("shop", "")) or AMEN_N.match(t.get("amenity", "")) or LEIS_N.match(t.get("leisure", "")))


def poi_area(t):
    return bool(t.get("amenity") == "bus_station" or t.get("leisure") == "park" or SCHOOLISH_WAY.match(t.get("amenity", ""))
                or SHOP_W.match(t.get("shop", "")) or LEIS_W.match(t.get("leisure", "")) or t.get("natural") == "beach")


def home_area(t, nepal):
    if t.get("building") == "apartments":
        return True
    if t.get("landuse") == "residential" and t.get("name"):
        return True
    if nepal:
        return (t.get("building") in ("residential", "house") and t.get("name")) or t.get("residential") == "gated"
    return t.get("building") == "residential" and "building:levels" in t


class H(osmium.SimpleHandler):
    def __init__(self, city):
        super().__init__()
        c = CITIES[city]
        self.s, self.w, self.n, self.e = c["bbox"]
        self.nepal = c["country"] == "Nepal"
        self.area_level = "9"
        self.muni_level = "7" if self.nepal else "6"
        self.out = {k: [] for k in ("areas", "munis", "places", "homes", "pois", "postcodes")}

    def inside(self, lon, lat):
        return self.s <= lat <= self.n and self.w <= lon <= self.e

    def node(self, n):
        if not n.tags or not n.location.valid() or not self.inside(n.location.lon, n.location.lat):
            return
        t = dict(n.tags)
        if t.get("addr:postcode"):
            self.out["postcodes"].append({"type": "node", "id": n.id, "lat": n.location.lat, "lon": n.location.lon, "tags": {"addr:postcode": t["addr:postcode"]}})
        el = {"type": "node", "id": n.id, "lat": n.location.lat, "lon": n.location.lon, "tags": t}
        if PLACE.match(t.get("place", "")) and t.get("name"):
            self.out["places"].append(el)
        if poi_node(t):
            self.out["pois"].append(el)

    def area(self, a):
        t = dict(a.tags)
        if not t:
            return
        is_rel = not a.from_way()
        oid = a.orig_id()
        rings = []
        try:
            for outer in a.outer_rings():
                rings.append([{"lat": p.lat, "lon": p.lon} for p in outer])
        except osmium.InvalidLocationError:
            return
        if not rings:
            return
        big = max(rings, key=len)
        lat = sum(p["lat"] for p in big) / len(big)
        lon = sum(p["lon"] for p in big) / len(big)
        if not self.inside(lon, lat):
            # boundary areas only need to overlap; keep if any vertex is inside
            if not (t.get("boundary") == "administrative" and any(self.inside(p["lon"], p["lat"]) for r in rings for p in r)):
                return
        typ = "relation" if is_rel else "way"
        base = {"type": typ, "id": oid, "tags": t, "center": {"lat": lat, "lon": lon}}
        if t.get("boundary") == "administrative" and is_rel:
            lvl = t.get("admin_level")
            # Australia: suburbs/localities are level-9 boundaries (Victoria tags many without place=suburb)
            if lvl == self.area_level and (self.nepal or t.get("place") in ("suburb", "locality", None)):
                self.out["areas"].append({**base, "members": [{"type": "way", "role": "outer", "geometry": r} for r in rings]})
            elif lvl == self.muni_level:
                self.out["munis"].append({**base, "members": [{"type": "way", "role": "outer", "geometry": r} for r in rings]})
            return
        if t.get("addr:postcode") and not is_rel:
            self.out["postcodes"].append({"type": "way", "id": oid, "center": {"lat": lat, "lon": lon}, "tags": {"addr:postcode": t["addr:postcode"]}})
        if home_area(t, self.nepal):
            # keep the outline (rounded) so the map can draw the real footprint in 3D
            self.out["homes"].append({**base, "outline": [[round(p["lon"], 6), round(p["lat"], 6)] for p in big]})
        if poi_area(t):
            self.out["pois"].append(base)


def main(city, pbf):
    h = H(city)
    h.apply_file(pbf, locations=True, idx="flex_mem")
    d = ROOT / "cache" / city
    d.mkdir(parents=True, exist_ok=True)
    for k, v in h.out.items():
        (d / f"{k}.json").write_text(json.dumps({"elements": v, "source": f"extract {pathlib.Path(pbf).name}"}))
        print(city, k, len(v), flush=True)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

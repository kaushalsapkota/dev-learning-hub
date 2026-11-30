"""Pack a city's web data so the map's first load is small and quick to parse (same facts, no loss).

- homes: `near` (each building's distance to the nearest station, park, school, ...) becomes one list of metres in the order
  of data["near_kinds"] (-1 where there is none). The place names are found again in the browser from data["pois"] when a
  card opens, so they are not repeated for every building. `kind` becomes an index into data["home_kinds"]; `osm` is
  dropped where the building's id already encodes it (h + w/n/r + the OSM id).
- events (the research log) move to <city>-events.json, fetched after the map is up.

usage: python pack.py [city ...]    (build.py also packs every city it builds)
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).parent
WEB = ROOT.parent / "web" / "public" / "data"
NEAREST = ["train", "light_rail", "ferry", "bus_stop", "bus_station", "park", "beach", "school", "kindergarten", "uni",
           "hospital", "clinic", "pharmacy", "supermarket", "mall", "gym", "food", "bank"]
OSM_T = {"w": "way", "n": "node", "r": "relation"}


def pack_data(city, d):
    if d.get("pack"):
        return d, None
    homes = d.get("homes", [])
    found = {k for h in homes for k in (h.get("near") or {})}
    kinds = [k for k in NEAREST if k in found] + sorted(found - set(NEAREST))
    hk = sorted({h.get("kind") or "" for h in homes})
    for h in homes:
        near = h.pop("near", None) or {}
        h["nd"] = [near[k]["m"] if k in near else -1 for k in kinds]
        h["kind"] = hk.index(h.get("kind") or "")
        hid = h.get("id", "")
        if h.get("osm") and len(hid) > 2 and OSM_T.get(hid[1]) and h["osm"] == f"{OSM_T[hid[1]]}/{hid[2:]}":
            del h["osm"]
    d["near_kinds"], d["home_kinds"] = kinds, hk
    events = d.pop("events", None)
    if events is not None:
        d["events_file"] = f"data/{city}-events.json"
    d["pack"] = 1
    return d, events


def pack(city):
    f = WEB / f"{city}.json"
    before = f.stat().st_size
    d, events = pack_data(city, json.loads(f.read_text()))
    if events is None and d.get("pack") and "events_file" in d and (WEB / f"{city}-events.json").exists():
        print(city, "already packed", flush=True)
        return
    f.write_text(json.dumps(d, separators=(",", ":"), ensure_ascii=False))
    if events is not None:
        (WEB / f"{city}-events.json").write_text(json.dumps({"events": events}, separators=(",", ":"), ensure_ascii=False))
    print(f"{city}: {before / 1e6:.1f} MB -> {f.stat().st_size / 1e6:.1f} MB", flush=True)


if __name__ == "__main__":
    cities = json.loads((ROOT.parent / "data" / "cities.json").read_text())
    for c in sys.argv[1:] or list(cities):
        pack(c)

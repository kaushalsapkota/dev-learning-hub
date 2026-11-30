"""Contact details for each city, written to web/public/data/<city>-contacts.json.

The app loads this file only when a card opens, so the first screen stays light. Everything comes from public sources:
  - real estate agents and property managers: OpenStreetMap (office=estate_agent / property_management, shop=estate_agent)
  - phone, website, email and opening hours of schools, hospitals, clinics, shops and other places: OpenStreetMap tags
  - councils: OpenStreetMap tags, plus official websites from Wikidata (data/council_websites.json)
  - agency groups (Ray White, LJ Hooker, ...): official websites from Wikidata (data/agency_brand_websites.json)
  - renting help lines: data/renter_help.json, copied by hand from each official service's own page
Business contacts only: no private person's details are kept (unnamed agents are skipped, as are entries without a business name).

usage: python contacts.py [city ...]
"""
import datetime
import json
import re
import sys
from collections import defaultdict

import build
import geo
from overpass import overpass

ROOT = build.ROOT
HELP = json.loads((ROOT.parent / "data" / "renter_help.json").read_text())
WIKI = json.loads((ROOT.parent / "data" / "council_websites.json").read_text())["web"]
BRANDS_F = ROOT.parent / "data" / "agency_brand_websites.json"  # brand:wikidata -> official website (Wikidata P856)
BRANDS = json.loads(BRANDS_F.read_text())["web"] if BRANDS_F.exists() else {}

AGENTS_Q = ('[out:json][timeout:120];(nwr["office"~"^(estate_agent|property_management)$"]{bb};'
            'nwr["shop"="estate_agent"]{bb};);out center tags;')
# places whose contacts help someone moving in: schools and childcare, health, shops, sport, banks, libraries, police
CONTACT_KINDS = ["school", "kindergarten", "uni", "hospital", "clinic", "pharmacy", "supermarket", "mall", "gym", "library", "police", "bank"]
PER_KIND = 4  # per suburb, the places with the most contact details first


def first(t, *keys):
    for k in keys:
        v = (t.get(k) or "").strip()
        if v:
            return v
    return None


def web(v):
    if not v:
        return None
    v = v.split(";")[0].strip()
    if re.match(r"^https?://", v):
        return v
    if re.match(r"^[\w.-]+\.[a-z]{2,}(/.*)?$", v, re.I):
        return "https://" + v
    return None


def phone(v):
    if not v:
        return None
    v = v.split(";")[0].strip()
    return v if len(re.sub(r"\D", "", v)) >= 6 else None


def email(v):
    v = (v or "").split(";")[0].strip()
    return v if re.match(r"^[^@\s]+@[^@\s]+\.[a-z]{2,}$", v, re.I) else None


def contact(t):
    c = {"ph": phone(first(t, "phone", "contact:phone", "contact:mobile")),
         "web": web(first(t, "website", "contact:website", "url")),
         "em": email(first(t, "email", "contact:email")),
         "oh": first(t, "opening_hours"),
         "ad": build.address(t)}
    return {k: v for k, v in c.items() if v}


def build_contacts(city):
    cfg = build.CITIES[city]
    nepal = cfg["country"] == "Nepal"
    areas, _ = build.build_areas(city, nepal)
    flt = re.compile(cfg["area_filter"]) if cfg.get("area_filter") else None
    if flt:
        areas = [a for a in areas if flt.search(a["name"])]
    grid = build.AreaGrid(areas)

    # real estate agents and property managers (a small query: one tile for most cities)
    s, w, n, e = cfg["bbox"]
    raw = overpass(city, "agents", AGENTS_Q, [s, w, n, e], n=2 if city in ("sydney", "melbourne", "brisbane") else 1)
    agents, seen = [], set()
    for el in raw["elements"]:
        t, pt = el.get("tags", {}), build.center(el)
        name = build.en_name(t)
        if not pt or not name:
            continue
        c = contact(t)
        if t.get("brand:wikidata") in BRANDS and not c.get("web"):
            c["web"] = BRANDS[t["brand:wikidata"]]  # the agency group's own site, from Wikidata
        key = (name.lower(), round(pt[0], 3), round(pt[1], 3))
        if key in seen:
            continue
        seen.add(key)
        a = build.find_area(pt, grid)
        if flt and not a:
            continue
        what = "Property manager" if t.get("office") == "property_management" else "Real estate agent"
        agents.append({"n": name, "k": what, "lng": pt[0], "lat": pt[1], "area": a["id"] if a else None, **c})
    agents.sort(key=lambda x: (x["area"] or "", x["n"]))

    # places with contact details, grouped by suburb or ward
    by_area = defaultdict(lambda: defaultdict(list))
    n_places = 0
    for el in build.load(city, "pois"):
        t = el.get("tags", {})
        k = build.poi_kind(t)
        name = build.en_name(t)
        if k not in CONTACT_KINDS or not name:
            continue
        c = contact(t)
        if not (c.get("ph") or c.get("web") or c.get("em")):
            continue
        pt = build.center(el)
        a = build.find_area(pt, grid) if pt else None
        if not a:
            continue
        by_area[a["id"]][k].append({"n": name, "osm": f"{el['type']}/{el['id']}", **c})
        n_places += 1
    places = {}
    for aid, kinds in by_area.items():
        rows = []
        for k in CONTACT_KINDS:
            best = sorted(kinds.get(k, []), key=lambda x: (-len(x), x["n"]))[:PER_KIND]
            rows += [{"k": k, **x} for x in best]
        places[aid] = rows

    # councils (OSM names are what each suburb's card shows), with official websites from Wikidata where OSM has none
    councils = {}
    for m in build.load(city, "munis"):
        t = m.get("tags", {})
        name = build.en_name(t)
        if not name:
            continue
        c = contact(t)
        if not c.get("web") and t.get("wikidata") in WIKI:
            c["web"] = WIKI[t["wikidata"]]
        c.pop("oh", None)
        if c:
            councils[name] = c
            if t.get("name:en") and t.get("name") and t["name"] != t["name:en"]:
                councils.setdefault(t["name"], c)

    state = cfg.get("state") or ("ACT" if city == "canberra" else None)
    out = {"city": city, "generated": datetime.date.today().isoformat(),
           "help": HELP["states"].get(state, []) + HELP["cities"].get(city, []), "help_checked": HELP["checked"],
           "councils": councils, "agents": agents, "places": places,
           "sources": [{"name": "OpenStreetMap contributors (ODbL)", "url": "https://www.openstreetmap.org/copyright",
                        "what": "agents, property managers and places with their phone, website, email and opening hours"},
                       {"name": "Wikidata (CC0)", "url": "https://www.wikidata.org", "what": "official council websites"},
                       {"name": "Official renting services", "url": "", "what": f"help lines checked on {HELP['checked']} against each service's own page"}]}
    f = build.WEB / f"{city}-contacts.json"
    f.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False))
    print(f"{city}: {len(agents)} agents, {n_places} places with contacts in {len(places)} areas, {len(councils)} councils,"
          f" {len(out['help'])} help lines -> {f.stat().st_size // 1000} kB", flush=True)
    return out


if __name__ == "__main__":
    for c in sys.argv[1:] or list(build.CITIES):
        build_contacts(c)

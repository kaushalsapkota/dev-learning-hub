"""Widen a city beyond its OSM extract, and fetch its public-transport lines.

usage:
  python fetch_extra.py sydney-ring   # Greater Sydney suburbs + councils, homes/places in the west, south-west and north ring,
                                      # and every suburb's official postcode (NSW Spatial Services)
  python fetch_extra.py routes <city> # train / metro / light-rail / tram route relations (with stops) for a city
  python fetch_extra.py nsw-postcodes <city>  # official suburb postcodes for a NSW city (Newcastle, Wollongong ...)

Everything goes through the same cached, tiled Overpass client as fetch.py.
"""
import json
import pathlib
import sys
import urllib.parse
import urllib.request

from fetch import CITIES
from overpass import overpass

ROOT = pathlib.Path(__file__).parent
GREATER_SYDNEY = [-34.20, 150.55, -33.55, 151.35]
# parts of Greater Sydney outside the BBBike extract (-34.058..-33.681, 150.827..151.328)
SYDNEY_RING = {
    "west": [-34.20, 150.55, -33.55, 150.83],    # Penrith, St Marys, Mount Druitt, Camden, Campbelltown's west
    "south": [-34.20, 150.83, -34.05, 151.35],   # Campbelltown, Macarthur, Sutherland Shire south
    "north": [-33.69, 150.83, -33.55, 151.35],   # Hills, Hornsby, Northern Beaches north
}
# the rest of the ABS "Greater Sydney" area: Blue Mountains, Hawkesbury, Central Coast, Wollondilly
SYDNEY_OUTER = {
    "bluemountains": [-33.95, 150.10, -33.40, 150.55],
    "hawkesbury": [-33.55, 150.55, -32.95, 151.10],
    "centralcoast": [-33.60, 151.10, -33.05, 151.65],
    "wollondilly": [-34.40, 150.30, -34.20, 150.85],
}
GREATER_SYDNEY_FULL = [-34.40, 150.10, -32.95, 151.65]
HOMES = '''[out:json][timeout:170];(
  way["building"="apartments"]{bb};relation["building"="apartments"]{bb};
  way["building"="residential"]["building:levels"]{bb};
  way["landuse"="residential"]["name"]{bb};relation["landuse"="residential"]["name"]{bb};
);out tags center;'''
POIS = '''[out:json][timeout:170];(
  node["railway"~"^(station|halt|tram_stop)$"]{bb};node["public_transport"="station"]{bb};
  node["amenity"="ferry_terminal"]{bb};node["amenity"="bus_station"]{bb};way["amenity"="bus_station"]{bb};
  node["highway"="bus_stop"]{bb};
  way["leisure"="park"]{bb};relation["leisure"="park"]{bb};
  node["amenity"~"^(school|kindergarten|college|university|hospital|clinic|doctors|pharmacy|police|library)$"]{bb};
  way["amenity"~"^(school|kindergarten|college|university|hospital|clinic|library)$"]{bb};
  node["shop"~"^(supermarket|mall|convenience|department_store)$"]{bb};way["shop"~"^(supermarket|mall|department_store)$"]{bb};
  node["amenity"~"^(cafe|restaurant|fast_food|bank|atm|fuel|place_of_worship)$"]{bb};
  node["leisure"~"^(fitness_centre|sports_centre|swimming_pool|playground)$"]{bb};way["leisure"~"^(sports_centre|playground)$"]{bb};
  way["natural"="beach"]{bb};relation["natural"="beach"]{bb};
);out tags center;'''
NSW_SUBURBS = "https://portal.spatial.nsw.gov.au/server/rest/services/NSW_Administrative_Boundaries_Theme/FeatureServer/2/query"
ROUTES = '''[out:json][timeout:170];relation["route"~"^(train|subway|light_rail|tram|monorail)$"]{bb};out geom;'''


def sydney_ring():
    print("areas (Greater Sydney)", flush=True)
    overpass("sydney", "x_areas", '[out:json][timeout:170];relation["boundary"="administrative"]["admin_level"="9"]{bb};out geom;', GREATER_SYDNEY, 4)
    print("councils", flush=True)
    overpass("sydney", "x_munis", '[out:json][timeout:170];relation["boundary"="administrative"]["admin_level"="6"]{bb};out geom;', GREATER_SYDNEY, 3)
    for part, box in SYDNEY_RING.items():
        print("ring", part, flush=True)
        overpass("sydney", f"x_homes_{part}", HOMES, box, 2)
        overpass("sydney", f"x_pois_{part}", POIS, box, 3)
    nsw_postcodes("sydney", GREATER_SYDNEY)
    print("sydney-ring done", flush=True)


def nsw_postcodes(city, box=None):
    """Every suburb's official postcode in a NSW city's box (NSW Spatial Services), for build.py."""
    s, w, n, e = box or CITIES[city]["bbox"]
    q = urllib.parse.urlencode({"where": "1=1", "geometry": f"{w},{s},{e},{n}", "geometryType": "esriGeometryEnvelope",
                                "inSR": 4326, "outSR": 4326, "spatialRel": "esriSpatialRelIntersects",
                                "outFields": "suburbname,postcode", "returnGeometry": "false", "returnCentroid": "true", "f": "json"})
    data = urllib.request.urlopen(f"{NSW_SUBURBS}?{q}", timeout=120).read()
    (ROOT / "cache" / city).mkdir(parents=True, exist_ok=True)
    (ROOT / "cache" / city / "nsw_suburbs.json").write_bytes(data)
    print(city, len(json.loads(data).get("features", [])), "official suburb postcodes", flush=True)


def sydney_outer():
    for part, box in SYDNEY_OUTER.items():
        print("outer", part, flush=True)
        overpass("sydney", f"x_areas_{part}", '[out:json][timeout:170];relation["boundary"="administrative"]["admin_level"="9"]{bb};out geom;', box, 2)
        overpass("sydney", f"x_homes_{part}", HOMES, box, 2)
        overpass("sydney", f"x_pois_{part}", POIS, box, 2)
    overpass("sydney", "x_munis_outer", '[out:json][timeout:170];relation["boundary"="administrative"]["admin_level"="6"]{bb};out geom;', GREATER_SYDNEY_FULL, 3)
    nsw_postcodes("sydney", GREATER_SYDNEY_FULL)
    print("sydney-outer done", flush=True)


def routes(city):
    box = GREATER_SYDNEY if city == "sydney" else CITIES[city]["bbox"]
    print(city, "routes", flush=True)
    overpass(city, "routes", ROUTES, box, 2)
    print(city, "routes done", flush=True)


if __name__ == "__main__":
    if sys.argv[1] == "sydney-ring":
        sydney_ring()
    elif sys.argv[1] == "routes":
        routes(sys.argv[2])
    elif sys.argv[1] == "sydney-outer":
        sydney_outer()
    elif sys.argv[1] == "nsw-postcodes":
        nsw_postcodes(sys.argv[2])

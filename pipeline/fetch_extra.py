"""Widen a city beyond its OSM extract, and fetch its public-transport lines.

usage:
  python fetch_extra.py sydney-ring   # Greater Sydney suburbs + councils, and homes/places in the west, south-west and north ring
  python fetch_extra.py routes <city> # train / metro / light-rail / tram route relations (with stops) for a city

Everything goes through the same cached, tiled Overpass client as fetch.py.
"""
import json
import pathlib
import sys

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
    print("sydney-ring done", flush=True)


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

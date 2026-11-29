"""Fetch everything a city needs from OpenStreetMap (Overpass), once, cached.

usage: python fetch.py <city>      cities live in ../data/cities.json

  areas  : Sydney suburbs (admin_level 9, carry postcodes) / Nepal wards (admin_level 9), with outlines
  places : named neighbourhood labels (Nepal wards are numbered, so we attach the local tole names)
  homes  : apartment buildings, named housing colonies and residential complexes
  pois   : transport, parks, schools, hospitals, shops, beaches and everyday amenities
"""
import json
import pathlib
import sys

from overpass import overpass

ROOT = pathlib.Path(__file__).parent
CITIES = json.loads((ROOT.parent / "data" / "cities.json").read_text())




def fetch(city):
    bb = "{bb}"
    box = CITIES[city]["bbox"]
    big = 6 if city == "sydney" else 2
    nepal = CITIES[city]["country"] == "Nepal"
    print(city, "areas", flush=True)
    if nepal:
        overpass(city, "areas", '[out:json][timeout:170];relation["boundary"="administrative"]["admin_level"="9"]{bb};out geom;', box, big)
        overpass(city, "munis", '[out:json][timeout:170];relation["boundary"="administrative"]["admin_level"="7"]{bb};out tags center;', box, 1)
    else:
        overpass(city, "areas", '[out:json][timeout:170];relation["boundary"="administrative"]["admin_level"="9"]["place"="suburb"]{bb};out geom;', box, big)
        overpass(city, "munis", '[out:json][timeout:170];relation["boundary"="administrative"]["admin_level"="6"]{bb};out tags center;', box, 1)
    print(city, "places", flush=True)
    overpass(city, "places", '[out:json][timeout:170];node["place"~"^(suburb|neighbourhood|quarter|village|town)$"]["name"]{bb};out tags;', box, 1)
    print(city, "homes", flush=True)
    if nepal:
        q = '''[out:json][timeout:170];(
          way["building"="apartments"]{bb};relation["building"="apartments"]{bb};
          way["building"~"^(residential|house)$"]["name"]{bb};
          way["landuse"="residential"]["name"]{bb};relation["landuse"="residential"]["name"]{bb};
          way["residential"="gated"]{bb};
        );out tags center;'''
    else:
        q = '''[out:json][timeout:170];(
          way["building"="apartments"]{bb};relation["building"="apartments"]{bb};
          way["building"="residential"]["building:levels"]{bb};
          way["landuse"="residential"]["name"]{bb};relation["landuse"="residential"]["name"]{bb};
        );out tags center;'''
    overpass(city, "homes", q, box, big)
    print(city, "pois", flush=True)
    q = '''[out:json][timeout:170];(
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
    overpass(city, "pois", q, box, big * 2)
    print(city, "done", flush=True)


if __name__ == "__main__":
    for c in sys.argv[1:] or CITIES:
        fetch(c)

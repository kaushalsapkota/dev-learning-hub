#!/usr/bin/env bash
# Add the Australian cities beyond Sydney and Melbourne: OpenStreetMap (BBBike extracts or Overpass),
# official NSW postcodes where it applies, train / light-rail / tram lines, then the build.
# usage: bash add_cities.sh   (log: add-cities.log)
set -u
cd "$(dirname "$0")"
mkdir -p raw/osm
for c in brisbane perth adelaide canberra; do
  N="${c^}"
  f="raw/osm/$c.osm.pbf"
  [ -s "$f" ] || curl -sS -L --retry 3 -o "$f" "https://download.bbbike.org/osm/bbbike/$N/$N.osm.pbf"
  echo "== extract $c $(du -h "$f" | cut -f1)"
  python3 -u pbf_extract.py "$c" "$f"
done
for c in newcastle wollongong; do
  echo "== overpass $c"
  python3 -u fetch.py "$c"
  python3 -u fetch_extra.py nsw-postcodes "$c"
done
for c in brisbane perth adelaide canberra newcastle wollongong; do
  echo "== lines $c"
  python3 -u fetch_extra.py routes "$c" && python3 -u transit.py "$c" | head -40
done
echo "== build"
python3 -u build.py brisbane perth adelaide canberra newcastle wollongong
echo "== all done"

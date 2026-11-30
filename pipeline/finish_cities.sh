#!/usr/bin/env bash
# Resume: train / light-rail / tram lines for the new cities, then build them (Overpass tiles are cached, so reruns continue)
set -u
cd "$(dirname "$0")"
for c in brisbane perth adelaide canberra newcastle wollongong; do
  echo "== lines $c"
  python3 -u fetch_extra.py routes "$c" && python3 -u transit.py "$c" | head -30
done
echo "== build newcastle wollongong"
python3 -u build.py newcastle wollongong
echo "== lines into the built cities"
python3 -u build.py --transit brisbane perth adelaide canberra
echo "== all done"

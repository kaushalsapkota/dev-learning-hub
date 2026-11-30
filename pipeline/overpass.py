"""Cached, retrying, tiled Overpass client.

Long Overpass requests get cut by slow links and proxies, so big queries are split into tiles that each
finish in seconds; results are merged by OSM id. Every tile is cached under pipeline/cache/<city>/<name>/.
"""
import json
import pathlib
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).parent
MIRRORS = ["https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"]


def _get(query, tries=14):
    body = urllib.parse.urlencode({"data": query}).encode()
    last = None
    for i in range(tries):
        # the first mirror is usually the healthy one; try it every other attempt and the others in between
        url = MIRRORS[0] if i % 2 == 0 else MIRRORS[1 + (i // 2) % (len(MIRRORS) - 1)]
        try:
            req = urllib.request.Request(url, data=body, headers={"User-Agent": "flat-finder-sydney-nepal/0.1"})
            raw = urllib.request.urlopen(req, timeout=150).read()
            data = json.loads(raw)
            if data.get("remark") and "runtime error" in data["remark"]:
                raise RuntimeError(data["remark"][:160])
            return raw
        except Exception as e:
            last = e
            print(f"    retry {i + 1}: {str(e)[:90]}", flush=True)
            time.sleep(min(60, 5 + 5 * i))
    raise SystemExit(f"Overpass failed: {last}")


def tiles(bbox, n):
    s, w, nn, e = bbox
    dy, dx = (nn - s) / n, (e - w) / n
    for i in range(n):
        for j in range(n):
            yield round(s + i * dy, 5), round(w + j * dx, 5), round(s + (i + 1) * dy, 5), round(w + (j + 1) * dx, 5)


def overpass(city, name, template, bbox, n=1):
    """template contains {bb}; returns merged {'elements': [...]}"""
    final = ROOT / "cache" / city / f"{name}.json"
    if final.exists():
        return json.loads(final.read_text())
    d = ROOT / "cache" / city / name
    d.mkdir(parents=True, exist_ok=True)
    merged = {}
    ts = list(tiles(bbox, n))
    for k, t in enumerate(ts):
        f = d / f"{k}.json"
        if not f.exists():
            print(f"  {city}/{name} tile {k + 1}/{len(ts)}", flush=True)
            f.write_bytes(_get(template.replace("{bb}", "(%s,%s,%s,%s)" % t)))
        for el in json.loads(f.read_text())["elements"]:
            merged[(el["type"], el["id"])] = el
    out = {"elements": list(merged.values())}
    final.write_text(json.dumps(out))
    return out

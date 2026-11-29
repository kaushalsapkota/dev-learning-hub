"""Small geometry helpers (lng/lat degrees, metres)."""
import math
from collections import defaultdict

R = 6371008.8


def dist_m(a, b):
    lat1, lat2 = math.radians(a[1]), math.radians(b[1])
    dlat, dlng = lat2 - lat1, math.radians(b[0] - a[0])
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlng / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


def point_in_ring(pt, ring):
    x, y = pt
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def area_m2(ring):
    if len(ring) < 3:
        return 0.0
    lat0 = math.radians(sum(p[1] for p in ring) / len(ring))
    kx, ky = R * math.cos(lat0) * math.pi / 180, R * math.pi / 180
    s = 0.0
    for i in range(len(ring) - 1):
        s += ring[i][0] * kx * ring[i + 1][1] * ky - ring[i + 1][0] * kx * ring[i][1] * ky
    return abs(s) / 2


def centroid(ring):
    n = len(ring) - 1 if ring[0] == ring[-1] else len(ring)
    return sum(p[0] for p in ring[:n]) / n, sum(p[1] for p in ring[:n]) / n


def bbox(rings):
    xs = [p[0] for r in rings for p in r]
    ys = [p[1] for r in rings for p in r]
    return min(xs), min(ys), max(xs), max(ys)


def _pts(geom):
    return [(round(p["lon"], 6), round(p["lat"], 6)) for p in geom]


def rings_from_relation(el):
    """Join a relation's outer member ways into closed rings."""
    segs = [_pts(m["geometry"]) for m in el.get("members", []) if m.get("role") in ("outer", "") and m.get("geometry")]
    rings = []
    while segs:
        ring = segs.pop(0)
        changed = True
        while ring[0] != ring[-1] and changed:
            changed = False
            for i, s in enumerate(segs):
                if s[0] == ring[-1]:
                    ring += s[1:]
                elif s[-1] == ring[-1]:
                    ring += s[::-1][1:]
                elif s[-1] == ring[0]:
                    ring = s[:-1] + ring
                elif s[0] == ring[0]:
                    ring = s[::-1][:-1] + ring
                else:
                    continue
                segs.pop(i)
                changed = True
                break
        if ring[0] != ring[-1]:
            ring.append(ring[0])
        if len(ring) >= 4:
            rings.append(ring)
    return rings


def simplify(ring, tol):
    """Douglas-Peucker on a closed ring (degrees tolerance); shapes are for drawing only."""
    if len(ring) < 8:
        return [[round(x, 5), round(y, 5)] for x, y in ring]

    def dp(pts):
        stack, keep = [(0, len(pts) - 1)], {0, len(pts) - 1}
        while stack:
            s, e = stack.pop()
            ax, ay = pts[s]
            bx, by = pts[e]
            dx, dy = bx - ax, by - ay
            L = dx * dx + dy * dy
            best, bi = 0, None
            for i in range(s + 1, e):
                px, py = pts[i]
                if L == 0:
                    d = (px - ax) ** 2 + (py - ay) ** 2
                else:
                    t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / L))
                    d = (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2
                if d > best:
                    best, bi = d, i
            if bi is not None and best > tol * tol:
                keep.add(bi)
                stack += [(s, bi), (bi, e)]
        return [pts[i] for i in sorted(keep)]

    mid = len(ring) // 2
    out = dp(ring[:mid + 1])[:-1] + dp(ring[mid:])
    if len(out) < 4:
        out = ring
    return [[round(x, 5), round(y, 5)] for x, y in out]


class Grid:
    """Bucket items by 0.01 degree cells (about 1 km) for nearby lookups."""

    def __init__(self, items, key):
        self.cells = defaultdict(list)
        for it in items:
            x, y = key(it)
            self.cells[(int(math.floor(x * 100)), int(math.floor(y * 100)))].append(it)

    def near(self, pt, r=1):
        cx, cy = int(math.floor(pt[0] * 100)), int(math.floor(pt[1] * 100))
        for dx in range(-r, r + 1):
            for dy in range(-r, r + 1):
                yield from self.cells.get((cx + dx, cy + dy), [])

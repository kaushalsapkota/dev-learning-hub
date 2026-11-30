// Reading the packed city data written by pipeline/pack.py: the same facts as before, in a smaller file.
const OSM_T = { w: 'way', n: 'node', r: 'relation' };

/** Restore each building's kind, OSM link and `near` ({ kind: { m } }, built only when first read). */
export function unpackData(d) {
  if (!d.pack) return d;
  const K = d.near_kinds, HK = d.home_kinds;
  for (const h of d.homes) {
    h.kind = HK[h.kind] ?? '';
    if (!h.osm && OSM_T[h.id[1]]) h.osm = `${OSM_T[h.id[1]]}/${h.id.slice(2)}`;
    const nd = h.nd || [];
    delete h.nd;
    let near = null;
    Object.defineProperty(h, 'near', {
      enumerable: true, configurable: true,
      get() {
        if (!near) { near = {}; for (let i = 0; i < K.length; i++) if (nd[i] >= 0) near[K[i]] = { m: nd[i] }; }
        return near;
      },
    });
  }
  return d;
}

export const gapM = (a, b) => {
  const kx = 111320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot((a.lng - b.lng) * kx, (a.lat - b.lat) * 110540);
};

/** Named places by kind, for nameNearest. */
export function groupNamed(pois) {
  const m = new Map();
  for (const p of pois) if (p.name) { if (!m.has(p.k)) m.set(p.k, []); m.get(p.k).push(p); }
  return m;
}

/** The build kept each nearest distance; the name is the mapped place found at that distance (else none is shown). */
export function nameNearest(h, byKind) {
  for (const [k, n] of Object.entries(h.near)) {
    const list = byKind.get(k);
    if (!list) continue;
    let best = null, bd = Infinity;
    for (const p of list) { const d = gapM(p, h); if (d < bd) { bd = d; best = p; } }
    if (best && Math.abs(bd - n.m) <= Math.max(25, n.m * 0.04)) n.name = best.name;
  }
}

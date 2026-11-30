// "Explore anywhere": a live neighbourhood report for any point on Earth, from OpenStreetMap (Overpass).
// Pure functions here (query, classify, summarise) so they can be tested; the card lives in main.js.

export const WALK_M = 800; // a 10-minute walk at 80 m a minute

// Everyday needs we check for within the walk. Order = order on the card.
export const NEEDS = [
  { k: 'food_shop', label: 'Supermarket or grocer', icon: 'supermarket' },
  { k: 'transit', label: 'Bus, tram or train stop', icon: 'bus_stop' },
  { k: 'school', label: 'School or childcare', icon: 'school' },
  { k: 'health', label: 'Clinic, doctor or hospital', icon: 'hospital' },
  { k: 'pharmacy', label: 'Pharmacy', icon: 'pharmacy' },
  { k: 'park', label: 'Park or playground', icon: 'park' },
  { k: 'food', label: 'Cafe or restaurant', icon: 'food' },
  { k: 'bank', label: 'Bank or ATM', icon: 'bank' },
];

const MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

export function overpassQuery(lat, lng) {
  const a = (r) => `(around:${r},${lat.toFixed(6)},${lng.toFixed(6)})`;
  return `[out:json][timeout:25];(
nwr${a(WALK_M)}["amenity"~"^(school|kindergarten|college|university|hospital|clinic|doctors|dentist|pharmacy|cafe|restaurant|fast_food|food_court|bank|atm|place_of_worship|library|police|post_office|marketplace|bus_station|fuel)$"];
nwr${a(WALK_M)}["shop"~"^(supermarket|convenience|greengrocer|grocery|bakery|butcher|mall|department_store|general)$"];
nwr${a(WALK_M)}["leisure"~"^(park|playground|garden|fitness_centre|sports_centre|swimming_pool)$"];
node${a(WALK_M)}["highway"="bus_stop"];
node${a(2500)}["railway"~"^(station|halt|tram_stop)$"];
node${a(2500)}["public_transport"="station"];
nwr${a(4000)}["amenity"="hospital"];
nwr${a(3000)}["shop"="supermarket"];
);out center tags;`;
}

/** One OSM element -> { need, kind, label } or null. */
export function classify(t = {}) {
  const a = t.amenity, s = t.shop, l = t.leisure, r = t.railway;
  if (r === 'station' || r === 'halt' || t.public_transport === 'station') return { need: 'transit', kind: 'train', label: 'Train / metro station' };
  if (r === 'tram_stop') return { need: 'transit', kind: 'light_rail', label: 'Tram / light rail stop' };
  if (t.highway === 'bus_stop' || a === 'bus_station') return { need: 'transit', kind: 'bus_stop', label: a === 'bus_station' ? 'Bus station' : 'Bus stop' };
  if (['supermarket', 'convenience', 'greengrocer', 'grocery', 'general', 'department_store', 'mall'].includes(s) || a === 'marketplace') return { need: 'food_shop', kind: 'supermarket', label: s === 'supermarket' ? 'Supermarket' : 'Grocery / shop' };
  if (s === 'bakery' || s === 'butcher') return { need: 'food_shop', kind: 'supermarket', label: s === 'bakery' ? 'Bakery' : 'Butcher' };
  if (['school', 'kindergarten', 'college', 'university'].includes(a)) return { need: 'school', kind: 'school', label: { school: 'School', kindergarten: 'Childcare / kindergarten', college: 'College', university: 'University' }[a] };
  if (a === 'hospital') return { need: 'health', kind: 'hospital', label: 'Hospital' };
  if (['clinic', 'doctors', 'dentist'].includes(a)) return { need: 'health', kind: 'clinic', label: a === 'dentist' ? 'Dentist' : 'Clinic / doctor' };
  if (a === 'pharmacy') return { need: 'pharmacy', kind: 'pharmacy', label: 'Pharmacy' };
  if (['park', 'playground', 'garden'].includes(l)) return { need: 'park', kind: 'park', label: l === 'playground' ? 'Playground' : 'Park' };
  if (['cafe', 'restaurant', 'fast_food', 'food_court'].includes(a)) return { need: 'food', kind: 'food', label: a === 'cafe' ? 'Cafe' : 'Restaurant' };
  if (a === 'bank' || a === 'atm') return { need: 'bank', kind: 'bank', label: a === 'atm' ? 'ATM' : 'Bank' };
  if (['fitness_centre', 'sports_centre', 'swimming_pool'].includes(l)) return { need: null, kind: 'gym', label: 'Gym / sports' };
  if (a === 'place_of_worship') return { need: null, kind: 'worship', label: 'Place of worship' };
  if (a === 'library') return { need: null, kind: 'library', label: 'Library' };
  if (a === 'police') return { need: null, kind: 'police', label: 'Police' };
  if (a === 'post_office') return { need: null, kind: 'post', label: 'Post office' };
  if (a === 'fuel') return { need: null, kind: 'fuel', label: 'Fuel' };
  return null;
}

export function distM(a, b) {
  const r = Math.PI / 180;
  const x = (b[0] - a[0]) * r * Math.cos(((a[1] + b[1]) / 2) * r);
  const y = (b[1] - a[1]) * r;
  return Math.round(Math.sqrt(x * x + y * y) * 6371008);
}

/** Overpass elements -> report: per-need nearest + count within the walk, per-kind counts, and the closest few places. */
export function summarise(elements, lng, lat) {
  const here = [lng, lat];
  const places = [];
  const seen = new Set();
  for (const el of elements || []) {
    const c = el.center || (el.lat != null ? { lat: el.lat, lon: el.lon } : null);
    const cls = classify(el.tags);
    if (!c || !cls) continue;
    const key = `${el.type}/${el.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    places.push({ ...cls, name: el.tags.name || el.tags['name:en'] || null, lng: c.lon, lat: c.lat, m: distM(here, [c.lon, c.lat]), osm: key });
  }
  places.sort((x, y) => x.m - y.m);
  const needs = NEEDS.map((n) => {
    const of = places.filter((p) => p.need === n.k);
    return { ...n, nearest: of[0] || null, within: of.filter((p) => p.m <= WALK_M).length };
  });
  const kinds = {};
  for (const p of places) if (p.m <= WALK_M) kinds[p.kind] = (kinds[p.kind] || 0) + 1;
  const met = needs.filter((n) => n.nearest && n.nearest.m <= WALK_M).length;
  return { places, needs, kinds, met, of: NEEDS.length, total: places.filter((p) => p.m <= WALK_M).length };
}

/** Ask Overpass, trying mirrors in turn. Resolves the raw elements. */
export async function fetchAround(lat, lng, { signal } = {}) {
  const body = 'data=' + encodeURIComponent(overpassQuery(lat, lng));
  let last;
  for (const url of MIRRORS) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 22000);
      signal?.addEventListener('abort', () => ctl.abort());
      const r = await fetch(url, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl.signal });
      clearTimeout(t);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      return j.elements || [];
    } catch (e) {
      if (signal?.aborted) throw e;
      last = e;
    }
  }
  throw last || new Error('OpenStreetMap did not answer');
}

/** Address for a point (Photon reverse geocoding, OpenStreetMap data). */
export async function reverse(lat, lng) {
  try {
    const r = await fetch(`https://photon.komoot.io/reverse?lon=${lng}&lat=${lat}&lang=en&limit=1`);
    const p = (await r.json()).features?.[0]?.properties;
    if (!p) return null;
    return {
      title: p.name || [p.housenumber, p.street].filter(Boolean).join(' ') || p.district || p.city || p.county || p.state || p.country,
      street: [p.housenumber, p.street].filter(Boolean).join(' ') || null,
      suburb: p.district || p.locality || null,
      city: p.city || p.town || p.village || p.county || null,
      state: p.state || null, postcode: p.postcode || null, country: p.country || null, countrycode: p.countrycode || null,
    };
  } catch {
    return null;
  }
}

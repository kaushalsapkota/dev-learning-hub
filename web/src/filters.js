// Pure matching logic. No DOM here, so it is shared by the app, the CLI and the tests.

export const BEDS = [
  { k: 'studio', label: 'Studio' },
  { k: '1', label: '1 bed' },
  { k: '2', label: '2 bed' },
  { k: '3', label: '3 bed' },
  { k: '4', label: '4+ bed' },
];

export const TYPES = [
  { k: 'unit', label: 'Unit / flat' },
  { k: 'townhouse', label: 'Townhouse' },
  { k: 'house', label: 'House' },
  { k: 'all', label: 'Any' },
];

// distance filters shown in the panel; `only` limits a filter to one country
export const NEAR = [
  { k: 'train', label: 'Train / metro station', only: 'Australia' },
  { k: 'light_rail', label: 'Light rail', only: 'Australia' },
  { k: 'ferry', label: 'Ferry wharf', only: 'Australia' },
  { k: 'bus_stop', label: 'Bus stop' },
  { k: 'bus_station', label: 'Bus park / station', only: 'Nepal' },
  { k: 'park', label: 'Park' },
  { k: 'beach', label: 'Beach', only: 'Australia' },
  { k: 'supermarket', label: 'Supermarket' },
  { k: 'school', label: 'School' },
  { k: 'kindergarten', label: 'Childcare' },
  { k: 'uni', label: 'University / college' },
  { k: 'hospital', label: 'Hospital' },
  { k: 'clinic', label: 'Clinic / GP' },
  { k: 'pharmacy', label: 'Pharmacy' },
  { k: 'gym', label: 'Gym / pool' },
];

export const DEFAULT_CRITERIA = {
  mode: 'rent', // rent | buy
  beds: '2',
  type: 'unit',
  maxRent: null, // per week (AUD) or per month (NPR)
  maxPrice: null,
  near: {}, // { train: 800 }
  minLevels: 0,
  namedOnly: false,
  rentKnownOnly: false,
};

/** Rent record for an area, or null. Falls back from the chosen type to "all dwellings" only when asked. */
export function rentFor(area, beds, type) {
  const r = area?.rent;
  if (!r) return null;
  const t = r[type] || null;
  return (t && t[beds] && t[beds].median != null) ? { ...t[beds], type, beds } : null;
}

/** Sale record: published for strata (unit) and non-strata (house), not by bedrooms. */
export function saleFor(area, type) {
  const s = area?.sales;
  if (!s) return null;
  const k = type === 'unit' ? 'unit' : type === 'all' ? 'all' : 'house';
  return s[k] && s[k].median != null ? { ...s[k], type: k } : null;
}

/** Do an item's own distances (area centre or building) pass the "near" filters? */
export function distPass(item, c) {
  for (const [k, max] of Object.entries(c.near || {})) {
    if (!max) continue;
    const d = item.near?.[k]?.m;
    if (d == null || d > max) return false;
  }
  return true;
}

/** Price check for an area: 'yes' | 'unknown' (no published figure but a budget or "known only" is set) | 'no'. */
export function priceState(area, c) {
  const rec = c.mode === 'rent' ? rentFor(area, c.beds, c.type) : saleFor(area, c.type);
  const max = c.mode === 'rent' ? c.maxRent : c.maxPrice;
  if (!rec) return (max || c.rentKnownOnly) ? 'unknown' : 'yes';
  return max && rec.median > max ? 'no' : 'yes';
}

export function homePass(home, c) {
  if (c.namedOnly && !home.name) return false;
  if (c.minLevels && !(home.levels >= c.minLevels)) return false;
  return distPass(home, c);
}

/**
 * State of every area and building for a search.
 * An area matches when its price passes and either its centre or at least one of its buildings passes the distance filters.
 * A building matches when it passes its own distances/floors and its area's price passes.
 */
export function evaluate(data, c) {
  const areaPrice = new Map(data.areas.map((a) => [a.id, priceState(a, c)]));
  const homeStates = new Map();
  const areaHasHome = new Set();
  for (const h of data.homes) {
    const p = h.area ? areaPrice.get(h.area) : (c.maxRent || c.maxPrice || c.rentKnownOnly ? 'unknown' : 'yes');
    const st = !homePass(h, c) || p === 'no' ? 'no' : p;
    homeStates.set(h.id, st);
    if (st !== 'no' && h.area) areaHasHome.add(h.area);
  }
  const buildingFilters = c.namedOnly || c.minLevels;
  const areaStates = new Map();
  for (const a of data.areas) {
    const p = areaPrice.get(a.id);
    const placeOk = buildingFilters ? areaHasHome.has(a.id) : (distPass(a, c) || areaHasHome.has(a.id));
    areaStates.set(a.id, p === 'no' || !placeOk ? 'no' : p);
  }
  return { areaStates, homeStates };
}

export function money(v, currency) {
  if (v == null) return '—';
  if (currency === 'NPR') {
    if (v >= 1e7) return `Rs ${(v / 1e7).toFixed(v >= 1e8 ? 1 : 2)} crore`;
    if (v >= 1e5) return `Rs ${(v / 1e5).toFixed(1)} lakh`;
    return `Rs ${Math.round(v).toLocaleString('en-IN')}`;
  }
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}m`;
  if (v >= 1e4) return `$${Math.round(v / 1e3)}k`;
  return `$${Math.round(v).toLocaleString('en-AU')}`;
}

export function metres(m) {
  if (m == null) return '—';
  if (m < 1000) return `${m} m`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}

/** Minutes on foot at 80 m a minute (a common planning figure), rounded up. */
export function walkMins(m) {
  return m == null ? null : Math.max(1, Math.ceil(m / 80));
}

/** Parse "450", "450/w", "$1.2m", "800k", "35000", "35k" into a number. */
export function parseMoney(s) {
  if (s == null) return null;
  const t = String(s).trim().toLowerCase().replace(/[,$\s]|rs|aud|npr|\/w(eek)?|\/m(onth)?|pw|pm/g, '');
  const m = t.match(/^(\d+(?:\.\d+)?)(k|m|l|lakh|cr|crore)?$/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  const mult = { k: 1e3, m: 1e6, l: 1e5, lakh: 1e5, cr: 1e7, crore: 1e7 }[m[2]] || 1;
  return Math.round(n * mult);
}

/** Simple ranking: matches first, then cheapest known rent / price, then closest station. */
export function rankAreas(areas, states, c) {
  const order = { yes: 0, unknown: 1, no: 2 };
  const price = (a) => (c.mode === 'rent' ? rentFor(a, c.beds, c.type)?.median : saleFor(a, c.type)?.median) ?? Infinity;
  const near = (a) => Math.min(a.near?.train?.m ?? Infinity, a.near?.bus_stop?.m ?? Infinity);
  return [...areas].sort((x, y) => (order[states.get(x.id)] - order[states.get(y.id)]) || (price(x) - price(y)) || (near(x) - near(y)) || (y.homes - x.homes));
}

/** Text search over areas, their neighbourhood names, postcodes and buildings. */
export function search(data, q, limit = 12) {
  const t = q.trim().toLowerCase();
  if (t.length < 2) return [];
  const out = [];
  for (const a of data.areas) {
    const hay = [a.name, a.name_local, a.postcode, a.muni, ...(a.places || [])].filter(Boolean).join(' ').toLowerCase();
    if (hay.includes(t)) out.push({ kind: 'area', id: a.id, label: a.name, sub: [a.postcode, a.muni].filter(Boolean).join(' · '), score: a.name.toLowerCase().startsWith(t) ? 0 : 1 });
  }
  for (const h of data.homes) {
    if (!h.name && !h.addr) continue;
    const hay = `${h.name || ''} ${h.addr || ''}`.toLowerCase();
    if (hay.includes(t)) out.push({ kind: 'home', id: h.id, label: h.name || h.addr, sub: h.kind, score: (h.name || '').toLowerCase().startsWith(t) ? 2 : 3 });
    if (out.length > 400) break;
  }
  return out.sort((a, b) => a.score - b.score || a.label.localeCompare(b.label)).slice(0, limit);
}

/** Listing-site search links (we link out; we do not copy listings). */
export function listingLinks(area, city) {
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (city.country === 'Australia') {
    const s = slug(area.name);
    const pc = area.postcode || '';
    const st = (city.state || 'NSW').toLowerCase();
    return [
      { label: 'Rentals on Domain', url: `https://www.domain.com.au/rent/${s}-${st}-${pc}/` },
      { label: 'Rentals on realestate.com.au', url: `https://www.realestate.com.au/rent/in-${encodeURIComponent(`${area.name}, ${st} ${pc}`).replace(/%20/g, '+')}/list-1` },
      { label: 'For sale on Domain', url: `https://www.domain.com.au/sale/${s}-${st}-${pc}/` },
      { label: 'Flatmates.com.au', url: `https://flatmates.com.au/rooms/${s}-${pc}` },
    ];
  }
  const place = (area.places && area.places[0]) || area.name.replace(/-\d+$/, '');
  return [
    { label: 'Rentals on Nepal Homes', url: `https://www.nepalhomes.com/search?find_property_purpose=rent&find_selected_price=&q=${encodeURIComponent(place)}` },
    { label: 'Search Hamrobazaar', url: `https://hamrobazaar.com/search?q=${encodeURIComponent(`flat rent ${place}`)}` },
    { label: 'Ghar Gharana', url: `https://www.ghargharana.com/search?keyword=${encodeURIComponent(place)}` },
  ];
}

export function toCSV(rows) {
  const esc = (v) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return rows.map((r) => r.map(esc).join(',')).join('\n');
}

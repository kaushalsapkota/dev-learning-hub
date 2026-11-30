import './style.css';
import maplibregl from 'maplibre-gl';
import { BASE_MODES, POI_COLORS, addLayers, addRayLayers, createMap, setBaseMode, setHighlights, setPoiKinds, setRays, setSun, startPulse } from './map.js';
import { localTimeToday, sunPosition } from './sun.js';
import { createFeed } from './feed.js';
import { BEDS, DEFAULT_CRITERIA, NEAR, evaluate, listingLinks, metres, money, rentFor, saleFor, search, toCSV, walkMins } from './filters.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const params = new URLSearchParams(location.search);
const mobile = matchMedia('(max-width: 760px)').matches;
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};

const ICON = {
  train: '<path d="M7 3h10a2 2 0 0 1 2 2v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5a2 2 0 0 1 2-2zM5 10h14M8 21l2-3M16 21l-2-3"/>',
  light_rail: '<path d="M8 6h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM12 2v4M9 2h6M8 21l2-3M16 21l-2-3"/>',
  ferry: '<path d="M3 17c2 2 4 2 6 0 2 2 4 2 6 0 2 2 4 2 6 0M5 14l1-5h12l1 5M9 9V5h6v4"/>',
  bus_stop: '<path d="M6 3h12a1 1 0 0 1 1 1v13H5V4a1 1 0 0 1 1-1zM5 11h14M8 20v-3M16 20v-3"/>',
  bus_station: '<path d="M6 3h12a1 1 0 0 1 1 1v13H5V4a1 1 0 0 1 1-1zM5 11h14M8 20v-3M16 20v-3"/>',
  park: '<path d="M12 21v-6M7 15a5 5 0 1 1 10 0zM12 3a4 4 0 0 1 4 4"/>',
  beach: '<path d="M3 20h18M6 20l6-12M12 8a6 6 0 0 1 8 2M12 8a6 6 0 0 0-8 2"/>',
  supermarket: '<path d="M3 4h2l2 11h11l2-8H6M9 20h.01M17 20h.01"/>',
  mall: '<path d="M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0"/>',
  school: '<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5"/>',
  kindergarten: '<path d="M12 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM6 20a6 6 0 0 1 12 0"/>',
  uni: '<path d="M3 21h18M5 21V10M19 21V10M9 21v-6h6v6M2 10l10-6 10 6"/>',
  hospital: '<path d="M4 4h16v16H4zM12 8v8M8 12h8"/>',
  clinic: '<path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.5-7 10-7 10z"/>',
  pharmacy: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  gym: '<path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"/>',
  food: '<path d="M7 3v8a2 2 0 0 0 4 0V3M9 11v10M17 3c-2 0-3 3-3 6s1 4 3 4v8"/>',
  bank: '<path d="M3 10l9-6 9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18"/>',
};
const TYPE_TILES = [
  ['unit', 'Units', '<path d="M5 21V4h9v17M14 9h5v12M8 7h3M8 11h3M8 15h3"/>'],
  ['townhouse', 'Townhouses', '<path d="M3 21V10l5-4 5 4v11M13 21V10l4-3 4 3v11M6 14h4M16 14h3"/>'],
  ['house', 'Houses', '<path d="M3 11l9-7 9 7M5 9.5V20h14V9.5M10 20v-5h4v5"/>'],
  ['all', 'Any', '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>'],
];
const NEAR_STEPS = [400, 800, 1500, 3000];
const STATE = { yes: 'Matches your search', unknown: 'Passes, but no published price', no: 'Does not match' };
const CODE = { no: 0, unknown: 1, yes: 2 };

let data, cityId, map, feed, cities = {};
let crit = structuredClone(DEFAULT_CRITERIA);
let states = { areaStates: new Map(), homeStates: new Map() };
let selected = null;
let sortBy = 'price';
let shown = 40;
let is3d = !mobile;
let baseMode = BASE_MODES.includes(params.get('map')) ? params.get('map') : store.get('ff-base2', 'earth');
let theme = document.documentElement.dataset.theme || store.get('ff-theme', null) || 'dark';
const highlights = { glow: true, bounds: true, labels: true, ...store.get('ff-hl', {}) };
const poiOn = new Set();
const areaById = new Map();
const homeById = new Map();
const homesByArea = new Map();
let shapesAreas = null;
let tourTimer = null;
let touring = false;
let overview = null;

// ---------- boot ----------
async function boot() {
  document.documentElement.dataset.theme = theme;
  cities = await fetch('data/cities.json').then((r) => r.json());
  const want = params.get('city') || location.hash.slice(1).split(':')[0];
  cityId = cities[want] ? want : Object.keys(cities)[0];
  $('city-pick').replaceChildren(...Object.entries(cities).map(([id, c]) => new Option(`${c.name}`, id, false, id === cityId)));
  $('city-pick').onchange = () => switchCity($('city-pick').value);
  const [d, areas, shapes] = await Promise.all([
    fetch(`data/${cityId}.json`).then((r) => r.json()),
    fetch(`data/${cityId}-areas.geojson`).then((r) => r.json()),
    fetch(`data/${cityId}-shapes.geojson`).then((r) => r.json()).catch(() => ({ type: 'FeatureCollection', features: [] })),
  ]);
  data = d;
  shapesAreas = areas;
  for (const a of data.areas) areaById.set(a.id, a);
  for (const h of data.homes) {
    homeById.set(h.id, h);
    if (h.area) {
      if (!homesByArea.has(h.area)) homesByArea.set(h.area, []);
      homesByArea.get(h.area).push(h);
    }
  }
  const nepal = data.city.country === 'Nepal';
  if (nepal) { crit.type = 'all'; poiOn.add('bus_station'); } else for (const k of ['train', 'light_rail', 'ferry']) poiOn.add(k);
  overview = { center: data.city.center, zoom: mobile ? data.city.zoom - 0.6 : data.city.zoom + 0.3, pitch: is3d ? 48 : 0, bearing: 0 };

  buildPanel();
  buildSearch();
  buildControls();
  buildSun();
  buildOnboarding();
  buildMobile();
  feed = createFeed($('feed'), $('log-mode'), { events: data.events || [], name: (sid) => areaById.get(sid)?.name || homeById.get(sid)?.name || '' });
  if (mobile) document.body.classList.add('nolog');

  try {
    map = createMap('map', { center: data.city.center, zoom: data.city.zoom, mobile });
    window.__map = map; // handy in the console
  } catch {
    $('note').textContent = 'Your browser could not start WebGL, so the map is off. Filters and results still work.';
    apply();
    feed.ambient();
    return;
  }
  const pts = { type: 'FeatureCollection', features: data.homes.map((h) => ({ type: 'Feature', properties: { id: h.id, name: h.name || '', nm: h.name ? 1 : 0 }, geometry: { type: 'Point', coordinates: [h.lng, h.lat] } })) };
  const pois = { type: 'FeatureCollection', features: data.pois.map((p) => ({ type: 'Feature', properties: { k: p.k, name: p.name || '' }, geometry: { type: 'Point', coordinates: [p.lng, p.lat] } })) };
  map.once('style.load', () => {
    addLayers(map, { areas, shapes, pts, pois });
    addRayLayers(map);
    setBaseMode(map, baseMode);
    applySun();
    setHighlights(map, highlights);
    setPoiKinds(map, poiOn);
    startPulse(map);
    addCityPins();
    for (const ev of ['dragstart', 'wheel', 'touchstart', 'pitchstart', 'rotatestart']) map.on(ev, (e) => { if (e.originalEvent) { stopTour(); stopOrbit(); } });
    const pop = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12 });
    map.on('click', (e) => {
      stopTour();
      const f = map.queryRenderedFeatures(e.point, { layers: ['bld', 'glow', 'site-fill', 'area-fill'] });
      const b = f.find((x) => x.layer.id !== 'area-fill');
      if (b) return openPlace(b.properties.id, { fly: false });
      const a = f.find((x) => x.layer.id === 'area-fill');
      if (a) return openPlace(a.properties.id, { fly: false });
    });
    for (const l of ['bld', 'glow', 'site-fill']) {
      map.on('mousemove', l, (e) => {
        const h = homeById.get(e.features[0].properties.id);
        if (!h) return;
        map.getCanvas().style.cursor = 'pointer';
        pop.setLngLat([h.lng, h.lat]).setHTML(`<b>${esc(h.name || h.addr || h.kind)}</b><br>${esc(h.kind)}${h.levels ? ` · ${h.levels} floors` : ''}`).addTo(map);
      });
      map.on('mouseleave', l, () => { map.getCanvas().style.cursor = ''; pop.remove(); });
    }
    map.on('mousemove', 'poi', (e) => {
      const p = e.features[0].properties;
      map.getCanvas().style.cursor = 'pointer';
      pop.setLngLat(e.lngLat).setHTML(`<b>${esc(p.name || data.kinds[p.k])}</b><br>${esc(data.kinds[p.k])}`).addTo(map);
    });
    map.on('mouseleave', 'poi', () => { map.getCanvas().style.cursor = ''; pop.remove(); });
    intro();
  });
}

const firstOpen = params.get('open') || (location.hash.includes(':') ? location.hash.split(':')[1] : null);
let openUsed = false;
function intro() {
  const open = openUsed ? null : firstOpen;
  openUsed = true;
  closeCard();
  if (open) { map.jumpTo(overview); apply(); setTimeout(() => openPlace(open), 300); return; }
  if (mobile || params.has('nointro')) { map.jumpTo(overview); apply(); feed.ambient(); return; }
  apply({ dark: true });
  const c = data.city.center;
  // start with the whole Earth in view, turn it towards the city, then fly down
  map.jumpTo({ center: [c[0] - 75, c[1] * 0.3], zoom: 1.35, pitch: 0, bearing: 0 });
  setTimeout(() => {
    map.easeTo({ center: [c[0] - 18, c[1] * 0.75], zoom: 1.7, duration: 2200, easing: (t) => t * (2 - t), essential: true });
    map.once('moveend', () => {
      map.flyTo({ ...overview, duration: 5200, curve: 1.5, essential: true });
      feed.sweep(data.areas.filter((a) => a.homes || a.rent), 5200, (a) => [a.muni, a.postcode && `postcode ${a.postcode}`, a.homes && `${a.homes} blocks`].filter(Boolean).join(' · '));
      map.once('moveend', () => apply());
    });
  }, 300);
}

// ---------- panel ----------
function chip(html, on, onClick, cls = 'chip') {
  const b = document.createElement('button');
  b.className = cls + (on ? ' on' : '');
  b.innerHTML = html;
  b.onclick = onClick;
  return b;
}

function range(a, b, s) { const o = []; for (let v = a; v <= b + 1e-9; v += s) o.push(Math.round(v)); return o; }
const STEPS = {
  AUD: { rent: range(250, 1500, 25).concat(range(1600, 3000, 100)), buy: range(300e3, 1e6, 25e3).concat(range(1.1e6, 3e6, 100e3), range(3.25e6, 6e6, 250e3)) },
  NPR: { rent: range(5000, 50000, 2500).concat(range(55000, 200000, 5000)), buy: range(5e6, 1e8, 2.5e6) },
};

function buildPanel() {
  const c = data.city;
  const nepal = c.country === 'Nepal';
  const areaWord = nepal ? 'wards' : 'suburbs';
  document.title = `Flat Finder · ${c.name}`;
  $('ttl').innerHTML = nepal ? `Find the flat<br>that <em>fits</em> in ${esc(c.name.replace(' Valley', ''))}.` : 'Find the place<br>that <em>fits</em> in Sydney.';
  $('lede').textContent = `${data.counts.areas.toLocaleString()} ${areaWord} · ${data.counts.homes.toLocaleString()} apartment blocks and housing areas · ${data.counts.pois.toLocaleString()} places mapped`;
  $('count-k').textContent = `Matching ${areaWord}`;
  $('note').innerHTML = nepal
    ? `${data.counts.areas} wards · ${data.counts.homes.toLocaleString()} buildings from OpenStreetMap · Nepal publishes no official rent data`
    : `${data.counts.areas} suburbs · official NSW rents for ${data.counts.areas_with_rent} · new leases ${esc(data.rent_meta.period)}<span class="legend-dot" style="background:var(--accent)"></span>match<span class="legend-dot" style="background:var(--likely)"></span>no price`;
  $('about').innerHTML = (nepal
    ? 'Nepal publishes no open rent or sale figures by area, so none are shown or estimated. Each ward links to live listings. '
    : `Rents are the NSW Government's medians of new bonds lodged with NSW Fair Trading (${esc(data.rent_meta.period)}), by postcode, home type and bedrooms. Sale prices are settled sales (${esc(data.rent_meta.sales_period)}). Where the government suppresses a figure (30 or fewer bonds), we show nothing rather than guess. `) +
    'Distances are straight lines to the nearest mapped place; walking minutes use 80 m a minute. ' +
    data.sources.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join(' · ');
  for (const [id, f] of [['dl-areas', `${cityId}-areas.csv`], ['dl-homes', `${cityId}-homes.csv`]]) {
    $(id).href = `data/${f}`;
    $(id).onclick = async (e) => { e.preventDefault(); const t = await fetch(`data/${f}`).then((r) => r.text()); saveFile(f, t); };
  }
  $('dl-results').onclick = exportResults;
  $('sec-type').hidden = nepal;
  $('f-mode').querySelector('[data-m=buy]').disabled = nepal;
  for (const b of $('f-mode').querySelectorAll('button')) b.onclick = () => { crit.mode = b.dataset.m; crit.maxRent = null; crit.maxPrice = null; syncPanel(); apply(); };
  $('preset').onclick = () => {
    crit = { ...structuredClone(DEFAULT_CRITERIA), ...(nepal
      ? { type: 'all', near: { bus_stop: 400, supermarket: 800, hospital: 1500 } }
      : { beds: '2', type: 'unit', maxRent: 800, near: { train: 800, supermarket: 800 } }) };
    syncPanel(); apply();
    toast(nepal ? 'Example: bus stop within 400 m, supermarket 800 m, hospital 1.5 km' : 'Example: 2-bed unit under $800/wk, station and supermarket within 800 m');
  };
  $('budget').oninput = () => {
    const steps = STEPS[c.currency][crit.mode];
    const i = Math.round((+$('budget').value / 1000) * steps.length);
    const v = i >= steps.length ? null : steps[i];
    if (crit.mode === 'rent') crit.maxRent = v; else crit.maxPrice = v;
    syncPanel(); applySoon();
  };
  $('f-named').onchange = () => { crit.namedOnly = $('f-named').checked; apply(); };
  $('f-known').onchange = () => { crit.rentKnownOnly = $('f-known').checked; apply(); };
  $('f-sort').onchange = () => { sortBy = $('f-sort').value; shown = 40; renderResults(); };
  syncPanel();
}

function syncPanel() {
  const c = data.city;
  const nepal = c.country === 'Nepal';
  for (const b of $('f-mode').querySelectorAll('button')) b.classList.toggle('on', b.dataset.m === crit.mode);
  $('f-type').replaceChildren(...TYPE_TILES.map(([k, l, svg]) => chip(`<svg viewBox="0 0 24 24">${svg}</svg>${l}`, crit.type === k, () => { crit.type = k; syncPanel(); apply(); }, 'tile')));
  $('f-beds').replaceChildren(...BEDS.map((b) => chip(b.label, crit.beds === b.k, () => { crit.beds = b.k; syncPanel(); apply(); })));
  $('sec-beds').style.opacity = crit.mode === 'buy' ? 0.45 : 1;
  const near = NEAR.filter((n) => !n.only || n.only === c.country);
  $('f-near').replaceChildren(...near.map((n) => {
    const v = crit.near[n.k];
    return chip(`${n.label.replace(' / metro station', '').replace(' / pool', '')}${v ? `<small>≤ ${metres(v)}</small>` : ''}`, !!v, () => {
      const i = v ? NEAR_STEPS.indexOf(v) + 1 : 0;
      if (i >= NEAR_STEPS.length) delete crit.near[n.k]; else crit.near[n.k] = NEAR_STEPS[i];
      syncPanel(); apply();
    });
  }));
  const nOn = Object.keys(crit.near).length;
  $('v-near').textContent = nOn ? `${nOn} place${nOn > 1 ? 's' : ''}` : 'anything';
  $('f-floors').replaceChildren(...[0, 3, 5, 8, 12, 20].map((f) => chip(f ? `${f}+ floors` : 'Any height', crit.minLevels === f, () => { crit.minLevels = f; syncPanel(); apply(); })));
  $('f-named').checked = crit.namedOnly;
  $('f-known').checked = crit.rentKnownOnly;
  const steps = STEPS[c.currency][crit.mode];
  const v = crit.mode === 'rent' ? crit.maxRent : crit.maxPrice;
  const pos = v == null ? 1000 : Math.round((steps.indexOf(v) / steps.length) * 1000);
  $('budget').value = pos;
  $('f-budget').querySelector('.track i').style.width = `${pos / 10}%`;
  const per = c.rent_period === 'week' ? '/wk' : '/mo';
  $('l-budget').textContent = crit.mode === 'rent' ? `Rent per ${c.rent_period}, up to` : 'Price, up to';
  $('v-budget').textContent = v == null ? 'Any' : money(v, c.currency) + (crit.mode === 'rent' ? per : '');
  const bub = $('budget-bubble');
  bub.textContent = $('v-budget').textContent;
  bub.style.left = `${pos / 10}%`;
  $('budget-hint').textContent = nepal
    ? 'Nepal publishes no rents by area. A budget only marks places amber until verified listings are added.'
    : crit.mode === 'rent' ? 'Median weekly rent of new leases in the postcode, for the type and bedrooms you picked.' : 'Median settled sale price in the postcode. NSW splits sales by units and houses, not bedrooms.';
}

let applyTimer = null;
function applySoon() { clearTimeout(applyTimer); applyTimer = setTimeout(() => apply(), 70); }

function priceOf(a) { return crit.mode === 'rent' ? rentFor(a, crit.beds, crit.type) : saleFor(a, crit.type); }

let wave = [];
function apply({ dark = false } = {}) {
  states = evaluate(data, crit);
  if (map?.getSource('areas')) {
    const prices = [];
    for (const a of data.areas) if (states.areaStates.get(a.id) === 'yes' && priceOf(a)) prices.push(priceOf(a).median);
    prices.sort((x, y) => x - y);
    const lo = prices[Math.floor(prices.length * 0.05)] ?? 0;
    const hi = prices[Math.floor(prices.length * 0.95)] ?? 1;
    for (const a of data.areas) {
      const p = priceOf(a)?.median;
      map.setFeatureState({ source: 'areas', id: a.id }, { st: dark ? 0 : CODE[states.areaStates.get(a.id)], p: p == null ? 0.5 : Math.max(0, Math.min(1, (p - lo) / Math.max(1, hi - lo))) });
    }
    // buildings light up from the centre outwards, in a quick wave
    for (const t of wave) clearTimeout(t);
    wave = [];
    const c = data.city.center;
    const homes = data.homes.map((h) => [h, (h.lng - c[0]) ** 2 + (h.lat - c[1]) ** 2]).sort((x, y) => x[1] - y[1]);
    const chunk = Math.ceil(homes.length / 12) || 1;
    for (let g = 0; g < 12; g++) {
      const part = homes.slice(g * chunk, (g + 1) * chunk);
      const run = () => {
        for (const [h] of part) {
          const st = { st: dark ? 0 : CODE[states.homeStates.get(h.id)] };
          map.setFeatureState({ source: 'shapes', id: h.id }, st);
          map.setFeatureState({ source: 'pts', id: h.id }, st);
        }
      };
      if (dark || g === 0) run(); else wave.push(setTimeout(run, g * 45));
    }
  }
  renderResults();
  if (selected) renderCard();
}

// ---------- results ----------
function sorted() {
  const st = states.areaStates;
  const order = { yes: 0, unknown: 1, no: 2 };
  const nepal = data.city.country === 'Nepal';
  const transport = (a) => Math.min(a.near?.train?.m ?? 1e9, a.near?.light_rail?.m ?? 1e9, a.near?.bus_station?.m ?? 1e9, nepal ? (a.near?.bus_stop?.m ?? 1e9) : 1e9);
  const key = {
    price: (a) => priceOf(a)?.median ?? 1e12,
    station: transport,
    homes: (a) => -a.homes,
    life: (a) => -((a.counts?.food || 0) + (a.counts?.supermarket || 0) + (a.counts?.convenience || 0)),
    name: () => 0,
    me: (a) => (me ? distM([me.lng, me.lat], [a.lng, a.lat]) : 0),
  }[sortBy];
  return data.areas.filter((a) => st.get(a.id) !== 'no')
    .sort((x, y) => (order[st.get(x.id)] - order[st.get(y.id)]) || (key(x) - key(y)) || x.name.localeCompare(y.name));
}

function animateNumber(el, to) {
  const from = +el.dataset.v || 0;
  el.dataset.v = to;
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / 600);
    el.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3)).toLocaleString();
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function renderResults() {
  const st = states.areaStates;
  let yes = 0, unk = 0, homesYes = 0;
  for (const v of st.values()) { if (v === 'yes') yes++; else if (v === 'unknown') unk++; }
  for (const v of states.homeStates.values()) if (v === 'yes') homesYes++;
  animateNumber($('count'), yes);
  $('count-sub').textContent = `${homesYes.toLocaleString()} buildings light up` + (unk ? ` · ${unk} more pass but have no published price` : '');
  const list = sorted();
  const per = data.city.rent_period === 'week' ? '/wk' : '/mo';
  $('results').innerHTML = list.slice(0, shown).map((a) => {
    const p = priceOf(a);
    const t = a.near?.train || a.near?.bus_station || a.near?.bus_stop;
    const tl = a.near?.train ? 'station' : a.near?.bus_station ? 'bus park' : 'bus stop';
    return `<div class="res" data-id="${a.id}"><span class="dot ${st.get(a.id)}"></span><div><div class="nm">${esc(a.name)}</div>
      <div class="sub">${esc([a.postcode, a.muni].filter(Boolean).join(' · '))}${t ? ` · ${tl} ${metres(t.m)}` : ''}</div></div>
      <div class="px">${p ? money(p.median, data.city.currency) + (crit.mode === 'rent' ? per : '') : '<small>no price</small>'}${a.homes ? `<small>${a.homes} blocks</small>` : ''}</div></div>`;
  }).join('') + (list.length > shown ? `<button class="more-btn" id="more">Show ${Math.min(40, list.length - shown)} more of ${list.length}</button>` : '') +
    (list.length ? '' : '<p class="empty">Nothing matches. Loosen a distance or raise the budget.</p>');
  for (const r of $('results').querySelectorAll('.res')) r.onclick = () => { stopTour(); openPlace(r.dataset.id); };
  if ($('more')) $('more').onclick = () => { shown += 40; renderResults(); };
}

function exportResults() {
  const per = data.city.rent_period;
  const rows = [['kind', 'id', 'name', 'suburb_or_ward', 'postcode', 'match', crit.mode === 'rent' ? `median_rent_per_${per}` : 'median_price', 'nearest_station_m', 'nearest_bus_stop_m', 'nearest_park_m', 'nearest_supermarket_m', 'nearest_school_m', 'lat', 'lng', 'osm']];
  for (const a of sorted()) rows.push(['area', a.id, a.name, a.muni, a.postcode, states.areaStates.get(a.id), priceOf(a)?.median, a.near?.train?.m, a.near?.bus_stop?.m, a.near?.park?.m, a.near?.supermarket?.m, a.near?.school?.m, a.lat, a.lng, `https://www.openstreetmap.org/${a.osm}`]);
  for (const h of data.homes) {
    const s = states.homeStates.get(h.id);
    if (s === 'no') continue;
    const a = areaById.get(h.area);
    rows.push(['building', h.id, h.name || h.addr || h.kind, a?.name, a?.postcode, s, a ? priceOf(a)?.median : null, h.near?.train?.m, h.near?.bus_stop?.m, h.near?.park?.m, h.near?.supermarket?.m, h.near?.school?.m, h.lat, h.lng, `https://www.openstreetmap.org/${h.osm}`]);
  }
  saveFile(`flat-finder-${cityId}-matches.csv`, toCSV(rows)).then((ok) => { if (ok) toast(`Saved ${(rows.length - 1).toLocaleString()} rows`); });
}

/** Save a file. Inside the Claude viewer this goes through its downloads permission; on a normal site, a plain download. */
async function saveFile(filename, text) {
  const dl = await window.claude?.use?.('downloads').catch(() => null);
  if (dl) {
    try { await dl.save({ filename, data: new Blob([text], { type: 'text/csv' }) }); return true; } catch (e) {
      if (e?.code !== 'declined') toast('Could not save the file here. Open the site directly to download it.');
      return false;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  a.download = filename;
  a.click();
  return true;
}

// ---------- card ----------
function setSel(next) {
  const has = map?.getSource('areas');
  if (selected && has) {
    if (areaById.has(selected)) map.setFeatureState({ source: 'areas', id: selected }, { sel: false });
    else for (const s of ['shapes', 'pts']) map.setFeatureState({ source: s, id: selected }, { sel: false });
  }
  selected = next;
  if (next && has) {
    if (areaById.has(next)) map.setFeatureState({ source: 'areas', id: next }, { sel: true });
    else for (const s of ['shapes', 'pts']) map.setFeatureState({ source: s, id: next }, { sel: true });
  }
}

function openPlace(id, { fly = true } = {}) {
  const a = areaById.get(id);
  const h = homeById.get(id);
  if (!a && !h) return;
  stopOrbit();
  setSel(id);
  renderCard();
  showRays(a || h);
  document.body.classList.add('carded');
  $('mt-place').disabled = false;
  if (mobile) showMobile('place');
  feed.play(id);
  try { history.replaceState(null, '', `#${cityId}:${id}`); } catch { /* sandboxed frame */ }
  if (!fly || !map) return;
  const pad = mobile ? { top: 70, bottom: innerHeight * 0.62, left: 20, right: 20 } : { top: 80, bottom: 80, left: 380, right: 460 };
  if (a) {
    const f = shapesAreas.features.find((x) => x.properties.id === id);
    if (!f) return;
    const b = new maplibregl.LngLatBounds();
    for (const poly of f.geometry.coordinates) for (const p of poly[0]) b.extend(p);
    map.fitBounds(b, { padding: pad, maxZoom: 15.2, pitch: is3d ? 50 : 0, duration: 2200, essential: true });
  } else {
    map.flyTo({ center: [h.lng, h.lat], zoom: mobile ? 15.6 : 16.6, pitch: is3d ? 58 : 0, bearing: 0, padding: pad, duration: 2400, essential: true });
  }
}

function closeCard() {
  stopOrbit();
  if (map) setRays(map, [], []);
  setSel(null);
  $('card').hidden = true;
  document.body.classList.remove('carded');
  $('mt-place').disabled = true;
  if (mobile) showMobile('search');
  feed?.ambient();
  try { history.replaceState(null, '', `#${cityId}`); } catch { /* sandboxed frame */ }
}

function renderCard() {
  const a = areaById.get(selected);
  const h = homeById.get(selected);
  const el = $('card');
  el.hidden = false;
  el.innerHTML = '<button class="iconbtn x" id="card-x" aria-label="Close">×</button>' + (a ? areaCard(a) : homeCard(h));
  $('card-x').onclick = closeCard;
  $('cam-orbit').onclick = () => (orbitRaf ? stopOrbit() : orbitSelected());
  $('cam-street').onclick = streetLevel;
  $('cam-lines').onclick = () => { raysOn = !raysOn; showRays(areaById.get(selected) || homeById.get(selected)); renderCamState(); };
  renderCamState();
  for (const li of el.querySelectorAll('[data-open]')) li.onclick = () => openPlace(li.dataset.open);
}

function nearList(item, keys) {
  const rows = keys.filter((k) => item.near?.[k]).map((k) => {
    const n = item.near[k];
    return `<span class="ic"><svg viewBox="0 0 24 24">${ICON[k] || ICON.park}</svg></span>
      <span class="lbl">${esc(data.kinds[k])}${n.name ? `<small>${esc(n.name)}</small>` : ''}</span>
      <span class="d ${n.m <= 500 ? 'close' : ''}">${metres(n.m)}<small>${walkMins(n.m)} min walk</small></span>`;
  });
  return rows.length ? `<div class="near">${rows.join('')}</div>` : '<p class="empty">No mapped places nearby.</p>';
}

function pct(v) {
  if (v == null) return '<td class="na">—</td>';
  return `<td class="${v > 0 ? 'up' : v < 0 ? 'down' : ''}">${v > 0 ? '+' : ''}${(v * 100).toFixed(1)}%</td>`;
}

function rangeBar(r, lo, hi) {
  if (r.q1 == null || r.q3 == null) return '<td></td>';
  const x = (v) => Math.max(0, Math.min(100, ((v - lo) / Math.max(1, hi - lo)) * 100));
  return `<td style="width:40%" title="Middle half of new leases: ${r.q1} to ${r.q3}"><div class="bar"><i style="left:${x(r.q1)}%;right:${100 - x(r.q3)}%"></i><s style="left:${x(r.median)}%"></s></div><div class="rng">${money(r.q1, data.city.currency)}–${money(r.q3, data.city.currency)}</div></td>`;
}

function rentTable(a) {
  const c = data.city;
  if (!a.rent) return `<p class="empty">The NSW Government published no rents for postcode ${esc(a.postcode || '?')} this quarter.</p>`;
  const types = [['unit', 'Units'], ['townhouse', 'Townhouses'], ['house', 'Houses']].filter(([t]) => a.rent[t]);
  const beds = [['studio', 'Studio'], ['1', '1 bed'], ['2', '2 bed'], ['3', '3 bed'], ['4', '4+ bed']];
  const all = types.flatMap(([t]) => beds.map(([b]) => a.rent[t][b]).filter((r) => r && r.q1 != null && r.q3 != null));
  const lo = all.length ? Math.min(...all.map((r) => r.q1)) : 0;
  const hi = all.length ? Math.max(...all.map((r) => r.q3)) : 1;
  let rows = '';
  for (const [t, label] of types) {
    const body = beds.filter(([b]) => a.rent[t][b]).map(([b, bl]) => {
      const r = a.rent[t][b];
      const hl = crit.mode === 'rent' && (crit.type === t || crit.type === 'all') && crit.beds === b;
      return `<tr class="${hl ? 'hl' : ''}"><td>${bl}</td>${r.median != null
        ? `<td><b>${money(r.median, c.currency)}</b></td>${rangeBar(r, lo, hi)}`
        : '<td class="na">suppressed</td><td></td>'}<td>${r.new_bonds ?? '<span class="na">≤30</span>'}</td>${pct(r.yoy)}</tr>`;
    }).join('');
    if (body) rows += `<tr><th class="grp" colspan="5">${label}</th></tr>${body}`;
  }
  return `<div class="tbl-wrap"><table><tr><th></th><th>Median</th><th>Middle half</th><th>New</th><th>1 yr</th></tr>${rows}</table></div>
    <p class="src">Weekly rent of new leases, ${esc(data.rent_meta.period)}, postcode ${esc(a.postcode)}${a.postcode_from ? ` (${esc(a.postcode_from)})` : ''}. <a href="${esc(data.rent_meta.url)}" target="_blank" rel="noopener">NSW Rent and Sales Report</a>. "Suppressed" means too few leases for the government to publish.</p>`;
}

function salesTable(a) {
  if (!a.sales) return '';
  const c = data.city;
  const rows = [['unit', 'Units (strata)'], ['house', 'Houses (non-strata)']].filter(([k]) => a.sales[k]).map(([k, l]) => {
    const s = a.sales[k];
    const hl = crit.mode === 'buy' && (crit.type === k || (k === 'house' && crit.type === 'townhouse'));
    return `<tr class="${hl ? 'hl' : ''}"><td>${l}</td><td><b>${money(s.median, c.currency)}</b></td><td>${money(s.q1, c.currency)}–${money(s.q3, c.currency)}</td><td>${s.count ?? '≤30'}</td>${pct(s.yoy)}</tr>`;
  }).join('');
  return `<h4>Sale prices <small>${esc(data.rent_meta.sales_period)}</small></h4><div class="tbl-wrap"><table><tr><th></th><th>Median</th><th>Middle half</th><th>Sales</th><th>1 yr</th></tr>${rows}</table></div>`;
}

function verifiedRows(rows) {
  if (!rows?.length) return '';
  return `<h4>Verified listings</h4><div class="tbl-wrap"><table><tr><th>Home</th><th>Beds</th><th>Rent</th><th>Checked</th></tr>${rows.map((r) =>
    `<tr><td><a href="${esc(r.source)}" target="_blank" rel="noopener">${esc(r.home || 'listing')}</a></td><td>${esc(r.bedrooms ?? '')}</td><td>${money(r.rent, r.currency || data.city.currency)}/${r.period === 'week' ? 'wk' : 'mo'}</td><td>${esc(r.checked || '')}</td></tr>`).join('')}</table></div>`;
}

const AREA_NEAR = {
  Nepal: ['bus_station', 'bus_stop', 'park', 'supermarket', 'school', 'kindergarten', 'uni', 'hospital', 'clinic', 'pharmacy', 'gym', 'food', 'bank'],
  Australia: ['train', 'light_rail', 'ferry', 'bus_stop', 'beach', 'park', 'supermarket', 'mall', 'school', 'kindergarten', 'uni', 'hospital', 'clinic', 'pharmacy', 'gym'],
};

function areaCard(a) {
  const c = data.city;
  const nepal = c.country === 'Nepal';
  const st = states.areaStates.get(a.id);
  const p = priceOf(a);
  const per = c.rent_period === 'week' ? '/wk' : '/mo';
  const homes = (homesByArea.get(a.id) || []).slice().sort((x, y) => (y.name ? 1 : 0) - (x.name ? 1 : 0) || (y.levels || 0) - (x.levels || 0));
  const n = (k) => a.counts?.[k] || 0;
  const gm = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${a.name.replace(/-\d+$/, '')} ${nepal ? 'Nepal' : `NSW ${a.postcode || ''}`}`)}`;
  const wiki = a.wikipedia ? `https://${a.wikipedia.split(':')[0]}.wikipedia.org/wiki/${encodeURIComponent(a.wikipedia.split(':').slice(1).join(':'))}` : null;
  const bedWord = crit.beds === 'studio' ? 'studio' : `${crit.beds}${crit.beds === '4' ? '+' : ''} bed`;
  const priceLabel = crit.mode === 'rent' ? `${bedWord} ${crit.type === 'all' ? 'home' : crit.type} rent` : `${crit.type === 'unit' ? 'unit' : 'house'} sale price`;
  return `<div class="k">${nepal ? 'Ward' : 'Suburb'}${a.muni ? ` · ${esc(a.muni)}` : ''}</div>
    <h2>${esc(a.name)}</h2>
    <div class="sub">${[a.name_local, a.postcode ? `Postcode ${a.postcode}` : null, `${a.area_km2} km²`].filter(Boolean).map(esc).join(' · ')}</div>
    <div class="state ${st}">${STATE[st]}</div>
    ${camButtons()}
    ${a.places?.length ? `<div class="tags">${a.places.map((x) => `<span class="tag">${esc(x)}</span>`).join('')}</div>` : ''}
    <h4>At a glance</h4>
    <div class="big">
      <div><b class="acc">${p ? money(p.median, c.currency) : '—'}</b><span>${p ? `median ${priceLabel}${crit.mode === 'rent' ? per : ''}` : nepal ? 'no published rents in Nepal' : `no published ${priceLabel}`}</span></div>
      <div><b>${a.homes.toLocaleString()}</b><span>apartment blocks &amp; housing areas</span></div>
      <div><b>${a.tallest ? Math.round(a.tallest) : '—'}</b><span>floors, tallest building</span></div>
      <div><b>${n('train') + n('light_rail') + n('ferry') + n('bus_station')}</b><span>stations, wharves, bus parks</span></div>
      <div><b>${n('park') + n('playground') + n('beach')}</b><span>parks, playgrounds, beaches</span></div>
      <div><b>${n('food')}</b><span>cafes &amp; restaurants</span></div>
      <div><b>${n('school') + n('kindergarten') + n('uni')}</b><span>schools, childcare, colleges</span></div>
      <div><b>${n('supermarket') + n('mall') + n('convenience')}</b><span>supermarkets &amp; shops</span></div>
      <div><b>${n('hospital') + n('clinic') + n('pharmacy')}</b><span>hospitals, clinics, chemists</span></div>
    </div>
    ${nepal ? `<h4>Rent</h4><p class="empty">Nepal publishes no official rents by area, so none are shown or estimated here. Check live listings below.</p>${verifiedRows(a.verified)}`
      : `<h4>Weekly rent <small>${esc(data.rent_meta.period)}</small></h4>${rentTable(a)}${salesTable(a)}`}
    <h4>Nearest from the centre</h4>
    ${nearList(a, AREA_NEAR[c.country])}
    <h4>Live listings &amp; maps</h4>
    <div class="links">${listingLinks(a, c).map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`).join('')}
      <a href="${gm}" target="_blank" rel="noopener">Google Maps ↗</a>
      <a href="https://www.openstreetmap.org/${esc(a.osm)}" target="_blank" rel="noopener">OpenStreetMap ↗</a>
      ${wiki ? `<a href="${esc(wiki)}" target="_blank" rel="noopener">Wikipedia ↗</a>` : ''}</div>
    <h4>Buildings <small>${homes.length.toLocaleString()} mapped</small></h4>
    ${homes.length ? `<ul class="homes">${homes.slice(0, 50).map((x) => `<li data-open="${x.id}"><div>${esc(x.name || x.addr || x.kind)}</div><span>${[x.levels ? `${x.levels} fl` : null, states.homeStates.get(x.id) === 'yes' ? '● match' : null].filter(Boolean).join(' · ')}</span></li>`).join('')}</ul>
      ${homes.length > 50 ? `<p class="src">and ${homes.length - 50} more, glowing on the map.</p>` : ''}` : '<p class="empty">No apartment blocks mapped in OpenStreetMap here yet.</p>'}`;
}

function homeCard(h) {
  const c = data.city;
  const nepal = c.country === 'Nepal';
  const a = areaById.get(h.area);
  const st = states.homeStates.get(h.id);
  const ur = a?.rent?.unit;
  const keys = [...AREA_NEAR[c.country], ...(nepal ? [] : ['food'])];
  const t = h.near?.train || h.near?.bus_station || h.near?.bus_stop;
  return `<div class="k">${esc(h.kind)}${a ? ` · <button class="backlink" data-open="${a.id}">${esc(a.name)} ←</button>` : ''}</div>
    <h2>${esc(h.name || h.addr || h.kind)}</h2>
    <div class="sub">${[h.name ? h.addr : null, h.operator, h.year ? `built ${h.year}` : null].filter(Boolean).map(esc).join(' · ') || '&nbsp;'}</div>
    <div class="state ${st}">${STATE[st]}</div>
    ${camButtons()}
    <h4>At a glance</h4>
    <div class="big">
      <div><b class="acc">${h.levels ? Math.round(h.levels) : '—'}</b><span>floors</span></div>
      <div><b>${h.units ?? '—'}</b><span>flats, where mapped</span></div>
      <div><b>${t ? metres(t.m) : '—'}</b><span>to the nearest ${h.near?.train ? 'station' : h.near?.bus_station ? 'bus park' : 'bus stop'}</span></div>
    </div>
    ${!nepal && a ? `<h4>Unit rents in ${esc(a.name)} <small>postcode ${esc(a.postcode || '?')}</small></h4>
      ${ur ? `<div class="tbl-wrap"><table><tr><th></th><th>Median /wk</th><th>Middle half</th><th>New leases</th></tr>${[['studio', 'Studio'], ['1', '1 bed'], ['2', '2 bed'], ['3', '3 bed'], ['4', '4+ bed']].filter(([b]) => ur[b]?.median != null).map(([b, l]) =>
        `<tr class="${b === crit.beds ? 'hl' : ''}"><td>${l}</td><td><b>${money(ur[b].median, c.currency)}</b></td><td>${money(ur[b].q1, c.currency)}–${money(ur[b].q3, c.currency)}</td><td>${ur[b].new_bonds ?? '≤30'}</td></tr>`).join('')}</table></div>
        <p class="src">Suburb figures (NSW Fair Trading bonds, ${esc(data.rent_meta.period)}). One building can sit above or below them.</p>`
      : '<p class="empty">No unit rents published for this postcode.</p>'}` : ''}
    ${nepal ? `<h4>Rent</h4><p class="empty">No open rent data in Nepal. Ask the building, or check the listings below.</p>${verifiedRows((data.verified || []).filter((v) => v.home && h.name && v.home.toLowerCase() === h.name.toLowerCase()))}` : ''}
    <h4>Nearest</h4>
    ${nearList(h, keys)}
    <h4>Links</h4>
    <div class="links">
      <a href="https://www.google.com/maps/search/?api=1&query=${h.lat},${h.lng}" target="_blank" rel="noopener">Google Maps ↗</a>
      <a href="https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lng}" target="_blank" rel="noopener">Directions ↗</a>
      <a href="https://www.openstreetmap.org/${esc(h.osm)}" target="_blank" rel="noopener">OpenStreetMap ↗</a>
      ${h.website ? `<a href="${esc(h.website)}" target="_blank" rel="noopener">Website ↗</a>` : ''}
      ${a ? listingLinks(a, c).slice(0, 2).map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`).join('') : ''}
    </div>
    <p class="src">Building facts from OpenStreetMap. The 3D shape is the mapped footprint, or a small square marked approximate where none is mapped; height comes from mapped floors, else a default. Distances are straight lines.</p>`;
}

// ---------- search ----------
function buildSearch() {
  const q = $('q');
  const list = $('q-results');
  let hits = [];
  let cur = 0;
  const render = () => {
    list.hidden = !hits.length;
    list.innerHTML = hits.map((h, i) => `<li class="${i === cur ? 'on' : ''}" data-i="${i}">${esc(h.label)}<span>${esc(h.sub || '')}</span></li>`).join('');
  };
  const pick = (h) => {
    list.hidden = true; q.blur(); stopTour();
    if (h.kind !== 'world') { openPlace(h.id); return; }
    closeCard();
    map?.flyTo({ center: h.lnglat, zoom: h.zoom, pitch: is3d ? 60 : 0, duration: 5000, curve: 1.6, essential: true });
    const near = Object.entries(cities).find(([, c]) => c.center && Math.abs(c.center[0] - h.lnglat[0]) < 0.5 && Math.abs(c.center[1] - h.lnglat[1]) < 0.5);
    toast(near && near[0] !== cityId ? `Flat Finder has data for ${cities[near[0]].name}. Pick it in the city menu.` : near ? `${h.label.replace('🌍 ', '')}` : 'Full map, roads and 3D buildings here. Flat Finder data covers Sydney, Kathmandu and Pokhara so far.');
  };
  let worldTimer = null;
  let worldReq = 0;
  q.oninput = () => {
    hits = search(data, q.value); cur = 0; render();
    clearTimeout(worldTimer);
    const text = q.value.trim();
    if (text.length < 3) return;
    // anywhere on Earth: OpenStreetMap place search (Photon). The query goes from this browser to photon.komoot.io.
    worldTimer = setTimeout(async () => {
      const my = ++worldReq;
      try {
        const r = await fetch(`https://photon.komoot.io/api/?limit=5&lang=en&q=${encodeURIComponent(text)}`);
        const j = await r.json();
        if (my !== worldReq) return;
        const world = (j.features || []).map((f) => {
          const p = f.properties || {};
          const sub = [p.street, p.city, p.state, p.country].filter((x) => x && x !== p.name).join(', ');
          const zoom = { country: 5, state: 7, city: 11.5, district: 13.5, locality: 13.5, street: 16.5, house: 17.5 }[p.type] || 14.5;
          return { kind: 'world', label: `🌍 ${p.name || sub}`, sub, lnglat: f.geometry.coordinates, zoom };
        });
        hits = [...search(data, q.value, 8), ...world];
        render();
      } catch { /* offline or blocked: local results only */ }
    }, 350);
  };
  q.onkeydown = (e) => {
    if (e.key === 'ArrowDown') { cur = Math.min(cur + 1, hits.length - 1); render(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { cur = Math.max(cur - 1, 0); render(); e.preventDefault(); }
    if (e.key === 'Enter' && hits[cur]) pick(hits[cur]);
    if (e.key === 'Escape') { list.hidden = true; q.blur(); }
  };
  list.onclick = (e) => { const li = e.target.closest('li'); if (li) pick(hits[+li.dataset.i]); };
  addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== q) { e.preventDefault(); q.focus(); }
    if (e.key === 'Escape') { stopTour(); if (document.activeElement !== q) closeCard(); }
  });
}

// ---------- controls ----------
function buildControls() {
  const themeLabel = () => { $('btn-theme').textContent = theme === 'dark' ? 'Light' : 'Dark'; };
  themeLabel();
  $('btn-theme').onclick = () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    store.set('ff-theme', theme);
    themeLabel();
    setBase(theme === 'light' ? 'light' : 'earth');
  };
  $('btn-replay').onclick = () => { stopTour(); intro(); };
  $('btn-tour').onclick = tour;
  $('btn-log').onclick = () => document.body.classList.toggle('nolog');
  $('log-close').onclick = () => document.body.classList.add('nolog');
  $('btn-hide').onclick = () => { document.body.classList.toggle('hidepanels'); $('btn-hide').textContent = document.body.classList.contains('hidepanels') ? 'Show panels' : 'Hide panels'; };
  $('layers-btn').onclick = () => $('layers').classList.toggle('open');
  for (const b of $('layers').querySelectorAll('[data-mode]')) b.onclick = () => setBase(b.dataset.mode);
  for (const k of ['glow', 'bounds', 'labels']) {
    const cb = $(`hl-${k}`);
    cb.checked = highlights[k];
    cb.onchange = () => { highlights[k] = cb.checked; store.set('ff-hl', highlights); if (map) setHighlights(map, highlights); };
  }
  const kinds = Object.keys(POI_COLORS).filter((k) => data.counts.poi_kinds[k]);
  $('poi-toggles').innerHTML = kinds.map((k) => `<label class="sw"><input type="checkbox" data-k="${k}" ${poiOn.has(k) ? 'checked' : ''}><i style="background:${POI_COLORS[k]}"></i>${esc(data.kinds[k])}</label>`).join('');
  for (const cb of $('poi-toggles').querySelectorAll('input')) cb.onchange = () => { if (cb.checked) poiOn.add(cb.dataset.k); else poiOn.delete(cb.dataset.k); if (map) setPoiKinds(map, poiOn); };
  $('ctl-in').onclick = () => map?.zoomIn();
  $('ctl-out').onclick = () => map?.zoomOut();
  $('ctl-home').onclick = () => { closeCard(); map?.flyTo({ ...overview, pitch: is3d ? 48 : 0, duration: 2000 }); };
  $('ctl-tilt').textContent = is3d ? '2D' : '3D';
  $('ctl-tilt').onclick = () => { is3d = !is3d; $('ctl-tilt').textContent = is3d ? '2D' : '3D'; map?.easeTo({ pitch: is3d ? 50 : 0, bearing: 0, duration: 800 }); };
  $('ctl-locate').onclick = locateMe;
  $('loc-close').onclick = () => { $('loc-help').hidden = true; };
  $('loc-retry').onclick = () => { $('loc-help').hidden = true; locateMe(); };
  for (const b of $('layers').querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === baseMode);
}

function setBase(mode) {
  baseMode = mode;
  store.set('ff-base2', mode);
  for (const b of $('layers').querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === mode);
  if (map?.getLayer('bld')) { setBaseMode(map, mode); applySun(); }
}

function switchCity(id) {
  const u = new URL(location.href);
  u.search = '';
  u.hash = id;
  location.replace(u.toString());
  location.reload();
}

/** Glowing pins on the globe for every city that has Flat Finder data. Shown when zoomed out. */
function addCityPins() {
  const pins = [];
  const placed = [];
  for (const [id, c] of Object.entries(cities)) {
    if (!c.center) continue;
    const el = document.createElement('button');
    // a city close to one already pinned shows its label below the dot, so Kathmandu and Pokhara do not overlap
    const below = placed.some((p) => Math.abs(p[0] - c.center[0]) < 4 && Math.abs(p[1] - c.center[1]) < 4);
    placed.push(c.center);
    el.className = `city-pin${id === cityId ? ' here' : ''}${below ? ' below' : ''}`;
    el.innerHTML = `<i></i><span>${esc(c.name)}<small>${esc(c.country)} · Flat Finder data</small></span>`;
    el.onclick = (e) => { e.stopPropagation(); if (id === cityId) map.flyTo({ ...overview, duration: 3500, essential: true }); else switchCity(id); };
    pins.push(new maplibregl.Marker({ element: el, anchor: below ? 'top' : 'bottom' }).setLngLat(c.center).addTo(map));
  }
  const sync = () => document.body.classList.toggle('far', map.getZoom() < 8.5);
  map.on('zoom', sync);
  sync();
}

// ---------- camera: orbit and street level ----------
let orbitRaf = null;
let raysOn = true;

function camButtons() {
  return `<div class="cam">
    <button id="cam-orbit" title="Circle the camera around this place"><svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="9" ry="4"/><path d="M12 3v3M19 7l-2 1"/><circle cx="12" cy="12" r="2"/></svg><span>Orbit</span></button>
    <button id="cam-street" title="Drop to street level among the buildings"><svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="2"/><path d="M12 8v6M9 21l3-7 3 7M8 11h8"/></svg><span>Street level</span></button>
    <button id="cam-lines" title="Show or hide walking lines to nearby places"><svg viewBox="0 0 24 24"><path d="M4 18 10 8M10 8l10 4M10 8l-2-5"/><circle cx="10" cy="8" r="2"/></svg><span>Walk lines</span></button>
  </div>`;
}
function renderCamState() {
  $('cam-orbit')?.classList.toggle('on', !!orbitRaf);
  $('cam-lines')?.classList.toggle('on', raysOn);
}
function stopOrbit() {
  if (orbitRaf) cancelAnimationFrame(orbitRaf);
  orbitRaf = null;
  renderCamState();
}
function startOrbit(speed = 0.009) {
  if (!map || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (orbitRaf) cancelAnimationFrame(orbitRaf);
  let last = performance.now();
  const step = (t) => {
    map.setBearing(map.getBearing() + (t - last) * speed);
    last = t;
    orbitRaf = requestAnimationFrame(step);
  };
  orbitRaf = requestAnimationFrame(step);
  renderCamState();
}
function selectedPoint() {
  const it = areaById.get(selected) || homeById.get(selected);
  return it ? [it.lng, it.lat] : null;
}
function orbitSelected() {
  const c = selectedPoint();
  if (!c || !map) return;
  const home = homeById.has(selected);
  map.easeTo({ center: c, zoom: Math.max(map.getZoom(), home ? 16.4 : 14.2), pitch: 62, duration: 1400, essential: true });
  map.once('moveend', () => startOrbit());
  renderCamState();
}
function bearingTo(a, b) {
  const r = Math.PI / 180;
  const y = Math.sin((b[0] - a[0]) * r) * Math.cos(b[1] * r);
  const x = Math.cos(a[1] * r) * Math.sin(b[1] * r) - Math.sin(a[1] * r) * Math.cos(b[1] * r) * Math.cos((b[0] - a[0]) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}
function streetLevel() {
  const c = selectedPoint();
  if (!c || !map) return;
  stopOrbit();
  // look towards the nearest station (or bus park) so the view opens down a real street
  const kinds = data.city.country === 'Nepal' ? ['bus_station', 'supermarket'] : ['train', 'light_rail', 'supermarket'];
  let target = null;
  for (const k of kinds) {
    for (const p of data.pois) if (p.k === k) { const d = distM(c, [p.lng, p.lat]); if (!target || d < target.d) target = { d, p }; }
    if (target) break;
  }
  const brg = target ? bearingTo(c, [target.p.lng, target.p.lat]) : map.getBearing();
  // stand a little back from the building, facing it and the street beyond
  const back = 0.0006;
  const from = [c[0] - Math.sin(brg * Math.PI / 180) * back / Math.cos(c[1] * Math.PI / 180), c[1] - Math.cos(brg * Math.PI / 180) * back];
  map.flyTo({ center: from, zoom: 18.3, pitch: 80, bearing: brg, duration: 3200, essential: true });
  toast('Street level. Drag to look around; right-drag or two fingers to turn.');
}

// ---------- walking lines to the nearest everyday places ----------
const RAY_KINDS = {
  Australia: ['train', 'light_rail', 'ferry', 'beach', 'park', 'supermarket', 'school', 'hospital'],
  Nepal: ['bus_station', 'park', 'supermarket', 'school', 'hospital', 'uni'],
};
function showRays(item) {
  if (!map || !item) return;
  if (!raysOn) { setRays(map, [], []); return; }
  const from = [item.lng, item.lat];
  const lines = [];
  const ends = [];
  for (const k of RAY_KINDS[data.city.country]) {
    const want = item.near?.[k]?.name;
    let best = null;
    for (const p of data.pois) {
      if (p.k !== k) continue;
      const d = distM(from, [p.lng, p.lat]);
      const score = want && p.name === want ? d * 0.5 : d; // prefer the same place the card names
      if (!best || score < best.score) best = { score, d, p };
    }
    if (!best || best.d > (k === 'train' || k === 'beach' ? 6000 : 3500)) continue;
    const c = POI_COLORS[k] || '#ffffff';
    const name = best.p.name || data.kinds[k];
    const label = `${name.length > 24 ? name.slice(0, 23) + '…' : name} · ${walkMins(best.d)} min`;
    lines.push({ type: 'Feature', properties: { c }, geometry: { type: 'LineString', coordinates: [from, [best.p.lng, best.p.lat]] } });
    ends.push({ type: 'Feature', properties: { c, label }, geometry: { type: 'Point', coordinates: [best.p.lng, best.p.lat] } });
  }
  setRays(map, lines, ends);
}

// ---------- time of day: the real sun ----------
const TZ = { Australia: 'Australia/Sydney', Nepal: 'Asia/Kathmandu' };
let sunMinutes = null;   // minutes after local midnight; null = live
let sunPlay = null;

function cityMinutesNow() {
  const tz = TZ[data.city.country];
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  return +parts.find((p) => p.type === 'hour').value * 60 + +parts.find((p) => p.type === 'minute').value;
}
function sunAt(minutes) {
  const tz = TZ[data.city.country];
  const when = localTimeToday(tz, minutes);
  return sunPosition(when, data.city.center[1], data.city.center[0]);
}
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
function applySun() {
  if (!map?.getLayer('bld') || !data) return;
  const live = sunMinutes == null;
  const m = live ? cityMinutesNow() : sunMinutes;
  const sun = sunAt(m);
  const phase = setSun(map, sun, baseMode);
  const hh = String(Math.floor(m / 60)).padStart(2, '0'), mm = String(m % 60).padStart(2, '0');
  $('sun-time').textContent = `${hh}:${mm}`;
  const word = { night: 'Night', dusk: sun.alt > -2 ? 'Sunset glow' : 'Dusk', golden: 'Golden hour', day: 'Daylight' }[phase];
  $('sun-label').textContent = `${live ? 'Live · ' : ''}${word} in ${data.city.name.replace(' Valley', '')}` +
    (sun.alt > 0 ? ` · sun ${Math.round(sun.alt)}° high in the ${COMPASS[Math.round(sun.az / 45) % 8]}` : '');
  $('sun-range').value = m;
  $('sunbar').dataset.phase = phase;
  for (const b of $('sunbar').querySelectorAll('[data-m]')) b.classList.remove('on');
}
function goldenMinute() {
  for (let m = 13 * 60; m < 22 * 60; m += 5) if (sunAt(m).alt < 7) return m;
  return 18 * 60;
}
function buildSun() {
  $('sun-range').oninput = () => { stopSunPlay(); sunMinutes = +$('sun-range').value; applySun(); };
  $('sun-now').onclick = () => { stopSunPlay(); sunMinutes = null; applySun(); toast('Live: the sun as it is right now'); };
  for (const b of $('sunbar').querySelectorAll('[data-m]')) {
    b.onclick = () => {
      stopSunPlay();
      sunMinutes = b.dataset.m === 'golden' ? goldenMinute() : +b.dataset.m;
      applySun();
      b.classList.add('on');
    };
  }
  $('sun-play').onclick = () => {
    if (sunPlay) { stopSunPlay(); return; }
    // a day in about 20 seconds
    sunMinutes = sunMinutes ?? cityMinutesNow();
    $('sun-play').classList.add('live');
    $('sun-play').textContent = '❚❚';
    sunPlay = setInterval(() => { sunMinutes = (sunMinutes + 6) % 1440; applySun(); }, 80);
  };
  setInterval(() => { if (sunMinutes == null) applySun(); }, 60000); // live mode follows the clock
}
function stopSunPlay() {
  if (!sunPlay) return;
  clearInterval(sunPlay);
  sunPlay = null;
  $('sun-play').classList.remove('live');
  $('sun-play').textContent = '▶';
}

// ---------- my location ----------
let me = null;          // { lng, lat, acc }
let meMarker = null;

function inRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function areaAt(lng, lat) {
  const f = shapesAreas.features.find((x) => x.geometry.coordinates.some((poly) => inRing([lng, lat], poly[0])));
  return f ? areaById.get(f.properties.id) : null;
}
function distM(a, b) {
  const r = Math.PI / 180, x = (b[0] - a[0]) * r * Math.cos(((a[1] + b[1]) / 2) * r), y = (b[1] - a[1]) * r;
  return Math.round(Math.sqrt(x * x + y * y) * 6371008);
}
function circle(lng, lat, m) {
  const pts = [];
  for (let i = 0; i <= 64; i++) {
    const t = (i / 64) * 2 * Math.PI;
    pts.push([lng + (m / (111320 * Math.cos(lat * Math.PI / 180))) * Math.cos(t), lat + (m / 110540) * Math.sin(t)]);
  }
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [pts] } };
}

/** Which browser and device, so the help sheet can show the right steps first. */
function browserKey() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios';
  if (/Android/.test(ua)) return /SamsungBrowser/.test(ua) ? 'samsung' : 'android';
  if (/Edg\//.test(ua)) return 'edge';
  if (/Firefox\//.test(ua)) return 'firefox';
  if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) return 'safari';
  return 'chrome';
}

function showLocHelp(reason) {
  const framed = window.self !== window.top;
  const insecure = !window.isSecureContext;
  const steps = {
    chrome: ['Chrome on a computer', 'Click the icon at the left of the address bar (the slider or lock), open <b>Site settings</b>, set <b>Location</b> to <b>Allow</b>, then reload. On a Mac also check System Settings → Privacy &amp; Security → Location Services → Google Chrome is on. On Windows: Settings → Privacy &amp; security → Location → on.'],
    android: ['Chrome on Android', 'Turn on Location in the quick settings. Then in Chrome tap ⋮ → <b>Settings</b> → <b>Site settings</b> → <b>Location</b>, make sure it is on and this site is not under Blocked. Reload the page.'],
    samsung: ['Samsung Internet', 'Turn on Location in the quick settings. Tap ≡ → <b>Settings</b> → <b>Sites and downloads</b> → <b>Site permissions</b> → <b>Location</b>, allow this site, then reload.'],
    ios: ['Safari or Chrome on iPhone / iPad', 'Open the Settings app → <b>Privacy &amp; Security</b> → <b>Location Services</b> → on. Scroll to <b>Safari Websites</b> (or <b>Chrome</b>) → <b>While Using the App</b>. Back in Safari, tap <b>aA</b> in the address bar → <b>Website Settings</b> → <b>Location</b> → <b>Allow</b>. Reload.'],
    safari: ['Safari on a Mac', 'Safari menu → <b>Settings</b> → <b>Websites</b> → <b>Location</b>, set this site to <b>Allow</b>. Also System Settings → Privacy &amp; Security → Location Services → Safari is on. Reload.'],
    firefox: ['Firefox', 'Click the icon at the left of the address bar, find <b>Access your location</b> and clear the block (×). Reload and choose <b>Allow</b> when asked.'],
    edge: ['Microsoft Edge', 'Click the lock at the left of the address bar → <b>Permissions for this site</b> → <b>Location</b> → <b>Allow</b>. On Windows: Settings → Privacy &amp; security → Location → on. Reload.'],
  };
  const key = browserKey();
  const order = [key, ...Object.keys(steps).filter((k) => k !== key)];
  $('loc-why').innerHTML = framed
    ? 'This copy of Flat Finder is shown inside another page (a preview), and that page does not pass location through. <b>Open the site directly</b> in Chrome, Safari or any browser and it will ask for your location.'
    : insecure ? 'Browsers only share location with secure pages. Open the <b>https://</b> address of this site.'
      : reason === 'timeout' ? 'Your device took too long to find a position. Step outside or near a window, check that Location is on, and try again.'
        : reason === 'unavailable' ? 'Your device could not work out a position. Check that Location (GPS / Wi-Fi location) is turned on.'
          : 'Location is blocked for this site. Here is how to allow it:';
  $('loc-steps').innerHTML = order.map((k, i) => `<details ${i === 0 ? 'open' : ''}><summary>${steps[k][0]}${i === 0 ? ' <small>(this device)</small>' : ''}</summary><p>${steps[k][1]}</p></details>`).join('');
  $('loc-help').hidden = false;
}

async function locateMe() {
  if (!('geolocation' in navigator) || !window.isSecureContext) { showLocHelp('insecure'); return; }
  try {
    const st = await navigator.permissions?.query({ name: 'geolocation' });
    if (st?.state === 'denied') { showLocHelp('denied'); return; }
  } catch { /* Safari: permissions query not supported, just ask */ }
  $('ctl-locate').classList.add('busy');
  toast('Finding you…');
  navigator.geolocation.getCurrentPosition((p) => {
    $('ctl-locate').classList.remove('busy');
    $('ctl-locate').classList.add('on');
    me = { lng: p.coords.longitude, lat: p.coords.latitude, acc: Math.round(p.coords.accuracy || 0) };
    showMe();
    const a = areaAt(me.lng, me.lat);
    if (a) {
      toast(`You are in ${a.name}${me.acc ? ` (±${me.acc} m)` : ''}`);
      openPlace(a.id, { fly: false });
      map?.flyTo({ center: [me.lng, me.lat], zoom: 15.2, pitch: is3d ? 55 : 0, duration: 2600, essential: true });
    } else {
      const d = distM([me.lng, me.lat], data.city.center);
      toast(`You are ${d > 5000 ? `${Math.round(d / 1000).toLocaleString()} km` : `${d} m`} from ${data.city.name}. Showing where you are.`);
      map?.flyTo({ center: [me.lng, me.lat], zoom: 13, duration: 3000, essential: true });
    }
    if (!$('f-sort').querySelector('[value=me]')) $('f-sort').insertAdjacentHTML('afterbegin', '<option value="me">Closest to me</option>');
    $('f-sort').value = 'me'; sortBy = 'me'; shown = 40; renderResults();
  }, (err) => {
    $('ctl-locate').classList.remove('busy');
    showLocHelp(err.code === 1 ? 'denied' : err.code === 3 ? 'timeout' : 'unavailable');
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
}

function showMe() {
  if (!map || !me) return;
  const ring = { type: 'FeatureCollection', features: [circle(me.lng, me.lat, Math.max(me.acc, 15))] };
  if (map.getSource('me-acc')) map.getSource('me-acc').setData(ring);
  else {
    map.addSource('me-acc', { type: 'geojson', data: ring });
    map.addLayer({ id: 'me-acc', type: 'fill', source: 'me-acc', paint: { 'fill-color': '#4c8dff', 'fill-opacity': 0.16 } });
    map.addLayer({ id: 'me-acc-line', type: 'line', source: 'me-acc', paint: { 'line-color': '#4c8dff', 'line-width': 1.2, 'line-opacity': 0.7 } });
  }
  if (!meMarker) {
    const el = document.createElement('div');
    el.className = 'me-dot';
    el.title = 'You are here';
    meMarker = new maplibregl.Marker({ element: el }).setLngLat([me.lng, me.lat]).addTo(map);
  } else meMarker.setLngLat([me.lng, me.lat]);
}

// ---------- tour ----------
function stopTour() {
  if (!touring) return;
  touring = false;
  clearTimeout(tourTimer);
  map?.stop();
  $('btn-tour').textContent = 'Tour';
  $('btn-tour').classList.remove('live');
}

function tour() {
  if (touring) { stopTour(); return; }
  const list = sorted().filter((a) => states.areaStates.get(a.id) === 'yes').slice(0, 10);
  if (!list.length) { toast('No matches to tour. Loosen your filters.'); return; }
  touring = true;
  $('btn-tour').textContent = 'Stop tour';
  $('btn-tour').classList.add('live');
  let i = 0;
  const next = () => {
    if (!touring) return;
    if (i >= list.length) { stopTour(); closeCard(); map.flyTo({ ...overview, duration: 4000 }); return; }
    openPlace(list[i++].id);
    map.once('moveend', () => { if (touring) startOrbit(0.006); });
    tourTimer = setTimeout(next, 8000);
  };
  next();
}

// ---------- onboarding ----------
function guideSteps() {
  const nepal = data.city.country === 'Nepal';
  return [
    `<div class="k">Flat Finder · ${esc(data.city.name)}</div><h3>Every ${nepal ? 'ward' : 'suburb'} on one night map.</h3>
     <p>${data.counts.areas} ${nepal ? 'wards' : 'suburbs'}, ${data.counts.homes.toLocaleString()} apartment blocks and housing areas and ${data.counts.pois.toLocaleString()} places, from OpenStreetMap.${nepal ? '' : ` Official NSW Government rents for ${data.counts.areas_with_rent} suburbs.`}</p>
     <p>Set what you need on the left. Places that fit <b>light up</b>.</p>`,
    `<h3>What the colours mean</h3><ul>
     <li><b style="color:var(--accent)">Glowing</b>: matches your search. Suburbs shade from pale (cheaper) to deep orange (dearer).</li>
     <li><b style="color:var(--likely)">Amber</b>: passes everything we can check, but no price is published there.</li>
     <li><b>Dark</b>: does not match.</li></ul>
     <p>Buildings stand on their mapped footprints, in 3D by floor count. Tap one for its distances and the rents around it.</p>`,
    nepal
      ? '<h3>Honest about Nepal</h3><p>Nepal publishes no open rent or sale figures by area, so we show none and estimate none. Each ward links to live listings on Nepal Homes, Hamrobazaar and Ghar Gharana.</p><p>Hand-checked rents with a source link can be added to <b>data/verified/</b> and will appear on the cards.</p>'
      : `<h3>Where rents come from</h3><p>Every rent is the median of <b>new leases lodged with NSW Fair Trading</b> (${esc(data.rent_meta.period)}), by postcode, home type and bedrooms, with the middle half and the 1-year change.</p><p>When the government suppresses a figure because too few leases were lodged, we show <b>suppressed</b>, never a guess.</p>`,
    `<h3>Get around</h3><ul><li>Press <b>/</b> to search ${nepal ? 'wards, toles' : 'suburbs, postcodes'} and buildings.</li>
     <li><b>Tour</b> flies through your best ten matches.</li><li>The <b>research log</b> shows where each number came from.</li>
     <li>Switch <b>Night / Dark map / Day map</b> with the layers button, bottom right.</li></ul>`,
  ];
}

function buildOnboarding() {
  $('btn-guide').onclick = openGuide;
  if (!store.get('ff-onboarded', false) && !params.has('nointro') && !location.hash.includes(':')) openGuide();
}

function openGuide() {
  const steps = guideSteps();
  let i = 0;
  const show = () => {
    $('ob-steps').innerHTML = steps.map((_, j) => `<i class="${j <= i ? 'on' : ''}"></i>`).join('');
    $('ob-body').innerHTML = steps[i];
    $('ob-back').hidden = i === 0;
    $('ob-next').textContent = i === steps.length - 1 ? 'Start' : 'Next';
  };
  const done = () => { $('onboard').hidden = true; store.set('ff-onboarded', true); };
  $('ob-next').onclick = () => { if (i === steps.length - 1) done(); else { i++; show(); } };
  $('ob-back').onclick = () => { i = Math.max(0, i - 1); show(); };
  $('ob-skip').onclick = done;
  show();
  $('onboard').hidden = false;
}

// ---------- mobile ----------
function showMobile(tab) {
  for (const b of $('mtabs').querySelectorAll('[data-t]')) b.classList.toggle('on', b.dataset.t === tab);
  $('filters').style.display = tab === 'search' ? '' : 'none';
  $('card').style.display = tab === 'place' ? '' : 'none';
  document.body.classList.remove('collapsed');
}
function buildMobile() {
  if (!mobile) return;
  for (const b of $('mtabs').querySelectorAll('[data-t]')) b.onclick = () => showMobile(b.dataset.t);
  $('m-collapse').onclick = () => document.body.classList.toggle('collapsed');
}

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(t._t);
  t._t = setTimeout(() => { t.hidden = true; }, 3200);
}

boot().catch((e) => { console.error(e); toast(`Could not load the map data: ${e.message}`); });

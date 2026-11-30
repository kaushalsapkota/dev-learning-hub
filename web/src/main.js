import './style.css';
import * as maplibregl from 'maplibre-gl';
// Maptoolkit's controls load only when they are needed (their map, or a line's height profile): a lighter first load
let mtkLib = null;
const mtkControls = () => (mtkLib ||= Promise.all([
  import('@maptoolkit/maplibre-logo-control'), import('@maptoolkit/maplibre-logo-control/style.css'),
  import('@maptoolkit/maplibre-legend-control'), import('@maptoolkit/maplibre-legend-control/style.css'),
  import('@maptoolkit/maplibre-scene3d-control'), import('@maptoolkit/maplibre-scene3d-control/style.css'),
]).then(([lo, , lg, , sc]) => ({ LogoControl: lo.LogoControl, LegendControl: lg.LegendControl, Scene3dControl: sc.Scene3dControl })));
let elevLib = null;
const elevControl = () => (elevLib ||= Promise.all([import('@maptoolkit/maplibre-elevation-control'), import('@maptoolkit/maplibre-elevation-control/style.css')])
  .then(([m]) => m.ElevationControl));
import { BASE_MODES, MTK_LANGS, MTK_STYLES, POI_COLORS, addLayers, addRayLayers, addTransit, baseStyle, createMap, highlightLine, isOwnStyle, mtkStyleUrl, restoreBaseLabels, setAttribution, setBaseMode,
  setHighlights, setOverlayPalette, setPoiKinds, setRadar, setRays, setSun, setTransitTheme, setTransitVisible, setWalkCircle, startFlow, startPulse, startTrains, swapStyle } from './map.js';
import { createModelLayer } from './models.js';
import { startSpace } from './space.js';
import { createHomeMarker } from './marker3d.js';
import { gapM, groupNamed, nameNearest, unpackData } from './pack.js';
import { NEEDS, WALK_M, fetchAround, reverse, summarise } from './explore.js';
import { fetchElevation, fetchWeather, hourAt, windFrom } from './weather.js';
import { localTimeToday, sunPosition } from './sun.js';
import { createFeed } from './feed.js';
import { createHero } from './hero.js';
import { BEDS, DEFAULT_CRITERIA, NEAR, evaluate, listingLinks, metres, money, rentFor, saleFor, search, toCSV, walkMins } from './filters.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const params = new URLSearchParams(location.search);
// repeat visits start from the browser's own copy of the app and its data (public/sw.js); ?nosw switches it off
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  if (params.has('nosw')) navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
  else addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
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
let baseMode = BASE_MODES.includes(params.get('map')) ? params.get('map') : store.get('ff-base3', 'light');
let theme = document.documentElement.dataset.theme || store.get('ff-theme', null) || 'dark';
let mtkStyle = MTK_STYLES.includes(params.get('mtk')) ? params.get('mtk') : store.get('ff-mtk', 'summer');
let mtkLogo = null;
let mtkLegend = null;          // Maptoolkit's legend of what is on screen
let mtkScene = null;           // Maptoolkit's 3D scene: buildings with roof shapes, landmarks, trees
let mtkLang = MTK_LANGS[params.get('lang')] ? params.get('lang') : store.get('ff-mtk-lang', store.get('ff-mtk-en', false) ? 'en' : ''); // Maptoolkit label language ('' = local names)
let elevCtl = null;            // elevation profile of a picked line
let styleBusy = false;         // a base-map style swap is in flight
let transit = null;            // the city's train / metro / light-rail / tram lines (GeoJSON)
let lineKey = null;            // one line picked in the legend
let inSpace = false; // zoomed out to the globe: the panels turn to dark glass against the stars
let transitOn = store.get('ff-transit', true);
let trainsOn = store.get('ff-trains', true);
const stationLines = new Map(); // "train|Penrith" -> [{ b, c, m }]
let models = [];               // real-roof 3D landmarks built with Blosm
let modelLayer = null;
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
  const groups = {};
  for (const [id, c] of Object.entries(cities)) (groups[c.country] ||= []).push([id, c]);
  $('city-pick').replaceChildren(...Object.entries(groups).map(([country, list]) => {
    const g = document.createElement('optgroup');
    g.label = country;
    g.append(...list.map(([id, c]) => new Option(c.name, id, false, id === cityId)));
    return g;
  }));
  $('city-pick').onchange = () => switchCity($('city-pick').value);
  // building footprints are only drawn from zoom 11.5: the first view does not wait for them
  const shapesP = fetch(`data/${cityId}-shapes.geojson`).then((r) => r.json()).catch(() => null);
  const shapes = { type: 'FeatureCollection', features: [] };
  const [d, areas] = await Promise.all([
    fetch(`data/${cityId}.json`).then((r) => r.json()),
    fetch(`data/${cityId}-areas.geojson`).then((r) => r.json()),
  ]);
  data = unpackData(d);
  shapesAreas = areas;
  for (const p of data.pois) if (p.lines && p.name) stationLines.set(`${p.k}|${p.name}`, p.lines);
  const linesP = data.transit ? fetch(data.transit.file).then((r) => r.json()).catch(() => null) : Promise.resolve(null);
  const modelsP = fetch('models/models.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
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
  // the research log's lines come in their own file, once the map is up
  if (data.events_file) {
    const later = window.requestIdleCallback || ((f) => setTimeout(f, 1500));
    later(() => fetch(data.events_file).then((r) => r.json()).then((j) => { data.events = j.events; feed.setEvents(j.events); }).catch(() => {}));
  }
  // the research log stays tucked away until asked for: a calmer first screen
  if (mobile || !store.get('ff-log', false)) document.body.classList.add('nolog');

  try {
    map = createMap('map', { center: data.city.center, zoom: data.city.zoom, mobile });
    window.__map = map; // handy in the console
    startSpace(map, $('space'));
    const spaceTheme = () => { const s = map.getZoom() < 4.4; if (s !== inSpace) { inSpace = s; syncTheme(); } };
    map.on('zoom', spaceTheme);
    spaceTheme();
  } catch {
    $('note').textContent = 'Your browser could not start WebGL, so the map is off. Filters and results still work.';
    apply();
    feed.ambient();
    return;
  }
  const pts = { type: 'FeatureCollection', features: data.homes.map((h) => ({ type: 'Feature', properties: { id: h.id, name: h.name || '', nm: h.name ? 1 : 0 }, geometry: { type: 'Point', coordinates: [h.lng, h.lat] } })) };
  const pois = { type: 'FeatureCollection', features: data.pois.map((p, i) => ({ type: 'Feature', properties: { k: p.k, name: p.name || '', i }, geometry: { type: 'Point', coordinates: [p.lng, p.lat] } })) };
  map.once('style.load', () => {
    addLayers(map, { areas, shapes, pts, pois });
    shapesP.then((s) => { if (s) map.getSource('shapes')?.setData(s); });
    addRayLayers(map);
    addMarker();
    setBaseMode(map, baseMode === 'mtk' ? 'light' : baseMode, baseOpts());
    document.body.classList.toggle('vivid', baseMode === 'vivid');
    document.body.classList.toggle('mtk', baseMode === 'mtk');
    applySun();
    setHighlights(map, highlights);
    setPoiKinds(map, poiOn);
    startPulse(map);
    startFlow(map);
    linesP.then((l) => {
      if (!l) return;
      const add = () => {
        transit = l;
        addTransit(map, l);
        setTransitVisible(map, transitOn, trainsOn);
        setTransitTheme(map, transitTheme(), lineKey);
        startTrains(map, l);
        buildLegend();
      };
      if (styleBusy) map.once('style.load', () => setTimeout(add, 0)); else add();
    });
    modelsP.then((all) => {
      models = Object.entries(all).filter(([, m]) => m.city === cityId).map(([id, m]) => ({ id, ...m }));
      if (styleBusy) map.once('style.load', () => setTimeout(addModels, 0)); else addModels();
    });
    if (baseMode === 'mtk') enterMaptoolkit();
    addCityPins();
    buildHud();
    map.on('zoomend', () => { const live = sunMinutes == null; setEffects(live ? wx?.now : hourAt(wx, sunMinutes, sunDay)); });
    addEventListener('resize', () => { if (fx.raf) setEffects(sunMinutes == null ? wx?.now : hourAt(wx, sunMinutes, sunDay)); });
    if (radarOn) applyRadar();
    let legendTimer = 0;
    map.on('moveend', () => { clearTimeout(legendTimer); legendTimer = setTimeout(() => mtkLegend?.update(), 700); });
    for (const ev of ['dragstart', 'wheel', 'touchstart', 'pitchstart', 'rotatestart']) map.on(ev, (e) => { if (e.originalEvent) { stopTour(); stopOrbit(); stopScenic(); } });
    const pop = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12 });
    map.on('click', (e) => {
      stopTour();
      const f = map.queryRenderedFeatures(e.point, { layers: ['bld', 'glow', 'site-fill', 'area-fill'] });
      const b = f.find((x) => x.layer.id !== 'area-fill');
      if (b) return openPlace(b.properties.id, { fly: false });
      const a = f.find((x) => x.layer.id === 'area-fill');
      const z = map.getZoom();
      if (a && z < 13.5) return openPlace(a.properties.id, { fly: false });
      if (baseMode === 'mtk' && mtkWhatsHere(e)) return;
      if (z >= 9) return openExplore(e.lngLat);
    });
    // right-click (or long-press on touch screens) explores any point, at any zoom
    map.on('contextmenu', (e) => { e.preventDefault?.(); stopTour(); openExplore(e.lngLat); });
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
      const lines = data.pois[p.i]?.lines;
      pop.setLngLat(e.lngLat).setHTML(`<b>${esc(p.name || data.kinds[p.k])}</b><br>${esc(data.kinds[p.k])}${lines ? `<div class="lbs">${lines.map(lineBadge).join('')}</div>` : ''}`).addTo(map);
    });
    map.on('mouseleave', 'poi', () => { map.getCanvas().style.cursor = ''; pop.remove(); });
    map.on('mousemove', 'transit-line', (e) => {
      if (map.getZoom() < 9 || map.queryRenderedFeatures(e.point, { layers: ['poi'] }).length) return;
      const p = e.features[0].properties;
      const l = data.transit?.legend.find((x) => x.k === p.key);
      if (!l) return;
      pop.setLngLat(e.lngLat).setHTML(`<div class="lbs">${lineBadge(l)}</div><b>${esc(l.n)}</b><br><span class="muted">${esc(MODE_WORD[l.m] || 'Line')}</span>`).addTo(map);
    });
    map.on('mouseleave', 'transit-line', () => pop.remove());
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
  // ?at=lng,lat,zoom,pitch,bearing (from the Weekly's "Fly there in 3D"): straight to that view
  const at = params.get('at')?.split(',').map(Number);
  if (at?.length >= 2 && at.every(Number.isFinite)) {
    map.jumpTo({ ...overview, zoom: 11 });
    apply();
    map.flyTo({ center: [at[0], at[1]], zoom: at[2] || 16.5, pitch: at[3] ?? 60, bearing: at[4] || 0, duration: 4200, essential: true });
    return;
  }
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

// What the city's official rent source is, in words (NSW bond data by postcode; Victoria's Rental Report by suburb).
const RM = () => data.rent_meta || {};
// an Australian city whose state's official rents are not in the map yet (Victoria's file, Queensland, WA, SA, ACT)
const rentsPending = () => data.city.country === 'Australia' && (!data.rent_meta || !!RM().pending);
const stateWord = () => STATE_NAME[data.city.state] || data.city.state || '';
const hasRents = () => !!data.rent_meta && !RM().pending;
const STATE_NAME = { NSW: 'NSW', VIC: 'Victorian', QLD: 'Queensland', WA: 'Western Australian', SA: 'South Australian', ACT: 'ACT' };
function rentSourceLine() {
  const r = RM();
  if (r.pending) return `Official ${stateWord()} rents (${r.publisher} ${r.name}) are being added.`;
  if (!data.rent_meta) return `Official ${stateWord()} rents are being added.`;
  return `${r.publisher} ${r.name}`;
}

let hero = null;
function buildPanel() {
  const c = data.city;
  // the picture header only runs where it is shown (a calmer map page keeps it hidden)
  if (getComputedStyle($('hero')).display !== 'none') {
    hero = createHero($('hero'), { country: c.country, city: cityId });
    const s0 = sunAt(cityMinutesNow());
    hero.update({ alt: s0.alt, az: s0.az });
  }
  const nepal = c.country === 'Nepal';
  const areaWord = nepal ? 'wards' : 'suburbs';
  document.title = `Flat Finder · ${c.name}`;
  const short = c.name.replace(' Valley', '').replace(/ \(.*\)$/, '');
  $('ttl').innerHTML = nepal ? `Find the flat<br>that <em>fits</em> in ${esc(short)}.` : `Find the place<br>that <em>fits</em> in ${esc(short)}.`;
  $('lede').textContent = `${data.counts.areas.toLocaleString()} ${areaWord} · ${data.counts.homes.toLocaleString()} apartment blocks and housing areas · ${data.counts.pois.toLocaleString()} places mapped`;
  $('count-k').textContent = `Matching ${areaWord}`;
  $('note').innerHTML = nepal
    ? `${data.counts.areas} wards · ${data.counts.homes.toLocaleString()} buildings from OpenStreetMap · Nepal publishes no official rent data`
    : rentsPending() ? `${data.counts.areas} suburbs · ${data.counts.homes.toLocaleString()} buildings · official ${stateWord()} rents being added`
      : `${data.counts.areas} suburbs · official ${STATE_NAME[c.state] || ''} rents for ${data.counts.areas_with_rent} · ${esc(RM().period)}<span class="legend-dot" style="background:var(--accent)"></span>match<span class="legend-dot" style="background:var(--likely)"></span>no price`;
  $('about').innerHTML = (nepal
    ? 'Nepal publishes no open rent or sale figures by area, so none are shown or estimated. Each ward links to live listings. '
    : rentsPending() ? `${esc(rentSourceLine())} Until then, suburbs are matched on location and amenities, and each card links to live listings. `
      : `Rents are the ${esc(RM().measure)} (${esc(RM().period)}), from the ${esc(rentSourceLine())}, by ${esc(RM().basis)}, home type and bedrooms.${RM().sales_period ? ` Sale prices are settled sales (${esc(RM().sales_period)}).` : ''} Where the government holds a figure back because too few homes were let, we show nothing rather than guess. `) +
    'Distances are straight lines to the nearest mapped place; walking minutes use 80 m a minute. ' +
    data.sources.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join(' · ');
  for (const [id, f] of [['dl-areas', `${cityId}-areas.csv`], ['dl-homes', `${cityId}-homes.csv`]]) {
    $(id).href = `data/${f}`;
    $(id).onclick = async (e) => { e.preventDefault(); const t = await fetch(`data/${f}`).then((r) => r.text()); saveFile(f, t); };
  }
  $('dl-results').onclick = exportResults;
  $('sec-type').hidden = nepal;
  $('f-mode').querySelector('[data-m=buy]').disabled = nepal || !hasRents() || !data.areas.some((a) => a.sales);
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
    const label = n.k === 'light_rail' && data.kinds.light_rail === 'Tram stop' ? 'Tram' : n.label.replace(' / metro station', '').replace(' / pool', '');
    return chip(`${label}${v ? `<small>≤ ${metres(v)}</small>` : ''}`, !!v, () => {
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
    : rentsPending() ? `Official ${stateWord()} rents are being added. Until then a budget marks suburbs amber.`
      : crit.mode === 'rent' ? `Official ${RM().measure} in the ${RM().basis}, for the type and bedrooms you picked.` : 'Median settled sale price. Sales are published for units and houses, not by bedrooms.';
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
  clearExplore();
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
  clearExplore();
  stopOrbit();
  if (map) setRays(map, [], []);
  setSel(null);
  homeMarker?.set(null);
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
  nameNear(h);
  const el = $('card');
  el.hidden = false;
  el.innerHTML = '<button class="iconbtn x" id="card-x" aria-label="Close">×</button>' + (a ? areaCard(a) : homeCard(h));
  $('card-x').onclick = closeCard;
  $('cam-orbit').onclick = () => (orbitRaf ? stopOrbit() : orbitSelected());
  $('cam-street').onclick = streetLevel;
  $('cam-lines').onclick = () => { raysOn = !raysOn; showRays(areaById.get(selected) || homeById.get(selected)); renderCamState(); };
  renderCamState();
  for (const li of el.querySelectorAll('[data-open]')) li.onclick = () => openPlace(li.dataset.open);
  homeMarker?.set(markerTarget());
  fillContacts(a, h);
}

function nearList(item, keys) {
  const rows = keys.filter((k) => item.near?.[k]).map((k) => {
    const n = item.near[k];
    return `<span class="ic"><svg viewBox="0 0 24 24">${ICON[k] || ICON.park}</svg></span>
      <span class="lbl">${esc(data.kinds[k])}${n.name ? `<small>${esc(n.name)}${stationBadges(k, n.name)}</small>` : ''}</span>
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
  if (rentsPending()) return `<p class="empty">Official Victorian rents (${esc(RM().publisher)} ${esc(RM().name)}) are being added to Flat Finder. Meanwhile, check the live listings below.</p>`;
  if (!a.rent) return `<p class="empty">No official rents were published for ${esc(RM().basis === 'postcode' ? `postcode ${a.postcode || '?'}` : a.name)} this period.</p>`;
  const quart = RM().has_quartiles !== false;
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
        ? `<td><b>${money(r.median, c.currency)}</b></td>${quart ? rangeBar(r, lo, hi) : ''}`
        : `<td class="na">not published</td>${quart ? '<td></td>' : ''}`}<td>${r.new_bonds ?? `<span class="na">${quart ? '≤30' : '—'}</span>`}</td>${pct(r.yoy)}</tr>`;
    }).join('');
    if (body) rows += `<tr><th class="grp" colspan="${quart ? 5 : 4}">${label}</th></tr>${body}`;
  }
  const basis = RM().basis === 'postcode' ? `postcode ${esc(a.postcode)}${a.postcode_from ? ` (${esc(a.postcode_from)})` : ''}` : `${esc(a.rent_group || a.name)}`;
  return `<div class="tbl-wrap"><table><tr><th></th><th>Median</th>${quart ? '<th>Middle half</th>' : ''}<th>${quart ? 'New' : 'Lettings'}</th><th>1 yr</th></tr>${rows}</table></div>
    <p class="src">${esc(RM().measure)}, ${esc(RM().period)}, ${basis}. <a href="${esc(RM().url)}" target="_blank" rel="noopener">${esc(RM().publisher)} ${esc(RM().name)}</a>. "Not published" means too few homes were let for the government to publish a figure.</p>`;
}

function salesTable(a) {
  if (!a.sales) return '';
  const c = data.city;
  const rows = [['unit', 'Units (strata)'], ['house', 'Houses (non-strata)']].filter(([k]) => a.sales[k]).map(([k, l]) => {
    const s = a.sales[k];
    const hl = crit.mode === 'buy' && (crit.type === k || (k === 'house' && crit.type === 'townhouse'));
    return `<tr class="${hl ? 'hl' : ''}"><td>${l}</td><td><b>${money(s.median, c.currency)}</b></td><td>${money(s.q1, c.currency)}–${money(s.q3, c.currency)}</td><td>${s.count ?? '≤30'}</td>${pct(s.yoy)}</tr>`;
  }).join('');
  return `<h4>Sale prices <small>${esc(RM().sales_period)}</small></h4><div class="tbl-wrap"><table><tr><th></th><th>Median</th><th>Middle half</th><th>Sales</th><th>1 yr</th></tr>${rows}</table></div>`;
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
  const gm = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${a.name.replace(/-\d+$/, '')} ${nepal ? 'Nepal' : `${c.state || ''} ${a.postcode || ''}`}`)}`;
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
      : `<h4>Weekly rent <small>${esc(RM().period || '')}</small></h4>${rentTable(a)}${salesTable(a)}`}
    <h4>Nearest from the centre</h4>
    ${nearList(a, AREA_NEAR[c.country])}
    <div id="card-contacts" class="contacts-slot"></div>
    <h4>Live listings &amp; maps</h4>
    <div class="links">${listingLinks(a, c).map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`).join('')}
      <a href="${gm}" target="_blank" rel="noopener">Google Maps ↗</a>
      <a href="${appleMaps(a.lat, a.lng, `${a.name.replace(/-\d+$/, '')} ${nepal ? 'Nepal' : c.state || ''}`)}" target="_blank" rel="noopener">Apple Maps ↗</a>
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
        <p class="src">Suburb figures (${esc(RM().publisher)}, ${esc(RM().period)}). One building can sit above or below them.</p>`
      : '<p class="empty">No unit rents published for this postcode.</p>'}` : ''}
    ${nepal ? `<h4>Rent</h4><p class="empty">No open rent data in Nepal. Ask the building, or check the listings below.</p>${verifiedRows((data.verified || []).filter((v) => v.home && h.name && v.home.toLowerCase() === h.name.toLowerCase()))}` : ''}
    <h4>Nearest</h4>
    ${nearList(h, keys)}
    <div id="card-contacts" class="contacts-slot"></div>
    <h4>Links</h4>
    <div class="links">
      <a href="https://www.google.com/maps/search/?api=1&query=${h.lat},${h.lng}" target="_blank" rel="noopener">Google Maps ↗</a>
      <a href="https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lng}" target="_blank" rel="noopener">Directions ↗</a>
      <a href="${appleMaps(h.lat, h.lng, h.name || h.addr || h.kind)}" target="_blank" rel="noopener">Apple Maps ↗</a>
      <a href="https://www.openstreetmap.org/${esc(h.osm)}" target="_blank" rel="noopener">OpenStreetMap ↗</a>
      ${h.website ? `<a href="${esc(h.website)}" target="_blank" rel="noopener">Website ↗</a>` : ''}
      ${a ? listingLinks(a, c).slice(0, 2).map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`).join('') : ''}
    </div>
    <p class="src">Building facts from OpenStreetMap. The 3D shape is the mapped footprint, or a small square marked approximate where none is mapped; height comes from mapped floors, else a default. Distances are straight lines.</p>`;
}

// ---------- packed data (pipeline/pack.py, src/pack.js): names of a building's nearest places, found when its card opens ----------
let poisByKind = null;
function nameNear(h) {
  if (!h || h._named || !data.pack) return;
  h._named = true;
  poisByKind ||= groupNamed(data.pois);
  nameNearest(h, poisByKind);
}

// ---------- contacts: renting help, council, agents and property managers, places with phone and website ----------
// one small file per city, fetched the first time a card opens (the first screen does not wait for it)
let contactsP = null;
const contactsFor = () => (contactsP ||= fetch(`data/${cityId}-contacts.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : null);
const telOf = (ph) => `tel:${String(ph).replace(/[^\d+]/g, '')}`;
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'website'; } };
function contactRow(name, sub, c, mapsQuery) {
  const bits = [];
  if (c.ph) bits.push(`<a class="ct-ph" href="${esc(telOf(c.ph))}">${esc(c.ph)}</a>`);
  if (safeUrl(c.web)) bits.push(`<a href="${esc(c.web)}" target="_blank" rel="noopener">${esc(hostOf(c.web))} ↗</a>`);
  if (c.em) bits.push(`<a href="mailto:${esc(c.em)}">${esc(c.em)}</a>`);
  if (!c.ph && mapsQuery) bits.push(`<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}" target="_blank" rel="noopener">Phone and hours on Maps ↗</a>`);
  const extra = [c.ad, c.hours || c.oh].filter(Boolean).map(esc).join(' · ');
  return `<li><div class="ct-n">${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ''}</div>${extra ? `<div class="ct-x">${extra}</div>` : ''}<div class="ct-l">${bits.join('')}</div></li>`;
}
async function fillContacts(a, h) {
  const id = selected;
  const ct = await contactsFor();
  const slot = $('card-contacts');
  if (!ct || !slot || selected !== id) return;
  const area = a || (h && areaById.get(h.area));
  const at = a || h;
  const where = data.city.country === 'Nepal' ? 'Nepal' : data.city.state || '';
  const parts = [];
  if (ct.help?.length) {
    parts.push(`<div class="ct-g"><div class="ct-k">Renting help <small>free, official</small></div><ul>${ct.help.map((x) => contactRow(x.name, x.what, x)).join('')}</ul></div>`);
  }
  const muni = area?.muni;
  const ckey = muni && (ct.councils[muni] ? muni : Object.keys(ct.councils).find((k) => k.toLowerCase().startsWith(muni.toLowerCase())));
  if (ckey) parts.push(`<div class="ct-g"><div class="ct-k">${data.city.country === 'Nepal' ? 'Municipality' : 'Council'}</div><ul>${contactRow(ckey, '', ct.councils[ckey], `${ckey} ${where}`)}</ul></div>`);
  // agents: those in the suburb first, else the nearest few
  let ag = area ? ct.agents.filter((x) => x.area === area.id) : [];
  const near = !ag.length || h;
  if (near) ag = ct.agents.map((x) => ({ ...x, d: gapM(x, at) })).filter((x) => x.d < 6000).sort((p, q) => p.d - q.d);
  if (ag.length) {
    parts.push(`<div class="ct-g"><div class="ct-k">Real estate agents &amp; property managers <small>${near ? 'nearest' : `in ${esc(area.name)}`}</small></div><ul>${ag.slice(0, 6).map((x) =>
      contactRow(x.n, `${x.k}${x.d != null ? ` · ${metres(Math.round(x.d))}` : ''}`, x, `${x.n} ${x.ad || ''} ${where}`)).join('')}</ul></div>`);
  }
  const pl = area ? ct.places[area.id] || [] : [];
  if (pl.length) {
    parts.push(`<div class="ct-g"><div class="ct-k">Schools, health, shops and services <small>in ${esc(area.name)}</small></div><ul>${pl.slice(0, 12).map((x) =>
      contactRow(x.n, data.kinds[x.k] || x.k, x)).join('')}</ul></div>`);
  }
  if (!parts.length) return;
  slot.innerHTML = `<h4>Contacts</h4><div class="contacts">${parts.join('')}</div>
    <p class="src">Agents, places and councils from OpenStreetMap (council websites from Wikidata); renting help lines checked on ${esc(ct.help_checked)} against each service's own page. Call to confirm before you visit.</p>`;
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
    if (h.zoom >= 13) map.once('moveend', () => openExplore({ lng: h.lnglat[0], lat: h.lnglat[1] }));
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
  syncTheme();
  // the Map menu: styles, languages, light and places in one place, closed until asked for
  const lookOpen = (open) => { $('look-pop').hidden = !open; $('look-btn').setAttribute('aria-expanded', String(open)); $('look').classList.toggle('open', open); };
  $('look-btn').onclick = (e) => { e.stopPropagation(); lookOpen($('look-pop').hidden); };
  addEventListener('click', (e) => { if (!e.target.closest('#look') && !e.target.closest('.wx-panel')) lookOpen(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') lookOpen(false); });
  for (const id of ['sd-own', 'pb-in']) $(id).addEventListener('click', (e) => { if (e.target.closest('button')) setTimeout(() => lookOpen(false), 150); });
  $('wx-btn').addEventListener('click', () => lookOpen(false));
  // the More menu: guide, intro, research log, hide panels
  const closeMore = () => { $('more-menu').hidden = true; $('btn-more').setAttribute('aria-expanded', 'false'); };
  $('btn-more').onclick = (e) => { e.stopPropagation(); const open = $('more-menu').hidden; $('more-menu').hidden = !open; $('btn-more').setAttribute('aria-expanded', String(open)); };
  addEventListener('click', (e) => { if (!e.target.closest('#more')) closeMore(); });
  for (const b of $('more-menu').querySelectorAll('button')) b.addEventListener('click', () => setTimeout(closeMore, 0));
  $('btn-replay').onclick = () => { stopTour(); intro(); };
  $('btn-tour').onclick = tour;
  $('btn-scenic').onclick = scenicFlight;
  $('btn-weekly').href = `weekly.html#${cityId}`;
  $('btn-log').onclick = () => { document.body.classList.toggle('nolog'); store.set('ff-log', !document.body.classList.contains('nolog')); };
  $('log-close').onclick = () => { document.body.classList.add('nolog'); store.set('ff-log', false); };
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
  $('hl-transit').checked = transitOn;
  $('hl-trains').checked = trainsOn;
  $('hl-transit').onchange = () => { transitOn = $('hl-transit').checked; store.set('ff-transit', transitOn); if (map) setTransitVisible(map, transitOn, trainsOn); };
  $('hl-trains').onchange = () => { trainsOn = $('hl-trains').checked; store.set('ff-trains', trainsOn); if (map) setTransitVisible(map, transitOn, trainsOn); };
  $('mtk-styles').replaceChildren(...MTK_STYLES.map((name) => {
    const b = document.createElement('button');
    b.textContent = name[0].toUpperCase() + name.slice(1);
    b.dataset.s = name;
    b.onclick = () => { mtkStyle = name; store.set('ff-mtk', name); syncMtk(); if (baseMode === 'mtk') { syncTheme(); if (map && !styleBusy) enterMaptoolkit(); } else setBase('mtk'); };
    return b;
  }));
  // label language: local names (with Maptoolkit's 3D terrain style) or one of Maptoolkit's 13 languages
  const lang = document.createElement('select');
  lang.className = 'mtk-lang';
  lang.title = 'Label language of the Maptoolkit map';
  lang.append(new Option('Local names · 3D', ''), ...Object.entries(MTK_LANGS).map(([k, v]) => new Option(`Labels: ${v}`, k)));
  lang.onchange = () => { mtkLang = lang.value; store.set('ff-mtk-lang', mtkLang); if (baseMode === 'mtk' && map && !styleBusy) enterMaptoolkit(); else setBase('mtk'); };
  $('mtk-styles').append(lang);
  buildDock();
  syncMtk();
  $('ctl-in').onclick = () => map?.zoomIn();
  $('ctl-out').onclick = () => map?.zoomOut();
  $('ctl-home').onclick = () => { closeCard(); map?.flyTo({ ...overview, pitch: is3d ? 48 : 0, duration: 2000 }); };
  // one button that shows the state: lit when the map is tilted into 3D
  const tilt = () => { $('ctl-tilt').textContent = '3D'; $('ctl-tilt').classList.toggle('on', is3d); $('ctl-tilt').title = is3d ? 'Back to a flat map' : 'Tilt into 3D'; };
  tilt();
  $('ctl-tilt').onclick = () => { is3d = !is3d; tilt(); map?.easeTo({ pitch: is3d ? 58 : 0, bearing: is3d ? map.getBearing() : 0, duration: 900 }); };
  $('ctl-locate').onclick = locateMe;
  $('loc-close').onclick = () => { $('loc-help').hidden = true; };
  $('loc-retry').onclick = () => { $('loc-help').hidden = true; locateMe(); };
  for (const b of $('layers').querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === baseMode);
}

// panels follow the map: light glass over the Day map and Vivid, dark glass over Earth, Night and the dark map
function syncTheme() {
  theme = !inSpace && (['light', 'vivid'].includes(baseMode) || (baseMode === 'mtk' && mtkStyle !== 'dark')) ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  if ($('btn-theme')) $('btn-theme').textContent = theme === 'dark' ? 'Day map' : 'Earth';
}

// Nepal's mountains stand taller and are shaded deeper; Australia's gentler land less so
const baseOpts = () => (data.city.country === 'Nepal' ? { exaggeration: 1.5, hillshade: 0.5 } : { exaggeration: 1.15, hillshade: 0.3 });

// heads-up compass (Vivid mode): the ring turns with the camera; tap to face north
function buildHud() {
  const hud = $('hud');
  const sync = () => {
    const b = map.getBearing();
    hud.querySelector('.ring').style.transform = `rotate(${-b}deg)`;
    $('hud-deg').textContent = `${String(Math.round((b + 360) % 360)).padStart(3, '0')}°`;
  };
  map.on('rotate', sync);
  hud.onclick = () => map.easeTo({ bearing: 0, duration: 800 });
  sync();
}

function setBase(mode) {
  baseMode = mode;
  syncTheme();
  store.set('ff-base3', mode);
  for (const b of $('layers').querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === mode);
  document.body.classList.toggle('vivid', mode === 'vivid');
  document.body.classList.toggle('mtk', mode === 'mtk');
  syncMtk();
  if (!map?.getLayer('bld') || styleBusy) return; // a swap in flight picks up the latest choice when it lands
  if (mode === 'mtk') return enterMaptoolkit();
  if (!isOwnStyle(map)) return leaveMaptoolkit();
  setBaseMode(map, mode, baseOpts());
  setTransitTheme(map, transitTheme(), lineKey);
  applySun();
}

// ---------- Maptoolkit.org base maps (free vector tiles, no key) ----------
// Their licence asks for their logo (24 px) and the "© Maptoolkit © Openstreetmap" line always visible, so both are
// shown whenever their map is, and nothing of this app's covers them.
function syncMtk() {
  for (const b of $('mtk-styles').querySelectorAll('button[data-s]')) b.classList.toggle('on', baseMode === 'mtk' && b.dataset.s === mtkStyle);
  for (const b of document.querySelectorAll('#sd-mtk button')) b.classList.toggle('on', baseMode === 'mtk' && b.dataset.s === mtkStyle);
  for (const b of document.querySelectorAll('#sd-own button')) b.classList.toggle('on', b.dataset.mode === baseMode);
  if ($('sd-lang')) $('sd-lang').value = mtkLang;
  $('sd-custom').hidden = baseMode !== 'mtk';
  const own = OWN_LOOKS.find(([m]) => m === baseMode);
  $('look-name').textContent = baseMode === 'mtk' ? `${mtkStyle[0].toUpperCase() + mtkStyle.slice(1)} · Maptoolkit` : own ? own[1] : 'Dark map';
  $('look-sw').className = `look-sw sw-${baseMode === 'mtk' ? 'mtk-' + mtkStyle : baseMode}`;
  const lang = $('mtk-styles').querySelector('.mtk-lang');
  if (lang) lang.value = mtkLang;
}
let rtlSet = false;
async function enterMaptoolkit() {
  if (!rtlSet) { rtlSet = true; try { maplibregl.setRTLTextPlugin('https://cdn.jsdelivr.net/npm/@mapbox/mapbox-gl-rtl-text@0.4.0/dist/mapbox-gl-rtl-text.js', true); } catch { /* set once */ } }
  styleBusy = true;
  dropProfile();
  // their logo and credits must show whenever their map does: have the controls in hand before the map changes
  const { LogoControl, LegendControl, Scene3dControl } = await mtkControls();
  // Maptoolkit's 3D scene reads its source every frame: take it off for the swap, put it back on the new style
  if (mtkScene) { try { map.removeControl(mtkScene); } catch { /* gone */ } mtkScene = null; }
  swapStyle(map, mtkStyleUrl(mtkStyle, mtkLang), () => {
    styleBusy = false;
    try { map.setTerrain(map.getSource('rgb-tiles') ? { source: 'rgb-tiles', exaggeration: baseOpts().exaggeration } : null); } catch { /* terrain unsupported */ }
    setAttribution(map, true);
    if (!mtkLogo) {
      // logo first so it sits lowest in its corner, then the legend, then the compass back on top
      map.removeControl(map.__nav);
      mtkLogo = new LogoControl();
      map.addControl(mtkLogo, 'bottom-left');
      mtkLegend = new LegendControl({ language: 'en' });
      map.addControl(mtkLegend, 'bottom-left');
      map.addControl(map.__nav, 'bottom-left');
    }
    // Street and Summer carry a 3D scene: buildings with their roof shapes and trees, from zoom 12
    if (!mtkScene) { mtkScene = new Scene3dControl(); map.addControl(mtkScene); }
    afterSwap();
  });
}
function leaveMaptoolkit() {
  styleBusy = true;
  dropProfile();
  if (mtkLogo) {
    for (const c of [mtkScene, mtkLegend, mtkLogo]) { try { map.removeControl(c); } catch { /* already gone */ } }
    mtkLogo = mtkLegend = mtkScene = null;
  }
  setAttribution(map, false);
  swapStyle(map, baseStyle(), () => {
    styleBusy = false;
    restoreBaseLabels(map);
    if (baseMode !== 'mtk') setBaseMode(map, baseMode, baseOpts());
    afterSwap();
  });
}
// a new base style: this app's layers came across, their state did not
function afterSwap() {
  if ((baseMode === 'mtk') === isOwnStyle(map)) return setBase(baseMode); // the choice changed mid-swap
  if (baseMode === 'mtk') setOverlayPalette(map, mtkStyle === 'dark' ? 'streets' : 'light');
  setHighlights(map, highlights);
  setPoiKinds(map, poiOn);
  apply();
  if (selected) {
    if (areaById.has(selected)) map.setFeatureState({ source: 'areas', id: selected }, { sel: true });
    else for (const s of ['shapes', 'pts']) map.setFeatureState({ source: s, id: selected }, { sel: true });
  }
  if (transit) { setTransitVisible(map, transitOn, trainsOn); setTransitTheme(map, transitTheme(), lineKey); }
  if (lineKey) showProfile(lineKey);
  addModels();
  addMarker();
  if (radarOn) applyRadar();
  applySun();
}
// Maptoolkit map: the named thing under a tap (a peak, place, shop, park, river, street), from the map itself
const MTK_RANK = { poi_label: 5, place_label: 4, water_label: 3, road_label: 2, housenum_label: 1 };
const MTK_KIND = { poi_label: 'Place of interest', place_label: 'Place', water_label: 'Water', road_label: 'Street or path', housenum_label: 'Address' };
let mtkPop = null;
function mtkWhatsHere(e) {
  const box = [[e.point.x - 7, e.point.y - 7], [e.point.x + 7, e.point.y + 7]];
  const hits = map.queryRenderedFeatures(box).filter((f) => f.source === 'mtk' && MTK_RANK[f.sourceLayer] && (f.properties.name || f.properties.housenumber));
  if (!hits.length) return false;
  hits.sort((a, b) => MTK_RANK[b.sourceLayer] - MTK_RANK[a.sourceLayer] || (b.properties.rank_new || 0) - (a.properties.rank_new || 0));
  const p = hits[0].properties;
  const human = (v) => String(v || '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  const kind = [human(p.type || p.category || p.class), MTK_KIND[hits[0].sourceLayer]].filter(Boolean)[0];
  const local = p.is_nonlatin && p.name_en && p.name_en !== p.name ? p.name_en : '';
  mtkPop?.remove();
  mtkPop = new maplibregl.Popup({ offset: 10, maxWidth: '280px', className: 'mtk-pop' }).setLngLat(e.lngLat)
    .setHTML(`<b>${esc(p.name || p.housenumber)}</b>${local ? `<br><span class="muted">${esc(local)}</span>` : ''}<br><span class="muted">${esc(kind)}${p.ele ? ` · ${Math.round(p.ele).toLocaleString()} m` : ''}</span>
      <button class="linkbtn" id="mtk-explore">Explore this spot →</button>`).addTo(map);
  document.getElementById('mtk-explore').onclick = () => { mtkPop.remove(); openExplore(e.lngLat); };
  return true;
}

const transitTheme = () => (baseMode === 'mtk' ? (mtkStyle === 'dark' ? 'mtk-dark' : 'light') : baseMode);

// ---------- the style dock and the place bar (the way Maptoolkit's own map works) ----------
const OWN_LOOKS = [['light', 'Day map'], ['earth', 'Earth'], ['vivid', 'Vivid'], ['night', 'Night']];
function pickMtk(name) {
  mtkStyle = name;
  store.set('ff-mtk', name);
  syncMtk();
  if (baseMode === 'mtk') { syncTheme(); if (map && !styleBusy) enterMaptoolkit(); } else setBase('mtk');
}
function buildDock() {
  const mk = (label, attrs, onclick) => { const b = document.createElement('button'); b.textContent = label; Object.assign(b.dataset, attrs); b.onclick = onclick; return b; };
  $('sd-mtk').replaceChildren(...MTK_STYLES.map((n) => mk(n[0].toUpperCase() + n.slice(1), { s: n }, () => pickMtk(n))));
  $('sd-own').replaceChildren(...OWN_LOOKS.map(([m, l]) => mk(l, { mode: m }, () => setBase(m))));
  $('sd-lang').replaceChildren(new Option('local', ''), ...Object.entries(MTK_LANGS).map(([k, v]) => new Option(v, k)));
  $('sd-lang').onchange = () => { mtkLang = $('sd-lang').value; store.set('ff-mtk-lang', mtkLang); syncMtk(); if (baseMode === 'mtk' && map && !styleBusy) enterMaptoolkit(); else setBase('mtk'); };
  buildPlaces();
  // a fade at an edge that has more to scroll to
  for (const el of [document.querySelector('.sd-in'), $('pb-in')]) {
    const edge = () => {
      el.classList.toggle('more-r', el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
      el.classList.toggle('more-l', el.scrollLeft > 4);
    };
    el.addEventListener('scroll', edge, { passive: true });
    addEventListener('resize', edge);
    setTimeout(edge, 50);
  }
}
// places to fly to: the city's landmarks and districts (curated), its 3D landmarks, then out to every city
const PLACES = {
  sydney: [['CBD', 151.2070, -33.8688, 14.6, 55], ['Opera House', 151.2153, -33.8568, 16.3, 62], ['Harbour Bridge', 151.2108, -33.8523, 16, 60],
    ['Bondi', 151.2767, -33.8915, 15.2, 55], ['Manly', 151.2850, -33.7990, 15, 55], ['Parramatta', 151.0035, -33.8150, 14.6, 55],
    ['Olympic Park', 151.0690, -33.8470, 14.8, 55], ['Chatswood', 151.1830, -33.7966, 15, 55], ['Hurstville', 151.1020, -33.9670, 15, 55],
    ['Liverpool', 150.9260, -33.9200, 14.8, 55], ['Penrith', 150.6942, -33.7511, 14.2, 55], ['Campbelltown', 150.8150, -34.0650, 14.6, 55],
    ['Cronulla', 151.1540, -34.0560, 15, 55], ['Blue Mountains', 150.3123, -33.7320, 13.6, 70]],
  melbourne: [['CBD', 144.9631, -37.8136, 14.8, 55], ['Flinders St', 144.9671, -37.8183, 16, 60], ['Southbank', 144.9631, -37.8226, 15.6, 55],
    ['St Kilda', 144.9725, -37.8676, 15.4, 55], ['Brighton', 144.9866, -37.9175, 15.6, 55], ['Docklands', 144.9460, -37.8170, 15.4, 55],
    ['Fitzroy', 144.9780, -37.7990, 15.4, 55], ['Footscray', 144.8990, -37.8000, 15.2, 55], ['Box Hill', 145.1220, -37.8190, 15.2, 55]],
  brisbane: [['CBD', 153.0251, -27.4698, 14.8, 55], ['South Bank', 153.0217, -27.4787, 15.6, 55], ['Story Bridge', 153.0359, -27.4639, 15.8, 60],
    ['Fortitude Valley', 153.0350, -27.4575, 15.4, 55], ['Mt Coot-tha', 152.9562, -27.4855, 14, 70], ['Chermside', 153.0300, -27.3860, 15, 55]],
  perth: [['CBD', 115.8605, -31.9523, 14.8, 55], ['Elizabeth Quay', 115.8573, -31.9590, 16, 60], ['Kings Park', 115.8317, -31.9614, 15, 55],
    ['Fremantle', 115.7479, -32.0569, 15.2, 55], ['Cottesloe', 115.7515, -31.9937, 15.4, 55], ['Scarborough', 115.7570, -31.8940, 15.2, 55]],
  adelaide: [['CBD', 138.6007, -34.9285, 14.8, 55], ['North Terrace', 138.6006, -34.9213, 15.8, 55], ['Glenelg', 138.5146, -34.9799, 15.4, 55],
    ['Port Adelaide', 138.5050, -34.8460, 15.2, 55], ['Mount Lofty', 138.7085, -34.9778, 14, 70]],
  canberra: [['Civic', 149.1300, -35.2809, 15, 55], ['Parliament House', 149.1244, -35.3081, 15.8, 60], ['Lake Burley Griffin', 149.1153, -35.2952, 14.6, 55],
    ['Black Mountain', 149.0974, -35.2756, 14.6, 70], ['Belconnen', 149.0650, -35.2380, 15, 55], ['Woden', 149.0870, -35.3460, 15, 55]],
  newcastle: [['CBD', 151.7801, -32.9271, 15, 55], ['Nobbys', 151.7924, -32.9192, 15.8, 60], ['Merewether', 151.7558, -32.9440, 15.4, 55], ['Hamilton', 151.7480, -32.9230, 15.4, 55]],
  wollongong: [['CBD', 150.8931, -34.4278, 15, 55], ['North Beach', 150.9014, -34.4183, 15.6, 55], ['Sea Cliff Bridge', 150.9757, -34.2550, 15.2, 65], ['Port Kembla', 150.9000, -34.4730, 15, 55]],
  kathmandu: [['Thamel', 85.3110, 27.7150, 16, 55], ['Durbar Square', 85.3070, 27.7046, 16.6, 62], ['Swayambhu', 85.2903, 27.7149, 16.2, 60],
    ['Boudhanath', 85.3620, 27.7215, 16.4, 60], ['Pashupatinath', 85.3487, 27.7105, 16.2, 60], ['Patan', 85.3253, 27.6727, 16.6, 62],
    ['Bhaktapur', 85.4280, 27.6722, 16.4, 62], ['Everest', 86.9250, 27.9881, 11.4, 74]],
  pokhara: [['Lakeside', 83.9590, 28.2110, 15.4, 55], ['Phewa Lake', 83.9440, 28.2153, 14.4, 60], ['Peace Pagoda', 83.9446, 28.2009, 15.6, 60],
    ['Sarangkot', 83.9480, 28.2440, 14.6, 65], ['Machhapuchhre', 83.9494, 28.4947, 12.2, 74], ['Annapurna I', 83.8203, 28.5961, 11.8, 74]],
  chitwan: [['Narayangarh', 84.4291, 27.6964, 15, 55], ['Bharatpur', 84.4300, 27.6800, 14.6, 55], ['Sauraha', 84.4936, 27.5767, 14.6, 55]],
  gaindakot: [['Gaindakot', 84.3790, 27.7000, 14.6, 55], ['Narayani bridge', 84.4180, 27.7030, 15.4, 60]],
  biratnagar: [['Biratnagar', 87.2718, 26.4525, 14.6, 55], ['Traffic Chowk', 87.2780, 26.4560, 15.6, 55]],
};
function buildPlaces() {
  const items = [['All of ' + data.city.name.replace(' Valley', ''), ...overview.center, overview.zoom, is3d ? 48 : 0], ...(PLACES[cityId] || [])];
  const bs = items.map(([label, lng, lat, z, p]) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => { stopTour(); stopScenic(); closeCard(); map?.flyTo({ center: [lng, lat], zoom: z, pitch: p, bearing: map.getBearing(), duration: 3200, essential: true }); };
    return b;
  });
  const globe = document.createElement('button');
  globe.className = 'pb-globe';
  globe.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>All cities';
  globe.title = 'Out to the globe: every Flat Finder city';
  globe.onclick = () => { stopTour(); closeCard(); map?.flyTo({ center: [118, -6], zoom: 2.4, pitch: 0, bearing: 0, duration: 3000, essential: true }); };
  $('pb-in').replaceChildren(...bs, globe);
}

// ---------- trains, metro, light rail and trams ----------
const MODE_WORD = { train: 'Train line', metro: 'Metro line', light_rail: 'Light rail line', tram: 'Tram route' };
function ink(hex) {
  const h = (hex || '#888').replace('#', '');
  const v = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
  return 0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255) > 165 ? '#14161a' : '#ffffff';
}
function lineBadge(l) {
  return `<i class="lb lb-${l.m}" style="background:${esc(l.c)};color:${ink(l.c)}" title="${esc(l.n || l.b)}">${esc(l.b)}</i>`;
}
function stationBadges(k, name) {
  const ls = (k === 'train' || k === 'light_rail') && stationLines.get(`${k}|${name}`);
  return ls ? `<span class="lbs">${ls.map(lineBadge).join('')}</span>` : '';
}
function buildLegend() {
  const el = $('line-legend');
  const ok = !!(transit && data.transit?.legend?.length);
  $('transit-ctl').hidden = !ok;
  el.hidden = !ok;
  if (!ok) return;
  const groups = [['train', 'Trains'], ['metro', 'Metro'], ['light_rail', data.city.state === 'VIC' ? 'Light rail' : 'Light rail'], ['tram', 'Trams']];
  el.innerHTML = groups.map(([m, label]) => {
    const ls = data.transit.legend.filter((l) => l.m === m);
    return ls.length ? `<div class="lg"><span class="k">${label}</span><div>${ls.map((l) => `<button data-key="${esc(l.k)}" title="${esc(l.n)}">${lineBadge(l)}</button>`).join('')}</div></div>` : '';
  }).join('') + '<p class="fine">Tap a line to follow it across the map.</p>';
  for (const b of el.querySelectorAll('[data-key]')) {
    b.onclick = () => {
      lineKey = lineKey === b.dataset.key ? null : b.dataset.key;
      highlightLine(map, lineKey);
      for (const x of el.querySelectorAll('[data-key]')) x.classList.toggle('on', x.dataset.key === lineKey);
      showProfile(lineKey);
      if (!lineKey) return;
      const l = data.transit.legend.find((x) => x.k === lineKey);
      const bb = new maplibregl.LngLatBounds();
      for (const f of transit.features) if (f.properties.key === lineKey && !f.properties.run) for (const c of f.geometry.coordinates) bb.extend(c);
      if (!bb.isEmpty()) map.fitBounds(bb, { padding: mobile ? 40 : { top: 90, bottom: 60, left: 420, right: 120 }, maxZoom: 13.5, duration: 1600 });
      toast(`${l.b} · ${l.n}`);
    };
  }
}

// a line's ups and downs, from 100 heights along it (Open-Meteo elevation), in Maptoolkit's elevation profile
function dropProfile() {
  if (elevCtl) { try { map.removeControl(elevCtl); } catch { /* gone with the style */ } elevCtl = null; }
}
async function showProfile(key) {
  dropProfile();
  const run = key && transit?.features.find((f) => f.properties.run && f.properties.key === key);
  const l = key && data.transit?.legend.find((x) => x.k === key);
  if (!run || !l) return;
  const c = run.geometry.coordinates;
  const cum = [0];
  for (let i = 1; i < c.length; i++) cum.push(cum[i - 1] + distM(c[i - 1], c[i]));
  const total = cum[cum.length - 1];
  const pts = [];
  for (let k = 0, j = 0; k < 100; k++) {
    const d = (total * k) / 99;
    while (j < cum.length - 2 && cum[j + 1] < d) j++;
    const t = Math.min(1, (d - cum[j]) / (cum[j + 1] - cum[j] || 1));
    pts.push([c[j][0] + (c[j + 1][0] - c[j][0]) * t, c[j][1] + (c[j + 1][1] - c[j][1]) * t]);
  }
  try {
    const u = `https://api.open-meteo.com/v1/elevation?latitude=${pts.map((p) => p[1].toFixed(5)).join(',')}&longitude=${pts.map((p) => p[0].toFixed(5)).join(',')}`;
    const j = await (await fetch(u)).json();
    if (lineKey !== key || !j.elevation?.length || styleBusy) return;
    const coords = pts.map((p, i) => [+p[0].toFixed(5), +p[1].toFixed(5), Math.round(j.elevation[i])]);
    const ElevationControl = await elevControl();
    if (lineKey !== key || styleBusy) return;
    dropProfile();
    elevCtl = new ElevationControl({ type: 'Feature', properties: { name: `${l.b} · ${l.n}` }, geometry: { type: 'LineString', coordinates: coords } },
      { open: !mobile, beforeId: map.getLayer('poi') ? 'poi' : undefined });
    map.addControl(elevCtl, 'bottom-right');
    const hs = j.elevation.filter((v) => v != null);
    toast(`${l.b} · ${l.n}: ${Math.round(total / 1000)} km of track, ${Math.round(Math.min(...hs))} m to ${Math.round(Math.max(...hs))} m above sea level`);
  } catch { /* the profile is a bonus; the line itself is already shown */ }
}

// ---------- the 3D house-on-a-pin over the open card's place (designed with OpenJSCAD) ----------
let homeMarker = null;
function markerTarget() {
  const a = areaById.get(selected), h = homeById.get(selected);
  if (a) return { lng: a.lng, lat: a.lat, base: 0 };
  if (h) return { lng: h.lng, lat: h.lat, base: Math.max(6, (h.levels || 3) * 3.3 + 1) }; // on the roof
  return null;
}
function addMarker() {
  if (!map || styleBusy || map.getLayer('home-marker')) return;
  homeMarker = createHomeMarker(map, { reduced: matchMedia('(prefers-reduced-motion: reduce)').matches });
  map.addLayer(homeMarker);
  homeMarker.set(markerTarget());
}

// ---------- real-roof 3D landmarks (Blosm) ----------
function addModels() {
  if (!models.length || !map || map.getLayer('models') || styleBusy || baseMode === 'mtk') return;
  modelLayer = createModelLayer(map, models, { country: data.city.country });
  map.addLayer(modelLayer, map.getLayer('poi') ? 'poi' : undefined);
  window.__models = modelLayer; // handy in the console
  applySun();
}

function switchCity(id) {
  const u = new URL(location.href);
  u.search = '';
  u.hash = id;
  location.replace(u.toString());
  location.reload();
}

/**
 * Glowing pins for every city with Flat Finder data. Far out: one pin per country ("Nepal · 5 cities").
 * Closer: one pin per city; a label that would overlap another is hidden (its dot stays; hover shows it).
 */
function addCityPins() {
  const byCountry = {};
  for (const [id, c] of Object.entries(cities)) if (c.center) (byCountry[c.country] ||= []).push(id);
  const countryPins = [];
  const cityPins = [];
  for (const [country, ids] of Object.entries(byCountry)) {
    const lng = ids.reduce((t, id) => t + cities[id].center[0], 0) / ids.length;
    const lat = ids.reduce((t, id) => t + cities[id].center[1], 0) / ids.length;
    const el = document.createElement('button');
    el.className = `city-pin country${ids.includes(cityId) ? ' here' : ''}`;
    el.innerHTML = `<i></i><span>${esc(country)}<small>${ids.length} ${ids.length > 1 ? 'cities' : 'city'} · ${esc(ids.map((id) => cities[id].name.replace(/ \(.*\)$/, '').replace(' Valley', '')).join(', '))}</small></span>`;
    el.onclick = (e) => { e.stopPropagation(); map.flyTo({ center: [lng, lat], zoom: country === 'Nepal' ? 6.4 : 4.6, pitch: 0, duration: 3000, essential: true }); };
    countryPins.push({ el, marker: new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([lng, lat]).addTo(map) });
  }
  for (const [id, c] of Object.entries(cities)) {
    if (!c.center) continue;
    const el = document.createElement('button');
    el.className = `city-pin city${id === cityId ? ' here' : ''}`;
    el.innerHTML = `<i></i><span>${esc(c.name)}<small>${esc(c.country)} · Flat Finder data</small></span>`;
    el.onclick = (e) => { e.stopPropagation(); if (id === cityId) map.flyTo({ ...overview, duration: 3500, essential: true }); else switchCity(id); };
    cityPins.push({ id, el, ll: c.center, marker: new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(c.center).addTo(map) });
  }
  let queued = false;
  const sync = () => {
    queued = false;
    const z = map.getZoom();
    document.body.classList.toggle('far', z < 8.5);
    document.body.classList.toggle('farthest', z < 4.4);
    if (z >= 8.5 || z < 4.4) return;
    // hide labels that would overlap one already shown (this city's own label wins)
    const placed = [];
    const order = cityPins.slice().sort((x, y) => (y.id === cityId) - (x.id === cityId));
    for (const p of order) {
      const pt = map.project(p.ll);
      const w = (p.el.querySelector('span')?.offsetWidth || 120) / 2 + 6;
      const box = [pt.x - w, pt.y - 62, pt.x + w, pt.y - 14];
      const hit = placed.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1]);
      p.el.classList.toggle('nolabel', hit);
      if (!hit) placed.push(box);
    }
  };
  map.on('move', () => { if (!queued) { queued = true; requestAnimationFrame(sync); } });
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
const cityTZ = () => data.city.tz || TZ[data.city.country];
let sunMinutes = null;   // minutes after local midnight; null = live
let sunPlay = null;

function cityMinutesNow() {
  const tz = cityTZ();
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  return +parts.find((p) => p.type === 'hour').value * 60 + +parts.find((p) => p.type === 'minute').value;
}
let sunDay = 0; // 0 = today, 1 = tomorrow (picked from the hourly forecast)
function sunAt(minutes, day = 0) {
  const tz = cityTZ();
  const when = new Date(localTimeToday(tz, minutes).getTime() + day * 86400000);
  return sunPosition(when, data.city.center[1], data.city.center[0]);
}
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
function applySun() {
  if (!map?.getLayer('bld') || !data) return;
  const live = sunMinutes == null;
  const m = live ? cityMinutesNow() : sunMinutes;
  const day = live ? 0 : sunDay;
  const sun = sunAt(m, day);
  const w = live ? wx?.now : hourAt(wx, m, day);
  const phase = setSun(map, sun, baseMode, w ? { cloud: w.cloud, fx: w.fx } : null);
  // the Day map and Maptoolkit maps are daytime looks: their 3D landmarks stay in daylight at any hour
  const daylook = baseMode === 'light' || baseMode === 'mtk';
  if (map.getLayer('models')) modelLayer?.setSun(daylook && sun.alt < 20 ? 300 : sun.az, daylook ? Math.max(sun.alt, 42) : sun.alt);
  showWeather(w, live, m, day);
  hero?.update({ alt: sun.alt, az: sun.az, fx: w?.fx || 'clear', cloud: w?.cloud || 0 });
  const hh = String(Math.floor(m / 60)).padStart(2, '0'), mm = String(m % 60).padStart(2, '0');
  $('sun-time').textContent = `${hh}:${mm}`;
  const word = { night: 'Night', dusk: sun.alt > -2 ? 'Sunset glow' : 'Dusk', golden: 'Golden hour', day: 'Daylight' }[phase];
  $('sun-label').textContent = `${live ? 'Live · ' : day ? 'Tomorrow · ' : ''}${word} in ${data.city.name.replace(' Valley', '')}` +
    (sun.alt > 0 ? ` · sun ${Math.round(sun.alt)}° high in the ${COMPASS[Math.round(sun.az / 45) % 8]}` : '');
  $('sun-range').value = m;
  $('look-sub').textContent = `${hh}:${mm} · ${live ? 'live · ' : ''}${word}`;
  $('sunbar').dataset.phase = phase;
  for (const b of $('sunbar').querySelectorAll('[data-m]')) b.classList.remove('on');
}
function goldenMinute() {
  for (let m = 13 * 60; m < 22 * 60; m += 5) if (sunAt(m).alt < 7) return m;
  return 18 * 60;
}
function buildSun() {
  $('sun-range').oninput = () => { stopSunPlay(); sunDay = 0; sunMinutes = +$('sun-range').value; applySun(); };
  $('sun-now').onclick = () => { stopSunPlay(); sunMinutes = null; sunDay = 0; applySun(); toast('Live: the sun and weather as they are right now'); };
  for (const b of $('sunbar').querySelectorAll('[data-m]')) {
    b.onclick = () => {
      stopSunPlay();
      sunDay = 0;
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
  $('wx-btn').onclick = () => { const p = $('wx-panel'); p.hidden = !p.hidden; $('wx-btn').classList.toggle('on', !p.hidden); if (!p.hidden) renderWeatherPanel(); };
  loadWeather();
  setInterval(loadWeather, 10 * 60 * 1000);
}
function stopSunPlay() {
  if (!sunPlay) return;
  clearInterval(sunPlay);
  sunPlay = null;
  $('sun-play').classList.remove('live');
  $('sun-play').textContent = '▶';
}

// ---------- live weather (Open-Meteo), effects on the map, rain radar (RainViewer) ----------
let wx = null;
let radarOn = store.get('ff-radar', false);
let radarFrameLabel = '';

async function loadWeather() {
  try {
    wx = await fetchWeather(data.city.center[1], data.city.center[0]);
    applySun();
    if (!$('wx-panel').hidden) renderWeatherPanel();
  } catch { /* offline: keep the last report */ }
}

function showWeather(w, live, m, day) {
  if (!w) return;
  $('wx-icon').textContent = w.icon;
  $('wx-temp').textContent = `${Math.round(w.temp)}°`;
  $('look-wx').textContent = `${w.icon} ${Math.round(w.temp)}°`;
  $('wx-btn').title = `${live ? 'Now' : `Forecast ${day ? 'tomorrow ' : ''}${String(Math.floor(m / 60)).padStart(2, '0')}:00`}: ${w.label}, ${Math.round(w.temp)}°C` +
    (w.pop != null ? `, ${w.pop}% chance of rain` : '') + '. Tap for the next 24 hours and rain radar.';
  setEffects(w);
  if (!$('wx-panel').hidden) renderWeatherPanel();
}

function renderWeatherPanel() {
  const p = $('wx-panel');
  if (!wx) { p.innerHTML = '<p class="fine">Loading the weather…</p>'; return; }
  const n = wx.now;
  const live = sunMinutes == null;
  const city = data.city.name.replace(' Valley', '').replace(/ \(.*\)$/, '');
  const sel = live ? null : `${wx.now.time.slice(0, 10)}|${sunDay}|${Math.floor(sunMinutes / 60)}`;
  const hours = wx.next24.map((h) => {
    const day = h.date === wx.now.time.slice(0, 10) ? 0 : 1;
    const on = sel === `${wx.now.time.slice(0, 10)}|${day}|${h.hour}`;
    return `<button data-h="${h.hour}" data-d="${day}" class="${on ? 'on' : ''}"><span class="h">${day && h.hour === 0 ? 'Tmrw' : String(h.hour).padStart(2, '0')}</span><span class="i">${h.icon}</span><b>${Math.round(h.temp)}°</b><span class="p">${h.pop ? `${h.pop}%` : ''}</span></button>`;
  }).join('');
  p.innerHTML = `<div class="k row">Weather in ${esc(city)} <span class="val">${live ? 'live' : 'forecast'} · Open-Meteo</span></div>
    <div class="wx-now"><span class="ic">${n.icon}</span><span class="t">${Math.round(n.temp)}°</span>
      <span class="what"><b>${esc(n.label)}</b><span>Feels like ${Math.round(n.feels)}° · updated ${esc(n.time.slice(11, 16))} ${esc(wx.tzAbbr || '')}</span></span></div>
    <div class="wx-grid">
      <div><b>${windFrom(n.windDir)} ${Math.round(n.wind)} km/h</b><span>wind, gusts ${Math.round(n.gusts)}</span></div>
      <div><b>${n.rain ?? 0} mm</b><span>rain now</span></div>
      <div><b>${n.humidity}%</b><span>humidity</span></div>
      <div><b>${n.cloud}%</b><span>cloud cover</span></div>
      <div><b>${Math.round(wx.today.min)}° / ${Math.round(wx.today.max)}°</b><span>today low / high</span></div>
      <div><b>${wx.today.uv != null ? Math.round(wx.today.uv) : '—'}</b><span>UV index max</span></div>
      <div><b>${esc(wx.today.sunrise || '—')}</b><span>sunrise</span></div>
      <div><b>${esc(wx.today.sunset || '—')}</b><span>sunset</span></div>
      <div><b>${wx.today.rain ?? 0} mm</b><span>rain today</span></div>
    </div>
    <div class="k" style="margin-bottom:6px">Next 24 hours <span class="val" style="text-transform:none;letter-spacing:0">· tap an hour to see it on the map</span></div>
    <div class="wx-hours">${hours}</div>
    <div class="wx-foot"><label class="sw" style="margin:0"><input type="checkbox" id="wx-radar" ${radarOn ? 'checked' : ''}> Live rain radar, last 2 hours</label><span id="wx-radar-time">${esc(radarFrameLabel)}</span></div>`;
  for (const b of p.querySelectorAll('.wx-hours button')) {
    b.onclick = () => { stopSunPlay(); sunDay = +b.dataset.d; sunMinutes = +b.dataset.h * 60; applySun(); renderWeatherPanel(); };
  }
  $('wx-radar').onchange = () => { radarOn = $('wx-radar').checked; store.set('ff-radar', radarOn); applyRadar(); };
}

async function applyRadar() {
  if (!map) return;
  if (!radarOn) { setRadar(map, null, null); radarFrameLabel = ''; if ($('wx-radar-time')) $('wx-radar-time').textContent = ''; return; }
  try {
    const j = await (await fetch('https://api.rainviewer.com/public/weather-maps.json')).json();
    const frames = (j.radar?.past || []).slice(-12);
    const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: cityTZ(), hour: '2-digit', minute: '2-digit' });
    setRadar(map, j.host, frames, (f, latest) => {
      radarFrameLabel = `Radar ${fmt.format(new Date(f.time * 1000))}${latest ? ' (latest)' : ''}`;
      if ($('wx-radar-time')) $('wx-radar-time').textContent = radarFrameLabel;
    });
    if (map.getZoom() > 9) toast('Rain radar is coarse up close; zoom out to see the rain moving.');
  } catch { toast('The rain radar did not answer. Try again in a minute.'); }
}

// rain, drizzle, snow and storms drawn over the map when the weather (now, or the hour picked) has them
const fx = { kind: 'clear', level: 0, parts: [], raf: null, flashT: null, wind: 0 };
function setEffects(w) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const kind = w?.fx || 'clear';
  const near = !map || map.getZoom() >= 8.5;
  $('wx-fog').classList.toggle('on', kind === 'fog' && near);
  const wet = ['rain', 'drizzle', 'storm', 'snow'].includes(kind) && near && !reduce;
  fx.kind = kind;
  fx.level = kind === 'drizzle' ? 0.35 : kind === 'storm' ? 1 : kind === 'snow' ? 0.6 : Math.min(1, 0.45 + (w?.rain || 0) / 4);
  fx.wind = Math.max(-1, Math.min(1, ((w?.wind || 0) / 40) * Math.sin(((w?.windDir || 0) * Math.PI) / 180)));
  if (!wet) { stopEffects(); return; }
  const cv = $('wx-fx');
  cv.width = innerWidth; cv.height = innerHeight;
  const n = Math.round((kind === 'snow' ? 260 : 520) * fx.level);
  fx.parts = Array.from({ length: n }, () => ({ x: Math.random() * cv.width, y: Math.random() * cv.height, v: 0.6 + Math.random() * 0.8, r: Math.random() }));
  if (!fx.raf) loopEffects();
  clearInterval(fx.flashT);
  if (kind === 'storm') fx.flashT = setInterval(() => { if (Math.random() < 0.35) { document.body.classList.add('flash'); setTimeout(() => document.body.classList.remove('flash'), 110); } }, 3500);
}
function stopEffects() {
  cancelAnimationFrame(fx.raf);
  fx.raf = null;
  clearInterval(fx.flashT);
  const cv = $('wx-fx');
  cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
}
function loopEffects() {
  const cv = $('wx-fx');
  const ctx = cv.getContext('2d');
  const snow = fx.kind === 'snow';
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.strokeStyle = 'rgba(200, 220, 255, .38)';
  ctx.fillStyle = 'rgba(255, 255, 255, .8)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const p of fx.parts) {
    if (snow) {
      p.y += p.v * 1.2; p.x += Math.sin((p.y + p.r * 100) / 40) * 0.6 + fx.wind;
      ctx.moveTo(p.x, p.y); ctx.arc(p.x, p.y, 1 + p.r * 1.8, 0, Math.PI * 2);
    } else {
      const sp = 14 * p.v, len = 10 + 12 * p.v;
      p.y += sp; p.x += fx.wind * sp * 0.4;
      ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - fx.wind * len * 0.4, p.y - len);
    }
    if (p.y > cv.height + 20) { p.y = -20; p.x = Math.random() * cv.width; }
    if (p.x > cv.width + 20) p.x = -20; else if (p.x < -20) p.x = cv.width + 20;
  }
  if (snow) ctx.fill(); else ctx.stroke();
  fx.raf = requestAnimationFrame(loopEffects);
}

// Apple Maps: opens the Maps app on iPhone, iPad and Mac (with Look Around where Apple has it), or Apple Maps on the web
const appleMaps = (lat, lng, name) => `https://maps.apple.com/?ll=${lat},${lng}&q=${encodeURIComponent(name || 'Here')}&t=h&z=17`;

// Official NSW address (NSW Spatial Services address register), for points in New South Wales
async function nswAddress(lat, lng) {
  if (lng < 140.99 || lng > 153.65 || lat < -37.51 || lat > -28.15) return null;
  try {
    const u = 'https://portal.spatial.nsw.gov.au/server/rest/services/NSW_Geocoded_Addressing_Theme/MapServer/1/query' +
      `?geometry=${lng},${lat}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&distance=60&units=esriSRUnit_Meter&outFields=address,housenumber&returnGeometry=true&outSR=4326&f=json`;
    const j = await (await fetch(u)).json();
    let best = null;
    for (const f of j.features || []) {
      const d = Math.hypot((f.geometry.x - lng) * Math.cos((lat * Math.PI) / 180), f.geometry.y - lat);
      if (!best || d < best.d) best = { d, a: f.attributes.address };
    }
    if (!best?.a) return null;
    return best.a.toLowerCase().replace(/(^|[\s-])([a-z])/g, (m, p, c) => p + c.toUpperCase());
  } catch {
    return null;
  }
}

// ---------- explore anywhere: a live neighbourhood report for any point on Earth ----------
let exploreAt = null;
let exploreMarker = null;
let exploreReq = 0;
const exploreCache = new Map();
const AU_STATES = { 'New South Wales': 'NSW', Victoria: 'VIC', Queensland: 'QLD', 'Western Australia': 'WA', 'South Australia': 'SA', Tasmania: 'TAS', 'Australian Capital Territory': 'ACT', 'Northern Territory': 'NT' };

function clearExplore() {
  exploreAt = null;
  exploreReq++;
  exploreMarker?.remove();
  if (map) { setWalkCircle(map, null); setRays(map, [], []); }
}

async function openExplore(ll, { you = false } = {}) {
  if (!map) return;
  stopOrbit();
  setSel(null);
  exploreAt = { lng: +ll.lng, lat: +ll.lat, you };
  if (!exploreMarker) {
    const el = document.createElement('div');
    el.className = 'explore-pin';
    el.innerHTML = '<i></i>';
    exploreMarker = new maplibregl.Marker({ element: el, anchor: 'bottom' });
  }
  exploreMarker.setLngLat([exploreAt.lng, exploreAt.lat]).addTo(map);
  setWalkCircle(map, exploreAt.lng, exploreAt.lat, WALK_M);
  setRays(map, [], []);
  document.body.classList.add('carded');
  $('mt-place').disabled = false;
  if (mobile) showMobile('place');
  const my = ++exploreReq;
  renderExplore({ loading: true });
  const key = `${exploreAt.lat.toFixed(4)},${exploreAt.lng.toFixed(4)}`;
  const addrP = reverse(exploreAt.lat, exploreAt.lng);
  const extraP = Promise.allSettled([fetchWeather(exploreAt.lat, exploreAt.lng), fetchElevation(exploreAt.lat, exploreAt.lng), nswAddress(exploreAt.lat, exploreAt.lng)]);
  try {
    const els = exploreCache.get(key) || await fetchAround(exploreAt.lat, exploreAt.lng);
    exploreCache.set(key, els);
    const addr = await addrP;
    const [w, e, off] = (await extraP).map((r) => (r.status === 'fulfilled' ? r.value : null));
    if (my !== exploreReq) return;
    const rep = summarise(els, exploreAt.lng, exploreAt.lat);
    renderExplore({ addr, rep, w, elev: e, official: off });
    // walking lines to the nearest of each everyday need
    const from = [exploreAt.lng, exploreAt.lat];
    const lines = [], ends = [];
    for (const n of rep.needs) {
      const p = n.nearest;
      if (!p || p.m > 3000) continue;
      const c = POI_COLORS[{ food_shop: 'supermarket', transit: p.kind === 'train' ? 'train' : 'bus_station', school: 'school', health: 'hospital', pharmacy: 'hospital', park: 'park', food: 'mall', bank: 'uni' }[n.k]] || '#ffffff';
      const name = p.name || p.label;
      lines.push({ type: 'Feature', properties: { c }, geometry: { type: 'LineString', coordinates: [from, [p.lng, p.lat]] } });
      ends.push({ type: 'Feature', properties: { c, label: `${name.length > 22 ? name.slice(0, 21) + '…' : name} · ${walkMins(p.m)} min` }, geometry: { type: 'Point', coordinates: [p.lng, p.lat] } });
    }
    setRays(map, lines, ends);
  } catch {
    if (my !== exploreReq) return;
    const [w, elev, off] = (await extraP).map((r) => (r.status === 'fulfilled' ? r.value : null));
    renderExplore({ error: true, addr: await addrP, w, elev, official: off });
  }
}

function renderExplore({ loading, error, addr, rep, w, elev: elevIn, official }) {
  const el = $('card');
  el.hidden = false;
  const at = exploreAt;
  const inArea = areaAt(at.lng, at.lat);
  const elev = elevIn ?? null;
  const sun = sunPosition(new Date(), at.lat, at.lng);
  const sunLine = sun.alt > 0 ? `Sun now ${Math.round(sun.alt)}° high in the ${COMPASS[Math.round(sun.az / 45) % 8]}` : `Sun is down now (${Math.round(-sun.alt)}° below the horizon)`;
  const title = official || addr?.title || 'Dropped pin';
  const subParts = [addr?.street && addr.street !== title ? addr.street : null, addr?.suburb, addr?.city, addr?.state, addr?.country].filter((x, i, a) => x && a.indexOf(x) === i);
  let body;
  if (loading) {
    body = `<div class="explore-loading"><span class="spin"></span>Reading OpenStreetMap around this spot…</div>`;
  } else if (error) {
    body = `<p class="empty">OpenStreetMap's servers did not answer just now. <button class="linkbtn" id="ex-retry">Try again</button></p>`;
  } else {
    const needs = rep.needs.map((n) => {
      const p = n.nearest;
      const ok = p && p.m <= WALK_M;
      const mark = ok ? '<svg viewBox="0 0 24 24" width="14" height="14"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '<svg viewBox="0 0 24 24" width="14" height="14"><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg>';
      return `<div class="need ${ok ? 'ok' : 'no'}"><span class="chk">${mark}</span><span class="ic"><svg viewBox="0 0 24 24">${ICON[n.icon] || ICON.park}</svg></span>
        <span class="lbl">${esc(n.label)}${p ? `<small>${esc(p.name || p.label)}${p.name ? stationBadges('train', p.name) || stationBadges('light_rail', p.name) : ''}</small>` : '<small>none mapped within a few km</small>'}</span>
        <span class="d">${p ? `${metres(p.m)}<small>${walkMins(p.m)} min${n.within > 1 ? ` · ${n.within} in walk` : ''}</small>` : '—'}</span></div>`;
    }).join('');
    const K = rep.kinds;
    const counts = [['food', 'cafes & restaurants'], ['supermarket', 'shops & groceries'], ['bus_stop', 'bus stops'], ['school', 'schools & childcare'], ['park', 'parks & playgrounds'],
      ['clinic', 'clinics & doctors'], ['pharmacy', 'pharmacies'], ['bank', 'banks & ATMs'], ['worship', 'places of worship'], ['gym', 'gyms & sports']]
      .filter(([k]) => K[k]).map(([k, l]) => `<span class="tag"><b>${K[k]}</b> ${l}</span>`).join('');
    const nearAU = addr?.country === 'Australia' && (addr.suburb || addr.city);
    const nearNP = addr?.country === 'Nepal' && (addr.suburb || addr.city);
    const linkArea = { name: addr?.suburb || addr?.city || '', postcode: addr?.postcode, places: [addr?.suburb || addr?.city].filter(Boolean) };
    const listing = nearAU ? listingLinks(linkArea, { country: 'Australia', state: AU_STATES[addr.state] || 'NSW' })
      : nearNP ? listingLinks(linkArea, { country: 'Nepal' })
        : addr?.city ? [{ label: `Rentals in ${addr.city}`, url: `https://www.google.com/search?q=${encodeURIComponent(`flats for rent ${addr.suburb || ''} ${addr.city}`)}` }] : [];
    body = `<div class="big ex-big">
        <div class="wide"><b class="acc">${rep.met}<span>/${rep.of}</span></b><span>everyday needs within a 10-minute walk (${WALK_M} m)</span></div>
        <div><b>${rep.total}</b><span>places mapped within the walk</span></div>
        <div><b>${elev != null ? `${elev.toLocaleString()} m` : '—'}</b><span>above sea level</span></div>
      </div>
      <h4>Everyday needs <small>nearest, as the crow flies</small></h4>
      <div class="needs">${needs}</div>
      ${counts ? `<h4>Within a 10-minute walk</h4><div class="tags">${counts}</div>` : ''}
      ${listing.length ? `<h4>Homes here</h4><div class="links">${listing.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`).join('')}</div>` : ''}`;
  }
  el.innerHTML = `<button class="iconbtn x" id="card-x" aria-label="Close">×</button>
    <div class="k">${at.you ? 'You are here · live report' : 'Explore · anywhere on Earth'}</div>
    <h2>${esc(title)}</h2>
    <div class="sub">${subParts.map(esc).join(' · ') || `${at.lat.toFixed(5)}, ${at.lng.toFixed(5)}`}</div>
    ${official ? '<div class="tags" style="margin-top:6px"><span class="tag">✓ Official NSW address · NSW Spatial Services</span></div>' : ''}
    <div class="tags" style="margin-top:8px"><span class="tag">${at.lat.toFixed(5)}, ${at.lng.toFixed(5)}</span><span class="tag">☀ ${esc(sunLine)}</span>
      ${w ? `<span class="tag">${w.now.icon} ${esc(w.now.label)} · ${Math.round(w.now.temp)}° · wind ${windFrom(w.now.windDir)} ${Math.round(w.now.wind)} km/h</span>` : ''}</div>
    ${inArea ? `<button class="state yes" id="ex-area" style="cursor:pointer">In ${esc(inArea.name)}: open the full Flat Finder card →</button>` : ''}
    <div class="cam"><button id="ex-street"><svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="2"/><path d="M12 8v6M9 21l3-7 3 7M8 11h8"/></svg><span>Street level</span></button>
      <button id="ex-orbit"><svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="9" ry="4"/><circle cx="12" cy="12" r="2"/></svg><span>Orbit</span></button></div>
    ${body}
    <h4>Maps</h4>
    <div class="links">
      <a href="https://www.google.com/maps/search/?api=1&query=${at.lat},${at.lng}" target="_blank" rel="noopener">Google Maps ↗</a>
      <a href="https://www.google.com/maps/dir/?api=1&destination=${at.lat},${at.lng}" target="_blank" rel="noopener">Directions ↗</a>
      <a href="${appleMaps(at.lat, at.lng, title)}" target="_blank" rel="noopener">Apple Maps ↗</a>
      <a href="https://www.openstreetmap.org/?mlat=${at.lat}&mlon=${at.lng}#map=17/${at.lat}/${at.lng}" target="_blank" rel="noopener">OpenStreetMap ↗</a>
    </div>
    <p class="src">Live from OpenStreetMap (Overpass) and Photon${official ? ', address from NSW Spatial Services' : ''}; weather and height from Open-Meteo. Counts are what volunteers have mapped, so a few places may be missing. Distances are straight lines; walking minutes use 80 m a minute.</p>`;
  $('card-x').onclick = closeCard;
  if ($('ex-retry')) $('ex-retry').onclick = () => openExplore(at);
  if ($('ex-area')) $('ex-area').onclick = () => openPlace(inArea.id);
  $('ex-street').onclick = () => {
    map.flyTo({ center: [at.lng, at.lat], zoom: 18.3, pitch: 80, bearing: map.getBearing(), duration: 3000, essential: true });
    toast('Street level. Drag to look around; right-drag or two fingers to turn.');
  };
  $('ex-orbit').onclick = () => {
    map.easeTo({ center: [at.lng, at.lat], zoom: Math.max(map.getZoom(), 15.5), pitch: 62, duration: 1400, essential: true });
    map.once('moveend', () => startOrbit());
  };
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
    // the live report starts from where you stand (walking lines, nearest of everything); the suburb or ward card is one tap away
    openExplore({ lng: me.lng, lat: me.lat }, { you: true });
    if (a) {
      toast(`You are in ${a.name}${me.acc ? ` (±${me.acc} m)` : ''}`);
      map?.flyTo({ center: [me.lng, me.lat], zoom: 16.2, pitch: is3d ? 55 : 0, duration: 2600, essential: true });
    } else {
      const d = distM([me.lng, me.lat], data.city.center);
      toast(`You are ${d > 5000 ? `${Math.round(d / 1000).toLocaleString()} km` : `${d} m`} from ${data.city.name}. Here is your spot.`);
      map?.flyTo({ center: [me.lng, me.lat], zoom: 15.5, duration: 3000, essential: true });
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

// ---------- scenic flight: landmarks, the main river, the highest peak ----------
// [lng, lat], zoom, pitch; facts checked against public references
const SCENIC = {
  sydney: [
    { c: [151.2153, -33.8568], z: 16.2, t: 'Sydney Opera House', x: 'A UNESCO World Heritage Site since 2007.' },
    { c: [151.2108, -33.8523], z: 16, t: 'Sydney Harbour Bridge', x: 'Opened in 1932; the top of the arch is 134 m above the water.' },
    { c: [151.2767, -33.8915], z: 15.4, t: 'Bondi Beach', x: 'About a kilometre of sand facing the Pacific.' },
    { c: [151.2850, -33.7990], z: 15, t: 'Manly', x: 'Ocean beach on one side, the harbour ferry on the other.' },
    { c: [151.0035, -33.8150], z: 14.8, t: 'Parramatta', x: "Sydney's second CBD, on the Parramatta River." },
    { c: [150.6942, -33.7511], z: 13.8, t: 'Penrith and the Nepean River', x: 'The western edge of the city, below the Blue Mountains.' },
    { c: [150.3123, -33.7320], z: 14, p: 70, t: 'The Three Sisters, Blue Mountains', x: 'Part of the Greater Blue Mountains World Heritage Area.' },
  ],
  melbourne: [
    { c: [144.9671, -37.8183], z: 16, t: 'Flinders Street Station', x: "A station has stood here since 1854: Australia's first city railway station." },
    { c: [144.9631, -37.8226], z: 15.6, t: 'The Yarra and Southbank', x: "Melbourne's river and its riverside promenade." },
    { c: [144.9796, -37.8304], z: 15.2, t: 'Royal Botanic Gardens', x: 'Gardens on the Yarra, founded in 1846.' },
    { c: [144.9725, -37.8676], z: 15.6, t: 'St Kilda Pier', x: 'Little penguins live at the breakwater.' },
    { c: [144.9866, -37.9175], z: 16, t: 'Brighton bathing boxes', x: 'A row of colourful beach boxes on Dendy Street Beach.' },
  ],
  kathmandu: [
    { c: [85.2903, 27.7149], z: 16, t: 'Swayambhunath', x: 'The hilltop stupa, part of the Kathmandu Valley World Heritage Site.' },
    { c: [85.3070, 27.7046], z: 16.4, t: 'Kathmandu Durbar Square', x: 'The old royal palace square, a World Heritage Site.' },
    { c: [85.3487, 27.7105], z: 16, t: 'Pashupatinath', x: 'Hindu temple complex on the Bagmati River, a World Heritage Site.' },
    { c: [85.3620, 27.7215], z: 16.2, t: 'Boudhanath', x: 'One of the largest stupas in the world, a World Heritage Site.' },
    { c: [85.3253, 27.6727], z: 16.4, t: 'Patan Durbar Square', x: 'Newar temples and palaces in Lalitpur, a World Heritage Site.' },
    { c: [85.4280, 27.6722], z: 16.2, t: 'Bhaktapur Durbar Square', x: 'The old city of Bhaktapur, a World Heritage Site.' },
    { c: [86.9250, 27.9881], z: 11.4, p: 74, t: 'Sagarmatha (Mount Everest)', x: "Earth's highest summit, 8,849 m, about 160 km east of Kathmandu." },
  ],
  pokhara: [
    { c: [83.9440, 28.2153], z: 14.4, t: 'Phewa Lake', x: "Nepal's second-largest lake." },
    { c: [83.9446, 28.2009], z: 15.6, t: 'World Peace Pagoda', x: 'A white stupa on the ridge above the lake.' },
    { c: [83.9480, 28.2440], z: 14.6, t: 'Sarangkot', x: 'Sunrise viewpoint over the Annapurnas, and a paragliding launch.' },
    { c: [83.9494, 28.4947], z: 12.2, p: 74, t: 'Machhapuchhre', x: 'The "Fishtail", 6,993 m. Sacred, and closed to climbers.' },
    { c: [83.8203, 28.5961], z: 11.8, p: 74, t: 'Annapurna I', x: "8,091 m: the world's tenth-highest mountain." },
  ],
  chitwan: [
    { c: [84.4291, 27.6964], z: 14.8, t: 'Narayangarh', x: 'The town on the banks of the Narayani.' },
    { c: [84.4936, 27.5767], z: 14.4, t: 'Sauraha', x: 'Gateway to Chitwan National Park, a World Heritage Site: one-horned rhinos, gharials and tigers.' },
  ],
};
let scenicOn = false;
const waitP = (ms) => new Promise((r) => setTimeout(r, ms));
function flyP(opts) {
  return new Promise((r) => {
    if (!scenicOn) return r();
    map.flyTo({ ...opts, essential: true });
    map.once('moveend', () => r());
  });
}
function caption(k, t, x, i, n) {
  $('scenic-cap').hidden = false;
  $('sc-k').textContent = k;
  $('sc-t').textContent = t;
  $('sc-x').textContent = x || '';
  $('sc-dots').innerHTML = Array.from({ length: n }, (_, j) => `<i class="${j <= i ? 'on' : ''}"></i>`).join('');
  const cap = $('scenic-cap');
  cap.classList.remove('in'); void cap.offsetWidth; cap.classList.add('in');
}
function stopScenic() {
  if (!scenicOn) return;
  scenicOn = false;
  stopOrbit();
  map?.stop();
  $('scenic-cap').hidden = true;
  $('btn-scenic').textContent = 'Scenic flight';
  $('btn-scenic').classList.remove('live');
}
// the longest named river in the loaded map, sampled downstream (OSM waterways point the way the water flows)
function findRiver() {
  const feats = map.querySourceFeatures('omt', { sourceLayer: 'waterway', filter: ['==', ['get', 'class'], 'river'] });
  const byName = new Map();
  for (const f of feats) {
    const name = f.properties['name:en'] || f.properties.name;
    if (!name) continue;
    const lines = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [];
    for (const l of lines) {
      let len = 0;
      for (let i = 1; i < l.length; i++) len += distM(l[i - 1], l[i]);
      const e = byName.get(name) || { total: 0, best: null, bestLen: 0 };
      e.total += len;
      if (len > e.bestLen) { e.best = l; e.bestLen = len; }
      byName.set(name, e);
    }
  }
  let pick = null;
  for (const [name, e] of byName) if (!pick || e.total > pick.total) pick = { name, ...e };
  if (!pick || pick.bestLen < 1500) return null;
  const at = (f) => pick.best[Math.min(pick.best.length - 1, Math.floor(f * (pick.best.length - 1)))];
  return { name: pick.name, pts: [at(0.1), at(0.5), at(0.9)] };
}
function findPeak() {
  const feats = map.querySourceFeatures('omt', { sourceLayer: 'mountain_peak' });
  let best = null;
  for (const f of feats) {
    const ele = +f.properties.ele;
    const name = f.properties['name:en'] || f.properties.name;
    if (name && ele && (!best || ele > best.ele)) best = { name, ele, c: f.geometry.coordinates };
  }
  return best && best.ele >= 1000 ? best : null;
}
async function scenicFlight() {
  if (scenicOn) { stopScenic(); return; }
  if (!map) return;
  stopTour();
  closeCard();
  scenicOn = true;
  $('btn-scenic').textContent = 'Stop flight';
  $('btn-scenic').classList.add('live');
  const city = data.city.name.replace(' Valley', '').replace(/ \(.*\)$/, '');
  const stops = (SCENIC[cityId] || []).map((s) => ({ ...s }));
  caption('Scenic flight', city, 'Climbing out for the big picture…', 0, stops.length + 2);
  await flyP({ center: data.city.center, zoom: overview.zoom - 1.3, pitch: 58, bearing: -25, duration: 4200, curve: 1.4 });
  if (!scenicOn) return;
  await waitP(1200); // let the wider tiles arrive, then read the river and peaks from them
  const river = findRiver();
  if (river) {
    const b = bearingTo(river.pts[0], river.pts[1]);
    stops.splice(Math.min(2, stops.length), 0,
      { c: river.pts[0], z: 13.4, p: 70, b, t: `The ${river.name}`, x: 'Following it downstream, the way the water flows.', hold: 2600 },
      { c: river.pts[1], z: 13.4, p: 70, b: bearingTo(river.pts[1], river.pts[2]), t: `The ${river.name}`, x: 'Downstream…', hold: 2600 },
      { c: river.pts[2], z: 13.2, p: 70, b: bearingTo(river.pts[1], river.pts[2]), t: `The ${river.name}`, x: '…to the edge of the map.', hold: 3200 });
  }
  if (!SCENIC[cityId]?.some((s) => s.p >= 72)) {
    const peak = findPeak();
    if (peak) stops.push({ c: peak.c, z: 12.6, p: 74, t: `▲ ${peak.name}`, x: `${Math.round(peak.ele).toLocaleString()} m: the highest named summit in view.` });
  }
  for (let i = 0; i < stops.length && scenicOn; i++) {
    const st = stops[i];
    caption(`Scenic flight · ${i + 1} of ${stops.length}`, st.t, st.x, i + 1, stops.length + 1);
    await flyP({ center: st.c, zoom: st.z || 15.4, pitch: st.p || 62, bearing: st.b ?? (map.getBearing() + 50), duration: st.d || 5600, curve: 1.5 });
    if (!scenicOn) return;
    startOrbit(st.b != null ? 0.002 : 0.007);
    await waitP(st.hold || 5200);
    stopOrbit();
  }
  if (!scenicOn) return;
  caption('Scenic flight', city, 'Back to the whole city.', stops.length + 1, stops.length + 1);
  await flyP({ ...overview, duration: 4500 });
  await waitP(1800);
  stopScenic();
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
     <p>${data.counts.areas} ${nepal ? 'wards' : 'suburbs'}, ${data.counts.homes.toLocaleString()} apartment blocks and housing areas and ${data.counts.pois.toLocaleString()} places, from OpenStreetMap.${nepal ? '' : hasRents() ? ` Official ${STATE_NAME[data.city.state] || ''} Government rents for ${data.counts.areas_with_rent} suburbs.` : ' Official rents are being added.'}</p>
     <p>Set what you need on the left. Places that fit <b>light up</b>.</p>`,
    `<h3>What the colours mean</h3><ul>
     <li><b style="color:var(--accent)">Glowing</b>: matches your search. Suburbs shade from pale (cheaper) to deep orange (dearer).</li>
     <li><b style="color:var(--likely)">Amber</b>: passes everything we can check, but no price is published there.</li>
     <li><b>Dark</b>: does not match.</li></ul>
     <p>Buildings stand on their mapped footprints, in 3D by floor count. Tap one for its distances and the rents around it.</p>`,
    nepal
      ? '<h3>Honest about Nepal</h3><p>Nepal publishes no open rent or sale figures by area, so we show none and estimate none. Each ward links to live listings on Nepal Homes, Hamrobazaar and Ghar Gharana.</p><p>Hand-checked rents with a source link can be added to <b>data/verified/</b> and will appear on the cards.</p>'
      : rentsPending() ? `<h3>Where rents come from</h3><p>${esc(rentSourceLine())} Until they are in, suburbs are matched on location and amenities, and every card links to live listings.</p>`
        : `<h3>Where rents come from</h3><p>Every rent is the <b>${esc(RM().measure)}</b> (${esc(RM().period)}) from the ${esc(rentSourceLine())}, by ${esc(RM().basis)}, home type and bedrooms, with the 1-year change.</p><p>When the government holds a figure back because too few homes were let, we show <b>not published</b>, never a guess.</p>`,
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

// Map: one globe, four base looks (Earth: true-colour imagery on real terrain; night satellite; dark streets; day streets), and our layers on top.
// State is drawn with feature-state `st`: 2 = matches, 1 = passes but no published price, 0 = no match.
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

// MapLibre 6 finds its worker from a computed URL that bundlers cannot follow, so hand it the bundled file
maplibregl.setWorkerUrl(workerUrl);
export { sunPosition } from './sun.js';

export const BASE_MODES = ['earth', 'light', 'vivid', 'night', 'streets', 'mtk'];

const SKY = {
  vivid: { 'sky-color': '#5ec8ff', 'horizon-color': '#ffc2e0', 'fog-color': '#ffe3c2', 'sky-horizon-blend': 0.7, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.25,
    'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 10, 0.3, 12, 0] },
  // Earth: a thin blue atmosphere around the globe, fading into clear sky once you are near the ground
  earth: { 'sky-color': '#5d9ee8', 'horizon-color': '#d7ecff', 'fog-color': '#c9dff5', 'sky-horizon-blend': 0.55, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.35,
    'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 9, 0.2, 12, 0] },
  dark: { 'sky-color': '#07080b', 'horizon-color': '#1c1813', 'fog-color': '#07080b', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.2,
    'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 10, 0] },
  light: { 'sky-color': '#cfe3f5', 'horizon-color': '#eef3f7', 'fog-color': '#f5f3ef', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.2,
    'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 10, 0] },
};

// colours per base look: matching places glow warm, no-match fades into the ground
const PAL = {
  vivid: { yes: '#ff3d7f', unknown: '#ffb547', no: '#d9d2c4', sel: '#00b3ff', city: '#ffd6c2', label: '#2b2340', halo: 'rgba(255,255,255,.95)', area: '#ff3d7f', areaNo: '#c9bfae' },
  earth: { yes: '#ffa63a', unknown: '#c9b08a', no: '#8f8d88', sel: '#4c8dff', city: '#ebe7df', label: '#ffffff', halo: 'rgba(0,0,0,.8)', area: '#ffb24d', areaNo: 'rgba(255,255,255,.35)' },
  night: { yes: '#ffd9a0', unknown: '#c99a5c', no: '#1c1c20', sel: '#ffffff', city: '#16161a', label: '#f2f0ec', halo: 'rgba(0,0,0,.85)', area: '#ffd9a0', areaNo: '#3a3934' },
  streets: { yes: '#ffd9a0', unknown: '#c99a5c', no: '#2d2e33', sel: '#ffffff', city: '#2a2b30', label: '#f2f0ec', halo: 'rgba(0,0,0,.85)', area: '#ffd9a0', areaNo: '#4a4b50' },
  light: { yes: '#e8710a', unknown: '#f2a93b', no: '#e4e1db', sel: '#1a73e8', city: '#e8e5df', label: '#202124', halo: 'rgba(255,255,255,.95)', area: '#e8710a', areaNo: '#c9c5bd' },
};

export const POI_COLORS = {
  train: '#8fb4ff', light_rail: '#c49bff', ferry: '#5fd4ff', bus_station: '#ffb86b', park: '#7fd18b', beach: '#f4d58d',
  school: '#d7a6ff', uni: '#a3b1ff', hospital: '#ff8a80', supermarket: '#6fe3d6', mall: '#ffd54f',
};

// the glow marks matches from afar and fades once the 3D buildings themselves are visible
const glowOpacity = (yes, unknown) => ['interpolate', ['linear'], ['zoom'],
  12, ['match', ['feature-state', 'st'], 2, yes, 1, unknown, 0],
  15, ['match', ['feature-state', 'st'], 2, yes * 0.3, 1, unknown * 0.3, 0]];

const byState = (c, yes = c.yes) => ['case', ['boolean', ['feature-state', 'sel'], false], c.sel,
  ['match', ['feature-state', 'st'], 2, yes, 1, c.unknown, c.no]];

export function createMap(container, { center, zoom, mobile }) {
  const map = new maplibregl.Map({
    container,
    attributionControl: false,
    center: mobile ? center : [center[0] - 20, center[1] + 8],
    zoom: mobile ? zoom - 0.6 : 2.2,
    pitch: mobile ? 40 : 0,
    maxPitch: 85,
    canvasContextAttributes: { antialias: !mobile },
    // 3x phone screens draw at 2x: a third fewer pixels to fill each frame, and no visible difference
    pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    // like Google Earth: drag to pan, right-drag or two fingers to tilt and turn
    dragRotate: true,
    pitchWithRotate: true,
    touchPitch: true,
    style: baseStyle(),
  });
  map.__nav = new maplibregl.NavigationControl({ showZoom: false, visualizePitch: true });
  map.addControl(map.__nav, 'bottom-left');
  // the compass shows only once the map is turned: one tap brings north back up
  const turned = () => map.getContainer().classList.toggle('turned', Math.abs(map.getBearing()) > 0.5);
  map.on('rotate', turned);
  turned();
  setAttribution(map, false);
  return map;
}

// The map's own credits line. Compact (an ⓘ) over this app's base maps; always spelled out over Maptoolkit, whose licence requires it.
export function setAttribution(map, expanded) {
  if (map.__attrib && map.__attribExpanded === expanded) return;
  if (map.__attrib) map.removeControl(map.__attrib);
  map.__attrib = new maplibregl.AttributionControl({ compact: !expanded });
  map.__attribExpanded = expanded;
  map.addControl(map.__attrib, 'bottom-right');
}

// This app's own base map: imagery, terrain, OpenFreeMap's planet vector tiles and the looks drawn from them.
export function baseStyle() {
  return {
    version: 8,
    projection: { type: 'globe' },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sky: SKY.dark,
    sources: {
      // global imagery stops at zoom 18 in much of the world (Nepal included): deeper tiles there are grey "not available" placeholders
      sat: { type: 'raster', tileSize: 256, maxzoom: 18, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'] },
      // government aerial photography: far sharper and newer than global satellite where it exists
      nsw: { type: 'raster', tileSize: 256, maxzoom: 20, bounds: [140.99, -37.51, 153.65, -28.15], attribution: 'Aerial imagery © NSW Spatial Services (CC BY 4.0)',
        tiles: ['https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Imagery/MapServer/tile/{z}/{y}/{x}'] },
      vic: { type: 'raster', tileSize: 256, maxzoom: 20, bounds: [140.96, -39.2, 150.0, -33.98], attribution: 'Aerial imagery © State of Victoria (Vicmap)',
        tiles: ['https://base.maps.vic.gov.au/wmts/AERIAL_WM_256/EPSG:3857:256/{z}/{x}/{y}.png'] },
      // open elevation data (Mapzen Terrarium tiles on AWS Open Data): real hills and the Himalaya in 3D
      dem: { type: 'raster-dem', encoding: 'terrarium', tileSize: 256, maxzoom: 14, attribution: 'Elevation © Mapzen, AWS Open Data',
        tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'] },
      demhs: { type: 'raster-dem', encoding: 'terrarium', tileSize: 256, maxzoom: 14,
        tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'] },
      omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '© OpenStreetMap contributors · OpenFreeMap' },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#050506' } },
      { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-brightness-max': 0.32, 'raster-saturation': -0.75, 'raster-contrast': 0.15, 'raster-hue-rotate': 200 } },
      { id: 'earth', type: 'raster', source: 'sat', layout: { visibility: 'none' }, paint: { 'raster-saturation': 0.12, 'raster-contrast': 0.06, 'raster-fade-duration': 250 } },
      { id: 'nsw-img', type: 'raster', source: 'nsw', minzoom: 11.5, layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 250 } },
      { id: 'vic-img', type: 'raster', source: 'vic', minzoom: 11.5, layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 250 } },
      { id: 'hillshade', type: 'hillshade', source: 'demhs', layout: { visibility: 'none' },
        paint: { 'hillshade-exaggeration': 0.35, 'hillshade-shadow-color': 'rgba(0,0,0,.45)', 'hillshade-highlight-color': 'rgba(255,255,255,.12)', 'hillshade-accent-color': 'rgba(0,0,0,.2)' } },
      ...STREETS.map((l) => ({ ...l, layout: { ...(l.layout || {}), visibility: 'none' } })),
      { id: 'roads', type: 'line', source: 'omt', 'source-layer': 'transportation',
        filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary']]],
        paint: { 'line-color': '#ffcf8a', 'line-opacity': 0.22, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 16, 2.5], 'line-blur': 1 } },
      ...EARTH_LAYERS,
      // seen from space, the drawn maps show the real Earth (satellite imagery), giving way to the map as you come down
      { id: 'space-earth', type: 'raster', source: 'sat', maxzoom: 6.5, layout: { visibility: 'none' },
        paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 3.4, 1, 5.8, 0], 'raster-saturation': 0.15, 'raster-contrast': 0.08, 'raster-fade-duration': 300 } },
      { id: 'city', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 13.5,
        // flattened (feature-state "hide") where a real-roof landmark model stands instead
        paint: { 'fill-extrusion-color': '#16161a', 'fill-extrusion-height': ['case', ['boolean', ['feature-state', 'hide'], false], 0, ['coalesce', ['get', 'render_height'], 8]],
          'fill-extrusion-base': ['case', ['boolean', ['feature-state', 'hide'], false], 0, ['coalesce', ['get', 'render_min_height'], 0]], 'fill-extrusion-opacity': 0.85 } },
    ],
  };
}

// Earth view, anywhere on the planet: every road down to lanes and footpaths, rail, water names and street names,
// from OpenStreetMap via OpenFreeMap's planet tiles. Drawn over true-colour imagery like Google Earth.
const ALL_ROADS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'track', 'path', 'busway'];
const EW = (k = 1) => ['interpolate', ['exponential', 1.6], ['zoom'],
  5, ['match', ['get', 'class'], ['motorway', 'trunk'], 0.8 * k, ['primary'], 0.5 * k, 0],
  10, ['match', ['get', 'class'], ['motorway', 'trunk'], 2 * k, ['primary', 'secondary'], 1.2 * k, ['tertiary'], 0.6 * k, 0.2 * k],
  14, ['match', ['get', 'class'], ['motorway', 'trunk'], 5 * k, ['primary', 'secondary'], 3.5 * k, ['tertiary', 'minor'], 2.2 * k, ['service', 'track'], 1 * k, 0.6 * k],
  18, ['match', ['get', 'class'], ['motorway', 'trunk'], 22 * k, ['primary', 'secondary'], 16 * k, ['tertiary', 'minor'], 11 * k, ['service', 'track'], 6 * k, 2.5 * k]];
const ROADS = ALL_ROADS.filter((c) => c !== 'path' && c !== 'track');
const RIVER_W = (k = 1) => ['interpolate', ['exponential', 1.4], ['zoom'],
  8, ['match', ['get', 'class'], 'river', 1.2 * k, 'canal', 0.6 * k, 0.15 * k],
  12, ['match', ['get', 'class'], 'river', 2.6 * k, 'canal', 1.4 * k, 'stream', 0.7 * k, 0.4 * k],
  16, ['match', ['get', 'class'], 'river', 7 * k, 'canal', 4 * k, 'stream', 2.2 * k, 1.2 * k]];
const EARTH_LAYERS = [
  { id: 'e-water-sheen', type: 'fill', source: 'omt', 'source-layer': 'water', layout: { visibility: 'none' },
    paint: { 'fill-color': '#7cc4ff', 'fill-opacity': 0.06 } },
  { id: 'e-river', type: 'line', source: 'omt', 'source-layer': 'waterway', filter: ['in', ['get', 'class'], ['literal', ['river', 'canal', 'stream']]],
    layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#4fa8ff', 'line-width': RIVER_W(1), 'line-opacity': 0.55, 'line-blur': 0.6 } },
  // dashes that move downstream (OpenStreetMap draws waterways in the direction they flow)
  { id: 'e-river-flow', type: 'line', source: 'omt', 'source-layer': 'waterway', minzoom: 9, filter: ['in', ['get', 'class'], ['literal', ['river', 'canal', 'stream']]],
    layout: { visibility: 'none', 'line-cap': 'round' },
    paint: { 'line-color': '#e6f6ff', 'line-width': RIVER_W(0.45), 'line-opacity': 0.75, 'line-dasharray': [0, 0, 1.5, 4.5] } },
  { id: 'e-river-name', type: 'symbol', source: 'omt', 'source-layer': 'waterway', minzoom: 10, filter: ['all', ['has', 'name'], ['in', ['get', 'class'], ['literal', ['river', 'canal']]]],
    layout: { visibility: 'none', 'symbol-placement': 'line', 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': ['Noto Sans Italic'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 10, 11, 16, 14], 'text-letter-spacing': 0.12, 'symbol-spacing': 420 },
    paint: { 'text-color': '#bfe3ff', 'text-halo-color': 'rgba(0,30,60,.85)', 'text-halo-width': 1.4 } },
  { id: 'e-water-name', type: 'symbol', source: 'omt', 'source-layer': 'water_name', layout: { visibility: 'none',
    'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': ['Noto Sans Italic'], 'text-size': 12, 'text-letter-spacing': 0.1 },
    paint: { 'text-color': '#bfe0ff', 'text-halo-color': 'rgba(0,30,60,.7)', 'text-halo-width': 1.2 } },
  { id: 'e-country', type: 'line', source: 'omt', 'source-layer': 'boundary', filter: ['==', ['get', 'admin_level'], 2], layout: { visibility: 'none' },
    paint: { 'line-color': '#ffe9a8', 'line-width': 1.4, 'line-opacity': 0.8 } },
  { id: 'e-state', type: 'line', source: 'omt', 'source-layer': 'boundary', filter: ['all', ['>', ['get', 'admin_level'], 2], ['<=', ['get', 'admin_level'], 4]], layout: { visibility: 'none' },
    paint: { 'line-color': 'rgba(255,255,255,.55)', 'line-width': 0.8, 'line-dasharray': [3, 2] } },
  { id: 'e-rail', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 10, filter: ['in', ['get', 'class'], ['literal', ['rail', 'transit']]],
    layout: { visibility: 'none' }, paint: { 'line-color': '#e7e2ff', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.6, 16, 2], 'line-dasharray': [3, 2], 'line-opacity': 0.7 } },
  { id: 'e-path', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 13, filter: ['in', ['get', 'class'], ['literal', ['path', 'track']]],
    layout: { visibility: 'none', 'line-cap': 'round' },
    paint: { 'line-color': '#f2e6c9', 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 0.6, 18, 2.5], 'line-dasharray': [2, 1.5], 'line-opacity': 0.8 } },
  { id: 'e-casing', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['in', ['get', 'class'], ['literal', ROADS]],
    layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': 'rgba(0,0,0,.45)', 'line-width': EW(1.5), 'line-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0, 13, 0.8] } },
  { id: 'e-road', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['in', ['get', 'class'], ['literal', ROADS]],
    layout: { visibility: 'none', 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ['match', ['get', 'class'], ['motorway'], '#ffc24d', ['trunk'], '#ffd37a', ['primary'], '#fff0b3', ['secondary', 'tertiary'], '#ffffff', 'rgba(255,255,255,.9)'],
      'line-width': EW(1), 'line-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.75, 12, 0.85, 15, 0.9] } },
  { id: 'e-street-name', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 13,
    filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service']]],
    layout: { visibility: 'none', 'symbol-placement': 'line', 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name'], ['get', 'ref']], 'text-font': ['Noto Sans Regular'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10, 18, 14], 'text-max-angle': 30, 'text-padding': 2 },
    paint: { 'text-color': '#ffffff', 'text-halo-color': 'rgba(0,0,0,.85)', 'text-halo-width': 1.5 } },
];
const EARTH_IDS = EARTH_LAYERS.map((l) => l.id);

// Every named place on Earth, from OpenStreetMap: shops, cafes, schools..., house numbers, peaks with heights,
// airports and parks. Added above our own layers so 3D buildings never hide them.
const POI_CLASS_COLOR = ['match', ['get', 'class'],
  ['restaurant', 'fast_food', 'cafe', 'bar', 'beer', 'ice_cream', 'food_court'], '#ffb067',
  ['shop', 'grocery', 'clothing_store', 'bakery', 'butcher', 'alcohol_shop', 'convenience', 'mall', 'department_store'], '#6fe3d6',
  ['school', 'college', 'kindergarten', 'library', 'university'], '#d7a6ff',
  ['hospital', 'doctors', 'pharmacy', 'dentist', 'veterinary'], '#ff8a80',
  ['bus', 'railway', 'ferry_terminal', 'parking', 'fuel', 'car', 'bicycle', 'aerialway'], '#8fb4ff',
  ['lodging', 'hotel'], '#ffd54f',
  ['place_of_worship', 'religion'], '#e0c9a6',
  ['park', 'playground', 'garden', 'sports', 'stadium', 'pitch', 'swimming', 'golf', 'campsite', 'zoo'], '#8ee09a',
  ['bank', 'atm', 'post', 'town_hall', 'police', 'fire_station', 'office'], '#c9d3ff',
  '#f2f0ec'];
const WORLD_LABELS = [
  { id: 'w-park', type: 'symbol', source: 'omt', 'source-layer': 'park', minzoom: 12.5, filter: ['has', 'name'],
    layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': ['Noto Sans Italic'], 'text-size': 11.5, 'text-max-width': 8 },
    paint: { 'text-color': '#b9f2c2', 'text-halo-color': 'rgba(0,30,0,.75)', 'text-halo-width': 1.3 } },
  { id: 'w-poi-dot', type: 'circle', source: 'omt', 'source-layer': 'poi', minzoom: 16.6,
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 16.6, 2, 18, 4], 'circle-color': POI_CLASS_COLOR, 'circle-stroke-color': 'rgba(0,0,0,.6)', 'circle-stroke-width': 1 } },
  { id: 'w-poi', type: 'symbol', source: 'omt', 'source-layer': 'poi', minzoom: 16.2, filter: ['has', 'name'],
    layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 16.2, 10, 18, 12.5], 'text-padding': 6,
      'text-anchor': 'top', 'text-offset': [0, 0.6], 'text-max-width': 9, 'text-optional': true, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] },
    paint: { 'text-color': POI_CLASS_COLOR, 'text-halo-color': 'rgba(0,0,0,.85)', 'text-halo-width': 1.3 } },
  { id: 'w-housenumber', type: 'symbol', source: 'omt', 'source-layer': 'housenumber', minzoom: 17.3,
    layout: { 'text-field': ['get', 'housenumber'], 'text-font': ['Noto Sans Regular'], 'text-size': 10, 'text-padding': 1 },
    paint: { 'text-color': 'rgba(255,255,255,.8)', 'text-halo-color': 'rgba(0,0,0,.8)', 'text-halo-width': 1 } },
  { id: 'w-peak-high', type: 'symbol', source: 'omt', 'source-layer': 'mountain_peak', minzoom: 6, maxzoom: 10.5,
    filter: ['all', ['has', 'name'], ['>=', ['to-number', ['coalesce', ['get', 'ele'], 0]], 5500]],
    layout: { 'text-field': ['concat', '▲ ', ['coalesce', ['get', 'name:en'], ['get', 'name']], '\n', ['to-string', ['get', 'ele']], ' m'],
      'text-font': ['Noto Sans Bold'], 'text-size': 11.5, 'text-anchor': 'bottom', 'symbol-sort-key': ['-', 0, ['to-number', ['coalesce', ['get', 'ele'], 0]]] },
    paint: { 'text-color': '#ffffff', 'text-halo-color': 'rgba(20,40,70,.85)', 'text-halo-width': 1.5 } },
  { id: 'w-peak', type: 'symbol', source: 'omt', 'source-layer': 'mountain_peak', minzoom: 10.5, filter: ['has', 'name'],
    layout: { 'text-field': ['concat', '▲ ', ['coalesce', ['get', 'name:en'], ['get', 'name']], ['case', ['has', 'ele'], ['concat', '\n', ['to-string', ['get', 'ele']], ' m'], '']],
      'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-anchor': 'bottom' },
    paint: { 'text-color': '#ffffff', 'text-halo-color': 'rgba(20,40,70,.85)', 'text-halo-width': 1.5 } },
  { id: 'w-airport', type: 'symbol', source: 'omt', 'source-layer': 'aerodrome_label', minzoom: 8.5, filter: ['has', 'name'],
    layout: { 'text-field': ['concat', '✈ ', ['coalesce', ['get', 'name:en'], ['get', 'name']]], 'text-font': ['Noto Sans Bold'], 'text-size': 11.5 },
    paint: { 'text-color': '#cfe0ff', 'text-halo-color': 'rgba(0,0,0,.85)', 'text-halo-width': 1.4 } },
];
const WORLD_IDS = WORLD_LABELS.map((l) => l.id);

const ROAD_W = (major, minor) => ['interpolate', ['exponential', 1.5], ['zoom'], 10,
  ['match', ['get', 'class'], ['motorway', 'trunk'], major * 0.4, ['primary', 'secondary'], minor * 0.5, 0.3],
  17, ['match', ['get', 'class'], ['motorway', 'trunk'], major * 5, ['primary', 'secondary'], minor * 5, ['tertiary', 'minor'], 8, 4]];
const STREETS = [
  { id: 'st-bg', type: 'background', paint: { 'background-color': '#202124' } },
  { id: 'st-green', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['grass', 'wood', 'farmland']]], paint: { 'fill-color': '#1f2a22', 'fill-opacity': 0.8 } },
  { id: 'st-park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': '#22311f', 'fill-opacity': 0.9 } },
  { id: 'st-water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': '#15233a' } },
  { id: 'st-road', type: 'line', source: 'omt', 'source-layer': 'transportation',
    filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service']]],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ['match', ['get', 'class'], ['motorway', 'trunk'], '#a08a66', ['primary', 'secondary'], '#646a75', ['tertiary'], '#4d5159', '#3d4047'], 'line-width': ROAD_W(4.5, 3.5) } },
  { id: 'st-rail', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'rail'],
    paint: { 'line-color': '#5b5b66', 'line-width': 1.2, 'line-dasharray': [3, 2] } },
];
// Vivid: an original, saturated "sunny coast" look; after dark it turns neon (see setSun)
const VIVID_BUILDINGS = ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 8], 0, '#ffd6c2', 18, '#ffb8d1', 50, '#c7b8ff', 120, '#8fd3ff'];
const STREET_COLORS = {
  vivid: { 'st-bg': ['background-color', '#f3ead3'], 'st-green': ['fill-color', '#9be38a'], 'st-park': ['fill-color', '#6fdc8c'], 'st-water': ['fill-color', '#23c3ef'],
    'st-road': ['line-color', ['match', ['get', 'class'], ['motorway'], '#ff4f8b', ['trunk'], '#ff7a59', ['primary', 'secondary'], '#ffb547', '#ffffff']], 'st-rail': ['line-color', '#7a5cff'] },
  dark: { 'st-bg': ['background-color', '#202124'], 'st-green': ['fill-color', '#1f2a22'], 'st-park': ['fill-color', '#22311f'], 'st-water': ['fill-color', '#15233a'],
    'st-road': ['line-color', ['match', ['get', 'class'], ['motorway', 'trunk'], '#a08a66', ['primary', 'secondary'], '#646a75', ['tertiary'], '#4d5159', '#3d4047']], 'st-rail': ['line-color', '#5b5b66'] },
  light: { 'st-bg': ['background-color', '#f5f3ef'], 'st-green': ['fill-color', '#d8ead2'], 'st-park': ['fill-color', '#c8e6c4'], 'st-water': ['fill-color', '#aadaff'],
    'st-road': ['line-color', ['match', ['get', 'class'], ['motorway', 'trunk'], '#fbd277', '#ffffff']], 'st-rail': ['line-color', '#b0aeb8'] },
};
const NAMES = [
  { id: 'lbl-place', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 3, layout: { visibility: 'none',
    'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': ['Noto Sans Bold'],
    'text-size': ['match', ['get', 'class'], ['country'], 13, ['city'], 14, ['town'], 12, 10.5],
    'text-transform': ['match', ['get', 'class'], ['country'], 'uppercase', 'none'], 'text-letter-spacing': 0.05 },
    filter: ['in', ['get', 'class'], ['literal', ['country', 'city', 'town', 'suburb', 'village']]],
    paint: { 'text-color': '#ffffff', 'text-halo-color': 'rgba(0,0,0,.75)', 'text-halo-width': 1.4 } },
  { id: 'lbl-road', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 12.5,
    filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary']]],
    layout: { 'symbol-placement': 'line', 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': ['Noto Sans Regular'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 12.5, 10, 17, 13], 'text-letter-spacing': 0.04, 'text-max-angle': 30 },
    paint: { 'text-color': '#e4dfd5', 'text-halo-color': 'rgba(0,0,0,.9)', 'text-halo-width': 1.5 } },
];

/**
 * Our layers. areas: suburb / ward outlines. shapes: building footprints (role bld) and housing areas (role site).
 * pts: one point per building for glow and labels. pois: stations, parks, beaches...
 */
export function addLayers(map, { areas, shapes, pts, pois }) {
  map.addSource('areas', { type: 'geojson', data: areas, promoteId: 'id' });
  map.addSource('shapes', { type: 'geojson', data: shapes, promoteId: 'id' });
  map.addSource('pts', { type: 'geojson', data: pts, promoteId: 'id' });
  map.addSource('pois', { type: 'geojson', data: pois });
  const c = PAL.night;
  map.addLayer({ id: 'area-fill', type: 'fill', source: 'areas',
    paint: { 'fill-color': ['case', ['boolean', ['feature-state', 'sel'], false], c.sel,
      ['match', ['feature-state', 'st'], 2, ['interpolate', ['linear'], ['coalesce', ['feature-state', 'p'], 0.5], 0, '#ffe7c2', 0.5, '#ffc27a', 1, '#ff8a5c'], 1, c.unknown, c.no]],
    'fill-opacity': ['interpolate', ['linear'], ['zoom'],
      9, ['case', ['boolean', ['feature-state', 'sel'], false], 0.05, ['match', ['feature-state', 'st'], 2, 0.045, 1, 0.03, 0]],
      12.5, ['case', ['boolean', ['feature-state', 'sel'], false], 0.05, ['match', ['feature-state', 'st'], 2, 0.1, 1, 0.06, 0]]] } });
  map.addLayer({ id: 'area-line', type: 'line', source: 'areas',
    paint: { 'line-color': ['case', ['boolean', ['feature-state', 'sel'], false], c.sel, ['match', ['feature-state', 'st'], 2, c.area, 1, c.unknown, c.areaNo]],
      'line-width': ['interpolate', ['linear'], ['zoom'], 9, ['case', ['boolean', ['feature-state', 'sel'], false], 2.4, 0.5], 15, ['case', ['boolean', ['feature-state', 'sel'], false], 3, 1.6]],
      'line-blur': ['case', ['boolean', ['feature-state', 'sel'], false], 0, 1],
      'line-opacity': ['interpolate', ['linear'], ['zoom'], 9, ['case', ['boolean', ['feature-state', 'sel'], false], 1, ['match', ['feature-state', 'st'], 2, 0.3, 1, 0.22, 0.12]],
        12.5, ['case', ['boolean', ['feature-state', 'sel'], false], 1, ['match', ['feature-state', 'st'], 2, 0.75, 1, 0.5, 0.22]]] } });
  map.addLayer({ id: 'site-fill', type: 'fill', source: 'shapes', filter: ['==', ['get', 'role'], 'site'],
    paint: { 'fill-color': byState(c), 'fill-opacity': ['match', ['feature-state', 'st'], 2, 0.22, 1, 0.14, 0.05] } });
  map.addLayer({ id: 'glow', type: 'circle', source: 'pts', maxzoom: 15.5,
    paint: { 'circle-color': byState(c), 'circle-blur': 1,
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 1.5, 12, 5, 15, 20],
      'circle-opacity': glowOpacity(0.5, 0.3) } });
  map.addLayer({ id: 'bld', type: 'fill-extrusion', source: 'shapes', minzoom: 11.5, filter: ['==', ['get', 'role'], 'bld'],
    paint: { 'fill-extrusion-color': byState(c), 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': 0.95, 'fill-extrusion-vertical-gradient': true } });
  map.addLayer({ id: 'poi', type: 'circle', source: 'pois', filter: ['in', ['get', 'k'], ['literal', []]],
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 1.6, 12, 3.4, 15, 6], 'circle-color': ['match', ['get', 'k'], ...Object.entries(POI_COLORS).flat(), '#ccc'],
      'circle-stroke-color': 'rgba(0,0,0,.55)', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 9, 0.4, 13, 1],
      'circle-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0.55, 12, 0.95] } });
  for (const l of NAMES) map.addLayer(l);
  map.addLayer({ id: 'poi-labels', type: 'symbol', source: 'pois', minzoom: 12.8, filter: ['in', ['get', 'k'], ['literal', []]],
    layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 10.5, 'text-offset': [0, 1], 'text-anchor': 'top', 'text-optional': true },
    paint: { 'text-color': ['match', ['get', 'k'], ...Object.entries(POI_COLORS).flat(), '#ccc'], 'text-halo-color': 'rgba(0,0,0,.85)', 'text-halo-width': 1.2 } });
  map.addLayer({ id: 'labels', type: 'symbol', source: 'pts', minzoom: 14, filter: ['==', ['get', 'nm'], 1],
    layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11.5, 'text-offset': [0, -2.2], 'text-letter-spacing': 0.04, 'text-optional': true },
    paint: { 'text-color': c.label, 'text-halo-color': c.halo, 'text-halo-width': 1.4, 'text-opacity': ['match', ['feature-state', 'st'], 2, 1, 1, 0.8, 0.3] } });
  for (const l of WORLD_LABELS) map.addLayer({ ...l, layout: { ...l.layout, visibility: 'none' } });
  // explore anywhere: the 10-minute walk around a dropped pin
  map.addSource('walk', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: 'walk-fill', type: 'fill', source: 'walk', paint: { 'fill-color': '#4c8dff', 'fill-opacity': 0.07 } });
  map.addLayer({ id: 'walk-line', type: 'line', source: 'walk', paint: { 'line-color': '#8fb4ff', 'line-width': 1.6, 'line-dasharray': [2, 2], 'line-opacity': 0.9 } });
  map.addLayer({ id: 'area-labels', type: 'symbol', source: 'areas', minzoom: 11.2, maxzoom: 15,
    layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 10.5, 'text-transform': 'uppercase', 'text-letter-spacing': 0.14, 'text-optional': true },
    paint: { 'text-color': c.label, 'text-halo-color': c.halo, 'text-halo-width': 1.2, 'text-opacity': ['match', ['feature-state', 'st'], 2, 0.85, 1, 0.55, 0.25] } });
}

export function setBaseMode(map, mode, { exaggeration = 1.15, hillshade = 0.35 } = {}) {
  const earth = mode === 'earth';
  const streets = mode === 'streets' || mode === 'light' || mode === 'vivid';
  const bright = mode === 'light' || mode === 'vivid';
  for (const l of STREETS) map.setLayoutProperty(l.id, 'visibility', streets ? 'visible' : 'none');
  map.setLayoutProperty('sat', 'visibility', mode === 'night' ? 'visible' : 'none');
  map.setLayoutProperty('earth', 'visibility', earth ? 'visible' : 'none');
  map.setLayoutProperty('space-earth', 'visibility', ['light', 'vivid', 'streets'].includes(mode) ? 'visible' : 'none');
  for (const id of ['nsw-img', 'vic-img']) map.setLayoutProperty(id, 'visibility', earth ? 'visible' : 'none');
  map.setLayoutProperty('hillshade', 'visibility', mode === 'night' ? 'none' : 'visible');
  // hill shading sits above the land colours of the street looks but below their roads
  if (map.getLayer('st-road')) map.moveLayer('hillshade', 'st-road');
  map.setLayoutProperty('lbl-place', 'visibility', earth ? 'visible' : 'none');
  const WATER_IDS = ['e-water-sheen', 'e-river', 'e-river-flow', 'e-river-name'];
  for (const id of EARTH_IDS) map.setLayoutProperty(id, 'visibility', earth || (bright && WATER_IDS.includes(id)) ? 'visible' : 'none');
  map.setPaintProperty('e-river', 'line-color', mode === 'vivid' ? '#00a8e8' : mode === 'light' ? '#6fb8f2' : '#4fa8ff');
  map.setPaintProperty('e-river-name', 'text-color', bright ? '#1f5f99' : '#bfe3ff');
  map.setPaintProperty('e-river-name', 'text-halo-color', bright ? 'rgba(255,255,255,.9)' : 'rgba(0,30,60,.85)');
  for (const id of WORLD_IDS) {
    map.setLayoutProperty(id, 'visibility', mode === 'night' ? 'none' : 'visible');
    if (map.getLayer(id)?.type === 'symbol') {
      map.setPaintProperty(id, 'text-halo-color', bright ? 'rgba(255,255,255,.95)' : id.startsWith('w-peak') ? 'rgba(20,40,70,.85)' : 'rgba(0,0,0,.85)');
    }
  }
  map.setPaintProperty('w-poi', 'text-color', bright ? (mode === 'vivid' ? '#2b2340' : '#3c4043') : POI_CLASS_COLOR);
  map.setPaintProperty('w-housenumber', 'text-color', bright ? '#5f6368' : 'rgba(255,255,255,.8)');
  for (const id of ['w-peak-high', 'w-peak']) map.setPaintProperty(id, 'text-color', bright ? '#3b2a1a' : '#ffffff');
  map.setPaintProperty('w-park', 'text-color', bright ? '#2e7d32' : '#b9f2c2');
  map.setPaintProperty('w-airport', 'text-color', bright ? '#1a73e8' : '#cfe0ff');
  map.setLayoutProperty('lbl-road', 'visibility', earth ? 'none' : 'visible');
  // real 3D buildings everywhere in the world: pale stone in Earth view, lit from the side
  map.setLayerZoomRange('city', earth ? 14 : 13.5, 24);
  map.setPaintProperty('city', 'fill-extrusion-opacity', earth ? 0.92 : 0.85);
  map.setPaintProperty('city', 'fill-extrusion-vertical-gradient', true);
  map.setLayoutProperty('roads', 'visibility', mode === 'night' ? 'visible' : 'none');
  try { map.setTerrain(mode === 'night' ? null : { source: 'dem', exaggeration }); } catch { /* terrain unsupported */ }
  map.setPaintProperty('hillshade', 'hillshade-exaggeration', bright ? hillshade + 0.15 : hillshade);
  map.setPaintProperty('hillshade', 'hillshade-shadow-color', bright ? 'rgba(60,40,20,.35)' : 'rgba(0,0,0,.45)');
  map.setPaintProperty('hillshade', 'hillshade-highlight-color', bright ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.12)');
  for (const [id, [k, v]] of Object.entries(STREET_COLORS[mode === 'light' ? 'light' : mode === 'vivid' ? 'vivid' : 'dark'])) map.setPaintProperty(id, k, v);
  map.setPaintProperty('st-road', 'line-blur', 0);
  const c = PAL[mode];
  map.setPaintProperty('city', 'fill-extrusion-color', mode === 'vivid' ? VIVID_BUILDINGS : c.city);
  map.setPaintProperty('bld', 'fill-extrusion-color', byState(c));
  map.setPaintProperty('site-fill', 'fill-color', byState(c));
  map.setPaintProperty('glow', 'circle-color', byState(c));
  map.setPaintProperty('glow', 'circle-opacity', glowOpacity(mode === 'light' ? 0.3 : 0.5, mode === 'light' ? 0.18 : 0.3));
  map.setPaintProperty('area-line', 'line-color', ['case', ['boolean', ['feature-state', 'sel'], false], c.sel, ['match', ['feature-state', 'st'], 2, c.area, 1, c.unknown, c.areaNo]]);
  map.setPaintProperty('area-fill', 'fill-color', ['case', ['boolean', ['feature-state', 'sel'], false], c.sel,
    ['match', ['feature-state', 'st'], 2, mode === 'light' ? ['interpolate', ['linear'], ['coalesce', ['feature-state', 'p'], 0.5], 0, '#f6c896', 1, '#c2410c'] :
      ['interpolate', ['linear'], ['coalesce', ['feature-state', 'p'], 0.5], 0, '#ffe7c2', 0.5, '#ffc27a', 1, '#ff8a5c'], 1, c.unknown, c.no]]);
  map.setPaintProperty('area-fill', 'fill-opacity', ['case', ['boolean', ['feature-state', 'sel'], false], 0.05, ['match', ['feature-state', 'st'], 2, bright ? 0.07 : 0.1, 1, 0.05, 0]]);
  for (const id of ['labels', 'area-labels']) { map.setPaintProperty(id, 'text-color', c.label); map.setPaintProperty(id, 'text-halo-color', c.halo); }
  map.setPaintProperty('lbl-road', 'text-color', bright ? '#4d5156' : '#e4dfd5');
  map.setPaintProperty('lbl-road', 'text-halo-color', bright ? '#ffffff' : 'rgba(0,0,0,.9)');
  map.setPaintProperty('poi-labels', 'text-halo-color', bright ? '#ffffff' : 'rgba(0,0,0,.85)');
  map.setPaintProperty('bg', 'background-color', mode === 'light' ? '#f5f3ef' : mode === 'vivid' ? '#f3ead3' : earth ? '#0b1a2e' : '#050506');
  map.setSky(mode === 'light' ? SKY.light : mode === 'vivid' ? SKY.vivid : earth ? SKY.earth : SKY.dark);
  setTransitTheme(map, mode);
}

export function setOverlayPalette(map, mode) {
  if (!map.getLayer('bld')) return;
  const bright = mode === 'light' || mode === 'vivid';
  const c = PAL[mode] || PAL.light;
  map.setPaintProperty('bld', 'fill-extrusion-color', byState(c));
  map.setPaintProperty('site-fill', 'fill-color', byState(c));
  map.setPaintProperty('glow', 'circle-color', byState(c));
  map.setPaintProperty('glow', 'circle-opacity', glowOpacity(bright ? 0.3 : 0.5, bright ? 0.18 : 0.3));
  map.setPaintProperty('area-line', 'line-color', ['case', ['boolean', ['feature-state', 'sel'], false], c.sel, ['match', ['feature-state', 'st'], 2, c.area, 1, c.unknown, c.areaNo]]);
  map.setPaintProperty('area-fill', 'fill-color', ['case', ['boolean', ['feature-state', 'sel'], false], c.sel,
    ['match', ['feature-state', 'st'], 2, bright ? ['interpolate', ['linear'], ['coalesce', ['feature-state', 'p'], 0.5], 0, '#f6c896', 1, '#c2410c'] :
      ['interpolate', ['linear'], ['coalesce', ['feature-state', 'p'], 0.5], 0, '#ffe7c2', 0.5, '#ffc27a', 1, '#ff8a5c'], 1, c.unknown, c.no]]);
  map.setPaintProperty('area-fill', 'fill-opacity', ['case', ['boolean', ['feature-state', 'sel'], false], 0.05, ['match', ['feature-state', 'st'], 2, bright ? 0.07 : 0.1, 1, 0.05, 0]]);
  for (const id of ['labels', 'area-labels']) { map.setPaintProperty(id, 'text-color', c.label); map.setPaintProperty(id, 'text-halo-color', c.halo); }
  map.setPaintProperty('poi-labels', 'text-halo-color', bright ? '#ffffff' : 'rgba(0,0,0,.85)');
}

export function setHighlights(map, { glow = true, bounds = true, labels = true }) {
  if (!map.getLayer('glow')) return;
  map.setLayoutProperty('glow', 'visibility', glow ? 'visible' : 'none');
  for (const id of ['area-fill', 'area-line', 'site-fill']) map.setLayoutProperty(id, 'visibility', bounds ? 'visible' : 'none');
  for (const id of ['labels', 'area-labels']) map.setLayoutProperty(id, 'visibility', labels ? 'visible' : 'none');
}

export function setPoiKinds(map, kinds) {
  const f = ['in', ['get', 'k'], ['literal', [...kinds]]];
  if (map.getLayer('poi')) { map.setFilter('poi', f); map.setFilter('poi-labels', f); }
}

// Matches breathe. One paint property on a few thousand circles.
export function startPulse(map) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;
  setInterval(() => {
    if (!map.getLayer('glow') || map.isMoving()) return;
    const k = 1 + 0.32 * Math.sin(performance.now() / 430);
    map.setPaintProperty('glow', 'circle-radius', ['interpolate', ['linear'], ['zoom'], 9, 1.5 * k, 12, 5 * k, 15, 20 * k]);
  }, 80);
}


// ---------- time of day: the real sun for this city and hour ----------
const mix = (a, b, t) => {
  const pa = a.match(/\w\w/g).map((x) => parseInt(x, 16)), pb = b.match(/\w\w/g).map((x) => parseInt(x, 16));
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
// looks at four sun heights; anything between is blended
const PHASES = [
  { alt: -12, sky: '05070f', hor: '1a2140', fog: '0b0e1a', city: '24232c', light: 'fff1d6', li: 0.12, bright: 0.24, sat: -0.35 },
  { alt: -2, sky: '2b2f5e', hor: 'ff7a45', fog: '5a4a6a', city: '6f6474', light: 'ffd2a8', li: 0.22, bright: 0.5, sat: -0.1 },
  { alt: 8, sky: '7a7fb8', hor: 'ffb070', fog: 'f0c49a', city: 'f3d6b0', light: 'ffc78a', li: 0.42, bright: 0.86, sat: 0.2 },
  { alt: 30, sky: '5d9ee8', hor: 'd7ecff', fog: 'c9dff5', city: 'ebe7df', light: 'ffffff', li: 0.5, bright: 1, sat: 0.12 },
];
function phaseAt(alt) {
  if (alt <= PHASES[0].alt) return { ...PHASES[0], t: 'night' };
  for (let i = 1; i < PHASES.length; i++) {
    if (alt <= PHASES[i].alt) {
      const a = PHASES[i - 1], b = PHASES[i], t = (alt - a.alt) / (b.alt - a.alt);
      const o = { t: alt < -2 ? 'dusk' : alt < 8 ? 'golden' : 'day' };
      for (const k of ['sky', 'hor', 'fog', 'city', 'light']) o[k] = mix(a[k], b[k], t).slice(1);
      for (const k of ['li', 'bright', 'sat']) o[k] = a[k] + (b[k] - a[k]) * t;
      return o;
    }
  }
  return { ...PHASES[PHASES.length - 1], t: 'day' };
}

/** Light the scene for a sun position. Building faces are shaded from the sun's direction; Earth view also gets sky and imagery tone. */
export function setSun(map, sun, mode, wx = null) {
  const ph = phaseAt(sun.alt);
  // weather: cloud dims the light and the ground; rain and fog more so
  const cloud = wx?.cloud != null ? wx.cloud / 100 : 0;
  const wet = wx && ['rain', 'drizzle', 'storm', 'snow'].includes(wx.fx) ? 1 : 0;
  const fog = wx?.fx === 'fog' ? 1 : 0;
  const dim = 1 - 0.16 * cloud - 0.12 * wet - 0.1 * fog;
  ph.bright *= dim;
  ph.li *= 1 - 0.35 * cloud;
  ph.sat -= 0.15 * cloud + 0.1 * wet;
  if (cloud > 0.6 || wet || fog) {
    const grey = fog ? 'c9cfd6' : wet ? '8c96a3' : 'a9b6c6';
    const g = Math.min(1, cloud * 0.8 + wet * 0.3 + fog * 0.6);
    ph.sky = mix('#' + ph.sky, '#' + grey, g * 0.75).slice(1);
    ph.hor = mix('#' + ph.hor, '#' + grey, g * 0.85).slice(1);
    ph.fog = mix('#' + ph.fog, '#' + grey, g).slice(1);
  }
  // sun up: light comes from the sun's real direction; after sunset: soft light from above (sky glow, street light)
  const polar = sun.alt > 4 ? Math.max(12, Math.min(84, 90 - sun.alt)) : 28;
  try {
    if (mode === 'light') map.setLight({ anchor: 'map', position: [1.3, sun.alt > 15 ? sun.az : 300, 38], color: '#fffaf2', intensity: 0.42 });
    else map.setLight({ anchor: 'map', position: [1.4, sun.az, polar], color: '#' + ph.light, intensity: ph.li });
  } catch { /* older GL */ }
  if (!map.getLayer('bg')) return ph.t; // a Maptoolkit style: its own cartography stays as designed
  if (mode === 'vivid' && map.getLayer('st-road')) {
    const dark = ph.t === 'night' || ph.t === 'dusk';
    map.setPaintProperty('st-road', 'line-color', dark
      ? ['match', ['get', 'class'], ['motorway'], '#ff3df2', ['trunk'], '#ff7a59', ['primary', 'secondary'], '#00e5ff', '#7c5cff']
      : STREET_COLORS.vivid['st-road'][1]);
    map.setPaintProperty('st-road', 'line-blur', dark ? 1.2 : 0);
    map.setPaintProperty('st-bg', 'background-color', dark ? '#120c24' : '#f3ead3');
    map.setPaintProperty('st-water', 'fill-color', dark ? '#1b1446' : '#23c3ef');
    map.setPaintProperty('st-park', 'fill-color', dark ? '#14302a' : '#6fdc8c');
    map.setPaintProperty('st-green', 'fill-color', dark ? '#162a22' : '#9be38a');
    map.setPaintProperty('city', 'fill-extrusion-color', dark ? '#2a1f45' : VIVID_BUILDINGS);
    map.setPaintProperty('bg', 'background-color', dark ? '#120c24' : '#f3ead3');
    map.setSky(dark ? { ...SKY.dark, 'sky-color': '#1a0f3a', 'horizon-color': '#ff3d7f', 'fog-color': '#2a1450' }
      : ph.t === 'golden' ? { ...SKY.vivid, 'sky-color': '#ff9a76', 'horizon-color': '#ffd36e', 'fog-color': '#ffc2a8' } : SKY.vivid);
    map.setPaintProperty('bld', 'fill-extrusion-color', byState(dark ? { ...PAL.vivid, yes: '#ff3df2', no: '#3a2d5c', unknown: '#ffb547' } : PAL.vivid));
    return ph.t;
  }
  if (mode !== 'earth' || !map.getLayer('earth')) return ph.t;
  for (const id of ['earth', 'nsw-img', 'vic-img']) {
    map.setPaintProperty(id, 'raster-brightness-max', ph.bright);
    map.setPaintProperty(id, 'raster-saturation', ph.sat);
  }
  map.setPaintProperty('city', 'fill-extrusion-color', '#' + ph.city);
  map.setSky({ ...SKY.earth, 'sky-color': '#' + ph.sky, 'horizon-color': '#' + ph.hor, 'fog-color': '#' + ph.fog, 'fog-ground-blend': fog ? 0.75 : 0.35 });
  const night = ph.t === 'night' || ph.t === 'dusk';
  // after dark, matching homes glow like lit windows
  map.setPaintProperty('bld', 'fill-extrusion-color', byState(night ? { ...PAL.earth, yes: '#ffcf6a', no: '#3d3a44', unknown: '#9c7c4c' } : PAL.earth));
  map.setPaintProperty('glow', 'circle-opacity', glowOpacity(night ? 0.75 : 0.5, night ? 0.45 : 0.3));
  for (const id of ['e-road']) map.setPaintProperty(id, 'line-opacity', night ? 0.95 : ['interpolate', ['linear'], ['zoom'], 5, 0.75, 12, 0.85, 15, 0.9]);
  map.setPaintProperty('e-road', 'line-color', night
    ? ['match', ['get', 'class'], ['motorway', 'trunk'], '#ffb347', ['primary', 'secondary'], '#ffd58a', '#c9a66b']
    : ['match', ['get', 'class'], ['motorway'], '#ffc24d', ['trunk'], '#ffd37a', ['primary'], '#fff0b3', ['secondary', 'tertiary'], '#ffffff', 'rgba(255,255,255,.9)']);
  return ph.t;
}

// ---------- walking lines from a place to the nearest everyday places ----------
export function addRayLayers(map) {
  const empty = { type: 'FeatureCollection', features: [] };
  map.addSource('rays', { type: 'geojson', data: empty });
  map.addSource('ray-ends', { type: 'geojson', data: empty });
  map.addLayer({ id: 'rays-glow', type: 'line', source: 'rays', layout: { 'line-cap': 'round' },
    paint: { 'line-color': ['get', 'c'], 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 4, 17, 12], 'line-blur': 6, 'line-opacity': 0.35 } });
  map.addLayer({ id: 'rays', type: 'line', source: 'rays', layout: { 'line-cap': 'round' },
    paint: { 'line-color': ['get', 'c'], 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.6, 17, 3.5], 'line-dasharray': [0, 4, 3] } });
  map.addLayer({ id: 'ray-ends', type: 'circle', source: 'ray-ends',
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 4, 17, 8], 'circle-color': ['get', 'c'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
  map.addLayer({ id: 'ray-labels', type: 'symbol', source: 'ray-ends',
    layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-offset': [0, -1.5], 'text-anchor': 'bottom',
      'text-allow-overlap': true, 'text-ignore-placement': true },
    paint: { 'text-color': '#ffffff', 'text-halo-color': ['get', 'c'], 'text-halo-width': 2.2, 'text-halo-blur': 0.5 } });
  // marching ants: the dashes flow from the place out to each destination
  const seq = [[0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0], [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5]];
  let i = 0;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    setInterval(() => { if (map.getLayer('rays') && !map.isMoving()) map.setPaintProperty('rays', 'line-dasharray', seq[(i = (i + 1) % seq.length)]); }, 70);
  }
}

export function setRays(map, lines, ends) {
  if (!map.getSource('rays')) return;
  map.getSource('rays').setData({ type: 'FeatureCollection', features: lines });
  map.getSource('ray-ends').setData({ type: 'FeatureCollection', features: ends });
}


export function setWalkCircle(map, lng, lat, metres) {
  if (!map.getSource('walk')) return;
  if (lng == null) { map.getSource('walk').setData({ type: 'FeatureCollection', features: [] }); return; }
  const pts = [];
  for (let i = 0; i <= 72; i++) {
    const t = (i / 72) * 2 * Math.PI;
    pts.push([lng + (metres / (111320 * Math.cos((lat * Math.PI) / 180))) * Math.cos(t), lat + (metres / 110540) * Math.sin(t)]);
  }
  map.getSource('walk').setData({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [pts] } }] });
}


// ---------- live rain radar (RainViewer): the last two hours, looping ----------
let radarTimer = null;
let radarIds = [];
export function setRadar(map, host, frames, onFrame) {
  clearInterval(radarTimer);
  for (const id of radarIds) { if (map.getLayer(id)) map.removeLayer(id); if (map.getSource(id)) map.removeSource(id); }
  radarIds = [];
  if (!frames?.length) return;
  const before = map.getLayer('w-park') ? 'w-park' : undefined;
  frames.forEach((f, i) => {
    const id = `radar-${i}`;
    map.addSource(id, { type: 'raster', tileSize: 256, maxzoom: 7, attribution: 'Rain radar © RainViewer',
      tiles: [`${host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`] });
    map.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 350 }, 'raster-fade-duration': 0 } }, before);
    radarIds.push(id);
  });
  let i = frames.length - 1;
  const show = () => {
    radarIds.forEach((id, j) => map.setPaintProperty(id, 'raster-opacity', j === i ? 0.72 : 0));
    onFrame?.(frames[i], i === frames.length - 1);
  };
  show();
  radarTimer = setInterval(() => { i = (i + 1) % frames.length; show(); }, 900);
}


// Rivers flow and water shimmers: two paint properties, a few times a second.
export function startFlow(map) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // a dash travelling along the line: [gap-before, dash, gap-after] shifted step by step
  const seq = [];
  for (let k = 0; k < 10; k++) { const a = k * 0.45; seq.push([0, a, 1.5, 4.5 - a]); } // a 1.5-long dash sliding along a 6-long period
  // pulses of light running along the train lines: a 1-long dash in a 10-long period
  const tseq = [];
  for (let k = 0; k < 20; k++) { const a = k * 0.5; tseq.push([0, a, 1, 9 - a]); }
  let i = 0;
  let j = 0;
  setInterval(() => {
    if (map.isMoving()) return;
    if (map.getLayer('transit-flow') && map.getLayoutProperty('transit-flow', 'visibility') !== 'none' && map.getZoom() >= 10) {
      map.setPaintProperty('transit-flow', 'line-dasharray', tseq[(j = (j + 1) % tseq.length)]);
    }
    if (!map.getLayer('e-river-flow') || map.getLayoutProperty('e-river-flow', 'visibility') !== 'visible') return;
    map.setPaintProperty('e-river-flow', 'line-dasharray', seq[(i = (i + 1) % seq.length)]);
    map.setPaintProperty('e-water-sheen', 'fill-opacity', 0.05 + 0.04 * Math.sin(performance.now() / 1400));
  }, 110);
}

// ---------- trains, metro, light rail and trams: each line in its network's own colour ----------
const TW = (k) => ['interpolate', ['exponential', 1.5], ['zoom'],
  8, ['match', ['get', 'mode'], 'tram', 0.45 * k, 1 * k],
  12, ['match', ['get', 'mode'], 'tram', 1.1 * k, 2.3 * k],
  16, ['match', ['get', 'mode'], 'tram', 2.4 * k, 4.6 * k]];
const LINE_ONLY = ['!', ['has', 'run']];
let transitGlow = 0.25;

export function addTransit(map, lines) {
  if (map.getSource('transit')) return;
  map.addSource('transit', { type: 'geojson', data: lines, attribution: 'Lines © OpenStreetMap contributors' });
  map.addSource('trains', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  const before = map.getLayer('poi') ? 'poi' : undefined;
  const round = { 'line-cap': 'round', 'line-join': 'round' };
  map.addLayer({ id: 'transit-glow', type: 'line', source: 'transit', filter: LINE_ONLY, layout: round,
    paint: { 'line-color': ['get', 'colour'], 'line-width': TW(4), 'line-blur': TW(3), 'line-opacity': transitGlow } }, before);
  map.addLayer({ id: 'transit-case', type: 'line', source: 'transit', filter: LINE_ONLY, layout: round,
    paint: { 'line-color': '#ffffff', 'line-width': TW(1.8), 'line-opacity': 0.92 } }, before);
  map.addLayer({ id: 'transit-line', type: 'line', source: 'transit', filter: LINE_ONLY, layout: round,
    paint: { 'line-color': ['get', 'colour'], 'line-width': TW(1) } }, before);
  // butt caps: a zero-length dash must stay invisible while the pattern slides
  map.addLayer({ id: 'transit-flow', type: 'line', source: 'transit', minzoom: 10, filter: LINE_ONLY, layout: { 'line-join': 'round' },
    paint: { 'line-color': '#ffffff', 'line-width': TW(0.55), 'line-opacity': 0.8, 'line-dasharray': [0, 0, 1, 9] } }, before);
  map.addLayer({ id: 'train-glow', type: 'circle', source: 'trains', minzoom: 9.5,
    paint: { 'circle-color': ['get', 'colour'], 'circle-blur': 0.9, 'circle-opacity': 0.7,
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 9.5, 4, 12, 9, 16, 16] } }, before);
  map.addLayer({ id: 'train-dot', type: 'circle', source: 'trains', minzoom: 9.5,
    paint: { 'circle-color': '#ffffff', 'circle-stroke-color': ['get', 'colour'],
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 9.5, 2, 12, 3.4, 16, 5.8],
      'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 9.5, 1.4, 12, 2.4, 16, 3.4] } }, before);
}

export function setTransitVisible(map, lines, trains) {
  if (!map.getLayer('transit-line')) return;
  for (const id of ['transit-glow', 'transit-case', 'transit-line', 'transit-flow']) map.setLayoutProperty(id, 'visibility', lines ? 'visible' : 'none');
  for (const id of ['train-glow', 'train-dot']) map.setLayoutProperty(id, 'visibility', lines && trains ? 'visible' : 'none');
}

// white casing over light maps and imagery, a dark one at night; the glow stronger after dark
export function setTransitTheme(map, mode, key = null) {
  if (!map.getLayer('transit-case')) return;
  const dark = mode === 'night' || mode === 'streets' || mode === 'mtk-dark';
  transitGlow = dark ? 0.55 : mode === 'earth' ? 0.4 : 0.22;
  map.setPaintProperty('transit-case', 'line-color', dark ? '#0b0d12' : '#ffffff');
  highlightLine(map, key);
}

// one line stands out (from the legend); the others fade back
export function highlightLine(map, key) {
  if (!map.getLayer('transit-line')) return;
  const pick = (a, b) => (key ? ['case', ['==', ['get', 'key'], key], a, b] : a);
  map.setPaintProperty('transit-line', 'line-opacity', pick(1, 0.16));
  map.setPaintProperty('transit-case', 'line-opacity', pick(0.92, 0.1));
  map.setPaintProperty('transit-glow', 'line-opacity', pick(key ? 0.65 : transitGlow, 0.03));
  map.setPaintProperty('transit-flow', 'line-opacity', pick(0.8, 0));
  map.setPaintProperty('train-dot', 'circle-opacity', pick(1, 0.15));
  map.setPaintProperty('train-dot', 'circle-stroke-opacity', pick(1, 0.15));
  map.setPaintProperty('train-glow', 'circle-opacity', pick(0.7, 0.05));
}

// Little trains running along each line, both ways. Stylised speed (fast enough to see), not a timetable.
export function startTrains(map, lines) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const SPEED = { train: 330, metro: 330, light_rail: 170, tram: 120 }; // metres per second of animation
  const runs = [];
  for (const f of lines.features) {
    if (!f.properties.run) continue;
    const c = f.geometry.coordinates;
    const cum = [0];
    for (let i = 1; i < c.length; i++) {
      const kx = 111320 * Math.cos((c[i][1] * Math.PI) / 180);
      cum.push(cum[i - 1] + Math.hypot((c[i][0] - c[i - 1][0]) * kx, (c[i][1] - c[i - 1][1]) * 110540));
    }
    const total = cum[cum.length - 1];
    if (total < 400) continue;
    runs.push({ c, cum, total, n: Math.max(2, Math.min(10, Math.round(total / 6000))), colour: f.properties.colour,
      key: f.properties.key, lap: total / (SPEED[f.properties.mode] || 250) });
  }
  const at = (r, d) => {
    let lo = 0, hi = r.cum.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (r.cum[mid] < d) lo = mid; else hi = mid; }
    const t = (d - r.cum[lo]) / (r.cum[hi] - r.cum[lo] || 1);
    const a = r.c[lo], b = r.c[hi];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  const t0 = performance.now();
  let raf = 0, last = 0, busy = false;
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    if (busy || now - last < 60) return;
    const src = map.getSource('trains');
    if (!src || map.isMoving() || !map.getLayer('train-dot') || map.getLayoutProperty('train-dot', 'visibility') === 'none' || map.getZoom() < 9.5) return;
    // the map's own tiles come first: trains wait while the base map loads, so its workers are never kept busy by them
    for (const id of ['omt', 'mtk']) if (map.getSource(id) && !map.isSourceLoaded(id)) return;
    last = now;
    const s = (now - t0) / 1000;
    const features = [];
    for (const r of runs) {
      for (let k = 0; k < r.n; k++) {
        const ph = (s / r.lap + k / r.n) % 1;
        features.push({ type: 'Feature', properties: { colour: r.colour, key: r.key },
          geometry: { type: 'Point', coordinates: at(r, (k % 2 ? 1 - ph : ph) * r.total) } });
      }
    }
    // one update in flight at a time: the next waits until the worker has taken this one
    busy = true;
    Promise.resolve(src.setData({ type: 'FeatureCollection', features })).catch(() => {}).finally(() => { busy = false; });
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}

// ---------- Maptoolkit.org base maps ----------
// Their style is loaded as it is, from their servers (their licence: tiles, fonts and icons only from Maptoolkit),
// and this app's own layers are carried across on top. Swapping back restores this app's base style.
export const MTK_STYLES = ['summer', 'hiking', 'winter', 'street', 'light', 'dark', 'cycling'];
// the official 3D variant (Maptoolkit's terrain built in, e.g. cycling-3d.json); a label language uses the flat style, since
// Maptoolkit offers no language + 3D combination, and the app adds the same terrain source itself
export const MTK_LANGS = { ar: 'العربية', cs: 'Čeština', de: 'Deutsch', en: 'English', es: 'Español', fr: 'Français', hi: 'हिन्दी', hu: 'Magyar',
  it: 'Italiano', ja: '日本語', ko: '한국어', pl: 'Polski', zh: '中文' };
export const mtkStyleUrl = (name, lang = '') => `https://styles.maptoolkit.org/${MTK_STYLES.includes(name) ? name : 'summer'}${MTK_LANGS[lang] ? `-${lang}` : '-3d'}.json`;
const OVERLAY_SOURCES = new Set(['areas', 'shapes', 'pts', 'pois', 'walk', 'rays', 'ray-ends', 'transit', 'trains']);
const isOverlay = (id) => OVERLAY_SOURCES.has(id) || id.startsWith('radar-');

export function swapStyle(map, style, onReady) {
  map.setStyle(style, {
    diff: false,
    transformStyle: (prev, next) => {
      if (!prev) return next;
      const sources = { ...next.sources };
      for (const [id, src] of Object.entries(prev.sources || {})) if (isOverlay(id)) sources[id] = src;
      const layers = [...next.layers, ...prev.layers.filter((l) => l.source && isOverlay(l.source))];
      return { ...next, projection: { type: 'globe' }, sources, layers };
    },
  });
  map.once('style.load', onReady);
}
export const isOwnStyle = (map) => !!map.getLayer('bg');
// this app's own name layers sit between its overlays; a Maptoolkit style does not carry them, so they come back here
export function restoreBaseLabels(map) {
  for (const l of NAMES) if (!map.getLayer(l.id)) map.addLayer(l, map.getLayer('poi-labels') ? 'poi-labels' : undefined);
  for (const l of WORLD_LABELS) if (!map.getLayer(l.id)) map.addLayer({ ...l, layout: { ...l.layout, visibility: 'none' } }, map.getLayer('walk-fill') ? 'walk-fill' : undefined);
}

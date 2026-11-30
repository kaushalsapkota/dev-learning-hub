// Map: one globe, four base looks (Earth: true-colour imagery on real terrain; night satellite; dark streets; day streets), and our layers on top.
// State is drawn with feature-state `st`: 2 = matches, 1 = passes but no published price, 0 = no match.
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

export const BASE_MODES = ['earth', 'night', 'streets', 'light'];

const SKY = {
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
  earth: { yes: '#ffcf87', unknown: '#e0a85c', no: '#9a978f', sel: '#4c8dff', city: '#e9e4da', label: '#ffffff', halo: 'rgba(0,0,0,.8)', area: '#ffd9a0', areaNo: 'rgba(255,255,255,.35)' },
  night: { yes: '#ffd9a0', unknown: '#c99a5c', no: '#1c1c20', sel: '#ffffff', city: '#16161a', label: '#f2f0ec', halo: 'rgba(0,0,0,.85)', area: '#ffd9a0', areaNo: '#3a3934' },
  streets: { yes: '#ffd9a0', unknown: '#c99a5c', no: '#2d2e33', sel: '#ffffff', city: '#2a2b30', label: '#f2f0ec', halo: 'rgba(0,0,0,.85)', area: '#ffd9a0', areaNo: '#4a4b50' },
  light: { yes: '#e8710a', unknown: '#f2a93b', no: '#e4e1db', sel: '#1a73e8', city: '#e8e5df', label: '#202124', halo: 'rgba(255,255,255,.95)', area: '#e8710a', areaNo: '#c9c5bd' },
};

export const POI_COLORS = {
  train: '#8fb4ff', light_rail: '#c49bff', ferry: '#5fd4ff', bus_station: '#ffb86b', park: '#7fd18b', beach: '#f4d58d',
  school: '#d7a6ff', uni: '#a3b1ff', hospital: '#ff8a80', supermarket: '#6fe3d6', mall: '#ffd54f',
};

const byState = (c, yes = c.yes) => ['case', ['boolean', ['feature-state', 'sel'], false], c.sel,
  ['match', ['feature-state', 'st'], 2, yes, 1, c.unknown, c.no]];

export function createMap(container, { center, zoom, mobile }) {
  const map = new maplibregl.Map({
    container,
    attributionControl: { compact: true },
    center: mobile ? center : [center[0] - 20, center[1] + 8],
    zoom: mobile ? zoom - 0.6 : 2.2,
    pitch: mobile ? 40 : 0,
    maxPitch: 78,
    // like Google Earth: drag to pan, right-drag or two fingers to tilt and turn
    dragRotate: true,
    pitchWithRotate: true,
    touchPitch: true,
    style: {
      version: 8,
      projection: { type: 'globe' },
      glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
      sky: SKY.dark,
      sources: {
        sat: { type: 'raster', tileSize: 256, maxzoom: 18, attribution: 'Imagery © Esri',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'] },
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
        { id: 'hillshade', type: 'hillshade', source: 'demhs', layout: { visibility: 'none' },
          paint: { 'hillshade-exaggeration': 0.35, 'hillshade-shadow-color': 'rgba(0,0,0,.45)', 'hillshade-highlight-color': 'rgba(255,255,255,.12)', 'hillshade-accent-color': 'rgba(0,0,0,.2)' } },
        ...STREETS.map((l) => ({ ...l, layout: { ...(l.layout || {}), visibility: 'none' } })),
        { id: 'roads', type: 'line', source: 'omt', 'source-layer': 'transportation',
          filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary']]],
          paint: { 'line-color': '#ffcf8a', 'line-opacity': 0.22, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 16, 2.5], 'line-blur': 1 } },
        ...EARTH_LAYERS,
        { id: 'city', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 13.5,
          paint: { 'fill-extrusion-color': '#16161a', 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
            'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.85 } },
      ],
    },
  });
  map.addControl(new maplibregl.NavigationControl({ showZoom: false, visualizePitch: true }), 'bottom-left');
  map.addControl(new maplibregl.ScaleControl({ unit: 'metric', maxWidth: 90 }), 'bottom-left');
  return map;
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
const EARTH_LAYERS = [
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
const STREET_COLORS = {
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
    'fill-opacity': ['case', ['boolean', ['feature-state', 'sel'], false], 0.05, ['match', ['feature-state', 'st'], 2, 0.1, 1, 0.06, 0]] } });
  map.addLayer({ id: 'area-line', type: 'line', source: 'areas',
    paint: { 'line-color': ['case', ['boolean', ['feature-state', 'sel'], false], c.sel, ['match', ['feature-state', 'st'], 2, c.area, 1, c.unknown, c.areaNo]],
      'line-width': ['interpolate', ['linear'], ['zoom'], 9, ['case', ['boolean', ['feature-state', 'sel'], false], 2.4, 0.5], 15, ['case', ['boolean', ['feature-state', 'sel'], false], 3, 1.6]],
      'line-blur': ['case', ['boolean', ['feature-state', 'sel'], false], 0, 1],
      'line-opacity': ['match', ['feature-state', 'st'], 2, 0.75, 1, 0.5, 0.22] } });
  map.addLayer({ id: 'site-fill', type: 'fill', source: 'shapes', filter: ['==', ['get', 'role'], 'site'],
    paint: { 'fill-color': byState(c), 'fill-opacity': ['match', ['feature-state', 'st'], 2, 0.22, 1, 0.14, 0.05] } });
  map.addLayer({ id: 'glow', type: 'circle', source: 'pts', maxzoom: 15.5,
    paint: { 'circle-color': byState(c), 'circle-blur': 1,
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 1.5, 12, 5, 15, 20],
      'circle-opacity': ['match', ['feature-state', 'st'], 2, 0.5, 1, 0.3, 0] } });
  map.addLayer({ id: 'bld', type: 'fill-extrusion', source: 'shapes', minzoom: 11.5, filter: ['==', ['get', 'role'], 'bld'],
    paint: { 'fill-extrusion-color': byState(c), 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': 0.95, 'fill-extrusion-vertical-gradient': true } });
  map.addLayer({ id: 'poi', type: 'circle', source: 'pois', filter: ['in', ['get', 'k'], ['literal', []]],
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 2.5, 15, 6], 'circle-color': ['match', ['get', 'k'], ...Object.entries(POI_COLORS).flat(), '#ccc'],
      'circle-stroke-color': '#000', 'circle-stroke-width': 1, 'circle-opacity': 0.95 } });
  for (const l of NAMES) map.addLayer(l);
  map.addLayer({ id: 'poi-labels', type: 'symbol', source: 'pois', minzoom: 12.8, filter: ['in', ['get', 'k'], ['literal', []]],
    layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 10.5, 'text-offset': [0, 1], 'text-anchor': 'top', 'text-optional': true },
    paint: { 'text-color': ['match', ['get', 'k'], ...Object.entries(POI_COLORS).flat(), '#ccc'], 'text-halo-color': 'rgba(0,0,0,.85)', 'text-halo-width': 1.2 } });
  map.addLayer({ id: 'labels', type: 'symbol', source: 'pts', minzoom: 14, filter: ['==', ['get', 'nm'], 1],
    layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11.5, 'text-offset': [0, -2.2], 'text-letter-spacing': 0.04, 'text-optional': true },
    paint: { 'text-color': c.label, 'text-halo-color': c.halo, 'text-halo-width': 1.4, 'text-opacity': ['match', ['feature-state', 'st'], 2, 1, 1, 0.8, 0.3] } });
  map.addLayer({ id: 'area-labels', type: 'symbol', source: 'areas', minzoom: 11.2, maxzoom: 15,
    layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 10.5, 'text-transform': 'uppercase', 'text-letter-spacing': 0.14, 'text-optional': true },
    paint: { 'text-color': c.label, 'text-halo-color': c.halo, 'text-halo-width': 1.2, 'text-opacity': ['match', ['feature-state', 'st'], 2, 0.85, 1, 0.55, 0.25] } });
}

export function setBaseMode(map, mode) {
  const earth = mode === 'earth';
  const streets = mode === 'streets' || mode === 'light';
  for (const l of STREETS) map.setLayoutProperty(l.id, 'visibility', streets ? 'visible' : 'none');
  map.setLayoutProperty('sat', 'visibility', mode === 'night' ? 'visible' : 'none');
  map.setLayoutProperty('earth', 'visibility', earth ? 'visible' : 'none');
  map.setLayoutProperty('hillshade', 'visibility', earth ? 'visible' : 'none');
  map.setLayoutProperty('lbl-place', 'visibility', earth ? 'visible' : 'none');
  for (const id of EARTH_IDS) map.setLayoutProperty(id, 'visibility', earth ? 'visible' : 'none');
  map.setLayoutProperty('lbl-road', 'visibility', earth ? 'none' : 'visible');
  // real 3D buildings everywhere in the world: pale stone in Earth view, lit from the side
  map.setLayerZoomRange('city', earth ? 14 : 13.5, 24);
  map.setPaintProperty('city', 'fill-extrusion-opacity', earth ? 0.92 : 0.85);
  map.setPaintProperty('city', 'fill-extrusion-vertical-gradient', true);
  map.setLayoutProperty('roads', 'visibility', mode === 'night' ? 'visible' : 'none');
  try { map.setTerrain(earth ? { source: 'dem', exaggeration: 1.15 } : null); } catch { /* terrain unsupported */ }
  for (const [id, [k, v]] of Object.entries(STREET_COLORS[mode === 'light' ? 'light' : 'dark'])) map.setPaintProperty(id, k, v);
  const c = PAL[mode];
  map.setPaintProperty('city', 'fill-extrusion-color', c.city);
  map.setPaintProperty('bld', 'fill-extrusion-color', byState(c));
  map.setPaintProperty('site-fill', 'fill-color', byState(c));
  map.setPaintProperty('glow', 'circle-color', byState(c));
  map.setPaintProperty('glow', 'circle-opacity', ['match', ['feature-state', 'st'], 2, mode === 'light' ? 0.3 : 0.5, 1, mode === 'light' ? 0.18 : 0.3, 0]);
  map.setPaintProperty('area-line', 'line-color', ['case', ['boolean', ['feature-state', 'sel'], false], c.sel, ['match', ['feature-state', 'st'], 2, c.area, 1, c.unknown, c.areaNo]]);
  map.setPaintProperty('area-fill', 'fill-color', ['case', ['boolean', ['feature-state', 'sel'], false], c.sel,
    ['match', ['feature-state', 'st'], 2, mode === 'light' ? ['interpolate', ['linear'], ['coalesce', ['feature-state', 'p'], 0.5], 0, '#f6c896', 1, '#c2410c'] :
      ['interpolate', ['linear'], ['coalesce', ['feature-state', 'p'], 0.5], 0, '#ffe7c2', 0.5, '#ffc27a', 1, '#ff8a5c'], 1, c.unknown, c.no]]);
  map.setPaintProperty('area-fill', 'fill-opacity', ['case', ['boolean', ['feature-state', 'sel'], false], 0.05, ['match', ['feature-state', 'st'], 2, mode === 'light' ? 0.2 : 0.1, 1, 0.07, 0]]);
  for (const id of ['labels', 'area-labels']) { map.setPaintProperty(id, 'text-color', c.label); map.setPaintProperty(id, 'text-halo-color', c.halo); }
  map.setPaintProperty('lbl-road', 'text-color', mode === 'light' ? '#4d5156' : '#e4dfd5');
  map.setPaintProperty('lbl-road', 'text-halo-color', mode === 'light' ? '#ffffff' : 'rgba(0,0,0,.9)');
  map.setPaintProperty('poi-labels', 'text-halo-color', mode === 'light' ? '#ffffff' : 'rgba(0,0,0,.85)');
  map.setPaintProperty('bg', 'background-color', mode === 'light' ? '#f5f3ef' : earth ? '#0b1a2e' : '#050506');
  map.setSky(mode === 'light' ? SKY.light : earth ? SKY.earth : SKY.dark);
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
    if (!map.getLayer('glow')) return;
    const k = 1 + 0.32 * Math.sin(performance.now() / 430);
    map.setPaintProperty('glow', 'circle-radius', ['interpolate', ['linear'], ['zoom'], 9, 1.5 * k, 12, 5 * k, 15, 20 * k]);
  }, 80);
}

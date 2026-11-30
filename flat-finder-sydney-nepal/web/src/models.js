// Real 3D landmarks: buildings with their true roof shapes (pagodas, domes, hipped and gabled roofs, building parts),
// built from OpenStreetMap with Blosm (a Blender add-on) in the data pipeline and drawn here with three.js.
// three.js only loads when a city has models, and each model only when the camera comes close to it.
import { MercatorCoordinate } from 'maplibre-gl';

const MIN_ZOOM = 14.2;
let lib = null;
const three = () => (lib ||= Promise.all([
  import('three'),
  import('three/examples/jsm/loaders/GLTFLoader.js'),
  import('three/examples/jsm/libs/meshopt_decoder.module.js'),
]).then(([T, { GLTFLoader }, { MeshoptDecoder }]) => ({ T, GLTFLoader, MeshoptDecoder })));

// default stone, brick and roof colours where OpenStreetMap gives none
const PALETTE = {
  Nepal: { wall: '#b98a6a', roof: '#5a3b2c' },
  Australia: { wall: '#e6dfd2', roof: '#98a1aa' },
};

function colourOf(T, name, fallback) {
  const n = (name || '').toLowerCase().trim();
  const c = new T.Color(fallback);
  if (/^[0-9a-f]{6}$/.test(n)) c.set(`#${n}`);
  else if (n && n !== 'wall' && n !== 'roof' && T.Color.NAMES[n.replace(/[\s_-]/g, '')] !== undefined) c.set(n.replace(/[\s_-]/g, ''));
  else return c;
  // mapped colours are often pure ("red", "gold"): soften them toward the base so the scene reads as built stone and tile
  return c.lerp(new T.Color(fallback), 0.22);
}

export function createModelLayer(map, list, { country = 'Australia' } = {}) {
  const pal = PALETTE[country] || PALETTE.Australia;
  const models = list.map((m) => ({ ...m })); // each layer (one per base-map style) loads its own copies
  const st = { T: null, renderer: null, scene: null, camera: null, sun: null, hemi: null, items: [], loading: new Set(), mats: [] };
  // the basemap's flat-topped boxes for the same buildings are flattened under each model (by feature id)
  const hidden = new Set();
  let syncTimer = 0;
  // a throttle, not a debounce: tile events stream in steadily, and a debounce would never get to run
  const sync = () => {
    if (syncTimer) return;
    syncTimer = setTimeout(() => {
      syncTimer = 0;
      if (!map.getSource('omt') || !map.getLayer('city') || map.getZoom() < 13.5) return;
      const boxes = models.filter(near).map((m) => m.bbox);
      if (!boxes.length) return;
      for (const f of map.queryRenderedFeatures({ layers: ['city'] })) {
        if (f.id == null || hidden.has(f.id)) continue;
        const g = f.geometry;
        const ring = g.type === 'Polygon' ? g.coordinates[0] : g.type === 'MultiPolygon' ? g.coordinates[0][0] : null;
        if (ring && ring.some(([x, y]) => boxes.some(([s, w, n, e]) => y >= s && y <= n && x >= w && x <= e))) {
          hidden.add(f.id);
          map.setFeatureState({ source: 'omt', sourceLayer: 'building', id: f.id }, { hide: true });
        }
      }
    }, 250);
  };
  const onData = (e) => { if (e.sourceId === 'omt' && e.tile) sync(); };
  const near = (it) => {
    if (map.getZoom() < MIN_ZOOM) return false;
    const b = map.getBounds();
    const [s, w, n, e] = it.bbox;
    return !(e < b.getWest() || w > b.getEast() || n < b.getSouth() || s > b.getNorth());
  };
  const load = async (it) => {
    if (it.obj || st.loading.has(it.id)) return;
    st.loading.add(it.id);
    const { T, GLTFLoader, MeshoptDecoder } = await three();
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(it.file, (g) => {
      sync();
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        const one = (m) => {
          const roof = /roof/i.test(m.name);
          const mat = new T.MeshStandardMaterial({ color: colourOf(T, m.name, roof ? pal.roof : pal.wall), roughness: 0.82, metalness: 0,
            emissive: new T.Color('#ffb35c'), emissiveIntensity: 0 });
          mat.userData.wall = !roof;
          st.mats.push(mat);
          return mat;
        };
        o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
      });
      it.obj = g.scene;
      it.obj.visible = false;
      st.scene.add(it.obj);
      st.items.push(it);
      map.triggerRepaint();
    }, undefined, () => st.loading.delete(it.id));
  };

  const layer = {
    id: 'models',
    type: 'custom',
    renderingMode: '3d',
    onAdd(m, gl) {
      m.on('moveend', sync);
      m.on('sourcedata', onData);
      sync();
      three().then(({ T }) => {
        st.T = T;
        st.camera = new T.Camera();
        st.scene = new T.Scene();
        // three.js lights are physical (a lambert surface returns intensity / π), so daylight needs intensities near π;
        // a pale ground colour keeps the shaded walls stone-coloured rather than brown
        st.hemi = new T.HemisphereLight('#ffffff', '#d6cdbf', 2.2);
        st.sun = new T.DirectionalLight('#fff6ea', 1.8);
        st.scene.add(st.hemi, st.sun);
        st.renderer = new T.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true });
        st.renderer.autoClear = false;
        layer.setSun(st.az ?? 315, st.alt ?? 40);
        m.triggerRepaint();
      });
    },
    onRemove(m) {
      m.off('moveend', sync);
      m.off('sourcedata', onData);
    },
    render(gl, args) {
      if (!st.renderer) return;
      const T = st.T;
      for (const it of models) if (near(it)) load(it);
      const main = new T.Matrix4().fromArray(args.defaultProjectionData.mainMatrix);
      for (const it of st.items) {
        if (!near(it)) continue;
        const alt = map.queryTerrainElevation?.(it.origin) || 0;
        // the model is glTF (y up, x east, z south) in metres around its origin: place, turn and scale it into mercator units
        const mc = MercatorCoordinate.fromLngLat(it.origin, alt);
        const k = mc.meterInMercatorCoordinateUnits();
        const local = new T.Matrix4().makeTranslation(mc.x, mc.y, mc.z)
          .multiply(new T.Matrix4().makeRotationZ(Math.PI))
          .multiply(new T.Matrix4().makeRotationX(Math.PI / 2))
          .multiply(new T.Matrix4().makeScale(-k, k, k));
        st.camera.projectionMatrix = main.clone().multiply(local);
        for (const o of st.items) o.obj.visible = o === it;
        st.renderer.resetState();
        st.renderer.render(st.scene, st.camera);
      }
    },
    // light from the app's sun: azimuth from north, altitude above the horizon (the model frame is x east, y up, z south)
    setSun(az, alt) {
      st.az = az;
      st.alt = alt;
      if (!st.sun) return;
      const a = (az * Math.PI) / 180, h = (Math.max(alt, 3) * Math.PI) / 180;
      st.sun.position.set(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h)).multiplyScalar(1000);
      const day = Math.max(0, Math.min(1, (alt + 4) / 14));
      st.sun.intensity = 0.5 + 1.7 * day;
      st.sun.color.set(alt < 12 && alt > -4 ? '#ffd7a8' : day ? '#fff6ea' : '#9fb4ff');
      st.hemi.intensity = 0.8 + 1.2 * day;
      st.hemi.groundColor.set(day > 0.5 ? '#d6cdbf' : '#4a4252');
      for (const m of st.mats) m.emissiveIntensity = m.userData.wall ? 0.28 * (1 - day) : 0;
      map.triggerRepaint();
    },
    // which model (if any) the camera is looking at, for hiding the basemap's flat-topped boxes underneath
    inView: () => models.filter(near),
    sync,
  };
  return layer;
}

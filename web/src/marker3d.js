// A 3D marker over the place a card is open for: the little house on a pin designed in code with OpenJSCAD
// (scripts/design-markers.mjs -> public/models/markers/home.glb). It bobs and turns slowly, stands on a building's roof
// or a suburb's centre, and keeps a readable size on screen at any zoom. three.js loads only the first time it is needed.
import { MercatorCoordinate } from 'maplibre-gl';

const URL_HOME = `${import.meta.env.BASE_URL}models/markers/home.glb`;
let lib = null;
const three = () => (lib ||= Promise.all([
  import('three'),
  import('three/examples/jsm/loaders/GLTFLoader.js'),
  import('three/examples/jsm/libs/meshopt_decoder.module.js'),
]).then(([T, { GLTFLoader }, { MeshoptDecoder }]) => ({ T, GLTFLoader, MeshoptDecoder })));

export function createHomeMarker(map, { reduced = false } = {}) {
  const st = { T: null, renderer: null, scene: null, camera: null, obj: null, target: null, t0: performance.now(), gen: 0 };
  // about 30 frames a second is plenty for a gentle bob, and leaves the map's own work room
  const start = () => {
    const g = ++st.gen;
    const tick = () => {
      if (g !== st.gen || !st.target || reduced) return;
      if (!document.hidden && !map.isMoving()) map.triggerRepaint();
      setTimeout(() => requestAnimationFrame(tick), 33);
    };
    tick();
  };
  const layer = {
    id: 'home-marker',
    type: 'custom',
    renderingMode: '3d',
    onAdd(m, gl) {
      three().then(({ T, GLTFLoader, MeshoptDecoder }) => {
        st.T = T;
        st.camera = new T.Camera();
        st.scene = new T.Scene();
        st.scene.add(new T.HemisphereLight('#ffffff', '#d9cfc2', 2.4));
        const sun = new T.DirectionalLight('#fff4e6', 2.2);
        sun.position.set(0.5, 1, 0.8);
        st.scene.add(sun);
        st.renderer = new T.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true });
        st.renderer.autoClear = false;
        new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(URL_HOME, (g) => {
          st.obj = g.scene;
          st.scene.add(st.obj);
          m.triggerRepaint();
        });
      });
    },
    onRemove() { st.gen++; },
    render(gl, args) {
      if (!st.renderer || !st.obj || !st.target || map.getZoom() < 11) return;
      const T = st.T;
      const { lng, lat, base = 0 } = st.target;
      const ground = map.queryTerrainElevation?.([lng, lat]) || 0;
      const t = (performance.now() - st.t0) / 1000;
      const bob = reduced ? 0 : Math.sin(t * 2.2) * 2.5 + 3;
      const mc = MercatorCoordinate.fromLngLat([lng, lat], ground + base + bob);
      // about 60 px tall whatever the zoom: one metre is ~1 px at zoom 16 here
      const size = 1.2 * 2 ** Math.max(0, 16 - map.getZoom()) * Math.min(1.6, Math.max(0.8, 1 / Math.cos((lat * Math.PI) / 180)));
      const k = mc.meterInMercatorCoordinateUnits() * size;
      const spin = reduced ? 0 : t * 0.6;
      // glTF is y up, metres; map space is x east, y south, z up (same placement as the landmark models)
      const local = new T.Matrix4().makeTranslation(mc.x, mc.y, mc.z)
        .multiply(new T.Matrix4().makeRotationZ(Math.PI))
        .multiply(new T.Matrix4().makeRotationX(Math.PI / 2))
        .multiply(new T.Matrix4().makeScale(-k, k, k))
        .multiply(new T.Matrix4().makeRotationY(spin));
      st.camera.projectionMatrix = new T.Matrix4().fromArray(args.defaultProjectionData.mainMatrix).multiply(local);
      st.renderer.resetState();
      st.renderer.render(st.scene, st.camera);
    },
    /** Stand the marker at a place: base = metres above the ground (a building's roof), or null to hide it. */
    set(target) {
      st.target = target;
      st.gen++;
      if (target) start();
      map.triggerRepaint();
    },
  };
  return layer;
}

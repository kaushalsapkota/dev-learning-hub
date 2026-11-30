"""3D landmark models with real roof shapes, made with Blosm from OpenStreetMap.

Blosm (https://github.com/vvoovv/blosm, GPL-3.0-or-later) is a Blender add-on that turns OpenStreetMap buildings,
with their heights, building parts and roof shapes (gabled, hipped, pyramidal, dome, onion, ...), into 3D meshes.
This script runs it headless through Blender's Python module and exports one glTF model per landmark area, which
the web map draws at street zoom (web/src/models.js).

usage:
  python3 blosm_models.py fetch [area ...]                  # OSM XML for each area (any Python)
  $BPY_PYTHON blosm_models.py build [area ...]              # Blosm import + GLB export (a Python with bpy)

setup (once):
  python3.13 -m venv ~/blender-venv && ~/blender-venv/bin/pip install bpy==5.3.0
  git clone -b release https://github.com/vvoovv/blosm $BLOSM_HOME/blosm   # BLOSM_HOME defaults to ~/vvoovv
Blosm is used as a tool here; none of its code ships with the web app.
"""
import json
import os
import pathlib
import sys
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).parent
CACHE = ROOT / "cache" / "blosm"
WEB = ROOT.parent / "web" / "public" / "models"
BLOSM_HOME = pathlib.Path(os.environ.get("BLOSM_HOME", pathlib.Path.home() / "vvoovv"))
MIRRORS = ["https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass.kumi.systems/api/interpreter",
           "https://overpass-api.de/api/interpreter"]

# south, west, north, east
AREAS = {
    "sydney-harbour": {"city": "sydney", "name": "Circular Quay, the Opera House and The Rocks",
                       "bbox": [-33.8640, 151.2040, -33.8545, 151.2165]},
    "sydney-cbd": {"city": "sydney", "name": "Sydney CBD towers", "bbox": [-33.8735, 151.2030, -33.8640, 151.2135]},
    "melbourne-cbd": {"city": "melbourne", "name": "Melbourne CBD and Federation Square",
                      "bbox": [-37.8195, 144.9575, -37.8090, 144.9735]},
    "kathmandu-durbar": {"city": "kathmandu", "name": "Kathmandu Durbar Square (Basantapur)",
                         "bbox": [27.7025, 85.3043, 27.7060, 85.3090]},
    "patan-durbar": {"city": "kathmandu", "name": "Patan Durbar Square", "bbox": [27.6718, 85.3235, 27.6745, 85.3268]},
    "bhaktapur-durbar": {"city": "kathmandu", "name": "Bhaktapur Durbar Square and Taumadhi",
                         "bbox": [27.6705, 85.4260, 27.6735, 85.4300]},
    "boudhanath": {"city": "kathmandu", "name": "Boudhanath Stupa", "bbox": [27.7202, 85.3598, 27.7230, 85.3636]},
    "swayambhu": {"city": "kathmandu", "name": "Swayambhunath", "bbox": [27.7135, 85.2885, 27.7160, 85.2920]},
    "brisbane-cbd": {"city": "brisbane", "name": "Brisbane CBD and the river", "bbox": [-27.4760, 153.0180, -27.4640, 153.0330]},
    "perth-cbd": {"city": "perth", "name": "Perth CBD and Elizabeth Quay", "bbox": [-31.9620, 115.8500, -31.9480, 115.8660]},
    "adelaide-cbd": {"city": "adelaide", "name": "Adelaide's North Terrace and city centre", "bbox": [-34.9300, 138.5950, -34.9180, 138.6100]},
    "canberra-parliament": {"city": "canberra", "name": "Parliament House and the Parliamentary Triangle", "bbox": [-35.3120, 149.1180, -35.2960, 149.1360]},
}

QUERY = """[out:xml][timeout:150][bbox:{s},{w},{n},{e}];
(way["building"];way["building:part"];relation["building"];relation["building:part"];relation["type"="building"];);
(._;>>;);out body;"""


def fetch(ids):
    CACHE.mkdir(parents=True, exist_ok=True)
    for aid in ids:
        a = AREAS[aid]
        out = CACHE / f"{aid}.osm"
        if out.exists() and out.stat().st_size > 1000:
            print(aid, "cached", out.stat().st_size // 1000, "kB", flush=True)
            continue
        s, w, n, e = a["bbox"]
        body = urllib.parse.urlencode({"data": QUERY.format(s=s, w=w, n=n, e=e)}).encode()
        for i in range(9):
            url = MIRRORS[i % len(MIRRORS)]
            try:
                req = urllib.request.Request(url, data=body, headers={"User-Agent": "flat-finder-pipeline/1.0"})
                xml = urllib.request.urlopen(req, timeout=180).read()
                if b"<osm" not in xml[:400] or b"remark" in xml[-600:] and b"runtime error" in xml[-600:]:
                    raise RuntimeError("incomplete answer")
                out.write_bytes(xml)
                print(aid, "fetched", len(xml) // 1000, "kB", flush=True)
                break
            except Exception as ex:  # noqa: BLE001 - retry any network failure on the next mirror
                print(aid, "retry", i + 1, ex, flush=True)
                time.sleep(4 + i * 3)


def compress(glb):
    """Meshopt-compress a GLB in place with gltfpack (npm, in web/node_modules), keeping material names for colours."""
    import shutil
    import subprocess
    pack = ROOT.parent / "web" / "node_modules" / ".bin" / "gltfpack"
    if not pack.exists():
        print("  (gltfpack not installed; left uncompressed)", flush=True)
        return
    tmp = glb.with_suffix(".packed.glb")
    r = subprocess.run([str(pack), "-i", str(glb), "-o", str(tmp), "-cc", "-km", "-kn"], capture_output=True, text=True)
    if r.returncode == 0 and tmp.exists():
        shutil.move(tmp, glb)
    else:
        print("  gltfpack failed:", (r.stderr or r.stdout)[-300:], flush=True)


def build(ids):
    import importlib

    import bpy  # noqa: I001 - Blender's own modules (addon_utils) are importable only after bpy
    import addon_utils

    sys.path.insert(0, str(BLOSM_HOME))
    addon_utils.enable("blosm", default_set=True)
    prefs = bpy.context.preferences.addons["blosm"].preferences
    (CACHE / "data").mkdir(parents=True, exist_ok=True)
    prefs.dataDir = str(CACHE / "data")
    WEB.mkdir(parents=True, exist_ok=True)
    manifest_path = WEB / "models.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}

    for aid in ids:
        a = AREAS[aid]
        osm = CACHE / f"{aid}.osm"
        if not osm.exists():
            print(aid, "no OSM file, run fetch first", flush=True)
            continue
        # a clean scene: no default cube, camera or light, no previous import
        for obj in list(bpy.data.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.orphans_purge(do_recursive=True)
        scene = bpy.context.scene
        for key in ("lat", "lon"):
            if key in scene:
                del scene[key]
        scene.property_unset("blosm")
        st = scene.blosm
        st.progressiveImport = False
        st.setupScript = ""
        st.terrainObject = ""
        st.coordinatesAsFilter = False
        importlib.import_module("blosm.gui").addDefaultLevels()
        st.dataType = "osm"
        st.osmSource = "file"
        st.osmFilepath = str(osm)
        st.mode = "3Dsimple"
        st.buildings = True
        st.water = st.forests = st.vegetation = st.highways = st.railways = False
        st.singleObject = True
        st.loadMissingMembers = False
        t0 = time.time()
        res = bpy.ops.blosm.import_data()
        meshes = [o for o in bpy.data.objects if o.type == "MESH"]
        tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
        print(aid, res, len(meshes), "meshes", tris, "triangles", round(time.time() - t0, 1), "s", flush=True)
        if not meshes:
            continue
        lat, lon = float(scene["lat"]), float(scene["lon"])
        out = WEB / f"{aid}.glb"
        opts = dict(filepath=str(out), export_format="GLB", use_selection=False, export_apply=True, export_yup=True,
                    export_cameras=False, export_lights=False, export_extras=False, export_materials="EXPORT")
        try:  # the web map colours buildings from material names; UVs and vertex colours are dead weight
            bpy.ops.export_scene.gltf(**opts, export_texcoords=False, export_vertex_color="NONE", export_all_vertex_colors=False)
        except TypeError:
            bpy.ops.export_scene.gltf(**opts)
        compress(out)
        xs = [v.co for o in meshes for v in o.data.vertices]
        manifest[aid] = {"city": a["city"], "name": a["name"], "file": f"models/{aid}.glb", "origin": [lon, lat],
                         "bbox": a["bbox"], "height": round(max(v.z for v in xs), 1), "triangles": tris,
                         "materials": sorted({s.material.name for o in meshes for s in o.material_slots if s.material})}
        print("  wrote", out.name, out.stat().st_size // 1000, "kB, origin", lat, lon, flush=True)
    manifest_path.write_text(json.dumps(manifest, indent=1))


if __name__ == "__main__":
    cmd, ids = sys.argv[1], sys.argv[2:] or list(AREAS)
    {"fetch": fetch, "build": build}[cmd](ids)

// 3D map markers designed in code with OpenJSCAD (@jscad/modeling, MIT), written as glTF with glTF-Transform and
// compressed with gltfpack. Run: node scripts/design-markers.mjs   ->  public/models/markers/*.glb
//
// home.glb: a little house (gabled roof, chimney, door, windows) standing on a map pin. It floats over the place a card
// is open for, so the eye finds it from anywhere on the map. Units are metres, y up, the pin's tip at the origin.
import { execFileSync } from 'node:child_process';
import { mkdirSync, renameSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Document, NodeIO } from '@gltf-transform/core';
import jscad from '@jscad/modeling';

const { cuboid, cylinder, cylinderElliptic, polygon, sphere } = jscad.primitives;
const { extrudeLinear } = jscad.extrusions;
const { translate, rotateX, rotateY } = jscad.transforms;
const { union, subtract } = jscad.booleans;
const { geom3 } = jscad.geometries;

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'public', 'models', 'markers');

// ---------- the design (parametric: change a number, run again) ----------
const P = {
  w: 16, d: 13, wall: 11, // house width (x), depth (z), wall height (y), metres
  pitch: 9, eave: 1.2, // roof height above the walls, overhang
  pin: 14, pinR: 5.5, // the pin under the house: height and top radius
  lift: 2, // gap between the pin's top and the floor slab
};

function house() {
  const base = P.pin + P.lift;
  const slab = translate([0, base + 0.5, 0], cuboid({ size: [P.w + 2, 1, P.d + 2] }));
  // walls with the door and four windows cut through
  let walls = translate([0, base + 1 + P.wall / 2, 0], cuboid({ size: [P.w, P.wall, P.d] }));
  const door = translate([0, base + 1 + 3.2, P.d / 2], cuboid({ size: [3.4, 6.4, 2] }));
  const win = (x, z, ry) => rotateY(ry, translate([x, base + 1 + 6.6, z], cuboid({ size: [3.2, 3, 2] })));
  const holes = [door, win(-4.6, P.d / 2, 0), win(4.6, P.d / 2, 0), win(-3.2, P.d / 2, Math.PI / 2), win(3.2, P.d / 2, Math.PI / 2)];
  walls = subtract(walls, ...holes);
  // glass set back inside each window
  const glass = holes.slice(1).map((h) => jscad.transforms.scale([0.9, 0.9, 0.3], h));
  // gabled roof: a triangle extruded along the depth, with an overhang all round
  const hw = P.w / 2 + P.eave;
  const tri = polygon({ points: [[-hw, 0], [hw, 0], [0, P.pitch]] });
  const roof = translate([0, base + 1 + P.wall - 0.4, -(P.d / 2 + P.eave)], extrudeLinear({ height: P.d + 2 * P.eave }, tri));
  const chimney = translate([P.w / 4, base + 1 + P.wall + P.pitch * 0.55, -P.d / 5], cuboid({ size: [2.2, 5, 2.2] }));
  const doorFill = translate([0, base + 1 + 3.2, P.d / 2 - 0.35], cuboid({ size: [3.2, 6.2, 0.4] }));
  return { walls: union(walls, slab), roof: union(roof, chimney), glass, door: doorFill };
}

function pin() {
  // an upside-down cone with a ball on top: the tip marks the exact spot on the ground
  const cone = rotateX(Math.PI / 2, translate([0, 0, -P.pin / 2], cylinderElliptic({ height: P.pin, startRadius: [P.pinR, P.pinR], endRadius: [0.15, 0.15], segments: 40 })));
  const cap = translate([0, P.pin, 0], sphere({ radius: P.pinR * 0.98, segments: 40 }));
  return translate([0, P.pin, 0], union(translate([0, -P.pin, 0], cap), cone));
}

const ring = () => translate([0, 0.05, 0], subtract(cylinder({ height: 0.1, radius: 9, segments: 64 }), cylinder({ height: 0.3, radius: 7.6, segments: 64 })));

// ---------- JSCAD solids -> glTF ----------
function meshFrom(doc, buffer, parts, name, material) {
  const pos = [], nor = [];
  for (const part of [parts].flat()) {
    for (const poly of geom3.toPolygons(part)) {
      const v = poly.vertices;
      // flat normal of the face (JSCAD polygons are planar and convex)
      const [a, b, c] = v;
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const l = Math.hypot(...n) || 1;
      n = n.map((x) => x / l);
      for (let i = 1; i < v.length - 1; i++) for (const p of [v[0], v[i], v[i + 1]]) { pos.push(...p); nor.push(...n); }
    }
  }
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(buffer))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(nor)).setBuffer(buffer))
    .setMaterial(material);
  return doc.createMesh(name).addPrimitive(prim);
}

async function write(name, parts) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene(name);
  for (const [part, geoms, colour, opts = {}] of parts) {
    // glTF colours are linear: convert from the sRGB hex the design is written in
    const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    const rgba = [lin((colour >> 16) & 255), lin((colour >> 8) & 255), lin(colour & 255), 1];
    const mat = doc.createMaterial(part).setBaseColorFactor(rgba).setRoughnessFactor(opts.rough ?? 0.75).setMetallicFactor(0);
    if (opts.emissive) mat.setEmissiveFactor(opts.emissive);
    scene.addChild(doc.createNode(part).setMesh(meshFrom(doc, buffer, geoms, part, mat)));
  }
  mkdirSync(OUT, { recursive: true });
  const raw = join(OUT, `${name}.raw.glb`), out = join(OUT, `${name}.glb`);
  await new NodeIO().write(raw, doc);
  try {
    execFileSync(join(HERE, '..', 'node_modules', '.bin', 'gltfpack'), ['-i', raw, '-o', out, '-cc', '-km', '-kn'], { stdio: 'pipe' });
    unlinkSync(raw);
  } catch {
    renameSync(raw, out); // no gltfpack: keep it uncompressed
  }
  console.log('wrote', out);
}

const h = house();
await write('home', [
  ['pin', pin(), 0xe8710a, { rough: 0.45, emissive: [0.25, 0.08, 0] }],
  ['walls', h.walls, 0xfff7ee],
  ['roof', h.roof, 0xc2410c, { rough: 0.6 }],
  ['door', h.door, 0x5b3a29],
  ['glass', h.glass, 0x9fd0ff, { rough: 0.2, emissive: [0.15, 0.2, 0.25] }],
  ['ring', ring(), 0xe8710a, { emissive: [0.4, 0.13, 0] }],
]);

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { flatCavity } from './grime.js';
import * as M from './mat.js';

// Part kit for hard-surface mechs. Every builder returns a Mesh/Group already positioned, so design
// files read like an assembly drawing. Conventions (mechanical-3d-craft Law 2):
//   +Y up, +Z forward (chest faces +Z), +X to the model's left, metres, ground plane at y = 0.
//   Nothing floats: every part is either bolted to another part or rides an explicit mount
//   (slew ring, U-yoke, trunnion, clevis). `tools/attach.mjs` audits the finished assembly.

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export { V };

export function mesh(geo, mat, pos = [0, 0, 0], rot = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- boxes, plates, slabs
export function box(w, h, d, o = {}) {
  const r = Math.min(o.bevel ?? 0.035, w * 0.45, h * 0.45, d * 0.45);
  const geo = r > 0.002 ? new RoundedBoxGeometry(w, h, d, o.seg ?? 2, r) : new THREE.BoxGeometry(w, h, d);
  return mesh(geo, o.mat, o.pos, o.rot);
}

export function plate(w, h, t, o = {}) {
  return box(w, h, t, { bevel: o.bevel ?? Math.min(t * 0.42, 0.028), seg: 2, ...o });
}

// A plate that has been cut: rectangle replaced by an outline in the local XY plane, extruded
// thickness t. Outline points are [x, y] in metres; the shape is bevelled by insetting the outline.
export function cutPlate(outline, t, o = {}) {
  const inset = o.bevel ?? Math.min(t * 0.4, 0.02);
  const cx = outline.reduce((a, p) => a + p[0], 0) / outline.length;
  const cy = outline.reduce((a, p) => a + p[1], 0) / outline.length;
  const shrink = (p) => {
    const dx = p[0] - cx, dy = p[1] - cy, l = Math.hypot(dx, dy) || 1;
    return [p[0] - (dx / l) * inset, p[1] - (dy / l) * inset];
  };
  const shape = new THREE.Shape();
  outline.forEach((p, i) => (i ? shape.lineTo(p[0], p[1]) : shape.moveTo(p[0], p[1])));
  shape.closePath();
  const inner = outline.map(shrink);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: t - inset * 2, bevelEnabled: true, bevelSize: inset, bevelThickness: inset, bevelSegments: 2, curveSegments: 4 });
  geo.translate(0, 0, -(t - inset * 2) / 2);
  geo.computeVertexNormals();
  projectUV(geo, { scale: Math.max(0.55, Math.min(1.6, (outline.length && (Math.max(...outline.map((p) => p[0])) - Math.min(...outline.map((p) => p[0])))) || 1)) * 0.9 });
  const m = mesh(geo, o.mat, o.pos, o.rot);
  m.userData.cutOutline = inner;
  return m;
}

// ---------------------------------------------------------------- cylinders, lathes
// Chamfered cylinder: a lathe profile with a rolled rim top and bottom so caps never read razor-sharp.
export function cyl(rTop, rBot, h, o = {}) {
  const seg = o.seg ?? 20;
  const ch = Math.min(o.chamfer ?? Math.min(0.02, h * 0.2), Math.min(rTop, rBot) * 0.4, h * 0.4);
  const hy = h / 2;
  const pts = [
    [0, -hy], [Math.max(rBot - ch, 0.0001), -hy], [rBot, -hy + ch],
    [rTop, hy - ch], [Math.max(rTop - ch, 0.0001), hy], [0, hy],
  ].map((p) => new THREE.Vector2(p[0], p[1]));
  const geo = new THREE.LatheGeometry(pts, seg);
  return mesh(geo, o.mat, o.pos, o.rot);
}

export function lathe(points, o = {}) {
  const geo = new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(p[0], p[1])), o.seg ?? 24);
  return mesh(geo, o.mat, o.pos, o.rot);
}

export function disc(r, t, o = {}) {
  return cyl(r, r, t, { seg: o.seg ?? 28, chamfer: o.chamfer ?? Math.min(0.012, t * 0.3), ...o });
}

export function torus(r, tube, o = {}) {
  return mesh(new THREE.TorusGeometry(r, tube, o.radialSeg ?? 8, o.tubeSeg ?? 28), o.mat, o.pos, o.rot);
}

// ---------------------------------------------------------------- fasteners
let boltGeoCache = null;
export function boltGeo() {
  if (boltGeoCache) return boltGeoCache;
  const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, false);
  g.translate(0, 0.5, 0);
  // hex head + a washer skirt so it sits on the plate
  const head = new THREE.CylinderGeometry(0.5, 0.44, 0.55, 6, 1, false);
  head.translate(0, 0.72, 0);
  const washer = new THREE.CylinderGeometry(0.78, 0.78, 0.16, 12, 1, false);
  washer.translate(0, 0.06, 0);
  boltGeoCache = mergeGeos([g, head, washer]);
  flatCavity(boltGeoCache, 0.5, 0.85);
  return boltGeoCache;
}

// UVs for generated geometry. ExtrudeGeometry emits shape-space UVs (metres, not 0..1) and the loft
// builders emit none, so every texture would sample one texel and every plate would look painted
// with a single colour. These project a stable 0..1 (or world-scaled) parameterisation instead.
export function projectUV(geo, { scale = 1, mode = 'planar' } = {}) {
  const pos = geo.attributes.position;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const sx = Math.max(1e-3, bb.max.x - bb.min.x), sy = Math.max(1e-3, bb.max.y - bb.min.y);
  const arr = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (mode === 'planar') {
      arr[i * 2] = (x - bb.min.x) / sx * scale;
      arr[i * 2 + 1] = (y - bb.min.y) / sy * scale;
    } else {
      const a = Math.atan2(z, x) / (Math.PI * 2) + 0.5;
      arr[i * 2] = a * scale * 2;
      arr[i * 2 + 1] = (y - bb.min.y) / sy * scale;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(arr, 2));
  return geo;
}

function mergeGeos(geos) {
  const pos = [], nrm = [];
  for (const g of geos) {
    const ng = g.index ? g.toNonIndexed() : g;
    const p = ng.attributes.position, n = ng.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nrm.push(n.getX(i), n.getY(i), n.getZ(i));
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  return out;
}
export { mergeGeos };

// A row of bolts along a local axis. `dir` is the bolt's own +Y (surface normal).
export function boltRow(a, b, n, size, mat, o = {}) {
  const A = V(...a), B = V(...b);
  const dir = V(0, 1, 0);
  const up = S(o.normal ?? 1);
  dir.set(up[0], up[1], up[2]).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir);
  const geo = boltGeo();
  const inst = new THREE.InstancedMesh(geo, mat, n);
  const m4 = new THREE.Matrix4(), s3 = new THREE.Vector3(size, size, size);
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const p = A.clone().lerp(B, t);
    m4.compose(p, q, s3);
    inst.setMatrixAt(i, m4);
  }
  inst.castShadow = true;
  inst.receiveShadow = true;
  return inst;
}
function S(x) { return Array.isArray(x) ? x : [0, x, 0]; }

// Bolt ring around a circular flange.
export function boltRing(center, radius, n, size, mat, normal = [0, 1, 0], phase = 0) {
  const c = V(...center);
  const nrm = V(...normal).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), nrm);
  const ref = Math.abs(nrm.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
  const u = V().crossVectors(ref, nrm).normalize();
  const v = V().crossVectors(nrm, u).normalize();
  const inst = new THREE.InstancedMesh(boltGeo(), mat, n);
  const m4 = new THREE.Matrix4(), s3 = new THREE.Vector3(size, size, size);
  for (let i = 0; i < n; i++) {
    const a = phase + (i / n) * Math.PI * 2;
    const p = c.clone().add(u.clone().multiplyScalar(Math.cos(a) * radius)).add(v.clone().multiplyScalar(Math.sin(a) * radius));
    m4.compose(p, q, s3);
    inst.setMatrixAt(i, m4);
  }
  inst.castShadow = true;
  return inst;
}

// ---------------------------------------------------------------- mounts (Law 2.2)
// Bolted slew ring: the turntable every rotating assembly sits on.
export function slewRing(r, h, o = {}) {
  const g = new THREE.Group();
  g.add(disc(r, h * 0.55, { mat: o.mat, pos: [0, h * 0.28, 0], chamfer: 0.01 }));
  g.add(disc(r * 1.12, h * 0.22, { mat: o.mat, pos: [0, h * 0.72, 0], chamfer: 0.008 }));
  g.add(boltRing([0, h * 0.85, 0], r * 0.92, o.bolts ?? 10, 0.055, o.boltMat, [0, 1, 0]));
  g.add(boltRing([0, h * 0.08, 0], r * 1.0, o.bolts ?? 10, 0.045, o.boltMat, [0, 1, 0], 0.2));
  return g;
}

// U-yoke: two cheeks and a cross pin. The trunnion axis is returned so a limb can be hung on it.
export function yoke({ width, gap, cheekT, height, mat, pinMat, pos = [0, 0, 0], pinR = 0.05 }) {
  const g = new THREE.Group();
  const x = gap / 2 + cheekT / 2;
  for (const s of [-1, 1]) {
    g.add(box(cheekT, height, width, { mat, pos: [s * x, 0, 0], bevel: 0.02 }));
    g.add(boltRing([s * x, height * 0.28, 0], Math.min(width, height) * 0.3, 4, 0.04, pinMat, [Math.sign(s), 0, 0]));
  }
  const pin = cyl(pinR, pinR, gap + cheekT * 2.4, { mat: pinMat, pos: [0, height * 0.12, 0], rot: [0, 0, Math.PI / 2], seg: 14 });
  g.add(pin);
  g.add(boltRing([x + cheekT * 0.6, height * 0.12, 0], pinR * 1.5, 6, 0.03, pinMat, [1, 0, 0]));
  g.position.set(pos[0], pos[1], pos[2]);
  g.userData.pin = V(0, height * 0.12, 0);
  return g;
}

// Clevis: fork + pin for a rod end.
export function clevis({ size = 0.09, mat, pinMat, pos = [0, 0, 0], rot = [0, 0, 0] }) {
  const g = new THREE.Group();
  const s = size;
  for (const sx of [-1, 1]) g.add(box(s * 0.35, s, s * 0.9, { mat, pos: [sx * s * 0.45, s * 0.4, 0], bevel: 0.008 }));
  g.add(cyl(s * 0.22, s * 0.22, s * 1.3, { mat: pinMat, pos: [0, s * 0.45, 0], rot: [0, 0, Math.PI / 2], seg: 10, chamfer: 0.004 }));
  g.position.set(...pos);
  g.rotation.set(...rot);
  return g;
}

// Trunnion bearing block: a pillow block that carries a rotating shaft.
export function trunnion({ r = 0.11, mat, capMat, pos = [0, 0, 0], rot = [0, 0, 0], bolts = 4 }) {
  const g = new THREE.Group();
  g.add(box(r * 2.6, r * 2.4, r * 2.2, { mat, pos: [0, -r * 0.2, 0], bevel: 0.014 }));
  g.add(cyl(r, r, r * 1.4, { mat: capMat, rot: [Math.PI / 2, 0, 0], seg: 18, chamfer: 0.006 }));
  g.add(boltRing([0, -r * 1.25, 0], r * 0.95, bolts, r * 0.14, capMat, [0, -1, 0]));
  g.position.set(...pos);
  g.rotation.set(...rot);
  g.userData.axis = V(0, 0, 1);
  return g;
}

// ---------------------------------------------------------------- hydraulics (Law 2.2)
// Cylinder + polished rod that actually aim at their anchors every frame. Returns a handle whose
// update() re-aims both ends and proves the piston never separates (min overlap audited by rig).
export function actuator({ a, b, bodyR = 0.055, rodR = 0.032, bodyLen = 0.5, mat, rodMat, capMat }) {
  const g = new THREE.Group();
  const body = cyl(bodyR, bodyR, 1, { mat, seg: 14, chamfer: 0.012 });
  body.name = 'barrel';
  const rod = cyl(rodR, rodR, 1, { mat: rodMat, seg: 12, chamfer: 0.006 });
  rod.name = 'rod';
  // end caps: a clevis on the barrel end, an eye on the rod end
  const capA = cyl(bodyR * 1.18, bodyR * 1.18, bodyR * 0.7, { mat: capMat, pos: [0, 0, 0], seg: 12, chamfer: 0.008 });
  capA.name = 'capA';
  const capB = cyl(bodyR * 0.9, bodyR * 0.9, bodyR * 0.6, { mat: capMat, seg: 12, chamfer: 0.006 });
  capB.name = 'capB';
  g.add(body, rod, capA, capB);
  const handle = { group: g, a: V(...a), b: V(...b), bodyR, rodR, bodyLen, overlap: 1, update };
  function update() {
    // barrel end at a, rod end at b: the visible chrome is whatever sticks out of the barrel
    const dir = handle.b.clone().sub(handle.a);
    const len = dir.length();
    const bl = Math.min(handle.bodyLen, len * 0.62);
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize());
    body.position.copy(handle.a).add(dir.clone().multiplyScalar(bl / 2));
    body.quaternion.copy(q);
    body.scale.set(1, bl, 1);
    rod.position.copy(handle.a).add(dir.clone().multiplyScalar(len / 2));
    rod.quaternion.copy(q);
    const rodLen = Math.max(len - bl * 0.55, 0.02);
    rod.scale.set(1, rodLen, 1);
    capA.position.copy(handle.a).add(dir.clone().multiplyScalar(0.02));
    capA.quaternion.copy(q);
    capB.position.copy(handle.b).add(dir.clone().multiplyScalar(-0.02));
    capB.quaternion.copy(q);
    handle.overlap = Math.min(bl * 0.55, len * 0.5) / bodyR; // > 2 means the rod is buried well past a diameter
    handle.len = len;
  }
  update();
  return handle;
}

// ---------------------------------------------------------------- hoses, cables, springs
export function hose(points, r, mat, o = {}) {
  const pts = points.map((p) => V(...p));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', o.tension ?? 0.5);
  const segs = o.segs ?? Math.max(24, pts.length * 14);
  const geo = new THREE.TubeGeometry(curve, segs, r, o.radial ?? 7, false);
  const m = mesh(geo, mat, [0, 0, 0], [0, 0, 0]);
  if (o.ribs !== 0) {
    // hose ribs: stacked tori read as corrugated EPDM at close range
    const n = Math.floor(curve.getLength() / (o.ribStep ?? 0.085));
    const ringGeo = new THREE.TorusGeometry(r * 1.02, r * 0.14, 5, 9);
    const inst = new THREE.InstancedMesh(ringGeo, mat, n);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const p = curve.getPointAt(t), tan = curve.getTangentAt(t);
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), tan);
      m4.compose(p, q, V(1, 1, 1));
      inst.setMatrixAt(i, m4);
    }
    inst.castShadow = true;
    m.add(inst);
  }
  m.userData.curve = curve;
  return m;
}

export function spring(a, b, r, coilR, turns, mat, o = {}) {
  const A = V(...a), B = V(...b);
  const len = A.distanceTo(B);
  const pts = [];
  const N = turns * 12;
  for (let i = 0; i <= N; i++) {
    const t = i / N, ang = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(ang) * coilR, t * len, Math.sin(ang) * coilR));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const m = mesh(new THREE.TubeGeometry(curve, N, r, 5, false), mat);
  m.position.copy(A);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), B.clone().sub(A).normalize());
  return m;
}

export function chain(a, b, n, linkR, mat) {
  const A = V(...a), B = V(...b);
  const inst = new THREE.InstancedMesh(new THREE.TorusGeometry(linkR, linkR * 0.22, 5, 10), mat, n);
  const dir = B.clone().sub(A);
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dir.clone().normalize());
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const p = A.clone().add(dir.clone().multiplyScalar((i + 0.5) / n));
    const spin = new THREE.Quaternion().setFromAxisAngle(dir.clone().normalize(), (i % 2) * Math.PI / 2);
    m4.compose(p, q.clone().multiply(spin), V(1, 1, 1));
    inst.setMatrixAt(i, m4);
  }
  inst.castShadow = true;
  return inst;
}

// ---------------------------------------------------------------- trusses and grilles
// Lattice boom / limb: two rails plus zig-zag web, sized to span a→b.
export function truss(a, b, o = {}) {
  const g = new THREE.Group();
  const A = V(...a), B = V(...b);
  const len = A.distanceTo(B);
  const w = o.width ?? 0.22, d = o.depth ?? 0.18, mat = o.mat;
  const railR = o.railR ?? 0.028;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const rr = cyl(railR, railR, len, { mat, seg: 8, chamfer: 0.004 });
    rr.position.set(sx * w / 2, len / 2, sz * d / 2);
    g.add(rr);
  }
  const bays = Math.max(2, Math.round(len / (o.bay ?? 0.42)));
  for (let i = 0; i < bays; i++) {
    const y0 = (i / bays) * len, y1 = ((i + 1) / bays) * len;
    for (const [x0, x1] of [[-1, 1], [1, -1]]) {
      const dir = V(x1 * w / 2, y1 - y0, 0).normalize();
      const l = Math.hypot(w, y1 - y0);
      const bar = cyl(railR * 0.72, railR * 0.72, l, { mat, seg: 6, chamfer: 0.003 });
      bar.position.set((x0 * w) / 4 + (x1 * w) / 4, (y0 + y1) / 2, d / 2);
      bar.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
      g.add(bar);
      const bar2 = bar.clone();
      bar2.position.z = -d / 2;
      g.add(bar2);
    }
    const hoop = torus(w / 2 + d / 6, railR * 0.62, { mat, pos: [0, y0, 0], rot: [Math.PI / 2, 0, 0], tubeSeg: 16 });
    hoop.scale.set(1, d / w, 1);
    g.add(hoop);
  }
  g.position.copy(A);
  g.quaternion.setFromUnitVectors(V(0, 1, 0), B.clone().sub(A).normalize());
  return g;
}

// Louvered intake: slats in a housing, angled so they read as air-not-solid.
export function louver(w, h, d, o = {}) {
  const g = new THREE.Group();
  g.add(box(w, h, d * 0.4, { mat: o.frameMat, pos: [0, 0, -d * 0.3], bevel: 0.014 }));
  const n = o.slats ?? Math.max(3, Math.round(h / 0.075));
  const sh = (h / n) * 0.72;
  for (let i = 0; i < n; i++) {
    const y = -h / 2 + (i + 0.5) * (h / n);
    g.add(box(w * 0.94, sh, d * 0.14, { mat: o.mat, pos: [0, y, 0], rot: [o.tilt ?? 0.55, 0, 0], bevel: 0.004 }));
  }
  g.position.set(...(o.pos ?? [0, 0, 0]));
  g.rotation.set(...(o.rot ?? [0, 0, 0]));
  return g;
}

// Expanded-mesh walkway / heat shield.
export function gratePanel(w, h, o = {}) {
  const g = new THREE.Group();
  const bars = Math.max(2, Math.round(w / 0.09));
  for (let i = 0; i < bars; i++) {
    g.add(box(w / bars * 0.4, h, 0.02, { mat: o.mat, pos: [-w / 2 + (i + 0.5) * (w / bars), 0, 0], bevel: 0.004 }));
  }
  return g;
}

// ---------------------------------------------------------------- decals & stencils
export function decal(w, h, tex, o = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.decalMat(tex, o));
  m.position.set(...(o.pos ?? [0, 0, 0]));
  m.rotation.set(...(o.rot ?? [0, 0, 0]));
  m.renderOrder = 2;
  m.receiveShadow = false;
  m.castShadow = false;
  return m;
}

// A canvas cloth patch (dust cover, weather wrap) built as a subdivided plane with sag.
export function tarp(w, h, o = {}) {
  const g = new THREE.PlaneGeometry(w, h, 18, 18);
  const p = g.attributes.position;
  const seed = o.seed ?? 3;
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, Math.sin(x * 2.4 + seed) * 0.03 + Math.cos(y * 1.7) * 0.025 + (r() - 0.5) * 0.012);
  }
  g.computeVertexNormals();
  const m = mesh(g, o.mat, o.pos, o.rot);
  return m;
}

// ---------------------------------------------------------------- lofted hulls (mech torsos)
// A torso is not a stack of boxes: it is a volume with a section that changes down its length.
// `loftBody` sweeps a superellipse section through stations and `girthBand` wraps a lapped armour
// plate around that surface, so panel breaks follow the form the way a hull's strakes do.
//   stations: [{ y, hw, hd, z = 0, n = 3.2, flat = 0 }]   n is the superellipse exponent
//   (2 = ellipse, 4+ = boxy), hw/hd the half width/depth, z a forward bias, flat flattens the top.
function superPoint(t, hw, hd, n, flat) {
  const c = Math.cos(t), s = Math.sin(t);
  const e = 2 / n;
  const x = Math.sign(c) * Math.pow(Math.abs(c), e) * hw;
  let z = Math.sign(s) * Math.pow(Math.abs(s), e) * hd;
  if (flat) z = z * (1 - flat) + Math.sign(z) * hd * flat * 0.92;
  return [x, z];
}

export function loftBody(stations, o = {}) {
  const segU = o.segU ?? 40;
  const pos = [], idx = [];
  const nS = stations.length;
  for (let i = 0; i < nS; i++) {
    const st = stations[i];
    for (let j = 0; j <= segU; j++) {
      const t = (j / segU) * Math.PI * 2;
      const [x, z] = superPoint(t, st.hw, st.hd, st.n ?? 3.2, st.flat ?? 0);
      pos.push(x, st.y, z + (st.z ?? 0));
    }
  }
  for (let i = 0; i < nS - 1; i++) {
    for (let j = 0; j < segU; j++) {
      const a = i * (segU + 1) + j, b = a + 1, c = a + segU + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  // caps
  const capA = pos.length / 3;
  const s0 = stations[0], sN = stations[nS - 1];
  pos.push(0, s0.y, s0.z ?? 0); pos.push(0, sN.y, sN.z ?? 0);
  for (let j = 0; j < segU; j++) {
    idx.push(capA, j + 1, j);
    const base = (nS - 1) * (segU + 1);
    idx.push(capA + 1, base + j, base + j + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  projectUV(geo, { scale: 1.4, mode: 'cyl' });
  const m = mesh(geo, o.mat, o.pos, o.rot);
  m.userData.stations = stations;
  return m;
}

// A wrapping armour band: two rings sampled off the loft surface, offset outward, extruded into a
// plate with a lapped lower lip and a chamfer. Big panels get their own bolt lines at the flanks.
export function girthBand(stations, y0, y1, o = {}) {
  const lift = o.lift ?? 0.045;
  const thick = o.thick ?? 0.07;
  const t0 = o.gapTop ?? 0.012, t1 = o.gapBot ?? 0.03;
  const segU = o.segU ?? 40;
  const sample = (y) => {
    let a = stations[0], b = stations[stations.length - 1];
    for (let i = 0; i < stations.length - 1; i++) {
      if (y >= stations[i].y && y <= stations[i + 1].y) { a = stations[i]; b = stations[i + 1]; break; }
    }
    const u = b.y === a.y ? 0 : (y - a.y) / (b.y - a.y);
    const lerp = (p, q) => p + (q - p) * u;
    return { hw: lerp(a.hw, b.hw), hd: lerp(a.hd, b.hd), n: lerp(a.n ?? 3.2, b.n ?? 3.2), z: lerp(a.z ?? 0, b.z ?? 0), flat: lerp(a.flat ?? 0, b.flat ?? 0) };
  };
  const yTop = y1 - t0, yBot = y0 + t1;
  const stTop = sample(yTop), stBot = sample(yBot);
  const rings = [];
  for (const [st, y] of [[stBot, yBot], [stTop, yTop]]) {
    const ring = [];
    for (let j = 0; j <= segU; j++) {
      const t = (j / segU) * Math.PI * 2;
      const [x, z] = superPoint(t, st.hw + lift, st.hd + lift, st.n, st.flat);
      ring.push([x, y, z + st.z]);
    }
    rings.push(ring);
  }
  const pos = [], idx = [];
  // outer shell + inner shell + rim so the band has visible thickness
  const ringVerts = (ring, k) => ring.map(([x, y, z]) => [x * k, y, z * k]);
  const outerB = rings[0], outerT = rings[1];
  const innerB = ringVerts(rings[0], 1 - thick / Math.max(0.2, stBot.hw + lift));
  const innerT = ringVerts(rings[1], 1 - thick / Math.max(0.2, stTop.hw + lift));
  const push = (p) => { pos.push(p[0], p[1], p[2]); return pos.length / 3 - 1; };
  const oB = outerB.map(push), oT = outerT.map(push), iB = innerB.map(push), iT = innerT.map(push);
  for (let j = 0; j < segU; j++) {
    idx.push(oB[j], oT[j], oB[j + 1], oB[j + 1], oT[j], oT[j + 1]);       // outer skin
    idx.push(iB[j + 1], iT[j + 1], iB[j], iB[j], iT[j + 1], iT[j]);       // inner skin
    idx.push(oB[j], oB[j + 1], iB[j], iB[j], oB[j + 1], iB[j + 1]);       // bottom rim
    idx.push(oT[j + 1], oT[j], iT[j + 1], iT[j + 1], iT[j], oT[j]);       // top rim
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  projectUV(geo, { scale: 1.2, mode: 'cyl' });
  const m = mesh(geo, o.mat, o.pos, o.rot);
  m.userData.radiusAt = (y) => Math.max(sample(y).hw, sample(y).hd) + lift;
  return m;
}

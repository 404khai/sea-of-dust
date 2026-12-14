import * as THREE from 'three';
import { Membrane } from './membrane.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { woodSet, metalSet, sailCloth, weaveNormal, gritSet, rng } from './textures.js';
import { buildSculpt } from './sculpt.js';

const V = (a) => (a && a.isVector3 ? a.clone() : new THREE.Vector3(a[0], a[1], a[2]));
const UP = new THREE.Vector3(0, 1, 0);
// concatenate non-indexed geometries that share position/normal/uv (small turned assemblies)
const mergeSimple = (geos) => {
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const parts = geos.map((g) => g.attributes[name].array), n = parts.reduce((t, a) => t + a.length, 0), arr = new Float32Array(n);
    let o = 0; for (const a of parts) { arr.set(a, o); o += a.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, name === 'uv' ? 2 : 3));
  }
  return out;
};

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

// Bake object-space weathering into vertex colours: dust settles on up-facing surfaces,
// grime collects on down-facing ones and toward the keel. Anchored to geometry, so it never
// swims when the hull pitches and rolls.
// multiply: keep existing normals and albedo (sculpts) and layer the weathering on top.
export function weather(geometry, { dust = 0.35, grime = 0.35, dustColor = 0xd8b27a, keelY = null, topY = null, multiply = false, salt = 0.16, rust = 0.0, grit = 0.12, seed = 3 } = {}) {
  if (!multiply) geometry.computeVertexNormals();
  const prev = multiply ? geometry.attributes.color : null;
  const n = geometry.attributes.normal, p = geometry.attributes.position;
  const col = new Float32Array(p.count * 3);
  const dc = new THREE.Color(dustColor);
  if (keelY === null || topY === null) { geometry.computeBoundingBox(); keelY ??= geometry.boundingBox.min.y; topY ??= geometry.boundingBox.max.y; }
  for (let i = 0; i < p.count; i++) {
    const ny = n.getY(i);
    const up = Math.max(0, ny) ** 2 * dust;
    const low = 1 - THREE.MathUtils.clamp((p.getY(i) - keelY) / Math.max(1e-3, topY - keelY), 0, 1);
    const g = 1 - grime * (0.45 * Math.max(0, -ny) + 0.55 * low * low);
    const r0 = prev ? prev.getX(i) : 1, g0 = prev ? prev.getY(i) : 1, b0 = prev ? prev.getZ(i) : 1;
    // salt bloom and sun bleach on upward faces; rust streaks and silt under the gunwale
    const px = p.getX(i), pz = p.getZ(i);
    const n1 = Math.sin(px * 1.7 + pz * 0.9 + seed) * Math.sin(pz * 2.3 - px * 0.6) * 0.5 + 0.5;
    const bleach = salt * Math.max(0, ny) ** 1.5 * (0.5 + 0.5 * n1);
    const run = rust > 0 ? rust * Math.max(0, 1 - ny) * Math.max(0, Math.sin(px * 3.1 + pz * 1.3 + seed * 2)) ** 3 : 0;
    const gt = grit * Math.max(0, 1 - Math.abs(ny)) * n1;
    const rr = r0 + (1 - r0) * bleach * 0.7 - run * 0.25 - gt * 0.1;
    const gg2 = g0 + (1 - g0) * bleach * 0.55 - run * 0.33 - gt * 0.1;
    const bb = b0 + (1 - b0) * bleach * 0.35 - run * 0.45 - gt * 0.1;
    col[i * 3] = (rr + (dc.r - rr) * up) * g;
    col[i * 3 + 1] = (gg2 + (dc.g - gg2) * up) * g;
    col[i * 3 + 2] = (bb + (dc.b - bb) * up) * g;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geometry;
}

export function translucent(material, amount = 0.6) {
  material.userData.translucency = { value: amount };
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uTranslucency = material.userData.translucency;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTranslucency;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      for (int ti = 0; ti < NUM_DIR_LIGHTS; ti++) {
        float back = saturate(dot(-normal, directionalLights[ti].direction));
        float scatter = back * (0.55 + 0.45 * back);
        reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[ti].color * scatter * uTranslucency;
      }
      #endif
      reflectedLight.indirectDiffuse *= 1.0 + 0.35 * uTranslucency;`);
  };
  material.customProgramCacheKey = () => 'translucent-sheet';
  return material;
}

const LIVE = new Map();
// Per-run jitter on value and saturation so repeated materials do not read as the same plastic. Seeded,
// so renders stay deterministic.
const vRng = (() => { let a = 0x9e3779b9; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
function vary(hex, value = 0.22, desat = 0.12) {
  const c = new THREE.Color(hex), hsl = {};
  c.getHSL(hsl);
  const v = hsl.l * (1 - value / 2 + vRng() * value), s2 = hsl.s * (1 - vRng() * desat);
  c.setHSL(hsl.h + (vRng() - 0.5) * 0.02, Math.min(1, s2), Math.min(0.94, Math.max(0.02, v)));
  return c.getHex();
}

// ?attach=1: the ship-file line that built a part, so detachedParts() reports can name it
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), ZERO3 = new THREE.Vector3(1e-6, 1e-6, 1e-6);
const traceSrc = () => (globalThis.__TRACE_PARTS ? new Error().stack.split('\n').find((l) => l.includes('/ships/'))?.trim().replace(/^.*\/ships\//, '').replace(/\)$/, '') : undefined);

export class ShipKit {
  constructor(root, { def = null, baked = null } = {}) {
    this._later = [];
    this.root = root;
    this.def = def;
    this.baked = baked || {};
    this.membranes = [];
    this.ropes = [];
    this.dynSpars = [];
    this.obstacles = [];
    this.lights = [];
    this.textures = [];
    this.materials = [];
    this._sparGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, false);
    this._sparGeo.translate(0, 0.5, 0);
    weather(this._sparGeo, { dust: 0.2, grime: 0.1, keelY: 0, topY: 1 });
  }

  track(m) { this.materials.push(m); if (m.map) this.textures.push(m.map); return m; }

  // ---- materials (calibration floors from the skill: matte timber, satin bronze, matte canvas)
  wood(base = 0x7a4a2a, opts = {}) {
    base = opts.vary === false ? base : vary(base, 0.3, 0.12);
    const t = woodSet({ base, ...opts });
    const m = new THREE.MeshStandardMaterial({ ...t, roughness: 1, metalness: 0.02, vertexColors: true, envMapIntensity: 0.55, normalScale: new THREE.Vector2(0.9, 0.9) });
    m.userData.planks = opts.planks ?? 8;
    return this.track(m);
  }
  metal(base = 0x55504a, opts = {}) {
    base = opts.vary === false ? base : vary(base, 0.26, 0.18);
    const t = metalSet({ base, plates: !!opts.plates, ...opts, rough: opts.roughness ?? 0.55 });
    return this.track(new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, color: opts.plates ? 0xffffff : base, roughness: 1, metalness: opts.metalness ?? 0.7, vertexColors: true, envMapIntensity: 0.9, normalScale: new THREE.Vector2(0.7, 0.7) }));
  }
  brass(color = 0xb58a4a) {
    color = vary(color, 0.2, 0.12); const g = gritSet(); return this.track(new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.9, normalMap: g.normalMap, normalScale: new THREE.Vector2(0.25, 0.25), envMapIntensity: 1.0 })); }
  matte(color, roughness = 0.85, extra = {}) {
    color = vary(color, 0.24, 0.2); const g = gritSet(); return this.track(new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.02, normalMap: g.normalMap, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 0.7, ...extra })); }
  glow(color, intensity = 2.2) { return this.track(new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: intensity, roughness: 0.3 })); }
  glass(color = 0x3a6a9a) { return this.track(new THREE.MeshPhysicalMaterial({ color, roughness: 0.05, metalness: 0.0, transmission: 0, transparent: true, opacity: 0.55, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.6 })); }
  cordage(color = 0x3b2a1a) { this._cord ??= this.matte(color, 0.92); return this._cord; }
  // Sail canvas: double-sided, alpha-cut, with thin-sheet translucency. Light arriving on the far
  // face is transmitted through the weave and tinted by the cloth colour, so backlit sails glow and
  // battens/patches/stencils (darker texels) read as shadows inside the sail.
  cloth(opts = {}) {
    const map = sailCloth(opts);
    const m = new THREE.MeshPhysicalMaterial({ map, normalMap: weaveNormal(), normalScale: new THREE.Vector2(0.85, 0.85), side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, alphaTest: 0.5, roughness: 0.92, metalness: 0, envMapIntensity: 0.6, sheen: 0.28, sheenRoughness: 0.9, sheenColor: new THREE.Color(opts.sheen ?? 0xbfae92) });
    translucent(m, opts.translucency ?? 0.45);
    return this.track(m);
  }

  add(obj, parent = this.root) {
    // ?attach=1 records the ship-file line that built each mesh so detachedParts() can name it
    const src = traceSrc();
    parent.add(obj); obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (src && !o.userData.src) o.userData.src = src; } });
    this._rec?.push(obj);
    return obj;
  }
  // Meshes added while fn runs (one placed fitting: a crate with its bands, a porthole with its rim).
  record(fn) { const outer = this._rec; this._rec = []; try { fn(); return this._rec; } finally { outer?.push(...this._rec); this._rec = outer; } }
  // Rope ends made fast to a point: if the point is in the air (up to 0.8 m off), carry it on to the
  // nearest surface along the rope, or straight down, so the rope and its block are belayed to something.
  _belay(r) {
    if (r.free) return;
    const fixed = (e) => Array.isArray(e) || e?.isVector3;
    for (const key of ['a', 'b']) {
      const e = r[key]; if (!fixed(e)) continue;
      const P = V(e), other = this._anchor(r[key === 'a' ? 'b' : 'a'], new THREE.Vector3());
      const along = P.clone().sub(other).normalize();
      const dirs = [along, new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)];
      const hits = dirs.map((d) => [d, this.surfaceHit(P, d, { max: 0.8, back: 0, double: true })]).filter(([, h]) => h);
      if (!hits.length || hits.some(([, h]) => h.d <= 0.1)) continue;
      const [d, h] = hits.find(([dd]) => dd === along) || hits.find(([dd]) => dd.y < 0) || hits.sort((x, y) => x[1].d - y[1].d)[0];
      r[key] = P.addScaledVector(d, h.d + 0.03).toArray();
      r.rest = this._anchor(r.a, new THREE.Vector3()).distanceTo(this._anchor(r.b, new THREE.Vector3())) * r.slack;
    }
  }
  // Foot of a spar/mast: extended along b->a onto the surface it stands on when that lies within `max`.
  footOn(a, b, r, mat, max = 1) {
    const A = V(a), D = A.clone().sub(V(b)).normalize();
    this.later(() => { const h = this.surfaceHit(A, D, { max, back: 0 }); if (h && h.d > 0.004) this._sparRaw(A.clone().addScaledVector(D, h.d + 0.05), A, r, r, mat, 8); });
    return A;
  }
  // Placement that depends on parts built later in the ship file (a lantern before its hull) runs
  // after def.build, in order, from settle().
  later(fn) { if (this._later) this._later.push(fn); else fn(); }
  settle() {
    const q = this._later || []; this._later = null; for (const fn of q) fn();
    this._grid = null;
  }
  // Point on the static surface along `dir` from p (p itself when nothing lies within `max`).
  onSurface(p, dir, max = 1) { const h = this.surfaceHit(p, dir, { max }); return h ? h.point.clone() : V(p); }
  // Nearest static surface along `dir` from a world point (ignores `skip`, membranes, instanced and
  // free parts): { d, point } or null within `max`.
  surfaceHit(origin, dir, { max = 1, back = 0.3, skip = [], double = false } = {}) {
    // ray march through a lazily built triangle grid of the static parts (root-local space): placement
    // queries run hundreds of times per ship, so brute-force raycasts over 100k-tri sculpts are too slow
    const G = this._surfGrid();
    const D = V(dir).normalize(), O = V(origin).addScaledVector(D, -back), L = max + back, sk = new Set(skip);
    const ray = new THREE.Ray(O, D), seen = new Set(), hitP = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    let best = null, bestT = Infinity;
    const steps = Math.ceil(L / (G.cell * 0.5));
    for (let i = 0; i <= steps; i++) {
      const t0 = (L * i) / steps; if (t0 > bestT + G.cell) break;
      _v.copy(O).addScaledVector(D, t0);
      const l = G.cells.get(G.key(_v)); if (!l) continue;
      for (let n = 0; n < l.length; n += 2) {
        const rec = l[n], t = l[n + 1], id = rec.id * 1e7 + t;
        if (seen.has(id)) continue; seen.add(id);
        if (!rec.alive || sk.has(rec.mesh) || !rec.mesh.visible || rec.mesh.userData.free) continue;
        const v = rec.verts, ia = rec.tris[t] * 3, ib = rec.tris[t + 1] * 3, ic = rec.tris[t + 2] * 3;
        a.set(v[ia], v[ia + 1], v[ia + 2]); b.set(v[ib], v[ib + 1], v[ib + 2]); c.set(v[ic], v[ic + 1], v[ic + 2]);
        const cull = !double && rec.mesh.material.side === THREE.FrontSide;
        if (!ray.intersectTriangle(a, b, c, cull, hitP)) continue;
        const d = hitP.distanceTo(O);
        if (d <= L && d < bestT) { bestT = d; best = { d: d - back, point: hitP.clone(), object: rec.mesh }; }
      }
    }
    return best;
  }
  // root-local triangle grid over static meshes; new meshes are indexed on the next query and moved
  // ones (seated fittings) are re-indexed, their old entries retired
  _surfGrid() {
    const G = (this._grid ??= { cell: 0.5, cells: new Map(), recs: new Map(), n: 0, key: (p) => (Math.floor(p.x / 0.5) + 2048) * 16777216 + (Math.floor(p.y / 0.5) + 2048) * 4096 + (Math.floor(p.z / 0.5) + 2048) });
    this.root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert(), M = new THREE.Matrix4(), p = new THREE.Vector3();
    this.root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.userData.membrane || !o.geometry?.attributes?.position) return;
      M.multiplyMatrices(inv, o.matrixWorld);
      const old = G.recs.get(o);
      if (old && old.alive && old.m.equals(M)) return;
      if (old) old.alive = false;
      const pos = o.geometry.attributes.position, verts = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i).applyMatrix4(M); verts[i * 3] = p.x; verts[i * 3 + 1] = p.y; verts[i * 3 + 2] = p.z; }
      const tris = o.geometry.index ? o.geometry.index.array : Uint32Array.from({ length: pos.count }, (_, i) => i);
      const rec = { id: G.n++, mesh: o, verts, tris, m: M.clone(), alive: true }; G.recs.set(o, rec);
      const pad = G.cell * 0.3, C = (x) => Math.floor(x / G.cell);
      for (let t = 0; t + 2 < tris.length; t += 3) {
        const ia = tris[t] * 3, ib = tris[t + 1] * 3, ic = tris[t + 2] * 3;
        const x0 = C(Math.min(verts[ia], verts[ib], verts[ic]) - pad), x1 = C(Math.max(verts[ia], verts[ib], verts[ic]) + pad);
        const y0 = C(Math.min(verts[ia + 1], verts[ib + 1], verts[ic + 1]) - pad), y1 = C(Math.max(verts[ia + 1], verts[ib + 1], verts[ic + 1]) + pad);
        const z0 = C(Math.min(verts[ia + 2], verts[ib + 2], verts[ic + 2]) - pad), z1 = C(Math.max(verts[ia + 2], verts[ib + 2], verts[ic + 2]) + pad);
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
          const k = (x + 2048) * 16777216 + (y + 2048) * 4096 + (z + 2048); let l = G.cells.get(k); if (!l) G.cells.set(k, (l = [])); l.push(rec, t);
        }
      }
    });
    return G;
  }
  // Seat placed parts on whatever lies along `dir` (deck below a crate, hull behind a porthole):
  // closes any gap up to `max` (or backs a part out that was buried up to 25 cm) and sinks `embed` in, so nothing floats or hides. Parts already touching or
  // with nothing within reach stay put. The detached-part gate (engine/attach.js) checks the result.
  seat(parts, dir = [0, -1, 0], opts = {}) {
    parts.forEach((p) => p.traverse((o) => o.isMesh && (this._seated ??= new Set()).add(o)));
    this.later(() => this._seat(parts, dir, opts));
  }
  _seat(parts, dir, { max = 0.8, embed = 0.015 } = {}) {
    const D = V(dir).normalize(), meshes = []; parts.forEach((p) => p.traverse((o) => o.isMesh && meshes.push(o)));
    if (!meshes.length) return 0;
    this.root.updateMatrixWorld(true);
    const pts = [], p = new THREE.Vector3();
    for (const m of meshes) { const pos = m.geometry.attributes.position, st = Math.max(1, Math.floor(pos.count / 400)); for (let i = 0; i < pos.count; i += st) pts.push(this.root.worldToLocal(p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)).clone()); }
    const far = Math.max(...pts.map((q) => q.dot(D)));
    const low = pts.filter((q) => q.dot(D) > far - 0.15), st = Math.max(1, Math.floor(low.length / 24));
    const skipAll = [...meshes, ...(this._seated || [])]; // seat on structure, never on other loose fittings
    const cast = (back) => { const ds = []; for (let i = 0; i < low.length; i += st) { const h = this.surfaceHit(low[i], D, { max, back, skip: skipAll, double: true }); if (h) ds.push(h.d); } return ds; };
    // clear of the surface: drop by the nearest hit; buried (every ray starts inside): back out by the shallowest
    let gap = 0;
    const near = cast(0.02);
    if (near.length && Math.min(...near) > 0.004) gap = Math.min(...near);
    else { const deep = cast(0.3); if (deep.length === Math.ceil(low.length / st) && Math.max(...deep) < -0.004 && Math.max(...deep) > -0.25) gap = Math.max(...deep); }
    if (!gap) return 0;
    const Dw = D.clone().transformDirection(this.root.matrixWorld);
    for (const o of parts) { const w = o.getWorldPosition(new THREE.Vector3()).addScaledVector(Dw, gap + embed); o.position.copy(o.parent.worldToLocal(w)); }
    return gap;
  }

  mesh(geometry, material, { pos, rot, scale, parent } = {}) {
    if (material.vertexColors && !geometry.attributes.color) weather(geometry, { dust: 0.25, grime: 0.2 });
    const m = new THREE.Mesh(geometry, material);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    if (scale !== undefined) Array.isArray(scale) ? m.scale.set(scale[0], scale[1], scale[2]) : m.scale.setScalar(scale);
    return this.add(m, parent);
  }

  // ---- lofted hull. stations sorted stern(-z) -> bow(+z): {z, hw, top, bot, vee=1, wall=1, tumble}
  // Plank construction (open hulls): `strakes` planks per side, each its own lapped (clinker) band
  // whose lower edge stands `lap` proud of the plank below, so every seam casts a shadow line; each
  // plank maps onto its own row of the wood texture (own colour, staggered butt joints) and gets a
  // per-plank tint; `crown` rounds each plank so it carries its own light-to-shadow gradient. `sheer` (number or [stern, bow]) lifts the gunwale toward the ends; `tumble`
  // pulls the topsides inward above the widest point (tumblehome).
  hull({ stations, segs = 80, ring = 32, mat, deckMat = null, deckDrop = 0.12, plank = 5, weatherOpts = {}, obstacle = true, closeTop = false, offset = [0, 0, 0], rail = null, railHeight = 0.9, keel = null, wales = [], rivets = null, position = null, rot = null, scale = null, pivot = null, strakes = 0, lap = 0.05, crown = 0.04, tumble = 0, sheer = 0, tint = 0.14, seed = 1, seams = 0, seamDepth = 0.05 }) {
    // rot/scale act about `pivot` (default: the first station's centre, i.e. a jaw hinge), then `position` translates
    const pv = V(pivot || [0, (stations[0].top + stations[0].bot) / 2, stations[0].z]);
    const X = new THREE.Matrix4().makeTranslation(pv.x, pv.y, pv.z)
      .multiply(new THREE.Matrix4().compose(V(position || [0, 0, 0]), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]))), V(scale || [1, 1, 1])))
      .multiply(new THREE.Matrix4().makeTranslation(-pv.x, -pv.y, -pv.z));
    const hasX = !!(position || rot || scale);
    const keys = ['z', 'hw', 'top', 'bot', 'vee', 'wall', 'x', 'tumble'];
    const S = stations.map((s) => ({ vee: 1, wall: 1, x: 0, tumble, ...s }));
    const [shS, shB] = Array.isArray(sheer) ? sheer : [sheer, sheer];
    const sample = (t) => {
      const f = t * (S.length - 1);
      const i = Math.min(Math.floor(f), S.length - 2), u = f - i;
      const g = (k) => catmull(S[Math.max(i - 1, 0)][k], S[i][k], S[i + 1][k], S[Math.min(i + 2, S.length - 1)][k], u);
      const o = {}; for (const k of keys) o[k] = g(k); o.hw = Math.max(o.hw, 0.02);
      if (!closeTop && (shS || shB)) o.top += t < 0.5 ? shS * (1 - 2 * t) ** 2 : shB * (2 * t - 1) ** 2;
      return o;
    };
    const span = closeTop ? 2 * Math.PI : Math.PI;
    const sec = (q, phi, out = [0, 0, 0]) => {
      const c = Math.cos(phi), sn = Math.sin(phi);
      let x = q.hw * Math.sign(c) * Math.abs(c) ** q.vee;
      if (!closeTop && q.tumble) x *= 1 - q.tumble * (1 - Math.abs(sn)) ** 3;
      const mid = closeTop ? (q.top + q.bot) / 2 : q.top;
      const depth = closeTop ? (q.top - q.bot) / 2 : q.top - q.bot;
      const y = closeTop ? mid - depth * Math.sign(sn) * Math.abs(sn) ** q.wall : q.top - depth * Math.abs(sn) ** q.wall;
      out[0] = q.x + x + offset[0]; out[1] = y + offset[1]; out[2] = q.z + offset[2];
      return out;
    };
    const rows = [];
    for (let a = 0; a <= segs; a++) rows.push(sample(a / segs));
    const pos = [], uv = [], idx = [], tints = [];
    const pa = [0, 0, 0], pb = [0, 0, 0];
    // one band of the shell: columns at section angles `phis`, pushed out along the in-section normal by `offs`
    const band = (phis, offs, vOf, uOff, tc) => {
      const base = pos.length / 3, w = phis.length;
      for (let a = 0; a <= segs; a++) {
        const s = rows[a];
        for (let r = 0; r < w; r++) {
          const p = sec(s, phis[r]);
          if (offs[r]) {
            sec(s, phis[r] - 0.01, pa); sec(s, phis[r] + 0.01, pb);
            let nx = pb[1] - pa[1], ny = -(pb[0] - pa[0]);
            const cx = s.x + offset[0], cy = (s.top + s.bot) / 2 + offset[1];
            if (nx * (p[0] - cx) + ny * (p[1] - cy) < 0) { nx = -nx; ny = -ny; }
            const l = Math.hypot(nx, ny) || 1;
            p[0] += (nx / l) * offs[r]; p[1] += (ny / l) * offs[r];
          }
          let shade = 1;
          if (seams > 0) {
            const fz = (s.z - seams * 0.5) / seams, dz = Math.abs(fz - Math.round(fz)) * seams;
            if (dz < seamDepth * 2.2) {
              sec(s, phis[r] - 0.01, pa); sec(s, phis[r] + 0.01, pb);
              let nx = pb[1] - pa[1], ny = -(pb[0] - pa[0]);
              const cx = s.x + offset[0], cy = (s.top + s.bot) / 2 + offset[1];
              if (nx * (p[0] - cx) + ny * (p[1] - cy) < 0) { nx = -nx; ny = -ny; }
              const l = Math.hypot(nx, ny) || 1, k = 1 - dz / (seamDepth * 2.2);
              p[0] -= (nx / l) * seamDepth * k; p[1] -= (ny / l) * seamDepth * k;
              shade = 1 - 0.55 * k;
            }
          }
          pos.push(p[0], p[1], p[2]);
          uv.push(s.z / (strakes > 0 && !closeTop ? plank * 3 : plank) + uOff, vOf(s, r));
          tints.push(tc[0] * shade, tc[1] * shade, tc[2] * shade);
        }
      }
      for (let a = 0; a < segs; a++) for (let r = 0; r < w - 1; r++) {
        const p = base + a * w + r, q = p + w;
        idx.push(p, p + 1, q, p + 1, q + 1, q);
      }
    };
    const R = rng(seed * 7919 + 13);
    if (strakes > 0 && !closeTop) {
      const P = mat.userData.planks ?? 8, rs = Math.max(4, Math.round(ring / (2 * strakes)));
      for (const side of [1, -1]) for (let k = 0; k < strakes; k++) {
        const g0 = k / strakes, g1 = (k + 1) / strakes;
        const phiOf = (g) => (side > 0 ? (Math.PI / 2) * g : Math.PI - (Math.PI / 2) * g);
        const phis = [], offs = [], fr = [];
        for (let i = 0; i <= rs; i++) {
          const g = side > 0 ? g0 + ((g1 - g0) * i) / rs : g1 - ((g1 - g0) * i) / rs;
          const f = (g - g0) / (g1 - g0);
          phis.push(phiOf(g)); offs.push(lap * f + crown * Math.sin(Math.PI * f) + 1e-6); fr.push(f);
        }
        const row = (k * 5 + (side > 0 ? 0 : 3)) % P;
        const j = (R() - 0.5) * 2 * tint, h = (R() - 0.5) * tint * 0.5;
        const tc = [1 + j + h, 1 + j, 1 + j - h];
        const ph0 = R() * 9, flip = R() < 0.35;
        band(phis, offs, (s, r) => (flip ? (row + 0.06 + 0.88 * fr[r]) / P : 1 - (row + 0.06 + 0.88 * fr[r]) / P), ph0, tc);
        if (k < strakes - 1) { const ph = phiOf(g1); band(side > 0 ? [ph, ph + 1e-4] : [ph - 1e-4, ph], side > 0 ? [lap, 0] : [0, lap], () => 1 - (row + 0.96) / P, 0, [0.55, 0.52, 0.5]); }
      }
    } else {
      const phis = [], offs = [];
      for (let r = 0; r <= ring; r++) { phis.push((span * r) / ring); offs.push(0); }
      band(phis, offs, (s, r) => (r / ring) * ((s.top - s.bot + s.hw * 2) / plank) * 1.2, R() * 9, [1, 1, 1]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    if (hasX) g.applyMatrix4(X);
    weather(g, weatherOpts);
    const col = g.attributes.color.array;
    for (let i = 0; i < col.length; i++) col[i] *= tints[i];
    const shell = this.mesh(g, mat);
    shell.material.side = THREE.DoubleSide;
    if (deckMat && !closeTop) {
      const dp = [], du = [], di = [];
      rows.forEach((s, a) => {
        const y = s.top - deckDrop, hw = (sec(s, 0)[0] - offset[0] - s.x) * 0.98;
        dp.push(s.x - hw + offset[0], y + offset[1], s.z + offset[2], s.x + hw + offset[0], y + offset[1], s.z + offset[2]);
        const ph = (rows.length * 7) % 13;
        du.push(s.z / (plank * 4) + ph, 0, s.z / (plank * 4) + ph, (hw * 2) / (plank * 2));
        if (a < segs) { const p = a * 2; di.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
      });
      const dg = new THREE.BufferGeometry();
      dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3));
      dg.setAttribute('uv', new THREE.Float32BufferAttribute(du, 2));
      dg.setIndex(di);
      if (hasX) dg.applyMatrix4(X);
      weather(dg, { dust: 0.5, grime: 0.1 });
      this.mesh(dg, deckMat).material.side = THREE.DoubleSide;
    }
    if (obstacle) {
      g.computeBoundingBox();
      const b = g.boundingBox;
      const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
      this.obstacles.push({ center: c, radii: sz.multiplyScalar(0.5) });
    }
    // surface sampler: t along the hull (0 stern .. 1 bow), s around the section
    // (0 starboard gunwale, 0.5 keel, 1 port gunwale; for closeTop 0..1 is the full loop)
    const raw = (t, sr) => { const v = new THREE.Vector3(...sec(sample(THREE.MathUtils.clamp(t, 0, 1)), span * sr)); return hasX ? v.applyMatrix4(X) : v; };
    const H0 = (t) => { const q = sample(THREE.MathUtils.clamp(t, 0, 1)); const v = new THREE.Vector3(q.x + offset[0], (q.top + q.bot) / 2 + offset[1], q.z + offset[2]); return hasX ? v.applyMatrix4(X) : v; };
    const normalAt = (t, sr) => {
      const e = 0.004, p = raw(t, sr);
      const a = raw(t + e, sr).sub(raw(t - e, sr)), b = raw(t, Math.min(1, sr + e)).sub(raw(t, Math.max(0, sr - e)));
      const n = b.cross(a).normalize();
      if (n.dot(p.clone().sub(H0(t))) < 0) n.negate();
      return n;
    };
    const lift = strakes > 0 && !closeTop ? lap : 0;
    const at = lift ? (t, sr) => raw(t, sr).addScaledVector(normalAt(t, sr), lift) : raw;
    const H = { shell, rows, sample, at, normalAt, closeTop };
    if (rail) this.railOn(H, rail, railHeight);
    if (keel) this.tube(Array.from({ length: 24 }, (_, i) => at(0.02 + (0.96 * i) / 23, 0.5)), 0.16, keel, { segs: 64 });
    for (const w of wales) this.both((sd) => this.strakeOn(H, sd > 0 ? w.s : 1 - w.s, w.r ?? 0.08, w.mat, w));
    if (rivets) for (const sr of rivets.s) this.both((sd) => this.rivetsOn(H, sd > 0 ? sr : 1 - sr, rivets.spacing ?? 0.6, rivets.r ?? 0.05, rivets.mat, rivets));
    return H;
  }

  // a moulding that follows the hull surface at section fraction s
  strakeOn(H, s, r, mat, { t0 = 0.03, t1 = 0.97, n = 40, lift = 0.5 } = {}) {
    const pts = [];
    for (let i = 0; i <= n; i++) { const t = t0 + ((t1 - t0) * i) / n; pts.push(H.at(t, s).addScaledVector(H.normalAt(t, s), r * lift)); }
    return this.tube(pts, r, mat, { segs: n * 2, radial: 6 });
  }

  // Overlapping armour plates / scales that conform to a hull or loft: a band from section s0 to s1
  // and t0 to t1, cut into `cols` plates along the hull and `rows` around it. Each plate is a thick
  // curved shell lifted `lift` at its aft edge so it laps the next one, with optional rivets.
  platesOn(H, { t0 = 0.1, t1 = 0.9, s0 = 0.1, s1 = 0.3, cols = 10, rows = 1, gap = 0.06, lift = 0.12, thick = 0.08, stand = 0.04, mat, rivetMat = null, both = true, seed = 4 }) {
    const pos = [], idx = [], uv = [], R = rng(seed), studP = [], studN = [];
    const sides = both && !H.closeTop ? [1, -1] : [1];
    for (const sd of sides) for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const ta = t0 + ((t1 - t0) * c) / cols, tb = t0 + ((t1 - t0) * (c + 1)) / cols + gap * 0.4 * (t1 - t0) / cols;
      let sa = s0 + ((s1 - s0) * r) / rows, sb = s0 + ((s1 - s0) * (r + 1)) / rows;
      if (sd < 0) [sa, sb] = [1 - sb, 1 - sa];
      const jit = (R() - 0.5) * 0.02, base = pos.length / 3, nu = 5, nw = 3;
      for (const layer of [0, 1]) for (let i = 0; i <= nu; i++) for (let j = 0; j <= nw; j++) {
        const t = ta + ((tb - ta) * i) / nu, sr = sa + ((sb - sa) * j) / nw;
        const ins = Math.min(i, nu - i, j, nw - j) === 0 ? 0.6 : 1;
        const off = stand + lift * (1 - i / nu) + (layer ? thick * ins : 0) + jit;
        const p = H.at(t, sr).addScaledVector(H.normalAt(t, sr), off);
        pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nw);
      }
      const L = (nu + 1) * (nw + 1), id = (layer, i, j) => base + layer * L + i * (nw + 1) + j;
      for (let i = 0; i < nu; i++) for (let j = 0; j < nw; j++) {
        idx.push(id(1, i, j), id(1, i + 1, j), id(1, i + 1, j + 1), id(1, i, j), id(1, i + 1, j + 1), id(1, i, j + 1));
        idx.push(id(0, i, j), id(0, i + 1, j + 1), id(0, i + 1, j), id(0, i, j), id(0, i, j + 1), id(0, i + 1, j + 1));
      }
      const rim = (a0, a1, b0, b1) => idx.push(a0, b0, b1, a0, b1, a1);
      for (let i = 0; i < nu; i++) { rim(id(0, i, 0), id(0, i + 1, 0), id(1, i, 0), id(1, i + 1, 0)); rim(id(1, i, nw), id(1, i + 1, nw), id(0, i, nw), id(0, i + 1, nw)); }
      for (let j = 0; j < nw; j++) { rim(id(1, 0, j), id(1, 0, j + 1), id(0, 0, j), id(0, 0, j + 1)); rim(id(0, nu, j), id(0, nu, j + 1), id(1, nu, j), id(1, nu, j + 1)); }
      if (rivetMat) for (const [ti, si] of [[0.15, 0.2], [0.15, 0.8], [0.85, 0.2], [0.85, 0.8]]) {
        const t = ta + (tb - ta) * ti, sr = sa + (sb - sa) * si, n = H.normalAt(t, sr);
        studP.push(H.at(t, sr).addScaledVector(n, stand + lift * (1 - ti) + thick)); studN.push(n);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = this.mesh(weather(g, { dust: 0.3, grime: 0.3 }), mat);
    if (rivetMat && studP.length) {
      // set each rivet on the faceted plate itself (the analytic offset can sit a few cm proud of the chords)
      m.updateMatrixWorld(true); const side = m.material.side; m.material.side = THREE.DoubleSide;
      const rc = new THREE.Raycaster();
      studP.forEach((p, i) => { const n = V(studN[i]); rc.set(m.localToWorld(p.clone().addScaledVector(n, 0.3)), n.clone().negate()); rc.far = 0.6; const h = rc.intersectObject(m, false)[0]; if (h) studP[i] = m.worldToLocal(h.point.clone()).addScaledVector(n, -0.01); });
      m.material.side = side;
      this.studs(studP, studN, 0.07, rivetMat);
    }
    return m;
  }

  // instanced rivet heads along a hull line
  rivetsOn(H, s, spacing, r, mat, { t0 = 0.05, t1 = 0.95 } = {}) {
    const L = H.at(t1, s).distanceTo(H.at(t0, s));
    const n = Math.max(2, Math.floor(L / spacing));
    this._rivetGeo ??= new THREE.SphereGeometry(1, 6, 4);
    const im = new THREE.InstancedMesh(this._rivetGeo, mat, n);
    const m4 = new THREE.Matrix4(), sc = new THREE.Vector3(), q = new THREE.Quaternion();
    const R = rng(n * 17 + 3);
    // rivets sit on the built shell (lapped strakes stand proud of the analytic surface), not on H.at
    const rc = new THREE.Raycaster(), shell = H.shell, side = shell?.material.side;
    if (shell) { shell.updateMatrixWorld(true); shell.material.side = THREE.DoubleSide; }
    for (let i = 0; i < n; i++) {
      const t = t0 + ((t1 - t0) * i) / (n - 1);
      const nn = H.normalAt(t, s);
      q.setFromUnitVectors(UP, nn);
      const k = 0.7 + R() * 0.6;
      sc.set(r * k, r * k * (0.5 + R() * 0.6), r * k);
      let at = H.at(t, s);
      if (shell) { rc.set(shell.localToWorld(at.clone().addScaledVector(nn, 0.4)), nn.clone().negate()); rc.far = 0.8; const h = rc.intersectObject(shell, false)[0]; if (h) at = shell.worldToLocal(h.point.clone()); }
      m4.compose(at, q, sc);
      im.setMatrixAt(i, m4);
    }
    if (shell) shell.material.side = side;
    im.castShadow = false;
    im.userData.src = traceSrc(); this.root.add(im);
    return im;
  }

  // gunwale cap + stanchions + top rail on both sides
  railOn(H, mat, height = 0.9, { t0 = 0.04, t1 = 0.96, spacing = 1.1 } = {}) {
    if (H.closeTop) return;
    this.both((sd) => {
      const s = sd > 0 ? 0 : 1;
      const pts = [], tops = [];
      for (let i = 0; i <= 40; i++) { const t = t0 + ((t1 - t0) * i) / 40; const p = H.at(t, s); pts.push(p); tops.push(p.clone().setY(p.y + height)); }
      this.tube(pts, 0.11, mat, { segs: 80, radial: 6 });
      if (height <= 0) return;
      this.tube(tops, 0.06, mat, { segs: 80, radial: 6 });
      const len = pts[0].distanceTo(pts[40]);
      const n = Math.max(2, Math.floor(len / spacing));
      this._postGeo ??= new THREE.CylinderGeometry(0.05, 0.06, 1, 6).translate(0, 0.5, 0);
      if (mat.vertexColors && !this._postGeo.attributes.color) weather(this._postGeo, { dust: 0.2, grime: 0.1, keelY: 0, topY: 1 });
      const im = new THREE.InstancedMesh(this._postGeo, mat, n);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, height, 1);
      for (let i = 0; i < n; i++) { const t = t0 + ((t1 - t0) * i) / (n - 1); m4.compose(H.at(t, s), q, sc); im.setMatrixAt(i, m4); }
      im.castShadow = true;
      im.userData.src = traceSrc(); this.root.add(im);
    });
  }

  // rope ladder (shroud + ratlines) from a masthead down to a chainplate pair
  ratlines(top, a, b, rungs = 10, color = 0x3a2a1a) {
    const T = V(top), A = V(a), B = V(b);
    this.rope(T, A, { color }); this.rope(T, B, { color });
    for (let i = 1; i < rungs; i++) { const f = i / rungs; this.rope(T.clone().lerp(A, f), T.clone().lerp(B, f), { color, slack: 1.0, segs: 2 }).free = true; } // rungs hang on the shrouds
  }

  // closed organic form (heads, jaws, beaks, pods, domes): a lofted hull with closeTop
  loft(opts) { return this.hull({ closeTop: true, obstacle: false, ...opts }); }

  // ---- rigid parts
  spar(a, b, r0 = 0.15, r1 = r0, mat, segs = 8) { return this._sparRaw(this.footOn(a, b, r0, mat, 0.6), b, r0, r1, mat, segs); }
  _sparRaw(a, b, r0, r1, mat, segs) {
    const A = V(a), B = V(b);
    const d = B.clone().sub(A), L = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, L, segs, 1);
    g.translate(0, L / 2, 0);
    const m = this.mesh(g, mat);
    m.position.copy(A);
    m.quaternion.setFromUnitVectors(UP, d.normalize());
    return m;
  }
  // smooth tube through points (brass strakes, rails, tusks, bowsprits)
  tube(points, r, mat, { segs = 48, radial = 8, closed = false } = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map(V), closed);
    return this.mesh(new THREE.TubeGeometry(curve, segs, r, radial, closed), mat);
  }
  // mirror helper: run fn for starboard (+1) and port (-1)
  both(fn) { fn(1); fn(-1); }
  box(size, pos, mat, rot, bevel = 0.08) { const r = Math.min(size[0], size[1], size[2]) * bevel; return this.mesh(r > 0.01 ? new RoundedBoxGeometry(size[0], size[1], size[2], 2, r) : new THREE.BoxGeometry(size[0], size[1], size[2]), mat, { pos, rot }); }
  sphere(r, pos, mat, scale, seg = 18) { return this.mesh(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), mat, { pos, scale }); }
  cone(r, h, base, dir, mat, seg = 8) {
    const g = new THREE.ConeGeometry(r, h, seg); g.translate(0, h / 2, 0);
    const m = this.mesh(g, mat); m.position.copy(V(base)); m.quaternion.setFromUnitVectors(UP, V(dir).normalize()); return m;
  }
  // flat extruded panel: points2D in a plane spanned by xAxis/yAxis at origin
  panel(points, depth, mat, { origin = [0, 0, 0], xAxis = [0, 0, 1], yAxis = [0, 1, 0], bevel = true, weatherOpts = { dust: 0.3, grime: 0.25 } } = {}) {
    const shape = new THREE.Shape(points.map((p) => new THREE.Vector2(p[0], p[1])));
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel, bevelSize: depth * 0.35, bevelThickness: depth * 0.35, bevelSegments: 1, steps: 1 });
    g.translate(0, 0, -depth / 2);
    const X = V(xAxis).normalize(), Y = V(yAxis).normalize(), Z = X.clone().cross(Y).normalize();
    g.applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(V(origin)));
    if (weatherOpts) weather(g, weatherOpts);
    return this.mesh(g, mat);
  }
  porthole(pos, normal, r, color, opts = {}) {
    let disc; this.seat(this.record(() => (disc = this._porthole(pos, normal, r, color, opts))), V(normal).negate(), { max: 0.6 });
    return disc;
  }
  _porthole(pos, normal, r, color, { rim = null, light = false, glass = false, glow = 2.2 } = {}) {
    const n = V(normal).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    const disc = this.mesh(new THREE.CircleGeometry(r, 36), this._glowMat(color, glow));
    disc.position.copy(V(pos)).addScaledVector(n, 0.03); disc.quaternion.copy(q); disc.castShadow = false;
    if (rim) { const t = this.mesh(new THREE.TorusGeometry(r * 1.05, r * 0.18, 10, 36), rim); t.position.copy(disc.position); t.quaternion.copy(q); }
    if (glass) {
      // a glazed pane: dark backing, a physical pane with a little transmission, a bright highlight
      const backing = this.mesh(new THREE.CircleGeometry(r * 0.98, 32), this.matte(0x0a0d10, 0.5));
      backing.position.copy(V(pos)).addScaledVector(n, 0.012); backing.quaternion.copy(q); backing.castShadow = false;
      // one shared pane material: transmission would allocate a render target per material and leak
      this._paneMat ??= this.track(new THREE.MeshPhysicalMaterial({ color: 0x2a3a44, roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0.62, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.6 }));
      const pane = this._paneMat;
      const g = this.mesh(new THREE.CircleGeometry(r * 0.86, 32), pane);
      g.position.copy(V(pos)).addScaledVector(n, 0.05); g.quaternion.copy(q); g.castShadow = false;
      // a faint, small catch-light (a full-strength glowing pill read as a toy glint at hero scale)
      const hl = this.mesh(new THREE.PlaneGeometry(r * 0.34, r * 0.1), this._glowMat(0x8e9aa2, 0.3));
      hl.position.copy(V(pos)).addScaledVector(n, 0.058).addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(q), r * 0.34); hl.quaternion.copy(q); hl.castShadow = false;
    }
    if (light && this.lights.length < 4) {
      const L = new THREE.PointLight(color, 6, r * 14, 2);
      L.position.copy(V(pos)).addScaledVector(n, r * 2.5);
      this.root.add(L); this.lights.push(L);
    }
    return disc;
  }
  _glowMat(color, intensity = 2.2) {
    this._glows ??= new Map();
    const key = `${color}:${intensity}`;
    if (!this._glows.has(key)) this._glows.set(key, this.glow(color, intensity));
    return this._glows.get(key);
  }
  // instanced bolt heads at surface points (from hull samplers or sculpt probes), domed along normals
  studs(points, normals, r, mat, { jitter = 0.3 } = {}) {
    this._studGeo ??= new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const im = new THREE.InstancedMesh(this._studGeo, mat, points.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), tilt = new THREE.Quaternion();
    const R = rng(points.length * 31 + 7);
    points.forEach((p, i) => {
      q.setFromUnitVectors(UP, V(normals[i]).normalize());
      tilt.setFromEuler(new THREE.Euler((R() - 0.5) * jitter, (R() - 0.5) * jitter * 6.28, (R() - 0.5) * jitter));
      q.multiply(tilt);
      const k = 0.72 + R() * 0.62;
      sc.set(r * k, r * k * (0.55 + R() * 0.5), r * k);
      m4.compose(V(p), q, sc); im.setMatrixAt(i, m4);
    });
    im.castShadow = false; im.receiveShadow = true;
    im.userData.src = traceSrc(); this.root.add(im);
    return im;
  }
  // Fangs: curved tapered teeth (a quadratic arc, a root bulge, a sharp tip), each with a gum
  // collar at the base and a size/length/roll variation. Use instead of cone teeth wherever the
  // mouth is seen in close-up.
  fangs(points, dirs, { len = 1.2, r = 0.24, bend = 0.35, spread = 0.35, mat, gumMat = null, seed = 5, curved = true } = {}) {
    const R = rng(seed * 977 + 13), rings = 7, radial = 8;
    const geos = [];
    points.forEach((p0, i) => {
      const P = V(p0), D = V(dirs[i] ?? dirs[0]).normalize();
      const L = len * (0.7 + R() * 0.6), rad = r * (0.78 + R() * 0.5);
      const side = new THREE.Vector3().crossVectors(D, UP).normalize();
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
      const bendDir = side.clone().applyAxisAngle(D, (R() - 0.5) * spread * 4).normalize();
      const pos = [], idx = [], uvs = [];
      for (let a = 0; a <= rings; a++) {
        const f = a / rings, taper = Math.pow(1 - f, 0.85) * (1 + 0.35 * Math.sin(Math.PI * Math.min(1, f * 3)));
        const c = P.clone().addScaledVector(D, L * f).addScaledVector(bendDir, curved ? bend * L * f * f : 0);
        const rr = Math.max(0.004, rad * taper);
        for (let b = 0; b < radial; b++) {
          const ang = (b / radial) * Math.PI * 2, off = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, D));
          const q2 = c.clone().addScaledVector(off, rr).addScaledVector(bendDir, curved ? bend * L * f * f * 0.5 : 0);
          pos.push(q2.x, q2.y, q2.z); uvs.push(b / radial, f);
        }
      }
      for (let a = 0; a < rings; a++) for (let b = 0; b < radial; b++) {
        const p = a * radial + b, q = a * radial + ((b + 1) % radial), r2 = p + radial, s2 = q + radial;
        idx.push(p, r2, q, q, r2, s2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      geos.push(g);
      if (gumMat) {
        const gum = this.mesh(new THREE.TorusGeometry(rad * 1.15, rad * 0.42, 6, 12), gumMat);
        gum.position.copy(P); gum.quaternion.setFromUnitVectors(UP, D);
      }
    });
    // merge into one draw call
    let total = 0, itotal = 0;
    for (const g of geos) { total += g.attributes.position.count; itotal += g.index.count; }
    const P2 = new Float32Array(total * 3), N2 = new Float32Array(total * 3), I2 = new Uint32Array(itotal);
    let vo = 0, io = 0;
    for (const g of geos) {
      P2.set(g.attributes.position.array, vo * 3); N2.set(g.attributes.normal.array, vo * 3);
      const gi = g.index.array;
      for (let i = 0; i < gi.length; i++) I2[io + i] = gi[i] + vo;
      vo += g.attributes.position.count; io += gi.length;
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(P2, 3));
    mg.setAttribute('normal', new THREE.BufferAttribute(N2, 3));
    mg.setIndex(new THREE.BufferAttribute(I2, 1));
    return this.mesh(mg, mat);
  }

  // Wet eyeball: a glossy sphere with a clearcoat, an iris disc and a dark pupil, set into a socket
  // rim so the eye reads as an organ rather than a glowing lamp.
  // Organic eye for a living (or carved-living) head: a wet near-black globe, a domed iris built as
  // concentric vertex-coloured rings (pupil, fibrous iris with radial streaks, dark limbal ring),
  // clearcoat for the wet highlight, upper and lower lids as shell caps in the skin material, and at
  // most a faint rim glow. Use instead of eyeball() wherever a glowing ring would read as a toy light.
  // lidMat: false drops the lids for an eye seated in a sculpted socket/bezel (the rim acts as the lid).
  organicEye(pos, normal, r, { iris = 0x7a5418, pupil = 0x050302, lidMat = null, glow = 0, slit = 0, lidUp = 74, lidDown = 62, seed = 3, sink = 0 } = {}) {
    const n = V(normal).normalize(), P = V(pos).addScaledVector(n, r * (0.35 - sink));
    const up = new THREE.Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize();
    const globe = this.track(new THREE.MeshPhysicalMaterial({ color: 0x0c0806, roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.8, emissive: iris, emissiveIntensity: 0.04 * glow }));
    this.mesh(new THREE.SphereGeometry(r, 28, 20), globe, { pos: P.toArray() });
    // iris dome
    const g = new THREE.RingGeometry(0.0001, r * 0.8, 64, 10), gp = g.attributes.position, col = new Float32Array(gp.count * 3);
    const ic = new THREE.Color(iris), pc = new THREE.Color(pupil), R = rng(seed * 97 + 5), streak = Array.from({ length: 64 }, () => 0.75 + R() * 0.45);
    for (let i = 0; i < gp.count; i++) {
      const x = gp.getX(i), y = gp.getY(i), d = Math.hypot(x, y) / (r * 0.8), a = Math.atan2(y, x);
      gp.setZ(i, Math.sqrt(Math.max(0, (r * 1.025) ** 2 - (d * r * 0.8) ** 2)));
      const pr = slit > 0 ? Math.hypot(x / (r * 0.8 * slit), y / (r * 0.8)) : d / 0.36;
      const k = streak[Math.floor(((a + Math.PI) / (2 * Math.PI)) * 64) % 64] * (0.55 + 0.6 * d) * (d > 0.86 ? 0.35 : 1);
      const c = pr < 1 ? pc : ic.clone().multiplyScalar(k);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const irisMat = this.track(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6, emissive: iris, emissiveIntensity: 0.12 * glow }));
    const disc = this.mesh(g, irisMat, { pos: P.toArray() }); disc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    // lids: shell caps hooded over the top and lifted under the bottom
    const lm = lidMat === false ? null : lidMat ?? this.matte(0x6a4630, 0.62);
    if (lm) for (const [ax, deg] of [[up, lidUp], [up.clone().negate(), lidDown]]) {
      const cap = this.mesh(new THREE.SphereGeometry(r * 1.12, 28, 10, 0, Math.PI * 2, 0, (deg * Math.PI) / 180), lm, { pos: P.toArray() });
      cap.quaternion.setFromUnitVectors(UP, ax); cap.material.side = THREE.DoubleSide;
      const t = this.mesh(new THREE.TorusGeometry(r * 1.12 * Math.sin((deg * Math.PI) / 180), r * 0.13, 8, 36), lm, { pos: P.clone().addScaledVector(ax, r * 1.12 * Math.cos((deg * Math.PI) / 180)).toArray() });
      t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ax);
    }
    return P;
  }
  eyeball(pos, normal, r, iris = 0x6af2e0, { rim = null, glow = 0 } = {}) {
    const n = V(normal).normalize(), P = V(pos).addScaledVector(n, r * 0.55);
    const mat = this.track(new THREE.MeshPhysicalMaterial({ color: 0x101e22, roughness: 0.07, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.4, emissive: iris, emissiveIntensity: 0.35 }));
    this.mesh(new THREE.SphereGeometry(r, 26, 18), mat, { pos: P.toArray() });
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    const irisMat = this.track(new THREE.MeshPhysicalMaterial({ color: iris, roughness: 0.1, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, emissive: iris, emissiveIntensity: 1.1 + glow * 0.5 }));
    const disc = this.mesh(new THREE.CircleGeometry(r * 0.78, 32), irisMat, { pos: P.clone().addScaledVector(n, r * 0.9).toArray() });
    disc.quaternion.copy(q);
    const pupil = this.mesh(new THREE.CircleGeometry(r * 0.3, 24), this.matte(0x05070a, 0.25), { pos: P.clone().addScaledVector(n, r * 0.95).toArray() });
    pupil.quaternion.copy(q); pupil.castShadow = false;
    if (rim) { const t = this.mesh(new THREE.TorusGeometry(r * 1.06, r * 0.22, 10, 28), rim); t.position.copy(P).addScaledVector(n, r * 0.5); t.quaternion.copy(q); }
    return P;
  }

  // Tapered curved strand: a smooth tube whose radius falls from r0 to ~0 along a quadratic arc. For
  // whiskers, tendrils, antennae and hanging lines that must not read as a bent cylinder.
  // gradient: [root, mid, tip] vertex colours along the length (teeth: warm ivory root, pale body,
  // cool translucent-looking tip); colorStain darkens the last few % at the root on top of it
  tendril(points, r0, r1, mat, { segs = 26, radial = 8, taper = 1.6, colorStain = null, gradient = null } = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map(V));
    const pos = [], idx = [], uv = [];
    const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, p = curve.getPoint(t);
      curve.getTangent(t, T);
      N.crossVectors(T, up).normalize(); if (N.lengthSq() < 1e-6) N.set(1, 0, 0);
      B.crossVectors(T, N).normalize();
      const r = r1 + (r0 - r1) * Math.pow(1 - t, taper);
      for (let j = 0; j < radial; j++) {
        const a = (j / radial) * Math.PI * 2, c = Math.cos(a) * r, s2 = Math.sin(a) * r;
        pos.push(p.x + N.x * c + B.x * s2, p.y + N.y * c + B.y * s2, p.z + N.z * c + B.z * s2);
        uv.push(j / radial, t);
      }
    }
    for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
      const a = i * radial + j, b = i * radial + ((j + 1) % radial), c2 = a + radial, d = b + radial;
      idx.push(a, c2, b, b, c2, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    if (colorStain || gradient) {
      // darken toward the root: enamel staining where a fang meets the gum
      const n2 = g.attributes.position.count, col = new Float32Array(n2 * 3), c3 = new THREE.Color(colorStain ?? 0xffffff);
      const G = gradient ? gradient.map((c) => new THREE.Color(c)) : null, base = new THREE.Color();
      const uv2 = g.attributes.uv;
      for (let i = 0; i < n2; i++) {
        const t = uv2.getY(i), k = colorStain ? Math.pow(1 - t, 3) * 0.85 : 0;
        if (G) { if (t < 0.5) base.copy(G[0]).lerp(G[1], t * 2); else base.copy(G[1]).lerp(G[2], Math.pow((t - 0.5) * 2, 1.4)); } else base.setRGB(1, 1, 1);
        col[i * 3] = base.r * (1 + (c3.r - 1) * k); col[i * 3 + 1] = base.g * (1 + (c3.g - 1) * k); col[i * 3 + 2] = base.b * (1 + (c3.b - 1) * k);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    return this.mesh(g, mat);
  }

  // Vane-and-quill feather: a tapered rachis (tendril) with two vanes that taper to a point, sweep
  // their barbs toward the tip, droop slightly from the shaft, carry fine barb striping in vertex
  // colour and a couple of splits in the vane edge. Use for crests and tassels instead of flat fins.
  feather(points, { width = 0.5, mat, quillMat = null, seed = 1, droop = 0.18, splits = 2, segs = 24, across = 6, taper = 0 } = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map(V)), R = rng(seed * 131 + 7);
    const cuts = Array.from({ length: splits }, () => ({ t: 0.3 + R() * 0.55, side: R() < 0.5 ? -1 : 1, w: 0.025 + R() * 0.03 }));
    const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const pos = [], col = [], idx = [], cols = across * 2 + 1;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs; curve.getPoint(t, P); curve.getTangent(t, T);
      N.crossVectors(T, up); if (N.lengthSq() < 1e-6) N.set(1, 0, 0); N.normalize();
      B.crossVectors(N, T).normalize();
      // taper > 0: lanceolate vane, widest a fifth of the way up and drawn out to a fine tip
      const w0 = taper > 0 ? width * (t < 0.2 ? Math.pow(Math.sin((Math.PI / 2) * (0.1 + 0.9 * t / 0.2)), 0.7) : Math.pow((1 - t) / 0.8, taper))
        : width * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.95)), 0.75) * (t < 0.06 ? t / 0.06 : 1);
      for (let j = -across; j <= across; j++) {
        const f = j / across, side = Math.sign(f) || 1;
        let w = w0;
        for (const c of cuts) if (c.side === side && Math.abs(t - c.t) < c.w && Math.abs(f) > 0.35) w *= 0.45 + Math.abs(t - c.t) / c.w * 0.55;
        const a = Math.abs(f) * w;
        pos.push(P.x + N.x * f * w - B.x * a * droop + T.x * a * 0.45, P.y + N.y * f * w - B.y * a * droop + T.y * a * 0.45, P.z + N.z * f * w - B.z * a * droop + T.z * a * 0.45);
        const stripe = Math.sin((t * 46 - Math.abs(f) * 5) * Math.PI) > 0.55 ? 0.82 : 1, edge = 1 - Math.abs(f) * 0.22, tipC = 1 - Math.max(0, t - 0.75) * 0.6;
        const v = stripe * edge * tipC; col.push(v, v, v);
      }
    }
    for (let i = 0; i < segs; i++) for (let j = 0; j < cols - 1; j++) { const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const m = this.mesh(g, mat);
    if (quillMat) this.tendril(points, width * 0.09, width * 0.015, quillMat, { segs: 16, radial: 6, taper: 1.0 });
    return m;
  }

  // row of cone teeth hanging from points along a jaw line
  teeth(points, dir, length, radius, mat) {
    points.forEach((p, i) => this.cone(radius * (0.8 + 0.4 * ((i * 7) % 3) / 2), length * (0.75 + 0.5 * ((i * 5) % 4) / 3), p, dir, mat, 6));
  }

  // ---- architectural parts (no bare boxes or cylinders on a finished ship)
  // Lathe: revolve a [radius, y] profile around +Y, then orient along a→b. Barrels, stacks,
  // finials, lantern cages, mast caps, cannon, propeller hubs.
  lathe(profile, a, b, mat, segs = 20) {
    const A = V(a), B = V(b), L = A.distanceTo(B);
    const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y * L)), segs);
    const m = this.mesh(g, mat);
    m.position.copy(A);
    m.quaternion.setFromUnitVectors(UP, B.clone().sub(A).normalize());
    return m;
  }
  barrel(pos, r = 0.45, h = 1.1, mat, hoop) {
    this.seat(this.record(() => this._barrel(pos, r, h, mat, hoop)));
  }
  _barrel(pos, r, h, mat, hoop) {
    this.lathe([[0, 0], [r * 0.86, 0.0], [r, 0.25], [r * 1.04, 0.5], [r, 0.75], [r * 0.86, 1], [0, 1]], pos, [pos[0], pos[1] + h, pos[2]], mat, 16);
    if (hoop) for (const f of [0.12, 0.88]) this.mesh(new THREE.TorusGeometry(r * 0.93, 0.03, 4, 16), hoop, { pos: [pos[0], pos[1] + h * f, pos[2]], rot: [Math.PI / 2, 0, 0] });
  }
  // Mast: tapered spar with iron hoops, a cap and an optional fighting top.
  mast(a, b, r0, r1, mat, { hoops = 4, hoopMat = null, cap = null, top = null } = {}) {
    const A = this.footOn(a, b, r0, mat), B = V(b);
    this._sparRaw(A, B, r0, r1, mat, 12);
    const d = B.clone().sub(A);
    const q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
    if (hoopMat) for (let i = 1; i <= hoops; i++) {
      const f = i / (hoops + 1), r = r0 + (r1 - r0) * f;
      const t = this.mesh(new THREE.TorusGeometry(r * 1.06, Math.max(0.03, r * 0.12), 5, 14), hoopMat);
      t.position.copy(A).addScaledVector(d, f); t.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)));
    }
    if (cap) this.lathe([[0, 0], [r1 * 1.5, 0], [r1 * 1.6, 0.3], [r1 * 0.8, 0.7], [0, 1]], B, B.clone().addScaledVector(d.clone().normalize(), r1 * 3), cap === true ? mat : cap, 12);
    if (top) {
      const at = A.clone().addScaledVector(d, top.at ?? 0.78);
      this.lathe([[0, 0], [top.r, 0], [top.r * 1.05, top.h * 0.15], [top.r * 1.1, top.h], [top.r * 0.95, top.h], [top.r * 0.9, top.h * 0.2], [0, top.h * 0.2]], at, at.clone().add(new THREE.Vector3(0, 1, 0)), top.mat ?? mat, 18);
    }
  }
  // Cabin / deckhouse / stern castle: a side-elevation profile [[z, y], ...] (closed, any curve)
  // extruded across the beam with real bevels, plank UVs, a roof slab with overhang and trim.
  cabin({ profile, width, x = 0, mat, roofMat = null, trim = null, bevel = 0.12, uvScale = 0.25, roof = null }) {
    const shape = new THREE.Shape(profile.map(([z, y]) => new THREE.Vector2(z, y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 12, steps: 1 });
    g.translate(0, 0, -(width - bevel * 2) / 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uvScale, uv.getY(i) * uvScale);
    g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)).setPosition(x, 0, 0));
    const m = this.mesh(weather(g, { dust: 0.4, grime: 0.3 }), mat);
    if (roof) {
      const [z0, z1, y, over = 0.35, th = 0.22] = roof;
      this.box([width + over * 2, th, z1 - z0 + over * 2], [x, y + th / 2, (z0 + z1) / 2], roofMat ?? mat, [0, 0, 0], 0.3);
      if (trim) this.both((sd) => this.tube([[x + sd * (width / 2 + over), y, z0 - over], [x + sd * (width / 2 + over), y, z1 + over]], 0.06, trim, { segs: 4, radial: 5 }));
    }
    return m;
  }
  // ---- deck clutter: what makes a deck read as a working ship rather than a shell
  // Banded cargo crate: bevelled body, iron corner straps, a lid with a raised lip.
  crate(pos, size, mat, bandMat = null, rot = [0, 0, 0]) { if (typeof rot === 'number') rot = [0, rot, 0]; this.seat(this.record(() => this._crate(pos, size, mat, bandMat, rot))); }
  _crate(pos, size, mat, bandMat, rot) {
    const [w, h, d] = size;
    const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.06);
    weather(g, { dust: 0.6, grime: 0.35, salt: 0.1 });
    if (mat.vertexColors) this.mesh(g, mat, { pos, rot }); else this.mesh(g, mat, { pos, rot });
    this.box([w * 1.02, h * 0.12, d * 1.02], [pos[0], pos[1] + h * 0.5, pos[2]], bandMat ?? mat, rot, 0.2);
    if (bandMat) {
      const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const p = new THREE.Vector3(sx * w * 0.46, 0, sz * d * 0.46).applyMatrix4(m).add(V(pos));
        this.box([w * 0.07, h * 1.02, d * 0.07], p.toArray(), bandMat, rot, 0.3);
      }
    }
  }
  // Coiled hawser: a stack of tori with a vertical tail.
  coil(pos, r = 0.55, mat = null, turns = 4) { this.seat(this.record(() => this._coil(pos, r, mat, turns))); }
  _coil(pos, r, mat, turns) {
    const m = mat ?? this.cordage();
    for (let i = 0; i < turns; i++) {
      const rr = r * (1 - i * 0.07), y = pos[1] + r * 0.12 + i * r * 0.24;
      this.mesh(new THREE.TorusGeometry(rr, r * 0.14, 6, 20), m, { pos: [pos[0] + (i % 2) * r * 0.05, y, pos[2]], rot: [Math.PI / 2, 0, i * 0.7] });
    }
    this.tube([[pos[0] + r * 0.9, pos[1] + 0.1, pos[2]], [pos[0] + r * 1.15, pos[1] + 0.05, pos[2] + r * 0.5], [pos[0] + r * 0.6, pos[1] + 0.02, pos[2] + r * 1.1]], r * 0.07, m, { segs: 12, radial: 5 });
  }
  // Deck gun / harpoon mount: a banded carriage, a swivel yoke, a tapered barrel with muzzle rings.
  cannon(pos, dir, mat, brassMat = null, scale = 1) { this.seat(this.record(() => this._cannon(pos, dir, mat, brassMat, scale))); }
  _cannon(pos, dir, mat, brassMat, scale) {
    const D = V(dir).normalize(), P = V(pos);
    this.box([0.9 * scale, 0.42 * scale, 1.25 * scale], P.toArray(), mat, [0, 0, 0], 0.18);
    for (const o of [-0.32, 0.32]) this.mesh(new THREE.TorusGeometry(0.4 * scale, 0.06 * scale, 5, 14), brassMat ?? mat, { pos: [P.x, P.y + 0.2 * scale, P.z + o * scale], rot: [0, 0, Math.PI / 2] });
    this.mesh(new THREE.CylinderGeometry(0.13 * scale, 0.13 * scale, 0.34 * scale, 12), brassMat ?? mat, { pos: [P.x, P.y + 0.36 * scale, P.z] });
    const a = P.clone().add(new THREE.Vector3(0, 0.42 * scale, 0)), b = a.clone().addScaledVector(D, 1.5 * scale);
    this.lathe([[0.24, 0], [0.24, 0.1], [0.2, 0.16], [0.19, 0.62], [0.22, 0.68], [0.22, 0.76], [0.17, 0.8], [0.14, 1]], a, b, mat, 14);
    if (brassMat) this.mesh(new THREE.TorusGeometry(0.2 * scale, 0.03 * scale, 5, 14), brassMat, { pos: b.toArray() }).quaternion.setFromUnitVectors(UP, D);
  }

  // Fin / blade / oar / vane: a solid lofted airfoil (NACA-style thickness, camber) from `root` to
  // `tip`. chord: [root, tip] or fn(v); dir: chord direction at the root (toward the trailing edge);
  // sweep: leading-edge shift along the chord at the tip (fraction of span); bend: [x,y,z] offset of
  // the span line at mid-span (scimitar curve); twist: radians root -> tip; tipRound rounds the last
  // fraction of span to a point. Never use a flat extruded slab for anything that cuts the air.
  fin({ root, tip, dir, chord = [2, 0.6], thick = 0.12, camber = 0.03, sweep = 0, bend = [0, 0, 0], twist = 0, tipRound = 0.3, nu = 18, nv = 20, mat, uvScale = 0.5 }) {
    const A = V(root), span = V(tip).sub(A), L = span.length(), e1 = span.clone().normalize();
    const c0 = V(dir).addScaledVector(e1, -V(dir).dot(e1)).normalize(), n0 = e1.clone().cross(c0).normalize(), K = V(bend);
    const chordAt = typeof chord === 'function' ? chord : (v) => chord[0] + (chord[1] - chord[0]) * v;
    const pos = [], uv = [], idx = [], c = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3();
    for (let j = 0; j <= nv; j++) {
      const v = j / nv, tr = v > 1 - tipRound ? Math.sqrt(Math.max(0, 1 - ((v - (1 - tipRound)) / tipRound) ** 2)) : 1;
      const ch = Math.max(0.02, chordAt(v) * tr), lead = sweep * L * v ** 1.5 + (chordAt(v) - ch) * 0.5;
      const tw = twist * v; c.copy(c0).multiplyScalar(Math.cos(tw)).addScaledVector(n0, Math.sin(tw)); n.copy(e1).cross(c).normalize();
      const sp = A.clone().addScaledVector(span, v).addScaledVector(K, 4 * v * (1 - v));
      for (let i = 0; i <= nu; i++) {
        const u = i / nu, x = (1 + Math.cos(2 * Math.PI * u)) / 2, side = u < 0.5 ? 1 : -1;
        const yt = 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4) * ch;
        p.copy(sp).addScaledVector(c, lead + x * ch).addScaledVector(n, camber * ch * 4 * x * (1 - x) + side * yt);
        pos.push(p.x, p.y, p.z); uv.push(x * ch * uvScale, v * L * uvScale);
      }
    }
    const w = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = a + w; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    if (mat.vertexColors) weather(g, { dust: 0.3, grime: 0.2 });
    const m = this.mesh(g, mat);
    m.material.side = THREE.DoubleSide;
    return m;
  }
  // Framed window pane on a flat face: glowing glass, mullion cross, frame.
  pane(pos, normal, w, h, glowColor, frameMat, opts = {}) { this.seat(this.record(() => this._pane(pos, normal, w, h, glowColor, frameMat, opts)), V(normal).negate(), { max: 0.6 }); }
  _pane(pos, normal, w, h, glowColor, frameMat, { mullions = true } = {}) {
    const n = V(normal).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    const p = V(pos);
    const glass = this.mesh(new THREE.PlaneGeometry(w, h), this._glowMat(glowColor)); glass.position.copy(p).addScaledVector(n, 0.02); glass.quaternion.copy(q); glass.castShadow = false;
    const fr = new THREE.Shape([new THREE.Vector2(-w / 2 - 0.08, -h / 2 - 0.08), new THREE.Vector2(w / 2 + 0.08, -h / 2 - 0.08), new THREE.Vector2(w / 2 + 0.08, h / 2 + 0.08), new THREE.Vector2(-w / 2 - 0.08, h / 2 + 0.08)]);
    fr.holes.push(new THREE.Path([new THREE.Vector2(-w / 2, -h / 2), new THREE.Vector2(-w / 2, h / 2), new THREE.Vector2(w / 2, h / 2), new THREE.Vector2(w / 2, -h / 2)]));
    const fm = this.mesh(new THREE.ExtrudeGeometry(fr, { depth: 0.06, bevelEnabled: false }), frameMat); fm.position.copy(p); fm.quaternion.copy(q);
    if (mullions) {
      const c1 = this.mesh(new THREE.BoxGeometry(0.05, h, 0.05), frameMat); c1.position.copy(p).addScaledVector(n, 0.04); c1.quaternion.copy(q);
      const c2 = this.mesh(new THREE.BoxGeometry(w, 0.05, 0.05), frameMat); c2.position.copy(p).addScaledVector(n, 0.04); c2.quaternion.copy(q);
    }
  }
  // Transverse strap around a hull/loft at station t from section s0 to s1 (brass bands, frames).
  bandOn(H, t, r, mat, s0 = 0, s1 = 1, n = 24) {
    const pts = [];
    for (let i = 0; i <= n; i++) { const sr = s0 + ((s1 - s0) * i) / n; pts.push(H.at(t, sr).addScaledVector(H.normalAt(t, sr), r * 0.5)); }
    return this.tube(pts, r, mat, { segs: n * 2, radial: 5 });
  }
  // Hanging lantern: lathe cage + glowing core + hook.
  lantern(pos, mat, color = 0xffc85a, s = 1, hook = true, glow = 2.2) {
    const P = V(pos), up = (y) => P.clone().add(new THREE.Vector3(0, y * s, 0));
    const own = this.record(() => {
    this.lathe([[0, 0], [0.17, 0], [0.21, 0.3], [0.19, 0.8], [0.12, 1]].map(([r, y]) => [r * s, y]), up(0.1), up(0.62), this._glowMat(color, glow), 20);
    this.lathe([[0, 0], [0.22, 0], [0.24, 0.3], [0.1, 0.8], [0.03, 1]].map(([r, y]) => [r * s, y]), up(0.6), up(0.85), mat, 24);
    this.lathe([[0, 0], [0.22, 0], [0.2, 0.6], [0, 1]].map(([r, y]) => [r * s, y]), up(0.12), up(0), mat, 10);
    });
    // hook: a hanger up to whatever is overhead, else a bracket arm in toward the centreline, else it stands
    if (hook) this.later(() => {
      const top = up(0.84), inward = new THREE.Vector3(-P.x, 0, -P.z).normalize();
      const h = this.surfaceHit(top, [0, 1, 0], { max: 1.5, back: 0, skip: own }) || (inward.lengthSq() > 0 && this.surfaceHit(top, inward, { max: 2, back: 0, skip: own }));
      if (h && h.d > 0.01) this._sparRaw(top, h.point.clone().addScaledVector(h.point.clone().sub(top).normalize(), 0.04), 0.035 * s, 0.03 * s, mat, 6);
      else if (!h) this._seat(own, [0, -1, 0], { max: 0.8 }); // nothing to hang from: stand it on what is below
    });
  }

  // ---- sculpted parts (engine/sculpt.js). def.sculpts[name] is a self-contained factory
  // () => ({ sdf, bounds, cell }); geometry comes from the in-repo bake when its hash matches,
  // otherwise it is meshed live once per page (slow; run scripts/bake.mjs). Albedo, cavity
  // occlusion and gradient normals are baked in, so pair it with sculptMat (white, vertex colours).
  sculpt(name, mat, { pos, rot, scale, weatherOpts = { dust: 0.3, grime: 0.2 } } = {}) {
    const factory = this.def?.sculpts?.[name];
    if (!factory) throw new Error(`no sculpt '${name}' on ${this.def?.id}`);
    let m = this.baked[name];
    if (!m) { const key = `${this.def.id}.${name}`; if (!LIVE.has(key)) LIVE.set(key, buildSculpt(factory)); m = LIVE.get(key); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3, m.normal instanceof Int8Array));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(m.color), 3));
    g.setIndex(new THREE.BufferAttribute(m.index, 1));
    if (weatherOpts) weather(g, { ...weatherOpts, multiply: true });
    return this.mesh(g, mat, { pos, rot, scale });
  }
  sculptMat(roughness = 0.6, metalness = 0.1, extra = {}) {
    return this.track(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness, metalness, envMapIntensity: 0.8, ...extra }));
  }
  // tooth enamel: vertex-coloured (pair with tendril/fangs gradients), a wet clearcoat, a faint warm
  // sheen, and a little back-scatter so a backlit fang glows at its thin tip instead of reading as
  // flat white plastic
  enamelMat({ roughness = 0.3, clearcoat = 0.6, clearcoatRoughness = 0.18, translucency = 0.35 } = {}) {
    const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness, metalness: 0, clearcoat, clearcoatRoughness, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xfff0d8), envMapIntensity: 1.0 });
    return this.track(translucent(m, translucency));
  }
  // keratin (beaks, horns, claws): vertex-coloured sculpt with a thin, slightly rough clearcoat so it
  // takes a soft sheen instead of reading as unglazed clay; growth ridges come from the sculpt itself
  hornMat({ roughness = 0.42, clearcoat = 0.45, clearcoatRoughness = 0.32 } = {}) {
    const g = gritSet();
    return this.track(new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness, metalness: 0, clearcoat, clearcoatRoughness, normalMap: g.normalMap, normalScale: new THREE.Vector2(0.18, 0.18), envMapIntensity: 0.9 }));
  }

  // ---- dynamic surfaces
  membrane(opts) {
    const mat = opts.material ?? this.cloth(opts.cloth ?? { mask: opts.mask });
    const m = new Membrane({ ...opts, material: mat });
    this.root.add(m.mesh);
    m.mesh.userData.src = traceSrc(); m.mesh.userData.membrane = true;
    this.membranes.push(m);
    return m;
  }
  // spars that ride on membrane particles: { i } = column of constant u, { j } = row of constant v
  sparsOn(m, lines, mat, r0 = 0.12, r1 = r0 * 0.5) {
    const set = { m, lines: [], mat, segs: 0 };
    for (const L of lines) {
      const ids = [];
      if (L.i !== undefined) for (let j = L.from ?? 0; j <= (L.to ?? m.nv); j++) ids.push(m.idx(L.i, j));
      else for (let i = L.from ?? 0; i <= (L.to ?? m.nu); i++) ids.push(m.idx(i, L.j));
      set.lines.push({ ids, r0: L.r0 ?? r0, r1: L.r1 ?? r1 });
      set.segs += ids.length - 1;
    }
    set.mesh = new THREE.InstancedMesh(this._sparGeo, mat, set.segs);
    set.mesh.castShadow = true;
    set.mesh.frustumCulled = false;
    set.mesh.userData.src = traceSrc(); this.root.add(set.mesh);
    this.dynSpars.push(set);
    return set;
  }
  // rope between two anchors; an anchor is a local point [x,y,z] or { m, i, j } on a membrane
  // block: 'auto' puts a rigging block at both ends of a running line (exactly one end on a
  // membrane: sheets, halyards, clew lines); true forces both ends, false none
  rope(a, b, { color = 0x2a1d12, slack = 1.015, segs = 8, radius = 0.045, strands = 3, block = 'auto' } = {}) {
    const r = { a, b, segs, slack, rest: 0, strands, radius, src: traceSrc() };
    const onM = (e) => !Array.isArray(e) && !e.isVector3;
    if (block === true || (block === 'auto' && onM(a) !== onM(b))) { this._blockCount = (this._blockCount ?? 0) + 2; r.blocks = true; }
    const pa = this._anchor(a, new THREE.Vector3()), pb = this._anchor(b, new THREE.Vector3());
    r.rest = pa.distanceTo(pb) * slack;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(segs * strands * 2 * 3), 3));
    r.line = new THREE.LineSegments(g, this._ropeMat(color));
    r.line.frustumCulled = false;
    this.root.add(r.line);
    this.ropes.push(r);
    this.later(() => this._belay(r));
    return r;
  }
  _ropeMat(color) { this._ropeMats ??= new Map(); if (!this._ropeMats.has(color)) this._ropeMats.set(color, this.track(new THREE.LineBasicMaterial({ color }))); return this._ropeMats.get(color); }
  _anchor(a, out) { return Array.isArray(a) ? out.set(a[0], a[1], a[2]) : a.isVector3 ? out.copy(a) : a.m.point(a.i, a.j, out); }

  // pennant streamer pinned at `at`, flying along `dir`
  pennant(at, dir, len, { width = len * 0.18, color = 0x2a3c6a, stripe = 0xf0ead8, nu = 10, staff = 0x2a2018 } = {}) {
    const A = V(at), D = V(dir).normalize();
    // a flag staff down to whatever the pennant flies from, so it never hangs in the air
    if (staff) this.later(() => {
      const h = this.surfaceHit(A, [0, -1, 0], { max: 6, back: 0 });
      if (h && h.d > 0.03) { this._staffMat ??= this.matte(staff, 0.6); this._sparRaw(h.point.clone().add(new THREE.Vector3(0, -0.05, 0)), A.clone().add(new THREE.Vector3(0, width * 0.6, 0)), 0.05, 0.035, this._staffMat, 6); }
    });
    const mask = (u, v) => (Math.abs(v - 0.5) < 0.5 * (1 - u * 0.85) || (u > 0.7 && Math.abs(v - 0.5) > 0.25 && Math.abs(v - 0.5) < 0.5 * (1 - u * 0.7)) ? 1 : 0);
    return this.membrane({
      name: 'pennant', kind: 'pennant', nu, nv: 2, density: 0.25, slack: 1.0, gravity: 7, flutter: 1.2, bend: 0.05,
      shape: (u, v) => [A.x + D.x * u * len, A.y + D.y * u * len + (v - 0.5) * width, A.z + D.z * u * len],
      anchor: (u) => (u === 0 ? 1 : 0),
      mask,
      cloth: { color, stripes: [{ v0: 0.38, v1: 0.62, color: stripe }], seams: 1, stains: 0, mask, edge: color, w: 128, h: 32 },
    });
  }

  lanterns(a, b, n, color = 0xffc85a, sag = 0.8) {
    const A = V(a), B = V(b);
    this.rope(A, B, { slack: 1.02 });
    for (let k = 1; k < n; k++) {
      const t = k / n;
      const p = A.clone().lerp(B, t); p.y -= sag * 4 * t * (1 - t) + 0.95;
      this._lanternMat ??= this.matte(0x2a2420, 0.5, { metalness: 0.6 });
      // hangs from the rope (a line, which the detached-part gate ignores) on its own drop cord
      const top = p.clone().add(new THREE.Vector3(0, 0.85 * 0.9, 0)), hook = A.clone().lerp(B, t); hook.y -= sag * 4 * t * (1 - t);
      for (const m of this.record(() => { this.lantern(p, this._lanternMat, color, 0.9, false); this.spar(top, hook, 0.012, 0.012, this._lanternMat, 4); })) m.userData.free = true;
    }
  }

  // ---- per-frame updates of rigging that follows the cloth
  updateDynamic() {
    const m4 = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (const set of this.dynSpars) {
      let k = 0;
      const P = set.m.pos;
      for (const L of set.lines) {
        const n = L.ids.length - 1;
        for (let e = 0; e < n; e++) {
          const ia = L.ids[e] * 3, ib = L.ids[e + 1] * 3;
          a.set(P[ia], P[ia + 1], P[ia + 2]); b.set(P[ib], P[ib + 1], P[ib + 2]);
          d.subVectors(b, a); const len = d.length() || 1e-4;
          q.setFromUnitVectors(UP, d.divideScalar(len));
          const r = L.r0 + (L.r1 - L.r0) * (e / Math.max(1, n));
          s.set(r, len * 1.04, r);
          m4.compose(a, q, s);
          set.mesh.setMatrixAt(k++, m4);
        }
      }
      set.mesh.instanceMatrix.needsUpdate = true;
    }
    let maxT = 0;
    for (const r of this.ropes) {
      this._anchor(r.a, a); this._anchor(r.b, b);
      const L = a.distanceTo(b);
      const sag = L < r.rest ? Math.sqrt(Math.max(0, r.rest * r.rest - L * L)) * 0.5 : 0;
      r.tension = Math.min(1, L / r.rest);
      maxT = Math.max(maxT, r.tension);
      // three strands helixing around the catenary: a braided line, not a smooth thread
      const arr = r.line.geometry.attributes.position.array;
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz) || 1;
      const ux = dx / len, uy = dy / len, uz = dz / len;
      let nx = -uy, ny = ux, nz = 0;
      if (Math.abs(ux) < 1e-3 && Math.abs(uy) < 1e-3) { nx = 1; ny = 0; nz = 0; }
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const bx2 = uy * nz - uz * ny, by2 = uz * nx - ux * nz, bz2 = ux * ny - uy * nx;
      const twists = Math.max(1.5, len / 0.55), rad = r.radius ?? 0.045;
      let o = 0;
      for (let st = 0; st < (r.strands ?? 3); st++) {
        const phase = (st / (r.strands ?? 3)) * Math.PI * 2;
        for (let k = 0; k < r.segs; k++) for (const kk of [k, k + 1]) {
          const t = kk / r.segs, ang = phase + t * twists * Math.PI * 2;
          const ca = Math.cos(ang) * rad, sa = Math.sin(ang) * rad;
          arr[o++] = a.x + dx * t + nx * ca + bx2 * sa;
          arr[o++] = a.y + dy * t - sag * 4 * t * (1 - t) + ny * ca + by2 * sa;
          arr[o++] = a.z + dz * t + nz * ca + bz2 * sa;
        }
      }
      r.line.geometry.attributes.position.needsUpdate = true;
    }
    this.maxRopeTension = maxT;
    if (this._blockCount) this._updateBlocks(a, b, d, q, s, m4);
  }
  // instanced rigging blocks: a shell oriented along the line, set 0.3 m in from each end
  _updateBlocks(a, b, d, q, s, m4) {
    if (!this._blocks) {
      this._blockGeo ??= new THREE.SphereGeometry(1, 10, 8);
      this._blockMat ??= this.matte(0x3e2a18, 0.7);
      this._blocks = new THREE.InstancedMesh(this._blockGeo, this._blockMat, this._blockCount);
      this._blocks.castShadow = true; this._blocks.frustumCulled = false;
      this._blocks.userData.free = true;
      this.root.add(this._blocks);
    }
    let k = 0;
    for (const r of this.ropes) {
      if (!r.blocks) continue;
      this._anchor(r.a, a); this._anchor(r.b, b);
      d.subVectors(b, a); const L = d.length() || 1e-4; d.divideScalar(L);
      q.setFromUnitVectors(UP, d);
      const sz = Math.min(1, 0.6 + (r.radius ?? 0.045) * 8);
      s.set(0.15 * sz, 0.27 * sz, 0.1 * sz);
      // a block rides 0.3 m in from a sail corner only; the end made fast to a fixed fitting is belayed
      // directly (a block hanging 0.3 m off a fixed point read as a stray disc floating beside the beak)
      const off = Math.min(0.3, L * 0.2), fa = Array.isArray(r.a) || r.a.isVector3, fb = Array.isArray(r.b) || r.b.isVector3;
      m4.compose(a.clone().addScaledVector(d, off), q, fa ? ZERO3 : s); this._blocks.setMatrixAt(k++, m4);
      m4.compose(b.clone().addScaledVector(d, -off), q, fb ? ZERO3 : s); this._blocks.setMatrixAt(k++, m4);
    }
    this._blocks.instanceMatrix.needsUpdate = true;
  }
  // Ship's wheel on a binnacle post: rim, inner ring, hub and turned spokes that run past the rim
  // as handles. pos is the hub centre, axis the axle direction, post the drop to the deck.
  helm(pos, { axis = [0, 0, 1], r = 0.75, spokes = 8, mat, trim = null, post = 1.0 } = {}) {
    const P = V(pos), A = V(axis).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), A);
    const parts = [new THREE.TorusGeometry(r, r * 0.075, 8, 40), new THREE.TorusGeometry(r * 0.5, r * 0.04, 6, 28)];
    for (let i = 0; i < spokes; i++) {
      const g = new THREE.LatheGeometry([[0.0, 0], [r * 0.05, 0], [r * 0.04, 0.55], [r * 0.045, 0.75], [r * 0.03, 0.8], [r * 0.055, 0.92], [r * 0.04, 1.02], [0, 1.03]].map(([x, y]) => new THREE.Vector2(x, y * r * 1.3)), 8);
      g.rotateZ((i / spokes) * Math.PI * 2);
      parts.push(g);
    }
    const hub = new THREE.CylinderGeometry(r * 0.15, r * 0.15, r * 0.3, 16); hub.rotateX(Math.PI / 2); parts.push(hub);
    const flat = parts.map((g) => (g.index ? g.toNonIndexed() : g));
    const wheel = mergeSimple(flat);
    new Set([...parts, ...flat]).forEach((g) => g.dispose());
    const w = this.mesh(wheel, mat); w.position.copy(P); w.quaternion.copy(q);
    const axle = P.clone().addScaledVector(A, -r * 0.35);
    this.spar(axle.clone().add(new THREE.Vector3(0, -(post + r * 0.1), 0)), axle.clone().add(new THREE.Vector3(0, r * 0.12, 0)), r * 0.16, r * 0.12, trim ?? mat, 10);
    this.box([r * 0.7, r * 0.12, r * 0.7], axle.clone().add(new THREE.Vector3(0, -post - r * 0.06, 0)).toArray(), trim ?? mat);
    this.spar(axle, P.clone().addScaledVector(A, r * 0.18), r * 0.06, r * 0.06, trim ?? mat, 8);
    return w;
  }
  // Bowsprit: tapered spar with iron bands, a cap, a jib-boom run out above it, a dolphin striker
  // hanging below, and the standing rigging that holds it down (martingale, back ropes, bobstay).
  // Returns the jib-boom end for a jib or a forestay.
  bowsprit(base, tip, { r0 = 0.3, r1 = 0.16, mat, bandMat = null, jib = 0.45, striker = 0.3, stem = null, ropeColor = 0x2a1d12 } = {}) {
    const B = V(base), T = V(tip), D = T.clone().sub(B), L = D.length(), Dn = D.clone().normalize();
    const side = new THREE.Vector3().crossVectors(Dn, UP).normalize(), up = new THREE.Vector3().crossVectors(side, Dn).normalize();
    this.spar(B, T, r0, r1, mat, 12);
    const band = bandMat ?? mat;
    for (const f of [0.18, 0.46, 0.72]) {
      const t = this.mesh(new THREE.TorusGeometry((r0 + (r1 - r0) * f) * 1.08, Math.max(0.03, r0 * 0.12), 6, 16), band);
      t.position.copy(B).addScaledVector(D, f); t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), Dn);
    }
    const jb0 = B.clone().addScaledVector(D, 0.62).addScaledVector(up, r1 * 2.1), jb1 = T.clone().addScaledVector(Dn, L * jib).addScaledVector(up, r1 * 2.1);
    this.spar(jb0, jb1, r1 * 0.8, r1 * 0.35, mat, 10);
    const cap = this.mesh(new RoundedBoxGeometry(r1 * 2.6, r1 * 4.6, r1 * 1.6, 2, r1 * 0.3), band);
    cap.position.copy(T).addScaledVector(up, r1 * 1.05); cap.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, Dn));
    const sTop = B.clone().addScaledVector(D, 0.9), sBot = sTop.clone().addScaledVector(UP, -L * striker);
    this.spar(sTop, sBot, r1 * 0.6, r1 * 0.4, band, 8);
    this.rope(jb1, sBot, { color: ropeColor, slack: 1.004, block: false });
    this.rope(T, sBot, { color: ropeColor, slack: 1.004, block: false });
    this.both((s2) => this.rope(sBot, B.clone().addScaledVector(side, s2 * r0 * 4).addScaledVector(UP, -r0), { color: ropeColor, slack: 1.002, block: false }));
    if (stem) this.rope(B.clone().addScaledVector(D, 0.75), V(stem), { color: ropeColor, slack: 1.004, radius: 0.06, block: false });
    return jb1;
  }

  dispose() {
    this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (const m of this.materials) { m.map?.dispose(); m.emissiveMap?.dispose(); m.normalMap?.dispose(); m.roughnessMap?.dispose(); m.dispose(); }
    this._sparGeo.dispose(); this._blockGeo?.dispose();
    this._rivetGeo?.dispose(); this._postGeo?.dispose(); this._studGeo?.dispose();
    for (const s of this.dynSpars) s.mesh.dispose();
  }
}

import * as THREE from 'three';
import { Membrane } from './membrane.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { woodSet, metalSet, sailCloth, weaveNormal, gritSet } from './textures.js';

const V = (a) => (a && a.isVector3 ? a.clone() : new THREE.Vector3(a[0], a[1], a[2]));
const UP = new THREE.Vector3(0, 1, 0);

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

// Bake object-space weathering into vertex colours: dust settles on up-facing surfaces,
// grime collects on down-facing ones and toward the keel. Anchored to geometry, so it never
// swims when the hull pitches and rolls.
export function weather(geometry, { dust = 0.35, grime = 0.35, dustColor = 0xd8b27a, keelY = null, topY = null } = {}) {
  geometry.computeVertexNormals();
  const n = geometry.attributes.normal, p = geometry.attributes.position;
  const col = new Float32Array(p.count * 3);
  const dc = new THREE.Color(dustColor);
  if (keelY === null || topY === null) { geometry.computeBoundingBox(); keelY ??= geometry.boundingBox.min.y; topY ??= geometry.boundingBox.max.y; }
  for (let i = 0; i < p.count; i++) {
    const ny = n.getY(i);
    const up = Math.max(0, ny) ** 2 * dust;
    const low = 1 - THREE.MathUtils.clamp((p.getY(i) - keelY) / Math.max(1e-3, topY - keelY), 0, 1);
    const g = 1 - grime * (0.45 * Math.max(0, -ny) + 0.55 * low * low);
    col[i * 3] = (1 + (dc.r - 1) * up) * g;
    col[i * 3 + 1] = (1 + (dc.g - 1) * up) * g;
    col[i * 3 + 2] = (1 + (dc.b - 1) * up) * g;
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

export class ShipKit {
  constructor(root) {
    this.root = root;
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
    const t = woodSet({ base, ...opts });
    return this.track(new THREE.MeshStandardMaterial({ ...t, roughness: 1, metalness: 0.02, vertexColors: true, envMapIntensity: 0.55, normalScale: new THREE.Vector2(0.9, 0.9) }));
  }
  metal(base = 0x55504a, opts = {}) {
    const t = metalSet({ base, plates: !!opts.plates, ...opts, rough: opts.roughness ?? 0.55 });
    return this.track(new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, color: opts.plates ? 0xffffff : base, roughness: 1, metalness: opts.metalness ?? 0.7, vertexColors: true, envMapIntensity: 0.9, normalScale: new THREE.Vector2(0.7, 0.7) }));
  }
  brass(color = 0xb58a4a) { const g = gritSet(); return this.track(new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.9, normalMap: g.normalMap, normalScale: new THREE.Vector2(0.25, 0.25), envMapIntensity: 1.0 })); }
  matte(color, roughness = 0.85, extra = {}) { const g = gritSet(); return this.track(new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.02, normalMap: g.normalMap, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 0.7, ...extra })); }
  glow(color, intensity = 2.2) { return this.track(new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: intensity, roughness: 0.3 })); }
  glass(color = 0x3a6a9a) { return this.track(new THREE.MeshPhysicalMaterial({ color, roughness: 0.05, metalness: 0.0, transmission: 0, transparent: true, opacity: 0.55, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.6 })); }
  cordage(color = 0x3b2a1a) { this._cord ??= this.matte(color, 0.92); return this._cord; }
  // Sail canvas: double-sided, alpha-cut, with thin-sheet translucency. Light arriving on the far
  // face is transmitted through the weave and tinted by the cloth colour, so backlit sails glow and
  // battens/patches/stencils (darker texels) read as shadows inside the sail.
  cloth(opts = {}) {
    const map = sailCloth(opts);
    const m = new THREE.MeshStandardMaterial({ map, normalMap: weaveNormal(), normalScale: new THREE.Vector2(0.45, 0.45), side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, alphaTest: 0.5, roughness: 0.88, metalness: 0, envMapIntensity: 0.6 });
    translucent(m, opts.translucency ?? 0.45);
    return this.track(m);
  }

  add(obj, parent = this.root) { parent.add(obj); obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return obj; }

  mesh(geometry, material, { pos, rot, scale, parent } = {}) {
    if (material.vertexColors && !geometry.attributes.color) weather(geometry, { dust: 0.25, grime: 0.2 });
    const m = new THREE.Mesh(geometry, material);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    if (scale !== undefined) Array.isArray(scale) ? m.scale.set(scale[0], scale[1], scale[2]) : m.scale.setScalar(scale);
    return this.add(m, parent);
  }

  // ---- lofted hull. stations sorted stern(-z) -> bow(+z): {z, hw, top, bot, vee=1, wall=1}
  hull({ stations, segs = 80, ring = 32, mat, deckMat = null, deckDrop = 0.12, plank = 5, weatherOpts = {}, obstacle = true, closeTop = false, offset = [0, 0, 0], rail = null, railHeight = 0.9, keel = null, wales = [], rivets = null, position = null, rot = null, scale = null, pivot = null }) {
    // rot/scale act about `pivot` (default: the first station's centre, i.e. a jaw hinge), then `position` translates
    const pv = V(pivot || [0, (stations[0].top + stations[0].bot) / 2, stations[0].z]);
    const X = new THREE.Matrix4().makeTranslation(pv.x, pv.y, pv.z)
      .multiply(new THREE.Matrix4().compose(V(position || [0, 0, 0]), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]))), V(scale || [1, 1, 1])))
      .multiply(new THREE.Matrix4().makeTranslation(-pv.x, -pv.y, -pv.z));
    const hasX = !!(position || rot || scale);
    const keys = ['z', 'hw', 'top', 'bot', 'vee', 'wall', 'x'];
    const S = stations.map((s) => ({ vee: 1, wall: 1, x: 0, ...s }));
    const sample = (t) => {
      const f = t * (S.length - 1);
      const i = Math.min(Math.floor(f), S.length - 2), u = f - i;
      const g = (k) => catmull(S[Math.max(i - 1, 0)][k], S[i][k], S[i + 1][k], S[Math.min(i + 2, S.length - 1)][k], u);
      const o = {}; for (const k of keys) o[k] = g(k); o.hw = Math.max(o.hw, 0.02); return o;
    };
    const pos = [], uv = [], idx = [];
    const rows = [];
    for (let a = 0; a <= segs; a++) {
      const s = sample(a / segs);
      rows.push(s);
      const span = closeTop ? 2 * Math.PI : Math.PI;
      for (let r = 0; r <= ring; r++) {
        const phi = (span * r) / ring;
        const c = Math.cos(phi), sn = Math.sin(phi);
        const x = s.x + s.hw * Math.sign(c) * Math.abs(c) ** s.vee;
        const mid = closeTop ? (s.top + s.bot) / 2 : s.top;
        const depth = closeTop ? (s.top - s.bot) / 2 : s.top - s.bot;
        const y = closeTop ? mid - depth * Math.sign(sn) * Math.abs(sn) ** s.wall : s.top - depth * Math.abs(sn) ** s.wall;
        pos.push(x + offset[0], y + offset[1], s.z + offset[2]);
        uv.push(s.z / plank, (r / ring) * ((s.top - s.bot + s.hw * 2) / plank) * 1.2);
      }
    }
    const w = ring + 1;
    for (let a = 0; a < segs; a++) for (let r = 0; r < ring; r++) {
      const p = a * w + r, q = p + w;
      idx.push(p, p + 1, q, p + 1, q + 1, q);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    if (hasX) g.applyMatrix4(X);
    weather(g, weatherOpts);
    const shell = this.mesh(g, mat);
    shell.material.side = THREE.DoubleSide;
    if (deckMat && !closeTop) {
      const dp = [], du = [], di = [];
      rows.forEach((s, a) => {
        const y = s.top - deckDrop;
        dp.push(s.x - s.hw * 0.98 + offset[0], y + offset[1], s.z + offset[2], s.x + s.hw * 0.98 + offset[0], y + offset[1], s.z + offset[2]);
        du.push(s.z / plank, 0, s.z / plank, (s.hw * 2) / plank);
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
    const at = (t, sr) => {
      const q = sample(THREE.MathUtils.clamp(t, 0, 1));
      const span = closeTop ? 2 * Math.PI : Math.PI, phi = span * sr;
      const c = Math.cos(phi), sn = Math.sin(phi);
      const x = q.x + q.hw * Math.sign(c) * Math.abs(c) ** q.vee;
      const mid = closeTop ? (q.top + q.bot) / 2 : q.top, depth = closeTop ? (q.top - q.bot) / 2 : q.top - q.bot;
      const y = closeTop ? mid - depth * Math.sign(sn) * Math.abs(sn) ** q.wall : q.top - depth * Math.abs(sn) ** q.wall;
      const v = new THREE.Vector3(x + offset[0], y + offset[1], q.z + offset[2]);
      return hasX ? v.applyMatrix4(X) : v;
    };
    const H0 = (t) => { const q = sample(THREE.MathUtils.clamp(t, 0, 1)); const v = new THREE.Vector3(q.x + offset[0], (closeTop ? (q.top + q.bot) / 2 : (q.top + q.bot) / 2) + offset[1], q.z + offset[2]); return hasX ? v.applyMatrix4(X) : v; };
    const normalAt = (t, sr) => {
      const e = 0.004, p = at(t, sr);
      const a = at(t + e, sr).sub(at(t - e, sr)), b = at(t, Math.min(1, sr + e)).sub(at(t, Math.max(0, sr - e)));
      const n = b.cross(a).normalize();
      const c = H0(t);
      if (n.dot(p.clone().sub(c)) < 0) n.negate();
      return n;
    };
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

  // instanced rivet heads along a hull line
  rivetsOn(H, s, spacing, r, mat, { t0 = 0.05, t1 = 0.95 } = {}) {
    const L = H.at(t1, s).distanceTo(H.at(t0, s));
    const n = Math.max(2, Math.floor(L / spacing));
    this._rivetGeo ??= new THREE.SphereGeometry(1, 6, 4);
    const im = new THREE.InstancedMesh(this._rivetGeo, mat, n);
    const m4 = new THREE.Matrix4(), sc = new THREE.Vector3(r, r * 0.6, r), q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      const t = t0 + ((t1 - t0) * i) / (n - 1);
      const nn = H.normalAt(t, s);
      q.setFromUnitVectors(UP, nn);
      m4.compose(H.at(t, s), q, sc);
      im.setMatrixAt(i, m4);
    }
    im.castShadow = false;
    this.root.add(im);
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
      this.root.add(im);
    });
  }

  // rope ladder (shroud + ratlines) from a masthead down to a chainplate pair
  ratlines(top, a, b, rungs = 10, color = 0x3a2a1a) {
    const T = V(top), A = V(a), B = V(b);
    this.rope(T, A, { color }); this.rope(T, B, { color });
    for (let i = 1; i < rungs; i++) { const f = i / rungs; this.rope(T.clone().lerp(A, f), T.clone().lerp(B, f), { color, slack: 1.0, segs: 2 }); }
  }

  // closed organic form (heads, jaws, beaks, pods, domes): a lofted hull with closeTop
  loft(opts) { return this.hull({ closeTop: true, obstacle: false, ...opts }); }

  // ---- rigid parts
  spar(a, b, r0 = 0.15, r1 = r0, mat, segs = 8) {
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
  porthole(pos, normal, r, color, { rim = null, light = false } = {}) {
    const n = V(normal).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    const disc = this.mesh(new THREE.CircleGeometry(r, 18), this._glowMat(color));
    disc.position.copy(V(pos)).addScaledVector(n, 0.03); disc.quaternion.copy(q); disc.castShadow = false;
    if (rim) { const t = this.mesh(new THREE.TorusGeometry(r * 1.05, r * 0.18, 6, 18), rim); t.position.copy(disc.position); t.quaternion.copy(q); }
    if (light && this.lights.length < 4) {
      const L = new THREE.PointLight(color, 6, r * 14, 2);
      L.position.copy(V(pos)).addScaledVector(n, r * 2.5);
      this.root.add(L); this.lights.push(L);
    }
    return disc;
  }
  _glowMat(color) {
    this._glows ??= new Map();
    if (!this._glows.has(color)) this._glows.set(color, this.glow(color));
    return this._glows.get(color);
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
    this.lathe([[0, 0], [r * 0.86, 0.0], [r, 0.25], [r * 1.04, 0.5], [r, 0.75], [r * 0.86, 1], [0, 1]], pos, [pos[0], pos[1] + h, pos[2]], mat, 16);
    if (hoop) for (const f of [0.12, 0.88]) this.mesh(new THREE.TorusGeometry(r * 0.93, 0.03, 4, 16), hoop, { pos: [pos[0], pos[1] + h * f, pos[2]], rot: [Math.PI / 2, 0, 0] });
  }
  // Mast: tapered spar with iron hoops, a cap and an optional fighting top.
  mast(a, b, r0, r1, mat, { hoops = 4, hoopMat = null, cap = null, top = null } = {}) {
    const A = V(a), B = V(b);
    this.spar(A, B, r0, r1, mat, 12);
    const d = B.clone().sub(A);
    const q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
    if (hoopMat) for (let i = 1; i <= hoops; i++) {
      const f = i / (hoops + 1), r = r0 + (r1 - r0) * f;
      const t = this.mesh(new THREE.TorusGeometry(r * 1.06, Math.max(0.03, r * 0.12), 5, 14), hoopMat);
      t.position.copy(A).addScaledVector(d, f); t.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)));
    }
    if (cap) this.lathe([[0, 0], [r1 * 1.5, 0], [r1 * 1.6, 0.3], [r1 * 0.8, 0.7], [0, 1]], B, B.clone().addScaledVector(d.clone().normalize(), r1 * 3), cap, 12);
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
  // Framed window pane on a flat face: glowing glass, mullion cross, frame.
  pane(pos, normal, w, h, glowColor, frameMat, { mullions = true } = {}) {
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
  lantern(pos, mat, color = 0xffc85a, s = 1) {
    const P = V(pos), up = (y) => P.clone().add(new THREE.Vector3(0, y * s, 0));
    this.lathe([[0, 0], [0.17, 0], [0.21, 0.3], [0.19, 0.8], [0.12, 1]].map(([r, y]) => [r * s, y]), up(0.1), up(0.62), this._glowMat(color), 10);
    this.lathe([[0, 0], [0.22, 0], [0.24, 0.3], [0.1, 0.8], [0.03, 1]].map(([r, y]) => [r * s, y]), up(0.6), up(0.85), mat, 10);
    this.lathe([[0, 0], [0.22, 0], [0.2, 0.6], [0, 1]].map(([r, y]) => [r * s, y]), up(0.12), up(0), mat, 10);
  }

  // ---- dynamic surfaces
  membrane(opts) {
    const mat = opts.material ?? this.cloth(opts.cloth ?? { mask: opts.mask });
    const m = new Membrane({ ...opts, material: mat });
    this.root.add(m.mesh);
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
    this.root.add(set.mesh);
    this.dynSpars.push(set);
    return set;
  }
  // rope between two anchors; an anchor is a local point [x,y,z] or { m, i, j } on a membrane
  rope(a, b, { color = 0x2a1d12, slack = 1.015, segs = 8 } = {}) {
    const r = { a, b, segs, slack, rest: 0 };
    const pa = this._anchor(a, new THREE.Vector3()), pb = this._anchor(b, new THREE.Vector3());
    r.rest = pa.distanceTo(pb) * slack;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((segs + 1) * 3), 3));
    r.line = new THREE.Line(g, this._ropeMat(color));
    r.line.frustumCulled = false;
    this.root.add(r.line);
    this.ropes.push(r);
    return r;
  }
  _ropeMat(color) { this._ropeMats ??= new Map(); if (!this._ropeMats.has(color)) this._ropeMats.set(color, this.track(new THREE.LineBasicMaterial({ color }))); return this._ropeMats.get(color); }
  _anchor(a, out) { return Array.isArray(a) ? out.set(a[0], a[1], a[2]) : a.isVector3 ? out.copy(a) : a.m.point(a.i, a.j, out); }

  // pennant streamer pinned at `at`, flying along `dir`
  pennant(at, dir, len, { width = len * 0.18, color = 0x2a3c6a, stripe = 0xf0ead8, nu = 10 } = {}) {
    const A = V(at), D = V(dir).normalize();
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
      this.lantern(p, this._lanternMat, color, 0.9);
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
      const arr = r.line.geometry.attributes.position.array;
      for (let k = 0; k <= r.segs; k++) {
        const t = k / r.segs;
        arr[k * 3] = a.x + (b.x - a.x) * t;
        arr[k * 3 + 1] = a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t);
        arr[k * 3 + 2] = a.z + (b.z - a.z) * t;
      }
      r.line.geometry.attributes.position.needsUpdate = true;
    }
    this.maxRopeTension = maxT;
  }

  dispose() {
    this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (const m of this.materials) { m.map?.dispose(); m.emissiveMap?.dispose(); m.normalMap?.dispose(); m.roughnessMap?.dispose(); m.dispose(); }
    this._sparGeo.dispose();
    this._rivetGeo?.dispose(); this._postGeo?.dispose();
    for (const s of this.dynSpars) s.mesh.dispose();
  }
}

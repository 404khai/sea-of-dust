import * as THREE from 'three';
import { smoothNoise1, hashNoise } from './textures.js';

// Sail & wing builders. Each returns the Membrane plus the dynamic spar set riding on it.
// Grid convention for every builder: u runs luff/leading edge (0) -> leech/trailing edge (1),
// v runs foot/root (0) -> head/tip (1). Battens are rows of constant v; ribs are the same thing on wings.

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

// Ragged mask: tattered leech/foot, scalloped edges between battens, and round holes.
// shred: { n, depth, gap } cuts the leech into n hanging strips up to `depth` deep (shredded cloth).
export function tatter({ seed = 1, leech = 0, foot = 0, head = 0, freq = 9, holes = [], scallop = 0, battens = 0, crescent = 0, alpha = 1, shred = null } = {}) {
  return (u, v) => {
    if (shred) {
      // wedge-shaped rips: each strip's gap widens toward the edge, so the leech hangs in tapering tongues
      const f = v * shred.n + 0.6 * smoothNoise1(u * 5, seed + 5), k = Math.floor(f), fr = f - k;
      const dep = shred.depth * (0.3 + 0.7 * hashNoise(k, seed + 17)), into = (u - (1 - dep)) / dep;
      // taper > 0 narrows each tongue to a point; ragged frays the tongue edges at fine scale
      const into2 = shred.taper ? Math.pow(Math.max(0, into), 1 - shred.taper * 0.5) : into;
      const rag = shred.ragged ? shred.ragged * (smoothNoise1(u * 38 + k * 3.1, seed + 41) - 0.5) * Math.max(0, into) : 0;
      const g = (shred.gap ?? 0.35) * (0.5 + hashNoise(k, seed + 29)) * into2 + rag;
      if (into > 0 && (fr < g * 0.5 || fr > 1 - g * 0.5)) return 0;
    }
    if (crescent > 0) { u = u / Math.max(0.05, 1 - crescent * Math.sin(Math.PI * v)); if (u > 1) return 0; }
    if (leech > 0 && u > 1 - leech * (0.25 + 0.75 * smoothNoise1(v * freq, seed)) * (0.6 + 0.4 * hashNoise(Math.floor(v * freq * 3), seed + 3))) return 0;
    if (foot > 0 && v < foot * smoothNoise1(u * freq, seed + 7)) return 0;
    if (head > 0 && v > 1 - head * smoothNoise1(u * freq, seed + 11)) return 0;
    if (scallop > 0 && battens > 0) {
      const f = v * battens - Math.floor(v * battens);
      if (u > 1 - scallop * Math.sin(Math.PI * f)) return 0;
    }
    for (const [hu, hv, r] of holes) {
      const du = (u - hu) * 1.0, dv = (v - hv) * 1.0;
      if (du * du + dv * dv < r * r * (0.6 + 0.4 * smoothNoise1(Math.atan2(dv, du) * 3, seed))) return 0;
    }
    return alpha;
  };
}

// Arbitrary rest shape (u, v) -> [x,y,z] with the same pin/batten/spar conventions.
export function customSail(kit, opts, shape) { return build(kit, opts, shape); }

function build(kit, opts, shape) {
  const { nu = 12, nv = 12, mask = null, cloth = {}, sparMat = null, name = 'sail', battens = 0 } = opts;
  const pins = { luff: 1, head: 0, foot: 0, leech: 0, ...(opts.pins || {}) };
  const kb = opts.battenK ?? 0.45, k0 = opts.interiorK ?? 0.012;
  const stride = battens > 0 ? Math.max(1, Math.round(nv / battens)) : 0;
  const anchor = opts.anchor || ((u, v, i, j) => {
    let k = k0;
    if (i === 0) k = Math.max(k, typeof pins.luff === 'function' ? pins.luff(v) : pins.luff);
    if (j === nv) k = Math.max(k, typeof pins.head === 'function' ? pins.head(u) : pins.head);
    if (j === 0) k = Math.max(k, typeof pins.foot === 'function' ? pins.foot(u) : pins.foot);
    if (i === nu) k = Math.max(k, pins.leech);
    if (stride && j % stride === 0) k = Math.max(k, kb * (1 - 0.55 * u));
    return k;
  });
  const m = kit.membrane({ ...opts, name, nu, nv, shape, anchor, mask: mask || undefined, cloth: { ...cloth, mask: mask || undefined } });
  if (sparMat) {
    const lines = [];
    const r = opts.sparR ?? 0.16;
    if (opts.luffSpar !== false) lines.push({ i: 0, r0: r * 1.2, r1: r * 0.7 });
    if (opts.headSpar) lines.push({ j: nv, r0: r, r1: r * 0.6 });
    if (opts.footSpar) lines.push({ j: 0, r0: r, r1: r * 0.6 });
    if (stride) for (let j = stride; j < nv + (opts.headSpar ? 0 : 1); j += stride) if (j !== 0 && !(j === nv && opts.headSpar)) lines.push({ j, r0: r * 0.55, r1: r * 0.3, to: opts.battenTo ?? nu });
    for (const L of opts.extraSpars || []) lines.push(L);
    if (lines.length) m.spars = kit.sparsOn(m, lines, sparMat);
  }
  // bolt ropes: sewn rope along the named edges, riding the cloth particles (only on edges the mask keeps)
  if (opts.boltRope?.length) {
    const r = opts.boltR ?? 0.055, lines = [];
    for (const e of opts.boltRope) lines.push(e === 'foot' ? { j: 0, r0: r, r1: r } : e === 'head' ? { j: nv, r0: r, r1: r } : e === 'luff' ? { i: 0, r0: r, r1: r } : { i: nu, r0: r, r1: r });
    kit._boltMat ??= kit.matte(opts.boltColor ?? 0x7a6046, 0.92);
    m.boltRopes = kit.sparsOn(m, lines, kit._boltMat);
  }
  return m;
}

// Four-corner sail: tack (luff foot), clew (leech foot), peak (leech head), head (luff head).
// camber pre-bellies the rest shape along `bellyDir` so a becalmed sail still reads as cloth.
// brace: swing the whole sail about its luff (tack -> head, i.e. the mast it hangs on) by `brace`
// radians, like bracing a yard round; the luff stays on the mast. Use it so sails present their face to the camera the
// way concept art does instead of all sitting in the centre plane.
export function quadSail(kit, { tack, clew, peak, head, camber = 0, bellyDir = null, brace = 0, ...opts }) {
  let A = V(tack), B = V(clew), C = V(peak), D = V(head);
  if (brace) {
    const p = A.clone(), q = new THREE.Quaternion().setFromAxisAngle(D.clone().sub(A).normalize(), brace);
    [A, B, C, D] = [A, B, C, D].map((v) => v.sub(p).applyQuaternion(q).add(p));
    if (bellyDir) bellyDir = V(bellyDir).applyQuaternion(q).toArray();
  }
  const n = bellyDir ? V(bellyDir).normalize() : B.clone().sub(A).cross(D.clone().sub(A)).normalize();
  const tmp = new THREE.Vector3();
  const chord = A.distanceTo(B);
  return build(kit, opts, (u, v) => {
    const p0 = A.clone().lerp(B, u), p1 = D.clone().lerp(C, u);
    tmp.copy(p0).lerp(p1, v).addScaledVector(n, camber * chord * 4 * u * (1 - u) * (0.4 + 0.6 * Math.sin(Math.PI * Math.min(1, v * 1.2 + 0.1))));
    return [tmp.x, tmp.y, tmp.z];
  });
}

// Fan / bat-wing fin: battens radiate from a pivot between direction `lead` (v=0) and `trail` (v=1).
// Here u is RADIAL (0 at pivot) and v is ANGULAR, so pins.luff pins the pivot hub.
export function fanFin(kit, { pivot, lead, trail, radius = (v) => 10, inner = 0.06, ...opts }) {
  const P = V(pivot), L = V(lead).normalize(), T = V(trail).normalize();
  const tmp = new THREE.Vector3(), d = new THREE.Vector3();
  const nv = opts.nv ?? 14, nu = opts.nu ?? 12, battens = opts.battens ?? 7;
  const stride = Math.max(1, Math.round(nv / battens));
  const kb = opts.battenK ?? 0.5;
  const anchor = (u, v, i, j) => {
    if (i === 0) return 1;
    if (j % stride === 0) return kb * (1 - 0.6 * u) + (j === 0 ? 0.2 : 0);
    return opts.interiorK ?? 0.01;
  };
  const shape = (u, v) => {
    d.copy(L).lerp(T, v).normalize();
    tmp.copy(P).addScaledVector(d, radius(v) * (inner + (1 - inner) * u));
    return [tmp.x, tmp.y, tmp.z];
  };
  const m = kit.membrane({ ...opts, nu, nv, shape, anchor, cloth: { ...(opts.cloth || {}), mask: opts.mask, seamAxis: 'u' } });
  if (opts.sparMat) {
    const lines = [];
    for (let j = 0; j <= nv; j += stride) lines.push({ i: undefined, j, r0: (opts.sparR ?? 0.16) * (j === 0 ? 1.4 : 0.8), r1: (opts.sparR ?? 0.16) * 0.35 });
    m.spars = kit.sparsOn(m, lines, opts.sparMat);
    // static root stubs: every batten runs in to the hub, so the fan never floats off its pivot
    for (const L of lines) { const a = shape(0, L.j / nv); kit.spar(P, a, L.r0 * 1.1, L.r0, opts.sparMat, 6); }
  }
  return m;
}

// Wing: leading-edge spar from root to tip with ribs (battens) along the chord. The leading
// edge is pinned at the root and progressively freer toward the tip so the whole wing flexes.
export function wing(kit, { rootLE, tipLE, rootTE, tipTE, flex = 0.35, curve = [0, 0, 0], ...opts }) {
  const A = V(rootLE), B = V(tipLE), C = V(tipTE), D = V(rootTE), K = V(curve);
  const tmp = new THREE.Vector3();
  const nv = opts.nv ?? 14;
  const shape = (u, v) => {
    const le = A.clone().lerp(B, v).addScaledVector(K, 4 * v * (1 - v));
    const te = D.clone().lerp(C, v).addScaledVector(K, 4 * v * (1 - v) * 0.6);
    tmp.copy(le).lerp(te, u);
    return [tmp.x, tmp.y, tmp.z];
  };
  return build(kit, {
    ...opts, nv,
    pins: { luff: (v) => 1 - (1 - flex) * v ** 1.3, foot: (u) => 1 - u * 0.3, ...(opts.pins || {}) },
  }, shape);
}

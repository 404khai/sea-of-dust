import * as THREE from 'three';

// Sunken City: a drowned Atlantis in the terraced basin. A raised circular plaza ringed by a
// processional colonnade, a ring fountain with a glowing crystal island, chunky idol faces, carved
// relief walls, a monolithic gateway arch the airship flies through, terrace waterfalls pouring off
// the rim into stone basins, warm light shafts through the haze, and bioluminescent growth.
// Everything is procedural, built from chunky boxes and lofts, and merged into a handful of draw calls.

const PI = Math.PI, TAU = PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const col = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const h3 = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };

function rng(seed = 1) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

class Geo {
  constructor() { this.p = []; this.c = []; this.i = []; }
  get n() { return this.p.length / 3; }
  v(x, y, z, c) { this.p.push(x, y, z); this.c.push(c[0], c[1], c[2]); return this.n - 1; }
  t(a, b, c) { this.i.push(a, b, c); }
  q(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
}

// ---------- stone palette (mossy grey-gold, warm in the sun) ----------
const S_DARK = col(0x242a24), S_MID = col(0x555c48), S_PALE = col(0x86896d), S_GOLD = col(0x6f5b39), S_COOL = col(0x35544b);
function stoneCol(x, y, z, out, t = 0.55) {
  const k = clamp(t + (h3(Math.floor(x * 0.4), Math.floor(y * 0.4), Math.floor(z * 0.4)) - 0.5) * 0.26 + 0.22 * (h3(x * 0.07, 1.7, z * 0.07) - 0.5));
  const s1 = smooth(0.3, 0.95, k), s2 = 0.35 + 0.65 * k, g = smooth(0.5, 1.0, k) * 0.35, c = h3(x * 0.03, 5.1, z * 0.03) * 0.3;
  for (let i = 0; i < 3; i++) {
    const pm = mix(S_MID[i], S_PALE[i], s1), q = mix(S_DARK[i], pm, s2);
    out[i] = mix(q, S_GOLD[i] * 0.85, g) + S_COOL[i] * c * 0.14;
  }
}
const _o = [0, 0, 0];
const tone = (t) => (x, y, z, out) => stoneCol(x, y, z, out, t);
const flatTone = (c) => (x, y, z, out) => { out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; };

const SUN = [0.45, 0.55, 0.35];
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4();
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const r2 = (v) => +v.toFixed(2);

// oriented box from a quaternion; flat colour per face from colFn
function boxQ(g, cx, cy, cz, sx, sy, sz, quat, colFn, jit = 0.02, rr = Math.random) {
  const P = [];
  for (let c = 0; c < 8; c++) {
    const j = 1 + jit * (rr() - 0.5);
    _v.set(((c & 1) - 0.5) * sx * j, (((c >> 1) & 1) - 0.5) * sy * j, (((c >> 2) & 1) - 0.5) * sz * j).applyQuaternion(quat);
    P.push([cx + _v.x, cy + _v.y, cz + _v.z]);
  }
  const faces = [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]];
  for (const f of faces) {
    const [a, b, c2, d] = f.map((i) => P[i]);
    _v.set((b[0] + d[0]) / 2 - a[0], (b[1] + d[1]) / 2 - a[1], (b[2] + d[2]) / 2 - a[2]);
    const nrm = new THREE.Vector3(c2[0] - a[0], c2[1] - a[1], c2[2] - a[2]).cross(_v).normalize();
    if (nrm.lengthSq() < 0.5) nrm.set(0, 1, 0);
    colFn((a[0] + c2[0]) / 2, (a[1] + c2[1]) / 2, (a[2] + c2[2]) / 2, _o, nrm);
    const sun = Math.max(0, nrm.x * SUN[0] + nrm.y * SUN[1] + nrm.z * SUN[2]);
    const k = 0.5 + 0.62 * sun + 0.34 * Math.max(0, nrm.y) + 0.08 * Math.max(0, -nrm.y);
    const bounce = (1 - sun) * 0.3;
    _o[0] = _o[0] * k + S_COOL[0] * bounce; _o[1] = _o[1] * k + S_COOL[1] * bounce * 1.15; _o[2] = _o[2] * k + S_COOL[2] * bounce;
    const i0 = g.n; for (const p of [a, b, c2, d]) g.v(p[0], p[1], p[2], _o);
    g.q(i0, i0 + 1, i0 + 2, i0 + 3);
  }
}

const AX_Y = new THREE.Vector3(0, 1, 0), AX_Z = new THREE.Vector3(0, 0, 1);
function box(g, cx, cy, cz, sx, sy, sz, yaw, colFn, pitch = 0, roll = 0, jit = 0.02, rr = Math.random) {
  _e.set(pitch, yaw, roll); _q.setFromEuler(_e);
  boxQ(g, cx, cy, cz, sx, sy, sz, _q, colFn, jit, rr);
}

// tapered lofted prism between rings [{y, r}]; caps optional
function loft(g, cx, cz, rings, segs, colFn, { capTop = true, capBot = false, sides = segs } = {}) {
  const base = g.n;
  for (const ring of rings) {
    for (let s = 0; s < sides; s++) {
      const a = s / sides * TAU, x = cx + Math.cos(a) * ring.r, z = cz + Math.sin(a) * ring.r;
      colFn(x, ring.y, z, _o); g.v(x, ring.y, z, _o);
    }
  }
  for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < sides; s++) {
    const a = base + i * sides + s, b = base + i * sides + (s + 1) % sides;
    g.q(a, b, b + sides, a + sides);
  }
  const cap = (i, up) => {
    colFn(cx, rings[i].y, cz, _o);
    const c = g.v(cx, rings[i].y, cz, _o);
    for (let s = 0; s < sides; s++) { const a = base + i * sides + s, b = base + i * sides + (s + 1) % sides; up ? g.t(a, b, c) : g.t(b, a, c); }
  };
  if (capTop) cap(rings.length - 1, true);
  if (capBot) cap(0, false);
}

// flat annulus (ring band) at height y between r0..r1
function annulus(g, cx, cz, y, r0, r1, segs, colFn, up = true) {
  const base = g.n;
  for (let s = 0; s <= segs; s++) {
    const a = s / segs * TAU, cs = Math.cos(a), sn = Math.sin(a);
    colFn(cx + cs * r0, y, cz + sn * r0, _o); g.v(cx + cs * r0, y, cz + sn * r0, _o);
    colFn(cx + cs * r1, y, cz + sn * r1, _o); g.v(cx + cs * r1, y, cz + sn * r1, _o);
  }
  for (let s = 0; s < segs; s++) { const a = base + s * 2; up ? g.q(a, a + 2, a + 3, a + 1) : g.q(a, a + 1, a + 3, a + 2); }
}

// ---------- materials ----------
const GLSL_HASH = `
float syH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float syN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(syH(i), syH(i + vec3(1,0,0)), f.x), mix(syH(i + vec3(0,1,0)), syH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(syH(i + vec3(0,0,1)), syH(i + vec3(1,0,1)), f.x), mix(syH(i + vec3(0,1,1)), syH(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

function stoneMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0, flatShading: true });
  m.name = 'sunken-stone';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uMoss: U.moss, uWarm: U.warm, uMossK: U.mossK });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSW; varying vec3 vSN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSW = (modelMatrix * vec4(transformed, 1.0)).xyz; vSN = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uMoss; uniform vec3 uWarm; uniform float uMossK; uniform float uDustY; uniform vec3 uDust;\n' + GLSL_HASH + '\nvarying vec3 vSW; varying vec3 vSN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 wp = vSW, wn = normalize(vSN);
  float n1 = syN(wp * 0.028), n2 = syN(wp * 0.11 + 3.1), n3 = syN(wp * 0.42);
  diffuseColor.rgb *= 0.78 + 0.42 * n2 * (0.9 + 0.2 * n3);
  float upness = smoothstep(-0.1, 0.75, wn.y * 0.7 + n1 * 0.5 - 0.05);
  float moss = upness * smoothstep(0.42, 0.78, n1 * 0.6 + n2 * 0.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, uMoss, moss * uMossK);
  float streak = syN(vec3(wp.x * 0.6, wp.y * 0.035, wp.z * 0.6));
  diffuseColor.rgb *= 1.0 - 0.22 * smoothstep(0.52, 0.9, streak) * (1.0 - abs(wn.y));
  float dust = smoothstep(14.0, -2.0, wp.y - uDustY);
  diffuseColor.rgb = mix(diffuseColor.rgb, uDust, dust * 0.45);
  diffuseColor.rgb *= 0.9 + 0.2 * smoothstep(-0.2, 0.9, wn.y);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.16, 1.07, 0.9), smoothstep(0.25, 0.95, wn.y)); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += uWarm * diffuseColor.rgb * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0) * 1.5;`);
    s.uniforms.uDustY = U.dustY; s.uniforms.uDust = U.dust;
  };
  m.customProgramCacheKey = () => 'sunken-stone';
  return m;
}

function emissiveMaterial(U, hex, intensity) {
  const m = new THREE.MeshStandardMaterial({ color: 0x0c1512, emissive: new THREE.Color(hex), emissiveIntensity: intensity, roughness: 0.4, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uPulse = U.pulse;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uPulse;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= uPulse;');
  };
  m.customProgramCacheKey = () => 'sunken-emissive-' + intensity;
  return m;
}

// ---------- leaves / props ----------
function shardGeometry() {
  // a low-poly crystal: hexagonal prism tapering to a tip
  const g = new Geo(), S = 6;
  const rings = [{ y: -0.55, r: 0.52 }, { y: 0.1, r: 0.6 }, { y: 1.0, r: 0.24 }, { y: 1.45, r: 0.02 }];
  const white = [1, 1, 1];
  for (const ring of rings) for (let s = 0; s < S; s++) {
    const a = s / S * TAU + 0.2, k = 0.85 + 0.3 * h3(s, ring.y, 3.3);
    g.v(Math.cos(a) * ring.r, ring.y, Math.sin(a) * ring.r, [k, k, k]);
  }
  for (let i = 0; i < 3; i++) for (let s = 0; s < S; s++) {
    const a = i * S + s, b = i * S + (s + 1) % S;
    g.q(a, a + S, b + S, b);
  }
  g.v(0, -0.6, 0, [0.5, 0.5, 0.5]);
  for (let s = 0; s < S; s++) g.t(s, (s + 1) % S, 18);
  return g.geometry();
}

function plantGeometry() {
  // a glowing fan of blades
  const g = new Geo(), white = [1, 1, 1], blades = 5;
  for (let b = 0; b < blades; b++) {
    const a = b / blades * TAU, ca = Math.cos(a), sa = Math.sin(a), h = 0.8 + 0.4 * h3(b, 1, 2), w = 0.16;
    const r0 = 0.1, i0 = g.n;
    const P = [[-sa * w, 0.02, ca * w + r0], [sa * w, 0.02, -ca * w + r0], [ca * h * 0.55, h, sa * h * 0.55], [ca * h * 0.2, h * 0.45, sa * h * 0.2]];
    for (const p of P) g.v(p[0], p[1], p[2], white);
    g.t(i0, i0 + 1, i0 + 3); g.t(i0 + 1, i0 + 2, i0 + 3);
    g.t(i0 + 1, i0, i0 + 3); g.t(i0 + 2, i0 + 1, i0 + 3);
  }
  return g.geometry();
}

export function build(scene, terrain, ctx = {}) {
  const t0 = (typeof performance !== 'undefined' ? performance : Date).now();
  const { region } = ctx;
  const CX = region?.cx ?? -2150, CZ = region?.cz ?? 1400, RAD = region?.r ?? 720;
  const pal = region?.palette || {};
  const rr = rng(0x5eed1 + 17);
  const ground = (x, z) => terrain.heightAt(x, z);

  // basin floor reference: the plinth must clear the highest floor sample so nothing pokes through
  let floorMax = -1e9, floorMin = 1e9;
  for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) {
    if (i * i + j * j > 144) continue;
    const h = ground(CX + i * 17, CZ + j * 17);
    floorMax = Math.max(floorMax, h); floorMin = Math.min(floorMin, h);
  }
  const P0 = floorMax + 4.5;             // plaza deck
  const GROUND = (x, z) => ground(x, z);

  const U = {
    moss: { value: new THREE.Color(pal.rock2 ?? 0x4a4436).lerp(new THREE.Color(0x4f7d63), 0.55) },
    warm: { value: new THREE.Color(pal.hazeSun ?? 0xffd9a8) },
    mossK: { value: 0.9 },
    dustY: { value: P0 + 0.5 },
    dust: { value: new THREE.Color(0x1d241f) },
    pulse: { value: 1 },
    time: { value: 0 },
  };

  const stone = new Geo(), glowGeo = new Geo(), waterGeo = [], fallsGeo = new Geo();
  const colliders = [];
  const spots = [];       // crystal / plant anchoring spots
  const glowSpots = [];   // glyph panels
  const capsule = (a, b, r) => colliders.push({ type: 'capsule', a: [r2(a[0]), r2(a[1]), r2(a[2])], b: [r2(b[0]), r2(b[1]), r2(b[2])], r: r2(r) });

  // ======================= plaza =======================
  const PL_R = 214;
  const seg = 64, sTone = tone(0.6);
  // stepped plinth: three wide ledges, then the deck, then a deep skirt into the basin floor
  const ledges = [[PL_R + 44, P0 - 8.2], [PL_R + 30, P0 - 4.6], [PL_R + 15, P0 - 1.4]];
  for (let i = 0; i < ledges.length; i++) {
    const [ro, ytop] = ledges[i], ri = i + 1 < ledges.length ? ledges[i + 1][0] : PL_R;
    annulus(stone, CX, CZ, ytop, ri, ro, seg, tone(0.62 - i * 0.1), true);
    loft(stone, CX, CZ, [{ y: ytop, r: ro }, { y: ytop - 2.9, r: ro + 1.2 }], seg, tone(0.42 + i * 0.03), { capTop: false });
    loft(stone, CX, CZ, [{ y: ytop - 2.4, r: ri }, { y: ytop - 0.2, r: ri }], seg, tone(0.5), { capTop: false });
  }
  annulus(stone, CX, CZ, P0, 0, PL_R, seg, tone(0.42), true);
  loft(stone, CX, CZ, [{ y: P0 - 0.2, r: PL_R }, { y: P0 - 26, r: PL_R + 6 }, { y: P0 - 46, r: PL_R + 8 }], seg, tone(0.4), { capTop: false, capBot: true });
  // pale inlay bands: concentric paving rings and radial ribs across the deck
  for (const [rr0, rr1, t] of [[100, 106, 0.86], [172, 178, 0.8], [196, 202, 0.74]]) annulus(stone, CX, CZ, P0 + 0.08, rr0, rr1, seg, tone(t), true);
  for (let k = 0; k < 16; k++) {
    const a0 = k / 16 * TAU + 0.06, x = CX + Math.cos(a0) * 150, z = CZ + Math.sin(a0) * 150;
    box(stone, x, P0 + 0.08, z, 92, 0.5, 3.2, -a0, tone(0.82), 0, 0, 0.01, rr);
  }
  // ---------- ring fountain ----------
  const FOUT = 88, FIN = 74, FLOOR = P0 - 2.6, FWATER = P0 + 0.05;
  loft(stone, CX, CZ, [{ y: P0 + 2.9, r: FOUT }, { y: P0 + 2.9, r: FIN }, { y: FLOOR - 0.6, r: FIN - 1 }], seg * 0.6, tone(0.56), { capTop: false });
  annulus(stone, CX, CZ, P0 + 2.9, FIN, FOUT, 48, tone(0.7), true);
  loft(stone, CX, CZ, [{ y: P0 + 3.4, r: FOUT + 0.8 }, { y: P0 + 2.9, r: FOUT + 1.4 }], 48, tone(0.62), { capTop: true });
  // carved crenellations around the rim
  for (let k = 0; k < 20; k++) {
    const a = k / 20 * TAU, x = CX + Math.cos(a) * (FOUT + 3.5), z = CZ + Math.sin(a) * (FOUT + 3.5);
    box(stone, x, P0 + 4.4, z, 7, 4.6, 6, -a, tone(0.66), 0, 0, 0.04, rr);
  }
  {
    const base = glowGeo.n;
    for (let k = 0; k <= 40; k++) {
      const a = k / 40 * TAU, cs = Math.cos(a), sn = Math.sin(a);
      glowGeo.v(CX + cs * (FOUT + 0.9), P0 + 1.2, CZ + sn * (FOUT + 0.9), [1, 1, 1]);
      glowGeo.v(CX + cs * (FOUT + 0.9), P0 + 2.4, CZ + sn * (FOUT + 0.9), [1, 1, 1]);
    }
    for (let k = 0; k < 40; k++) { const a = base + k * 2; glowGeo.q(a, a + 2, a + 3, a + 1); }
  }
  // central island with the mother crystal
  loft(stone, CX, CZ, [{ y: P0 + 5.4, r: 27 }, { y: FLOOR, r: 30 }, { y: FLOOR - 2, r: 31 }], 24, tone(0.62), { capTop: true });
  // stepped plinth stack rising out of the basin
  let yy = P0 + 5.3, rad = 26;
  for (let k = 0; k < 5; k++) {
    loft(stone, CX, CZ, [{ y: yy + 3.4, r: rad }, { y: yy, r: rad + 2.2 }], 16, tone(0.6 + k * 0.03), { capTop: true });
    yy += 3.4; rad *= 0.78;
    for (let c2 = 0; c2 < 4; c2++) {
      const a = c2 / 4 * TAU + 0.4 + k * 0.2;
      box(stone, CX + Math.cos(a) * (rad + 1.4), yy - 1.4, CZ + Math.sin(a) * (rad + 1.4), 3.2, 3.2, 3.2, -a, tone(0.42), 0, 0, 0.06, rr);
    }
  }
  spots.push({ x: CX, y: yy - 1, z: CZ, kind: 'mother', r: 13 });
  waterGeo.push({ shape: 'disc', cx: CX, cz: CZ, r: FIN - 1.6, y: FWATER, ri: 0 });
  {
    const base = glowGeo.n;
    for (let k = 0; k <= 48; k++) {
      const a = k / 48 * TAU, cs = Math.cos(a), sn = Math.sin(a);
      glowGeo.v(CX + cs * 150, P0 + 0.12, CZ + sn * 150, [1, 1, 1]);
      glowGeo.v(CX + cs * 158, P0 + 0.12, CZ + sn * 158, [1, 1, 1]);
    }
    for (let k = 0; k < 48; k++) {
      if (k % 6 === 5) continue;
      const a = base + k * 2; glowGeo.q(a, a + 2, a + 3, a + 1);
    }
  }


  // ---------- colonnade ----------
  const PILLAR_H = 74, ROW = 128, SIDES = 10;
  const toppled = new Set([2, 8]);
  const tops = {};
  for (let row = 0; row < 2; row++) {
    const z = CZ + (row ? ROW : -ROW);
    for (let i = 0; i < 5; i++) {
      const x = CX + (i - 2) * 84, id = row * 6 + i, broken = toppled.has(id);
      // base
      box(stone, x, P0 + 2.0, z, 27, 5.4, 27, 0, tone(0.44), 0, 0, 0.03, rr);
      box(stone, x, P0 + 5.2, z, 23, 2.0, 23, 0, tone(0.56), 0, 0, 0.03, rr);
      if (broken) {
        // toppled drums lying across the deck
        for (let k = 0; k < 4; k++) {
          const dx = x + (k - 1.5) * 11.5, dz = z + (row ? -26 : 26) * (k > 1 ? 1 : 0.55);
          loft(stone, dx, dz, [{ y: P0 + 0.2, r: 6.4 }, { y: P0 + 11.4, r: 6.0 }], 10, tone(0.55), { capTop: true, capBot: true });
          box(stone, dx, P0 + 0.15, dz, 13.5, 0.7, 13.5, 0.4 * k, tone(0.34), 0, 0, 0.02, rr);
        }
        spots.push({ x: x + 4, y: P0 + 0.6, z: z + (row ? -26 : 26), kind: 'crystal', r: 5 });
        continue;
      }
      const top = P0 + 6 + PILLAR_H * (0.86 + 0.16 * h3(i, row, 9));
      loft(stone, x, z, [
        { y: P0 + 6.2, r: 10.6 }, { y: P0 + 11, r: 9.4 }, { y: top - 22, r: 7.4 }, { y: top - 5, r: 7.9 },
      ], SIDES, tone(0.6), { capTop: false });
      // capital
      loft(stone, x, z, [{ y: top - 5, r: 8.0 }, { y: top - 2, r: 11 }, { y: top, r: 11 }], 8, tone(0.66), { capTop: true });
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * TAU + PI / 8;
        box(stone, x + Math.cos(a) * 9.6, top - 3.4, z + Math.sin(a) * 9.6, 3.6, 6.4, 3.6, -a, tone(0.7), 0, 0, 0.04, rr);
      }
      tops[`${row},${i}`] = top;
      capsule([x, P0, z], [x, top, z], 10.2);
      spots.push({ x: x + 13, y: P0 + 0.5, z: z + (row ? -11 : 11), kind: 'plant', r: 5 });
      spots.push({ x: x - 14, y: P0 + 0.5, z: z + (row ? 10 : -10), kind: 'crystal', r: 5 });
    }
  }
  // architraves + cross beams
  for (let row = 0; row < 2; row++) {
    const z = CZ + (row ? ROW : -ROW);
    for (let i = 0; i < 4; i++) {
      const a = tops[`${row},${i}`], b = tops[`${row},${i + 1}`];
      if (a == null || b == null || rr() < 0.18) continue;
      const x0 = CX + (i - 2) * 84, x1 = CX + (i - 1) * 84, y = (a + b) / 2 + 4.2, sx = x1 - x0 - 1;
      box(stone, (x0 + x1) / 2, y, z, sx, 8, 22, 0, tone(0.66), 0, 0, 0.03, rr);
      box(stone, (x0 + x1) / 2, y + 5.2, z, sx + 3, 2.2, 25, 0, tone(0.74), 0, 0, 0.02, rr);
      capsule([x0, y, z], [x1, y, z], 8);
      if (rr() < 0.5) glowSpots.push({ x: (x0 + x1) / 2, y, z: z + (row ? -11.6 : 11.6), sx: sx * 0.45, sy: 2.4, yaw: 0 });
    }
    for (let i = 1; i < 5; i += 3) {
      const a = tops[`0,${i}`], b = tops[`1,${i}`];
      if (a == null || b == null) continue;
      const x = CX + (i - 2) * 84;
      box(stone, x, (a + b) / 2 + 9.8, CZ, 6.5, 2.4, ROW * 2 - 14, 0, tone(0.5), 0, 0, 0.02, rr);
    }
  }

  // ---------- back walls with reliefs ----------
  for (let row = 0; row < 2; row++) {
    const z = CZ + (row ? ROW + 30 : -ROW - 30), sgn = row ? -1 : 1;
    for (let i = 0; i < 9; i++) {
      const x = CX + (i - 4) * 42;
      const h = 15 + 4 * h3(i, row, 3), broken = h3(i, row, 7) < 0.14;
      box(stone, x, P0 + h / 2, z, 40, h, 9, 0, tone(0.5), 0, 0, 0.05, rr);
      if (broken) {
        for (let k = 0; k < 3; k++) box(stone, x + (k - 1) * 9, P0 + 1.2, z + sgn * 7, 8, 2.6, 5, k * 0.6, tone(0.42), 0, 0, 0.2, rr);
        continue;
      }
      // pilasters and dark recessed panels
      box(stone, x - 19, P0 + h / 2 + 2, z - sgn * 6.4, 5.5, h + 4, 5, 0, tone(0.68), 0, 0, 0.03, rr);
      box(stone, x + 19, P0 + h / 2 + 2, z - sgn * 6.4, 5.5, h + 4, 5, 0, tone(0.68), 0, 0, 0.03, rr);
      box(stone, x, P0 + h - 2.5, z - sgn * 5.6, 36, 3.4, 3, 0, tone(0.72), 0, 0, 0.02, rr);
      box(stone, x, P0 + 5.5, z - sgn * 5.6, 36, 4, 3.2, 0, tone(0.44), 0, 0, 0.02, rr);
      // glyph band
      glowSpots.push({ x, y: P0 + h * 0.62, z: z - sgn * 5.1, sx: 20, sy: 5.2, yaw: 0 });
      // carved relief: stacks of small blocks in offset rows
      for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) {
        if (h3(i * 7 + gx, gy, row) < 0.28) continue;
        box(stone, x - 15 + gx * 10, P0 + 11 + gy * 6.2, z - sgn * 4.9, 8, 4.6, 1.4, (h3(gx, gy, i) - 0.5) * 0.2, tone(0.36 + h3(gx, gy, row) * 0.2), 0, 0, 0.1, rr);
      }
    }
    // wall ends
    for (const sd of [-1, 1]) {
      const x = CX + sd * 196;
      loft(stone, x, z, [{ y: P0 + 34, r: 10 }, { y: P0, r: 13 }], 8, tone(0.6), { capTop: true });
      capsule([x, P0, z], [x, P0 + 32, z], 12);
    }
  }

  // ---------- gateway arch (fly-through) ----------
  // local frame: U across the opening, V along the gate axis, Y up; the arch ring is laid voussoir by voussoir
  const archGate = (ax, az, yaw, broken, seed) => {
    const ar = rng(seed), ca = Math.cos(yaw), sa = Math.sin(yaw);
    const W = (u, v) => [ax + ca * u - sa * v, az + sa * u + ca * v];
    const qYaw = new THREE.Quaternion().setFromAxisAngle(AX_Y, -yaw);
    const B = (u, y, v, sx, sy, sz, t, rr2 = ar) => {
      const [x, z] = W(u, v);
      box(stone, x, y, z, sx, sy, sz, yaw, tone(t), 0, 0, 0.02, rr2);
    };
    const HALF = 56, TH = 13, DEPTH = 36, SPRING = P0 + 74, RISE = 30;
    // pylons
    for (const sd of [-1, 1]) {
      const u = sd * (HALF + 22);
      B(u, P0 - 4, 0, 52, 30, DEPTH + 12, 0.42);
      B(u, P0 + 0.5, 0, 46, 8, DEPTH + 6, 0.5);
      B(u, P0 + 40, 0, 42, 74, DEPTH, 0.54);
      B(u, P0 + 74, 0, 46, 6, DEPTH + 4, 0.62);
      B(u, P0 + 79, 0, 50, 6, DEPTH + 8, 0.68);
      for (let cy2 = 12; cy2 < 70; cy2 += 13) B(u, P0 + cy2, 0, 44, 1.8, DEPTH + 3, 0.36);
      // carved vertical flutes on the inward face
      for (let k = 0; k < 4; k++) B(u - sd * 18, P0 + 40, (k - 1.5) * 8.4, 6, 66, 5.4, 0.66 + 0.04 * k);
      // outward buttresses
      for (let k = 0; k < 2; k++) B(u + sd * 26, P0 + 30, (k ? 1 : -1) * 10, 12, 60, 12, 0.46);
      // corner urns
      for (const sv of [-1, 1]) {
        const [ux, uz] = W(u, sv * (DEPTH / 2 + 2));
        box(stone, ux, P0 + 90, uz, 9, 14, 9, yaw, tone(0.6), 0, 0, 0.06, ar);
        box(stone, ux, P0 + 98, uz, 12, 4, 12, yaw, tone(0.68), 0, 0, 0.04, ar);
      }
      const [cx2, cz2] = W(u, 0);
      capsule([cx2, P0 - 4, cz2], [cx2, P0 + 80, cz2], 21);
    }
    // arch ring: voussoirs along the ellipse, radii outward
    const N = broken ? 9 : 17, t0 = 0, t1 = broken ? PI * 0.58 : PI;
    const curve = (t) => [HALF * Math.cos(t), SPRING + RISE * Math.sin(t)];
    const radial = (t) => { const x = RISE * Math.cos(t), y = HALF * Math.sin(t), l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    const qz = new THREE.Quaternion();
    for (let i = 0; i < N; i++) {
      const ta = mix(t0, t1, i / N), tb = mix(t0, t1, (i + 1) / N), tm = (ta + tb) / 2;
      const pa = curve(ta), pb = curve(tb), [rx2, ry2] = radial(tm);
      const arc = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
      const cx2 = (pa[0] + pb[0]) / 2 + rx2 * TH * 0.5, cy2 = (pa[1] + pb[1]) / 2 + ry2 * TH * 0.5;
      const [wx, wz] = W(cx2, 0);
      const alpha = Math.atan2(ry2, rx2);
      qz.setFromAxisAngle(AX_Z, alpha);
      const q = qYaw.clone().multiply(qz);
      const key = Math.abs(tm - PI / 2) < (PI / N) * 0.6;
      const tous = key ? 0.72 : 0.58 + 0.1 * ar();
      boxQ(stone, wx, cy2, wz, TH * (key ? 1.25 : 1), arc * 1.02, DEPTH * (key ? 1.08 : 1), q, tone(tous), 0.015, ar);
      if (i % 2 === 0) capsule([wx, cy2, wz], [wx, cy2, wz], TH * 0.85);
      // carved fascia band down the face of the ring
      const [fx, fz] = W(cx2 + rx2 * (TH * 0.62), (i % 2 ? 1 : -1) * 0);
      boxQ(stone, fx, cy2 + ry2 * TH * 0.62, fz, 2.6, arc * 0.9, DEPTH + 2, q, tone(0.74), 0.01, ar);
    }
    // spandrel infill above the haunches so the gate reads as one mass
    for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) {
      const u = sd * (HALF + 12 + k * 22), yy = SPRING - 8 + k * 6;
      B(u, yy, 0, 22, 26, DEPTH - 6, 0.5 + k * 0.06);
    }
    // cornice along the top
    const [tx, tz] = W(0, 0), topY = SPRING + RISE + TH;
    box(stone, tx, topY + 5, tz, HALF * 2 + 34, 9, DEPTH + 4, yaw, tone(0.7), 0, 0, 0.02, ar);
    box(stone, tx, topY + 12, tz, HALF * 0.9, 7, DEPTH - 6, yaw, tone(0.6), 0, 0, 0.04, ar);
    // crest blocks riding the cornice, tallest at the middle
    for (let k = -3; k <= 3; k++) {
      if (broken && k > -1) continue;
      box(stone, tx - sa * k * 14, topY + 16 + (3 - Math.abs(k)) * 2.6, tz + ca * k * 14, 10, 5 + (3 - Math.abs(k)) * 5.4, DEPTH - 12, yaw, tone(0.66), 0, 0, 0.06, ar);
    }
    glowSpots.push({ x: tx, y: topY + 6, z: tz, sx: 46, sy: 2.6, yaw: yaw + PI / 2 });
    // steps through the gate + flanking urns on the deck
    for (let st = 0; st < 3; st++) box(stone, tx, P0 - 1.4 + st * 0.9, tz, HALF * 2 - 6, 2.4, 16 - st * 3.4, yaw, tone(0.42 + st * 0.05), 0, 0, 0.01, ar);
    if (broken) for (let k = 0; k < 12; k++) {
      const u = (ar() - 0.5) * HALF * 2.2, v = (ar() - 0.5) * 30, [x, z] = W(u, v);
      box(stone, x, P0 + 2 + ar() * 5, z, 6 + ar() * 9, 4 + ar() * 6, 6 + ar() * 8, ar() * PI, tone(0.45), ar() * 0.5, ar() * 0.4, 0.2, ar);
    }
  };
  archGate(CX + 198, CZ, PI / 2, false, 17);
  archGate(CX - 202, CZ, PI / 2, true, 29);

  // ---------- idol faces ----------
  const idol = (ix, iz, yaw, s, s1) => {
    const ir = rng(s1), ca = Math.cos(yaw), sa = Math.sin(yaw);
    const at = (lx, ly, lz, sx, sy, sz, t, pitch = 0) => {
      const x = ix + ca * lx - sa * lz, z = iz + sa * lx + ca * lz;
      box(stone, x, ly, z, sx, sy, sz, yaw + (ir() - 0.5) * 0.03, tone(t), pitch, 0, 0.02, ir);
    };
    const base = P0;
    at(0, base + 5.5 * s, 0, 22 * s, 11 * s, 20 * s, 0.44);
    at(0, base + 12.5 * s, 0, 18 * s, 3.4 * s, 17 * s, 0.5);
    // head block
    at(0, base + 24 * s, 0, 16 * s, 20 * s, 15 * s, 0.6);
    // brow
    at(0, base + 31 * s, 1.6 * s, 17.4 * s, 3.2 * s, 6.4 * s, 0.7);
    // eyes (glowing recesses)
    for (const sd of [-1, 1]) {
      at(sd * 4.6 * s, base + 27.6 * s, 7.4 * s, 4.6 * s, 2.6 * s, 1.6 * s, 0.2);
      glowSpots.push({ x: ix + ca * sd * 4.6 * s - sa * 7.6 * s, y: base + 27.6 * s, z: iz + sa * sd * 4.6 * s + ca * 7.6 * s, sx: 3.6 * s, sy: 1.9 * s, yaw: yaw + PI / 2 });
    }
    // nose + cheeks
    at(0, base + 24 * s, 7 * s, 3.6 * s, 9 * s, 3.4 * s, 0.52, 0.06);
    for (const sd of [-1, 1]) at(sd * 6.4 * s, base + 22.5 * s, 5.4 * s, 3 * s, 6 * s, 4 * s, 0.5);
    // mouth with teeth
    at(0, base + 17 * s, 6.6 * s, 11 * s, 3.4 * s, 2.4 * s, 0.18);
    for (let k = -2; k <= 2; k++) at(k * 2.2 * s, base + 17 * s, 7.6 * s, 1.5 * s, 2.8 * s, 1.2 * s, 0.55);
    // headdress tiers
    for (let k = 0; k < 3; k++) at(0, base + (35 + k * 3.2) * s, -0.5 * s, (17 + k * 2.4) * s, 3 * s, (14 + k * 1.6) * s, 0.62 + k * 0.05);
    for (const sd of [-1, 1]) at(sd * 9.4 * s, base + 25 * s, -1 * s, 2.6 * s, 9 * s, 8 * s, 0.52);
    capsule([ix, P0, iz], [ix, P0 + 26 * s, iz], 12 * s);
    spots.push({ x: ix + ca * 8 * s, y: base + 5.6 * s, z: iz + sa * 8 * s, kind: 'plant', r: 4 });
  };
  const IDOLS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  IDOLS.forEach(([sx2, sz2], i) => {
    const d = 196;
    const ang = Math.atan2(sz2, sx2);
    const ix = CX + Math.cos(ang) * d, iz = CZ + Math.sin(ang) * d;
    idol(ix, iz, ang + PI, 1.55 + 0.18 * h3(i, 2, 5), 100 + i * 13);
  });

  // ---------- waterfalls ----------
  const falls = [];
  const fallSites = [[PI * 0.82, 1.0], [PI * 1.42, 1.15], [PI * 0.18, 0.92]];
  fallSites.forEach(([ang, k], fi) => {
    const fr = rng(600 + fi * 31);
    const ca = Math.cos(ang), sa = Math.sin(ang), RIN = 296, ROUT = 352;
    const poolX = CX + ca * RIN, poolZ = CZ + sa * RIN;
    let gmax = -1e9;
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; gmax = Math.max(gmax, ground(poolX + Math.cos(a) * 26, poolZ + Math.sin(a) * 26)); }
    const poolTop = gmax + 3.2, wY = poolTop - 1.2;
    // basin ring on the floor
    loft(stone, poolX, poolZ, [{ y: poolTop, r: 34 }, { y: poolTop - 1.6, r: 33 }, { y: poolTop - 12, r: 35 }], 26, tone(0.5), { capTop: false, capBot: true });
    annulus(stone, poolX, poolZ, poolTop, 27, 34, 26, tone(0.66), true);
    loft(stone, poolX, poolZ, [{ y: poolTop - 1.4, r: 27 }, { y: poolTop - 3.4, r: 27 }], 26, tone(0.42), { capTop: false });
    waterGeo.push({ shape: 'disc', cx: poolX, cz: poolZ, r: 26.4, y: wY, ri: 0 });
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + 0.3, x = poolX + Math.cos(a) * 37, z = poolZ + Math.sin(a) * 37;
      box(stone, x, poolTop - 1.4, z, 7, 5, 7, -a, tone(0.44), 0, 0, 0.06, fr);
    }
    // aqueduct gate: two stepped pylons and a lintel, the water pouring from its face
    let rimTop = -1e9;
    for (let i = 0; i < 9; i++) {
      const a = ang + (i / 8 - 0.5) * 0.42;
      rimTop = Math.max(rimTop, ground(CX + Math.cos(a) * ROUT, CZ + Math.sin(a) * ROUT));
    }
    const topY = Math.max(rimTop + 6 * k, wY + 56 * k), footY = wY - 16;
    const PX = (u) => [CX + ca * ROUT - sa * u, CZ + sa * ROUT + ca * u];
    for (const sd of [-1, 1]) {
      const [px2, pz2] = PX(sd * 50);
      let y = footY;
      while (y < topY - 6) {
        const hh = Math.min(14 + fr() * 6, topY - 6 - y), t = clamp((y - footY) / (topY - footY));
        const w0 = 30 * (1 + 0.35 * (1 - t));
        box(stone, px2, y + hh / 2, pz2, w0, hh + 0.3, 34 * (1 + 0.3 * (1 - t)), ang, tone(0.42 + t * 0.2), 0, 0, 0.03, fr);
        box(stone, px2, y + hh / 2, pz2, w0 * 0.72, hh * 1.02, 37 * (1 + 0.3 * (1 - t)), ang, tone(0.52 + t * 0.16), 0, 0, 0.04, fr);
        y += hh;
      }
      box(stone, px2, topY - 2, pz2, 38, 8, 42, ang, tone(0.66), 0, 0, 0.02, fr);
      capsule([px2, footY, pz2], [px2, topY, pz2], 19);
      // broken crest on one pylon
      if (sd > 0) for (let c2 = 0; c2 < 3; c2++) box(stone, px2 - sa * (c2 - 1) * 9, topY + 5, pz2 + ca * (c2 - 1) * 9, 9, 8 + fr() * 8, 12, ang, tone(0.6), 0, 0, 0.15, fr);
      for (let b = 0; b < 2; b++) {
        const [bx3, bz3] = PX(sd * 50 - ca * 20 - sa * (b ? 16 : -16) * -1);
        box(stone, bx3, footY + 20, bz3, 22, 34, 26, ang + (fr() - 0.5) * 0.4, tone(0.4), 0, 0, 0.12, fr);
      }
    }
    const [lx3, lz3] = PX(0);
    box(stone, lx3, topY + 4, lz3, 128, 16, 30, ang, tone(0.62), 0, 0, 0.02, fr);
    box(stone, lx3, topY + 13, lz3, 136, 5, 34, ang, tone(0.7), 0, 0, 0.02, fr);
    for (let c3 = -2; c3 <= 2; c3++) box(stone, lx3 - sa * c3 * 22, topY + 18, lz3 + ca * c3 * 22, 14, 8 + (2 - Math.abs(c3)) * 4, 24, ang, tone(0.66), 0, 0, 0.08, fr);
    // spout block under the lintel
    const [sx3, sz3] = PX(0);
    box(stone, sx3 + ca * -6, topY - 2, sz3 + sa * -6, 26, 7, 22, ang, tone(0.72), 0, 0, 0.02, fr);
    capsule([lx3 - sa * 46, topY + 4, lz3 + ca * 46], [lx3 + sa * 46, topY + 4, lz3 - ca * 46], 15);
    // chunky rock masses tying the pylons into the rim slope
    for (let i = 0; i < 5; i++) {
      const u = (fr() - 0.5) * 150, out2 = 22 + fr() * 40;
      const [rx3, rz3] = PX(u);
      const gx = rx3 + ca * out2, gz = rz3 + sa * out2, gy = ground(gx, gz);
      const sc2 = 12 + fr() * 20;
      box(stone, gx, gy + sc2 * 0.2, gz, sc2 * 1.6, sc2 * (1.1 + fr() * 0.8), sc2 * 1.4, ang + (fr() - 0.5) * 0.6, tone(0.32 + fr() * 0.2), (fr() - 0.5) * 0.3, (fr() - 0.5) * 0.3, 0.22, fr);
    }
    // water ribbon: from the spout, bulging inward, into the pool
    const top = [sx3 + ca * -14, topY - 6, sz3 + sa * -14], bot = [poolX + ca * 6, wY, poolZ + sa * 6];
    const path = [];
    for (let i = 0; i <= 1; i += 1 / 24) {
      const t = i, inward = Math.sin(t * PI * 0.5) * 10;
      path.push([mix(top[0], bot[0], t) - ca * inward, mix(top[1], bot[1], t), mix(top[2], bot[2], t) - sa * inward]);
    }
    falls.push({ path, width: 34 * k, side: [-sa, 0, ca], speed: 1.2 + 0.3 * fr(), phase: fr() });
    // spray + motes at the base
    for (let i = 0; i < 3; i++) spots.push({ x: poolX + (fr() - 0.5) * 30, y: wY, z: poolZ + (fr() - 0.5) * 30, kind: 'spray', r: 12 });
    for (let i = 0; i < 6; i++) {
      const a = fr() * TAU, d = 30 + fr() * 40;
      spots.push({ x: poolX + Math.cos(a) * d, y: wY + 4, z: poolZ + Math.sin(a) * d, kind: 'mote', r: 26 });
    }
    for (let i = 0; i < 5; i++) {
      const a = fr() * TAU, d = 44 + fr() * 26, x = poolX + Math.cos(a) * d, z = poolZ + Math.sin(a) * d;
      spots.push({ x, y: ground(x, z) + 0.4, z, kind: i < 3 ? 'crystal' : 'plant', r: 6 });
    }
  });

  // build the water ribbons into one geometry
  for (const f of falls) {
    const { path, side, width } = f, N = path.length, M = 6, base = fallsGeo.n;
    for (let i = 0; i < N; i++) {
      const v = i / (N - 1), w = width * (1 + 0.25 * Math.sin(v * 3.0)) * (0.7 + 0.5 * v);
      for (let j = 0; j <= M; j++) {
        const u = j / M - 0.5, p = path[i];
        const x = p[0] + side[0] * u * w, z = p[2] + side[2] * u * w, y = p[1] + Math.sin(u * PI) * 1.2;
        fallsGeo.v(x, y, z, [u + 0.5, v, width > 0 ? f.phase : 0]);
      }
    }
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < M; j++) {
      const a = base + i * (M + 1) + j, b = a + 1, c = a + M + 1, d = c + 1;
      fallsGeo.q(a, c, d, b);
    }
  }

  // ---------- ground: half-buried slabs around the plinth ----------
  for (let i = 0; i < 14; i++) {
    const a = rr() * TAU, d = 252 + rr() * 90, x = CX + Math.cos(a) * d, z = CZ + Math.sin(a) * d;
    const s0 = 7 + rr() * 12, y = ground(x, z);
    box(stone, x, y - s0 * 0.12, z, s0 * (1.6 + rr()), s0 * (0.5 + rr() * 0.4), s0 * (1.1 + rr() * 0.8), rr() * PI, tone(0.44 + rr() * 0.3), (rr() - 0.5) * 0.5, (rr() - 0.5) * 0.5, 0.25, rr);
  }

  // ---------- props: crystals, plants ----------
  // spread extra clusters across the plaza, the steps and the basin floor near the terrace falls
  for (let i = 0; i < 40; i++) {
    const a = rr() * TAU, d = 100 + rr() * 300;
    const x = CX + Math.cos(a) * d, z = CZ + Math.sin(a) * d;
    const nearPlaza = d < PL_R + 30;
    const y = nearPlaza ? P0 + 0.2 : ground(x, z);
    spots.push({ x, y, z, kind: rr() < 0.62 ? 'crystal' : 'plant', r: 9 + rr() * 8 });
  }
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * TAU + 0.13, d = 176 + rr() * 12;
    spots.push({ x: CX + Math.cos(a) * d, y: P0 + 0.2, z: CZ + Math.sin(a) * d, kind: 'crystal', r: 4 });
  }

  const cluster = (kind) => {
    const out = [];
    for (const s of spots) {
      if (s.kind !== kind) continue;
      const n = kind === 'mother' ? 26 : 3 + Math.floor(rr() * 4);
      for (let i = 0; i < n; i++) {
        const a = rr() * TAU, d = rr() * s.r * 0.5;
        const sc = kind === 'mother' ? 4.5 + rr() * 5.5 : 1.3 + rr() * 3.0;
        out.push({
          x: s.x + Math.cos(a) * d, y: s.y + (rr() - 0.3) * 0.8, z: s.z + Math.sin(a) * d,
          sx: sc * (0.6 + rr() * 0.5), sy: sc * (1.6 + rr() * 1.6), sz: sc * (0.6 + rr() * 0.5),
          rx: (rr() - 0.5) * 0.85, ry: rr() * TAU, rz: (rr() - 0.5) * 0.85, tone: rr(),
        });
      }
    }
    return out;
  };
  const crystalSpots = cluster('crystal'), mother = cluster('mother');
  const plantSpots = cluster('plant');

  // ---------- glyph panels (emissive) ----------
  for (const gs of glowSpots) box(glowGeo, gs.x, gs.y, gs.z, gs.sx, gs.sy, 0.7, gs.yaw, flatTone([1, 1, 1]), 0, 0, 0, rr);
  // glyphs scrolled along the arch face and wall bands
  for (let i = 0; i < 22; i++) {
    const a = 176, ang = i / 22 * TAU;
    box(glowGeo, CX + Math.cos(ang) * a, P0 + 0.35, CZ + Math.sin(ang) * a, 3.2, 0.5, 8, -ang, flatTone([1, 1, 1]), 0, 0, 0, rr);
  }

  // ======================= meshes =======================
  const group = new THREE.Group(); group.name = 'region-sunken';
  const stoneMat = stoneMaterial(U);
  const stoneMesh = new THREE.Mesh(stone.geometry(), stoneMat);
  stoneMesh.castShadow = stoneMesh.receiveShadow = true; stoneMesh.name = 'sunken-stone';
  group.add(stoneMesh);

  const glyphMat = emissiveMaterial(U, 0x3fdcc4, 1.35);
  const glyphMesh = new THREE.Mesh(glowGeo.geometry(), glyphMat); glyphMesh.name = 'sunken-glyphs';
  group.add(glyphMesh);

  // crystals (teal + gold) and glowing plants
  const shard = shardGeometry(), plantG = plantGeometry();
  const instanced = (geo, mat, list, name) => {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    im.name = name; im.frustumCulled = false;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    list.forEach((it, i) => {
      e.set(it.rx, it.ry, it.rz); q.setFromEuler(e); v.set(it.x, it.y, it.z); s.set(it.sx, it.sy, it.sz);
      m.compose(v, q, s); im.setMatrixAt(i, m);
    });
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
    return im;
  };
  const teal = crystalSpots.filter((c) => c.tone < 0.72), gold = crystalSpots.filter((c) => c.tone >= 0.72);
  const tealMat = emissiveMaterial(U, 0x1ec9b0, 0.72), goldMat = emissiveMaterial(U, 0xe89b3a, 0.62), plantMat = emissiveMaterial(U, 0x5fbf62, 0.5);
  tealMat.flatShading = true; goldMat.flatShading = true;
  const tealMesh = instanced(shard, tealMat, teal, 'sunken-crystal-teal');
  const goldMesh = instanced(shard, goldMat, gold, 'sunken-crystal-gold');
  const plantMesh = instanced(plantG, plantMat, plantSpots, 'sunken-plants');
  const motherMesh = instanced(shard, emissiveMaterial(U, 0x2fd8bc, 0.95), mother, 'sunken-mother');

  // ---------- water ----------
  const waterGeos = waterGeo.map((w) => {
    const g = new THREE.CircleGeometry(w.r, 40);
    g.rotateX(-PI / 2); g.translate(w.cx, w.y, w.cz);
    return g;
  });
  const waterMat = waterMaterial(U);
  const waterMesh = new THREE.Mesh(mergeGeos(waterGeos), waterMat);
  waterMesh.name = 'sunken-water'; waterMesh.renderOrder = 2;
  group.add(waterMesh);

  const fallMat = fallMaterial(U);
  const fallsGeom = fallsGeo.geometry();
  {
    const vc = fallsGeo.c.length / 3, uv = new Float32Array(vc * 2), ph = new Float32Array(vc);
    for (let i = 0; i < vc; i++) { uv[i * 2] = fallsGeo.c[i * 3]; uv[i * 2 + 1] = fallsGeo.c[i * 3 + 1]; ph[i] = fallsGeo.c[i * 3 + 2]; }
    fallsGeom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    fallsGeom.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  }
  const fallsMesh = new THREE.Mesh(fallsGeom, fallMat);
  fallsMesh.name = 'sunken-falls'; fallsMesh.frustumCulled = false; fallsMesh.renderOrder = 3;
  group.add(fallsMesh);

  // ---------- light shafts ----------
  const shaftGeo = new Geo();
  const shafts = [];
  const shaftSites = [
    [CX + 30, CZ - 40, 260, 30], [CX - 150, CZ + 80, 225, 26], [CX + 160, CZ + 30, 240, 24],
    [CX - 40, CZ - 170, 215, 22], [CX - 280, CZ - 40, 300, 36],
  ];
  for (const [sx, sz, top, rad] of shaftSites) {
    const gy = ground(sx, sz);
    const segs = 12, base = shaftGeo.n, tilt = 0.08;
    for (let i = 0; i <= 4; i++) {
      const t = i / 4, y = mix(top + P0, gy, t), r = mix(rad * 0.5, rad * 2.1, t * t * 0.9 + t * 0.35);
      const ox = (1 - t) * tilt * 40;
      for (let s = 0; s < segs; s++) {
        const a = s / segs * TAU;
        shaftGeo.v(sx + ox + Math.cos(a) * r, y, sz + ox * 0.4 + Math.sin(a) * r, [t, 1, 0]);
      }
    }
    for (let i = 0; i < 4; i++) for (let s = 0; s < segs; s++) {
      const a = base + i * segs + s, b = base + i * segs + (s + 1) % segs;
      shaftGeo.q(a, b, b + segs, a + segs);
    }
    shafts.push({ top, rad });
  }
  const shaftMat = shaftMaterial(U);
  const shaftGeom = shaftGeo.geometry();
  {
    const n0 = shaftGeo.c.length / 3, t = new Float32Array(n0);
    for (let i = 0; i < n0; i++) t[i] = shaftGeo.c[i * 3];
    shaftGeom.setAttribute('aCol', new THREE.BufferAttribute(t, 1));
  }
  const shaftMesh = new THREE.Mesh(shaftGeom, shaftMat);
  shaftMesh.name = 'sunken-shafts'; shaftMesh.frustumCulled = false; shaftMesh.renderOrder = 4;
  group.add(shaftMesh);

  // ---------- spray + motes (points) ----------
  const spray = pointCloud(spots.filter((s) => s.kind === 'spray'), 70, { size: 3.0, rise: 24, spread: 13, colA: [0.5, 0.86, 0.84], colB: [0.95, 0.98, 0.95] });
  const moteSpots = spots.filter((s) => s.kind === 'mote');
  for (const s of spots) if (s.kind !== 'mote' && s.kind !== 'spray') moteSpots.push({ ...s, r: 10 });
  const haloSpots = [];
  for (const sp of spots) {
    if (sp.kind === 'crystal') haloSpots.push({ x: sp.x, y: sp.y + 3, z: sp.z, r: sp.r * 0.4 });
    else if (sp.kind === 'mother') haloSpots.push({ x: sp.x, y: sp.y + 9, z: sp.z, r: 6 });
  }
  for (const sp of spots) if (sp.kind === 'spray') haloSpots.push({ x: sp.x, y: sp.y + 5, z: sp.z, r: 8 });
  const halos = pointCloud(haloSpots, 2, { size: 16, rise: 2.5, spread: 3.4, colA: [0.1, 0.55, 0.48], colB: [0.55, 0.3, 0.08] });
  group.add(halos);
  const motes = pointCloud(moteSpots, 13, { size: 0.62, rise: 10, spread: 7, colA: [0.22, 0.95, 0.78], colB: [1.0, 0.72, 0.32] });
  group.add(spray, motes);

  let tris = 0, calls = 0, points = 0;
  group.traverse((o) => {
    if (o.isMesh) {
      calls++;
      const g = o.geometry, n = g.index ? g.index.count : g.attributes.position.count;
      tris += (n / 3) * (o.isInstancedMesh ? o.count : 1);
    }
    if (o.isPoints) { calls++; points += o.geometry.attributes.position.count; }
  });
  const stats = { tris: Math.round(tris), calls, points, buildMs: +((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0).toFixed(1), floor: +floorMax.toFixed(1), deck: +P0.toFixed(1) };

  scene.add(group);
  if (typeof window !== 'undefined') window.__sunken = { group, colliders, stats, U };

  // ======================= contract =======================
  const center = new THREE.Vector3(CX, P0, CZ);
  const dist = (p) => Math.hypot(p.x - CX, p.z - CZ);
  let visible = true;
  const set = (o, v) => { if (o) o.visible = v; };

  const api = {
    update(dt, time) {
      U.time.value = time;
      U.pulse.value = 0.86 + 0.2 * Math.sin(time * 1.35) + 0.05 * Math.sin(time * 3.7);
      waterMat.uniforms.uTime.value = time;
      fallMat.uniforms.uTime.value = time;
      if (motes.visible) motes.material.uniforms.uTime.value = time;
      if (halos.visible) halos.material.uniforms.uTime.value = time;
      if (spray.visible) spray.material.uniforms.uTime.value = time;
      if (shaftMesh.visible) shaftMat.uniforms.uTime.value = time;
    },
    cull(camPos) {
      const d = dist(camPos);
      visible = d < 3200;
      set(stoneMesh, visible); set(glyphMesh, visible); set(waterMesh, d < 3000); set(fallsMesh, d < 3400);
      set(shaftMesh, d < 2600);
      set(tealMesh, d < 2600); set(goldMesh, d < 2600); set(motherMesh, d < 2600); set(plantMesh, d < 1300);
      set(motes, d < 1100); set(spray, d < 1500); set(halos, d < 2400);
    },
    colliders,
    stats,
  };
  if (typeof window !== 'undefined') window.__sunken.api = api;
  return api;
}


// ---------- shader materials ----------
const VERT_WITH_FOG = `#include <fog_pars_vertex>
varying vec3 vW;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vW = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

function waterMaterial() {
  return new THREE.ShaderMaterial({
    name: 'sunken-water', fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color(0x123b3a) },
      uSheen: { value: new THREE.Color(0xa8f0dc) },
      uGlow: { value: new THREE.Color(0xffe2ae) },
    }]),
    vertexShader: VERT_WITH_FOG,
    fragmentShader: `#include <common>
#include <fog_pars_fragment>
uniform float uTime; uniform vec3 uDeep, uSheen, uGlow;
varying vec3 vW;
void main() {
  vec2 p = vW.xz;
  float w1 = sin(p.x * 0.055 + uTime * 0.55 + sin(p.y * 0.041 - uTime * 0.31) * 2.2);
  float w2 = sin(p.y * 0.073 - uTime * 0.42 + sin(p.x * 0.033 + uTime * 0.23) * 1.9);
  float w3 = sin((p.x + p.y) * 0.16 + uTime * 0.9) * 0.5;
  vec3 nrm = normalize(vec3(w1 * 0.05 + w3 * 0.03, 1.0, w2 * 0.055 - w1 * 0.025));
  vec3 V = normalize(cameraPosition - vW);
  float fres = pow(1.0 - clamp(dot(nrm, V), 0.0, 1.0), 3.0);
  vec3 L = normalize(vec3(0.42, 0.6, 0.36));
  float spec = pow(max(dot(reflect(-L, nrm), V), 0.0), 28.0);
  float band = smoothstep(0.6, 1.0, sin(p.x * 0.21 + p.y * 0.16 + uTime * 0.75 + w1 * 1.7) * 0.5 + 0.5);
  vec3 c = mix(uDeep, uSheen, fres * 0.85 + 0.26) + uGlow * spec * 1.4 + uSheen * band * 0.1;
  float a = mix(0.8, 0.96, fres);
  gl_FragColor = vec4(c, a);
  #include <fog_fragment>
}`,
  });
}

function fallMaterial() {
  return new THREE.ShaderMaterial({
    name: 'sunken-falls', fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 },
      uCol: { value: new THREE.Color(0xbfeee4) },
      uFoam: { value: new THREE.Color(0xfff3d6) },
    }]),
    vertexShader: `#include <fog_pars_vertex>
attribute float aPhase;
varying vec2 vUv; varying vec3 vW; varying float vPh;
uniform float uTime;
void main() {
  vUv = uv; vPh = aPhase;
  vec3 p = position;
  p.x += sin(uv.y * 5.0 + uTime * 2.2 + aPhase * 6.28) * 0.9 * (0.4 + uv.y);
  p.z += cos(uv.y * 4.0 + uTime * 1.7 + aPhase * 4.0) * 0.7 * (0.4 + uv.y);
  vW = (modelMatrix * vec4(p, 1.0)).xyz;
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `#include <common>
#include <fog_pars_fragment>
uniform float uTime; uniform vec3 uCol, uFoam;
varying vec2 vUv; varying vec3 vW; varying float vPh;
` + GLSL_HASH + `
void main() {
  float y = vUv.y;
  float t = uTime * (1.05 + vPh * 0.5);
  float s1 = syN(vec3(vUv.x * 9.0, y * 6.0 - t * 1.7, vPh * 4.0));
  float s2 = syN(vec3(vUv.x * 26.0 + 2.0, y * 15.0 - t * 2.9, vPh * 7.0 + 5.0));
  float streak = s1 * 0.65 + s2 * 0.45;
  float edge = smoothstep(0.0, 0.28, min(vUv.x, 1.0 - vUv.x));
  float head = smoothstep(0.0, 0.1, y) * smoothstep(1.02, 0.78, y);
  float foam = smoothstep(0.62, 1.0, y);
  float a = (0.3 + 0.72 * streak) * edge * head;
  a = clamp(a + foam * edge * 0.5 * (0.6 + 0.4 * s2), 0.0, 0.92);
  vec3 c = mix(uCol, uFoam, clamp(streak * 0.8 + foam * 0.7, 0.0, 1.0));
  gl_FragColor = vec4(c, a);
  #include <fog_fragment>
}`,
  });
}

const VERT_SHAFT = `
attribute float aCol;
uniform float uTime;
varying float vT; varying vec3 vW; varying vec3 vN;
void main() {
  vec3 p = position;
  float t = aCol;
  p.x += sin(uTime * 0.35 + t * 4.0) * 1.6 * t;
  p.z += cos(uTime * 0.29 + t * 3.0) * 1.6 * t;
  vT = t; vN = normalize(mat3(modelMatrix) * normal);
  vW = (modelMatrix * vec4(p, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

function shaftMaterial() {
  return new THREE.ShaderMaterial({
    name: 'sunken-shafts', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uTime: { value: 0 }, uWarm: { value: new THREE.Color(0xffe3b0) }, uCool: { value: new THREE.Color(0xfff6e0) }, uK: { value: 0.17 } },
    vertexShader: VERT_SHAFT,
    fragmentShader: `uniform vec3 uWarm, uCool; uniform float uTime, uK;
varying float vT; varying vec3 vW; varying vec3 vN;
void main() {
  vec3 V = normalize(cameraPosition - vW);
  float edge = pow(1.0 - abs(dot(normalize(vN), V)), 2.6);
  float fade = smoothstep(0.0, 0.42, vT) * smoothstep(1.05, 0.72, vT);
  float flick = 0.82 + 0.18 * sin(uTime * 0.6 + vT * 7.0);
  vec3 c = mix(uWarm, uCool, vT * 0.6);
  gl_FragColor = vec4(c, edge * fade * uK * flick);
}`,
  });
}

const VERT_POINTS = `
attribute vec3 aBase; attribute vec4 aRnd; attribute float aPhase; attribute float aSize; attribute vec3 aCol;
uniform float uTime, uRise, uSpread;
varying vec3 vC; varying float vA;
void main() {
  float sp = 0.09 + aRnd.x * 0.13;
  float t = fract(uTime * sp + aPhase);
  vec3 p = aBase;
  p.y += t * uRise * (0.4 + aRnd.y);
  float sw = uTime * (0.3 + aRnd.z * 0.6) + aPhase * 6.283;
  float rr = uSpread * (0.25 + aRnd.w) * (0.3 + t);
  p.x += sin(sw) * rr;
  p.z += cos(sw * 0.83 + 1.3) * rr;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aSize * 620.0 / max(-mv.z, 1.0), 1.0, 64.0);
  vA = sin(t * 3.14159) * (0.5 + 0.5 * aRnd.x);
  vC = aCol;
}`;

function pointCloud(spots, per, opts) {
  const n = spots.length * per;
  const base = new Float32Array(n * 3), rnd = new Float32Array(n * 4), ph = new Float32Array(n), size = new Float32Array(n), cc = new Float32Array(n * 3);
  const a = col(opts.colA), b = col(opts.colB);
  let k = 0;
  for (const s of spots) for (let i = 0; i < per; i++, k++) {
    base[k * 3] = s.x + (Math.random() - 0.5) * s.r; base[k * 3 + 1] = s.y + Math.random() * 2; base[k * 3 + 2] = s.z + (Math.random() - 0.5) * s.r;
    for (let j = 0; j < 4; j++) rnd[k * 4 + j] = Math.random();
    ph[k] = Math.random(); size[k] = opts.size * (0.5 + Math.random());
    const m = Math.random();
    cc[k * 3] = mix(a[0], b[0], m); cc[k * 3 + 1] = mix(a[1], b[1], m); cc[k * 3 + 2] = mix(a[2], b[2], m);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3));
  g.setAttribute('aBase', new THREE.BufferAttribute(base, 3));
  g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));
  g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aCol', new THREE.BufferAttribute(cc, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(spots.length ? spots[0].x : 0, 0, spots.length ? spots[0].z : 0), 1200);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uTime: { value: 0 }, uRise: { value: opts.rise }, uSpread: { value: opts.spread } },
    vertexShader: VERT_POINTS,
    fragmentShader: `varying vec3 vC; varying float vA;
void main() { float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.02, r); gl_FragColor = vec4(vC * a * vA, a * vA); }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return pts;
}

function mergeGeos(list) {
  let vc = 0, ic = 0;
  for (const g of list) { vc += g.attributes.position.count; ic += g.index ? g.index.count : 0; }
  const pos = new Float32Array(vc * 3), nrm = new Float32Array(vc * 3), idx = new Uint32Array(ic);
  let vo = 0, io = 0;
  for (const g of list) {
    const p = g.attributes.position, nn = g.attributes.normal, gi = g.index;
    pos.set(p.array, vo * 3);
    if (nn) nrm.set(nn.array, vo * 3);
    for (let i = 0; i < gi.count; i++) idx[io + i] = gi.array[i] + vo;
    vo += p.count; io += gi.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

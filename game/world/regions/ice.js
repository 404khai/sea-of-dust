import * as THREE from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { WIND_DIR, SUN_DIR } from '../atmosphere.js';

// White Waste: a wind-scoured ice basin. Crystalline arches to fly through, fields of blue shards,
// rows of fractured pressure ice, an ice cap on the east mesa with a glacier tongue spilling over
// the wall, three frozen airship wrecks and a permanent low blizzard.
// Everything procedural: deterministic seeds, faceted lofts, colliders in world space.

const PI = Math.PI, TAU = PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const cmix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rngFor = (seed) => { let s = (seed * 2654435761) >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const noise = (seed) => { const s = new SimplexNoise({ random: rngFor(seed * 977 + 31) }); const f = (x, y, z) => s.noise3d(x, y, z); f.fbm = (x, y, z, o = 3) => { let a = 0, fr = 1, w = 0.55; for (let i = 0; i < o; i++, fr *= 2.07, w *= 0.5) a += w * s.noise3d(x * fr + i * 5.3, y * fr, z * fr); return a; }; return f; };

// palette: the whole region lives between these five values
const PALE = [0.45, 0.68, 0.92], ICE_HI = [0.22, 0.47, 0.76], ICE_LO = [0.035, 0.13, 0.28], ICE_DEEP = [0.01, 0.04, 0.11];
const SNOW_HI = [0.8, 0.9, 0.98], SNOW_LO = [0.42, 0.6, 0.76];
const WOOD_HI = [0.34, 0.43, 0.5], WOOD_LO = [0.05, 0.09, 0.13];
const CANVAS_HI = [0.46, 0.6, 0.72], CANVAS_LO = [0.14, 0.22, 0.3];

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _out = [0, 0, 0];
const face = (a, b, c, d) => new THREE.Vector3().subVectors(c, a).cross(new THREE.Vector3().subVectors(d, b)).normalize();

// ---------- geometry accumulator ----------
class Geo {
  constructor() { this.p = []; this.c = []; this.i = []; }
  get n() { return this.p.length / 3; }
  get empty() { return !this.i.length; }
  v(x, y, z, c) { this.p.push(x, y, z); this.c.push(c[0], c[1], c[2]); return this.n - 1; }
  t(a, b, c) { this.i.push(a, b, c); }
  q(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  add(o, m) {
    const base = this.n, v = new THREE.Vector3();
    for (let k = 0; k < o.p.length; k += 3) { v.set(o.p[k], o.p[k + 1], o.p[k + 2]); if (m) v.applyMatrix4(m); this.p.push(v.x, v.y, v.z); }
    for (let k = 0; k < o.c.length; k++) this.c.push(o.c[k]);
    for (let k = 0; k < o.i.length; k++) this.i.push(o.i[k] + base);
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.n > 65535) g.setIndex(new THREE.Uint32BufferAttribute(this.i, 1)); else g.setIndex(new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
}

// ice surface colour: up-facing pale, sides mid blue, undersides deep, with height-driven AO
function iceTint(x, y, z, up, rand, ao = 1, out = _out) {
  const t = clamp(up * 0.5 + 0.5);
  const shade = clamp(t * 0.85 + 0.15 * rand);
  let r = mix(ICE_LO[0], PALE[0], shade), g = mix(ICE_LO[1], PALE[1], shade), b = mix(ICE_LO[2], PALE[2], shade);
  if (t < 0.5) { const k = (0.5 - t) * 2; r = mix(r, ICE_DEEP[0], k * 0.7); g = mix(g, ICE_DEEP[1], k * 0.7); b = mix(b, ICE_DEEP[2], k * 0.7); }
  const v = ao * (0.86 + 0.24 * rand);
  out[0] = r * v; out[1] = g * v; out[2] = b * v;
  return out;
}

// faceted block from 8 jittered corners, one colour per face
function block(g, m, sx, sy, sz, r, jit, cf) {
  const P = [];
  for (let c = 0; c < 8; c++) P.push(_v.set(((c & 1) - 0.5) * sx * (1 + jit * (r() - 0.5)), (((c >> 1) & 1) - 0.5) * sy * (1 + jit * (r() - 0.5)), (((c >> 2) & 1) - 0.5) * sz * (1 + jit * (r() - 0.5))).applyMatrix4(m).clone());
  for (const fc of [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]]) {
    const [a, b, c, d] = fc.map((i) => P[i]), nrm = face(a, b, c, d), o = [0, 0, 0];
    cf((a.x + b.x + c.x + d.x) / 4, (a.y + b.y + c.y + d.y) / 4, (a.z + b.z + c.z + d.z) / 4, nrm, o);
    const i0 = g.n; for (const p of [a, b, c, d]) g.v(p.x, p.y, p.z, o);
    g.q(i0, i0 + 1, i0 + 2, i0 + 3);
  }
}

// sweep a polygonal section along a path; sectionFn(u) -> [[x, y], ...] in the path frame
function sweep(g, pts, sectionFn, cf, { caps = true } = {}) {
  const N = pts.length, T = [];
  for (let i = 0; i < N; i++) T.push(new THREE.Vector3().subVectors(pts[Math.min(i + 1, N - 1)], pts[Math.max(i - 1, 0)]).normalize());
  let nrm = Math.abs(T[0].y) < 0.9 ? V3(0, 1, 0) : V3(1, 0, 0);
  nrm.sub(T[0].clone().multiplyScalar(nrm.dot(T[0]))).normalize();
  const base = g.n, bin = new THREE.Vector3(), rows = [];
  for (let i = 0; i < N; i++) {
    const u = N > 1 ? i / (N - 1) : 0;
    nrm.sub(T[i].clone().multiplyScalar(nrm.dot(T[i]))).normalize(); bin.crossVectors(T[i], nrm);
    const sec = sectionFn(u), row = [];
    for (const [sx, sy] of sec) {
      const p = pts[i].clone().addScaledVector(nrm, sx).addScaledVector(bin, sy);
      row.push(p);
    }
    rows.push(row);
  }
  const S = rows[0].length;
  for (let i = 0; i < N; i++) {
    const ctr = rows[i].reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / S);
    for (let s = 0; s < S; s++) {
      const p = rows[i][s], d = _v.subVectors(p, ctr);
      const l = d.length() || 1;
      const o = [0, 0, 0];
      cf(p.x, p.y, p.z, i / Math.max(1, N - 1), s / S, d.x / l, d.y / l, d.z / l, o);
      g.v(p.x, p.y, p.z, o);
    }
  }
  for (let i = 0; i < N - 1; i++) for (let s = 0; s < S; s++) {
    const a = base + i * S + s, b = base + i * S + (s + 1) % S;
    g.q(a, b, b + S, a + S);
  }
  if (caps) for (const [i, dir] of [[0, -1], [N - 1, 1]]) {
    const row = rows[i], ctr = row.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / S);
    const o = [0, 0, 0]; cf(ctr.x, ctr.y, ctr.z, i / Math.max(1, N - 1), 0.5, 0, 1, 0, o);
    const c = g.v(ctr.x, ctr.y, ctr.z, o);
    for (let s = 0; s < S; s++) { const a = base + i * S + s, b = base + i * S + (s + 1) % S; dir > 0 ? g.t(a, b, c) : g.t(b, a, c); }
  }
  return rows;
}

function tube(g, pts, radFn, seg, cf, n, amp = 0.1, caps = true) {
  return sweep(g, pts, (u) => {
    const [rx, ry] = radFn(u), out = [];
    for (let s = 0; s < seg; s++) { const a = s / seg * TAU; out.push([Math.cos(a) * rx, Math.sin(a) * ry]); }
    return out;
  }, (x, y, z, u, s, nx, ny, nz, o) => {
    const k = n ? 1 + amp * n(x * 0.09, y * 0.09, z * 0.09) : 1;
    cf(x * k, y * k, z * k, u, Math.cos((s - 0.25) * TAU), ny, o);
  }, { caps });
}

// ---------- materials ----------
const GLSL_N = `
float iceH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float iceH2(vec2 p){ return iceH(vec3(p, p.x * 1.7 + p.y * 2.3)); }
float iceNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(iceH(i), iceH(i + vec3(1.0,0.0,0.0)), f.x), mix(iceH(i + vec3(0.0,1.0,0.0)), iceH(i + vec3(1.0,1.0,0.0)), f.x), f.y),
             mix(mix(iceH(i + vec3(0.0,0.0,1.0)), iceH(i + vec3(1.0,0.0,1.0)), f.x), mix(iceH(i + vec3(0.0,1.0,1.0)), iceH(i + vec3(1.0,1.0,1.0)), f.x), f.y), f.z); }
uniform vec3 uRime; uniform vec3 uDeep; uniform vec3 uGlintCol; uniform vec4 uIK; uniform vec4 uIK2;
varying vec3 vIkW; varying vec3 vIkN;`;

function iceMaterial(name, { roughness = 0.5, rime = 0.5, deep = 0.45, glint = 1.0, cell = 3.4, env = 0.45 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ name: 'ice-' + name, color: 0xffffff, vertexColors: true, roughness, metalness: 0, flatShading: true, envMapIntensity: env });
  const U = {
    uRime: { value: new THREE.Color(0.56, 0.76, 0.93) }, uDeep: { value: new THREE.Color(0.02, 0.07, 0.16) }, uGlintCol: { value: new THREE.Color(0xffe6b8) },
    uIK: { value: new THREE.Vector4(rime, deep, glint, cell) }, uIK2: { value: new THREE.Vector4(0.0, 0.0, 0, 0) },
  };
  mat.userData.uniforms = U;
  const SUN = `vec3(${SUN_DIR.x.toFixed(3)}, ${SUN_DIR.y.toFixed(3)}, ${SUN_DIR.z.toFixed(3)})`;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIkW; varying vec3 vIkN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          vec4 ip = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            ip = instanceMatrix * ip;
          #endif
          vIkW = (modelMatrix * ip).xyz;
          vec3 inr = objectNormal;
          #ifdef USE_INSTANCING
            inr = mat3(instanceMatrix) * inr;
          #endif
          vIkN = normalize(mat3(modelMatrix) * inr);
        }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL_N)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 wp = vIkW;
        vec3 fn = normalize(cross(dFdx(wp), dFdy(wp)));
        if (dot(fn, vIkN) < 0.0) fn = -fn;
        float n1 = iceNoise(wp * 0.02), n2 = iceNoise(wp * 0.11 + 3.1), n3 = iceNoise(wp * 0.55);
        diffuseColor.rgb *= (0.88 + 0.22 * n2 + 0.08 * n3) * 0.38;
        // ice strata: soft horizontal layers warped by noise
        float yy = wp.y + (n1 - 0.5) * 10.0;
        diffuseColor.rgb *= 1.0 - 0.24 * smoothstep(0.18, 0.0, abs(fract(yy / 12.0) - 0.5) - 0.36);
        // rime on up-faces, cold depth underneath: keeps the volumes readable against the snow
        float up = smoothstep(0.45, 0.95, fn.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, uRime, up * uIK.x * (0.35 + 0.65 * n1));
        float down = smoothstep(0.1, -0.8, fn.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, uDeep, down * uIK.y);
        // faces turned from the low sun go blue, faces catching it warm a touch
        float sunFace = max(dot(fn, ${SUN}), 0.0);
        diffuseColor.rgb *= mix(vec3(0.6, 0.76, 1.0), vec3(1.02, 1.0, 0.98), smoothstep(0.02, 0.7, sunFace));
        diffuseColor.rgb *= mix(0.86, 1.1, smoothstep(-0.05, 0.5, fn.y));
        // hairline cracks
        float cr = abs(iceNoise(wp * vec3(0.1, 0.035, 0.1)) - 0.5);
        diffuseColor.rgb *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.022, cr));
      }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        vec3 wp = vIkW, vd = normalize(cameraPosition - wp);
        vec3 fn = normalize(cross(dFdx(wp), dFdy(wp)));
        if (dot(fn, vIkN) < 0.0) fn = -fn;
        float rim = pow(1.0 - saturate(dot(fn, vd)), 3.0);
        totalEmissiveRadiance += vec3(0.5, 0.7, 0.95) * rim * 0.11 * (0.25 + 0.75 * saturate(dot(fn, ${SUN})));
        totalEmissiveRadiance += vec3(0.09, 0.14, 0.22) * (1.0 - smoothstep(0.0, 0.55, saturate(dot(fn, ${SUN})))) * 0.55;
        // sparse warm facets mirroring the low sun into the eye
        vec3 cl = floor(wp * uIK.w);
        float r1 = iceH2(cl.xz + cl.y * 7.13), r2 = iceH2(cl.zx + 3.7 + cl.y);
        vec3 fnn = normalize(fn + (vec3(r1, r2, iceH(cl + 5.1)) - 0.5) * 0.8);
        float sp = pow(max(dot(fnn, normalize(${SUN} + vd)), 0.0), 420.0);
        float far = 1.0 - smoothstep(90.0, 380.0, length(cameraPosition - wp));
        totalEmissiveRadiance += uGlintCol * sp * smoothstep(0.9, 0.995, r1) * uIK.z * 0.6 * far * saturate(dot(fn, ${SUN}) * 1.5);
      }`);
  };
  mat.customProgramCacheKey = () => 'ice-' + name;
  return mat;
}

let MATS = null;
function mats() {
  if (MATS) return MATS;
  MATS = {
    ice: iceMaterial('ice', { roughness: 0.5, rime: 0.3, deep: 0.5, glint: 0.7 }),
    crystal: iceMaterial('crystal', { roughness: 0.26, rime: 0.26, deep: 0.42, glint: 1.2, cell: 4.0 }),
    snow: iceMaterial('snow', { roughness: 0.86, rime: 0.5, deep: 0.2, glint: 0.35, cell: 3.0, env: 0.75 }),
    frost: iceMaterial('frost', { roughness: 0.7, rime: 0.42, deep: 0.3, glint: 0.4, env: 0.6 }),
    timber: iceMaterial('timber', { roughness: 0.82, rime: 0.62, deep: 0.3, glint: 0.25, cell: 2.6 }),
  };
  return MATS;
}

// ---------- snow drifts ----------
function driftField(g, cx, cz, half, dist, n, { H = 6, fall = 12, h = 5 } = {}) {
  const nx = Math.ceil(2 * half / h), nz = nx, x0 = cx - half, z0 = cz - half;
  const Y = new Float32Array((nx + 1) * (nz + 1)), id = new Int32Array(Y.length).fill(-1), o = [0, 0, 0];
  for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * h, z = z0 + k * h, d = dist(x, z), w = 0.72 + 0.55 * (0.5 + 0.5 * (n ? n(x * 0.014, 3.3, z * 0.014) : 0));
    const edge = smooth(0, 0.12, Math.min(i, k, nx - i, nz - k) / Math.max(1, nx));
    Y[i + k * (nx + 1)] = ((H * w + 1.0) * Math.exp(-((Math.max(0, d) / (fall * w)) ** 1.35)) + 0.35 * (n ? n(x * 0.07, 0, z * 0.07) : 0) - 1.6) * edge;
  }
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const c = [i + k * (nx + 1), i + 1 + k * (nx + 1), i + 1 + (k + 1) * (nx + 1), i + (k + 1) * (nx + 1)];
    if (c.every((q) => Y[q] < -1.4)) continue;
    for (const q of c) if (id[q] < 0) {
      const x = x0 + (q % (nx + 1)) * h, z = z0 + Math.floor(q / (nx + 1)) * h, y = Y[q];
      const t = clamp(0.45 + y / H * 0.4 + 0.2 * (n ? n(x * 0.03, 1, z * 0.03) : 0));
      for (let a = 0; a < 3; a++) o[a] = mix(SNOW_LO[a], SNOW_HI[a], t);
      id[q] = g.v(x, y, z, o);
    }
    g.q(id[c[0]], id[c[3]], id[c[2]], id[c[1]]);
  }
}

// ---------- ice arch ----------
function archGeometry({ span = 215, height = 128, thickness = 24, seed = 1 }, icicles) {
  const r = rngFor(seed), n = noise(seed), T = thickness, side = r() < 0.5 ? -1 : 1;
  const g = new Geo(), a = span / 2 + T * 0.5, b = height + T * 0.4, N = 30, pts = [], sec = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, th = t * PI, c = Math.cos(th), s = Math.sin(th), fl = (1 - s) ** 2, heavy = Math.sign(c) === side ? 1.3 : 1;
    pts.push(V3(a * Math.sign(c) * Math.abs(c) ** 0.58 + Math.sign(c) * T * 0.25 * fl * heavy, b * s ** 1.25 + T * 0.04 * n(i * 0.21, 2, 0), T * 0.06 * n(i * 0.17, 5, 1)));
    sec.push(T * 0.44 * (1 + 0.34 * fl * heavy) * (1 + 0.09 * n(i * 0.3, 7, 3)));
  }
  // legs plumb down under the ice
  pts.unshift(V3(pts[0].x + T * 0.05, -28, pts[0].z)); sec.unshift(sec[0] * 1.1);
  pts.push(V3(pts.at(-1).x - T * 0.05, -28, pts.at(-1).z)); sec.push(sec.at(-1) * 1.1);
  const S = 7, twists = [];
  for (let i = 0; i < pts.length; i++) twists.push(r() * 0.5);
  const rows = sweep(g, pts, (u) => {
    const i = Math.round(u * (pts.length - 1)), rr = sec[i], out = [];
    for (let s = 0; s < S; s++) {
      const ang = s / S * TAU + twists[i], jag = 1 + 0.16 * n(i * 0.7, s * 1.3, 2);
      out.push([Math.cos(ang) * rr * 1.05 * jag, Math.sin(ang) * rr * 0.95 * jag]);
    }
    return out;
  }, (x, y, z, u, s, nx, ny, nz, o) => {
    const ao = 0.5 + 0.5 * smooth(-8, 45, y);
    const t = iceTint(x, y, z, ny * 1.15, r(), ao, o);
    for (let k = 0; k < 3; k++) o[k] = t[k];
    o[2] *= 1.0 + 0.2 * (1 - clamp(ny * 0.5 + 0.5));
    void nx; void nz;
  });
  // crystalline outcrops along the crown
  for (let i = 6; i < rows.length - 6; i += 6) {
    const row = rows[i], baseP = row.reduce((acc, p) => acc.add(p), new THREE.Vector3()).multiplyScalar(1 / S);
    for (let k = 0; k < 2; k++) {
      const s = Math.floor(r() * S), p = row[s];
      _e.set((r() - 0.5) * 0.7, r() * TAU, (r() - 0.5) * 0.7); _q.setFromEuler(_e);
      _m.compose(p.clone().lerp(baseP, -0.35), _q, V3(1, 1, 1));
      const sz = T * (0.3 + r() * 0.34);
      block(g, _m, sz * 1.5, sz * 2.2, sz * 1.3, r, 0.35, (x, y, z, nrm, o) => {
        const t = iceTint(x, y, z, nrm.y, r(), 0.6 + 0.4 * smooth(-6, 60, y), o); for (let c = 0; c < 3; c++) o[c] = t[c];
      });
    }
  }
  // keystone mass at the apex and plinths at the feet
  {
    const mid = rows[Math.round(rows.length / 2)], mc = mid.reduce((acc, p) => acc.add(p), new THREE.Vector3()).multiplyScalar(1 / S);
    _e.set(0, r() * TAU, 0); _q.setFromEuler(_e);
    _m.compose(mc, _q, V3(1, 1, 1));
    block(g, _m, T * 1.25, T * 0.95, T * 1.1, r, 0.3, (x, y, z, nrm, o) => { const t = iceTint(x, y, z, nrm.y, r(), 0.9, o); for (let c = 0; c < 3; c++) o[c] = t[c]; });
    for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) {
      const s0 = 3 - k;
      _e.set((r() - 0.5) * 0.2, r() * TAU, (r() - 0.5) * 0.2); _q.setFromEuler(_e);
      _m.compose(V3(sd * (a + (k - 0.5) * T * 0.6), s0 * T * 0.35, (r() - 0.5) * T), _q, V3(1, 1, 1));
      block(g, _m, T * (2.4 - k * 0.4), T * 1.1, T * (1.9 - k * 0.3), r, 0.22, (x, y, z, nrm, o) => { const t = iceTint(x, y, z, nrm.y, r(), 0.6, o); for (let c = 0; c < 3; c++) o[c] = t[c]; });
    }
  }
  // icicles hanging off the underside of the span
  for (let i = 6; i < rows.length - 6; i++) {
    if (r() < 0.3) continue;
    const row = rows[i], p = row[Math.floor(r() * S)];
    icicles.push({ p: V3(p.x, p.y - 0.5, p.z), s: 0.5 + r() * 0.7, l: 4 + r() * 11 });
  }
  // boulder field at the feet
  for (const sd of [-1, 1]) for (let i = 0; i < 9; i++) {
    const x = sd * a + (r() - 0.5) * T * 3.2, z = (r() - 0.5) * T * 3.4, sz = 2 + r() * 7;
    _e.set(r() * 0.5, r() * PI, r() * 0.5); _q.setFromEuler(_e);
    _m.compose(V3(x, sz * 0.2, z), _q, V3(1, 1, 1));
    block(g, _m, sz * 2.2, sz * 1.2, sz * 1.7, r, 0.45, (px, py, pz, nrm, o) => { const t = iceTint(px, py, pz, nrm.y, r(), 0.75, o); for (let c = 0; c < 3; c++) o[c] = t[c]; });
  }
  const colliders = [];
  for (let i = 2; i < pts.length - 3; i += 2) {
    const j = Math.min(pts.length - 3, i + 2);
    colliders.push({ a: pts[i].clone(), b: pts[j].clone(), r: Math.min(sec[i], sec[j]) * 1.25 });
  }
  return { g, colliders, foot: a };
}

// ---------- ice kopje: a twisted crystal tower ----------
function kopjeGeometry({ height = 60, radius = 12, seed = 1 }) {
  const r = rngFor(seed), n = noise(seed + 5), g = new Geo(), pts = [];
  const N = 7;
  for (let i = 0; i <= N; i++) {
    const u = i / N, y = height * u;
    const lean = (n(u * 0.7, seed * 0.3, 2) * 0.35) * radius;
    pts.push(V3(lean + Math.sin(u * 3.1 + seed) * radius * 0.18, y - 6, Math.cos(u * 2.3 + seed) * radius * 0.15));
  }
  const S = 6, offs = [];
  for (let s = 0; s < S; s++) offs.push(r() * 2);
  sweep(g, pts, (u) => {
    const out = [], base = radius * (1 - 0.72 * u ** 0.8) * (1 + 0.12 * Math.sin(u * 9 + seed));
    for (let s = 0; s < S; s++) {
      const ang = s / S * TAU + u * 0.9 + offs[s];
      const jag = 1 + 0.3 * n(u * 3.2 + seed, s * 1.7, 4);
      out.push([Math.cos(ang) * base * jag, Math.sin(ang) * base * 0.9 * jag]);
    }
    return out;
  }, (x, y, z, u, s, nx, ny, nz, o) => {
    const t = iceTint(x, y, z, ny * 1.2, r(), 0.45 + 0.55 * smooth(0, height * 0.55, y), o);
    void nx; void nz;
    for (let k = 0; k < 3; k++) o[k] = t[k];
  });
  // leaning blades flaring out of the base
  for (let i = 0; i < 4; i++) {
    const ang = i / 4 * TAU + r(), d = radius * (0.55 + r() * 0.3), hh = height * (0.2 + r() * 0.35), w = radius * (0.35 + r() * 0.25);
    _e.set(Math.sin(ang) * 0.5, r() * TAU, Math.cos(ang) * 0.5); _q.setFromEuler(_e);
    _m.compose(V3(Math.cos(ang) * d, hh * 0.1, Math.sin(ang) * d), _q, V3(1, 1, 1));
    const pts = [V3(0, 0, 0), V3(0, hh * 0.6, w * 0.25), V3(0, hh, w * 0.1)], bg = new Geo();
    sweep(bg, pts, (u) => {
      const rr = w * (1 - 0.8 * u), out = [];
      for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; out.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.5]); }
      return out;
    }, (x, y, z, u, k, nx, ny, nz, o) => { const t = iceTint(x, y, z, ny, r(), 0.8, o); for (let c = 0; c < 3; c++) o[c] = t[c]; void nx; void nz; }, { caps: true });
    g.add(bg, _m);
  }
  return { g, colliders: [{ a: V3(0, 0, 0), b: V3(0, height * 0.8, 0), r: radius * 1.1 }] };
}

// ---------- pressure ridges ----------
function ridgeGeometry(points, width, height, seed, g) {
  const r = rngFor(seed), n = noise(seed + 7);
  const N = points.length, rows = [];
  for (let i = 0; i < N; i++) {
    const p = points[i], t = new THREE.Vector3().subVectors(points[Math.min(N - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
    const side = new THREE.Vector3(-t.z, 0, t.x);
    const env = 0.3 + 0.7 * Math.sin(clamp(i / (N - 1)) * PI) ** 0.6;
    const S = 7, row = [];
    for (let j = 0; j < S; j++) {
      const u = j / (S - 1) * 2 - 1;
      const hh = height * env * (1 - Math.abs(u) ** 1.5) * (0.65 + 0.7 * r());
      const x = p.x + side.x * width * u * (0.9 + 0.2 * r()), z = p.z + side.z * width * u * (0.9 + 0.2 * r());
      const y = p.y - 2 + hh + (r() - 0.5) * 2.5;
      const slope = (j === 0 || j === S - 1) ? -0.3 : (hh / Math.max(height, 1)) * 1.3 - 0.3;
      const o = iceTint(x, y, z, slope, r(), 0.55 + 0.45 * (hh / Math.max(height, 1)), [0, 0, 0]);
      row.push({ x, y, z, c: o.slice() });
    }
    rows.push(row);
  }
  const S = rows[0].length;
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < S - 1; j++) {
    const a = rows[i][j], b = rows[i][j + 1], c = rows[i + 1][j + 1], d = rows[i + 1][j];
    const i0 = g.v(a.x, a.y, a.z, a.c), i1 = g.v(b.x, b.y, b.z, b.c), i2 = g.v(c.x, c.y, c.z, c.c), i3 = g.v(d.x, d.y, d.z, d.c);
    g.q(i0, i1, i2, i3);
  }
  // skirts into the ice at the two ends
  for (const [idx, flip] of [[0, 0], [N - 1, 1]]) {
    const row = rows[idx];
    for (let j = 0; j < S - 1; j++) {
      const a = row[j], b = row[j + 1];
      const i0 = g.v(a.x, a.y, a.z, a.c), i1 = g.v(b.x, b.y, b.z, b.c), i2 = g.v(b.x, b.y - 12, b.z, ICE_DEEP), i3 = g.v(a.x, a.y - 12, a.z, ICE_DEEP);
      flip ? g.q(i0, i3, i2, i1) : g.q(i0, i1, i2, i3);
    }
  }
  return rows;
}

// ---------- crystals ----------
// a wind-sculpted ice blade: irregular quad base, a sharp crest, six facets
function crystalGeometry(seed = 3) {
  const r = rngFor(seed), g = new Geo(), o = [0, 0, 0];
  const j = () => (r() - 0.5) * 0.22;
  const base = [[-0.5, -0.12, -0.14 + j()], [0.5, -0.12, -0.18 + j()], [0.46, -0.12, 0.2 + j()], [-0.52, -0.12, 0.16 + j()]];
  const crest = [[-0.16, 1, 0.04 + j()], [0.2, 0.9, -0.03 + j()]];
  const P = [base[0], base[1], base[2], base[3], crest[0], crest[1]];
  const add = (id) => {
    const up = id >= 4 ? 0.65 : -0.5, t = iceTint(P[id][0], P[id][1], P[id][2], up, r(), id >= 4 ? 1.0 : 0.9, o);
    return g.v(P[id][0], P[id][1], P[id][2], t);
  };
  const ids = P.map((_, i) => add(i));
  const quad = (a, b, c, d) => g.q(ids[a], ids[b], ids[c], ids[d]);
  quad(3, 2, 5, 4); quad(1, 0, 4, 5);
  g.t(ids[0], ids[3], ids[4]); g.t(ids[2], ids[1], ids[5]); g.q(ids[0], ids[1], ids[2], ids[3]);
  return g.geometry();
}

function icicleGeometry() {
  const g = new Geo(), o = [0, 0, 0], S = 5, ring = [];
  for (let s = 0; s < S; s++) { const a = s / S * TAU; ring.push([Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24]); }
  for (let s = 0; s < S; s++) {
    const p = ring[s], q = ring[(s + 1) % S];
    iceTint(p[0], p[1], p[2], 0.4, 0.4, 0.9, o); const i0 = g.v(p[0], p[1], p[2], o);
    iceTint(q[0], q[1], q[2], 0.4, 0.6, 0.9, o); const i1 = g.v(q[0], q[1], q[2], o);
    iceTint(0, -1, 0, 0.1, 0.9, 1.0, o); const i2 = g.v(0, -1, 0, o);
    g.t(i0, i1, i2);
  }
  return g.geometry();
}

// ---------- glacier: a frozen fall pouring off the east wall ----------
function glacierGeometry(terrain, icicles) {
  const g = new Geo(), n = noise(91), r = rngFor(91);
  const Z0 = 1985, o = [0, 0, 0];
  const ribs = [];
  for (let k = 0; k <= 40; k++) {
    const z = Z0 - 170 + k * 8.5 + (r() - 0.5) * 3;
    let wx = 2560;
    for (let x = 2470; x < 2720; x += 4) if (terrain.heightAt(x, z) > 90) { wx = x; break; }
    const top = Math.max(110, terrain.heightAt(wx + 40, z));
    const base = Math.min(top - 30, terrain.heightAt(wx - 70, z) + 2);
    ribs.push({ z, wx, top, base, drop: 0.74 + r() * 0.26, wid: 0.95 + r() * 0.4 });
  }
  let baseX = 0, baseZ = 0;
  for (const rib of ribs) {
    const { z, wx, top, base, drop } = rib;
    const yTop = top - 4, yEnd = base + (top - base) * (1 - drop);
    const pts = [], N = 9;
    for (let i = 0; i <= N; i++) {
      const u = i / N, ease = u * u * (3 - 2 * u);
      const x = mix(wx + 22, wx - 42, ease) + n(z * 0.05, u * 2, 3) * 2.4;
      const y = mix(yTop, yEnd, Math.pow(u, 0.72));
      pts.push(V3(x, y, z + n(u * 3, z * 0.03, 7) * 3));
    }
    const rad = 7.4 * rib.wid;
    sweep(g, pts, (u) => {
      const out = [], rr = rad * (1.15 - 0.35 * u) * (1 + 0.25 * Math.sin(u * 6));
      for (let s = 0; s < 6; s++) {
        const a = s / 6 * TAU + u * 0.5;
        out.push([Math.cos(a) * rr * 1.1, Math.sin(a) * rr]);
      }
      return out;
    }, (x, y, zz, u, s, nx, ny, nz, oo) => {
      const t = iceTint(x, y, zz, ny * 1.1, r(), 0.8 + 0.2 * u, oo);
      void nx; void nz;
      for (let c = 0; c < 3; c++) oo[c] = t[c];
    });
    icicles.push({ p: pts[N].clone(), s: 0.8 + r() * 1.0, l: 8 + r() * 16 });
    icicles.push({ p: pts[N].clone().lerp(pts[N - 1], 0.4), s: 0.6 + r() * 0.8, l: 6 + r() * 12 });
    baseX += pts[N].x; baseZ += pts[N].z;
  }
  baseX /= ribs.length; baseZ /= ribs.length;
  // frozen apron spreading off the foot of the fall
  for (let k = 0; k < 26; k++) {
    const ang = -PI * 0.85 + (k / 25) * PI * 1.7, d = 18 + r() * 62;
    const x = baseX + Math.cos(ang) * d * 1.15, z = baseZ + Math.sin(ang) * d * 1.35;
    const sz = 7 + r() * 15, y = terrain.heightAt(x, z);
    _e.set((r() - 0.5) * 0.1, r() * TAU, (r() - 0.5) * 0.1); _q.setFromEuler(_e);
    _m.compose(V3(x, y - sz * 0.25, z), _q, V3(1, 1, 1));
    block(g, _m, sz * 2.4, sz * 0.85, sz * 1.7, r, 0.4, (px, py, pz, nrm, oo) => { const t = iceTint(px, py, pz, nrm.y, r(), 0.9, oo); for (let c = 0; c < 3; c++) oo[c] = t[c]; });
  }
  const colliders = [
    { a: V3(2610, 40, Z0), b: V3(2610, 120, Z0), r: 40 },
    { a: V3(2610, 120, Z0), b: V3(2680, 130, Z0), r: 44 },
  ];
  return { g, colliders, foot: { x: baseX, z: baseZ, r: 100 } };
}

// ---------- frozen airship wreck ----------
function wreckGeometry({ length = 130, seed = 5, tilt = 0.1 }, icicles) {
  const r = rngFor(seed), n = noise(seed + 3);
  const g = new Geo(), wood = new Geo(), ropes = new Geo(), colliders = [];
  const L = length, RY = L * 0.19, RX = L * 0.13;
  const canvasFace = (x, y, z, nrm, out) => {
    const ao = clamp(0.5 + 0.5 * smooth(-RY * 0.5, RY, y));
    const torn = 0.5 + 0.5 * n(x * 0.05, y * 0.05, z * 0.05);
    const base = cmix(CANVAS_LO, CANVAS_HI, clamp(torn * 0.9 + 0.15));
    const frost = 0.25 + smooth(0.0, 0.95, nrm.y) * 0.55;
    const v = (0.9 + 0.35 * nrm.y) * ao * (0.9 + 0.2 * r());
    for (let a = 0; a < 3; a++) out[a] = mix(base[a], PALE[a], frost) * v;
  };
  const woodFace = (x, y, z, nrm, out) => {
    const t = clamp(0.3 + 0.45 * nrm.y + 0.2 * n(x * 0.1, y * 0.1, z * 0.1));
    const v = 0.8 + 0.35 * r();
    for (let a = 0; a < 3; a++) out[a] = mix(WOOD_LO[a], WOOD_HI[a], t * 0.6) * v;
  };
  const woodCf = (x, y, z, u, s5, ny, out) => {
    const t = clamp(0.32 + 0.4 * ny + 0.2 * n(x * 0.1, y * 0.1, z * 0.1));
    const v = 0.75 + 0.35 * r();
    for (let a = 0; a < 3; a++) out[a] = mix(WOOD_LO[a], WOOD_HI[a], t * 0.6) * v;
  };

  // collapsed envelope
  const ST = 16, SG = 14, rings = [];
  for (let i = 0; i <= ST; i++) {
    const u = i / ST, zz = (u - 0.5) * L, taper = Math.sin(clamp(u) ** 0.7 * PI) ** 0.65, ring = [];
    for (let j = 0; j < SG; j++) {
      const a = j / SG * TAU;
      const crumple = 1 + 0.2 * n(Math.cos(a) * 1.4, Math.sin(a) * 1.4, u * 4.5) + 0.08 * n(a * 3, u * 9, 2);
      const rr = taper * crumple;
      let px = Math.cos(a) * RX * rr * 1.1, py = Math.sin(a) * RY * rr;
      if (py > 0) py *= 0.7 - 0.18 * u;
      py += RY * 0.5 + tilt * zz * 0.5;
      ring.push(V3(px, py, zz));
    }
    rings.push(ring);
  }
  const cBase = g.n;
  for (const ring of rings) for (const p of ring) { const o = [0, 0, 0]; canvasFace(p.x, p.y, p.z, { y: p.y / RY - 0.4 }, o); g.v(p.x, p.y, p.z, o); }
  for (let i = 0; i < ST; i++) for (let j = 0; j < SG; j++) {
    const a = cBase + i * SG + j, b = cBase + i * SG + (j + 1) % SG, c = cBase + (i + 1) * SG + (j + 1) % SG, d = cBase + (i + 1) * SG + j;
    g.q(a, b, c, d);
  }
  for (const [i, dir] of [[0, -1], [ST, 1]]) {
    const ring = rings[i], tip = V3(0, RY * 0.5 + 1, (i === 0 ? -0.53 : 0.53) * L), o = [0, 0, 0];
    canvasFace(tip.x, tip.y, tip.z, { y: 0.2 }, o); const c = g.v(tip.x, tip.y, tip.z, o);
    for (let j = 0; j < SG; j++) { const a = cBase + i * SG + j, b = cBase + i * SG + (j + 1) % SG; dir > 0 ? g.t(a, b, c) : g.t(b, a, c); }
  }
  // ribs and hoops
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU + 0.3, pts = [];
    for (let i = 0; i <= 10; i++) { const u = i / 10, p = rings[Math.round(u * ST)][Math.round(a / TAU * SG) % SG]; pts.push(V3(p.x * 1.04, p.y * 1.03 + 0.4, p.z)); }
    const broken = r() < 0.4, cnt = broken ? Math.max(3, Math.floor(pts.length * (0.35 + r() * 0.3))) : pts.length;
    tube(wood, pts.slice(0, cnt), (v) => [0.6 * (1 - 0.2 * v), 0.6 * (1 - 0.2 * v)], 4, woodCf, n, 0.04, true);
  }
  for (let h = 1; h < 5; h++) {
    const ring = rings[Math.round(h / 5 * ST)], pts = [];
    for (let j = 0; j <= SG; j++) { const p = ring[j % SG]; pts.push(V3(p.x * 1.05, p.y * 1.03 + 0.3, p.z)); }
    if (r() < 0.3) continue;
    tube(wood, pts, () => [0.45, 0.45], 4, woodCf, n, 0.03, false);
  }
  // keel blocks and hull ribs bursting out of the drift
  for (let i = 0; i < 9; i++) {
    const z = -0.3 * L + i * 7 - 30, x0 = (r() - 0.5) * 3;
    _e.set(0, (r() - 0.5) * 0.16, (r() - 0.5) * 0.12); _q.setFromEuler(_e);
    _m.compose(V3(x0, RY * 0.5 + tilt * z - RY * 0.8 - i * 0.2, z), _q, V3(1, 1, 1));
    block(wood, _m, 3.8 + r() * 1.8, 2.4, 8.6, r, 0.14, woodFace);
  }
  for (let i = 0; i < 11; i++) {
    const z = -L * 0.45 + i * (L * 0.09), sd = i % 2 ? 1 : -1;
    const R0 = RY * (0.95 + r() * 0.16), brk = r() < 0.25, span = brk ? 0.8 + r() * 0.45 : PI * 0.95, pts = [];
    for (let k = 0; k <= 9; k++) {
      const th = 0.06 + span * k / 9;
      pts.push(V3(sd * Math.sin(th) * R0 * 1.2, RY * 0.5 + tilt * z - R0 * 0.65 + Math.cos(th) * R0 * 1.2, z + Math.sin(th * 2) * 1.6));
    }
    tube(wood, pts, (v) => [0.7 * (1 - 0.3 * v), 0.7 * (1 - 0.3 * v)], 5, woodCf, n, 0.03);
    colliders.push({ a: pts[0].clone(), b: pts[pts.length - 1].clone(), r: 1.6 });
  }
  for (let i = 0; i < 6; i++) {
    const z = -L * 0.42 + r() * L * 0.6, sd = r() < 0.5 ? -1 : 1;
    _e.set((r() - 0.5) * 0.9, (r() - 0.5) * 0.5, sd * (0.4 + r() * 0.6)); _q.setFromEuler(_e);
    _m.compose(V3(sd * (RX * 0.75 + r() * 4), RY * 0.4 + r() * 4, z), _q, V3(1, 1, 1));
    block(wood, _m, 0.55, 4 + r() * 5, 7 + r() * 7, r, 0.1, woodFace);
  }
  // snapped mast, yard, fallen top, rigging
  const mastBase = V3(RX * 0.1, RY * 0.42, -L * 0.1);
  const mastTop = V3(mastBase.x + 3, mastBase.y + L * 0.46, mastBase.z - L * 0.05);
  tube(wood, [mastBase, mastBase.clone().lerp(mastTop, 0.5).add(V3(-1.4, 0, 1)), mastTop], (v) => [1.7 - 1.1 * v, 1.7 - 1.1 * v], 6, woodCf, n, 0.03, true);
  const yardA = V3(mastTop.x - 28, mastTop.y - 4, mastTop.z + 4), yardB = V3(mastTop.x + 24, mastTop.y - 12, mastTop.z - 5);
  tube(wood, [yardA, V3(mastTop.x - 2, mastTop.y - 1, mastTop.z + 1), yardB], (v) => [0.68 - 0.2 * v, 0.68 - 0.2 * v], 5, woodCf, n, 0.03, true);
  const fallen = V3(mastTop.x + 38, 1.4, mastTop.z + 18);
  tube(wood, [fallen.clone().add(V3(-10, 0.6, -5)), fallen, fallen.clone().add(V3(17, 2.6, 8))], (v) => [1.0 - 0.65 * v, 1.0 - 0.65 * v], 5, woodCf, n, 0.04, true);
  const ropeCf = (x, y, z, u, s5, ny, out) => { const k = 0.75 + 0.4 * u; out[0] = 0.13 * k; out[1] = 0.17 * k; out[2] = 0.21 * k; };
  const tops = [mastTop, yardA, yardB, V3(RX * 0.9, RY * 0.5, L * 0.3), V3(-RX * 0.9, RY * 0.4, -L * 0.34), V3(0, RY * 0.4, -L * 0.45)];
  const grounds = [V3(-L * 0.34, 1, L * 0.26), V3(L * 0.26, 1, -L * 0.22), V3(-L * 0.44, 1, -L * 0.3), V3(L * 0.4, 1, L * 0.18)];
  for (let k = 0; k < 7; k++) {
    const A = tops[Math.floor(r() * tops.length)], B = grounds[Math.floor(r() * grounds.length)];
    const mid = A.clone().lerp(B, 0.5); mid.y -= A.distanceTo(B) * (0.07 + r() * 0.08);
    tube(ropes, [A, mid, B], () => [0.18, 0.18], 3, ropeCf, null, 0, false);
  }
  // frozen canvas tatters off the yard
  for (let k = 0; k < 4; k++) {
    const top = yardA.clone().lerp(yardB, 0.15 + (k / 4) * 0.7), w = L * 0.055, h = L * 0.11 * (0.4 + r() * 0.7), o = [0, 0, 0];
    const a = top.clone().add(V3(-w, 0, 0)), b = top.clone().add(V3(w, 0, 0)), c = top.clone().add(V3(w * 0.6, -h, 1.4)), d = top.clone().add(V3(-w * 0.8, -h * 0.85, 0.9));
    for (const p of [a, b, c, d]) { canvasFace(p.x, p.y, p.z, { y: 0.35 }, o); g.v(p.x, p.y, p.z, o); }
    g.q(g.n - 4, g.n - 3, g.n - 2, g.n - 1);
  }
  // cracked tail fins
  for (const sd of [-1, 1]) {
    const zf = L * 0.4, base = V3(0, RY * 0.5, zf), o = [0, 0, 0];
    const p = [base.clone().add(V3(sd * RX * 0.7, 0, 0)), base.clone().add(V3(sd * RX * 2.0, 10, 3)), base.clone().add(V3(sd * RX * 1.5, 1, 10)), base.clone().add(V3(sd * RX * 0.8, -2, 9))];
    canvasFace(base.x, base.y, base.z, { y: 0.3 }, o);
    for (const q of p) g.v(q.x, q.y, q.z, o);
    g.q(g.n - 4, g.n - 3, g.n - 2, g.n - 1);
  }
  for (let k = 0; k < 14; k++) {
    const p = rings[Math.floor(r() * (ST + 1))][Math.floor(r() * SG)];
    if (p.y < RY * 0.25) continue;
    icicles.push({ p: V3(p.x * 1.02, p.y - 0.6, p.z), s: 0.45 + r() * 0.7, l: 3 + r() * 8 });
  }
  colliders.push({ a: V3(0, RY * 0.8, -L * 0.34), b: V3(0, RY * 0.9, L * 0.34), r: RY * 0.95 });
  colliders.push({ a: mastBase.clone(), b: mastTop.clone(), r: 2.8 });
  colliders.push({ a: yardA, b: yardB, r: 2.2 });
  return { g, wood, ropes, colliders, RX, RY };
}

// ---------- assembly ----------
export function build(scene, terrain, { region } = {}) {
  const t0 = performance.now();
  const M = mats(), rnd = rngFor(4242), n = noise(11);
  const group = new THREE.Group(); group.name = 'region-ice'; scene.add(group);
  const colliders = [], items = [], icicles = [], driftGeo = new Geo();
  const cx = region?.cx ?? 2100, cz = region?.cz ?? 1650, R = region?.r || 700;

  const addMesh = (geo, mat, name, anchor, radius, opts = {}) => {
    const m = new THREE.Mesh(geo, mat); m.name = name;
    m.castShadow = opts.shadow !== false; m.receiveShadow = true;
    group.add(m); items.push({ o: m, c: V3(anchor.x, anchor.y || 0, anchor.z), r: radius });
    return m;
  };
  const toWorld = (c, m) => (c.type === 'sphere'
    ? { type: 'sphere', c: c.c.clone().applyMatrix4(m).toArray(), r: c.r }
    : { type: 'capsule', a: c.a.clone().applyMatrix4(m).toArray(), b: c.b.clone().applyMatrix4(m).toArray(), r: c.r });

  // ---- arches on the approach to the glacier
  const archDefs = [
    { x: 1890, z: 1665, yaw: 0.66, span: 196, height: 150, thickness: 21, seed: 13 },
    { x: 2250, z: 1975, yaw: 0.98, span: 214, height: 164, thickness: 24, seed: 29 },
  ];
  {
    const ag = new Geo();
    for (const def of archDefs) {
      const A = archGeometry(def, icicles);
      const m = new THREE.Matrix4().compose(V3(def.x, terrain.heightAt(def.x, def.z) - 2, def.z), _q.setFromEuler(_e.set(0, def.yaw, 0)), V3(1, 1, 1));
      ag.add(A.g, m);
      for (const c of A.colliders) colliders.push(toWorld({ type: 'capsule', a: c.a, b: c.b, r: c.r }, m));
      const dg = new Geo(), yy = terrain.heightAt(def.x, def.z);
      driftField(dg, def.x, def.z, 150, (x, z) => Math.min(Math.abs(x - def.x) - 32, Math.abs(z - def.z) - 26), noise(def.seed), { H: 7, fall: 36, h: 8 });
      driftGeo.add(dg, new THREE.Matrix4().makeTranslation(0, yy, 0));
    }
    addMesh(ag.geometry(), M.ice, 'ice-arches', { x: 2070, z: 1820 }, 220);
  }

  // ---- ice kopjes: tall blue towers to give the basin a skyline
  {
    const kg = new Geo();
    const defs = [
      { x: 2010, z: 1520, h: 74, r: 15, seed: 61 },
      { x: 2290, z: 1610, h: 58, r: 12, seed: 62 },
      { x: 1880, z: 1900, h: 66, r: 13, seed: 63 },
      { x: 2160, z: 2080, h: 84, r: 17, seed: 64 },
      { x: 2380, z: 1840, h: 48, r: 10, seed: 65 },
    ];
    for (const d of defs) {
      const K = kopjeGeometry({ height: d.h, radius: d.r, seed: d.seed });
      const m = new THREE.Matrix4().compose(V3(d.x, terrain.heightAt(d.x, d.z) - 3, d.z), _q.setFromEuler(_e.set(0, rnd() * TAU, 0)), V3(1, 1, 1));
      kg.add(K.g, m);
      for (const c of K.colliders) colliders.push(toWorld({ type: 'capsule', a: c.a, b: c.b, r: c.r }, m));
      const dg = new Geo(), yy = terrain.heightAt(d.x, d.z) - 3;
      driftField(dg, d.x, d.z, 70, (x, z) => Math.hypot(x - d.x, z - d.z) - d.r * 1.2, noise(d.seed), { H: 4, fall: 26, h: 7 });
      driftGeo.add(dg, new THREE.Matrix4().makeTranslation(0, yy, 0));
    }
    addMesh(kg.geometry(), M.crystal, 'ice-kopjes', { x: 2130, z: 1800 }, 420);
  }

  // ---- glacier tongue over the east wall
  {
    const G = glacierGeometry(terrain, icicles);
    addMesh(G.g.geometry(), M.crystal, 'ice-glacier', { x: 2590, y: 70, z: 2010 }, 300);
    for (const c of G.colliders) colliders.push({ type: 'capsule', a: c.a.toArray(), b: c.b.toArray(), r: c.r });
  }

  // ---- pressure ridges
  {
    const rg = new Geo();
    const defs = [
      { cx: 1830, cz: 1620, len: 520, w: 30, h: 20, seed: 5, ang: -0.62 },
      { cx: 2000, cz: 1560, len: 430, w: 24, h: 15, seed: 8, ang: -0.55 },
      { cx: 2330, cz: 1870, len: 470, w: 34, h: 24, seed: 12, ang: -0.7 },
      { cx: 2080, cz: 1900, len: 380, w: 26, h: 17, seed: 17, ang: -0.62 },
      { cx: 1780, cz: 1860, len: 320, w: 20, h: 13, seed: 21, ang: -0.5 },
    ];
    for (const d of defs) {
      const N = Math.ceil(d.len / 20), pts = [], dx = Math.cos(d.ang), dz = Math.sin(d.ang);
      for (let i = 0; i <= N; i++) {
        const u = i / N - 0.5, bend = n(u * 1.6, d.seed, 3) * 60;
        const x = d.cx + dx * d.len * u - dz * bend, z = d.cz + dz * d.len * u + dx * bend;
        pts.push(V3(x, terrain.heightAt(x, z) + 1, z));
      }
      const grid = ridgeGeometry(pts, d.w, d.h, d.seed, rg);
      for (let i = 0; i + 4 < grid.length; i += 4) {
        const a = grid[i][3], b = grid[i + 4][3];
        colliders.push({ type: 'capsule', a: [a.x, a.y - d.h * 0.5, a.z], b: [b.x, b.y - d.h * 0.5, b.z], r: d.w * 0.55 });
      }
    }
    addMesh(rg.geometry(), M.ice, 'ice-ridges', { x: 2050, z: 1730 }, 500);
  }

  // ---- crystal fields
  {
    const geoA = crystalGeometry(4), geoB = crystalGeometry(9);
    const clusters = [
      { x: 1900, z: 1560, r: 78, n: 34 }, { x: 2250, z: 1700, r: 92, n: 46 },
      { x: 2130, z: 1880, r: 62, n: 24 }, { x: 1770, z: 1760, r: 54, n: 20 },
      { x: 2400, z: 2020, r: 86, n: 38 }, { x: 2350, z: 1460, r: 70, n: 28 },
      { x: 1990, z: 1420, r: 58, n: 22 }, { x: 2200, z: 2110, r: 76, n: 30 },
      { x: 2050, z: 1650, r: 46, n: 16 },
    ];
    const A = [], B = [];
    for (const cl of clusters) {
      // each field is a handful of fans: blades shading the same way, like wind-sculpted ice roses
      const fans = 2 + Math.floor(rnd() * 3);
      for (let f = 0; f < fans; f++) {
        const fa = rnd() * TAU, fd = cl.r * Math.sqrt(rnd()) * 0.85;
        const fx = cl.x + Math.cos(fa) * fd, fz = cl.z + Math.sin(fa) * fd;
        const fanTilt = 0.1 + rnd() * 0.5, fanYaw = fa + (rnd() - 0.5) * 0.8;
        const count = Math.max(4, Math.round(cl.n / fans));
        for (let k = 0; k < count; k++) {
          const ang = rnd() * TAU, d = (2 + rnd() * cl.r * 0.42);
          const x = fx + Math.cos(ang) * d, z = fz + Math.sin(ang) * d;
          const y = terrain.heightAt(x, z) - 1.2;
          const core = 1 - d / (cl.r * 0.5);
          const h = 3.5 + (0.35 + core * 0.9) * (0.4 + rnd()) * 16, w = 0.7 + rnd() * 0.55;
          _e.set(Math.sin(fanYaw) * (fanTilt + (rnd() - 0.5) * 0.3), rnd() * TAU, Math.cos(fanYaw) * (fanTilt + (rnd() - 0.5) * 0.3)); _q.setFromEuler(_e);
          _m.compose(V3(x, y, z), _q, V3(h * w * 0.75, h, h * w * 0.7));
          (rnd() < 0.55 ? A : B).push(_m.clone());
          if (h > 13) colliders.push({ type: 'sphere', c: [x, y + h * 0.4, z], r: h * 0.3 });
        }
      }
    }
    const mk = (geo, list, name) => {
      const im = new THREE.InstancedMesh(geo, M.crystal, list.length);
      list.forEach((m, i) => im.setMatrixAt(i, m));
      im.instanceMatrix.needsUpdate = true; im.castShadow = true; im.receiveShadow = true;
      im.name = name; im.computeBoundingSphere(); group.add(im); return im;
    };
    if (A.length) items.push({ o: mk(geoA, A, 'ice-crystals'), c: V3(2100, 0, 1780), r: 620 });
    if (B.length) items.push({ o: mk(geoB, B, 'ice-crystals-b'), c: V3(2100, 0, 1780), r: 620 });
  }

  // ---- frozen wrecks
  const wrecks = [
    { x: 1815, z: 1445, yaw: 0.5, length: 172, seed: 5, tilt: 0.08 },
    { x: 2150, z: 1800, yaw: -1.15, length: 128, seed: 9, tilt: -0.12 },
    { x: 2400, z: 1560, yaw: 2.1, length: 100, seed: 15, tilt: 0.16 },
  ];
  for (const w of wrecks) {
    const W = wreckGeometry(w, icicles);
    const grp = new THREE.Group(); grp.name = 'ice-wreck';
    const env = new Geo().add(W.g), frames = new Geo().add(W.wood).add(W.ropes);
    if (!env.empty) { const m = new THREE.Mesh(env.geometry(), M.frost); m.name = 'wreck-envelope'; grp.add(m); }
    if (!frames.empty) { const m = new THREE.Mesh(frames.geometry(), M.timber); m.name = 'wreck-timber'; grp.add(m); }
    grp.position.set(w.x, terrain.heightAt(w.x, w.z) - 4, w.z); grp.rotation.y = w.yaw;
    grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    group.add(grp); grp.updateMatrixWorld(true);
    const mat = new THREE.Matrix4().compose(V3(w.x, terrain.heightAt(w.x, w.z) - 4, w.z), _q.setFromEuler(_e.set(0, w.yaw, 0)), V3(1, 1, 1));
    for (const c of W.colliders) colliders.push(toWorld({ type: 'capsule', a: c.a, b: c.b, r: c.r }, mat));
    items.push({ o: grp, c: V3(w.x, 0, w.z), r: w.length * 0.85 });
    // drift burying the belly
    const dg = new Geo(), half = w.length * 0.5, L2 = w.length * 0.5, wy = terrain.heightAt(w.x, w.z) - 4;
    driftField(dg, w.x, w.z, half * 1.45, (x, z) => {
      const dx = x - w.x, dz = z - w.z, c = Math.cos(-w.yaw), s = Math.sin(-w.yaw);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      return Math.hypot(lx / (W.RX * 1.35), lz / (L2 * 0.9)) * W.RX * 1.3 - 5;
    }, noise(w.seed + 40), { H: 7, fall: W.RX * 2.0, h: 7 });
    driftGeo.add(dg, new THREE.Matrix4().makeTranslation(0, wy, 0));
  }

  if (!driftGeo.empty) {
    const dm = new THREE.Mesh(driftGeo.geometry(), M.snow);
    dm.name = 'ice-drifts'; dm.receiveShadow = true; group.add(dm);
    items.push({ o: dm, c: V3(cx, 0, cz), r: 640 });
  }

  // ---- icicles, shared by arches, glacier and wrecks
  {
    const im = new THREE.InstancedMesh(icicleGeometry(), M.crystal, icicles.length);
    icicles.forEach((ic, i) => {
      _q.setFromEuler(_e.set((rnd() - 0.5) * 0.2, rnd() * TAU, (rnd() - 0.5) * 0.2));
      _m.compose(ic.p, _q, V3(ic.s, ic.l, ic.s));
      im.setMatrixAt(i, _m);
    });
    im.instanceMatrix.needsUpdate = true; im.receiveShadow = true; im.name = 'ice-icicles';
    im.computeBoundingSphere(); group.add(im);
    items.push({ o: im, c: V3(2100, 0, 1800), r: 700 });
  }

  // ---- blowing snow wrapped around the camera
  const snow = (() => {
    const COUNT = 2600, box = 190;
    const p = new Float32Array(COUNT * 3), seed = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) { p[i * 3] = (rnd() - 0.5) * box; p[i * 3 + 1] = (rnd() - 0.5) * box * 0.42; p[i * 3 + 2] = (rnd() - 0.5) * box; seed[i] = rnd(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uOrigin: { value: new THREE.Vector3() }, uDrift: { value: new THREE.Vector3() }, uBox: { value: box }, uTime: { value: 0 }, uFade: { value: 0 }, uScale: { value: 360 } },
      vertexShader: `attribute float seed; uniform vec3 uOrigin, uDrift; uniform float uBox, uTime, uFade, uScale; varying float vA;
        void main() {
          vec3 b = vec3(uBox, uBox * 0.42, uBox);
          vec3 p = mod(position + uDrift * (0.6 + seed * 0.7) - uOrigin + b * 0.5, b) - b * 0.5 + uOrigin;
          float ph = seed * 31.7;
          p += vec3(sin(uTime * (0.7 + seed) + ph), sin(uTime * 1.3 + ph * 2.0) * 0.7, cos(uTime * 0.9 + ph * 1.4)) * (1.2 + seed * 1.8);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float d = -mv.z;
          vA = uFade * (0.25 + 0.75 * seed) * smoothstep(1.5, 9.0, d) * smoothstep(uBox * 0.5, uBox * 0.26, d);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uScale * (0.3 + seed * 0.5) / max(d, 1.0);
        }`,
      fragmentShader: `varying float vA; void main() { vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.05, length(c)) * vA; if (a < 0.01) discard; gl_FragColor = vec4(0.94, 0.97, 1.0, a * 0.8);
          #include <colorspace_fragment>
        }`,
    });
    const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 6; group.add(pts);
    return { pts, mat, drift: new THREE.Vector3() };
  })();

  // ---- warm glints caught in the ice
  const glints = (() => {
    const COUNT = 360, pos = new Float32Array(COUNT * 3), ph = new Float32Array(COUNT), sz = new Float32Array(COUNT);
    const sites = [archDefs, wrecks, [{ x: 2200, z: 1720 }], [{ x: 2560, z: 2230 }], [{ x: 2010, z: 1520 }]];
    for (let i = 0; i < COUNT; i++) {
      const grpS = sites[i % sites.length], src = grpS[Math.floor(rnd() * grpS.length)];
      const x = src.x + (rnd() - 0.5) * 200, z = src.z + (rnd() - 0.5) * 200;
      pos[i * 3] = x; pos[i * 3 + 1] = terrain.heightAt(x, z) + 2 + rnd() ** 2 * 50; pos[i * 3 + 2] = z;
      ph[i] = rnd() * 10; sz[i] = 0.5 + rnd() * 1.5;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('ph', new THREE.BufferAttribute(ph, 1)); g.setAttribute('sz', new THREE.BufferAttribute(sz, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `attribute float ph, sz; uniform float uTime; varying float vA;
        void main() {
          vec4 mv = viewMatrix * vec4(position, 1.0); float d = -mv.z;
          vA = pow(max(sin(uTime * (0.8 + ph * 0.35) + ph * 3.0), 0.0), 7.0) * smoothstep(2600.0, 300.0, d) * smoothstep(40.0, 5.0, d);
          gl_Position = projectionMatrix * mv; gl_PointSize = clamp(140.0 * sz / max(d, 1.0), 0.0, 11.0);
        }`,
      fragmentShader: `varying float vA; void main() { vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(c)) * vA; if (a < 0.01) discard; gl_FragColor = vec4(1.0, 0.9, 0.7, a); }`,
    });
    const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 7; group.add(pts);
    return { pts, mat };
  })();

  const weightAt = (x, z) => 1 - smooth(R * 0.88, R * 1.22, Math.hypot(x - cx, z - cz));
  const wind = [0, 0, 0];
  const genMs = performance.now() - t0;
  let tris = 0; group.traverse((o) => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); });

  const api = {
    genMs, tris,
    colliders,
    update(dt, time, windSample, camPos) {
      if (!camPos) return;
      if (windSample) windSample(camPos.x, camPos.y, camPos.z, wind); else { wind[0] = WIND_DIR.x * 12; wind[1] = 0; wind[2] = WIND_DIR.z * 12; }
      const u = snow.mat.uniforms;
      snow.drift.x += wind[0] * dt * 1.3; snow.drift.z += wind[2] * dt * 1.3;
      snow.drift.y += (wind[1] * 0.4 - 3.2) * dt;
      if (snow.drift.y < -70) snow.drift.y = 0;
      u.uOrigin.value.copy(camPos); u.uDrift.value.copy(snow.drift); u.uTime.value = time;
      u.uFade.value = weightAt(camPos.x, camPos.z) * (0.8 + 0.2 * Math.sin(time * 0.5));
      glints.mat.uniforms.uTime.value = time;
    },
    cull(camPos) {
      const p = camPos || new THREE.Vector3(cx, 0, cz);
      for (const it of items) it.o.visible = it.c.distanceTo(p) < it.r + 1750;
      snow.pts.visible = weightAt(p.x, p.z) > 0.01;
    },
  };
  return api;
}

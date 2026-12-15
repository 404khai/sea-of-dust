import * as THREE from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';

// Desert landmarks: arches, pillars, a buried skeleton, temple ruins, rock clusters and banner lines.
// Every builder is deterministic from its seed and returns { group, colliders } in group-local metres,
// base at y = 0, rock extending ~15 m below so it sits in uneven sand. Colliders: sphere { c, r } or capsule { a, b, r }.

const PI = Math.PI, TAU = PI * 2;
export function rng(seed = 1) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function noise(seed) {
  const s = new SimplexNoise({ random: rng(seed * 977 + 31) });
  const n = (x, y, z) => s.noise3d(x, y, z);
  n.fbm = (x, y, z, o = 3) => { let a = 0, f = 1, w = 0.55; for (let i = 0; i < o; i++, f *= 2.07, w *= 0.5) a += w * s.noise3d(x * f + i * 5.3, y * f, z * f); return a; };
  return n;
}
const hyp3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k); return mix(b, a, h) - k * h * (1 - h); };
const col = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

// ---------- shared materials ----------
const GLSL_NOISE = `
float lmH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float lmNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(lmH(i), lmH(i + vec3(1,0,0)), f.x), mix(lmH(i + vec3(0,1,0)), lmH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(lmH(i + vec3(0,0,1)), lmH(i + vec3(1,0,1)), f.x), mix(lmH(i + vec3(0,1,1)), lmH(i + vec3(1,1,1)), f.x), f.y), f.z); }
uniform vec3 uPal[4]; uniform vec3 uSand; uniform vec3 uRimCol; uniform vec4 uK; uniform vec4 uK2;
vec3 lmPal(float id){ float h = fract(sin(id * 12.9898) * 43758.5453); return h < 0.42 ? uPal[0] : h < 0.62 ? uPal[1] : h < 0.9 ? uPal[2] : uPal[3]; }
varying vec3 vLmW; varying vec3 vLmN; varying float vLmY;`;

// k: band strength, base dust, rim, sunlit-top sand; k2: band height, dust height, blotch, cracks
function painterly(mat, { pal = [0xb5532f, 0x8e3b22, 0xc8754a, 0xe8c9a0], k = [0, 0.5, 0.35, 0.4], k2 = [7.5, 14, 1, 0], bands = false } = {}) {
  const U = { uPal: { value: pal.map((h) => new THREE.Color(h)) }, uSand: { value: new THREE.Color(0xe2b77a) }, uRimCol: { value: new THREE.Color(0xffd6a0) }, uK: { value: new THREE.Vector4(...k) }, uK2: { value: new THREE.Vector4(...k2) } };
  mat.userData.uniforms = U;
  if (bands) mat.defines = { LM_BANDS: '' };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLmW; varying vec3 vLmN; varying float vLmY;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvLmW = (modelMatrix * vec4(transformed, 1.0)).xyz; vLmN = normalize(mat3(modelMatrix) * objectNormal); vLmY = transformed.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL_NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 wp = vLmW, wn = normalize(vLmN);
  float n1 = lmNoise(wp * 0.045), n2 = lmNoise(wp * 0.15 + 3.1), n3 = lmNoise(wp * 0.55);
#ifdef LM_BANDS
  float yy = wp.y + (n1 - 0.5) * 6.0 + sin(wp.x * 0.011 + wp.z * 0.008) * 4.0;
  float b = yy / uK2.x + 0.6 * sin(yy * 0.045), id = floor(b), f = fract(b);
  vec3 bc = mix(lmPal(id - 1.0), lmPal(id), smoothstep(0.0, 0.3, f)) * (0.94 + 0.1 * smoothstep(0.4, 1.0, f));
  diffuseColor.rgb *= mix(uPal[0], bc, uK.x);
  diffuseColor.rgb *= 1.0 - 0.22 * smoothstep(0.55, 0.85, lmNoise(wp * vec3(0.11, 0.011, 0.11))) * (1.0 - abs(wn.y));
#endif
  diffuseColor.rgb *= mix(1.0, (0.86 + 0.26 * n2) * (0.95 + 0.1 * n3), uK2.z);
  float cr = abs(lmNoise(wp * vec3(0.09, 0.05, 0.09)) - 0.5) + abs(n3 - 0.5) * 0.04;
  diffuseColor.rgb *= 1.0 - uK2.w * (1.0 - smoothstep(0.0, 0.03, cr));
  float up = smoothstep(0.6, 0.92, wn.y) * smoothstep(0.35, 0.6, n2 + 0.1);
  diffuseColor.rgb = mix(diffuseColor.rgb, uSand, up * uK.w);
  float dust = 1.0 - smoothstep(0.0, uK2.y, vLmY + (n1 - 0.5) * 5.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, uSand * 0.78, dust * uK.y); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += uRimCol * diffuseColor.rgb * uK.z * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);`);
  };
  return mat;
}

let MATS;
export function landmarkMaterials() {
  if (MATS) return MATS;
  const std = (o) => new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.92, metalness: 0, ...o });
  MATS = {
    rock: painterly(std({ name: 'lm-rock' }), { bands: true, pal: [0xb5532f, 0x8e3b22, 0xc8754a, 0xd9a07a], k: [0.72, 0.5, 0.32, 0.55], k2: [5.5, 12, 1, 0] }),
    rockLow: painterly(std({ name: 'lm-rock-low', flatShading: true }), { bands: true, pal: [0xc47c5c, 0xa9644a, 0xd29070, 0xe6c3a0], k: [0.7, 0.45, 0.3, 0.4], k2: [6, 10, 0.35, 0] }),
    bone: painterly(std({ name: 'lm-bone', roughness: 0.82 }), { k: [0, 0.6, 0.38, 0.22], k2: [1, 16, 0.8, 0.42] }),
    stone: painterly(std({ name: 'lm-stone', flatShading: true }), { k: [0, 0.5, 0.3, 0.45], k2: [1, 8, 0.9, 0.18] }),
    sand: painterly(std({ name: 'lm-sand', roughness: 1 }), { k: [0, 0, 0.2, 0], k2: [1, 1, 0.55, 0] }),
    banner: new THREE.MeshStandardMaterial({ name: 'lm-banner', vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, alphaTest: 0.5, map: bannerTexture() }),
    rope: new THREE.MeshStandardMaterial({ name: 'lm-rope', color: 0x4a3324, roughness: 0.95 }),
  };
  return MATS;
}

function bannerTexture() {
  if (typeof document === 'undefined') return null;
  const W = 64, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), r = rng(7);
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(90,40,25,0.45)'; g.fillRect(0, 0, W, 10); g.fillRect(0, 26, W, 4); g.fillRect(0, 150, W, 3);
  g.fillStyle = 'rgba(255,236,190,0.75)'; g.fillRect(0, 36, W, 6);
  g.beginPath(); g.moveTo(W / 2, 54); g.lineTo(W * 0.78, 86); g.lineTo(W / 2, 118); g.lineTo(W * 0.22, 86); g.closePath(); g.fill();
  g.fillStyle = 'rgba(70,30,20,0.4)'; g.fillRect(W / 2 - 3, 70, 6, 32);
  g.globalCompositeOperation = 'destination-out';
  let x = 0; while (x < W) { const w = 3 + r() * 9, top = 150 + r() * 70; g.fillRect(x, top, 1.5 + r() * 2.5, H); g.beginPath(); g.moveTo(x, H); g.lineTo(x + w / 2, 200 + r() * 56); g.lineTo(x + w, H); g.fill(); x += w; }
  for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(r() * W, 120 + r() * 100, 1 + r() * 3, 2 + r() * 6, 0, 0, TAU); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ---------- geometry helpers ----------
class Geo {
  constructor() { this.p = []; this.c = []; this.i = []; }
  get n() { return this.p.length / 3; }
  v(x, y, z, c) { this.p.push(x, y, z); this.c.push(c[0], c[1], c[2]); return this.n - 1; }
  t(a, b, c) { this.i.push(a, b, c); }
  q(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  add(o, m) {
    const base = this.n, v = new THREE.Vector3();
    for (let k = 0; k < o.p.length; k += 3) { v.set(o.p[k], o.p[k + 1], o.p[k + 2]); if (m) v.applyMatrix4(m); this.p.push(v.x, v.y, v.z); }
    this.c.push(...o.c); for (const k of o.i) this.i.push(k + base);
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
}

// surface nets over an SDF (negative inside); coarse pass skips samples far from the surface
function surfaceNets(sdf, min, max, h, g, color) {
  const nx = Math.ceil((max[0] - min[0]) / h), ny = Math.ceil((max[1] - min[1]) / h), nz = Math.ceil((max[2] - min[2]) / h);
  const sx = nx + 1, sxy = sx * (ny + 1), F = new Float32Array(sxy * (nz + 1));
  const S = 3, cx = Math.ceil(nx / S) + 1, cy = Math.ceil(ny / S) + 1, cz = Math.ceil(nz / S) + 1, C = new Float32Array(cx * cy * cz);
  for (let k = 0, q = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) C[q++] = sdf(min[0] + i * S * h, min[1] + j * S * h, min[2] + k * S * h);
  const thr = 1.25 * S * h;
  for (let k = 0, q = 0; k <= nz; k++) {
    const kk = Math.min(Math.floor(k / S), cz - 2), fz = k / S - kk;
    for (let j = 0; j <= ny; j++) {
      const jj = Math.min(Math.floor(j / S), cy - 2), fy = j / S - jj;
      for (let i = 0; i <= nx; i++, q++) {
        const ii = Math.min(Math.floor(i / S), cx - 2), fx = i / S - ii, b = ii + cx * (jj + cy * kk), dy = cx, dz = cx * cy;
        const c00 = mix(C[b], C[b + 1], fx), c10 = mix(C[b + dy], C[b + dy + 1], fx), c01 = mix(C[b + dz], C[b + dz + 1], fx), c11 = mix(C[b + dy + dz], C[b + dy + dz + 1], fx);
        const e = mix(mix(c00, c10, fy), mix(c01, c11, fy), fz);
        F[q] = Math.abs(e) > thr ? e : sdf(min[0] + i * h, min[1] + j * h, min[2] + k * h);
      }
    }
  }
  const V = new Int32Array(nx * ny * nz).fill(-1), off = [0, 1, sx, sx + 1, sxy, sxy + 1, sxy + sx, sxy + sx + 1];
  const E = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7], f = new Float32Array(8), out = [0, 0, 0];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = i + j * sx + k * sxy; let m = 0;
    for (let c = 0; c < 8; c++) { f[c] = F[q + off[c]]; if (f[c] < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    let px = 0, py = 0, pz = 0, cnt = 0;
    for (let e = 0; e < 24; e += 2) {
      const a = E[e], b = E[e + 1];
      if (((m >> a) & 1) === ((m >> b) & 1)) continue;
      const t = f[a] / (f[a] - f[b]);
      px += mix(a & 1, b & 1, t); py += mix((a >> 1) & 1, (b >> 1) & 1, t); pz += mix((a >> 2) & 1, (b >> 2) & 1, t); cnt++;
    }
    const x = min[0] + (i + px / cnt) * h, y = min[1] + (j + py / cnt) * h, z = min[2] + (k + pz / cnt) * h;
    const gx = f[1] + f[3] + f[5] + f[7] - f[0] - f[2] - f[4] - f[6], gy = f[2] + f[3] + f[6] + f[7] - f[0] - f[1] - f[4] - f[5], gz = f[4] + f[5] + f[6] + f[7] - f[0] - f[1] - f[2] - f[3], gl = Math.hypot(gx, gy, gz) || 1;
    color(x, y, z, out, gx / gl, gy / gl, gz / gl);
    V[i + nx * (j + ny * k)] = g.v(x, y, z, out);
  }
  const cell = (i, j, k) => V[i + nx * (j + ny * k)];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? g.q(d, c, b, a) : g.q(a, b, c, d); };
  for (let k = 1; k < nz; k++) for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) {
    const q = i + j * sx + k * sxy, s0 = F[q] < 0;
    if (s0 !== F[q + 1] < 0) quad(cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k), !s0);
    if (s0 !== F[q + sx] < 0) quad(cell(i - 1, j, k - 1), cell(i - 1, j, k), cell(i, j, k), cell(i, j, k - 1), !s0);
    if (s0 !== F[q + sxy] < 0) quad(cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k), !s0);
  }
  return g;
}

// rock vertex colour: ambient occlusion probed from the SDF plus a little variation (multiplier around 1)
const rockColor = (sdf, n, warm = [1, 1, 1]) => (x, y, z, out, gx, gy, gz) => {
  const ao = clamp(sdf(x + gx * 7, y + gy * 7, z + gz * 7) / 7, 0, 1), v = 1 + 0.1 * n(x * 0.05, y * 0.05 + 9, z * 0.05);
  const k = (0.55 + 0.45 * ao) * v * (0.9 + 0.1 * smooth(-10, 40, y));
  out[0] = k * warm[0]; out[1] = k * warm[1]; out[2] = k * warm[2];
};

// generalized box from 8 jittered corners, one colour per face
function box(g, m, sx, sy, sz, r, jit, colorFn) {
  const P = [], v = new THREE.Vector3(), out = [0, 0, 0];
  for (let c = 0; c < 8; c++) P.push(v.set(((c & 1) - 0.5) * sx * (1 + jit * (r() - 0.5)), (((c >> 1) & 1) - 0.5) * sy * (1 + jit * (r() - 0.5)), (((c >> 2) & 1) - 0.5) * sz * (1 + jit * (r() - 0.5))).applyMatrix4(m).clone());
  for (const f of [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]]) {
    const [a, b, c, d] = f.map((i) => P[i]), nrm = new THREE.Vector3().subVectors(c, a).cross(new THREE.Vector3().subVectors(d, b)).normalize();
    colorFn((a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2, nrm, out);
    const i0 = g.n; for (const p of [a, b, c, d]) g.v(p.x, p.y, p.z, out);
    g.q(i0, i0 + 1, i0 + 2, i0 + 3);
  }
}

// swept tube with optional elliptical section and noisy radius; pts are Vector3
function tube(g, pts, radFn, seg, colorFn, n, amp = 0.12, caps = true) {
  const N = pts.length, T = [], Nn = [], out = [0, 0, 0];
  for (let i = 0; i < N; i++) T.push(new THREE.Vector3().subVectors(pts[Math.min(i + 1, N - 1)], pts[Math.max(i - 1, 0)]).normalize());
  let nrm = Math.abs(T[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  nrm = nrm.sub(T[0].clone().multiplyScalar(nrm.dot(T[0]))).normalize();
  const base = g.n, bin = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    nrm.sub(T[i].clone().multiplyScalar(nrm.dot(T[i]))).normalize(); bin.crossVectors(T[i], nrm);
    const u = i / (N - 1), [rx, ry] = radFn(u), p = pts[i];
    for (let s = 0; s < seg; s++) {
      const a = s / seg * TAU, ca = Math.cos(a), sa = Math.sin(a);
      q.copy(nrm).multiplyScalar(ca * rx).addScaledVector(bin, sa * ry);
      const k = 1 + amp * n((p.x + q.x) * 0.09, (p.y + q.y) * 0.09, (p.z + q.z) * 0.09);
      const x = p.x + q.x * k, y = p.y + q.y * k, z = p.z + q.z * k;
      colorFn(x, y, z, u, q.y / Math.max(rx, ry, 1e-3), out); g.v(x, y, z, out);
    }
  }
  for (let i = 0; i < N - 1; i++) for (let s = 0; s < seg; s++) {
    const a = base + i * seg + s, b = base + i * seg + (s + 1) % seg;
    g.q(a, b, b + seg, a + seg);
  }
  if (caps) for (const [i, dir] of [[0, -1], [N - 1, 1]]) {
    const p = pts[i], [rx] = radFn(i / (N - 1)); colorFn(p.x, p.y, p.z, i / (N - 1), 0, out);
    const c = g.v(p.x + T[i].x * rx * 0.5 * dir, p.y + T[i].y * rx * 0.5 * dir, p.z + T[i].z * rx * 0.5 * dir, out);
    for (let s = 0; s < seg; s++) { const a = base + i * seg + s, b = base + i * seg + (s + 1) % seg; dir > 0 ? g.t(a, b, c) : g.t(b, a, c); }
  }
}

// sand drift heightfield piled against a footprint: dist(x, z) < 0 inside the landmark
function sandDrift(g, dist, x0, z0, x1, z1, { H = 7, fall = 16, h = 3, n }) {
  const nx = Math.ceil((x1 - x0) / h), nz = Math.ceil((z1 - z0) / h), Y = new Float32Array((nx + 1) * (nz + 1)), id = new Int32Array(Y.length).fill(-1);
  const lo = col(0xd29c63), hi = col(0xe4b87c), out = [0, 0, 0];
  for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * h, z = z0 + k * h, d = dist(x, z), w = 0.7 + 0.6 * (0.5 + 0.5 * n(x * 0.012, 3.3, z * 0.012));
    Y[i + k * (nx + 1)] = (H * w + 1.2) * Math.exp(-((Math.max(0, d) / (fall * w)) ** 1.3)) * smooth(0, 0.15, Math.min(i, k, nx - i, nz - k) / Math.max(nx, nz)) + 0.35 * n(x * 0.08, 0, z * 0.08) - 1.2;
  }
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const c = [i + k * (nx + 1), i + 1 + k * (nx + 1), i + 1 + (k + 1) * (nx + 1), i + (k + 1) * (nx + 1)];
    if (c.every((q) => Y[q] < -1.1)) continue;
    for (const q of c) if (id[q] < 0) {
      const x = x0 + (q % (nx + 1)) * h, z = z0 + Math.floor(q / (nx + 1)) * h, y = Y[q], t = clamp(0.45 + y / H * 0.4 + 0.25 * n(x * 0.03, 1, z * 0.03));
      for (let a = 0; a < 3; a++) out[a] = mix(lo[a], hi[a], t);
      id[q] = g.v(x, y, z, out);
    }
    g.q(id[c[0]], id[c[3]], id[c[2]], id[c[1]]);
  }
}

function finish(parts, colliders, name) {
  const group = new THREE.Group(); group.name = name;
  for (const [g, mat] of parts) {
    if (!g.i.length) continue;
    const mesh = new THREE.Mesh(g.geometry(), mat); mesh.castShadow = mesh.receiveShadow = true; mesh.name = `${name}-${mat.name}`;
    group.add(mesh);
  }
  group.userData.colliders = colliders;
  return { group, colliders };
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const arr = (v) => [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)];
const capsule = (a, b, r) => ({ type: 'capsule', a: arr(a), b: arr(b), r: +r.toFixed(2) });
const sphere = (c, r) => ({ type: 'sphere', c: arr(c), r: +r.toFixed(2) });

// capsule chain SDF (varying radius); pts [x,y,z][], rad[], zs = section depth scale along Z
function chainSDF(pts, rad, zs = 1) {
  const n = pts.length - 1, A = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) {
    const [ax, ay, az] = pts[i], [bx, by, bz] = pts[i + 1], dx = bx - ax, dy = by - ay, dz = (bz - az) / zs;
    A.set([ax, ay, az / zs, dx, dy, dz, 1 / (dx * dx + dy * dy + dz * dz || 1), rad[i], rad[i + 1]], i * 9);
  }
  return (x, y, z) => {
    let best = 1e9; z /= zs;
    for (let o = 0; o < n * 9; o += 9) {
      const px = x - A[o], py = y - A[o + 1], pz = z - A[o + 2], t = clamp((px * A[o + 3] + py * A[o + 4] + pz * A[o + 5]) * A[o + 6]);
      const qx = px - A[o + 3] * t, qy = py - A[o + 4] * t, qz = pz - A[o + 5] * t, d = Math.sqrt(qx * qx + qy * qy + qz * qz) - A[o + 7] - (A[o + 8] - A[o + 7]) * t;
      if (d < best) best = d;
    }
    return best * Math.min(1, zs);
  };
}
const sdBox = (x, y, z, bx, by, bz, r) => { const qx = Math.abs(x) - bx + r, qy = Math.abs(y) - by + r, qz = Math.abs(z) - bz + r; const ax = Math.max(qx, 0), ay = Math.max(qy, 0), az = Math.max(qz, 0); return Math.sqrt(ax * ax + ay * ay + az * az) + Math.min(Math.max(qx, qy, qz), 0) - r; };
const strata = (n, x, y, z, L = 8.5, depth = 1.8, amp = 3) => { const yy = (y + 4 * n(x * 0.008, 0.5, z * 0.008)) / L, id = Math.floor(yy); return depth * (1 - smooth(0, 0.35, yy - id)) - amp * n(x * 0.03 + id * 1.7, id * 3.1, z * 0.03); };

// ---------- arch ----------
function archCurve(span, height, T, n, side) {
  const a = span / 2 + T * 0.65, b = height + T * 0.45, pts = [], rad = [], N = 26;
  for (let i = 0; i <= N; i++) {
    const t = i / N * PI, c = Math.cos(t), s = Math.sin(t), fl = (1 - s) ** 2, heavy = Math.sign(c) === side ? 1.25 : 1;
    pts.push([a * Math.sign(c) * Math.abs(c) ** 0.7 + Math.sign(c) * T * 0.38 * fl * heavy, b * s + T * 0.06 * n(i * 0.21, 2, 0), T * 0.12 * n(i * 0.17, 5, 1)]);
    rad.push(T * 0.5 * (1 + 0.55 * fl * heavy) * (1 + 0.12 * n(i * 0.3, 7, 3)));
  }
  pts.unshift([pts[0][0] + T * 0.15, -22, pts[0][2]]); rad.unshift(rad[0] * 1.15);
  pts.push([pts.at(-1)[0] - T * 0.15, -22, pts.at(-1)[2]]); rad.push(rad.at(-1) * 1.15);
  return { pts, rad, a, b };
}

export function buildArch({ span = 160, height = 120, thickness = 28, seed = 1, style = 'red' } = {}) {
  const r = rng(seed), n = noise(seed), T = thickness, side = r() < 0.5 ? -1 : 1, M = landmarkMaterials();
  const { pts, rad, a, b } = archCurve(span, height, T, n, side);
  const colliders = [];
  for (let i = 1; i < pts.length - 2; i += 3) { const j = Math.min(i + 3, pts.length - 2); colliders.push(capsule(V3(...pts[i]), V3(...pts[j]), Math.min(rad[i], rad[j]) * 0.95)); }
  const bx = side * (a + T * 1.25), bh = height * (0.42 + 0.15 * r()), bw = T * (0.9 + 0.3 * r()), bd = T * (1.1 + 0.3 * r());
  colliders.push(capsule(V3(bx, 0, 0), V3(bx, Math.max(0, bh - bw), 0), bw));
  const boulders = []; for (let i = 0; i < 7; i++) { const s = i % 2 ? 1 : -1; boulders.push([s * (a + T * (0.4 + r() * 1.6)), 1 + r() * 3, (r() - 0.5) * T * 3.2, 4 + r() * 7]); }
  const rock = new Geo(), sand = new Geo();
  if (style === 'lowpoly') {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = col(0xffffff);
    const cf = (x, y, z, nrm, out) => { const k = (0.8 + 0.2 * nrm.y) * (0.92 + 0.16 * r()) * (0.85 + 0.15 * smooth(-5, 30, y)); out[0] = c[0] * k; out[1] = c[1] * k; out[2] = c[2] * k; };
    const crv = new THREE.CatmullRomCurve3(pts.map((p) => V3(...p))), L = crv.getLength(), cnt = Math.ceil(L / (T * 0.36));
    for (let i = 0; i <= cnt; i++) {
      const u = i / cnt, p = crv.getPointAt(u), rr = mix(rad[Math.floor(u * (rad.length - 1))], rad[Math.ceil(u * (rad.length - 1))], 0.5);
      p.x += Math.sign(p.x) * rr * 0.25; p.y += rr * 0.2 * smooth(0.4, 0.9, p.y / b);
      const tg = crv.getTangentAt(u), roll = Math.atan2(tg.y, tg.x), along = Math.abs(tg.y) < 0.75;
      for (let k = 0; k < 2; k++) {
        const sx = rr * (1.5 + r() * 0.8), sy = rr * (1.0 + r() * 0.5), sz = rr * (1.7 + r() * 0.6);
        e.set((r() - 0.5) * 0.16, (r() - 0.5) * 0.35, (along ? roll + (roll > PI / 2 ? -PI : roll < -PI / 2 ? PI : 0) : 0) + (r() - 0.5) * 0.2); q.setFromEuler(e);
        m.compose(V3(p.x + (r() - 0.5) * rr * 0.6, p.y + (r() - 0.5) * rr * 0.5, p.z + (r() - 0.5) * rr * 0.7), q, V3(1, 1, 1));
        box(rock, m, sx, sy, sz, r, 0.18, cf);
      }
    }
    for (let y = -20; y < bh; y += 7 + r() * 5) for (let k = 0; k < 3; k++) {
      const w = bw * (1 - 0.3 * smooth(0, bh, y)); e.set((r() - 0.5) * 0.15, r() * PI, (r() - 0.5) * 0.15); q.setFromEuler(e);
      m.compose(V3(bx + (r() - 0.5) * w, y, (r() - 0.5) * bd), q, V3(1, 1, 1)); box(rock, m, w * (1 + r() * 0.6), 8 + r() * 6, bd * (0.8 + r() * 0.6), r, 0.3, cf);
    }
    for (const [x, y, z, s] of boulders) { e.set(r() * 0.4, r() * PI, r() * 0.4); q.setFromEuler(e); m.compose(V3(x, y - s * 0.3, z), q, V3(1, 1, 1)); box(rock, m, s * 2, s * 1.3, s * 1.6, r, 0.4, cf); }
    for (let i = 0; i < 40; i++) { const ang = r() * TAU, d = a * (0.85 + r() * 1.0), s = 0.8 + r() * 2.5; e.set(r(), r() * PI, r()); q.setFromEuler(e); m.compose(V3(Math.cos(ang) * d, s * 0.2, Math.sin(ang) * d * 0.6), q, V3(1, 1, 1)); box(rock, m, s * 1.5, s, s * 1.2, r, 0.4, cf); }
    sandDrift(sand, (x, z) => Math.min(Math.abs(Math.abs(x) - a) - T * 0.8 + Math.max(0, Math.abs(z) - T) * 0.5, Math.hypot(x - bx, z) - bw * 1.2), -a - T * 3.5, -T * 3.5, a + T * 3.5, T * 3.5, { H: 9, fall: 10, n });
    return finish([[rock, M.rockLow], [sand, M.sand]], colliders, 'arch-lowpoly');
  }
  const chain = chainSDF(pts, rad, 1.25);
  const sdf = (x, y, z) => {
    let d = chain(x, y, z);
    d = smin(d, sdBox(x - bx, y - (bh - 22) / 2, z, bw, (bh + 22) / 2, bd, 6), 10);
    for (const [px, py, pz, s] of boulders) d = smin(d, hyp3(x - px, (y - py) * 1.4, z - pz) - s, 4);
    if (d > 14) return d;
    d -= T * 0.14 * n.fbm(x * 0.018, y * 0.018, z * 0.018) + 1.6 * n(x * 0.09, y * 0.012, z * 0.09);
    d += strata(n, x, y, z, 9, 2.2, T * 0.12);
    return Math.max(d, -16 - y);
  };
  const W = a + T * 2.6 + 12, D = T * 2.4 + 12;
  surfaceNets(sdf, [-W, -19, -D], [W, b + T + 6, D], 2.9, rock, rockColor(sdf, n));
  sandDrift(sand, (x, z) => sdf(x, 1.5, z), -W, -D - 10, W, D + 10, { H: 10, fall: 11, n });
  return finish([[rock, M.rock], [sand, M.sand]], colliders, 'arch');
}

// ---------- pillar ----------
function pillarSDF({ height: H, radius: R, seed, tower = false }, n, r) {
  const hoodoo = !tower && r() < 0.55, p = 3.2 + r() * 2.5, asp = 1 + r() * 0.4, rot = r() * PI, cs = Math.cos(rot), sn = Math.sin(rot);
  const neck = 0.55 + r() * 0.2, capH = hoodoo ? 0.84 : 2;
  const talus = []; for (let i = 0; i < 5; i++) { const ang = r() * TAU, d = R * (1.1 + r() * 0.5); talus.push([Math.cos(ang) * d, r() * 2, Math.sin(ang) * d, R * (0.25 + r() * 0.3)]); }
  const prof = (y) => {
    const u = y / H; let k = 1.18 - 0.22 * smooth(0, 0.5, u) + 0.4 * smooth(0, -16, y);
    if (hoodoo) k -= 0.3 * Math.exp(-(((u - neck) / 0.12) ** 2)) - (u > capH ? 0.32 : 0) * smooth(capH, capH + 0.015, u);
    return R * k;
  };
  const sdf = (x, y, z) => {
    const lx = x * cs - z * sn, lz = (x * sn + z * cs) / asp, rs = (Math.abs(lx) ** p + Math.abs(lz) ** p) ** (1 / p);
    let d = (rs - prof(y)) * 0.8;
    const top = H - (hoodoo ? 0 : 7 * Math.floor(clamp(n(x * 0.04, 0, z * 0.04) + 0.4) * 2));
    d = Math.max(d, y - top);
    for (const [px, py, pz, s] of talus) d = smin(d, hyp3(x - px, (y - py) * 1.3, z - pz) - s, 3);
    if (d > 12) return d;
    d -= R * 0.1 * n.fbm(x * 0.035, y * 0.02, z * 0.035) + R * 0.07 * n(x * 0.1, y * 0.008, z * 0.1);
    d += strata(n, x, y, z, 6 + (seed % 4) * 1.3, 1.4 * Math.min(1, R / 14), R * 0.12);
    return Math.max(d, -16 - y);
  };
  return { sdf, ext: R * (1.9 + 0.4 * asp) + 6, hoodoo, prof };
}

export function buildPillar({ height = 90, radius = 14, seed = 1 } = {}) {
  const r = rng(seed), n = noise(seed + 11), M = landmarkMaterials(), rock = new Geo(), sand = new Geo();
  const { sdf, ext, prof } = pillarSDF({ height, radius, seed }, n, r);
  surfaceNets(sdf, [-ext, -19, -ext], [ext, height + 6, ext], clamp(radius / 7, 1.2, 2.4), rock, rockColor(sdf, n));
  sandDrift(sand, (x, z) => sdf(x, 1.5, z), -ext - 14, -ext - 14, ext + 14, ext + 14, { H: 5 + radius * 0.25, fall: 6 + radius * 0.3, h: 2.5, n });
  const colliders = []; for (let y = 0; y < height; y += height / 4) { const rr = Math.max(prof(y), prof(y + height / 4)) * 1.05; colliders.push(capsule(V3(0, y, 0), V3(0, Math.max(y, Math.min(height - rr * 0.6, y + height / 4)), 0), rr)); }
  return finish([[rock, M.rock], [sand, M.sand]], colliders, 'pillar');
}

// ---------- rock cluster ----------
export function buildRockCluster({ radius = 40, seed = 1 } = {}) {
  const r = rng(seed), n = noise(seed + 23), M = landmarkMaterials(), rock = new Geo(), sand = new Geo(), colliders = [], blobs = [];
  const mesas = 1 + Math.floor(r() * 2);
  for (let i = 0; i < mesas; i++) {
    const ang = r() * TAU, d = radius * r() * 0.5, H = radius * (0.35 + r() * 0.45), R = radius * (0.14 + r() * 0.1), ox = Math.cos(ang) * d, oz = Math.sin(ang) * d;
    const { sdf, ext } = pillarSDF({ height: H, radius: R, seed: seed * 7 + i, tower: true }, n, r);
    const g = surfaceNets(sdf, [-ext, -19, -ext], [ext, H + 5, ext], clamp(R / 5, 1, 2.2), new Geo(), rockColor(sdf, n));
    rock.add(g, new THREE.Matrix4().makeTranslation(ox, 0, oz));
    blobs.push([ox, oz, R * 1.2]); colliders.push(capsule(V3(ox, 0, oz), V3(ox, Math.max(0, H - R), oz), R * 1.15));
  }
  const ico = new THREE.IcosahedronGeometry(1, 1), P = ico.attributes.position, m = new THREE.Matrix4(), q = new THREE.Quaternion(), out = [0, 0, 0];
  const cnt = 14 + Math.floor(radius / 4 + r() * 8);
  for (let i = 0; i < cnt; i++) {
    const ang = r() * TAU, d = radius * Math.sqrt(r()), s = (2.5 + r() ** 1.5 * radius * 0.26) * (1.2 - d / radius * 0.5), x = Math.cos(ang) * d, z = Math.sin(ang) * d;
    if (blobs.some(([bx, bz, br]) => Math.hypot(x - bx, z - bz) < br + s * 0.5)) continue;
    const sc = V3(s * (1 + r() * 0.6), s * (0.55 + r() * 0.4), s * (0.8 + r() * 0.5)), y = sc.y * (0.3 + r() * 0.35);
    q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.4, r() * TAU, (r() - 0.5) * 0.4)); m.compose(V3(x, y, z), q, sc);
    const g = new Geo(), v = new THREE.Vector3(), seedOff = r() * 50;
    for (let k = 0; k < P.count; k++) {
      v.fromBufferAttribute(P, k); const f = 1 + 0.22 * n(v.x * 1.4 + seedOff, v.y * 1.4, v.z * 1.4) + 0.08 * n(v.x * 4, v.y * 4 + seedOff, v.z * 4);
      v.multiplyScalar(f); if (v.y < -0.3) v.y = -0.3 - (v.y + 0.3) * 0.2; v.applyMatrix4(m);
      const k2 = (0.7 + 0.3 * smooth(-0.5, 1.5, (v.y - y) / sc.y + 0.5)) * (0.95 + 0.1 * r()); out[0] = k2; out[1] = k2 * 0.97; out[2] = k2 * 0.95;
      g.v(v.x, v.y, v.z, out); if (k % 3 === 2) g.t(k - 2, k - 1, k);
    }
    rock.add(g); blobs.push([x, z, sc.x * 0.9]);
    if (s > 4) colliders.push(sphere(V3(x, y, z), Math.max(sc.x, sc.z) * 0.85));
  }
  ico.dispose();
  sandDrift(sand, (x, z) => Math.min(...blobs.map(([bx, bz, br]) => Math.hypot(x - bx, z - bz) - br)), -radius * 1.4, -radius * 1.4, radius * 1.4, radius * 1.4, { H: 2 + radius * 0.07, fall: 5 + radius * 0.08, h: 3, n });
  return finish([[rock, M.rock], [sand, M.sand]], colliders, 'rocks');
}

// ---------- skeleton ----------
export function buildSkeleton({ length = 320, seed = 1 } = {}) {
  const r = rng(seed), n = noise(seed + 41), M = landmarkMaterials(), s = length / 320, bone = new Geo(), sand = new Geo(), colliders = [], entries = [];
  const B = col(0xe8dcc4), Bs = col(0xb9a88a), Bd = col(0x9c8566);
  const bc = (x, y, z, u, ny, out) => { const t = clamp(0.3 + 0.4 * ny + 0.2 * smooth(-4, 50 * s, y) + 0.2 * n(x * 0.06, y * 0.06, z * 0.06)), d = smooth(7 * s, -3, y); for (let a = 0; a < 3; a++) out[a] = mix(mix(Bs[a], B[a], t), Bd[a], d * 0.6); };
  const spine = new THREE.CatmullRomCurve3([[-0.56, -22], [-0.44, -2], [-0.32, 22], [-0.18, 52], [-0.02, 74], [0.12, 72], [0.24, 50], [0.32, 30], [0.37, 22]].map(([z, y], i) => V3(n(i * 0.4, 1, 0) * 8 * s, y * s, z * length)));
  const sp = (u) => spine.getPointAt(u);
  // vertebrae
  const NV = 44;
  for (let i = 0; i < NV; i++) {
    const u = (i + 0.5) / NV, p = sp(u), t = spine.getTangentAt(u), sz = s * (0.55 + 0.6 * Math.sin(clamp((u - 0.05) / 0.85) * PI) ** 0.7), neck = u > 0.78, tail = u < 0.3;
    tube(bone, [p.clone().addScaledVector(t, -3.6 * sz), p, p.clone().addScaledVector(t, 3.6 * sz)], (v) => [5.6 * sz * (1 - 0.3 * Math.sin(v * PI)), 4.8 * sz * (1 - 0.3 * Math.sin(v * PI))], 9, bc, n, 0.1);
    const up = V3(0, 1, 0).addScaledVector(t, neck ? 0.1 : -0.45).normalize(), sl = (neck ? 5 : tail ? 9 : 17) * sz * (0.85 + r() * 0.3);
    const sp0 = p.clone().addScaledVector(up, 3 * sz), sp1 = p.clone().addScaledVector(up, sl).addScaledVector(t, -sl * 0.25);
    tube(bone, [sp0, sp0.clone().lerp(sp1, 0.5).add(V3(0, 0, -sl * 0.06)), sp1], (v) => [2.3 * sz * (1 - v * 0.85), 1.1 * sz * (1 - v * 0.6)], 6, bc, n, 0.1);
    if (!tail) for (const sd of [-1, 1]) { const a0 = p.clone().add(V3(sd * 3 * sz, 0.5 * sz, 0)); tube(bone, [a0, a0.clone().add(V3(sd * 7.5 * sz, -1.5 * sz, -1.5 * sz))], (v) => [1.6 * sz * (1 - v * 0.7), 1.1 * sz * (1 - v * 0.6)], 5, bc, n, 0.08); }
  }
  for (let u = 0; u < 0.98; u += 0.08) { const a0 = sp(u), b0 = sp(Math.min(1, u + 0.08)); if (Math.max(a0.y, b0.y) > -3) colliders.push(capsule(a0, b0, 7 * s)); }
  entries.push([sp(0.12).x, sp(0.12).z, 10 * s]);
  // ribs: elliptic arcs from the spine down into the sand, a tunnel along Z
  const NR = 9;
  for (let i = 0; i < NR; i++) {
    const zr = mix(-0.1, 0.17, i / (NR - 1)) * length, env = 0.78 + 0.22 * Math.sin(i / (NR - 1) * PI);
    let su = 0.5; for (let k = 0; k < 30; k++) { const pz = sp(su).z; su += (zr - pz) / length * 0.9; su = clamp(su); }
    const top = sp(su), W = Math.max(54 * s, 48) * env, Hr = (top.y - 18 * s), yc = top.y - Hr;
    for (const sd of [-1, 1]) {
      const broken = r() < 0.22, th1 = broken ? 1.4 + r() * 0.5 : Math.acos(clamp((-14 - yc) / Hr, -1, 1)), pts = [], NP = 18;
      for (let k = 0; k <= NP; k++) { const th = 0.06 + (th1 - 0.06) * k / NP; pts.push(V3(top.x + sd * W * Math.sin(th) * (1 + 0.05 * n(i, k * 0.2, sd)), yc + Hr * Math.cos(th) - 2 * s, top.z - 14 * s * (th / 2.2) ** 1.5 + 3 * s * Math.sin(th * 2))); }
      tube(bone, pts, (v) => [4.4 * s * env * (1 - (broken ? 0.8 : 0.35) * v ** 1.5) * (1 + 0.25 * Math.exp(-v * 12)), 3 * s * env * (1 - 0.3 * v)], 10, bc, n, 0.1);
      for (let k = 0; k < NP; k += 6) colliders.push(capsule(pts[k], pts[Math.min(NP, k + 6)], 4 * s * env));
      if (!broken) entries.push([pts.at(-1).x, pts.at(-1).z, 6 * s]);
    }
  }
  // pelvis wings, femur, tusks/loose bones
  const ico = new THREE.IcosahedronGeometry(1, 2), IP = ico.attributes.position, out = [0, 0, 0];
  const blob = (m, k0 = 0.18) => { const v = new THREE.Vector3(), g = new Geo(); for (let k = 0; k < IP.count; k++) { v.fromBufferAttribute(IP, k); v.multiplyScalar(1 + k0 * n(v.x * 1.7, v.y * 1.7, v.z * 1.7 + k0)); v.applyMatrix4(m); bc(v.x, v.y, v.z, 0.5, 0.3, out); g.v(v.x, v.y, v.z, out); } for (let k = 0; k < IP.count; k += 3) g.t(k, k + 1, k + 2); bone.add(g); };
  const hip = sp(0.27);
  for (const sd of [-1, 1]) {
    const c = hip.clone().add(V3(sd * 13 * s, -8 * s, 0)), m = new THREE.Matrix4().compose(c, new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 0, sd * 0.5)), V3(5 * s, 22 * s, 15 * s));
    blob(m); colliders.push(sphere(c, 15 * s)); entries.push([c.x, c.z, 14 * s]);
    const f0 = c.clone().add(V3(sd * 4 * s, -6 * s, 2 * s)), f1 = f0.clone().add(V3(sd * 26 * s, -24 * s, 18 * s));
    tube(bone, [f0, f0.clone().lerp(f1, 0.5), f1], (v) => [(3.6 - 1.2 * Math.sin(v * PI)) * s, (3.6 - 1.2 * Math.sin(v * PI)) * s], 8, bc, n, 0.12);
    entries.push([f1.x, f1.z, 6 * s]);
  }
  for (let i = 0; i < 5; i++) {
    const x = (r() < 0.5 ? -1 : 1) * (75 + r() * 50) * s, z = (r() - 0.5) * length * 0.8, L = (14 + r() * 22) * s, ang = r() * TAU, tilt = 0.15 + r() * 0.6;
    const a0 = V3(x, -4 * s, z), a1 = V3(x + Math.cos(ang) * L, -4 * s + L * tilt, z + Math.sin(ang) * L);
    tube(bone, [a0, a0.clone().lerp(a1, 0.5).add(V3(0, 2 * s, 0)), a1], (v) => [2.4 * s * (1 - 0.8 * v), 2 * s * (1 - 0.7 * v)], 7, bc, n, 0.1);
    entries.push([x, z, 4 * s]);
  }
  // skull: SDF cranium + snout + jaw with sockets, then horns and teeth as tubes
  const SK = 1.0 * s, snout = chainSDF([[0, -1, 6], [0, -4, 26], [0, -7, 44]], [11, 8, 5]), jaws = [-1, 1].map((sd) => chainSDF([[sd * 10, -10, -6], [sd * 7, -14, 20], [sd * 3, -15, 40]], [4.5, 3.6, 2.6])), sdfS = (x, y, z) => {
    let d = Math.hypot(x / 15, y / 12, z / 17) * 12 - 12;
    d = smin(d, snout(x, y, z), 6);
    d = smin(d, Math.hypot((x - 0) / 18, (y - 6) / 4, (z + 2) / 9) * 4 - 4, 4);
    for (const sd of [-1, 1]) { d = smin(d, jaws[(sd + 1) / 2](x, y, z), 3); d = Math.max(d, -(Math.hypot(x - sd * 10.5, y - 3, z - 9) - 5.2)); d = Math.max(d, -(Math.hypot(x - sd * 13, y + 4, z + 6) - 4.5)); }
    d = Math.max(d, -(Math.hypot(x / 1.4, y - 1, z - 40) - 2.8));
    return d - 1.1 * n.fbm(x * 0.12, y * 0.12, z * 0.12, 2);
  };
  const sk = new Geo(); surfaceNets(sdfS, [-22, -22, -22], [22, 20, 50], 1.5, sk, (x, y, z, o, gx, gy, gz) => { const ao = clamp(sdfS(x + gx * 4, y + gy * 4, z + gz * 4) / 4); bc(x, y * s + 20 * s, z, 0.5, gy * 0.6 + ao - 0.6, o); });
  for (const sd of [-1, 1]) {
    const hp = []; for (let k = 0; k <= 10; k++) { const t = k / 10; hp.push(V3(sd * (11 + 14 * t), 9 + 10 * t - 14 * t * t, -6 - 26 * t)); }
    tube(sk, hp, (v) => [3.4 * (1 - 0.92 * v), 3.4 * (1 - 0.92 * v)], 8, bc, n, 0.06);
    for (let k = 0; k < 6; k++) { const z = 16 + k * 4.6, x = sd * (8.6 - k * 0.9), L = k === 0 ? 9 : 3.8 + r() * 1.5; tube(sk, [V3(x, -9.5, z), V3(x * 1.05, -9.5 - L * 0.6, z + 0.3), V3(x * 1.05, -9.5 - L, z + 0.8)], (v) => [1.5 * (1 - 0.9 * v), 1.5 * (1 - 0.9 * v)], 5, bc, n, 0, true); }
  }
  const skP = sp(1).clone().add(V3(4 * s, -8 * s, 6 * s)), skQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.22, 0.3, 0.28));
  bone.add(sk, new THREE.Matrix4().compose(skP, skQ, V3(SK, SK, SK)));
  colliders.push(sphere(skP, 17 * s), capsule(skP.clone().add(V3(0, -2, 10 * s).applyQuaternion(skQ)), skP.clone().add(V3(0, -6 * s, 42 * s).applyQuaternion(skQ)), 9 * s));
  entries.push([skP.x, skP.z + 18 * s, 22 * s]);
  ico.dispose();
  const ext = length * 0.6;
  sandDrift(sand, (x, z) => Math.min(...entries.map(([ex, ez, er]) => Math.hypot(x - ex, z - ez) - er)), -150 * s, -ext, 150 * s, ext, { H: 8 * s, fall: 9 * s, h: 4 * s, n });
  return finish([[bone, M.bone], [sand, M.sand]], colliders, 'skeleton');
}

// ---------- ruins ----------
export function buildRuins({ width = 160, depth = 90, seed = 1 } = {}) {
  const r = rng(seed), n = noise(seed + 53), M = landmarkMaterials(), g = new Geo(), sand = new Geo(), colliders = [], foot = [];
  const L0 = col(0xe9d6ae), L1 = col(0xcdb184), L2 = col(0xb8976b), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const sc = (tone) => (x, y, z, nrm, out) => { const t = clamp(tone + 0.18 * nrm.y + 0.12 * n(x * 0.05, y * 0.05, z * 0.05)); const d = smooth(4, -2, y) * 0.5; for (let a = 0; a < 3; a++) out[a] = mix(mix(L2[a], L1[a], t * 1.6), L0[a], Math.max(0, t * 1.6 - 1) ) * (1 - d * 0.25); };
  const blk = (x, y, z, sx, sy, sz, yaw = 0, tone = 0.55, jit = 0.06, pitch = 0, roll = 0) => { e.set(pitch, yaw, roll); q.setFromEuler(e); m.compose(V3(x, y, z), q, V3(1, 1, 1)); box(g, m, sx, sy, sz, r, jit, sc(tone)); };
  const drum = (mat, rad0, rad1, h, tone, broken) => {
    const F = 12, base = g.n, out = [0, 0, 0], v = new THREE.Vector3();
    for (let ring = 0; ring < 2; ring++) for (let k = 0; k < F * 2; k++) {
      const a = k / (F * 2) * TAU, rr = (ring ? rad1 : rad0) * (k % 2 ? 0.9 : 1) * (1 + 0.04 * (r() - 0.5));
      const y = ring ? h - (broken ? r() * broken : 0) : 0;
      v.set(Math.cos(a) * rr, y, Math.sin(a) * rr).applyMatrix4(mat); sc(tone)(v.x, v.y, v.z, { y: ring ? 0.2 : -0.2 }, out); g.v(v.x, v.y, v.z, out);
    }
    for (let k = 0; k < F * 2; k++) { const a = base + k, b = base + (k + 1) % (F * 2); g.q(a, a + F * 2, b + F * 2, b); }
    v.set(0, h - (broken ? broken * 0.5 : 0), 0).applyMatrix4(mat); sc(tone + 0.1)(v.x, v.y, v.z, { y: 1 }, out); const c = g.v(v.x, v.y, v.z, out);
    for (let k = 0; k < F * 2; k++) g.t(base + F * 2 + (k + 1) % (F * 2), base + F * 2 + k, c);
  };
  const column = (x, z, H, R, broken, tone) => {
    const tilt = broken ? (r() - 0.5) * 0.06 : (r() - 0.5) * 0.025, yaw = r() * TAU, top = broken ? H * (0.25 + r() * 0.5) : H;
    blk(x, 0.9, z, R * 3, 3.6, R * 3, 0, tone - 0.05, 0.04);
    let y = 2.7; const mm = new THREE.Matrix4();
    while (y < top - 0.5) {
      const h = Math.min(top - y, 4.5 + r() * 2), last = y + h >= top - 0.5;
      e.set(tilt + (r() - 0.5) * 0.01, yaw + r(), tilt * 0.5); q.setFromEuler(e); mm.compose(V3(x + (r() - 0.5) * 0.25 + tilt * y, y, z + (r() - 0.5) * 0.25), q, V3(1, 1, 1));
      const t = (y - 2.7) / (H - 2.7); drum(mm, R * (1 - 0.1 * t), R * (1 - 0.1 * (t + h / H)), h - 0.15, tone + (r() - 0.5) * 0.12, broken && last ? 2.5 + r() * 2 : 0);
      y += h;
    }
    if (!broken) { e.set(0, 0, 0); q.setFromEuler(e); mm.compose(V3(x + tilt * H, H, z), q, V3(1, 1, 1)); drum(mm, R * 0.92, R * 1.3, 1.6, tone + 0.05, 0); blk(x + tilt * H, H + 2.5, z, R * 2.9, 1.8, R * 2.9, 0, tone + 0.1, 0.04); }
    colliders.push(capsule(V3(x, 0, z), V3(x + tilt * top, Math.max(R, top - R * 1.2), z), R * 1.25));
    return top;
  };
  const aisle = Math.max(56, width * 0.38), xIn = aisle / 2 + 5, xOut = Math.min(width / 2 - 6, xIn + 18), nC = Math.max(4, Math.round(depth / 13)), dz = depth / (nC - 1);
  const H = 32 + r() * 9, R = 2.6 + r() * 0.5;
  // stylobates with steps facing the aisle
  for (const sd of [-1, 1]) {
    const cx = sd * (xIn + xOut) / 2, w = xOut - xIn + 10;
    for (let s = 0; s < 3; s++) blk(cx + sd * s * 1.6, -2 + s * 0.9, 0, w - s * 3.2, 4 + s * 0.1, depth + 16 - s * 3, 0, 0.42 + s * 0.04, 0.01);
    foot.push([cx, 0, w / 2, depth / 2 + 8]);
    colliders.push(capsule(V3(cx, 0, -depth / 2), V3(cx, 0, depth / 2), 2.5));
  }
  const tops = {};
  for (const sd of [-1, 1]) for (const x of [xIn, xOut]) for (let i = 0; i < nC; i++) {
    const z = -depth / 2 + i * dz, broken = r() < (x === xOut ? 0.4 : 0.25), missing = r() < 0.08;
    if (missing) continue;
    tops[`${sd * x},${i}`] = column(sd * x, z, H, R, broken, 0.5 + (r() - 0.5) * 0.15) >= H - 0.01;
  }
  // architraves on intact neighbours, cross beams between rows
  for (const sd of [-1, 1]) for (const x of [xIn, xOut]) for (let i = 0; i < nC - 1; i++) if (tops[`${sd * x},${i}`] && tops[`${sd * x},${i + 1}`] && r() < 0.85) {
    const z = -depth / 2 + (i + 0.5) * dz; blk(sd * x, H + 4.6, z, R * 2.6, 3.4, dz + R * 2.4, 0, 0.6, 0.03); blk(sd * x, H + 6.9, z, R * 2.9, 1.2, dz + R * 2.8, 0, 0.7, 0.02);
    colliders.push(capsule(V3(sd * x, H + 5, z - dz / 2), V3(sd * x, H + 5, z + dz / 2), 2.4));
  }
  for (const sd of [-1, 1]) for (let i = 0; i < nC; i++) if (tops[`${sd * xIn},${i}`] && tops[`${sd * xOut},${i}`] && r() < 0.7) blk(sd * (xIn + xOut) / 2, H + 8.4, -depth / 2 + i * dz, xOut - xIn + R * 2.6, 1.8, R * 2, 0, 0.65, 0.03);
  // fallen columns: drums toppled outward and a leaning lintel
  for (let f = 0; f < 4; f++) {
    const sd = f % 2 ? 1 : -1, x0 = sd * (xOut + 10 + r() * 14), z0 = (r() - 0.5) * depth, yaw = (r() - 0.5) * 1.2 + PI / 2 * (r() < 0.5 ? 1 : 0);
    const mm = new THREE.Matrix4(); let k = 0;
    for (let d = 0; d < 26 + r() * 10; d += 5 + r() * 0.6, k++) {
      e.set(PI / 2 + (r() - 0.5) * 0.12, yaw + (r() - 0.5) * 0.2, (r() - 0.5) * 0.12, 'YXZ'); q.setFromEuler(e);
      mm.compose(V3(x0 + Math.sin(yaw) * d + (r() - 0.5) * k * 0.4, R * 0.8, z0 + Math.cos(yaw) * d), q, V3(1, 1, 1)); drum(mm, R, R * 0.97, 4.6, 0.45 + r() * 0.1, 0);
    }
    foot.push([x0 + Math.sin(yaw) * 15, z0 + Math.cos(yaw) * 15, 6, 16]);
  }
  blk(-(xOut + 7), 6, depth * 0.1, 6, 3.4, dz * 1.4, 0.3, 0.55, 0.05, 0.6, 0.35);
  // gateways: pylons and a lintel at each end; the back one is ruined
  for (const end of [1, -1]) {
    const z = end * (depth / 2 + 14), px = aisle / 2 + 7, PH = H + 10, ruin = end < 0;
    for (const sd of [-1, 1]) {
      const ph = ruin && sd > 0 ? PH * 0.45 : PH;
      for (let y = 0; y < ph; y += 5.5) blk(sd * px + (r() - 0.5) * 0.4, y + 2.7 - (y === 0 ? 2.8 : 0), z, 12 - y * 0.06, y === 0 ? 11 : 5.6, 10 - y * 0.05, (r() - 0.5) * 0.02, 0.45 + r() * 0.12, 0.03);
      if (ph < PH) for (let k = 0; k < 6; k++) blk(sd * (px + 6 + r() * 16), 1.5, z + (r() - 0.5) * 22, 5 + r() * 4, 3 + r() * 2.5, 5 + r() * 3, r() * PI, 0.45, 0.25, r() * 0.4, r() * 0.4);
      colliders.push(capsule(V3(sd * px, 0, z), V3(sd * px, ph - 6, z), 7));
      foot.push([sd * px, z, 8, 7]);
    }
    if (!ruin) {
      blk(0, PH + 3, z, aisle + 26, 6, 11, 0, 0.6, 0.02); blk(0, PH + 7, z, aisle + 30, 2, 12.5, 0, 0.72, 0.02);
      for (let k = -2; k <= 2; k++) if (k !== 1) blk(k * 9, PH + 9.5 + (2 - Math.abs(k)) * 1.6, z, 8.6, 3 + (2 - Math.abs(k)) * 3.2, 10, 0, 0.6, 0.08);
      colliders.push(capsule(V3(-px, PH + 4, z), V3(px, PH + 4, z), 6));
      for (let s = 0; s < 4; s++) blk(0, -1.5 + s * 0.8, z + end * (14 - s * 2.2), aisle + 30 - s * 4, 3.2, 8, 0, 0.42 + s * 0.04, 0.01);
    } else blk(-(px + 16), 4, z + 6, 22, 6, 10, 0.25, 0.5, 0.06, 0.1, 0.18);
  }
  sandDrift(sand, (x, z) => Math.min(...foot.map(([cx, cz, hx, hz]) => Math.max(Math.abs(x - cx) - hx, Math.abs(z - cz) - hz))), -width * 0.72, -depth / 2 - 40, width * 0.72, depth / 2 + 40, { H: 4, fall: 7, h: 3, n });
  return finish([[g, M.stone], [sand, M.sand]], colliders, 'ruins');
}

// ---------- banners ----------
const BANNER_COLORS = [0xf26a46, 0xf7a85e, 0xe8553a, 0xf8d27e, 0xdc5a3e, 0xf4864e];
export class BannerLine {
  constructor(a, b, { count = 5, length = 22, width = 7, colors = BANNER_COLORS, seed = 1, sag = 0.07, nu = 3, nv = 9 } = {}) {
    const r = rng(seed), M = landmarkMaterials();
    this.a = a.clone(); this.b = b.clone(); this.t = r() * 10; this.nu = nu; this.nv = nv; this.count = count;
    const span = a.distanceTo(b), drop = sag * span, rope = (s) => V3(mix(a.x, b.x, s), mix(a.y, b.y, s) - 4 * drop * s * (1 - s), mix(a.z, b.z, s));
    this.rope = rope;
    const per = (nu + 1) * (nv + 1), N = count * per;
    this.N = N; this.pos = new Float32Array(N * 3); this.prev = new Float32Array(N * 3); this.nrm = new Float32Array(N * 3); this.w = new Float32Array(N); this.ph = new Float32Array(count);
    const C = [], U = [], I = [], ca = [], cb = [], cl = [], add = (p, q) => { ca.push(p); cb.push(q); };
    for (let k = 0; k < count; k++) {
      const sc = 0.12 + 0.76 * (k + 0.5) / count, hs = width / 2 / span, len = length * (0.8 + 0.35 * r()), c = col(colors[k % colors.length]), o = k * per;
      this.ph[k] = r() * 10;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const p = rope(sc - hs + 2 * hs * i / nu), id = o + j * (nu + 1) + i;
        this.pos.set([p.x, p.y - 0.4 - len * j / nv, p.z], id * 3); this.w[id] = j === 0 ? 0 : 1;
        C.push(...c.map((x) => x * (0.92 + 0.12 * r()))); U.push(i / nu, 1 - j / nv);
        if (i < nu) add(id, id + 1); if (j < nv) add(id, id + nu + 1);
        if (i < nu && j < nv) { add(id, id + nu + 2); add(id + 1, id + nu + 1); I.push(id, id + nu + 1, id + 1, id + 1, id + nu + 1, id + nu + 2); }
        if (j < nv - 1) add(id, id + 2 * (nu + 1));
      }
    }
    this.prev.set(this.pos);
    this.ca = Int32Array.from(ca); this.cb = Int32Array.from(cb); this.cl = Float32Array.from(ca.map((p, i) => Math.hypot(...[0, 1, 2].map((d) => this.pos[p * 3 + d] - this.pos[cb[i] * 3 + d]))));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
    geo.boundingSphere = new THREE.Sphere(a.clone().lerp(b, 0.5), span / 2 + length * 1.5);
    this.cloth = new THREE.Mesh(geo, M.banner); this.cloth.castShadow = true; this.cloth.frustumCulled = true;
    const rg = new Geo(), pts = []; for (let k = 0; k <= 24; k++) pts.push(rope(k / 24));
    tube(rg, pts, () => [0.35, 0.35], 5, (x, y, z, u, c2, out) => { out[0] = out[1] = out[2] = 1; }, () => 0, 0, false);
    this.ropeMesh = new THREE.Mesh(rg.geometry(), M.rope); this.ropeMesh.castShadow = true;
    this.object3d = new THREE.Group(); this.object3d.name = 'banner-line'; this.object3d.add(this.ropeMesh, this.cloth);
    this._normals(); this._wind = [0, 0, 0];
  }
  _normals() {
    const { pos: P, nrm: Nm, nu, nv, count } = this, per = (nu + 1) * (nv + 1);
    for (let k = 0; k < count; k++) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const id = k * per + j * (nu + 1) + i, l = id - (i > 0), rr = id + (i < nu), u = id - (j > 0) * (nu + 1), d = id + (j < nv) * (nu + 1);
      const ax = P[rr * 3] - P[l * 3], ay = P[rr * 3 + 1] - P[l * 3 + 1], az = P[rr * 3 + 2] - P[l * 3 + 2], bx = P[d * 3] - P[u * 3], by = P[d * 3 + 1] - P[u * 3 + 1], bz = P[d * 3 + 2] - P[u * 3 + 2];
      let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const L = Math.hypot(x, y, z) || 1;
      Nm[id * 3] = x / L; Nm[id * 3 + 1] = y / L; Nm[id * 3 + 2] = z / L;
    }
  }
  step(dt, windFn) {
    dt = Math.min(dt, 1 / 20); if (dt <= 0) return;
    const sub = 2, h = dt / sub, h2 = h * h, { pos: P, prev: Q, nrm: Nm, w: Wt, ca, cb, cl, N, nu, nv } = this, per = (nu + 1) * (nv + 1), w = this._wind;
    for (let s = 0; s < sub; s++) {
      this.t += h;
      for (let k = 0; k < N; k++) {
        if (!Wt[k]) continue;
        const o = k * 3, x = P[o], y = P[o + 1], z = P[o + 2], vx = (x - Q[o]) / h, vy = (y - Q[o + 1]) / h, vz = (z - Q[o + 2]) / h;
        if (windFn) windFn(x, y, z, w); else w[0] = w[1] = w[2] = 0;
        const rx = w[0] - vx, ry = w[1] - vy, rz = w[2] - vz, sp = Math.hypot(rx, ry, rz), nx = Nm[o], ny = Nm[o + 1], nz = Nm[o + 2], dn = rx * nx + ry * ny + rz * nz;
        const j = Math.floor((k % per) / (nu + 1)), fl = Math.sin(this.t * (5 + sp * 0.5) - j * 0.9 + this.ph[Math.floor(k / per)]) * sp * sp * 0.035 * (j / nv);
        const kn = 0.22 * sp, kt = 0.03 * sp;
        const ax = kn * dn * nx + kt * rx + fl * nx, ay = kn * dn * ny + kt * ry + fl * ny - 9.8, az = kn * dn * nz + kt * rz + fl * nz;
        Q[o] = x; Q[o + 1] = y; Q[o + 2] = z;
        P[o] = x + vx * h * 0.995 + ax * h2; P[o + 1] = y + vy * h * 0.995 + ay * h2; P[o + 2] = z + vz * h * 0.995 + az * h2;
      }
      for (let it = 0; it < 3; it++) for (let c = 0; c < ca.length; c++) {
        const p = ca[c], q = cb[c], wp = Wt[p], wq = Wt[q], ws = wp + wq; if (!ws) continue;
        const dx = P[q * 3] - P[p * 3], dy = P[q * 3 + 1] - P[p * 3 + 1], dz = P[q * 3 + 2] - P[p * 3 + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, f = (d - cl[c]) / (d * ws);
        P[p * 3] += dx * f * wp; P[p * 3 + 1] += dy * f * wp; P[p * 3 + 2] += dz * f * wp; P[q * 3] -= dx * f * wq; P[q * 3 + 1] -= dy * f * wq; P[q * 3 + 2] -= dz * f * wq;
      }
    }
    this._normals();
    const g = this.cloth.geometry; g.attributes.position.array.set(P); g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true;
  }
}

export function landmarkStats(obj) {
  let tris = 0, calls = 0;
  obj.traverse((o) => { if (o.isMesh) { calls++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
  return { tris, calls };
}

import * as THREE from 'three';
import { WORLD, HALF, COURSE, CONTROL } from './course.js';
import { fbm, vnoise, smooth } from './noise.js';
import { PALETTE, WIND_DIR } from './atmosphere.js';
import { REGIONS, BIOMES, regionWeights } from './regions/index.js';

// Heightfield desert: 1024^2 samples over 6.1 km. Rolling barchan dunes everywhere, terraced
// sandstone mesas around the canyon legs of the course, and canyons carved along the course spline.
// The CPU grid is the single source of truth: physics samples it bilinearly, the GPU gets it as a
// float texture (heights) and an RGBA8 texture (normal.xz, rock, dune-ness) and displaces a
// camera-following warped grid (dense ~1.5 m spacing under the player, ~45 m at the horizon).

export const N = 1024, CELL = WORLD / N;
const DN = 256, DCELL = WORLD / DN; // coarse course-distance grid

function courseFields() {
  const dist = new Float32Array(DN * DN).fill(1e5), canyon = new Float32Array(DN * DN), surf = new Float32Array(DN * DN);
  const P = COURSE.pts, R = 1100, r = Math.ceil(R / DCELL);
  for (let k = 0; k < P.length; k++) {
    const a = P[k], b = P[(k + 1) % P.length], kind = CONTROL[a.seg][3], kind2 = CONTROL[(a.seg + 1) % CONTROL.length][3];
    const cf = ((kind === 'canyon') + (kind2 === 'canyon')) / 2 * (1 - a.t) + ((kind2 === 'canyon') ? a.t * 0.5 : 0) + ((kind === 'canyon') ? 0 : 0);
    const isC = kind === 'canyon' || (kind2 === 'canyon' && a.t > 0.45) ? 1 : 0;
    const isS = kind === 'surf' || kind === 'takeoff' ? 1 : 0;
    const ci = Math.floor((a.x + HALF) / DCELL), cj = Math.floor((a.z + HALF) / DCELL);
    for (let j = Math.max(0, cj - r); j <= Math.min(DN - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(DN - 1, ci + r); i++) {
      const x = (i + 0.5) * DCELL - HALF, z = (j + 0.5) * DCELL - HALF;
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
      const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t), o = j * DN + i;
      if (d < dist[o]) { dist[o] = d; canyon[o] = isC; surf[o] = isS; }
      void cf;
    }
  }
  // soften the categorical fields so mesas fade in and out along the course
  for (const F of [canyon, surf]) for (let pass = 0; pass < 6; pass++) {
    const G = F.slice();
    for (let j = 1; j < DN - 1; j++) for (let i = 1; i < DN - 1; i++) { const o = j * DN + i; F[o] = (G[o] * 4 + G[o - 1] + G[o + 1] + G[o - DN] + G[o + DN]) / 8; }
  }
  return { dist, canyon, surf };
}

function sampleCoarse(F, x, z) {
  const fx = Math.min(DN - 1.001, Math.max(0, (x + HALF) / DCELL - 0.5)), fz = Math.min(DN - 1.001, Math.max(0, (z + HALF) / DCELL - 0.5));
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * DN + i;
  return (F[o] * (1 - u) + F[o + 1] * u) * (1 - v) + (F[o + DN] * (1 - u) + F[o + DN + 1] * u) * v;
}

const ridge = (s) => { const f = s - Math.floor(s); return f < 0.72 ? (f / 0.72) ** 1.7 : (1 - (f - 0.72) / 0.28) ** 1.25; };

export function dunes(x, z) {
  const wx = WIND_DIR.x, wz = WIND_DIR.z;
  const along = x * wx + z * wz, across = -x * wz + z * wx;
  const warp = fbm(x * 0.0021, z * 0.0021, 3, 5) * 2.2;
  const a = along * 0.0058 + Math.sin(across * 0.0042) * 1.1 + warp;
  const b = (along * 0.8 + across * 0.6) * 0.0031 + Math.sin(along * 0.0019 + 1.3) * 0.9 + warp * 0.6;
  return ridge(a) * (0.6 + 0.4 * vnoise(across * 0.003, along * 0.002, 9)) + 0.55 * ridge(b + 0.37) + 0.25 * Math.sin(x * 0.011 + z * 0.008);
}

export function generate() {
  const t0 = performance.now();
  const H = new Float32Array(N * N), ROCK = new Float32Array(N * N), DUNE = new Float32Array(N * N);
  const MASK = new Uint8Array(N * N * 4), RW = {};
  const { dist, canyon, surf } = courseFields();
  for (let j = 0; j < N; j++) {
    const z = (j + 0.5) * CELL - HALF;
    for (let i = 0; i < N; i++) {
      const x = (i + 0.5) * CELL - HALF, o = j * N + i;
      const d = sampleCoarse(dist, x, z), cy = sampleCoarse(canyon, x, z), sf = sampleCoarse(surf, x, z);
      let edge = smooth(2350, 2950, Math.max(Math.abs(x), Math.abs(z)));
      // regions fade the map-edge walls out and swap in their own landform
      const w = regionWeights(x, z, RW);
      const wr = w.sunken + w.forest + w.ice;
      if (wr > 0.001) edge *= 1 - wr;
      const m = fbm(x * 0.00095, z * 0.00095, 4, 1) * 0.5 + 0.5;
      const bias = 0.42 * cy * smooth(1100, 250, d) + 0.75 * edge - 0.35 * (1 - cy) * smooth(520, 160, d) - 0.2 * sf;
      const mesa = smooth(0.57, 0.71, m + bias);
      const halfW = 100 + 30 * vnoise(x * 0.004, z * 0.004, 3);
      const dn = d + 38 * fbm(x * 0.006, z * 0.006, 3, 21);
      const carve = cy > 0.25 ? smooth(halfW, halfW + 60 + 40 * vnoise(x * 0.01, z * 0.01, 4), dn) : smooth(220, 330, dn);
      let plat = (125 + 45 * fbm(x * 0.002, z * 0.002, 3, 7)) * mesa * carve;
      // terraces: flat ledges and steep risers read as stratified sandstone
      const step = 17, f = plat / step, fi = Math.floor(f);
      plat = plat * 0.35 + 0.65 * step * (fi + smooth(0.45, 0.95, f - fi));
      const floorish = 1 - smooth(0.1, 0.6, mesa * carve);
      const amp = (sf > 0.3 ? 9 : 20) * (0.12 + 0.88 * floorish) * (1 - 0.6 * cy * (1 - carve));
      const du = dunes(x, z);
      const base = 14 * fbm(x * 0.0004, z * 0.0004, 3, 11) + 10;
      let h = base + du * amp + plat;
      if (wr > 0.001) {
        // sunken city: a deep bowl with a flat floor and stepped rim terraces
        if (w.sunken > 0.001) {
          const k = w.sunken, terrace = 14;
          let bowled = h * (1 - 0.9 * k) - 95 * k;
          const f = bowled / terrace;
          bowled = bowled * 0.3 + 0.7 * terrace * (Math.floor(f) + smooth(0.5, 0.95, f - Math.floor(f)));
          h = h * (1 - k) + bowled * k;
        }
        // rainforest: rolling hills over a river channel
        if (w.forest > 0.001) {
          const k = w.forest;
          const hills = 22 * fbm(x * 0.0016, z * 0.0016, 3, 31) + 12 * fbm(x * 0.006, z * 0.006, 2, 47);
          const river = Math.abs(Math.sin((x * 0.7 + z * 0.7) * 0.0012 + fbm(x * 0.001, z * 0.001, 2, 5) * 3)) * 150;
          const cut = smooth(90, 10, river) * 26;
          h = h * (1 - 0.5 * k) + (base + hills - cut + 8) * 0.5 * k;
        }
        // ice: wind-scoured flats with long low sastrugi ridges
        if (w.ice > 0.001) {
          const k = w.ice;
          const sast = 9 * Math.abs(fbm(x * 0.004, z * 0.0012, 3, 13)) + 5 * fbm(x * 0.012, z * 0.012, 2, 29);
          h = h * (1 - 0.8 * k) + (base * 0.8 + sast - 6) * 0.8 * k;
        }
      }
      H[o] = h;
      ROCK[o] = smooth(6, 26, plat);
      DUNE[o] = du;
      MASK[o * 4] = Math.round(Math.min(1, w.sunken) * 255);
      MASK[o * 4 + 1] = Math.round(Math.min(1, w.forest) * 255);
      MASK[o * 4 + 2] = Math.round(Math.min(1, w.ice) * 255);
      MASK[o * 4 + 3] = 255;
    }
  }
  // one light 3x3 blur takes the 6 m stair-aliasing off cliff edges
  const B = H.slice();
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const o = j * N + i; H[o] = (B[o] * 4 + B[o - 1] + B[o + 1] + B[o - N] + B[o + N]) / 8; }
  return { H, ROCK, DUNE, MASK, ms: performance.now() - t0 };
}

export class Terrain {
  constructor() {
    const { H, ROCK, DUNE, MASK, ms } = generate();
    this.H = H; this.genMs = ms; this.MASK = MASK;
    const nrm = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const o = j * N + i;
      const hx = (H[j * N + Math.min(N - 1, i + 1)] - H[j * N + Math.max(0, i - 1)]) / (2 * CELL);
      const hz = (H[Math.min(N - 1, j + 1) * N + i] - H[Math.max(0, j - 1) * N + i]) / (2 * CELL);
      const l = Math.hypot(hx, 1, hz);
      nrm[o * 4] = Math.round((-hx / l * 0.5 + 0.5) * 255);
      nrm[o * 4 + 1] = Math.round((-hz / l * 0.5 + 0.5) * 255);
      nrm[o * 4 + 2] = Math.round(ROCK[o] * 255);
      nrm[o * 4 + 3] = Math.round(Math.min(1, Math.max(0, DUNE[o] / 1.6)) * 255);
    }
    this.heightTex = new THREE.DataTexture(H, N, N, THREE.RedFormat, THREE.FloatType);
    this.heightTex.needsUpdate = true;
    this.normalTex = new THREE.DataTexture(nrm, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.normalTex.magFilter = THREE.LinearFilter; this.normalTex.minFilter = THREE.LinearMipmapLinearFilter; this.normalTex.generateMipmaps = true;
    this.normalTex.needsUpdate = true;
    this.maskTex = new THREE.DataTexture(MASK, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.maskTex.magFilter = THREE.LinearFilter; this.maskTex.minFilter = THREE.LinearMipmapLinearFilter; this.maskTex.generateMipmaps = true;
    this.maskTex.needsUpdate = true;
    this.rock = ROCK;
  }

  heightAt(x, z) {
    const fx = Math.min(N - 1.001, Math.max(0, (x + HALF) / CELL - 0.5)), fz = Math.min(N - 1.001, Math.max(0, (z + HALF) / CELL - 0.5));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * N + i, H = this.H;
    return (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + N] * (1 - u) + H[o + N + 1] * u) * v;
  }

  normalAt(x, z, out) {
    const e = CELL;
    const hx = (this.heightAt(x + e, z) - this.heightAt(x - e, z)) / (2 * e), hz = (this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e);
    return out.set(-hx, 1, -hz).normalize();
  }

  rockAt(x, z) {
    const i = Math.min(N - 1, Math.max(0, Math.floor((x + HALF) / CELL))), j = Math.min(N - 1, Math.max(0, Math.floor((z + HALF) / CELL)));
    return this.rock[j * N + i];
  }

  // Warped grid centred on the camera: spacing grows from ~1.5 m to ~45 m at 3.6 km.
  buildMesh(uniforms, G = 384, R = 3600) {
    const a = 0.08, p = 2.0, map = (t) => Math.sign(t) * R * (a * Math.abs(t) + (1 - a) * Math.abs(t) ** p);
    const pos = new Float32Array((G + 1) * (G + 1) * 3), idx = [];
    for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) {
      const o = (j * (G + 1) + i) * 3;
      pos[o] = map(i / G * 2 - 1); pos[o + 1] = 0; pos[o + 2] = map(j / G * 2 - 1);
    }
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const a0 = j * (G + 1) + i, b = a0 + 1, c = a0 + G + 1, d = c + 1;
      if ((i + j) & 1) idx.push(a0, c, b, b, c, d); else idx.push(a0, c, d, a0, d, b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx);
    const mat = sandMaterial(this, uniforms);
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    mesh.customDepthMaterial = undefined;
    this.mesh = mesh;
    return mesh;
  }

  follow(camera) { const s = CELL * 4; this.mesh.position.set(Math.round(camera.position.x / s) * s, 0, Math.round(camera.position.z / s) * s); }
}

const regColor = (id, key) => new THREE.Color((REGIONS.find((r) => r.id === id)?.palette || PALETTE)[key] ?? 0xffffff);

// ---------- sand + rock shader (MeshStandardMaterial with injected displacement, albedo, normals)
export function sandMaterial(terrain, U) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, envMapIntensity: 0.55 });
  const P = PALETTE;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      tHeight: { value: terrain.heightTex }, tNorm: { value: terrain.normalTex }, uTime: U.time, uWind: U.windDir, uStorm: U.storm, uSun: U.sunDir,
      cSand: { value: new THREE.Color(P.sand) }, cSand2: { value: new THREE.Color(P.sand2) }, cSandLee: { value: new THREE.Color(P.sandLee) }, cCrest: { value: new THREE.Color(P.crest) },
      cRock1: { value: new THREE.Color(P.rock1) }, cRock2: { value: new THREE.Color(P.rock2) }, cRock3: { value: new THREE.Color(P.rock3) }, cPale: { value: new THREE.Color(P.pale) },
      tMask: { value: terrain.maskTex },
      cStA: { value: regColor('sunken', 'sand') }, cStB: { value: regColor('sunken', 'rock2') }, cStC: { value: regColor('sunken', 'pale') },
      cFoA: { value: regColor('forest', 'sand') }, cFoB: { value: regColor('forest', 'rock2') }, cFoC: { value: regColor('forest', 'crest') },
      cIcA: { value: regColor('ice', 'sand') }, cIcB: { value: regColor('ice', 'rock2') }, cIcC: { value: regColor('ice', 'crest') },
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform highp sampler2D tHeight; varying vec3 vW;
        float hAt(vec2 w) { vec2 f = (w + ${HALF.toFixed(1)}) / ${CELL.toFixed(4)} - 0.5; f = clamp(f, vec2(0.0), vec2(${(N - 1.001).toFixed(3)}));
          ivec2 i = ivec2(floor(f)); vec2 u = fract(f);
          float a = texelFetch(tHeight, i, 0).r, b = texelFetch(tHeight, i + ivec2(1, 0), 0).r, c = texelFetch(tHeight, i + ivec2(0, 1), 0).r, d = texelFetch(tHeight, i + ivec2(1, 1), 0).r;
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y); }`)
      .replace('#include <begin_vertex>', `vec3 transformed = position;
        vec2 wxz = (modelMatrix * vec4(position, 1.0)).xz; transformed.y = hAt(wxz);
        vW = vec3(wxz.x, transformed.y, wxz.y);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D tNorm; uniform float uTime, uStorm; uniform vec2 uWind; uniform vec3 uSun;
        uniform vec3 cSand, cSand2, cSandLee, cCrest, cRock1, cRock2, cRock3, cPale; varying vec3 vW;
        uniform sampler2D tMask; uniform vec3 cStA, cStB, cStC, cFoA, cFoB, cFoC, cIcA, cIcB, cIcC;
        float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
        float fb(vec2 p) { return n2(p) * 0.5 + n2(p * 2.07 + 13.1) * 0.25 + n2(p * 4.13 + 7.7) * 0.125; }
        vec3 gNW, gGlow; float gRock, gDune, gDist, gWet, gReg;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec2 uvW = (vW.xz + ${HALF.toFixed(1)}) / ${WORLD.toFixed(1)};
          vec3 mk0 = texture2D(tMask, uvW).rgb;
          float mAll = clamp(mk0.r + mk0.g + mk0.b, 0.0, 1.0);
          vec4 nt = texture2D(tNorm, uvW);
          vec2 nxz = nt.rg * 2.0 - 1.0;
          vec3 nW = normalize(vec3(nxz.x, sqrt(max(0.02, 1.0 - dot(nxz, nxz))), nxz.y));
          gDist = length(vW - cameraPosition);
          float slope = 1.0 - nW.y, rock = nt.b; gDune = nt.a;
          vec2 wd = uWind, wp = vec2(-wd.y, wd.x);
          float along = dot(vW.xz, wd), across = dot(vW.xz, wp);
          // wind ripples: two scales, crests perpendicular to the wind, bent by noise; fade with distance and slope
          float warp = fb(vW.xz * 0.035) * 7.0 + sin(across * 0.05) * 1.6;
          float ph1 = (along + warp) * 2.3, ph2 = (along * 0.9 + across * 0.12 + warp * 2.0) * 0.48;
          float rf1 = smoothstep(140.0, 15.0, gDist), rf2 = smoothstep(700.0, 60.0, gDist);
          float sandy = (1.0 - rock) * (1.0 - smoothstep(0.25, 0.6, slope));
          float r1 = sin(ph1 + 0.6 * sin(ph1)), r2 = sin(ph2 + 0.7 * sin(ph2));
          vec2 tilt = wd * (cos(ph1 + 0.6 * sin(ph1)) * 0.22 * rf1 + cos(ph2 + 0.7 * sin(ph2)) * 0.16 * rf2) * sandy;
          nW = normalize(nW + vec3(tilt.x, 0.0, tilt.y) * (1.0 - mAll));
          // sand albedo: windward pale, lee (slip faces) warm and darker, crest highlight
          float lee = clamp(dot(nxz, wd) * 3.0, -1.0, 1.0);
          float big = fb(vW.xz * 0.004), mid = fb(vW.xz * 0.03);
          vec3 sand = mix(cSand, cSand2, smoothstep(0.3, 0.75, big) * 0.8 + mid * 0.2);
          sand = mix(sand, cSandLee, smoothstep(0.0, 0.8, lee) * 0.55);
          sand = mix(sand, cCrest, smoothstep(0.75, 0.98, gDune) * 0.35);
          sand *= 0.94 + 0.06 * r1 * rf1 + 0.05 * r2 * rf2;
          // drifting sand sheets: elongated streaks sliding downwind
          float streak = fb(vec2(along * 0.018 - uTime * 0.55, across * 0.16)) * fb(vec2(along * 0.006 - uTime * 0.2, across * 0.05));
          sand += vec3(0.09, 0.07, 0.05) * smoothstep(0.18, 0.42, streak) * sandy * smoothstep(400.0, 30.0, gDist);
          // red rock: horizontal strata warped by noise, pale bands, sand settled on flat ledges
          float hy = vW.y + fb(vW.xz * 0.012) * 9.0 + fb(vW.xz * 0.0025) * 18.0;
          float band = fract(hy / 11.0), band2 = fract(hy / 29.0 + 0.3), bandN = fb(vec2(hy * 0.35, 3.0));
          vec3 rk = mix(cRock1, cRock2, smoothstep(0.25, 0.75, band) * (0.5 + 0.5 * bandN));
          rk = mix(rk, cRock3, smoothstep(0.55, 0.9, band2) * 0.65);
          rk = mix(rk, cPale, smoothstep(0.78, 0.9, band2) * (1.0 - smoothstep(0.9, 1.0, band2)) * 0.6);
          float blot = fb(vW.xz * 0.05 + vW.y * 0.07);
          rk *= 0.82 + 0.32 * blot;
          // painterly rock relief: blotchy bumps and horizontal ledges in the normal
          vec3 rp = vW * 0.12;
          float e0 = fb(rp.xz + rp.y), ex = fb(rp.xz + vec2(0.35, 0.0) + rp.y), ez = fb(rp.xz + vec2(0.0, 0.35) + rp.y);
          vec3 rb = vec3(e0 - ex, 0.0, e0 - ez) * 2.2 + vec3(0.0, cos(hy / 11.0 * 6.2832) * 0.18, 0.0);
          float rockMix = clamp(rock * smoothstep(0.12, 0.45, slope) + rock * 0.25, 0.0, 1.0);
          rockMix *= 1.0 - smoothstep(0.82, 0.95, nW.y) * 0.8;
          nW = normalize(nW + rb * rockMix * smoothstep(900.0, 50.0, gDist));
          vec3 col = mix(sand, rk, rockMix);
          // ---- regions: the same heightfield wears a different ground inside each biome
          vec3 mk = texture2D(tMask, uvW).rgb;
          float mT = clamp(mk.r + mk.g + mk.b, 0.0, 1.0);
          gReg = mT;
          gGlow = vec3(0.0); gWet = 0.0;
          if (mT > 0.004) {
            vec2 rp2 = vW.xz * 0.09;
            float stain = fb(vW.xz * 0.02) * 0.6 + fb(vW.xz * 0.09) * 0.4;
            // sunken city: wet carved stone, moss in the joints, veins of glowing mineral
            float slab = fract(vW.x * 0.09) * fract(vW.z * 0.09);
            float joint = smoothstep(0.0, 0.05, slab) * 0.7 + 0.3;
            vec3 st = mix(cStA, cStB, stain);
            st = mix(st, cStC, smoothstep(0.62, 0.9, stain) * 0.5) * (0.82 + 0.3 * joint);
            float moss = smoothstep(0.55, 0.85, fb(vW.xz * 0.05 + 11.0)) * smoothstep(0.35, 0.0, slope);
            st = mix(st, vec3(0.10, 0.24, 0.12), moss * 0.55);
            float vein = smoothstep(0.90, 0.995, n2(vW.xz * 0.22 + vec2(uTime * 0.03, 0.0)) * n2(vW.xz * 0.5 + 3.7));
            vec3 stGlow = vec3(0.22, 0.85, 0.72) * vein * (0.5 + 0.5 * sin(uTime * 0.8 + vW.x * 0.08));
            // rainforest: moss and leaf litter over dark wet soil
            vec3 fo = mix(cFoA, cFoB, stain);
            fo = mix(fo, cFoC, smoothstep(0.62, 0.95, fb(vW.xz * 0.03 + 3.0)) * 0.45);
            float litter = smoothstep(0.72, 0.95, fb(vW.xz * 0.45));
            fo *= 0.78 + 0.34 * fb(vW.xz * 0.12);
            fo = mix(fo, cFoB * 0.55, litter * 0.5);
            // ice: blue-white pack ice, wind-scoured streaks and hairline cracks
            vec3 ic = mix(cIcA, cIcB, stain * 0.7);
            float crack = smoothstep(0.94, 1.0, 1.0 - abs(fb(vW.xz * 0.02) - 0.5) * 2.0);
            ic = mix(ic, cIcB * 0.72, crack * 0.6);
            ic = mix(ic, cIcC, smoothstep(0.5, 0.9, n2(vW.xz * 0.03)) * 0.35);
            float sheen = smoothstep(0.55, 0.9, n2(vW.xz * 0.012 + 5.0));
            ic += vec3(0.05, 0.09, 0.12) * sheen;
            float wS = mk.r / mT, wF = mk.g / mT, wI = mk.b / mT;
            vec3 regional = st * wS + fo * wF + ic * wI;
            gGlow = stGlow * wS;
            gWet = max(wS, wI * 0.8);
            col = mix(col, regional, mT);
          }
          // storm-darkened dust tint
          col = mix(col, col * vec3(0.92, 0.82, 0.7), uStorm * 0.5);
          diffuseColor.rgb = col;
          gNW = nW; gRock = rockMix;
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(mix(0.95, 0.8, gRock), mix(0.55, 0.35, gWet), clamp(gWet, 0.0, 1.0));`)
      .replace('#include <normal_fragment_begin>', `vec3 normal = normalize((viewMatrix * vec4(gNW, 0.0)).xyz); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;`)
      .replace('#include <normal_fragment_maps>', '')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          // glints: sparse grains whose random facet mirrors the sun into the eye
          vec3 cell = floor(vW * 6.0);
          float rnd = h21(cell.xz + cell.y * 7.13);
          vec3 fn = normalize(gNW + (vec3(h21(cell.xz + 3.1), h21(cell.xz + 5.7), h21(cell.zx + 1.9)) - 0.5) * 1.4);
          vec3 vdir = normalize(cameraPosition - vW);
          float sp = pow(max(dot(fn, normalize(uSun + vdir)), 0.0), 220.0);
          float g = sp * step(0.82, rnd) * smoothstep(90.0, 8.0, gDist) * (1.0 - gRock) * max(dot(gNW, uSun), 0.0) * (1.0 - gReg);
          totalEmissiveRadiance += vec3(1.0, 0.9, 0.7) * g * 6.0 * (1.0 - uStorm * 0.8);
          totalEmissiveRadiance += gGlow * 0.55;
        }`);
  };
  mat.customProgramCacheKey = () => 'terrain-v2';
  return mat;
}

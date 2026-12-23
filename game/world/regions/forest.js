import * as THREE from 'three';
import { fbm, vnoise, mulberry, smooth } from '../noise.js';

// Green Hollow: a stylised rainforest filling the river valley of the forest landform. Emergent
// giants with buttress roots, layered flat canopies, palms, ferns, mossy boulders, fallen logs,
// hanging vines, a wide slow river with two rocky cascades, and a rock arch the airship can thread.
// Everything is procedural and instanced: cull() drops props by distance in chunks, and all motion
// is vertex-shader sway driven by one shared clock, so update() costs nothing.

const PI = Math.PI, TAU = PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const col3 = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

const C = {
  canopy: 0x2c6335, canopyLit: 0x4d8a3c, canopyTop: 0x86a84a, canopyUnder: 0x1c3a24,
  mid: 0x356f36, midLit: 0x5d9545,
  palm: 0x4f8434, palmLit: 0x86a842,
  fern: 0x3d7a37, fernLit: 0x74a548,
  trunk: 0x40342a, trunkLit: 0x5d4c3a, trunkDark: 0x251f19,
  vine: 0x2f5a2c, vineLit: 0x517c38,
  rock: 0x7d7c68, rockDark: 0x3e4235, moss: 0x557432, mossLit: 0x749440,
  reed: 0x93994f, reedLit: 0xb6b466,
};

// shared animation clock + sun, written by update()
const UN = { time: { value: 0 }, sun: { value: new THREE.Vector3(0.45, 0.55, 0.35).normalize() } };

const GLSL_NOISE = `
float fh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float fn2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fh(i), fh(i + vec2(1, 0)), f.x), mix(fh(i + vec2(0, 1)), fh(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p){ return fn2(p) * 0.5 + fn2(p * 2.07 + 13.1) * 0.25 + fn2(p * 4.13 + 7.7) * 0.125; }
float fn3(vec3 p){ return fn2(p.xz + p.y * 1.7) * 0.6 + fn2(p.zx * 2.3 - p.y) * 0.4; }`;

// ---------- painterly props material: mottling, vertical light, warm rim, wind sway
function paint({ sway = null, rim = 0.45, rimCol = 0xd8ecac, rough = 0.88, side = THREE.FrontSide } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: rough, metalness: 0, flatShading: true, side });
  const S = { value: sway ? sway.amp : 0 }, HANG = { value: sway && sway.hang ? 1 : 0 }, RC = { value: new THREE.Color(rimCol) }, RK = { value: rim };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = UN.time; sh.uniforms.uSway = S; sh.uniforms.uHang = HANG; sh.uniforms.uRimCol = RC; sh.uniforms.uRim = RK;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uSway; uniform float uHang; varying vec3 vFw; varying vec3 vFn;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float fph = instanceMatrix[3].x * 0.07 + instanceMatrix[3].z * 0.053;
        #else
          float fph = position.x * 0.05;
        #endif
        float fk = uHang > 0.5 ? pow(clamp(-transformed.y, 0.0, 1.0), 1.5) : pow(clamp(transformed.y, 0.0, 1.0), 1.7);
        transformed.x += sin(uTime * 0.85 + fph) * uSway * fk;
        transformed.z += cos(uTime * 0.63 + fph * 1.31) * uSway * 0.7 * fk;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_INSTANCING
          vFw = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
          vFn = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
        #else
          vFw = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vFn = normalize(mat3(modelMatrix) * objectNormal);
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimCol; uniform float uRim; varying vec3 vFw; varying vec3 vFn;\n' + GLSL_NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 wn = normalize(vFn);
          float m1 = fn3(vFw * 0.09), m2 = fn3(vFw * 0.34 + 11.0), m3 = fn3(vFw * 0.9 + 3.0);
          float up = smoothstep(-0.55, 0.85, wn.y);
          diffuseColor.rgb *= 0.84 + 0.3 * m1 + 0.1 * m2;
          diffuseColor.rgb = mix(diffuseColor.rgb * 0.6, diffuseColor.rgb, 0.22 + 0.78 * up);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.18, 1.14, 0.8), up * 0.6);
          diffuseColor.rgb *= 0.96 + 0.08 * m3;
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 vd = normalize(cameraPosition - vFw);
          float rimf = pow(1.0 - clamp(dot(normalize(vFn), vd), 0.0, 1.0), 3.0);
          totalEmissiveRadiance += uRimCol * diffuseColor.rgb * uRim * rimf; }`);
  };
  mat.customProgramCacheKey = () => `forest-${side === THREE.DoubleSide ? 'd' : 's'}-${sway ? (sway.hang ? 'h' : 'c') : 'x'}`;
  return mat;
}

// ---------- geometry scratch (position, vertex colour, index)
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
    g.setIndex(this.i);
    g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
}
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const lerpc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

const CC = {
  canopy: col3(C.canopy), canopyLit: col3(C.canopyLit), canopyTop: col3(C.canopyTop), canopyUnder: col3(C.canopyUnder),
  mid: col3(C.mid), midLit: col3(C.midLit), palm: col3(C.palm), palmLit: col3(C.palmLit),
  fern: col3(C.fern), fernLit: col3(C.fernLit), trunk: col3(C.trunk), trunkLit: col3(C.trunkLit), trunkDark: col3(C.trunkDark),
  vine: col3(C.vine), vineLit: col3(C.vineLit), rock: col3(C.rock), rockDark: col3(C.rockDark), moss: col3(C.moss), mossLit: col3(C.mossLit),
  reed: col3(C.reed), reedLit: col3(C.reedLit),
};

// flattened canopy pad: jittered rim, raised centre, sagging underside
function pad(g, cx, cy, cz, rx, ry, rz, sides, cTop, cSide, cBot, rnd) {
  const cyc = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU + (rnd() - 0.5) * 0.35, r = 0.78 + rnd() * 0.44;
    cyc.push([cx + Math.cos(a) * rx * r, cy + (rnd() - 0.5) * ry * 0.35, cz + Math.sin(a) * rz * r]);
  }
  const top = g.v(cx + (rnd() - 0.5) * rx * 0.3, cy + ry, cz + (rnd() - 0.5) * rz * 0.3, cTop);
  const bot = g.v(cx, cy - ry * 0.6, cz, cBot);
  const ids = cyc.map((p) => g.v(p[0], p[1], p[2], cSide));
  for (let i = 0; i < sides; i++) {
    const a = ids[i], b = ids[(i + 1) % sides];
    g.t(top, a, b); g.t(bot, b, a);
  }
}

// leaf tuft: flat spike breaking the canopy silhouette
function tuft(g, x, y, z, len, ang, tilt, width, c) {
  const dx = Math.cos(ang), dz = Math.sin(ang), ex = x + dx * len, ez = z + dz * len;
  const px = -dz * width, pz = dx * width;
  const a = g.v(x + px, y - width * 0.3, z + pz, shade(c, 0.85)), b = g.v(x - px, y - width * 0.3, z - pz, shade(c, 0.7));
  const top = g.v(ex, y + Math.sin(tilt) * len * 0.85, ez, c);
  const u = g.v(x + px * 0.4, y + width * 0.5, z + pz * 0.4, shade(c, 1.06)), v = g.v(x - px * 0.4, y + width * 0.5, z - pz * 0.4, shade(c, 0.95));
  g.t(a, b, top); g.t(u, v, top); g.t(a, top, u); g.t(b, v, top);
}

// bent tapering frond
function frond(g, x, y, z, ang, len, lift, droop, w0, c, cTip, segs = 3) {
  const cs = Math.cos(ang), sn = Math.sin(ang), rows = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs, r = u * len;
    const yy = y + Math.sin(lift) * r * 0.95 - droop * r * r / Math.max(len, 1e-3);
    const w = w0 * (1 - u * 0.72);
    rows.push([x + cs * r - sn * w, yy, z + sn * r + cs * w, x + cs * r + sn * w, yy, z + sn * r - cs * w, u]);
  }
  let prev = null;
  for (const r of rows) {
    const c0 = lerpc(c, cTip, r[6]);
    const a = g.v(r[0], r[1], r[2], shade(c0, 0.9)), b = g.v(r[3], r[4], r[5], c0);
    if (prev) g.q(prev[0], prev[1], b, a);
    prev = [a, b];
  }
}

function makeEmergent(rnd) {
  const g = new Geo(), seg = 7, rings = 7, lean = (rnd() - 0.5) * 0.06, lean2 = (rnd() - 0.5) * 0.06;
  let prev = null;
  for (let r = 0; r <= rings; r++) {
    const u = r / rings, y = u * 0.82, rad = mix(0.031, 0.011, Math.pow(u, 0.55)) * (1 + 0.14 * Math.sin(u * 9));
    const ox = lean * u * u * 0.6, oz = lean2 * u * u * 0.6, ring = [];
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * TAU + u * 0.5, k = 1 + (rnd() - 0.5) * 0.22;
      const c = u < 0.12 ? lerpc(CC.trunkDark, CC.trunk, 0.6) : lerpc(CC.trunk, CC.trunkLit, u * 0.75);
      ring.push(g.v(ox + Math.cos(a) * rad * k, y, oz + Math.sin(a) * rad * k, shade(c, 0.82 + rnd() * 0.32)));
    }
    if (prev) for (let s = 0; s < seg; s++) g.q(prev[s], prev[(s + 1) % seg], ring[(s + 1) % seg], ring[s]);
    prev = ring;
  }
  const fins = 4 + Math.floor(rnd() * 3);
  for (let i = 0; i < fins; i++) {
    const a = (i / fins) * TAU + (rnd() - 0.5) * 0.4, ca = Math.cos(a), sa = Math.sin(a), rr = 0.1 + rnd() * 0.05, top = 0.12 + rnd() * 0.1;
    const px = -sa * 0.007, pz = ca * 0.007;
    const b0 = g.v(ca * 0.015 + px, 0.004, sa * 0.015 + pz, CC.trunkDark);
    const b1 = g.v(ca * 0.015 - px, 0.004, sa * 0.015 - pz, CC.trunkDark);
    const m0 = g.v(ca * rr * 0.5 + px * 1.7, top * 0.4, sa * rr * 0.5 + pz * 1.7, CC.trunk);
    const m1 = g.v(ca * rr * 0.5 - px * 1.7, top * 0.4, sa * rr * 0.5 - pz * 1.7, CC.trunk);
    const t0 = g.v(ca * 0.026, top, sa * 0.026, CC.trunkLit), t1 = g.v(ca * 0.013, top * 1.06, sa * 0.013, CC.trunkLit);
    g.q(b0, b1, m1, m0); g.q(m0, m1, t1, t0);
  }
  // branch sticks out to the crown pads
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + rnd() * 0.7, r0 = 0.028, r1 = 0.012, reach = 0.14 + rnd() * 0.12, y0 = 0.6 + rnd() * 0.1;
    const ca = Math.cos(a), sa = Math.sin(a);
    const s0 = [ca * r0, y0, sa * r0], s1 = [ca * reach * 0.55, y0 + 0.05, sa * reach * 0.55], s2 = [ca * reach, y0 + 0.09, sa * reach];
    const w = 0.011;
    for (const [p0, p1, w0, w1] of [[s0, s1, w, w * 0.75], [s1, s2, w * 0.75, w * 0.4]]) {
      const ax = -sa * w0, az = ca * w0, bx = -sa * w1, bz = ca * w1;
      const a0 = g.v(p0[0] + ax, p0[1], p0[2] + az, CC.trunk), b0 = g.v(p0[0] - ax, p0[1], p0[2] - az, CC.trunkDark);
      const a1 = g.v(p1[0] + bx, p1[1], p1[2] + bz, CC.trunk), b1 = g.v(p1[0] - bx, p1[1], p1[2] - bz, CC.trunkDark);
      g.q(a0, b0, b1, a1);
    }
  }
  const clumps = [[0.3, 0.56, 3], [0.62, 0.66, 2], [0.85, 0.76, 1], [0.0, 0.9, 1]];
  for (const [reach, hy, n] of clumps) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd() * 0.9, d = reach * 0.3 * rnd();
      const rx = mix(0.4, 0.17, reach) * (0.8 + rnd() * 0.4);
      pad(g, Math.cos(a) * d, hy + (rnd() - 0.5) * 0.05, Math.sin(a) * d, rx, 0.1 + (1 - reach) * 0.05, rx * 0.85, 7,
        lerpc(CC.canopyTop, CC.canopyLit, rnd()), lerpc(CC.canopy, CC.mid, rnd() * 0.7), CC.canopyUnder, rnd);
    }
  }
  for (let i = 0; i < 7; i++) tuft(g, (rnd() - 0.5) * 0.36, 0.6 + rnd() * 0.3, (rnd() - 0.5) * 0.36, 0.07 + rnd() * 0.08, rnd() * TAU, 0.15 + rnd() * 0.35, 0.026, lerpc(CC.canopy, CC.canopyLit, rnd()));
  return g.geometry();
}

function makeMid(rnd) {
  const g = new Geo(), seg = 6, rings = 5, lean = (rnd() - 0.5) * 0.1;
  let prev = null;
  for (let r = 0; r <= rings; r++) {
    const u = r / rings, y = u * 0.86, rad = mix(0.026, 0.009, u) * (1 + 0.1 * Math.sin(u * 7)), ring = [];
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * TAU, k = 1 + (rnd() - 0.5) * 0.25;
      ring.push(g.v(Math.cos(a) * rad * k + lean * u * u * 0.4, y, Math.sin(a) * rad * k, shade(lerpc(CC.trunk, CC.trunkLit, u * 0.7), 0.85 + rnd() * 0.3)));
    }
    if (prev) for (let s = 0; s < seg; s++) g.q(prev[s], prev[(s + 1) % seg], ring[(s + 1) % seg], ring[s]);
    prev = ring;
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + rnd() * 0.8, d = 0.1 + rnd() * 0.2, rx = 0.34 * (0.7 + rnd() * 0.55);
    pad(g, Math.cos(a) * d, 0.34 + rnd() * 0.34, Math.sin(a) * d, rx, 0.12, rx * (0.7 + rnd() * 0.4), 7,
      lerpc(CC.canopyLit, CC.canopyTop, rnd() * 0.6), lerpc(CC.mid, CC.canopy, rnd()), CC.canopyUnder, rnd);
  }
  for (let i = 0; i < 5; i++) tuft(g, (rnd() - 0.5) * 0.26, 0.6 + rnd() * 0.35, (rnd() - 0.5) * 0.26, 0.07 + rnd() * 0.07, rnd() * TAU, 0.2 + rnd() * 0.4, 0.022, lerpc(CC.mid, CC.midLit, rnd()));
  return g.geometry();
}

function makeCrownFill(rnd) {
  const g = new Geo();
  pad(g, 0, 0.5, 0, 1.0, 0.34, 0.94, 5, CC.canopyTop, CC.canopy, CC.canopyUnder, rnd);
  pad(g, (rnd() - 0.5) * 0.55, 0.86, (rnd() - 0.5) * 0.55, 0.6, 0.26, 0.58, 5, CC.canopyLit, CC.mid, CC.canopyUnder, rnd);
  tuft(g, (rnd() - 0.5) * 0.5, 0.5, (rnd() - 0.5) * 0.5, 0.8, rnd() * TAU, 0.35, 0.14, CC.canopyLit);
  return g.geometry();
}

function makePalm(rnd) {
  const g = new Geo(), seg = 5, rings = 6, bend = (rnd() - 0.5) * 0.35;
  let prev = null;
  for (let r = 0; r <= rings; r++) {
    const u = r / rings, y = u * 0.86, rad = mix(0.021, 0.009, u), ox = bend * u * u * 0.18, oz = bend * u * u * 0.09, ring = [];
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * TAU, k = 1 + (rnd() - 0.5) * 0.2;
      ring.push(g.v(ox + Math.cos(a) * rad * k, y, oz + Math.sin(a) * rad * k, shade(lerpc(CC.trunkLit, CC.trunk, u), 0.9 + rnd() * 0.2)));
    }
    if (prev) for (let s = 0; s < seg; s++) g.q(prev[s], prev[(s + 1) % seg], ring[(s + 1) % seg], ring[s]);
    prev = ring;
  }
  const fronds = 8 + Math.floor(rnd() * 3);
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * TAU + rnd() * 0.3;
    frond(g, bend * 0.18, 0.86, bend * 0.09, a, 0.58 + rnd() * 0.2, 0.35 + rnd() * 0.5, 0.34 + rnd() * 0.16, 0.085, lerpc(CC.palm, CC.palmLit, rnd() * 0.5), CC.palmLit, 3);
  }
  for (let i = 0; i < 3; i++) tuft(g, bend * 0.18, 0.86, bend * 0.09, 0.16, rnd() * TAU, 0.9, 0.03, CC.palmLit);
  return g.geometry();
}

function makeFern(rnd) {
  const g = new Geo(), fronds = 5;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * TAU + rnd() * 0.6;
    frond(g, 0, 0.03, 0, a, 0.85 + rnd() * 0.35, 0.75 + rnd() * 0.4, 0.62 + rnd() * 0.3, 0.17, lerpc(CC.fern, CC.fernLit, rnd() * 0.35), CC.fernLit, 2);
  }
  return g.geometry();
}

function makeReeds(rnd) {
  const g = new Geo(), n = 5 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU, r = rnd() * 0.24, h = 0.6 + rnd() * 0.5, lean = 0.12 + rnd() * 0.3;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, w = 0.045 + rnd() * 0.035;
    const dx = Math.cos(a) * lean * h, dz = Math.sin(a) * lean * h;
    const b0 = g.v(x - w, 0, z, shade(CC.reed, 0.65)), b1 = g.v(x + w, 0, z, shade(CC.reed, 0.65));
    const m0 = g.v(x + dx * 0.5, h * 0.62, z + dz * 0.5, CC.reed), m1 = g.v(x + dx * 0.5 + w * 0.6, h * 0.62, z + dz * 0.5, CC.reed);
    const tip = g.v(x + dx, h, z + dz, CC.reedLit);
    g.t(b0, b1, m0); g.t(b1, m1, m0); g.t(m0, m1, tip);
  }
  return g.geometry();
}

// vine strands hanging from y = 0 down to about y = -1
function makeVines(rnd) {
  const g = new Geo(), segs = 4;
  for (let i = 0; i < 3; i++) {
    const ox = (rnd() - 0.5) * 0.5, oz = (rnd() - 0.5) * 0.5, len = 0.5 + rnd() * 0.5, sway = (rnd() - 0.5) * 0.12, ids = [];
    for (let s = 0; s <= segs; s++) {
      const u = s / segs, y = -u * len, x = ox + Math.sin(u * 3 + i) * 0.03 + sway * u, z = oz + Math.cos(u * 2.4) * 0.03;
      const w = 0.03 * (1 - u * 0.5), c = lerpc(CC.vine, CC.vineLit, u * 0.75);
      ids.push([g.v(x - w, y, z, shade(c, 0.85)), g.v(x + w, y, z, c)]);
    }
    for (let s = 0; s < segs; s++) g.q(ids[s][0], ids[s][1], ids[s + 1][1], ids[s + 1][0]);
  }
  return g.geometry();
}

function makeBoulder(rnd) {
  const ico = new THREE.IcosahedronGeometry(1, 1), P = ico.attributes.position, g = new Geo(), off = rnd() * 40, pos = [];
  for (let k = 0; k < P.count; k++) {
    const v = new THREE.Vector3().fromBufferAttribute(P, k);
    const f = 1 + 0.26 * vnoise(v.x * 1.5 + off, v.z * 1.5, 7) + 0.1 * vnoise(v.x * 4 + off, v.z * 4, 3);
    v.multiplyScalar(f); if (v.y < -0.45) v.y = -0.45 - (v.y + 0.45) * 0.35;
    pos.push(v);
  }
  for (let k = 0; k < pos.length; k += 3) {
    const ids = [];
    for (let j = 0; j < 3; j++) {
      const v = pos[k + j], up = smooth(-0.2, 0.7, v.y);
      const c = lerpc(lerpc(CC.rockDark, CC.rock, clamp(0.35 + v.y * 0.4)), lerpc(CC.moss, CC.mossLit, rnd() * 0.45), up * 0.9);
      ids.push(g.v(v.x, v.y, v.z, c));
    }
    g.t(ids[0], ids[1], ids[2]);
  }
  ico.dispose();
  return g.geometry();
}

function makeLog(rnd) {
  const g = new Geo(), seg = 6, rings = 5;
  let prev = null;
  for (let r = 0; r <= rings; r++) {
    const u = r / rings, x = (u - 0.5), rad = 0.09 * (1 - 0.3 * Math.abs(u - 0.5) * 2) * (0.9 + rnd() * 0.2), ring = [];
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * TAU, k = 1 + (rnd() - 0.5) * 0.2, y = Math.cos(a) * rad * k, z = Math.sin(a) * rad * k * 0.9;
      const c = y > rad * 0.2 ? lerpc(CC.moss, CC.mossLit, rnd() * 0.5) : lerpc(CC.trunkDark, CC.trunk, rnd() * 0.6);
      ring.push(g.v(x, y, z, c));
    }
    if (prev) for (let s = 0; s < seg; s++) g.q(prev[s], prev[(s + 1) % seg], ring[(s + 1) % seg], ring[s]);
    prev = ring;
  }
  return g.geometry();
}

// ---------- instanced prop group with chunked distance culling
const _m4 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _pos = new THREE.Vector3(), _sc = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _nrm = new THREE.Vector3();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

class InstSet {
  constructor(name, geo, mat, cullDist, opts = {}) {
    Object.assign(this, { name, geo, mat, cullDist, cast: !!opts.cast, items: [], cols: [] });
  }
  add(m, c) { this.items.push(m.clone()); this.cols.push(c ? c.clone() : null); return this; }
  build(scene, cellSize = 170) {
    const n = this.items.length;
    if (!n) return this;
    const groups = new Map();
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (let i = 0; i < n; i++) {
      const p = _pos.setFromMatrixPosition(this.items[i]);
      const k = Math.floor(p.x / cellSize) + ',' + Math.floor(p.z / cellSize);
      let g = groups.get(k); if (!g) groups.set(k, g = []);
      g.push(i);
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    const order = new Array(n); this.cells = [];
    let o = 0;
    for (const ids of groups.values()) {
      let sx = 0, sz = 0;
      for (const i of ids) { const p = _pos.setFromMatrixPosition(this.items[i]); sx += p.x; sz += p.z; order[o++] = i; }
      this.cells.push({ start: o - ids.length, count: ids.length, x: sx / ids.length, z: sz / ids.length, b: -1 });
    }
    const mesh = new THREE.InstancedMesh(this.geo, this.mat, n);
    mesh.name = 'forest-' + this.name;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = this.cast; mesh.receiveShadow = true;
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
    for (let i = 0; i < n; i++) {
      const src = order[i];
      mesh.setMatrixAt(i, this.items[src]);
      if (this.cols[src]) mesh.setColorAt(i, this.cols[src]);
    }
    mesh.instanceColor.needsUpdate = true;
    this.mesh = mesh; this.order = order;
    this.cx = (minX + maxX) / 2; this.cz = (minZ + maxZ) / 2;
    this.rad = Math.hypot(maxX - minX, maxZ - minZ) / 2;
    this.tris = (this.geo.index ? this.geo.index.count : this.geo.attributes.position.count) / 3 * n;
    scene.add(mesh);
    return this;
  }
  cull(cam) {
    const mesh = this.mesh; if (!mesh) return;
    if (Math.hypot(cam.x - this.cx, cam.z - this.cz) > this.rad + this.cullDist + 40) { if (mesh.visible) mesh.visible = false; return; }
    if (!mesh.visible) mesh.visible = true;
    let dirty = false;
    for (const cell of this.cells) {
      const d = Math.hypot(cam.x - cell.x, cam.z - cell.z);
      const b = Math.round(clamp((this.cullDist - d) / 120) * 8);
      if (b === cell.b) continue;
      cell.b = b;
      const s = b / 8;
      for (let i = cell.start; i < cell.start + cell.count; i++) {
        if (b >= 8) { mesh.setMatrixAt(i, this.items[this.order[i]]); continue; }
        if (b <= 0) { mesh.setMatrixAt(i, ZERO); continue; }
        _m2.copy(this.items[this.order[i]]);
        const e = _m2.elements;
        for (let k = 0; k < 3; k++) { e[k] *= s; e[4 + k] *= s; e[8 + k] *= s; }
        mesh.setMatrixAt(i, _m2);
      }
      dirty = true;
    }
    if (dirty) mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------- river: trace the channel of the same field the heightfield carves
function traceRiver(terrain, CX, CZ, R) {
  const p = (x, z) => (x * 0.7 + z * 0.7) * 0.0012 + fbm(x * 0.001, z * 0.001, 2, 5) * 3;
  const gp = (x, z, h = 5) => [(p(x + h, z) - p(x - h, z)) / (2 * h), (p(x, z + h) - p(x, z - h)) / (2 * h)];
  let sx = CX, sz = CZ, best = 1e18;
  for (let i = 0; i < 34; i++) for (let j = 0; j < 34; j++) {
    const x = CX + (i / 33 * 2 - 1) * R * 0.85, z = CZ + (j / 33 * 2 - 1) * R * 0.85;
    if (Math.hypot(x - CX, z - CZ) > R * 0.7) continue;
    const s = Math.abs(Math.sin(p(x, z))) * 150 + Math.max(0, terrain.heightAt(x, z) - 26) * 1.5 + Math.hypot(x - CX, z - CZ) * 0.01;
    if (s < best) { best = s; sx = x; sz = z; }
  }
  const kk = Math.round(p(sx, sz) / PI), g = (x, z) => p(x, z) - kk * PI;
  for (let i = 0; i < 10; i++) {
    const [gx, gz] = gp(sx, sz), gg = g(sx, sz), l2 = gx * gx + gz * gz || 1;
    sx -= gg * gx / l2; sz -= gg * gz / l2;
  }
  const march = (dir) => {
    const out = []; let x = sx, z = sz;
    for (let i = 0; i < 300; i++) {
      const [gx, gz] = gp(x, z), L = Math.hypot(gx, gz) || 1;
      x += (-gz / L) * dir * 11; z += (gx / L) * dir * 11;
      for (let j = 0; j < 4; j++) {
        const [ax, az] = gp(x, z), gg = g(x, z), l2 = ax * ax + az * az || 1;
        x -= gg * ax / l2; z -= gg * az / l2;
      }
      const h = terrain.heightAt(x, z), d = Math.hypot(x - CX, z - CZ);
      out.push({ x, z, h, d });
      if (d > R * 1.02 || h > 46) break;
    }
    return out;
  };
  const path = march(-1).reverse().concat([{ x: sx, z: sz, h: terrain.heightAt(sx, sz), d: Math.hypot(sx - CX, sz - CZ) }], march(1));
  return path.filter((q, i, a) => i === 0 || Math.hypot(q.x - a[i - 1].x, q.z - a[i - 1].z) > 3);
}

export function build(scene, terrain, { region } = {}) {
  const t0 = (typeof performance !== 'undefined' ? performance : { now: () => Date.now() }).now();
  const rnd = mulberry(0x5ea5f);
  const CX = region.cx, CZ = region.cz, R = region.r;
  const hAt = (x, z) => terrain.heightAt(x, z);

  const lit = paint({ sway: { amp: 0.016, hang: false }, rim: 0.42 });
  const litLow = paint({ sway: { amp: 0.06, hang: false }, rim: 0.5 });
  const rockMat = paint({ rim: 0.28, rimCol: 0xd8e0b0 });
  const vineMat = paint({ sway: { amp: 0.05, hang: true }, rim: 0.5, side: THREE.DoubleSide });

  // ---------- river path, water profile, widths
  const path = traceRiver(terrain, CX, CZ, R);
  const st = [];
  for (let i = 0; i < path.length; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
    let tx = b.x - a.x, tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const q = path[i];
    let bed = q.h;
    for (let o = -90; o <= 90; o += 5) bed = Math.min(bed, hAt(q.x - tz * o, q.z + tx * o));
    st.push({ x: q.x, z: q.z, tx, tz, bed, water: bed + 1.5, wl: 40, wr: 40, rapid: 0, d: q.d });
  }
  for (let pass = 0; pass < 2; pass++) for (let i = 1; i < st.length - 1; i++) st[i].water = (st[i - 1].water + st[i].water * 2 + st[i + 1].water) * 0.25;
  const falls = [];
  for (const q of st) q.water = Math.max(q.water, q.bed + 0.6);
  for (let i = 0; i < st.length; i++) {
    const q = st[i], wl = q.water;
    let lo = 0, hi = 0;
    for (let o = -104; o <= 104; o += 4) if (hAt(q.x - q.tz * o, q.z + q.tx * o) < wl + 0.05) { lo = Math.min(lo, o); hi = Math.max(hi, o); }
    q.wl = Math.min(-lo + 8, 108); q.wr = Math.min(hi + 8, 108);
    if (!lo && !hi) { q.wl = 10; q.wr = 10; }
    const i0 = Math.max(0, i - 2), i1 = Math.min(st.length - 1, i + 2);
    q.rapid = smooth(0.3, 0.6, Math.abs(st[i1].bed - st[i0].bed) / Math.max(1, Math.hypot(st[i1].x - st[i0].x, st[i1].z - st[i0].z)));
  }
  for (const k of ['wl', 'wr']) for (let pass = 0; pass < 3; pass++) {
    const src = st.map((q) => q[k]);
    for (let i = 1; i < st.length - 1; i++) st[i][k] = (src[i - 1] + src[i] * 2 + src[i + 1]) * 0.25;
  }
  for (const q of st) { q.wl = Math.max(14, q.wl); q.wr = Math.max(14, q.wr); }
  // the two sharpest natural ledges become the cascades
  falls.length = 0;
  const dropAt = (i) => st[i + 1].bed - st[i - 1].bed;
  let pickA = -1, pickB = -1;
  for (let i = 3; i < st.length - 4; i++) {
    if (pickA < 0 || dropAt(i) < dropAt(pickA)) pickA = i;
  }
  for (let i = 3; i < st.length - 4; i++) {
    if (Math.abs(i - pickA) < 14) continue;
    if (pickB < 0 || dropAt(i) < dropAt(pickB)) pickB = i;
  }
  for (const i of [pickA, pickB].sort((a, b) => a - b)) {
    if (i < 0) continue;
    const drop = Math.max(1.2, -dropAt(i) * 0.5);
    for (let j = i + 1; j < Math.min(st.length, i + 4); j++) st[j].water = Math.min(st[j].water, st[i].water - drop);
    for (let j = i + 1; j < Math.min(st.length, i + 4); j++) st[j].rapid = 1;
    st[i].rapid = Math.max(st[i].rapid, 0.9);
    falls.push({ i, drop });
  }
  for (const f of falls) { const q = st[f.i]; Object.assign(f, { x: q.x, z: q.z, tx: q.tx, tz: q.tz, w: q.wl + q.wr, y: q.water }); }

  // ---------- water surface ribbon
  {
    const pos = [], ix = [], flow = [], dep = [], rap = [], K = 6;
    let along = 0;
    for (let i = 0; i < st.length; i++) {
      const q = st[i];
      if (i) along += Math.hypot(q.x - st[i - 1].x, q.z - st[i - 1].z);
      for (let c = 0; c < K; c++) {
        const u = (c / (K - 1)) * 2 - 1, off = u < 0 ? u * q.wl : u * q.wr;
        const x = q.x - q.tz * off, z = q.z + q.tx * off, y = q.water - Math.abs(u) * 0.14;
        pos.push(x, y, z);
        dep.push(clamp(q.water - hAt(x, z), 0, 6));
        flow.push(along / 24, u);
        rap.push(q.rapid * (1 - Math.abs(u) * 0.45));
      }
    }
    for (let i = 0; i < st.length - 1; i++) for (let c = 0; c < K - 1; c++) {
      const a = i * K + c;
      ix.push(a, a + K, a + 1, a + 1, a + K, a + K + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2));
    g.setAttribute('aDepth', new THREE.Float32BufferAttribute(dep, 1));
    g.setAttribute('aRapid', new THREE.Float32BufferAttribute(rap, 1));
    g.setIndex(ix); g.computeBoundingSphere();
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: {
        uTime: UN.time, uSun: UN.sun,
        fogColor: { value: new THREE.Color(0xffffff) }, fogNear: { value: 0.0004 }, fogFar: { value: 170 },
        uDeep: { value: new THREE.Color(0x0a2f38) }, uShallow: { value: new THREE.Color(0x1f6b65) },
        uFoam: { value: new THREE.Color(0xc9dfc6) }, uSky: { value: new THREE.Color(0x9fd0bf) },
      },
      vertexShader: `
        attribute vec2 aFlow; attribute float aDepth; attribute float aRapid;
        uniform float uTime;
        varying vec3 vW; varying vec2 vFlow; varying float vDepth; varying float vRapid;
        void main() {
          vec3 p = position;
          p.y += (sin(p.x * 0.08 + uTime * 0.7) * 0.09 + sin(p.z * 0.11 - uTime * 0.5) * 0.07) * clamp(aDepth, 0.0, 2.0);
          vW = (modelMatrix * vec4(p, 1.0)).xyz; vFlow = aFlow; vDepth = aDepth; vRapid = aRapid;
          vec4 mvPosition = viewMatrix * modelMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;
        }`,
      fragmentShader: `
        uniform float uTime; uniform vec3 uDeep, uShallow, uFoam, uSky, uSun, fogColor;
        varying vec3 vW; varying vec2 vFlow; varying float vDepth; varying float vRapid;
        ${GLSL_NOISE}
        void main() {
          float t = uTime, s = vFlow.x, c = vFlow.y;
          float streak = fb(vec2(s * 0.5 - t * 0.55, c * 3.4 + fb(vec2(s * 0.18 - t * 0.2, c * 1.3)) * 1.8));
          float ripple = fn2(vec2(s * 1.6 - t * 1.7, c * 8.0));
          vec3 col = mix(uDeep, uShallow, clamp(0.1 + streak * 1.15 + ripple * 0.18, 0.0, 1.0));
          col *= 0.55 + 0.65 * streak;
          col += vec3(1.0, 0.98, 0.9) * pow(ripple, 9.0) * 0.06;
          float shallow = 1.0 - smoothstep(0.02, 0.45, vDepth);
          col = mix(col, uShallow * 0.8, shallow * 0.35);
          vec3 N = normalize(vec3((ripple - 0.5) * 0.2, 1.0, (streak - 0.5) * 0.2));
          vec3 V = normalize(cameraPosition - vW);
          col = mix(col, uSky * 0.3, pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0) * 0.28);
          vec3 H = normalize(uSun + V);
          col += uSun * pow(max(dot(N, H), 0.0), 90.0) * 0.35;
          float foamN = fb(vec2(s * 2.3 - t * 3.4, c * 5.2 + t * 0.1));
          float foamS = fn2(vec2(s * 7.0 - t * 9.0, c * 26.0));
          float foam = smoothstep(0.74, 1.06, foamN * 0.6 + foamS * 0.4 + vRapid * (0.2 + 0.4 * ripple)) * smoothstep(0.55, 0.95, vRapid);
          foam = max(foam, smoothstep(0.78, 0.99, foamN) * shallow * 0.35);
          col = mix(col, uFoam, clamp(foam, 0.0, 1.0) * 0.45);
          // gentle distance haze of its own: the water is a dark surface, so the shared fog washes it out
          float fd = length(cameraPosition - vW);
          col = mix(col, fogColor * 0.5, clamp(pow(fd / 1900.0, 1.7), 0.0, 0.34));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const water = new THREE.Mesh(g, mat);
    water.name = 'forest-river'; water.renderOrder = 2; water.frustumCulled = false;
    scene.add(water);
  }

  // distance from a point to the wet channel edge (negative inside the water)
  const near = (x, z) => {
    let best = 1e9, bq = null;
    for (let i = 0; i < st.length; i++) {
      const q = st[i], dx = x - q.x, dz = z - q.z, d2 = dx * dx + dz * dz;
      if (d2 < best * best) { best = Math.sqrt(d2); bq = q; }
    }
    if (!bq) return 1e9;
    const lat = (x - bq.x) * -bq.tz + (z - bq.z) * bq.tx;
    return best - (lat < 0 ? bq.wl : bq.wr);
  };

  // ---------- geometry libraries + instance sets
  const geos = {
    emergent: [makeEmergent(rnd), makeEmergent(rnd)],
    mid: [makeMid(rnd), makeMid(rnd)],
    palm: [makePalm(rnd), makePalm(rnd)],
    fern: makeFern(rnd), reeds: makeReeds(rnd), vines: makeVines(rnd),
    boulder: [makeBoulder(rnd), makeBoulder(rnd)], log: makeLog(rnd),
    crown: [makeCrownFill(rnd), makeCrownFill(rnd)],
  };
  const sets = {
    emergent: [new InstSet('emergent-a', geos.emergent[0], lit, 1120, { cast: true }), new InstSet('emergent-b', geos.emergent[1], lit, 1120, { cast: true })],
    mid: [new InstSet('mid-a', geos.mid[0], lit, 900, { cast: true }), new InstSet('mid-b', geos.mid[1], lit, 900, { cast: true })],
    palm: [new InstSet('palm-a', geos.palm[0], lit, 640), new InstSet('palm-b', geos.palm[1], lit, 640)],
    fern: new InstSet('fern', geos.fern, litLow, 280),
    reeds: new InstSet('reeds', geos.reeds, litLow, 430),
    vines: new InstSet('vines', geos.vines, vineMat, 800),
    boulder: [new InstSet('boulder-a', geos.boulder[0], rockMat, 540, { cast: true }), new InstSet('boulder-b', geos.boulder[1], rockMat, 540)],
    log: new InstSet('log', geos.log, rockMat, 460),
    crown: [new InstSet('crown-a', geos.crown[0], lit, 700), new InstSet('crown-b', geos.crown[1], lit, 700)],
  };
  const allSets = [];
  for (const k of Object.keys(sets)) for (const s of [].concat(sets[k])) allSets.push(s);

  const colliders = [];
  const grid = new Map(), SC = 32;
  const free = (x, z, minD) => {
    const ci = Math.floor(x / SC), cj = Math.floor(z / SC), m2 = minD * minD;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const arr = grid.get(i + ',' + j); if (!arr) continue;
      for (let k = 0; k < arr.length; k += 2) if ((arr[k] - x) ** 2 + (arr[k + 1] - z) ** 2 < m2) return false;
    }
    return true;
  };
  const occupy = (x, z) => { const k = Math.floor(x / SC) + ',' + Math.floor(z / SC); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(x, z); };
  const place = (set, x, z, yaw, sx, sy, sz, tint, tilt = 0.1, yOff = 0) => {
    terrain.normalAt(x, z, _nrm);
    _e.set(-_nrm.z * tilt, yaw, _nrm.x * tilt);
    _q.setFromEuler(_e);
    _pos.set(x, hAt(x, z) + yOff, z); _sc.set(sx, sy, sz);
    _m4.compose(_pos, _q, _sc);
    set.add(_m4, tint);
  };
  const tintGreen = (k = 0.14) => { const c = new THREE.Color(); c.setRGB(0.9 + rnd() * k * 2, 0.94 + rnd() * k, 0.78 + rnd() * k * 1.6); return c; };

  const trees = [];
  // emergent giants
  for (let made = 0, tries = 0; made < 170 && tries < 11000; tries++) {
    const a = rnd() * TAU, r = Math.sqrt(rnd()) * R * 0.97;
    const x = CX + Math.cos(a) * r, z = CZ + Math.sin(a) * r;
    const edge = smooth(0.99, 0.82, r / R);
    if (rnd() > 0.3 + 0.7 * edge) continue;
    if (!free(x, z, 26) || near(x, z) < 40) continue;
    if (hAt(x, z) > 72) continue;
    const h = 34 + rnd() * 20, wide = h * (0.9 + rnd() * 0.3);
    occupy(x, z);
    place(sets.emergent[made & 1], x, z, rnd() * TAU, wide, h, wide, tintGreen(0.16), 0.06);
    trees.push({ x, z, y: hAt(x, z), h, r: 0.031 * h });
    colliders.push({ type: 'capsule', a: [+x.toFixed(2), +(hAt(x, z) - 1).toFixed(2), +z.toFixed(2)], b: [+x.toFixed(2), +(hAt(x, z) + h * 0.62).toFixed(2), +z.toFixed(2)], r: +(0.031 * h * 1.5 + 1).toFixed(2) });
    made++;
  }
  // mid trees
  for (let made = 0, tries = 0; made < 430 && tries < 20000; tries++) {
    const a = rnd() * TAU, r = Math.sqrt(rnd()) * R * 0.99;
    const x = CX + Math.cos(a) * r, z = CZ + Math.sin(a) * r;
    if (rnd() > 0.35 + 0.65 * smooth(0.99, 0.8, r / R)) continue;
    if (!free(x, z, 12) || near(x, z) < 13) continue;
    if (hAt(x, z) > 78) continue;
    const h = 15 + rnd() * 11;
    occupy(x, z);
    place(sets.mid[made & 1], x, z, rnd() * TAU, h * (0.85 + rnd() * 0.35), h, h * (0.85 + rnd() * 0.35), tintGreen(0.2), 0.12);
    trees.push({ x, z, y: hAt(x, z), h, r: 0.026 * h });
    made++;
  }
  // palms
  for (let made = 0, tries = 0; made < 240 && tries < 13000; tries++) {
    const a = rnd() * TAU, r = Math.sqrt(rnd()) * R * 0.95;
    const x = CX + Math.cos(a) * r, z = CZ + Math.sin(a) * r;
    if (rnd() > 0.3 + 0.7 * smooth(0.98, 0.78, r / R)) continue;
    if (!free(x, z, 11) || near(x, z) < 8) continue;
    const h = 13 + rnd() * 10;
    occupy(x, z);
    place(sets.palm[made & 1], x, z, rnd() * TAU, h * (0.9 + rnd() * 0.3), h, h * (0.9 + rnd() * 0.3), tintGreen(0.2), 0.18);
    made++;
  }
  // ferns
  for (let made = 0, tries = 0; made < 1200 && tries < 32000; tries++) {
    const a = rnd() * TAU, r = Math.sqrt(rnd()) * R * 0.99;
    const x = CX + Math.cos(a) * r, z = CZ + Math.sin(a) * r;
    if (rnd() > 0.4 + 0.6 * smooth(1.0, 0.8, r / R)) continue;
    if (!free(x, z, 3.6) || near(x, z) < 2.2) continue;
    if (hAt(x, z) > 86) continue;
    occupy(x, z);
    const s = 2.2 + rnd() * 3.4;
    place(sets.fern, x, z, rnd() * TAU, s, s * (0.7 + rnd() * 0.5), s, tintGreen(0.24), 0.35);
    made++;
  }
  // canopy fillers: close the roof over the mid-distance gaps between the big trees
  for (let made = 0, tries = 0; made < 2200 && tries < 40000; tries++) {
    const a = rnd() * TAU, r = Math.sqrt(rnd()) * R * 1.0;
    const x = CX + Math.cos(a) * r, z = CZ + Math.sin(a) * r;
    if (rnd() > 0.45 + 0.55 * smooth(1.02, 0.82, r / R)) continue;
    if (near(x, z) < 10) continue;
    const s0 = 7.5 + rnd() * 7;
    const y = hAt(x, z) + 15 + rnd() * 14;
    _q.setFromEuler(_e.set(0, rnd() * TAU, 0));
    _pos.set(x, y, z); _sc.set(s0, s0 * (0.5 + rnd() * 0.5), s0 * (0.8 + rnd() * 0.4));
    _m4.compose(_pos, _q, _sc);
    sets.crown[made & 1].add(_m4, tintGreen(0.2));
    made++;
  }

  // hanging vines off the emergent crowns
  for (const t of trees) {
    if (t.h < 26 || rnd() > 0.55) continue;
    const n = 1 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, rr = t.h * 0.095 * (0.5 + rnd() * 0.6);
      const x = t.x + Math.cos(a) * rr, z = t.z + Math.sin(a) * rr;
      const len = t.h * (0.4 + rnd() * 0.45);
      terrain.normalAt(x, z, _nrm);
      _q.setFromEuler(_e.set(0, rnd() * TAU, 0));
      _pos.set(x, t.y + t.h * (0.58 + rnd() * 0.12), z);
      _sc.set(3 + rnd() * 3, len, 3 + rnd() * 3);
      _m4.compose(_pos, _q, _sc);
      sets.vines.add(_m4, tintGreen(0.12));
    }
  }
  // mossy boulders: banks, shallows and slopes
  for (let made = 0, tries = 0; made < 150 && tries < 9000; tries++) {
    const along = Math.floor(rnd() * st.length);
    const q = st[Math.min(st.length - 1, along)];
    const inWater = rnd() < 0.45;
    const lat = (rnd() - 0.5) * (inWater ? 1.4 : 2.6) * (q.wl + q.wr);
    const x = q.x + q.tz * lat, z = q.z - q.tx * lat;
    if (Math.hypot(x - CX, z - CZ) > R * 0.99) continue;
    const s = (inWater ? 1.4 : 2.2) + Math.pow(rnd(), 2) * (inWater ? 4 : 7);
    if (!free(x, z, s * 0.9)) continue;
    occupy(x, z);
    const g = hAt(x, z);
    place(sets.boulder[made & 1], x, z, rnd() * TAU, s * (0.8 + rnd() * 0.5), s * (0.5 + rnd() * 0.5), s * (0.8 + rnd() * 0.5), null, 0.5, -s * 0.18);
    if (s > 3) colliders.push({ type: 'sphere', c: [+x.toFixed(2), +(g + s * 0.25).toFixed(2), +z.toFixed(2)], r: +(s * 0.85).toFixed(2) });
    made++;
  }
  // rock shelves + spray at the two cascades
  const splashUniforms = [];
  for (const f of falls) {
    const n = 6;
    for (let i = 0; i < n; i++) {
      const lat = (i / (n - 1) - 0.5) * 2 * (f.w * 0.42) + (rnd() - 0.5) * 6;
      const x = f.x + f.tz * lat + f.tx * (rnd() - 0.5) * 8, z = f.z - f.tx * lat + f.tz * (rnd() - 0.5) * 8;
      const s = 3.5 + rnd() * 3.5;
      place(sets.boulder[i & 1], x, z, rnd() * TAU, s, s * 0.75, s, null, 0.4, -s * 0.25);
      if (s > 4) colliders.push({ type: 'sphere', c: [+x.toFixed(2), +(hAt(x, z) + s * 0.1).toFixed(2), +z.toFixed(2)], r: +(s * 0.8).toFixed(2) });
    }
    splashUniforms.push(makeSplash(scene, f, rnd));
  }
  // fallen logs
  for (let made = 0, tries = 0; made < 46 && tries < 3000; tries++) {
    const q = st[Math.floor(rnd() * st.length)];
    const lat = (rnd() < 0.5 ? -1 : 1) * (q.wl + 6 + rnd() * 26);
    const x = q.x + q.tz * lat, z = q.z - q.tx * lat;
    if (!free(x, z, 16) || Math.hypot(x - CX, z - CZ) > R * 0.97) continue;
    occupy(x, z);
    const len = 8 + rnd() * 12, rad = 0.55 + rnd() * 0.5;
    terrain.normalAt(x, z, _nrm);
    _q.setFromEuler(_e.set((rnd() - 0.5) * 0.25, rnd() * TAU, (rnd() - 0.5) * 0.25));
    _pos.set(x, hAt(x, z) + rad * 0.45, z); _sc.set(len, rad / 0.09, rad / 0.09);
    _m4.compose(_pos, _q, _sc);
    sets.log.add(_m4, null);
    made++;
  }
  // reeds along the waterline: walk out from the channel to the exact bank crossing
  for (let i = 2; i < st.length - 2; i++) {
    const q = st[i];
    for (const side of [-1, 1]) {
      const maxW = (side < 0 ? q.wl : q.wr) * 0.92;
      for (let k = 0; k < 3; k++) {
        if (rnd() < 0.35) continue;
        const lat = side * (maxW * (0.35 + rnd() * 0.5));
        const x = q.x + q.tz * lat, z = q.z - q.tx * lat;
        const h = hAt(x, z);
        if (Math.abs(h - q.water) > 0.55) continue;
        const sc = 1.2 + rnd() * 1.4;
        place(sets.reeds, x, z, rnd() * TAU, sc, sc * (0.9 + rnd() * 0.5), sc, null, 0.25);
      }
    }
  }

  // soft contact shadows under the crowns: the forest floor goes dark where the canopy is thick
  {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      uniforms: { fogColor: { value: new THREE.Color(0xffffff) }, fogNear: { value: 0.0004 }, fogFar: { value: 170 }, uCol: { value: new THREE.Color(0x0d2411) } },
      vertexShader: `
        varying vec2 vUv; varying vec3 vW;
        #include <fog_pars_vertex>
        void main(){
          vUv = uv;
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = wp.xyz;
          vec4 mvPosition = viewMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform vec3 uCol; varying vec2 vUv; varying vec3 vW;
        #include <fog_pars_fragment>
        void main(){
          float r = length(vUv - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.05, r) * 0.18;
          gl_FragColor = vec4(uCol, a);
          #include <fog_fragment>
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const blobs = new InstSet('shade', geo, mat, 760);
    for (const t of trees) {
      const rad = t.h * (t.h > 28 ? 0.3 : 0.36);
      _q.setFromEuler(_e.set(0, rnd() * TAU, 0));
      _pos.set(t.x, t.y + 0.55, t.z); _sc.set(rad, 1, rad);
      _m4.compose(_pos, _q, _sc);
      blobs.add(_m4, null);
    }
    allSets.push(blobs);
  }

  // ---------- rock arch over the river
  const arch = buildArch({ st, falls, rnd, hAt, terrain });
  if (arch) {
    scene.add(arch.mesh);
    for (const c of arch.colliders) colliders.push(c);
    for (const v of arch.vines) sets.vines.add(v, tintGreen(0.1));
  }

  // ---------- atmosphere: mist sheets, god rays, pollen
  const atmo = buildAtmosphere(scene, { st, falls, CX, CZ, R, hAt, rnd, terrain, region });

  for (const s of allSets) s.build(scene);

  let tris = 0, draws = 0;
  for (const s of allSets) { tris += s.tris || 0; draws += 1; }
  if (arch) { tris += arch.tris; draws += 1; }
  tris += atmo.tris; draws += atmo.draws;
  const buildMs = (typeof performance !== 'undefined' ? performance : { now: () => Date.now() }).now() - t0;

  return {
    buildMs, tris, draws,

    update(dt, time) { UN.time.value = time; atmo.update(time); for (const u of splashUniforms) u.uTime.value = time; },
    cull(cam) {
      for (const s of allSets) s.cull(cam);
      if (arch) arch.mesh.visible = Math.hypot(cam.x - arch.x, cam.z - arch.z) < 1500;
      atmo.cull(cam);
    },
    colliders,
  };
}

// ---------- rock arch: a low-poly lofted tube with moss and hanging vines
function buildArch({ st, hAt, terrain, rnd }) {
  if (!st.length) return null;
  // pick the station closest to the middle of the walkable river, avoiding the cascades
  let bi = Math.round(st.length * 0.46), best = 1e9;
  for (let i = Math.round(st.length * 0.28); i < Math.round(st.length * 0.72); i++) {
    const w = st[i].wl + st[i].wr;
    const score = w + Math.abs(i - st.length * 0.46) * 1.2;
    if (score < best) { best = score; bi = i; }
  }
  const bq = st[bi];
  // plant each foot on dry bank rather than in the shallows
  const bankOff = (q, side) => {
    for (let o = 24; o < 210; o += 3) {
      const x = q.x + q.tz * o * side, z = q.z - q.tx * o * side;
      if (hAt(x, z) > q.water + 3) return o;
    }
    return 110;
  };
  const lo = bankOff(bq, -1), ro = bankOff(bq, 1);
  const span = clamp(lo + ro, 84, 210);
  const height = span * 0.46 + 20;
  const tube = 8 + span * 0.035;
  const g = new Geo(), N = 30, SEG = 8;
  const pts = [], rad = [];
  for (let i = -6; i <= N + 6; i++) {
    const u = clamp((i - 0) / N);
    const a = PI * u;
    const hl = lo - span / 2, hr = span / 2 - ro;
    let x = Math.cos(a) * (span / 2) + (Math.cos(a) > 0 ? hr : hl), y = Math.pow(Math.sin(a), 0.72) * height;
    if (i < 0) { x = span / 2 + hr + 1.5; y = (i / 6) * 22; }
    if (i > N) { x = -span / 2 + hl - 1.5; y = -((i - N) / 6) * 22; }
    const lum = 1 + 0.16 * Math.sin(a * 5.1) + 0.12 * Math.sin(a * 11.3 + 1.7);
    pts.push([x, Math.max(y, -26), 0]);
    rad.push(tube * (0.55 + 0.55 * Math.pow(1 - Math.sin(a), 0.5)) * lum);
  }
  // frames
  let prevRing = null;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const nx = -ty, ny = tx; // in-plane normal
    const ring = [];
    for (let s = 0; s < SEG; s++) {
      const ang = (s / SEG) * TAU + i * 0.13, k = 1 + (rnd() - 0.5) * 0.24;
      const rx = rad[i] * (1 + (rnd() - 0.5) * 0.2) * k;
      const ox = Math.cos(ang) * rx, oy = Math.sin(ang) * rx * 0.85;
      const px = p[0] + nx * ox, py = p[1] + ny * ox, pz = oy + (rnd() - 0.5) * rad[i] * 0.3;
      const up = clamp(oy / Math.max(rx, 1e-3) * 0.5 + 0.5);
      const c = lerpc(lerpc(CC.rockDark, CC.rock, clamp(0.45 + oy / rad[i] * 0.4 + rnd() * 0.2)), lerpc(CC.moss, CC.mossLit, rnd() * 0.5), up * 0.5);
      ring.push(g.v(px, py, pz, c));
    }
    if (prevRing) for (let s = 0; s < SEG; s++) g.q(prevRing[s], prevRing[(s + 1) % SEG], ring[(s + 1) % SEG], ring[s]);
    prevRing = ring;
  }
  const geo = g.geometry();
  const mat = paint({ rim: 0.25, rimCol: 0xd8ecc0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'forest-arch';
  mesh.castShadow = mesh.receiveShadow = true;

  // place across the river, arch plane perpendicular to the flow
  const ang = Math.atan2(bq.tx, bq.tz);
  const groundMid = Math.min(hAt(bq.x, bq.z), bq.water);
  const M = new THREE.Matrix4().makeRotationY(-ang + PI / 2).premultiply(new THREE.Matrix4().makeTranslation(bq.x, groundMid + 0.5, bq.z));
  geo.applyMatrix4(M);
  geo.computeBoundingSphere();

  const colliders = [];
  for (let i = 2; i < pts.length - 3; i += 3) {
    const j = Math.min(i + 3, pts.length - 2);
    const a = new THREE.Vector3(pts[i][0], pts[i][1], 0).applyMatrix4(M);
    const b = new THREE.Vector3(pts[j][0], pts[j][1], 0).applyMatrix4(M);
    colliders.push({ type: 'capsule', a: a.toArray().map((v) => +v.toFixed(2)), b: b.toArray().map((v) => +v.toFixed(2)), r: +Math.min(rad[i], rad[j]).toFixed(2) });
  }

  // vines hanging off the crown
  const vines = [];
  for (let i = 0; i < 14; i++) {
    const u = 0.2 + rnd() * 0.6, a = PI * u;
    const lx = Math.cos(a) * (span / 2), ly = Math.pow(Math.sin(a), 0.72) * height - tube * 0.5;
    const p = new THREE.Vector3(lx, ly, (rnd() - 0.5) * tube).applyMatrix4(M);
    const len = 8 + rnd() * 22;
    _q.setFromEuler(_e.set(0, rnd() * TAU, 0));
    _pos.copy(p); _sc.set(4 + rnd() * 3, len, 4 + rnd() * 3);
    _m4.compose(_pos, _q, _sc);
    vines.push(_m4);
  }
  void terrain;
  return { mesh, colliders, vines, x: bq.x, z: bq.z, tris: geo.index.count / 3, water: bq.water, arch: { span, height } };
}

// ---------- falling-water splash: soft additive billboards at the cascade base
function makeSplash(scene, f, rnd) {
  const uniforms = { uTime: { value: 0 }, uCol: { value: new THREE.Color(0xf4ffe8) }, uSize: { value: 30 } };
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide, fog: false,
    uniforms,
    vertexShader: `uniform float uSize; varying vec2 vUv;
      void main(){
        vUv = uv;
        vec4 wc = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec3 toCam = normalize(cameraPosition - wc.xyz);
        vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam) + vec3(1e-4, 0.0, 0.0));
        vec3 up2 = cross(toCam, right);
        vec3 wp = wc.xyz + right * position.x * uSize + up2 * position.y * uSize * 0.8;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: `uniform float uTime; uniform vec3 uCol; varying vec2 vUv;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }
      void main(){
        vec2 uv = vUv - 0.5;
        float r = length(uv * vec2(1.0, 1.2)) * 2.0;
        float puff = n2(uv * 6.0 + vec2(0.0, -uTime * 0.6)) * 0.6 + n2(uv * 13.0 - vec2(uTime * 0.25, uTime * 1.1)) * 0.4;
        float a = smoothstep(1.0, 0.15, r) * (0.15 + puff * 0.85) * 0.32;
        gl_FragColor = vec4(uCol, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const geo = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.name = 'forest-spray';
    m.position.set(f.x + f.tz * (rnd() - 0.5) * 26 + f.tx * (rnd() - 0.5) * 14, f.y + 1.6 + i * 2.6, f.z - f.tx * (rnd() - 0.5) * 26 + f.tz * (rnd() - 0.5) * 14);
    m.renderOrder = 6;
    scene.add(m);
  }
  return uniforms;
}

// ---------- mist sheets, god rays, pollen
function buildAtmosphere(scene, { st, CX, CZ, R, hAt, rnd }) {
  let tris = 0, draws = 0;
  const group = new THREE.Group();
  group.name = 'forest-atmosphere';
  scene.add(group);

  // mist: instanced soft discs lying low over the ground, drifting with the wind
  {
    const n = 44, geo = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.NormalBlending,
      uniforms: { uTime: UN.time, uCol: { value: new THREE.Color(0xdcecc2) } },
      vertexShader: `
        varying vec2 vUv; varying vec3 vW; uniform float uTime;
        void main(){
          vUv = uv;
          vec3 p = position;
          #ifdef USE_INSTANCING
            vec3 o = instanceMatrix[3].xyz;
            float ph = o.x * 0.01 + o.z * 0.013;
            p.x += sin(uTime * 0.07 + ph) * 6.0;
            p.z += cos(uTime * 0.05 + ph * 1.7) * 5.0;
          #endif
          vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
          vW = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        uniform float uTime; uniform vec3 uCol; varying vec2 vUv; varying vec3 vW;
        float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }
        void main(){
          vec2 uv = vUv * 2.0 - 1.0;
          float r = length(uv);
          float dr = n2(vW.xz * 0.045 + uTime * 0.01) * 0.7 + n2(vW.xz * 0.14 - uTime * 0.02) * 0.3;
          float a = smoothstep(1.0, 0.0, r) * (0.2 + dr * 0.9) * 0.1;
          float d = length(cameraPosition - vW);
          // only read as mist when seen across the layer: fade out when looking straight down on it
          float graze = 1.0 - abs(normalize(vW - cameraPosition).y);
          a *= smoothstep(0.1, 0.55, graze) * smoothstep(50.0, 200.0, d) * (1.0 - smoothstep(700.0, 1300.0, d));
          gl_FragColor = vec4(uCol, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.name = 'forest-mist'; mesh.renderOrder = 4; mesh.frustumCulled = false;
    for (let i = 0; i < n; i++) {
      const q = st[Math.floor(rnd() * st.length)] || { x: CX, z: CZ, water: hAt(CX, CZ) };
      const lat = (rnd() - 0.5) * 340, along = (rnd() - 0.5) * 90;
      const x = q.x + q.tz * lat + q.tx * along, z = q.z - q.tx * lat + q.tz * along;
      const s = 90 + rnd() * 150;
      _q.setFromEuler(_e.set(0, rnd() * TAU, 0));
      _pos.set(x, hAt(x, z) + 5 + rnd() * 14, z); _sc.set(s, 1, s * (0.7 + rnd() * 0.6));
      _m4.compose(_pos, _q, _sc);
      mesh.setMatrixAt(i, _m4);
    }
    group.add(mesh);
    draws++; tris += n * 2;
  }

  // god rays: soft additive shafts aimed along the sun
  {
    const n = 9, geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { uTime: UN.time, uSun: UN.sun, uCol: { value: new THREE.Color(0xf6ffd2) } },
      vertexShader: `
        varying vec2 vUv; varying vec3 vW; uniform float uTime;
        void main(){
          vUv = uv; vec3 p = position;
          p.x += sin(uTime * 0.22 + instanceMatrix[3].z * 0.02) * 3.0;
          vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0); vW = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        uniform vec3 uCol, uSun; varying vec2 vUv; varying vec3 vW;
        void main(){
          float across = smoothstep(0.0, 0.45, vUv.x) * smoothstep(1.0, 0.55, vUv.x);
          float along = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.4, vUv.y);
          float stripe = 0.5 + 0.5 * sin(vUv.y * 9.0 + vUv.x * 3.0);
          float a = across * along * (0.35 + stripe * 0.5);
          vec3 vd = normalize(cameraPosition - vW);
          a *= 0.35 + 0.65 * pow(max(dot(vd, normalize(uSun)), 0.0), 2.0);
          gl_FragColor = vec4(uCol, a * 0.13);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.name = 'forest-rays'; mesh.renderOrder = 5; mesh.frustumCulled = false;
    const sunDir = new THREE.Vector3(0.45, 0.55, 0.35).normalize();
    const up = new THREE.Vector3(0, 1, 0), qq = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      const q = st[Math.floor(rnd() * st.length)] || { x: CX, z: CZ, water: hAt(CX, CZ) };
      const x = q.x + (rnd() - 0.5) * 240, z = q.z + (rnd() - 0.5) * 240;
      const y = hAt(x, z) + 18 + rnd() * 34;
      // orient the plane's up axis along the sun direction, then spin about it
      qq.setFromUnitVectors(up, sunDir.clone().normalize());
      _q.copy(qq).multiply(new THREE.Quaternion().setFromAxisAngle(up, rnd() * TAU));
      _pos.set(x, y, z); _sc.set(60 + rnd() * 70, 220 + rnd() * 160, 1);
      _m4.compose(_pos, _q, _sc);
      mesh.setMatrixAt(i, _m4);
    }
    group.add(mesh);
    draws++; tris += n * 2;
  }

  // pollen motes and fireflies near the ground
  {
    const n = 1500, pos = new Float32Array(n * 3), ph = new Float32Array(n), sz = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, r = Math.sqrt(rnd()) * R * 0.98;
      const x = CX + Math.cos(a) * r, z = CZ + Math.sin(a) * r;
      const water = rnd() < 0.5;
      const q = st[Math.floor(rnd() * st.length)];
      const px = water && q ? q.x + (rnd() - 0.5) * 120 : x;
      const pz = water && q ? q.z + (rnd() - 0.5) * 120 : z;
      pos[i * 3] = px; pos[i * 3 + 1] = hAt(px, pz) + 1.5 + Math.pow(rnd(), 2) * 26; pos[i * 3 + 2] = pz;
      ph[i] = rnd() * TAU; sz[i] = 0.5 + rnd() * 1.3;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uTime: UN.time, uCol: { value: new THREE.Color(0xf6ffc4) } },
      vertexShader: `
        attribute float aPhase; attribute float aSize;
        uniform float uTime; varying float vA; varying vec3 vW;
        void main(){
          vec3 p = position;
          p.x += sin(uTime * 0.35 + aPhase) * 2.6 + sin(uTime * 0.11 + aPhase * 2.0) * 5.0;
          p.y += sin(uTime * 0.5 + aPhase * 1.7) * 1.2;
          p.z += cos(uTime * 0.29 + aPhase * 1.3) * 2.6;
          vec4 wp = modelMatrix * vec4(p, 1.0); vW = wp.xyz;
          vec4 mv = viewMatrix * wp;
          float d = -mv.z;
          vA = smoothstep(500.0, 90.0, d) * (0.55 + 0.45 * sin(uTime * 1.6 + aPhase * 3.0));
          gl_PointSize = aSize * 26.0 / max(d, 1.0) * 6.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uCol; varying float vA;
        void main(){
          vec2 uv = gl_PointCoord - 0.5;
          float r = length(uv) * 2.0;
          float a = smoothstep(1.0, 0.0, r);
          gl_FragColor = vec4(uCol, a * vA * 0.75);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.name = 'forest-pollen'; pts.frustumCulled = false; pts.renderOrder = 3;
    group.add(pts);
    draws++; tris += n;
  }

  return {
    tris, draws,
    update() {},
    cull(cam) { group.visible = Math.hypot(cam.x - CX, cam.z - CZ) < R * 2.6; },
  };
}

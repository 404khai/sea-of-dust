import * as THREE from 'three';
import { mulberry } from './noise.js';
import { TORNADO_FIELD } from './regions/index.js';

// Sand tornadoes: a drifting family of funnels in one quarter of the map. Each is a twisting column
// of driven sand with a debris ring at its base. Inside the core the wind is a vortex with a strong
// inward and upward draw: the hull gets grabbed, spun and lifted, steering authority collapses, and
// only real thrust (shards, boost, a hard flap) carries the ship back out. A ship that stalls in the
// core is dragged in and wrecked, and the race puts it back on the sand.

const funnelVS = `varying vec3 vW; varying vec3 vN; varying vec2 vUv;
  void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const funnelFS = `uniform float uTime, uSpin, uFade, uTop; uniform vec3 uCol, uLit, uSun, uCore; varying vec3 vW; varying vec3 vN; varying vec2 vUv;
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  float fb(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * n2(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
  void main() {
    vec3 v = normalize(vW - cameraPosition);
    float y = vUv.y;
    // three twisted layers of dust read as a fast-spinning funnel
    vec2 q = vec2(vUv.x * 24.0 + uTime * uSpin * (0.4 + y), y * 3.0 - uTime * 0.35);
    float band = fb(q) * 0.6 + fb(q * 2.3 - uTime * 0.6) * 0.4;
    float spin = 0.55 + 0.45 * sin(vUv.x * 6.2832 * 3.0 + uTime * uSpin * 2.2 + band * 3.0);
    float edge = smoothstep(1.0, 0.82, y) * smoothstep(0.0, 0.12, y);
    float rim = pow(1.0 - abs(dot(v, vN)), 1.4);
    float a = clamp((0.42 + 0.62 * band * band) * edge * (0.35 + 1.15 * rim * rim) * (0.6 + 0.7 * spin), 0.0, 0.97) * uFade;
    float lit = clamp(dot(vN, uSun) * 0.5 + 0.5, 0.0, 1.0);
    vec3 c = mix(uCol * 0.42, uLit, clamp(lit * 0.45 + band * 0.75 * spin, 0.0, 1.0));
    c = mix(c, uCore, smoothstep(0.5, 0.0, y) * 0.6 + (1.0 - spin) * 0.15);
    gl_FragColor = vec4(c, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class Tornadoes {
  constructor(scene, field = TORNADO_FIELD) {
    this.field = field;
    this.cells = [];
    this.group = new THREE.Group(); scene.add(this.group);
    const rnd = mulberry(23);
    const geo = new THREE.CylinderGeometry(1.0, 0.42, 1, 44, 12, true).translate(0, 0.5, 0);
    for (let i = 0; i < field.count; i++) {
      // a loose ring of funnels so the field reads as something to weave through
      const a = (i / field.count) * Math.PI * 2 + rnd() * 0.6, rr = 220 + rnd() * (field.r - 260);
      const cx = field.cx + Math.cos(a) * rr, cz = field.cz + Math.sin(a) * rr;
      const R = 130 + rnd() * 60, H = 820 + rnd() * 340;
      const mat = new THREE.ShaderMaterial({
        vertexShader: funnelVS, fragmentShader: funnelFS, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
        uniforms: {
          uTime: { value: 0 }, uSpin: { value: (0.6 + rnd() * 0.5) * (rnd() < 0.5 ? 1 : -1) }, uFade: { value: 1 },
          uCol: { value: new THREE.Color(0x7d5330) }, uLit: { value: new THREE.Color(0xf0cf9e) }, uCore: { value: new THREE.Color(0x4a3220) },
          uSun: { value: new THREE.Vector3(0.45, 0.55, 0.35).normalize() }, uTop: { value: H },
        },
      });
      const wall = new THREE.Mesh(geo, mat); wall.scale.set(R, H, R); wall.renderOrder = 4; wall.frustumCulled = false;
      const inner = new THREE.Mesh(geo, mat.clone()); inner.scale.set(R * 0.6, H * 0.9, R * 0.6); inner.renderOrder = 3; inner.frustumCulled = false;
      inner.material.uniforms.uSpin.value *= -1.6;
      // debris ring: chunky instanced boxes orbiting the base
      const debrisN = 26, debris = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x9a7148, roughness: 0.95, flatShading: true }), debrisN);
      debris.castShadow = false; debris.frustumCulled = false;
      const skirtGeo = new THREE.PlaneGeometry(1, 1, 24, 1).rotateX(-Math.PI / 2);
      const skirt = new THREE.Mesh(skirtGeo, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uCol: { value: new THREE.Color(0xb98a58) } },
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uTime; uniform vec3 uCol; varying vec2 vP;
          float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
          void main() {
            float r = length(vP) * 2.0;
            float n = n2(vP * 26.0 + uTime * 0.6) * 0.6 + n2(vP * 62.0 - uTime * 0.9) * 0.4;
            float a = smoothstep(1.0, 0.25, r) * (0.35 + 0.65 * n) * smoothstep(0.0, 0.18, r);
            gl_FragColor = vec4(uCol, a * 0.5);
            #include <colorspace_fragment>
          }`,
      }));
      skirt.scale.set(R * 4.2, 1, R * 4.2); skirt.rotation.x = 0; skirt.position.y = 12; skirt.frustumCulled = false; skirt.renderOrder = 3;
      this.group.add(wall, inner, skirt, debris);
      this.cells.push({ x: cx, z: cz, R, H, wall, inner, skirt, debris, debrisN, phase: rnd() * 6.28, spin: mat.uniforms.uSpin.value, drift: 0.6 + rnd(), gy: 0, strength: 1 });
    }
    this.time = 0;
    this._m = new THREE.Matrix4(); this._o = new THREE.Object3D();
  }

  step(dt, groundAt) {
    this.time += dt;
    for (const c of this.cells) {
      // funnels wander a little so the field is never the same twice
      c.x += Math.cos(this.time * 0.12 * c.drift + c.phase) * 5 * dt;
      c.z += Math.sin(this.time * 0.1 * c.drift + c.phase * 1.7) * 5 * dt;
      const gy = groundAt(c.x, c.z) - 8;
      c.gy = gy;
      c.wall.position.set(c.x, gy, c.z); c.inner.position.set(c.x, gy, c.z);
      c.skirt.position.set(c.x, gy + 10, c.z); c.skirt.material.uniforms.uTime.value = this.time;
      for (const m of [c.wall.material, c.inner.material]) m.uniforms.uTime.value = this.time;
      // debris orbits the base, faster nearer the core
      for (let i = 0; i < c.debrisN; i++) {
        const a = this.time * 3.4 * Math.sign(c.spin) + (i / c.debrisN) * Math.PI * 2;
        const r = c.R * (0.35 + (i % 5) * 0.16), h = (i % 7) * 22 + 6;
        this._o.position.set(c.x + Math.cos(a) * r, gy + h + Math.sin(this.time * 2 + i) * 4, c.z + Math.sin(a) * r);
        this._o.rotation.set(a * 2, a * 3, a);
        const s = 1.4 + (i % 4) * 1.1;
        this._o.scale.set(s, s * 0.7, s);
        this._o.updateMatrix(); c.debris.setMatrixAt(i, this._o.matrix);
      }
      c.debris.instanceMatrix.needsUpdate = true;
    }
  }

  // 0..1 how hard the tornado grips a point (1 at the core)
  grip(x, y, z) {
    let g = 0;
    for (const c of this.cells) {
      const d = Math.hypot(x - c.x, z - c.z);
      if (d > c.R * 1.6) continue;
      const gy = c.gy ?? 0;
      if (y < gy - 60 || y > gy + c.H * 1.05) continue;
      const vert = 1 - Math.min(1, Math.max(0, (y - gy - c.H * 0.55) / (c.H * 0.5)));
      g = Math.max(g, Math.max(0, 1 - d / (c.R * 1.35)) * vert);
    }
    return g;
  }

  // the wind the funnels add: swirl + inward draw + updraft
  turbulence(x, y, z, t, out) {
    for (const c of this.cells) {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz) || 1;
      if (d > c.R * 1.6) continue;
      const k = Math.max(0, 1 - d / (c.R * 1.5));
      const swirl = 26 * k * k;
      out[0] += (-dz / d) * swirl * Math.sign(c.spin) - (dx / d) * 16 * k;
      out[1] += 26 * k * k;
      out[2] += (dx / d) * swirl * Math.sign(c.spin) - (dz / d) * 16 * k;
    }
    return out;
  }

  // the nearest funnel to a point, for camera shake and the HUD gauge
  nearest(x, z) {
    let best = null, bd = 1e9;
    for (const c of this.cells) { const d = Math.hypot(x - c.x, z - c.z) - c.R; if (d < bd) { bd = d; best = c; } }
    return { cell: best, edge: bd };
  }
}

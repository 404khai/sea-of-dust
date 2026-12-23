import * as THREE from 'three';
import { valueNoise3, WindField } from '../../airships/engine/wind.js';
import { WIND_DIR, WIND_FROM_DEG, PALETTE } from './atmosphere.js';
import { HALF } from './course.js';
import { mulberry } from './noise.js';

// Sandstorms: cells that drift downwind across the map. Each is a swirling turbulent column: inside
// it the wind field gains a vortex, gusty 3D noise and up/down drafts (so the cloth, the wings' lift
// and the hull all get shoved about), steering authority drops, and the camera sinks into a heavy
// ochre haze with dense driven sand. From outside they read as tall billowing dust walls.

export class GameWind {
  constructor(storms, tornadoes = null) {
    this.base = new WindField({ speed: 11, fromDeg: WIND_FROM_DEG, gust: 0.32, eddySize: 70 });
    this.storms = storms; this.tornadoes = tornadoes;
    this._o = [0, 0, 0];
  }
  step(dt) { this.base.step(dt); }
  sample(x, y, z, out) {
    this.base.sample(x, y, z, out);
    this.storms.turbulence(x, y, z, this.base.time, out);
    if (this.tornadoes) this.tornadoes.turbulence(x, y, z, this.base.time, out);
    return out;
  }
}

const wallVS = `varying vec3 vW; varying vec3 vN; varying vec2 vUv;
  void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const wallFS = `uniform float uTime, uSpin, uFade; uniform vec3 uCol, uLit, uSun; uniform vec3 uCenter; varying vec3 vW; varying vec3 vN; varying vec2 vUv;
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  float fb(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * n2(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
  void main() {
    vec3 v = normalize(vW - cameraPosition);
    float ang = vUv.x * 6.2832 * 6.0, y = vUv.y;
    vec2 p = vec2(vUv.x * 18.0 + uTime * uSpin, y * 5.0 - uTime * 0.05);
    float billow = fb(p + fb(p * 1.7 + uTime * 0.03) * 1.8);
    float edge = smoothstep(1.0, 0.55, y) * smoothstep(0.0, 0.06, y);
    float rim = pow(1.0 - abs(dot(v, vN)), 1.2);
    float a = clamp((0.55 + 0.6 * billow) * edge * (0.55 + 0.6 * rim), 0.0, 1.0) * uFade;
    float lit = clamp(dot(vN, uSun) * 0.5 + 0.5, 0.0, 1.0);
    vec3 c = mix(uCol * 0.62, uLit, lit * 0.7 + billow * 0.3);
    c = mix(c, uCol * 0.5, (1.0 - y) * 0.3);
    gl_FragColor = vec4(c, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class Storms {
  constructor(scene, count = 3, seed = 7) {
    const rnd = mulberry(seed);
    this.cells = [];
    this.group = new THREE.Group(); scene.add(this.group);
    const geo = new THREE.CylinderGeometry(1, 1.25, 1, 64, 12, true).translate(0, 0.5, 0);
    // start them on the course legs so a racer meets one each lap
    const starts = [[300, -600], [-900, -1900], [-2300, 600], [1500, 300]];
    for (let i = 0; i < count; i++) {
      const R = 360 + rnd() * 160, H = 520 + rnd() * 160;
      const mat = new THREE.ShaderMaterial({
        vertexShader: wallVS, fragmentShader: wallFS, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
        uniforms: { uTime: { value: 0 }, uSpin: { value: 0.35 + rnd() * 0.2 }, uFade: { value: 1 }, uCol: { value: new THREE.Color(PALETTE.storm) }, uLit: { value: new THREE.Color(0xf3cf98) }, uSun: { value: new THREE.Vector3(0.45, 0.55, 0.35).normalize() }, uCenter: { value: new THREE.Vector3() } },
      });
      const wall = new THREE.Mesh(geo, mat); wall.scale.set(R, H, R); wall.renderOrder = 5; wall.frustumCulled = false;
      const inner = new THREE.Mesh(geo, mat.clone()); inner.scale.set(R * 0.62, H * 0.85, R * 0.62); inner.renderOrder = 4; inner.material.uniforms.uSpin.value *= -1.4; inner.frustumCulled = false;
      this.group.add(wall, inner);
      const s = starts[i % starts.length];
      const lateral = new THREE.Vector3(-WIND_DIR.z, 0, WIND_DIR.x).multiplyScalar((rnd() - 0.5) * 3);
      this.cells.push({ x: s[0], z: s[1], R, H, wall, inner, vx: WIND_DIR.x * 9 + lateral.x, vz: WIND_DIR.z * 9 + lateral.z, spin: rnd() < 0.5 ? 1 : -1, seed: i * 31.7 });
    }
    this.time = 0;
  }

  step(dt, groundAt) {
    this.time += dt;
    for (const c of this.cells) {
      c.x += c.vx * dt; c.z += c.vz * dt;
      // wrap: re-enter from the upwind edge
      if (Math.abs(c.x) > HALF + c.R || Math.abs(c.z) > HALF + c.R) { c.x = -WIND_DIR.x * (HALF - 200) + (Math.random() - 0.5) * 2000; c.z = -WIND_DIR.z * (HALF - 200) + (Math.random() - 0.5) * 2000; }
      const gy = groundAt(c.x, c.z) - 30;
      c.wall.position.set(c.x, gy, c.z); c.inner.position.set(c.x, gy, c.z);
      c.wall.material.uniforms.uTime.value = this.time; c.inner.material.uniforms.uTime.value = this.time;
      c.gy = gy;
    }
  }

  // 0..1 storm strength at a point (1 in the core, fading out past the wall)
  intensity(x, y, z) {
    let s = 0;
    for (const c of this.cells) {
      const d = Math.hypot(x - c.x, z - c.z);
      if (d > c.R * 1.1) continue;
      const hy = 1 - Math.min(1, Math.max(0, (y - (c.gy ?? 0) - c.H * 0.75) / (c.H * 0.3)));
      s = Math.max(s, Math.min(1, (1 - Math.max(0, (d - c.R * 0.45) / (c.R * 0.65)))) * hy);
    }
    return Math.max(0, s);
  }

  turbulence(x, y, z, t, out) {
    for (const c of this.cells) {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
      if (d > c.R * 1.15) continue;
      const s = Math.max(0, 1 - Math.max(0, (d - c.R * 0.4) / (c.R * 0.75)));
      const k = 1 / 45;
      const sw = 16 * s * c.spin / Math.max(d, 30) * Math.min(d, c.R) * 0.9;
      out[0] += (-dz / Math.max(d, 1)) * sw + 16 * s * valueNoise3(x * k + t * 0.6, y * k, z * k + c.seed);
      out[1] += 8 * s * valueNoise3(x * k + 17.1, y * k - t * 0.5, z * k - 3.3 + c.seed);
      out[2] += (dx / Math.max(d, 1)) * sw + 16 * s * valueNoise3(x * k - 9.4, y * k + t * 0.4, z * k + 21.7 + c.seed);
    }
    return out;
  }
}

// Wind-driven sand particles around the camera: a light drift near the ground always, a dense
// streaking blizzard inside storms. One Points cloud, positions wrapped in a box around the camera.
export class SandParticles {
  constructor(scene, count = 6000) {
    const g = new THREE.BufferGeometry();
    this.count = count; this.box = 140;
    const p = new Float32Array(count * 3), seed = new Float32Array(count);
    for (let i = 0; i < count; i++) { p[i * 3] = (Math.random() - 0.5) * this.box; p[i * 3 + 1] = (Math.random() - 0.5) * this.box * 0.6; p[i * 3 + 2] = (Math.random() - 0.5) * this.box; seed[i] = Math.random(); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uOrigin: { value: new THREE.Vector3() }, uDrift: { value: new THREE.Vector3() }, uBox: { value: this.box }, uDensity: { value: 0 }, uGround: { value: 0 }, uCol: { value: new THREE.Color(0xd6a46a) }, uScale: { value: 400 } },
      vertexShader: `attribute float seed; uniform vec3 uOrigin, uDrift; uniform float uBox, uDensity, uGround, uScale; varying float vA;
        void main() {
          vec3 b = vec3(uBox, uBox * 0.6, uBox);
          vec3 p = mod(position + uDrift * (0.7 + seed * 0.6) - uOrigin + b * 0.5, b) - b * 0.5 + uOrigin;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float d = -mv.z;
          float low = smoothstep(uGround + 22.0, uGround + 1.0, p.y);
          vA = step(seed, max(uDensity, low * 0.25)) * smoothstep(2.0, 8.0, d) * smoothstep(uBox * 0.5, uBox * 0.2, d);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uScale * (0.35 + seed * 0.6) / d;
        }`,
      fragmentShader: `uniform vec3 uCol; varying float vA; void main() { vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(c)) * vA; if (a < 0.01) discard; gl_FragColor = vec4(uCol, a * 0.55);
        #include <colorspace_fragment>
      }`,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 6;
    scene.add(this.points);
    this.drift = new THREE.Vector3();
  }
  update(dt, camPos, wind, storm, groundY) {
    this.drift.x += wind[0] * dt; this.drift.y += wind[1] * dt * 0.5; this.drift.z += wind[2] * dt;
    const u = this.mat.uniforms;
    u.uOrigin.value.copy(camPos); u.uDrift.value.copy(this.drift); u.uDensity.value = storm; u.uGround.value = groundY;
  }
}

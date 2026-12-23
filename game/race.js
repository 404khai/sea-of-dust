import * as THREE from 'three';
import { COURSE, courseAt } from './world/course.js';

// Gates: carved sandstone rings strung along the course with a glowing wind-ribbon inside. The next
// gate burns gold with a light pillar so it reads through haze; the start/finish gate is banded red.

export class Gates {
  constructor(scene, terrain, { spacing = 520, radius = 46 } = {}) {
    this.radius = radius;
    const n = Math.round(COURSE.length / spacing);
    this.list = [];
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xc99a6a, roughness: 0.9, flatShading: true });
    const startMat = new THREE.MeshStandardMaterial({ color: 0xa8402a, roughness: 0.85, flatShading: true });
    const stone = new THREE.DodecahedronGeometry(1, 0);
    this.group = new THREE.Group(); scene.add(this.group);
    const nG = n * 14;
    const stones = new THREE.InstancedMesh(stone, stoneMat, nG), reds = new THREE.InstancedMesh(stone, startMat, 7);
    stones.castShadow = reds.castShadow = true; let si = 0, ri = 0;
    this.group.add(stones, reds);
    const _m = new THREE.Matrix4(), _o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const s = (i / n) * COURSE.length, c = courseAt(s);
      const g = terrain.heightAt(c.x, c.z);
      const surf = c.alt < 5;
      const y = surf ? g + radius * 0.55 : Math.max(g + c.alt, g + radius + 8);
      const gate = new THREE.Group();
      gate.position.set(c.x, y, c.z);
      gate.rotation.y = Math.atan2(c.tx, c.tz);
      const segs = 14;
      for (let k = 0; k < segs; k++) {
        const a = (k / segs) * Math.PI * 2;
        _o.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
        _o.scale.set(5.5, 5.5, 4.2 + (k % 3)); _o.rotation.set(k, k * 0.7, a);
        _o.updateMatrix(); gate.updateMatrix(); _m.multiplyMatrices(gate.matrix, _o.matrix);
        if (i === 0 && k % 2) reds.setMatrixAt(ri++, _m); else stones.setMatrixAt(si++, _m);
      }
      const ribbon = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.93, 1.1, 8, 64), new THREE.MeshBasicMaterial({ color: 0xffc46a, transparent: true, opacity: 0.9, fog: false }));
      const disc = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.92, 48), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
        uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uCol: { value: new THREE.Color(0xffc070) } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform float uTime, uOn; uniform vec3 uCol; varying vec2 vUv;
          void main(){ vec2 p = vUv - 0.5; float r = length(p) * 2.0, a = atan(p.y, p.x);
            float sw = sin(a * 6.0 + r * 9.0 - uTime * 3.0) * 0.5 + 0.5;
            float v = (smoothstep(1.0, 0.75, r) * 0.25 + sw * 0.25 * smoothstep(1.0, 0.2, r)) * smoothstep(1.0, 0.92, r) + smoothstep(0.96, 1.0, r) * 0.0;
            gl_FragColor = vec4(uCol * v * (0.2 + uOn), 1.0); }`,
      }));
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(4, 10, 900, 12, 1, true).translate(0, 450 - radius, 0), new THREE.MeshBasicMaterial({ color: 0xc07a30, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }));
      beam.visible = false;
      gate.add(ribbon, disc, beam);
      this.group.add(gate);
      void 0;
      this.list.push({ i, s, pos: gate.position.clone(), normal: new THREE.Vector3(c.tx, 0, c.tz), gate, ribbon, disc, beam, surf, start: i === 0 });
    }
    stones.count = si; reds.count = ri; stones.computeBoundingSphere(); reds.computeBoundingSphere();
    this.time = 0;
  }

  highlight(next, t) {
    this.time = t;
    for (const g of this.list) {
      const on = g.i === next;
      g.beam.visible = on && (!this.cam || g.pos.distanceTo(this.cam) > 260);
      g.ribbon.material.color.setHex(on ? 0xffd27a : g.start ? 0xff6a4a : 0x9a7a5a);
      g.ribbon.material.opacity = on ? 0.95 : 0.35;
      g.disc.material.uniforms.uOn.value = on ? 1 : 0.05;
      g.disc.material.uniforms.uTime.value = t;
    }
  }

  // did the segment a->b pass through gate g's disc (with slack for the ship's size)?
  crossed(g, a, b, slack = 2.0) {
    const da = (a.x - g.pos.x) * g.normal.x + (a.z - g.pos.z) * g.normal.z, db = (b.x - g.pos.x) * g.normal.x + (b.z - g.pos.z) * g.normal.z;
    if (!(da < 0 && db >= 0)) return null;
    const t = da / (da - db);
    const px = a.x + (b.x - a.x) * t, py = a.y + (b.y - a.y) * t, pz = a.z + (b.z - a.z) * t;
    const r = Math.hypot(px - g.pos.x, py - g.pos.y, pz - g.pos.z);
    return r < this.radius * slack ? 'hit' : r < this.radius * 5 ? 'miss' : null;
  }
}

// Wind crystals: clusters along the course. Each one adds a boost stack; stacks drain one at a time.
export class Pickups {
  constructor(scene, terrain, gates) {
    const items = [];
    const G = gates.list;
    for (let k = 0; k < G.length; k++) {
      const a = G[k], b = G[(k + 1) % G.length];
      const sMid = (a.s + ((b.s || 0) <= a.s ? b.s + COURSE.length : b.s)) / 2;
      const line = k % 3;
      for (let j = 0; j < 2; j++) {
        const s = sMid + (j - 0.5) * 46, c = courseAt(s);
        const lat = (line === 0 ? 0 : line === 1 ? 16 : -16) + Math.sin(s * 0.01) * 5;
        const x = c.x - c.tz * lat, z = c.z + c.tx * lat;
        const g = terrain.heightAt(x, z);
        const ya = a.pos.y, yb = b.pos.y, f = (j + 0.5) / 5 * 0.2 + 0.4;
        const y = c.alt < 5 ? g + 7 : Math.max(g + 14, ya + (yb - ya) * f);
        items.push({ p: new THREE.Vector3(x, y, z), active: true, t: 0, phase: Math.random() * 6, taken: new Map() });
      }
    }
    this.items = items;
    const geo = new THREE.OctahedronGeometry(1, 0); geo.scale(2.6, 4.6, 2.6);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x7ff6ff, emissive: 0x3fd8e8, emissiveIntensity: 1.6, roughness: 0.2, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.92 }), items.length);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    // halo sprites
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(items.length * 3), 3));
    this.halo = new THREE.Points(hg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: 'void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = 5200.0 / -mv.z; }',
      fragmentShader: 'void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.2); gl_FragColor = vec4(vec3(0.35, 0.95, 1.0) * a * 0.7, 1.0); }',
    }));
    this.halo.frustumCulled = false; scene.add(this.halo);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3();
  }

  update(dt, t) {
    const hp = this.halo.geometry.attributes.position.array;
    this.items.forEach((it, i) => {
      for (const [k, v] of it.taken) { if (v - dt <= 0) it.taken.delete(k); else it.taken.set(k, v - dt); }
      it.active = !it.taken.has('player');
      const sc = it.active ? 1 : 0.0001;
      this._q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t * 1.5 + it.phase);
      const p = it.p.clone(); p.y += Math.sin(t * 2 + it.phase) * 1.2;
      this._m.compose(p, this._q, this._s.set(sc, sc, sc));
      this.mesh.setMatrixAt(i, this._m);
      hp[i * 3] = p.x; hp[i * 3 + 1] = it.active ? p.y : -1e5; hp[i * 3 + 2] = p.z;
    });
    this.mesh.instanceMatrix.needsUpdate = true; this.halo.geometry.attributes.position.needsUpdate = true;
  }

  // each racer has its own respawn timers, so rivals ahead never strip the line bare for the player
  collect(pos, radius, who = 'player') {
    let n = 0;
    for (const it of this.items) if (!it.taken.has(who) && it.p.distanceToSquared(pos) < radius * radius) { it.taken.set(who, 12); n++; }
    return n;
  }
  reset() { for (const it of this.items) it.taken.clear(); }
}

// Boost stacks: +1 per crystal (max 8); after 3.5 s without a pickup one stack drains every 1.6 s.
export class BoostStacks {
  constructor() { this.n = 0; this.hold = 0; this.max = 5; }
  add(k) { this.n = Math.min(this.max, this.n + k); this.hold = 2.4; }
  step(dt) { if (this.n <= 0) return; this.hold -= dt; if (this.hold <= 0) { this.n--; this.hold = this.n > 0 ? 1.6 : 0; } }
  get decay() { return this.n > 0 ? Math.max(0, Math.min(1, this.hold / 2.4)) : 0; }
}

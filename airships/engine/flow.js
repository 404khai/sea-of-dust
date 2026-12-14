import * as THREE from 'three';

// FlowViz: streak particles advected by the same WindField the sails feel, bent around hull
// ellipsoids and turned along sail surfaces, drawn as fading trails coloured by speed.

export class FlowViz {
  constructor(scene, { count = 1500, trail = 9, stride = 3, box = [110, 46, 110], center = [0, 4, 0] } = {}) {
    this.count = count; this.trail = trail; this.stride = stride; this.frame = 0; this.box = box; this.center = center;
    this.p = new Float32Array(count * 3);
    this.hist = new Float32Array(count * trail * 3);
    this.age = new Float32Array(count);
    this.speed = new Float32Array(count);
    const segs = count * (trail - 1);
    this.geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(segs * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(new Float32Array(segs * 2 * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.posAttr);
    this.geo.setAttribute('color', this.colAttr);
    this.mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, opacity: 1 });
    this.lines = new THREE.LineSegments(this.geo, this.mat);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 5;
    scene.add(this.lines);
    this._seed = 1234567;
    for (let i = 0; i < count; i++) this.spawn(i, null, true);
    this.visible = true;
  }

  rand() { this._seed = (Math.imul(this._seed, 1664525) + 1013904223) >>> 0; return this._seed / 4294967296; }

  spawn(i, dirTo, anywhere) {
    const [bx, by, bz] = this.box, c = this.center;
    let x = c[0] + (this.rand() - 0.5) * bx, y = c[1] + (this.rand() - 0.5) * by, z = c[2] + (this.rand() - 0.5) * bz;
    if (!anywhere && dirTo) {
      // re-enter on the upwind faces so the field stays evenly seeded
      const t = this.rand();
      if (Math.abs(dirTo[0]) * t > Math.abs(dirTo[2]) * (1 - t)) x = c[0] - Math.sign(dirTo[0]) * bx * 0.5;
      else z = c[2] - Math.sign(dirTo[2] || 1) * bz * 0.5;
    }
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z;
    for (let k = 0; k < this.trail; k++) this.hist.set([x, y, z], (i * this.trail + k) * 3);
    this.age[i] = anywhere ? this.rand() * 4 : 0;
  }

  // obstacles: [{center: Vector3 world, radii: Vector3, quat}] ; sails: [{c: [x,y,z], n: [x,y,z], r}]
  step(dt, wind, obstacles, sails) {
    const out = [0, 0, 0];
    const [bx, by, bz] = this.box, c = this.center;
    const dirTo = wind.dirTo;
    const lp = new THREE.Vector3();
    this.frame++;
    const shift = this.frame % this.stride === 0;
    for (let i = 0; i < this.count; i++) {
      const o = i * 3;
      let x = this.p[o], y = this.p[o + 1], z = this.p[o + 2];
      wind.sample(x, y, z, out);
      let vx = out[0], vy = out[1], vz = out[2];
      for (const ob of obstacles) {
        lp.set(x - ob.center.x, y - ob.center.y, z - ob.center.z).applyQuaternion(ob.inv);
        const ex = lp.x / ob.radii.x, ey = lp.y / ob.radii.y, ez = lp.z / ob.radii.z;
        const r = Math.sqrt(ex * ex + ey * ey + ez * ez);
        if (r < 1.7) {
          // gradient of the ellipsoid field, back in world
          const g = new THREE.Vector3(ex / ob.radii.x, ey / ob.radii.y, ez / ob.radii.z).normalize().applyQuaternion(ob.quat);
          const vn = vx * g.x + vy * g.y + vz * g.z;
          const f = Math.min(1, (1.7 - r) / 0.7);
          if (vn < 0) { vx -= g.x * vn * f; vy -= g.y * vn * f; vz -= g.z * vn * f; }
          if (r < 1) { x += g.x * (1 - r) * 0.5; y += g.y * (1 - r) * 0.5; z += g.z * (1 - r) * 0.5; }
          const sp = 1 + 0.35 * f; vx *= sp; vy *= sp; vz *= sp;
        }
      }
      for (const s of sails) {
        const dx = x - s.c[0], dy = y - s.c[1], dz = z - s.c[2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < s.r * s.r) {
          const f = 1 - Math.sqrt(d2) / s.r;
          const vn = vx * s.n[0] + vy * s.n[1] + vz * s.n[2];
          const k = f * 0.8;
          vx -= s.n[0] * vn * k; vy -= s.n[1] * vn * k; vz -= s.n[2] * vn * k;
          const side = dx * s.n[0] + dy * s.n[1] + dz * s.n[2];
          if (side * vn > 0) { vx *= 1 - 0.45 * f; vy *= 1 - 0.45 * f; vz *= 1 - 0.45 * f; } // lee-side wake
        }
      }
      x += vx * dt; y += vy * dt; z += vz * dt;
      this.p[o] = x; this.p[o + 1] = y; this.p[o + 2] = z;
      this.speed[i] = Math.sqrt(vx * vx + vy * vy + vz * vz);
      this.age[i] += dt;
      const h = i * this.trail * 3;
      if (shift) this.hist.copyWithin(h + 3, h, h + (this.trail - 1) * 3);
      this.hist[h] = x; this.hist[h + 1] = y; this.hist[h + 2] = z;
      if (Math.abs(x - c[0]) > bx * 0.5 || Math.abs(y - c[1]) > by * 0.5 || Math.abs(z - c[2]) > bz * 0.5 || this.age[i] > 9) this.spawn(i, dirTo, this.speed[i] < 0.5);
    }
  }

  // At high wind the trails get long and the field reads as rain, so draw fewer, fainter streaks:
  // visible count ~ 10/speed (30%..100%) and alpha ~ 14/speed (45%..100%).
  sync(refSpeed) {
    const P = this.posAttr.array, C = this.colAttr.array;
    const T = this.trail;
    const sp = Math.max(refSpeed, 1);
    const shown = Math.round(this.count * Math.min(1, Math.max(0.3, 10 / sp)));
    const fade = Math.min(1, Math.max(0.45, 14 / sp));
    this.geo.setDrawRange(0, shown * (T - 1) * 2);
    let k = 0;
    for (let i = 0; i < shown; i++) {
      const s = Math.min(1, this.speed[i] / Math.max(refSpeed * 1.6, 4));
      const life = Math.min(1, this.age[i] * 2) * Math.min(1, this.speed[i] / 0.8) * fade;
      const r = 1.0 - 0.6 * s, g = 0.95 - 0.05 * s, b = 0.85 + 0.15 * s;
      for (let t = 0; t < T - 1; t++) {
        const a = (i * T + t) * 3, bb = (i * T + t + 1) * 3;
        P.set(this.hist.subarray(a, a + 3), k * 3);
        P.set(this.hist.subarray(bb, bb + 3), k * 3 + 3);
        const al0 = (1 - t / (T - 1)) * 0.6 * life, al1 = (1 - (t + 1) / (T - 1)) * 0.6 * life;
        C.set([r, g, b, al0], k * 4); C.set([r, g, b, al1], k * 4 + 4);
        k += 2;
      }
    }
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
  }

  setVisible(v) { this.visible = v; this.lines.visible = v; }
  dispose() { this.geo.dispose(); this.mat.dispose(); this.lines.parent?.remove(this.lines); }
}

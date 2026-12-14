import * as THREE from 'three';
import { ShipKit } from './kit.js';
import { HullBody } from './hullbody.js';
import { BAKES } from './bakes.js';

// Ship: builds a ship definition into a scene and runs the coupled wind -> cloth -> hull loop.
// Frame order (do not reorder): sample apparent wind -> aero forces -> hull integrates ->
// cloth integrates under those forces in the new hull frame -> meshes, spars, ropes sync.

export class Ship {
  constructor(def, scene, opts = {}) {
    this.def = def;
    this.root = new THREE.Group();
    this.root.name = def.id;
    this.root.position.set(0, def.altitude ?? 0, 0);
    scene.add(this.root);
    this.kit = new ShipKit(this.root, { def, baked: BAKES.get(def.id) });
    const t0 = performance.now();
    def.build(this.kit, THREE);
    const t1 = performance.now();
    this.kit.settle();
    this.buildMs = { build: Math.round(t1 - t0), settle: Math.round(performance.now() - t1) };
    this.com = def.com ?? [0, 0, 0];
    this.body = new HullBody(this.root, { com: this.com });
    const sails = this.kit.membranes.filter((m) => m.kind !== 'pennant');
    const area = sails.reduce((s, m) => s + m.area, 0);
    const ceY = sails.reduce((s, m) => s + m.area * this._centroidY(m), 0) / Math.max(area, 1e-3);
    this.sailArea = area;
    this.body.calibrate({ refArea: area, ceHeight: Math.abs(ceY - this.com[1]), length: def.length ?? 30, ...(def.calibration || {}) });
    this.windShading = opts.windShading ?? true;
    this.substeps = opts.substeps ?? 4;
    this.halfRate = opts.halfRate ?? def.halfRate ?? false; // heavy membrane sets: solve on alternate ticks, 2x dt
    this._tick = 0;
    this.iterations = opts.iterations ?? 4;
    this.time = 0;
    this._inv = new THREE.Quaternion();
    this._w = new THREE.Vector3();
    this._hv = new THREE.Vector3();
    this._out = [0, 0, 0];
    this.telemetry = {};
    this.body.apply();
    for (const m of this.kit.membranes) m.syncMesh();
    this.kit.updateDynamic();
  }

  // Sail-to-sail wind shading: every sail casts a wake downwind (along the apparent wind at the
  // CoM) that slows the air reaching particles of other membranes behind it. The wake is a
  // widening Gaussian tube of radius ~ sqrt(area) whose strength scales with how face-on the
  // source sail is to the wind; total slowdown is capped at 75%.
  _shade(w) {
    const V = Math.hypot(w[0], w[1], w[2]);
    const mems = this.kit.membranes;
    if (V < 0.5) { for (const m of mems) m.shade.fill(1); this.telemetry.shadeMax = 0; return; }
    const ux = w[0] / V, uy = w[1] / V, uz = w[2] / V;
    const src = mems.filter((m) => m.kind !== 'pennant').map((m) => {
      const t = m.telemetry;
      return { m, c: t.centroid, r: Math.sqrt(m.area) * 0.55, b: 0.1 + 0.55 * Math.abs(t.normal[0] * ux + t.normal[1] * uy + t.normal[2] * uz) };
    });
    let shadeMax = 0;
    for (const m of mems) {
      const P = m.pos, A = m.air, S = m.shade;
      for (let n = 0; n < m.N; n++) {
        const px = P[n * 3], py = P[n * 3 + 1], pz = P[n * 3 + 2];
        let f = 0;
        for (const s of src) {
          if (s.m === m) continue;
          const dx = px - s.c[0], dy = py - s.c[1], dz = pz - s.c[2];
          const along = dx * ux + dy * uy + dz * uz;
          if (along < 0.5) continue;
          const lat2 = dx * dx + dy * dy + dz * dz - along * along;
          const R = s.r * (1 + 0.25 * along / s.r);
          f += s.b * Math.exp(-lat2 / (R * R)) * Math.exp(-along / (4 * s.r));
        }
        const k = 1 - Math.min(0.75, f);
        S[n] = k;
        if (1 - k > shadeMax) shadeMax = 1 - k;
        A[n * 3] *= k; A[n * 3 + 1] *= k; A[n * 3 + 2] *= k;
      }
    }
    this.telemetry.shadeMax = shadeMax;
  }

  _centroidY(m) { let y = 0; for (let n = 0; n < m.N; n++) y += m.rest[n * 3 + 1]; return y / m.N; }

  step(dt, wind) {
    this.time += dt;
    const root = this.root, body = this.body;
    const inv = this._inv.copy(body.quaternion()).invert();
    const mw = root.matrixWorld;
    const w = this._w, hv = this._hv, out = this._out;
    const windAt = (p, res) => {
      w.set(p[0], p[1], p[2]).applyMatrix4(mw);
      wind.sample(w.x, w.y, w.z, out);
      body.pointVelocity(p, hv);
      w.set(out[0] - hv.x, out[1] - hv.y, out[2] - hv.z).applyQuaternion(inv);
      res[0] = w.x; res[1] = w.y; res[2] = w.z;
      return res;
    };
    const F = [0, 0, 0], T = [0, 0, 0];
    let lift = 0, drag = 0, billow = 0, nan = 0;
    for (const m of this.kit.membranes) m.sampleAir(windAt);
    const cw = [0, 0, 0];
    windAt(this.com, cw);
    if (this.windShading) this._shade(cw);
    for (const m of this.kit.membranes) {
      const t = m.computeAero(dt, this.time, this.com);
      for (let c = 0; c < 3; c++) { F[c] += t.force[c]; T[c] += t.torque[c]; }
      if (m.kind !== 'pennant') { lift += t.lift; drag += t.drag; billow = Math.max(billow, t.billow || 0); }
    }
    body.step(dt, F, T);
    const g = new THREE.Vector3(0, -9.81, 0).applyQuaternion(this._inv.copy(body.quaternion()).invert());
    const gl = [g.x, g.y, g.z];
    this._tick++;
    const solve = !this.halfRate || this._tick % 2 === 0;
    if (solve) for (const m of this.kit.membranes) { nan += m.step(this.halfRate ? dt * 2 : dt, this.substeps, this.iterations, gl); }
    const tel = this.telemetry;
    tel.liftN = lift; tel.dragN = drag; tel.netForceN = Math.hypot(F[0], F[1], F[2]);
    tel.billowM = billow; tel.clothNaN = (tel.clothNaN || 0) + nan;
    Object.assign(tel, body.telemetry);
    const c = [0, 0, 0];
    windAt(this.com, c);
    tel.apparentWind = Math.hypot(c[0], c[1], c[2]);
  }

  sync() {
    for (const m of this.kit.membranes) m.syncMesh();
    this.kit.updateDynamic();
    this.telemetry.ropeTension = this.kit.maxRopeTension;
  }

  reset() {
    this.body.reset();
    for (const m of this.kit.membranes) m.reset();
    this.telemetry.clothNaN = 0;
    this.sync();
  }

  dispose() {
    this.root.parent?.remove(this.root);
    for (const m of this.kit.membranes) m.dispose();
    this.kit.dispose();
  }
}

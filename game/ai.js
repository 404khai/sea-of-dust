import * as THREE from 'three';
import { COURSE, courseAt, CONTROL } from './world/course.js';
import { BoostStacks } from './race.js';

// AI rivals fly the other six ships. They are path followers with a speed/energy model rather than
// full rigid bodies (six cloth-and-membrane bodies at once would not fit a laptop frame budget):
// each holds a lane offset, accelerates on the sand, takes off on the takeoff leg (deploying its
// own articulated wing rig), terrain-follows at the course altitude, banks into curvature, gets
// shoved and slowed by sandstorms and collects the same wind crystals for boost stacks. The two
// nearest rivals also run their cloth membranes in the apparent wind, so their sails and wings move.

const TAKEOFF_S = (() => { let s = 0; for (const p of COURSE.pts) if (CONTROL[p.seg][3] === 'takeoff') { s = p.s; break; } return s; })();

export class Rival {
  constructor({ ship, rig, craftStats, terrain, storms, wind, skill = 1, lane = 0, color = '#fff', name, lod = null }) {
    Object.assign(this, { ship, rig, terrain, storms, wind, skill, lane, color, name, lod });
    this.stats = craftStats.stats; this.M = craftStats.M;
    this.vCruise = craftStats.vCruise; this.vTakeoff = craftStats.vTakeoff;
    this.s = 0; this.lap = 0; this.speed = 0; this.mode = 'surf'; this.y = 0; this.vy = 0;
    this.bank = 0; this.pitch = 0; this.laneT = lane; this.boost = new BoostStacks();
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.quat = new THREE.Quaternion();
    this.finished = false; this.finishTime = 0; this.storm = 0;
    this._prev = new THREE.Vector3(); this._wobble = Math.random() * 10; this.t = 0;
    this.takeoffAt = TAKEOFF_S - 260 + Math.random() * 200;
  }

  place(s, lane) { this.s = s; this.lane = this.laneT = lane; this.speed = 0; this.mode = 'surf'; this.lap = 0; this.finished = false; this.rig && (this.rig.target = 0); this._pose(0, true); this.boost.n = 0; }

  get total() { return this.lap * COURSE.length + this.s; }

  step(dt, { started, rubber = 0, cloth = false }) {
    this.t += dt;
    const st = this.stats;
    this.boost.step(dt);
    const storm = this.storm = this.storms.intensity(this.pos.x, this.pos.y, this.pos.z);
    let target;
    if (!started) target = 0;
    else if (this.mode === 'surf') target = this.vTakeoff * 1.35 * (0.95 + 0.05 * this.skill);
    else target = this.vCruise * (0.78 + 0.12 * this.skill) * (1 + 0.045 * this.boost.n) * (1 - 0.3 * storm) * (1 + rubber);
    const acc = this.mode === 'surf' ? 4.5 + 2 * st.speed : 3 + 2 * st.lift;
    this.speed += Math.max(-8, Math.min(acc, (target - this.speed) * 0.8)) * dt;
    if (started && this.mode === 'surf' && this.s > this.takeoffAt && this.s < COURSE.length * 0.5 && this.speed > this.vTakeoff * 0.9) { this.mode = 'flight'; this.rig && (this.rig.target = 1); }
    const ds = this.speed * dt;
    this.s += ds;
    if (this.s >= COURSE.length) { this.s -= COURSE.length; this.lap++; }
    // lane wander, pulled toward pickups lines occasionally
    if (Math.random() < dt * 0.15) this.laneT = (Math.random() - 0.5) * 50;
    this.lane += (this.laneT - this.lane) * Math.min(1, dt * 0.4);
    this._pose(dt, false, storm);
    if (this.rig) { this.rig.setControl({ roll: -this.bank * 0.8, pitch: 0, flap: this.mode === 'flight' && (this.speed < target * 0.97 || this.vy > 3) ? 0.8 : 0 }); this.rig.update(dt); }
    if (cloth) this._cloth(dt); else if (this.rig && Math.abs(this.rig.deploy - (this._lastDeploy ?? -1)) > 0.02) { for (const m of this.ship.kit.membranes) { m.pos.set(m.rest); m.prev.set(m.rest); } this.ship.sync(); this._lastDeploy = this.rig.deploy; }
  }

  _pose(dt, snap, storm = 0) {
    const c = courseAt(this.s), c2 = courseAt(this.s + 60);
    const x = c.x - c.tz * this.lane, z = c.z + c.tx * this.lane;
    const g = this.terrain.heightAt(x, z);
    let ty;
    if (this.mode === 'surf') ty = g - this.M.keel + 0.4;
    else {
      // terrain-follow: clear the highest ground over the next ~350 m
      let gmax = g;
      for (let k = 60; k <= 360; k += 60) { const a = courseAt(this.s + k); gmax = Math.max(gmax, this.terrain.heightAt(a.x - a.tz * this.lane, a.z + a.tx * this.lane) - (k > 200 ? 20 : 0)); }
      ty = Math.max(g + Math.max(25, c.alt), gmax + 18) - this.M.keel;
    }
    if (snap) { this.y = ty; this.vy = 0; }
    else if (this.mode === 'surf') { this.vy = (ty - this.y) / Math.max(dt, 1e-3); this.y = ty; }
    else { const a = Math.max(-12, Math.min(12, (ty - this.y) * 1.2 - this.vy * 1.6)); this.vy += a * dt; this.y += this.vy * dt; this.y = Math.max(this.y, g - this.M.keel + 2); }
    this._prev.copy(this.pos);
    const w = this._wobble + this.t;
    const sx = storm * 14 * Math.sin(w * 0.9), sy = storm * 8 * Math.sin(w * 1.3 + 1);
    this.pos.set(x - c.tz * sx, this.y + sy, z + c.tx * sx);
    if (!snap && dt > 0) this.vel.subVectors(this.pos, this._prev).divideScalar(dt);
    const heading = Math.atan2(c2.x - c.x, c2.z - c.z);
    // curvature -> bank
    const c3 = courseAt(this.s + 120), h2 = Math.atan2(c3.x - c2.x, c3.z - c2.z);
    let dh = h2 - heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    const yawRate = dh / Math.max(1, 60 / Math.max(this.speed, 1));
    const bankT = this.mode === 'surf' ? Math.max(-0.25, Math.min(0.25, -yawRate * this.speed / 9.81 * 0.4)) : Math.max(-0.9, Math.min(0.9, -Math.atan(yawRate * this.speed / 9.81)));
    this.bank += (bankT + storm * 0.3 * Math.sin(w * 2.1) - this.bank) * Math.min(1, dt * 2.5 || 1);
    const pitchT = this.mode === 'surf' ? -Math.atan2(this.terrain.heightAt(c2.x, c2.z) - g, 60) * 0.8 : -Math.atan2(this.vy, Math.max(this.speed, 10)) * 0.8;
    this.pitch += (pitchT - this.pitch) * Math.min(1, dt * 3 || 1);
    this.quat.setFromEuler(new THREE.Euler(this.pitch, heading, this.bank, 'YXZ'));
    const r = this.ship.root; r.position.copy(this.pos); r.quaternion.copy(this.quat); r.updateMatrixWorld(true);
  }

  _cloth(dt) {
    const out = [0, 0, 0];
    this.wind.sample(this.pos.x, this.pos.y, this.pos.z, out);
    const inv = this.quat.clone().invert();
    const a = new THREE.Vector3(out[0] - this.vel.x, out[1] - this.vel.y, out[2] - this.vel.z).applyQuaternion(inv);
    const windAt = (p, res) => { res[0] = a.x; res[1] = a.y; res[2] = a.z; return res; };
    const g = new THREE.Vector3(0, -9.81, 0).applyQuaternion(inv);
    for (const m of this.ship.kit.membranes) { m.sampleAir(windAt); m.computeAero(dt, this.t, this.ship.com); m.step(dt, 2, 2, [g.x, g.y, g.z]); }
    this.ship.sync();
  }
}

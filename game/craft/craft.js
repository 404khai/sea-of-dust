import * as THREE from 'three';

// Player craft: a free rigid body wrapped around an engine Ship.
// Surf mode: hull contact springs on the heightfield (bow, mid, stern, port, starboard), low
// longitudinal sand friction, high lateral friction (so yawing carves the velocity round), sails
// pulling in the wind, and W pumps the rig like a kite surfer. Flight mode: the same loop the wind
// tunnel runs (apparent wind per cloth particle -> Membrane.computeAero -> body force/torque ->
// cloth integrates in the new frame), so lift, drag and stall come from the actual wing and sail
// membranes; flapping adds stroke thrust; the pilot commands body rates that the attitude loop tracks.

const G = 9.81, RHO = 1.12;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _n = new THREE.Vector3(), _f = new THREE.Vector3(), _t = new THREE.Vector3(), _r = new THREE.Vector3(), _p = new THREE.Vector3();
const FWD = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0);

// Hull metrics and the stats the menu shows. Mass comes from the hull's flow-obstacle ellipsoids
// (the kit records one per hull loft) at an airship-structure density; sail area from the membranes.
export function shipMetrics(ship, rig) {
  const box = new THREE.Box3(), tmp = new THREE.Box3();
  ship.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(ship.root.matrixWorld).invert();
  ship.root.traverse((o) => {
    if (!o.isMesh || o.userData.membrane || o.isInstancedMesh || o.userData.rig) return;
    o.geometry.computeBoundingBox();
    tmp.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    box.union(tmp);
  });
  const size = box.getSize(new THREE.Vector3());
  // hull displacement and frontal area come from the lofted hulls the kit records, not from the whole
  // bounding box: a wing-heavy ship's bbox is mostly canvas, which would read as an enormous airframe.
  let vol = 0, frontal = 0;
  for (const o of ship.kit.obstacles) {
    vol += (4 / 3) * Math.PI * o.radii.x * o.radii.y * o.radii.z;
    frontal += Math.PI * o.radii.x * o.radii.y;
  }
  if (vol < 1) vol = size.x * size.y * size.z * 0.25;
  if (frontal < 1) frontal = size.x * size.y * 0.12;
  const L = ship.def.length ?? size.z;
  const mass = Math.max(18000, Math.min(160000, vol * 38 + L * 900));
  const sails = ship.kit.membranes.filter((m) => m.kind !== 'pennant');
  const wingSet = new Set(rig?.wingMembranes || []);
  const sailArea = sails.filter((m) => !wingSet.has(m)).reduce((s, m) => s + m.area, 0);
  const wingArea = rig ? (rig.fullArea ?? rig.wingArea) : 0;
  // hull bottom: lowest hull point near the centreline (fins below are ignored for surfing)
  let keel = box.min.y;
  const pos = new THREE.Vector3();
  let lowest = Infinity;
  ship.root.traverse((o) => {
    if (!o.isMesh || o.userData.membrane || o.isInstancedMesh || o.userData.rig) return;
    const p = o.geometry.attributes.position; if (!p) return;
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const step = Math.max(1, Math.floor(p.count / 400));
    for (let i = 0; i < p.count; i += step) { pos.fromBufferAttribute(p, i).applyMatrix4(m); if (Math.abs(pos.x) < size.x * 0.18 + 1 && Math.abs(pos.z) < L * 0.4 && pos.y < lowest) lowest = pos.y; }
  });
  if (lowest < Infinity) keel = lowest;
  return { frontal, box, size, L, mass, sailArea, wingArea, keel, halfW: Math.max(3, size.x * 0.5), radius: Math.max(size.z, size.x) * 0.42 };
}

// 0..1 stats from physics quantities, normalised over the roster's plausible range
export function deriveStats(M) {
  const c = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)));
  const area = M.sailArea + M.wingArea, t = M.mass / 1000;
  // drag scales with the airframe's frontal area, so a needle-slim hull sheds speed far less than a
  // broad one; the bonus only starts below the slimmest of the older hulls (17 m²)
  const slim = 1 + 0.9 * Math.max(0, (17 - M.frontal) / 15);
  return {
    area, massT: t,
    speed: c(Math.sqrt(area / t) * slim, 2.2, 6.5),  // sail per tonne, less drag -> pace
    lift: c(M.wingArea / t, 3, 22),                // wing per tonne -> low stall speed, strong climb
    handling: c(1 / Math.sqrt(M.L), 1 / Math.sqrt(70), 1 / Math.sqrt(20)),
    grip: c(t / M.L, 0.6, 2.2),                    // heavy-per-length hulls bite the sand
  };
}

export class Craft {
  constructor({ ship, rig, terrain, wind, onEvent = () => {} }) {
    this.ship = ship; this.rig = rig; this.terrain = terrain; this.wind = wind; this.onEvent = onEvent;
    this.M = shipMetrics(ship, rig);
    this.stats = deriveStats(this.M);
    const S = this.stats, M = this.M;
    this.mass = M.mass;
    this.inertia = new THREE.Vector3(M.mass * (M.L * M.L) / 16, M.mass * (M.L * M.L) / 14, M.mass * (M.L * M.L) / 20);
    // playable envelope: cruise speed and control authority come from the stats
    this.vCruise = 64 + 20 * S.speed;
    this.vTakeoff = this.vCruise * (0.52 + 0.07 * (1 - S.lift));
    this.vSurfMax = this.vTakeoff * 1.55;
    this.rollRate = 1.2 + 0.75 * S.handling;
    this.pitchRate = 0.95 + 0.5 * S.handling + 0.3 * (1 - S.lift);
    this.tau = 0.3 + 0.2 * (1 - S.handling);
    this.aoaTrim = 0.11;
    // aero gain so the membranes' real lift carries this mass at cruise and trim AoA
    const CLt = 1.25 * Math.sin(2 * this.aoaTrim);
    const wingSet = new Set(rig?.wingMembranes || []);
    let liftArea = M.wingArea;
    for (const mb of ship.kit.membranes) if (mb.kind !== 'pennant' && !wingSet.has(mb)) liftArea += mb.area * Math.abs(mb.telemetry.normal[1]);
    this.liftArea = Math.max(40, liftArea);
    this.aeroGain = Math.min(3, (M.mass * G) / (0.5 * RHO * this.vCruise ** 2 * this.liftArea * CLt * 0.85));
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.quat = new THREE.Quaternion(); this.omega = new THREE.Vector3();
    this.acc = new THREE.Vector3();
    this.mode = 'surf'; this.airTime = 0; this.contact = 0; this.contactPts = [];
    this.input = { steer: 0, pitch: 0, pump: 0, brake: 0, flap: 0, roll: 0, jump: 0, drop: 0 };
    this.boostStacks = 0; this.boostLevel = 0; this.storm = 0; this.gateBurst = 0;
    this.tornado = 0; this.gustAcc = new THREE.Vector3();
    this.tel = { lift: 0, drag: 0, aoa: 0, stall: 0, speed: 0, agl: 0, sailLoad: 0, slip: 0 };
    this.time = 0; this._prevStroke = 0;
    const L = M.L, k = M.keel;
    this.hullPts = [[0, k, L * 0.38], [0, k + 0.4, L * 0.46], [0, k, 0], [0, k, -L * 0.38], [M.halfW * 0.6, k + 0.5, 0], [-M.halfW * 0.6, k + 0.5, 0]].map((a) => new THREE.Vector3(...a));
    this._windAt = this._windAt.bind(this);
    this._mw = new THREE.Matrix4(); this._out = [0, 0, 0]; this._hv = new THREE.Vector3();
  }

  place(x, z, heading) {
    const y = this.terrain.heightAt(x, z) - this.M.keel + 0.3;
    this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.omega.set(0, 0, 0);
    this.quat.setFromAxisAngle(UP, heading);
    this.mode = 'surf'; this.airTime = 0;
    if (this.rig) { this.rig.target = 0; }
    this.apply();
    for (const m of this.ship.kit.membranes) m.reset();
  }

  get heading() { _v.set(0, 0, 1).applyQuaternion(this.quat); return Math.atan2(_v.x, _v.z); }
  get speed() { return this.vel.length(); }

  apply() {
    const r = this.ship.root;
    r.position.copy(this.pos); r.quaternion.copy(this.quat); r.updateMatrixWorld(true);
  }

  takeoff() { if (this.mode === 'surf' && this.speed > this.vTakeoff * 0.85) { this.mode = 'launch'; this.rig && (this.rig.target = 1); this.onEvent('takeoff'); return true; } return false; }
  fold() { if (this.mode !== 'surf') { this.mode = 'surf'; this.rig && (this.rig.target = 0); this.onEvent('fold'); } }

  // apparent wind at a ship-local point, in the local frame (wind minus hull point velocity)
  _windAt(p, res) {
    _p.set(p[0], p[1], p[2]).applyMatrix4(this._mw);
    this.wind.sample(_p.x, _p.y, _p.z, this._out);
    _r.set(p[0], p[1], p[2]).applyQuaternion(this.quat);
    this._hv.copy(this.omegaW).cross(_r).add(this.vel);
    _v.set(this._out[0] - this._hv.x, this._out[1] - this._hv.y, this._out[2] - this._hv.z).applyQuaternion(this._qinv);
    res[0] = _v.x; res[1] = _v.y; res[2] = _v.z;
    return res;
  }

  step(dt, { cloth = true } = {}) {
    this.time += dt;
    this._hopCd = (this._hopCd || 0) - dt;
    const I = this.input, M = this.M, m = this.mass, ship = this.ship, rig = this.rig;
    const surfing = this.mode === 'surf';
    this._qinv = _qi.copy(this.quat).invert().clone();
    this.omegaW = this.omega.clone().applyQuaternion(this.quat);
    this._mw.copy(ship.root.matrixWorld);
    const fwd = _f.copy(FWD).applyQuaternion(this.quat), up = UP.clone().applyQuaternion(this.quat), right = RIGHT.clone().applyQuaternion(this.quat);
    const F = new THREE.Vector3(0, -G * m, 0), T = new THREE.Vector3(); // T in body frame

    // --- rig kinematics, then aero from every membrane (real cloth, real apparent wind)
    if (rig) { rig.setControl({ roll: this.mode === 'flight' ? I.steer : 0, pitch: this.mode === 'flight' ? I.pitch : 0, flap: this.mode !== 'surf' ? I.flap : 0 }); rig.update(dt); }
    const mems = ship.kit.membranes;
    let lift = 0, drag = 0;
    const Fa = new THREE.Vector3(), Ta = new THREE.Vector3();
    for (const mb of mems) mb.sampleAir(this._windAt);
    for (const mb of mems) {
      const t = mb.computeAero(dt, this.time, ship.com);
      Fa.x += t.force[0]; Fa.y += t.force[1]; Fa.z += t.force[2];
      Ta.x += t.torque[0]; Ta.y += t.torque[1]; Ta.z += t.torque[2];
      if (mb.kind !== 'pennant') { lift += t.lift; drag += t.drag; }
    }
    const deploy = rig ? rig.deploy : 1;
    const gain = this.mode === 'surf' ? Math.min(this.aeroGain, 1.2) * 0.4 : this.aeroGain;
    // lift (across the apparent wind) carries the calibrated gain; drag along it only a third of it,
    // so the scaled-up cloth keeps a glider-like lift/drag ratio instead of the raw luffing-canvas one
    Fa.applyQuaternion(this.quat);
    { const o = [0, 0, 0]; this.wind.sample(this.pos.x, this.pos.y, this.pos.z, o);
      const u = new THREE.Vector3(o[0], o[1], o[2]).sub(this.vel); const ul = u.length();
      if (ul > 1) { u.divideScalar(ul); const fd = Fa.dot(u); const Fd = u.multiplyScalar(fd); Fa.sub(Fd).multiplyScalar(gain).addScaledVector(Fd, gain * (this.mode === 'surf' ? 1 : 0.3)); } else Fa.multiplyScalar(gain); }
    // cloth aero is noisy (flutter, storm gusts): cap the net load the hull feels at 2.6 g
    const cap = m * G * 2.6; if (Fa.length() > cap) Fa.setLength(cap);
    F.add(Fa);
    Ta.multiplyScalar(gain * 0.03); { const tc = m * G * M.L * 0.04; if (Ta.length() > tc) Ta.setLength(tc); } T.add(Ta);
    this.tel.lift = lift * gain; this.tel.drag = drag * gain;
    this.tel.sailLoad = Math.min(1, (lift + drag) * gain / (m * G * 0.6));

    // --- body (hull) drag
    const sp = this.vel.length();
    _v.copy(this.vel).applyQuaternion(this._qinv);
    const hullCd = 0.5 * RHO * M.frontal * 0.24;
    F.addScaledVector(this.vel, -hullCd * sp);
    const aoa = Math.atan2(-_v.y, Math.max(1, _v.z));
    const slip = Math.atan2(_v.x, Math.max(1, Math.abs(_v.z)));
    this.tel.aoa = aoa; this.tel.slip = slip; this.tel.speed = sp;

    // --- side force in the air: the horizontal flight path follows the nose's heading instead of skidding
    if (this.mode === 'flight') {
      const hr = _t.set(-fwd.z, 0, fwd.x); const hl = hr.length();
      if (hl > 0.2) { hr.divideScalar(hl); F.addScaledVector(hr, -this.vel.dot(hr) * m * 2.4 * deploy); }
    }

    // --- elevator authority: holding the nose up actually gains height, holding it down loses it
    if (this.mode !== 'surf' && I.pitch) F.addScaledVector(up, -I.pitch * m * (2.6 + 1.2 * this.stats.lift) * deploy);

    // --- a tornado's grip: a shove in world metres/s^2, and the controls go soft
    if (this.tornado > 0) F.addScaledVector(this.gustAcc, m);

    // --- thrust: wing pumping, boost stacks, sand pumping
    const strokeV = rig ? rig.strokeVel : 0;
    if (this.mode !== 'surf' && I.flap > 0) {
      // pumping: thrust peaks on each downstroke, never fully drops between strokes
      const down = Math.max(0, strokeV);
      const flapA = (17 + 5.5 * this.stats.lift) * (0.6 + 0.4 * Math.min(1.4, down / 6)) * deploy * Math.max(0, 1 - sp / (this.vCruise * 2));
      F.addScaledVector(fwd, m * flapA);
      // a steady beat underneath the stroke pulses, so flapping reliably gains height
      F.addScaledVector(up, m * (flapA * 0.7 + (5.4 + 2.4 * this.stats.lift) * deploy));
    }
    if (this.boostStacks > 0) F.addScaledVector(fwd, m * (0.7 + 0.3 * this.boostStacks) * (this.mode === 'surf' ? 0.85 : 1));
    // clearing a gate throws the ship forward: a real burst, decaying over half a second
    if (this.gateBurst > 0) { F.addScaledVector(fwd, m * 3.4 * this.gateBurst * this.gateBurst); this.gateBurst = Math.max(0, this.gateBurst - dt * 1.8); }
    this.boostLevel = Math.min(1, this.boostStacks / 6);

    // --- ground contact on the heightfield
    this.contact = 0; this.contactPts.length = 0;
    let pen = 0, impact = 0, steep = 0;
    const kS = (m * G) / (this.hullPts.length * 0.55), cS = 2 * Math.sqrt(kS * m / this.hullPts.length) * 0.55;
    const n = new THREE.Vector3();
    for (const hp of this.hullPts) {
      _p.copy(hp).applyQuaternion(this.quat).add(this.pos);
      const gh = this.terrain.heightAt(_p.x, _p.z), d = gh - _p.y;
      if (d <= 0) continue;
      this.contact++;
      this.terrain.normalAt(_p.x, _p.z, n);
      _r.copy(_p).sub(this.pos);
      const pv = _w.copy(this.omegaW).cross(_r).add(this.vel);
      const vn = pv.dot(n);
      if (-vn > impact) impact = -vn;
      const fn = Math.max(0, kS * Math.min(d, 6) - cS * vn) + (d > 2.5 ? (d - 2.5) * kS * 4 : 0);
      const fv = n.clone().multiplyScalar(fn);
      F.add(fv);
      T.add(_r.clone().cross(fv).applyQuaternion(this._qinv));
      pen = Math.max(pen, d);
      steep += n.y < 0.65 ? 1 : 0;
      this.contactPts.push(_p.clone());
    }
    const grounded = this.contact > 0;
    this.onWall = steep > 0 && steep >= this.contact * 0.5;
    if (grounded && !this.onWall) {
      // sand friction: low along the hull, high across it (carving), plus speed-squared plough drag
      const vf = this.vel.dot(fwd), vr = this.vel.dot(right);
      const load = Math.min(1, this.contact / 3);
      const grip = 3.6 + 2.4 * this.stats.grip;
      F.addScaledVector(right, -vr * m * grip);
      // carving turns most of the energy scrubbed off sideways into speed along the hull
      if (surfing && vf > 2) F.addScaledVector(fwd, Math.min(vr * vr / vf, Math.abs(vr)) * m * grip * 0.7);
      F.addScaledVector(fwd, -Math.sign(vf) * m * G * (0.018 + 0.3 * I.brake) * load - vf * Math.abs(vf) * m * 0.00012);
      // W hops the hull off the sand, S tucks it down onto it
      if (surfing && I.jump && this._hopCd <= 0) {
        this.vel.y += 5.5 + Math.min(9, sp * 0.14);
        this.omega.x -= 0.5;
        this._hopCd = 0.55;
        this.onEvent('hop');
      }
      if (surfing && I.drop) F.addScaledVector(UP, -m * G * 0.55);
      if (surfing || this.mode === 'launch') {
        const r = Math.min(1, Math.max(0, sp / this.vSurfMax));
        const pumpA = (16 + 4.5 * this.stats.speed) * Math.max(I.pump, this.mode === 'launch' ? I.flap : 0) * (1 - r * r);
        F.addScaledVector(fwd, m * pumpA);
        // dunes: running downhill adds speed on top of the slope's own pull, uphill costs a little less
        if (vf > 0) F.addScaledVector(fwd, -m * G * fwd.y * (fwd.y < 0 ? 1.25 : -0.3));
        if (vf > this.vSurfMax * 1.2) F.addScaledVector(fwd, -(vf - this.vSurfMax * 1.2) * m * 0.5 * load);
      }
    }

    // --- impacts with terrain walls at speed
    if (impact > 14 && this._impactCd <= 0) { this.onEvent('impact', Math.min(1, impact / 40)); this._impactCd = 0.6; this.vel.multiplyScalar(0.7); }
    this._impactCd = (this._impactCd || 0) - dt;

    // --- attitude: commanded body rates tracked through a first-order loop, plus contact torques
    const om = this.omega, In = this.inertia, tgt = new THREE.Vector3();
    const stormNoise = this.storm;
    if (surfing) {
      tgt.y = -I.steer * (1.05 + 0.7 * this.stats.handling) * Math.min(1, sp / 9 + 0.35) * (1 - 0.5 * this.tornado);
      // roll and pitch follow the sand: damp toward the contact attitude, lean into carves
      T.x += -om.x * In.x * 2.5;
      T.z += (-om.z * In.z * 2.5) + In.z * I.steer * 0.25 * Math.min(1, sp / 25);
      T.y += (tgt.y - om.y) * In.y / 0.13;
      // keep the hull upright when airborne off a dune lip
      if (!grounded) { const e = new THREE.Euler().setFromQuaternion(this.quat, 'YXZ'); T.z += -e.z * In.z * 3; T.x += -e.x * In.x * 1.5; }
    } else {
      const e = new THREE.Euler().setFromQuaternion(this.quat, 'YXZ');
      const bank = e.z, pitchE = e.x;
      const stall = Math.max(0, Math.min(1, (Math.abs(aoa) - 0.36) / 0.12)) * Math.min(1, sp / 15 + 0.2);
      this.tel.stall = stall;
      const auth = (1 - 0.45 * stormNoise) * (1 - 0.7 * this.tornado);
      // roll: stick commands roll rate, released stick levels the wings
      tgt.z = I.steer !== 0 ? I.steer * this.rollRate * auth : -bank * 1.2;
      if (Math.abs(bank) > 1.05 && Math.sign(I.steer) === Math.sign(bank)) tgt.z = 0;
      // pitch: stick commands pitch rate; aerodynamic stability pulls AoA back to trim; stall drops the nose
      tgt.x = I.pitch * this.pitchRate * auth + (aoa - this.aoaTrim) * 2.2 * (I.pitch === 0 ? 1 : 0.4) + stall * 0.9;
      // yaw: coordinated turn from bank plus a little rudder from the stick, weathervane kills sideslip
      tgt.y = -(G * Math.tan(Math.max(-1.2, Math.min(1.2, bank))) / Math.max(sp, 15)) * 1.5 - I.steer * 0.38 * auth;
      T.y += -slip * In.y * 1.6;
      if (stormNoise > 0) {
        const t = this.time;
        tgt.z += stormNoise * 0.9 * (Math.sin(t * 2.3) * 0.6 + Math.sin(t * 5.1 + 1.2) * 0.4);
        tgt.x += stormNoise * 0.45 * Math.sin(t * 3.1 + 0.5);
        tgt.y += stormNoise * 0.35 * Math.sin(t * 1.7 + 2.0);
      }
      const k = 1 / this.tau;
      T.x += (tgt.x - om.x) * In.x * k; T.y += (tgt.y - om.y) * In.y * k * 1.8; T.z += (tgt.z - om.z) * In.z * k * 1.15;
      void pitchE;
    }

    // --- integrate (semi-implicit)
    this.acc.copy(F).divideScalar(m);
    this.vel.addScaledVector(this.acc, dt);
    if (this.vel.length() > 200) this.vel.setLength(200);
    this.pos.addScaledVector(this.vel, dt);
    om.x += T.x / In.x * dt; om.y += T.y / In.y * dt; om.z += T.z / In.z * dt;
    om.clampScalar(-2.5, 2.5);
    const dq = new THREE.Quaternion(om.x * dt * 0.5, om.y * dt * 0.5, om.z * dt * 0.5, 1);
    this.quat.multiply(dq).normalize();
    // hard floor: never let the hull sink through the heightfield
    const lowest = this.terrain.heightAt(this.pos.x, this.pos.z) - M.keel - 1.5;
    if (this.pos.y < lowest) { this.pos.y = lowest; if (this.vel.y < 0) this.vel.y *= -0.2; }

    // --- mode transitions
    this.airTime = grounded ? 0 : this.airTime + dt;
    if (this.mode === 'launch' && this.airTime > 0.35 && deploy > 0.6) { this.mode = 'flight'; this.onEvent('airborne'); }
    if (this.mode === 'flight' && grounded && this.vel.y > -6 && sp < this.vTakeoff * 0.7) { this.mode = 'launch'; }
    this.tel.agl = this.pos.y + M.keel - this.terrain.heightAt(this.pos.x, this.pos.z);
    this.tel.grounded = grounded;
    this.apply();

    // --- cloth: integrate every membrane in the new frame under gravity minus frame acceleration
    if (cloth) {
      _v.set(0, -G, 0).sub(this.acc).add(new THREE.Vector3(0, -G, 0)).multiplyScalar(0.5);
      if (_v.length() > 3 * G) _v.setLength(3 * G);
      _v.applyQuaternion(_qi.copy(this.quat).invert());
      const gl = [_v.x, _v.y, _v.z];
      for (const mb of mems) mb.step(dt, 3, 3, gl);
      ship.sync();
    }
  }
}

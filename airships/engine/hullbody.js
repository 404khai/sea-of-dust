import * as THREE from 'three';

// HullBody: the ship is a hovering rigid body held on station by a buoyancy/trim spring.
// Aerodynamic forces from every membrane push it off station; restoring springs bring it back.
// Small-angle attitude: ang = [pitch (about X), yaw (about Y), roll (about Z)] in radians.
// Springs are CALIBRATED from the ship's own sail area so every ship heels a similar, readable
// amount at the reference wind instead of being hand-tuned per hull.

export class HullBody {
  constructor(root, opts = {}) {
    this.root = root;
    this.base = new THREE.Vector3().copy(root.position);
    this.baseYaw = root.rotation.y;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.ang = new THREE.Vector3();
    this.angVel = new THREE.Vector3();
    this.force = new THREE.Vector3();
    this.torque = new THREE.Vector3();
    this.com = opts.com ? new THREE.Vector3(...opts.com) : new THREE.Vector3();
    this.mass = 1; this.inertia = new THREE.Vector3(1, 1, 1);
    this.kPos = new THREE.Vector3(1, 1, 1); this.kRot = new THREE.Vector3(1, 1, 1);
    this.cPos = new THREE.Vector3(); this.cRot = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._r = new THREE.Vector3();
    this._w = new THREE.Vector3();
    this._e = new THREE.Euler(0, 0, 0, 'YXZ');
    this.telemetry = { heelDeg: 0, pitchDeg: 0, yawDeg: 0, driftM: 0 };
  }

  // refArea m^2 of sail, ceHeight m of the centre of effort above the CoM, refSpeed m/s.
  calibrate({ refArea, ceHeight, length, refSpeed = 15, heelRad = 0.13, pitchRad = 0.07, yawRad = 0.1, drift = 1.4, periodRot = 4.2, periodPos = 5.5, zeta = 0.22 }) {
    const F = 0.5 * 1.12 * refSpeed * refSpeed * refArea * 0.9;
    const h = Math.max(ceHeight, 2.5);
    const L = Math.max(length * 0.25, 3);
    this.kRot.set((F * L) / pitchRad, (F * L) / yawRad, (F * h) / heelRad);
    this.kPos.setScalar(F / drift);
    const w = (2 * Math.PI) / periodRot, wp = (2 * Math.PI) / periodPos;
    this.inertia.set(this.kRot.x / (w * w), this.kRot.y / (w * w), this.kRot.z / (w * w));
    this.mass = this.kPos.x / (wp * wp);
    this.cRot.set(2 * zeta * Math.sqrt(this.kRot.x * this.inertia.x), 2 * zeta * Math.sqrt(this.kRot.y * this.inertia.y), 2 * zeta * Math.sqrt(this.kRot.z * this.inertia.z));
    this.cPos.setScalar(2 * zeta * Math.sqrt(this.kPos.x * this.mass) * 1.4);
    this.refForce = F;
  }

  quaternion() { this._e.set(this.ang.x, this.baseYaw + this.ang.y, this.ang.z, 'YXZ'); return this._q.setFromEuler(this._e); }

  // Convert accumulated local-frame force/torque into world and integrate (semi-implicit Euler).
  step(dt, forceLocal, torqueLocal) {
    const q = this.quaternion();
    this.force.set(forceLocal[0], forceLocal[1], forceLocal[2]).applyQuaternion(q);
    // torque is integrated in the body frame against body-axis springs
    this.torque.set(torqueLocal[0], torqueLocal[1], torqueLocal[2]);
    const a = this.force.clone().divideScalar(this.mass)
      .addScaledVector(this.pos.clone().multiply(this.kPos), -1 / this.mass)
      .addScaledVector(this.vel.clone().multiply(this.cPos), -1 / this.mass);
    this.vel.addScaledVector(a, dt);
    this.pos.addScaledVector(this.vel, dt);
    for (const c of ['x', 'y', 'z']) {
      const al = (this.torque[c] - this.kRot[c] * this.ang[c] - this.cRot[c] * this.angVel[c]) / this.inertia[c];
      this.angVel[c] += al * dt;
      this.ang[c] = THREE.MathUtils.clamp(this.ang[c] + this.angVel[c] * dt, -0.7, 0.7);
    }
    this.apply();
    const T = this.telemetry;
    T.heelDeg = THREE.MathUtils.radToDeg(this.ang.z);
    T.pitchDeg = THREE.MathUtils.radToDeg(this.ang.x);
    T.yawDeg = THREE.MathUtils.radToDeg(this.ang.y);
    T.driftM = this.pos.length();
  }

  apply() {
    this.root.quaternion.copy(this.quaternion());
    this.root.position.copy(this.base).add(this.pos);
    this.root.updateMatrixWorld(true);
  }

  // World velocity of a local-frame point (linear + omega x r), used for apparent wind.
  pointVelocity(localP, out) {
    const q = this._q;
    const r = this._r.set(localP[0] - this.com.x, localP[1] - this.com.y, localP[2] - this.com.z).applyQuaternion(q);
    const w = this._w.copy(this.angVel).applyQuaternion(q);
    out.copy(this.vel).add(w.cross(r));
    return out;
  }

  reset() { this.pos.set(0, 0, 0); this.vel.set(0, 0, 0); this.ang.set(0, 0, 0); this.angVel.set(0, 0, 0); this.apply(); }
}

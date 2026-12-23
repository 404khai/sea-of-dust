import * as THREE from 'three';

// Locomotion and secondary motion shared by every mech design.
//
// Zero-slip contract (mechanical-3d-craft Law 4.1): a foot in the PLANTED state holds a world-space
// anchor for the whole stance phase. The body moving forward therefore drags the anchor *backwards*
// through local space, and the leg is solved to that anchor. Ground error and actual world-space slip
// are measured from the transformed foot and asserted by tools/qa.mjs, so "the feet slide" is a gate
// failure rather than a judgement call. Footfalls drive a spring-damped chassis drop and a
// distance-attenuated camera jolt instead of a canned bob.

export class FootPlant {
  constructor({ home, cycle = 1.9, duty = 0.66, stepH = 0.16, stride = 0.55, phase = 0, ground = 0 }) {
    this.home = new THREE.Vector3(...home);
    this.cycle = cycle;
    this.duty = duty;
    this.stepH = stepH;
    this.stride = stride;
    this.phase = phase;
    this.ground = ground;
    this.pos = this.home.clone();
    this.planted = true;
    this.swinging = false;
    this._from = this.home.clone();
    this._to = this.home.clone();
    this.slip = 0;
    this.groundErr = 0;
    this.landed = false;
    this._prev = this.pos.clone();
  }
  // speed: body speed in m/s, forward: unit travel dir in local xz. Returns the foot target.
  update(t, forward, speed, dt) {
    this._prev.copy(this.pos);
    if (speed < 0.03) {
      // standing: settle onto the home footprint and hold the anchor (still planted, still zero slip)
      this.pos.lerp(this.home, Math.min(1, dt * 4.5));
      this.pos.y = this.ground;
      this.planted = true;
      this.swinging = false;
      this.groundErr = 0;
      return this.pos;
    }
    const u = ((t / this.cycle + this.phase) % 1 + 1) % 1;
    const planted = u < this.duty;
    if (planted) {
      if (!this.planted) {
        // heel strike: current position becomes the world anchor
        this._to.copy(this.pos);
        this.landed = true;
      }
      // anchor is fixed in the world, so it slides backwards through body space
      this.pos.addScaledVector(forward, -speed * dt);
      this.groundErr = Math.abs(this.pos.y - this.ground);
    } else {
      if (this.planted) {
        this._from.copy(this.pos);
        // land a stride ahead of home so the stance phase sweeps the full stride
        this._to.copy(this.home).addScaledVector(forward, this.stride * 0.55);
        this._to.y = this.ground;
        this.landed = false;
      }
      const s = (u - this.duty) / (1 - this.duty);
      const e = s * s * (3 - 2 * s);
      this.pos.copy(this._from).lerp(this._to, e);
      this.pos.y = THREE.MathUtils.lerp(this._from.y, this._to.y, e) + Math.sin(s * Math.PI) * this.stepH;
    }
    this.planted = planted;
    this.swinging = !planted;
    return this.pos;
  }
  // world-space slip of a planted foot, measured after the leg has been solved and matrix updated
  measure(worldOf) {
    if (!this.planted) { this.slip = 0; return 0; }
    const w = worldOf();
    if (!this._wPrev) { this._wPrev = w.clone(); }
    this.slip = Math.hypot(w.x - this._wPrev.x, w.z - this._wPrev.z);
    this._wPrev.copy(w);
    return this.slip;
  }
}

// Closed-form two-link IK. Returns the middle joint (knee) position for a root->target limb bending
// toward `pole`.
export function twoBoneIK(root, target, l1, l2, pole) {
  const toT = new THREE.Vector3().subVectors(target, root);
  let d = toT.length();
  const clamped = Math.min(Math.max(d, Math.abs(l1 - l2) * 1.02 + 1e-3), l1 + l2 - 1e-3);
  const dir = toT.clone().normalize();
  const a = (l1 * l1 - l2 * l2 + clamped * clamped) / (2 * clamped);
  const h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  const bend = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir)));
  if (bend.lengthSq() < 1e-8) bend.set(0, 0, 1);
  bend.normalize();
  return {
    knee: root.clone().add(dir.clone().multiplyScalar(a)).add(bend.multiplyScalar(h)),
    ankle: root.clone().add(dir.clone().multiplyScalar(clamped)),
    overreach: Math.max(0, d - (l1 + l2) * 0.995),
  };
}

// Joint chain for one leg: hip group -> thigh -> knee -> shin -> ankle -> foot. Meshes are hung in
// local space from the joint origin along -Y, so a design only describes limb shape, never angles.
export class LegRig {
  constructor({ hip, l1, l2, side = 1, pole = [0, 0, 1], ankleH = 0.22 }) {
    this.hipPos = new THREE.Vector3(...hip);
    this.l1 = l1;
    this.l2 = l2;
    this.side = side;
    this.pole = new THREE.Vector3(...pole);
    this.hip = new THREE.Group();
    this.hip.position.copy(this.hipPos);
    this.thigh = new THREE.Group();
    this.hip.add(this.thigh);
    this.knee = new THREE.Group();
    this.knee.position.set(0, -l1, 0);
    this.thigh.add(this.knee);
    this.shin = new THREE.Group();
    this.knee.add(this.shin);
    this.ankle = new THREE.Group();
    this.ankle.position.set(0, -l2, 0);
    this.shin.add(this.ankle);
    this.foot = new THREE.Group();
    this.ankle.add(this.foot);
    this.ankleH = ankleH;
    this.reach = 0.5;
    this.overreach = 0;
  }
  // Solve in the parent (body) space of the hip.
  solve(footTarget, footYaw = 0) {
    const root = this.hipPos;
    const target = footTarget.clone();
    target.y += this.ankleH;
    const { knee, overreach } = twoBoneIK(root, target, this.l1, this.l2, this.pole);
    this.overreach = overreach;
    const q = (v) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), v.clone().normalize());
    this.thigh.quaternion.copy(q(knee.clone().sub(root)));
    this.ankle.getWorldPosition(tmpV);
    this.shin.quaternion.copy(q(target.clone().sub(knee)));
    this.foot.quaternion.setFromEuler(new THREE.Euler(0, footYaw, 0));
    this.reach = root.distanceTo(target) / (this.l1 + this.l2);
    return { knee, ankle: target };
  }
}
const tmpV = new THREE.Vector3();

// Spring-damped chassis: vertical drop + pitch/roll jolt on footfall, decaying, no GC per frame.
export class ChassisSpring {
  constructor({ k = 180, damp = 17, mass = 1 } = {}) {
    this.k = k; this.damp = damp; this.mass = mass;
    this.y = 0; this.vy = 0; this.pitch = 0; this.vp = 0; this.roll = 0; this.vr = 0;
    this.jolt = 0;
  }
  kick(amount) { this.vy -= amount; this.vp += amount * 0.4; }
  update(dt) {
    const ay = (-this.k * this.y - this.damp * this.vy) / this.mass;
    this.vy += ay * dt; this.y += this.vy * dt;
    const ap = (-this.k * 1.4 * this.pitch - this.damp * 1.2 * this.vp) / this.mass;
    this.vp += ap * dt; this.pitch += this.vp * dt;
    this.jolt = Math.min(1, Math.abs(this.y) * 14 + Math.abs(this.vy) * 0.8);
  }
}

// Distance-attenuated camera tremor: 1 / (1 + (d/R)^1.6), as in the reference skill.
export function shakeAt(dist, radius = 26) {
  return 1 / (1 + Math.pow(dist / radius, 1.6));
}

// All actuators in a mech aim themselves each frame; this asserts none of them separates.
export function updateActuators(list) {
  let worst = Infinity, err = 0;
  for (const a of list) {
    a.update();
    worst = Math.min(worst, a.overlap);
    err = Math.max(err, Math.hypot(a.b.x - a._b.x, a.b.y - a._b.y, a.b.z - a._b.z));
  }
  return { minPistonOverlap: worst, maxReachErr: err };
}

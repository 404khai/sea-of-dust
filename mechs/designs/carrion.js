import * as THREE from 'three';
import * as K from '../engine/kit.js';
import * as M from '../engine/mat.js';
import { LegRig, ChassisSpring } from '../engine/rig.js';

// ============================================================================ silhouette lock
// CR-09 "Carrion" — spindly six-legged repair crawler. 3.8 m to the tip of the stowed tool head.
// Read (front 3/4, low sun from the model's front-left):
//   * the BODY HANGS LOW: a small gabled gondola (2.0 m long, 1.1 m wide) with its keel a metre off
//     the ground, slung between six tall shoulder arches that rise over the roofline to hip pods at
//     3.0 m. The front knuckles arch higher than the roof, so the body clearly hangs inside a frame
//     of legs rather than sitting on top of them.
//   * asymmetry by job: a bone-painted articulated tool arm on a waist slew ring, held up over the
//     body like a crane; a big open brass-flanged cable reel cantilevered off the stern with cables
//     draping to the hips; three work lamps on thin stalks; a triangular sensor head on a short neck
//     poking out of the bow.
//   * negative space is the point: daylight under the keel, through every leg arch, through the tool
//     arm's elbow and through the open reel.
// Proportion rules: body 0.52x height in length, leg span 1.1x height, tool reach 0.95x height,
// knuckle height 0.63x height against a 0.55x roofline, feet 0.16x height long.
// Palette: slate blue-grey enamel 0x4a5058 over primer grey, bone 0xd6c6a2 tool arm, oxide-red rams,
// brass reel and fittings, bare steel claws and joints, bone stencils.
// ============================================================================

const HIP_X = 0.94;
const HIP_Y = 3.0;
const HIP_Z = [1.26, 0, -1.26];
const FOOT = [[1.78, 2.02], [1.84, 0.14], [1.72, -1.84]];
const L1 = 1.35, L2 = 2.45, ANKLE_H = 0.3;
const HULL_Y = 1.1;

// The engine's LegRig writes the shin aim quaternion in the body frame while the shin is parented to
// the thigh, so the ankle lands off its IK target. Restate it in the thigh's frame (local to this
// design, engine untouched) so the sole truly lands on the foot target.
const DOWN_V = new THREE.Vector3(0, -1, 0);
const _aim = new THREE.Vector3();
const _qw = new THREE.Quaternion();
const _qi = new THREE.Quaternion();
function solveShin(leg, target, knee) {
  _aim.copy(target);
  _aim.y += leg.ankleH;
  _qw.setFromUnitVectors(DOWN_V, _aim.sub(knee).normalize());
  _qi.copy(leg.thigh.quaternion).invert();
  leg.shin.quaternion.copy(_qi.multiply(_qw));
}


function stencils() {
  return {
    unit: M.stencil('CR-09', { ink: '#20242a', font: '700 104px ui-monospace, monospace' }),
    name: M.stencil('CARRION', { ink: '#1c2026', font: '700 96px ui-monospace, monospace', wear: 0.6, seed: 9 }),
    noStep: M.stencil('NO STEP', { ink: '#94301f', font: '700 74px ui-monospace, monospace' }),
    hyd: M.stencil('HYD 210', { ink: '#1c2026', font: '700 58px ui-monospace, monospace' }),
    reel: M.stencil('REEL 40M', { ink: '#1c2026', font: '700 54px ui-monospace, monospace', seed: 13 }),
    hazard: M.hazardTexture({ a: '#c8a12c', b: '#221c15', seed: 11 }),
  };
}

// A tapered armour cheek plate hung along -Y from a joint, with a lapped top lip and a bolt line.
function cheek(len, w0, w1, th, o) {
  const g = new THREE.Group();
  g.add(K.cutPlate(
    [[-w0 * 0.5, 0.02], [w0 * 0.5, 0.02], [w1 * 0.52, -len * 0.55], [w1 * 0.44, -len * 0.98], [-w1 * 0.48, -len * 0.96], [-w0 * 0.5, -len * 0.5]],
    th, { mat: o.mat, bevel: 0.013 }));
  g.add(K.box(w0 * 0.94, 0.035, th * 1.2, { mat: o.lipMat, pos: [0, 0.005, 0], bevel: 0.01 }));
  g.add(K.boltRow([-w0 * 0.3, -len * 0.12, th * 0.52], [w0 * 0.3, -len * 0.12, th * 0.52], 3, 0.022, o.boltMat, { normal: [0, 0, 1] }));
  g.add(K.boltRow([-w1 * 0.26, -len * 0.82, th * 0.52], [w1 * 0.26, -len * 0.82, th * 0.52], 3, 0.02, o.boltMat, { normal: [0, 0, 1] }));
  return g;
}

// One limb segment: exposed steel strut with two narrow cheek plates riding 2 cm proud of it.
function limb(len, w0, w1, th, o) {
  const g = new THREE.Group();
  g.add(K.box(w0 * 0.44, len * 0.97, 0.13, { mat: o.frameMat, pos: [0, -len / 2, 0], bevel: 0.014 }));
  for (const s of [-1, 1]) {
    const c = cheek(len, w0, w1, th, o);
    c.position.z = s * (0.065 + th * 0.5);
    g.add(c);
  }
  // spine ridge on the leading face catches the sun at distance
  g.add(K.box(w0 * 0.2, len * 0.9, 0.05, { mat: o.trimMat, pos: [0, -len * 0.5, 0.085], bevel: 0.008 }));
  return g;
}

// A solid boom from A to B (limb section laid along the span) — the shoulder arches.
function boom(A, B, w0, w1, th, o) {
  const g = new THREE.Group();
  const len = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
  g.add(limb(len, w0, w1, th, o));
  g.position.set(A[0], A[1], A[2]);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0),
    new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize());
  return g;
}

// Two-claw foot: ankle fork, splayed steel claws with cleats, rear heel spur. Sole at -ANKLE_H.
function footAssembly(o, side) {
  const g = new THREE.Group();
  const sole = -ANKLE_H;
  const fork = new THREE.Group();
  fork.position.y = sole + 0.32;
  for (const s of [-1, 1]) {
    fork.add(K.cutPlate([[-0.045, 0.02], [0.045, 0.02], [0.055, -0.2], [-0.045, -0.18]], 0.075,
      { mat: o.matB, pos: [s * 0.09, 0, 0], rot: [0, Math.PI / 2, 0], bevel: 0.01 }));
  }
  fork.add(K.cyl(0.04, 0.04, 0.24, { mat: o.boltMat, rot: [0, 0, Math.PI / 2], seg: 12, chamfer: 0.005 }));
  fork.add(K.boltRing([0.13, 0, 0], 0.04, 5, 0.014, o.boltMat, [1, 0, 0]));
  g.add(fork);
  g.add(K.box(0.2, 0.12, 0.16, { mat: o.matB, pos: [0, sole + 0.2, 0.01], bevel: 0.018 }));
  // two claws: a wide inner pad and a narrow outer spur, both dug into the ground
  const claws = [
    { ang: 0.13, w: 0.15, len: 0.38, x: side * 0.01, z: 0.1, tilt: 0.3 },
    { ang: -0.3, w: 0.11, len: 0.3, x: side * 0.16, z: 0.06, tilt: 0.24 },
  ];
  for (const c of claws) {
    const claw = new THREE.Group();
    claw.position.set(c.x, sole + 0.16, c.z);
    claw.rotation.set(c.tilt, side * c.ang, 0);
    claw.add(K.cutPlate([[-c.w / 2, 0.05], [c.w / 2, 0.05], [c.w * 0.38, -c.len], [-c.w * 0.44, -c.len * 1.03]], 0.08,
      { mat: o.mat, rot: [Math.PI / 2, 0, 0], bevel: 0.012 }));
    for (let k = 0; k < 3; k++) claw.add(K.box(c.w * 0.86, 0.03, 0.045, { mat: o.cleatMat, pos: [0, -0.035, -0.04 - k * 0.1], bevel: 0.005 }));
    claw.add(K.boltRow([-0.035, 0.028, 0.02], [0.035, 0.028, 0.02], 2, 0.017, o.boltMat, { normal: [0, 1, 0] }));
    g.add(claw);
  }
  // heel spur
  g.add(K.cutPlate([[-0.1, 0.06], [0.1, 0.06], [0.075, -0.14], [-0.075, -0.14]], 0.09,
    { mat: o.matB, rot: [Math.PI / 2, 0, 0], pos: [0, sole + 0.16, -0.17], bevel: 0.01 }));
  return g;
}

// Circular wire-wheel brush on a steel hub: hub, two brass flanges, 44 bristle tufts, a wrap guard.
function brushHead(o) {
  const g = new THREE.Group();
  g.add(K.cyl(0.09, 0.09, 0.18, { mat: o.steel, rot: [0, 0, Math.PI / 2], seg: 16, chamfer: 0.01 }));
  for (const s of [-1, 1]) g.add(K.disc(0.13, 0.025, { mat: o.brass, pos: [s * 0.068, 0, 0], rot: [0, 0, Math.PI / 2], seg: 20 }));
  g.add(K.boltRing([0.09, 0, 0], 0.05, 6, 0.014, o.brass, [1, 0, 0]));
  const N = 44;
  const geo = new THREE.CylinderGeometry(0.005, 0.012, 0.12, 4);
  geo.translate(0, 0.1, 0);
  const inst = new THREE.InstancedMesh(geo, o.bristle, N);
  const rnd = M.rng(41);
  const m4 = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + rnd() * 0.03;
    const t = Math.PI / 2 + (rnd() - 0.5) * 0.06;
    const dir = new THREE.Vector3(0, Math.cos(a) * Math.sin(t), Math.sin(a) * Math.sin(t)).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir);
    m4.compose(new THREE.Vector3((rnd() - 0.5) * 0.05, dir.y * 0.13, dir.z * 0.13), q, new THREE.Vector3(1, 1, 1));
    inst.setMatrixAt(i, m4);
  }
  inst.castShadow = true;
  g.add(inst);
  const guard = K.mesh(new THREE.TorusGeometry(0.21, 0.03, 6, 20, Math.PI), o.guard, [0, 0.02, 0], [Math.PI / 2, 0, 0.5]);
  guard.scale.set(1, 1, 0.42);
  g.add(guard);
  return g;
}

// World-anchored stance machine. The engine's FootPlant drags its anchor backwards through *body*
// space, which double-counts the chassis yaw on a curved patrol arc and slides the planted claw;
// this holds the anchor in world space instead, so a planted foot cannot move whatever the body
// does. Same gait contract: swing/stance split by `duty`, smoothstep swing with a `stepH` arc, and
// legs staggered by 1/3 of the cycle into an alternating tripod.
class WorldPlant {
  constructor({ home, cycle = 2.0, duty = 0.6, stepH = 0.19, stride = 0.72, phase = 0 }) {
    this.homeRest = home;
    this.cycle = cycle; this.duty = duty; this.stepH = stepH; this.stride = stride; this.phase = phase;
    this.pos = new THREE.Vector3(home[0], 0, home[2]);
    this.from = new THREE.Vector3();
    this.to = new THREE.Vector3();
    this.planted = true; this.swinging = false; this.landed = false;
    this.slip = 0; this.groundErr = 0; this.ground = 0;
    this._wPrev = new THREE.Vector3();
    this._has = false;
  }
  update(t, homeWorld, fwd, speed, dt) {
    const wasPlanted = this.planted;
    if (speed < 0.05) {
      this.pos.lerp(homeWorld, Math.min(1, dt * 4.5));
      this.pos.y = 0;
      this.planted = true; this.swinging = false; this.landed = false;
      return this.pos;
    }
    const u = ((t / this.cycle + this.phase) % 1 + 1) % 1;
    const planted = u < this.duty;
    if (planted) {
      if (!wasPlanted) { this.pos.copy(this.to); this.landed = true; }
    } else {
      if (wasPlanted) this.from.copy(this.pos);
      const s = (u - this.duty) / (1 - this.duty);
      const e = s * s * (3 - 2 * s);
      this.to.copy(homeWorld).addScaledVector(fwd, this.stride * 0.55);
      this.pos.lerpVectors(this.from, this.to, e);
      this.pos.y = Math.sin(s * Math.PI) * this.stepH;
    }
    this.planted = planted;
    this.swinging = !planted;
    return this.pos;
  }
  // world-space travel of a planted foot since the previous frame (the zero-slip assertion)
  measure(worldOf) {
    if (!this.planted) { this.slip = 0; this._has = false; return 0; }
    const w = worldOf();
    if (!this._has) { this._wPrev.copy(w); this._has = true; this.slip = 0; return 0; }
    this.slip = Math.hypot(w.x - this._wPrev.x, w.z - this._wPrev.z);
    this._wPrev.copy(w);
    return this.slip;
  }
}

export default {
  id: 'carrion',
  code: 'CR-09',
  name: 'Carrion',
  role: 'Six-legged repair crawler',
  hue: '206',
  view: { az: -34, el: 13, fov: 24, target: [0, 1.72, 0.15], dist: 11.6 },
  closeup: { az: -52, el: 8, fov: 19, target: [0.35, 2.35, 0.55], dist: 6.2 },

  build() {
    const T = stencils();
    const slate = M.enamel(0x4a5058, { seed: 7, chips: 1.0, rust: 0.75, rough: 0.7 });
    const slateDk = M.enamel(0x3a4047, { seed: 19, chips: 0.85, rust: 0.85, rough: 0.72 });
    const primer = M.enamel(0x666c72, { seed: 31, chips: 0.7, rust: 0.6, rough: 0.68 });
    const pale = M.enamel(0x848c94, { seed: 37, chips: 1.0, rust: 0.75, rough: 0.7 });
    const bone = M.enamel(0xd6c6a2, { seed: 23, chips: 1.15, rust: 0.4, rough: 0.7 });
    const oxide = M.enamel(0x8a3a26, { seed: 13, chips: 0.8, rust: 0.95, rough: 0.7 });
    const steel = M.steel(0x5c6167);
    const darkSteel = M.steel(0x2b2f34, { rough: 0.5 });
    const brass = M.brass();
    const chrome = M.chrome();
    const rubber = M.rubber();
    const lamp = M.glow(0xffc078, 1.2);
    const redLamp = M.glow(0xff4a2a, 0.85);
    const limbSet = { lipMat: slateDk, frameMat: darkSteel, boltMat: steel, cleatMat: darkSteel };

    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    // ------------------------------------------------------------------ gondola
    const hull = new THREE.Group();
    hull.position.set(0, HULL_Y, 0);
    const ST = [
      { y: 0.0, hw: 0.24, hd: 0.56, n: 2.3 },
      { y: 0.18, hw: 0.43, hd: 0.8, n: 2.6 },
      { y: 0.5, hw: 0.56, hd: 1.06, n: 3.0 },
      { y: 0.88, hw: 0.58, hd: 1.08, n: 3.2, z: 0.02 },
      { y: 1.02, hw: 0.49, hd: 0.92, n: 3.5 },
    ];
    hull.add(K.loftBody(ST, { mat: darkSteel, segU: 44 }));
    hull.add(K.girthBand(ST, 0.05, 0.3, { mat: M.variant(slateDk, 3), lift: 0.05, thick: 0.055 }));
    hull.add(K.girthBand(ST, 0.34, 0.7, { mat: M.variant(pale, 5), lift: 0.05, thick: 0.07 }));
    hull.add(K.girthBand(ST, 0.74, 0.98, { mat: M.variant(primer, 8), lift: 0.048, thick: 0.07 }));
    // flank armour: two lapped plates per side overhanging the bands
    for (const s of [-1, 1]) {
      const flank = new THREE.Group();
      flank.position.set(s * 0.56, 0.64, 0.04);
      flank.rotation.y = s * Math.PI / 2;
      flank.add(K.cutPlate([[-0.52, 0.28], [0.5, 0.32], [0.46, -0.08], [0.22, -0.34], [-0.52, -0.28]], 0.055,
        { mat: M.variant(pale, s > 0 ? 11 : 17), bevel: 0.016 }));
      flank.add(K.cutPlate([[-0.46, -0.14], [0.4, -0.1], [0.38, -0.5], [-0.32, -0.56]], 0.05,
        { mat: M.variant(slateDk, s > 0 ? 29 : 37), pos: [0, 0, 0.02], bevel: 0.014 }));
      flank.add(K.boltRow([-0.42, 0.22, 0.03], [0.4, 0.26, 0.03], 7, 0.026, steel, { normal: [0, 0, 1] }));
      flank.add(K.boltRow([-0.38, -0.18, 0.03], [0.32, -0.15, 0.03], 6, 0.022, steel, { normal: [0, 0, 1] }));
      flank.add(K.box(0.92, 0.03, 0.022, { mat: darkSteel, pos: [0, -0.07, 0.03], bevel: 0.005 }));
      hull.add(flank);
    }
    // gabled roof: two lapped panels, ridge cap, eave rails
    for (const s of [-1, 1]) {
      const tilt = new THREE.Group();
      tilt.position.set(s * 0.31, 1.06, 0.02);
      tilt.rotation.z = -s * 0.34;
      tilt.add(K.cutPlate([[-0.33, -1.0], [0.31, -1.0], [0.35, 0.66], [-0.31, 0.98]], 0.05,
        { mat: M.variant(pale, s > 0 ? 43 : 47), rot: [Math.PI / 2, 0, 0], bevel: 0.014 }));
      tilt.add(K.boltRow([-0.21, -0.86, 0.03], [-0.23, 0.74, 0.03], 6, 0.022, steel, { normal: [0, 1, 0] }));
      tilt.add(K.box(0.09, 0.05, 1.94, { mat: slateDk, pos: [s * 0.31, -0.02, 0], bevel: 0.01 }));
      hull.add(tilt);
    }
    hull.add(K.box(0.14, 0.05, 2.02, { mat: darkSteel, pos: [0, 1.22, 0.02], bevel: 0.01 }));
    hull.add(K.boltRow([0, 1.26, -0.86], [0, 1.26, 0.86], 9, 0.022, brass, { normal: [0, 1, 0] }));
    // bow: nose plate, tow eye, stencils, head socket
    hull.add(K.cutPlate([[-0.36, 0.46], [0.36, 0.46], [0.32, -0.38], [-0.32, -0.36]], 0.06, { mat: pale, pos: [0, 0.72, 0.98], bevel: 0.016 }));
    hull.add(K.boltRow([-0.28, 0.22, 1.015], [0.28, 0.22, 1.015], 5, 0.026, steel, { normal: [0, 0, 1] }));
    hull.add(K.decal(0.52, 0.15, T.hazard, { pos: [0, 1.02, 1.005] }));
    hull.add(K.decal(0.44, 0.11, T.unit, { pos: [-0.2, 0.62, 1.008] }));
    hull.add(K.decal(0.76, 0.18, T.name, { pos: [0.06, 0.4, 0.985] }));
    hull.add(K.torus(0.07, 0.02, { mat: steel, pos: [0, 1.1, 1.0] }));
    hull.add(K.box(0.54, 0.1, 0.36, { mat: darkSteel, pos: [0, 0.28, 0.94], bevel: 0.02 }));
    hull.add(K.louver(0.36, 0.22, 0.1, { mat: darkSteel, frameMat: steel, pos: [-0.28, 0.6, -0.98], rot: [0, Math.PI, 0], slats: 4 }));
    // keel: tool locker, ventral grille, stencils
    hull.add(K.box(0.66, 0.22, 0.96, { mat: pale, pos: [0, -0.11, 0.02], bevel: 0.03 }));
    hull.add(K.gratePanel(0.46, 0.12, { mat: darkSteel }));
    hull.children.at(-1).position.set(0, -0.24, 0.08);
    hull.add(K.boltRow([-0.3, -0.02, 0.48], [0.3, -0.02, 0.48], 4, 0.02, steel, { normal: [0, 0, 1] }));
    hull.add(K.decal(0.26, 0.07, T.noStep, { pos: [0.02, -0.06, 0.5] }));
    hull.add(K.decal(0.28, 0.075, T.hyd, { pos: [0, 0.06, -0.5], rot: [0, Math.PI, 0] }));
    body.add(hull);

    // ------------------------------------------------------------------ shoulder arches
    // Six booms rise off the roof shoulders to hip pods above the roofline. Each pod is a U-yoke
    // with a trunnion pin; the leg's hip group hangs on that pin.
    const archLug = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const z = HIP_Z[i];
        const A = [side * 0.36, HULL_Y + 1.0, z * 0.8];
        const B = [side * HIP_X, HIP_Y, z];
        const g = new THREE.Group();
        g.add(boom(A, B, 0.24, 0.2, 0.05, { mat: M.variant(slate, 53 + i + (side > 0 ? 4 : 0)), lipMat: darkSteel, frameMat: steel, boltMat: steel }));
        const mid = [A[0] + (B[0] - A[0]) * 0.66, A[1] + (B[1] - A[1]) * 0.66, A[2] + (B[2] - A[2]) * 0.66];
        g.add(K.box(0.17, 0.09, 0.14, { mat: primer, pos: mid, bevel: 0.012 }));
        g.add(K.clevis({ size: 0.085, mat: steel, pinMat: brass, pos: [mid[0], mid[1] - 0.055, mid[2] + 0.08], rot: [0.4, 0, 0] }));
        archLug.push([mid[0], mid[1] - 0.055, mid[2] + 0.09]);
        g.add(K.box(0.15, 0.13, 0.24, { mat: primer, pos: A, bevel: 0.018 }));
        g.add(K.boltRing([A[0], A[1] + 0.075, A[2]], 0.09, 5, 0.018, steel, [0, 1, 0]));
        g.add(K.yoke({ width: 0.19, gap: 0.19, cheekT: 0.065, height: 0.32, mat: primer, pinMat: steel, pos: [B[0], B[1] - 0.1, B[2]], pinR: 0.047 }));
        g.add(K.trunnion({ r: 0.095, mat: steel, capMat: brass, pos: [B[0] + side * 0.15, B[1] - 0.06, B[2]], rot: [0, side * Math.PI / 2, 0], bolts: 5 }));
        body.add(g);
      }
    }

    // ------------------------------------------------------------------ legs
    const legs = [];
    const actuators = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const hip = [side * HIP_X, HIP_Y, HIP_Z[i]];
        // pole is forward AND outboard (0.5 x + 1 z): a pure forward pole bunches all six knuckles into one
        // fan ahead of the body, which reads as a broom. Leaning the pole outboard arches each leg over
        // its own footprint, so the gondola hangs inside a visible frame of knees.
        const leg = new LegRig({ hip, l1: L1, l2: L2, side, pole: [side * 0.5, 0, 1], ankleH: ANKLE_H });
        leg.thigh.add(K.cyl(0.105, 0.105, 0.19, { mat: primer, pos: [0, 0.02, 0], rot: [0, 0, Math.PI / 2], seg: 16, chamfer: 0.016 }));
        leg.thigh.add(K.boltRing([side * 0.11, 0.02, 0], 0.08, 6, 0.018, brass, [side, 0, 0]));
        leg.thigh.add(limb(L1, 0.26, 0.2, 0.045, { ...limbSet, mat: M.variant(slate, 60 + i + (side > 0 ? 10 : 0)) }));
        leg.thigh.add(K.cutPlate([[-0.055, -0.12], [0.055, -0.1], [0.04, -L1 + 0.16], [-0.05, -L1 + 0.14]], 0.024,
          { mat: oxide, pos: [side * 0.14, 0, 0], rot: [0, side * Math.PI / 2, 0], bevel: 0.008 }));
        leg.thigh.add(K.decal(0.18, 0.055, T.hyd, { pos: [side * 0.152, -L1 * 0.52, 0.01], rot: [0, side * Math.PI / 2, 0] }));
        leg.thigh.add(K.clevis({ size: 0.08, mat: steel, pinMat: brass, pos: [0, -0.42, -0.17], rot: [0.7, 0, 0] }));

        // knuckle: axle, two cheek housings, ram lugs both sides
        leg.knee.add(K.box(0.19, 0.3, 0.26, { mat: darkSteel, pos: [0, -0.02, -0.02], bevel: 0.03 }));
        leg.knee.add(K.cyl(0.115, 0.115, 0.4, { mat: steel, rot: [0, 0, Math.PI / 2], seg: 18, chamfer: 0.02 }));
        for (const s of [-1, 1]) {
          leg.knee.add(K.cutPlate([[-0.2, 0.2], [0.2, 0.18], [0.23, -0.16], [0, -0.3], [-0.23, -0.14]], 0.05,
            { mat: M.variant(slate, 80 + i + s), pos: [s * 0.14, 0.02, 0], rot: [0, Math.PI / 2, 0], bevel: 0.013 }));
          leg.knee.add(K.boltRing([s * 0.17, 0.02, 0.07], 0.085, 6, 0.019, brass, [s, 0, 0]));
          leg.knee.add(K.disc(0.085, 0.03, { mat: brass, pos: [s * 0.2, 0.02, 0], rot: [0, Math.PI / 2, 0], seg: 16 }));
        }
        leg.knee.add(K.clevis({ size: 0.08, mat: steel, pinMat: brass, pos: [0, 0.05, -0.18], rot: [0.35, 0, 0] }));
        // shin: two lapped shells with a lap line between them
        leg.shin.add(K.box(0.09, L2 * 0.97, 0.1, { mat: darkSteel, pos: [0, -L2 / 2, 0], bevel: 0.012 }));
        for (const s of [-1, 1]) {
          const upper = cheek(L2 * 0.58, 0.21, 0.16, 0.04, { ...limbSet, mat: M.variant(slateDk, 90 + i + (side > 0 ? 6 : 0)) });
          upper.position.z = s * 0.083;
          leg.shin.add(upper);
          const lower = cheek(L2 * 0.5, 0.17, 0.1, 0.036, { ...limbSet, mat: M.variant(slate, 120 + i + s) });
          lower.position.set(0, -L2 * 0.5, s * 0.09);
          leg.shin.add(lower);
        }
        leg.shin.add(K.box(0.16, 0.04, 0.19, { mat: primer, pos: [0, -L2 * 0.5, 0], bevel: 0.01 }));
        for (let r = 0; r < 4; r++) leg.shin.add(K.box(0.2, 0.022, 0.025, { mat: steel, pos: [side * 0.03, -0.46 - r * 0.4, 0.1], bevel: 0.005 }));
        leg.shin.add(K.box(0.2, 0.18, 0.19, { mat: primer, pos: [0, -L2 + 0.16, 0.02], bevel: 0.022 }));
        leg.shin.add(K.spring([0, -0.2, -0.11], [0, -L2 + 0.28, -0.02], 0.014, 0.04, 7, darkSteel));
        leg.shin.add(K.decal(0.2, 0.06, T.noStep, { pos: [0, -L2 + 0.34, 0.115], rot: [-0.08, 0, 0] }));
        const foot = footAssembly({ mat: M.variant(slate, 110 + i), matB: primer, cleatMat: darkSteel, boltMat: steel }, side);
        foot.rotation.y = side * 0.06;
        leg.ankle.add(foot);
        leg.ankle.add(K.decal(0.17, 0.05, T.unit, { pos: [0, -0.02, 0.13], rot: [-1.2, 0, 0] }));

        const liftRam = K.actuator({ a: [0, 0, 0], b: [0, 0, 0], bodyR: 0.048, rodR: 0.028, bodyLen: 0.54, mat: oxide, rodMat: chrome, capMat: brass });
        const kneeRam = K.actuator({ a: [0, 0, 0], b: [0, 0, 0], bodyR: 0.04, rodR: 0.024, bodyLen: 0.42, mat: primer, rodMat: chrome, capMat: brass });
        body.add(liftRam.group, kneeRam.group);
        actuators.push(liftRam, kneeRam);
        body.add(K.hose([
          [side * 0.5, HIP_Y + 0.02, HIP_Z[i] - 0.19],
          [side * (HIP_X - 0.04), HIP_Y - 0.2, HIP_Z[i] - 0.24],
          [side * (HIP_X + 0.02), HIP_Y - 0.66, HIP_Z[i] - 0.17],
        ], 0.026, rubber, { segs: 26 }));
        leg.shin.add(K.hose([[0.055, -0.18, -0.09], [0.095, -0.9, -0.07], [0.055, -L2 + 0.24, -0.05]], 0.015, rubber, { ribs: 0, segs: 18 }));
        body.add(leg.hip);
        legs.push({ leg, side, i, liftRam, kneeRam });
      }
    }

    // ------------------------------------------------------------------ cable reel (stern)
    const reel = new THREE.Group();
    reel.position.set(0, 1.6, -1.34);
    reel.add(K.box(0.24, 0.34, 0.52, { mat: slateDk, pos: [0, 0.18, 0.36], bevel: 0.024 }));
    reel.add(K.boltRow([-0.09, 0.32, 0.62], [0.09, 0.32, 0.62], 3, 0.02, steel, { normal: [0, 0, 1] }));
    reel.add(K.box(0.86, 0.1, 0.26, { mat: primer, pos: [0, 0.4, 0.28], bevel: 0.02 }));
    const drum = new THREE.Group();
    drum.position.z = -0.02;
    for (const s of [-1, 1]) {
      drum.add(K.disc(0.46, 0.035, { mat: brass, pos: [s * 0.21, 0, 0], rot: [0, 0, Math.PI / 2], seg: 32 }));
      drum.add(K.torus(0.44, 0.02, { mat: brass, pos: [s * 0.21, 0, 0], rot: [0, Math.PI / 2, 0], tubeSeg: 36 }));
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + 0.26;
        const sp = K.box(0.3, 0.045, 0.028, { mat: brass, pos: [s * 0.21, Math.cos(a) * 0.23, Math.sin(a) * 0.23], bevel: 0.007 });
        sp.rotation.x = -a;
        drum.add(sp);
      }
      drum.add(K.boltRing([s * 0.23, 0, 0], 0.38, 8, 0.018, steel, [s, 0, 0]));
    }
    drum.add(K.cyl(0.1, 0.1, 0.46, { mat: steel, rot: [0, 0, Math.PI / 2], seg: 16, chamfer: 0.012 }));
    for (let k = 0; k < 9; k++) {
      drum.add(K.torus(0.22 - k * 0.004, 0.018, { mat: rubber, pos: [0.07 - k * 0.015, 0, 0], rot: [0, Math.PI / 2, 0], tubeSeg: 26 }));
    }
    reel.add(drum);
    reel.add(K.cyl(0.025, 0.025, 0.74, { mat: steel, pos: [0, -0.38, -0.18], rot: [0, 0, Math.PI / 2], seg: 10, chamfer: 0.005 }));
    reel.add(K.box(0.09, 0.19, 0.09, { mat: darkSteel, pos: [0.17, -0.36, -0.18], bevel: 0.012 }));
    reel.add(K.torus(0.045, 0.014, { mat: brass, pos: [0.17, -0.42, -0.18], rot: [Math.PI / 2, 0, 0] }));
    reel.add(K.cyl(0.08, 0.08, 0.18, { mat: primer, pos: [-0.36, -0.26, 0.02], rot: [0, 0, Math.PI / 2], seg: 14, chamfer: 0.01 }));
    reel.add(K.chain([-0.26, -0.26, 0.02], [-0.07, -0.15, 0.02], 12, 0.022, darkSteel));
    reel.add(K.decal(0.32, 0.085, T.reel, { pos: [0.0, 0.28, 0.42] }));
    body.add(reel);
    // cables draped from the reel down to the hips
    for (const side of [-1, 1]) {
      body.add(K.hose([[side * 0.22, 1.86, -1.3], [side * 0.62, 1.9, -1.36], [side * 0.92, 1.5, -1.28], [side * 1.0, 1.1, -1.1], [side * 0.96, 0.66, -0.95]], 0.022, rubber, { segs: 34, ribs: 0 }));
      body.add(K.hose([[side * 0.22, 1.34, -1.3], [side * 0.7, 1.2, -1.22], [side * 0.95, 0.9, -1.02], [side * 0.88, 0.56, -0.8]], 0.018, rubber, { segs: 26, ribs: 0 }));
    }

    // ------------------------------------------------------------------ waist turret + tool arm
    const turret = new THREE.Group();
    turret.position.set(0, HULL_Y + 0.98, 0.34);
    turret.add(K.slewRing(0.29, 0.17, { mat: steel, boltMat: brass, bolts: 12 }));
    const turretBody = new THREE.Group();
    turretBody.position.y = 0.18;
    turretBody.add(K.box(0.42, 0.26, 0.38, { mat: slateDk, pos: [0, 0.1, 0], bevel: 0.028 }));
    turretBody.add(K.boltRow([-0.15, 0.235, 0.17], [0.15, 0.235, 0.17], 3, 0.02, steel, { normal: [0, 1, 0] }));
    const shoulder = new THREE.Group();
    shoulder.position.y = 0.3;
    shoulder.add(K.yoke({ width: 0.24, gap: 0.18, cheekT: 0.075, height: 0.34, mat: steel, pinMat: brass, pos: [0, 0.0, 0], pinR: 0.042 }));
    turretBody.add(shoulder);
    turret.add(turretBody);
    body.add(turret);

    const ARM1 = 0.78, ARM2 = 0.74;
    const armRoot = new THREE.Group();
    armRoot.position.y = 0.1;
    shoulder.add(armRoot);
    armRoot.add(K.cyl(0.075, 0.075, 0.14, { mat: primer, rot: [0, 0, Math.PI / 2], seg: 14, chamfer: 0.01 }));
    armRoot.add(limb(ARM1, 0.26, 0.2, 0.05, { mat: bone, lipMat: primer, frameMat: darkSteel, boltMat: steel }));
    armRoot.add(K.decal(0.24, 0.065, T.unit, { pos: [0, -ARM1 * 0.42, 0.09] }));
    const elbow = new THREE.Group();
    elbow.position.y = -ARM1;
    elbow.add(K.cyl(0.09, 0.09, 0.26, { mat: steel, rot: [0, 0, Math.PI / 2], seg: 16, chamfer: 0.01 }));
    elbow.add(K.boltRing([0.14, 0, 0], 0.062, 6, 0.016, brass, [1, 0, 0]));
    armRoot.add(elbow);
    const fore = new THREE.Group();
    elbow.add(fore);
    fore.add(limb(ARM2, 0.22, 0.15, 0.045, { mat: M.variant(bone, 21), lipMat: primer, frameMat: darkSteel, boltMat: steel }));
    fore.add(K.clevis({ size: 0.065, mat: steel, pinMat: brass, pos: [0.14, -0.42, -0.11], rot: [0.2, Math.PI / 2, 0] }));
    fore.add(K.decal(0.28, 0.075, T.name, { pos: [0, -ARM2 * 0.42, 0.082], opacity: 0.8 }));
    const wrist = new THREE.Group();
    wrist.position.y = -ARM2;
    wrist.add(K.cyl(0.062, 0.062, 0.14, { mat: primer, rot: [0, 0, Math.PI / 2], seg: 14, chamfer: 0.008 }));
    const wheel = new THREE.Group();
    wheel.position.set(0, -0.05, 0);
    wheel.add(brushHead({ steel, brass, bristle: darkSteel, guard: oxide }));
    wrist.add(wheel);
    wrist.add(K.decal(0.14, 0.045, T.hazard, { pos: [0, 0.02, 0.07] }));
    fore.add(wrist);
    const armRam = K.actuator({ a: [0.15, -0.06, -0.14], b: [0.15, -0.5, -0.12], bodyR: 0.038, rodR: 0.023, bodyLen: 0.38, mat: oxide, rodMat: chrome, capMat: brass });
    turretBody.add(armRam.group);
    turretBody.add(K.clevis({ size: 0.07, mat: steel, pinMat: brass, pos: [0.15, -0.02, -0.14], rot: [0.3, 0, 0] }));
    actuators.push(armRam);
    turretBody.add(K.hose([[0.1, 0.03, 0.13], [0.19, -0.02, 0.09], [0.15, -0.48, -0.05]], 0.014, rubber, { ribs: 0, segs: 20 }));

    // ------------------------------------------------------------------ work lamps on stalks
    const lampSpec = [
      { pos: [-0.44, HULL_Y + 1.0, -0.42], dir: [-0.36, 0.66, 0.5] },
      { pos: [0.46, HULL_Y + 0.98, -0.46], dir: [0.32, 0.62, 0.52] },
      { pos: [0.0, HULL_Y + 1.16, -0.94], dir: [0.03, 0.56, 0.62] },
    ];
    for (const L of lampSpec) {
      const g = new THREE.Group();
      const base = new THREE.Vector3(L.pos[0], L.pos[1], L.pos[2]);
      const d = new THREE.Vector3(L.dir[0], L.dir[1], L.dir[2]).normalize();
      const tip = base.clone().add(d.clone().multiplyScalar(0.5));
      g.add(K.cyl(0.04, 0.05, 0.09, { mat: darkSteel, pos: [base.x, base.y, base.z], seg: 10, chamfer: 0.007 }));
      g.add(K.boltRing([base.x, base.y + 0.045, base.z], 0.05, 4, 0.013, brass, [0, 1, 0]));
      const pts = [];
      for (let k = 0; k <= 4; k++) {
        const u = k / 4;
        pts.push([base.x + (tip.x - base.x) * u + Math.sin(u * Math.PI) * 0.025, base.y + (tip.y - base.y) * u, base.z + (tip.z - base.z) * u]);
      }
      g.add(K.hose(pts, 0.014, steel, { ribs: 0, segs: 18 }));
      const head = new THREE.Group();
      head.position.copy(tip);
      head.lookAt(tip.clone().add(d));
      head.add(K.cyl(0.075, 0.09, 0.12, { mat: primer, rot: [Math.PI / 2, 0, 0], seg: 14, chamfer: 0.009 }));
      head.add(K.disc(0.072, 0.018, { mat: lamp, pos: [0, 0, 0.062], rot: [Math.PI / 2, 0, 0], seg: 16 }));
      head.add(K.torus(0.08, 0.011, { mat: brass, pos: [0, 0, 0.055], rot: [Math.PI / 2, 0, 0], tubeSeg: 16 }));
      g.add(head);
      body.add(g);
    }

    // ------------------------------------------------------------------ sensor head
    const neck = new THREE.Group();
    neck.position.set(0, HULL_Y + 0.56, 0.9);
    neck.add(K.cyl(0.065, 0.085, 0.22, { mat: darkSteel, pos: [0, 0.09, 0.06], rot: [0.5, 0, 0], seg: 12, chamfer: 0.009 }));
    neck.add(K.trunnion({ r: 0.07, mat: steel, capMat: brass, pos: [0, 0.19, 0.16], rot: [0, Math.PI / 2, 0], bolts: 4 }));
    const head = new THREE.Group();
    head.position.set(0, 0.22, 0.2);
    head.add(K.cutPlate([[-0.19, -0.15], [0.19, -0.15], [0.02, 0.25]], 0.28, { mat: M.variant(slate, 55), rot: [Math.PI / 2, 0, 0], bevel: 0.015 }));
    head.add(K.cutPlate([[-0.16, -0.12], [0.16, -0.12], [0.02, 0.21]], 0.045, { mat: M.variant(slateDk, 57), pos: [0, 0, 0.12], rot: [Math.PI / 2, 0, 0], bevel: 0.011 }));
    head.add(K.cutPlate([[-0.085, 0.01], [0.085, 0.01], [0.0, 0.15]], 0.03, { mat: lamp, pos: [0, 0, 0.145], rot: [Math.PI / 2, 0, 0], bevel: 0.005 }));
    head.add(K.boltRow([-0.11, -0.035, 0.148], [0.11, -0.035, 0.148], 4, 0.015, brass, { normal: [0, 0, 1] }));
    head.add(K.cyl(0.014, 0.01, 0.32, { mat: darkSteel, pos: [-0.09, 0.26, -0.06], rot: [0.1, 0, 0.12], seg: 6, chamfer: 0.003 }));
    head.add(K.cyl(0.009, 0.007, 0.2, { mat: redLamp, pos: [0, 0.08, -0.15], rot: [Math.PI / 2, 0, 0], seg: 8, chamfer: 0.002 }));
    neck.add(head);
    body.add(neck);

    // ------------------------------------------------------------------ pose & motion
    const plants = [];
    const homeRest = [];
    for (const { side, i } of legs) {
      homeRest.push([side * FOOT[i][0], FOOT[i][1]]);
      const phase = i / 3 + (side > 0 ? 0 : 0.5);
      plants.push(new WorldPlant({ home: [side * FOOT[i][0], 0, FOOT[i][1]], cycle: 1.9, duty: 0.58, stepH: 0.185, stride: 0.72, phase: (phase % 1 + 1) % 1 }));
    }
    const spring = new ChassisSpring({ k: 150, damp: 15 });
    const state = { pose: 'idle', speed: 0, targetSpeed: 0, travel: 0, sink: 0, sinkTarget: 0, lift: 0, liftTarget: 0 };
    const poses = {
      idle: { speed: 0, sink: 0.0, lift: 0.0, sh: 0.46, el: -0.98, wr: 0.22, head: -0.2, brush: 2.4, turret: -0.14 },
      patrol: { speed: 1.05, sink: 0.03, lift: 0.0, sh: 0.42, el: -0.82, wr: 0.16, head: 0.05, brush: 1.4, turret: -0.06 },
      work: { speed: 0, sink: 0.44, lift: 0.5, sh: 1.84, el: -0.76, wr: 0.34, head: -0.66, brush: 15, turret: -0.2 },
      overdrive: { speed: 1.7, sink: 0.0, lift: 0.0, sh: 0.2, el: -0.56, wr: 0.08, head: 0.12, brush: 1.0, turret: 0.0 },
    };
    const cur = { sh: 0.46, el: -0.98, wr: 0.22, head: -0.2, brush: 2.4, turret: -0.14 };
    const startPos = root.position.clone();
    const R = 11;
    const tmp = new THREE.Vector3();
    const tmpT = new THREE.Vector3();
    const ear = new THREE.Vector3();
    const AXIS_X = new THREE.Vector3(1, 0, 0);
    const AXIS_Y = new THREE.Vector3(0, 1, 0);
    const LUG_KNEE = new THREE.Vector3(0.0, 0.05, -0.18);
    const LUG_THIGH = new THREE.Vector3(0.0, -0.42, -0.17);
    const LUG_SHIN = new THREE.Vector3(0.0, -0.32, -0.16);
    const rootQ = new THREE.Quaternion();
    const bodyQ = new THREE.Quaternion();
    const fullQ = new THREE.Quaternion();
    const invQ = new THREE.Quaternion();
    const bodyEuler = new THREE.Euler();
    const bodyWorld = new THREE.Vector3();
    const worldT = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    const homeWorld = new THREE.Vector3();
    const groundY = new Array(6).fill(0);
    const CY = Math.cos, SY = Math.sin;

    function setPose(name) {
      if (!poses[name]) return;
      state.pose = name;
      state.targetSpeed = poses[name].speed;
      state.sinkTarget = poses[name].sink;
      state.liftTarget = poses[name].lift;
    }
    setPose('idle');

    function update(dt, t) {
      const p = poses[state.pose];
      state.speed += (state.targetSpeed - state.speed) * Math.min(1, dt * 2.6);
      state.sink += (state.sinkTarget - state.sink) * Math.min(1, dt * 2.2);
      state.lift += (state.liftTarget - state.lift) * Math.min(1, dt * 2.2);
      spring.update(dt);
      const walking = state.speed > 0.05;
      if (state.speed > 0.02) {
        state.travel += state.speed * dt;
        root.position.set(startPos.x + Math.sin(state.travel / R) * R, 0, startPos.z + (Math.cos(state.travel / R) - 1) * R);
        root.rotation.y = state.travel / R + 0.55;
      }
      const yaw = root.rotation.y;
      fwd.set(SY(yaw), 0, CY(yaw));
      rootQ.setFromAxisAngle(AXIS_Y, yaw);

      // contrapposto at rest: weight settled back onto the middle pair with a slow breath
      const sway = Math.sin(t * 0.7), roll = Math.sin(t * 0.52 + 1.1);
      body.position.set((walking ? 0 : 0.035) + sway * 0.012, -state.sink + spring.y + sway * 0.01, walking ? 0 : -0.035);
      body.rotation.set((walking ? 0.03 : 0.012) + spring.pitch * 0.5, 0, roll * 0.01 + (walking ? 0 : 0.012));
      bodyEuler.set(body.rotation.x, body.rotation.y, body.rotation.z);
      bodyQ.setFromEuler(bodyEuler);
      fullQ.copy(rootQ).multiply(bodyQ);
      invQ.copy(fullQ).invert();
      bodyWorld.copy(body.position).applyQuaternion(rootQ).add(root.position);

      let landed = 0;
      legs.forEach(({ leg, liftRam, kneeRam, side, i }, k) => {
        const plant = plants[k];
        const hx = homeRest[k][0], hz = homeRest[k][1];
        homeWorld.set(hx * CY(yaw) + hz * SY(yaw) + root.position.x, 0, -hx * SY(yaw) + hz * CY(yaw) + root.position.z);
        const world = plant.update(t, homeWorld, fwd, walking ? state.speed : 0, dt);
        const lift = state.lift > 0.004 && i === 0 ? state.lift * (0.94 + 0.06 * Math.sin(t * 2.2 + k)) : 0;
        groundY[k] = lift;
        worldT.copy(world).sub(bodyWorld).applyQuaternion(invQ);
        worldT.y += lift;
        if (plant.landed) { landed++; plant.landed = false; }
        const { knee } = leg.solve(worldT, side * 0.05);
        solveShin(leg, worldT, knee);
        liftRam.a.set(archLug[k][0], archLug[k][1], archLug[k][2]);
        liftRam.b.copy(LUG_KNEE).applyQuaternion(leg.knee.quaternion).add(knee);
        kneeRam.a.copy(LUG_THIGH).applyQuaternion(leg.thigh.quaternion).add(leg.hipPos);
        kneeRam.b.copy(LUG_SHIN).applyQuaternion(leg.shin.quaternion).add(knee);
        liftRam.update();
        kneeRam.update();
      });
      if (landed) spring.kick(0.018 * landed);

      const k1 = Math.min(1, dt * 2.4), k2 = Math.min(1, dt * 5.0);
      if (walking) {
        cur.sh += (p.sh - cur.sh) * k1;
        cur.el += (p.el - cur.el) * k1;
        cur.wr += (p.wr - cur.wr) * k1;
        cur.head += (p.head - cur.head) * k1;
        cur.turret += (p.turret - cur.turret) * k1;
      } else {
        cur.sh += (p.sh + sway * 0.02 - cur.sh) * k1;
        cur.el += (p.el + sway * 0.03 - cur.el) * k1;
        cur.wr += (p.wr - cur.wr) * k1;
        cur.head += (p.head + Math.sin(t * 0.42) * 0.3 - cur.head) * Math.min(1, dt * 1.6);
        cur.turret += (p.turret + Math.sin(t * 0.3) * 0.12 - cur.turret) * Math.min(1, dt * 1.2);
      }
      turret.rotation.y = cur.turret;
      armRoot.rotation.x = cur.sh;
      elbow.rotation.x = cur.el;
      wrist.rotation.x = cur.wr + Math.sin(t * (state.pose === 'work' ? 1.8 : 0.6)) * (state.pose === 'work' ? 0.22 : 0.03);
      wheel.rotation.x += dt * cur.brush;
      cur.brush += (p.brush - cur.brush) * k2;
      // elbow ram follows the forearm ear
      ear.set(0.15, -0.42, -0.12).applyAxisAngle(AXIS_X, cur.el);
      ear.y -= ARM1;
      ear.applyAxisAngle(AXIS_X, cur.sh);
      ear.y += 0.1 + 0.3;
      armRam.b.copy(ear);
      armRam.update();
      neck.rotation.y = state.pose === 'work' ? -0.16 : Math.sin(t * 0.33) * 0.09;
      measureSlip();
    }

    function measureSlip() {
      legs.forEach(({ leg }, k) => { leg.foot.getWorldPosition(tmp); plants[k].measure(() => tmp); });
    }

    function telemetry() {
      let slip = 0, err = 0, reach = 0;
      legs.forEach(({ leg }, k) => {
        leg.foot.getWorldPosition(tmp);
        if (plants[k].planted) {
          slip = Math.max(slip, plants[k].slip);
          err = Math.max(err, Math.abs(tmp.y - ANKLE_H - groundY[k]));
        }
        reach = Math.max(reach, leg.reach);
      });
      return {
        footSlip: Number(slip.toFixed(5)), groundErr: Number(err.toFixed(5)), legReach: Number(reach.toFixed(3)),
        pistonOverlap: Number(Math.min(...actuators.map((a) => a.overlap)).toFixed(3)),
        speed: Number(state.speed.toFixed(3)),
      };
    }

    return {
      root, body, update, setPose, telemetry, measureSlip,
      poses: Object.keys(poses), shake: () => spring.jolt,
      parts: { legs, hull, turret, reel, plants },
    };
  },
};

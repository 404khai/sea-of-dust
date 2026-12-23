import * as THREE from 'three';
import * as K from '../engine/kit.js';
import * as M from '../engine/mat.js';
import { LegRig, FootPlant, ChassisSpring } from '../engine/rig.js';

// ============================================================================ silhouette lock
// SK-12 "Salt Ox" — four-legged pack hauler, 4.5 m to the stack cap, 6.6 m nose to hook.
// Read (front 3/4, low sun from the model's front-left):
//   * ONE long spine: a lofted box girder that runs the whole machine and necks down over the load,
//     with a transverse outrigger at each hip pair. The four legs hang off those outriggers, so the
//     machine reads as a frame with outriggers — not a body balanced on feet.
//   * two ochre cargo drums slung UNDER the girder in riveted cradle straps, bellies at 0.41 m: the
//     load is the lowest mass, which is why it looks like it cannot tip.
//   * S-curved legs: hip inboard at ±1.06, knee belled out past the flank on a sawhorse pole, foot
//     landing back outside the hip at ±1.84. 3.7 m between pads, so the daylight under the drums and
//     between the legs reads as silhouette, not shadow.
//   * a locomotive nose at the front: riveted smokebox door, louvred cheeks, one caged headlamp, a
//     raked stack. Rear: winch drum on the tail deck, fairlead roller, and the hook down in the dust.
// Proportion rules held: hip height 1.64 m = 36% of total; girder 4.55 m = 0.69x machine length;
// feet 1.18 m = 26% of height; drum diameter 0.90 m; thigh:shin = 1.12; cab 2.0 m = 0.45x total.
// ============================================================================

const TAU = Math.PI * 2;
const HIP_X = 1.06, HIP_Y = 1.64, HIP_FZ = 1.50, HIP_RZ = -1.50;
const L1 = 0.95, L2 = 0.85, ANKLE_H = 0.30;
const PIV = 1.64;                 // pitch pivot: the girder's centreline
const DECK_Y = 1.98;

// Decal canvases are painted once per module load and reused: rebuilding the design must not mint
// new textures, or the workshop's leak gate (texture count across six rebuilds) will drift.
let STENCILS = null;
function stencils() {
  if (STENCILS) return STENCILS;
  STENCILS = {
    unit: M.stencil('SK-12', { ink: '#22201a', w: 512, h: 160, font: '700 118px ui-monospace, monospace', wear: 0.35 }),
    name: M.stencil('SALT OX', { ink: '#cfc2a0', font: '700 92px ui-monospace, monospace', wear: 0.55, w: 512, h: 128 }),
    fleet: M.stencil('FLEET 9 · SALT PAN', { ink: '#241f16', font: '700 52px ui-monospace, monospace', wear: 0.6, w: 512, h: 96 }),
    noStep: M.stencil('NO STEP', { ink: '#8f2f1f', font: '700 86px ui-monospace, monospace', wear: 0.45 }),
    hyd: M.stencil('HYD 190', { ink: '#241f16', font: '700 64px ui-monospace, monospace', wear: 0.5, w: 512, h: 96 }),
    hazard: M.hazardTexture({ a: '#c1a03a', b: '#221c14', seed: 6 }),
  };
  return STENCILS;
}

// Annulus-sector strap: cradle bands round the cargo drums, pad caps on the pin bosses.
function strapArc(rIn, rOut, a0, a1, t, mat, pos = [0, 0, 0]) {
  const s = new THREE.Shape();
  s.absarc(0, 0, rOut, a0, a1, false);
  s.absarc(0, 0, rIn, a1, a0, true);
  const geo = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 24 });
  geo.translate(0, 0, -t / 2);
  geo.computeVertexNormals();
  return K.mesh(geo, mat, pos);
}

// Rivets round a cylinder whose axis is local +Z.
function rivetRingZ(r, z, n, size, mat, phase = 0) {
  const inst = new THREE.InstancedMesh(K.boltGeo(), mat, n);
  const q = new THREE.Quaternion(), m4 = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), p = new THREE.Vector3();
  const s3 = new THREE.Vector3(size, size, size);
  for (let i = 0; i < n; i++) {
    const a = phase + (i / n) * TAU;
    d.set(Math.cos(a), Math.sin(a), 0);
    q.setFromUnitVectors(up, d);
    p.set(Math.cos(a) * r, Math.sin(a) * r, z);
    m4.compose(p, q, s3);
    inst.setMatrixAt(i, m4);
  }
  inst.castShadow = true;
  inst.receiveShadow = true;
  return inst;
}

// Wide flat foot: a cleated pad, not a tyre. Built in ankle space, sole on y = 0 when the ankle sits
// at ANKLE_H (pad underside = -ANKLE_H).
function footPad(o) {
  const g = new THREE.Group();
  g.add(K.box(0.4, 0.24, 0.48, { mat: o.matB, pos: [0, -0.12, 0.02], bevel: 0.045 }));
  g.add(K.cyl(0.09, 0.09, 0.5, { mat: o.boltMat, pos: [0, -0.12, 0.02], rot: [0, 0, Math.PI / 2], seg: 12, chamfer: 0.008 }));
  for (const s of [-1, 1]) g.add(K.boltRing([s * 0.26, -0.12, 0.02], 0.085, 5, 0.026, o.boltMat, [s, 0, 0]));
  g.add(K.cutPlate(
    [[-0.33, 0.5], [0.33, 0.5], [0.42, 0.2], [0.38, -0.28], [0.22, -0.56], [-0.22, -0.56], [-0.38, -0.28], [-0.42, 0.2]],
    0.13, { mat: o.mat, rot: [Math.PI / 2, 0, 0], pos: [0, -0.19, 0.0], bevel: 0.022 }));
  g.add(K.box(0.58, 0.07, 0.46, { mat: o.matB, pos: [0, -0.10, -0.1], bevel: 0.018 }));
  g.add(K.boltRow([-0.22, -0.06, -0.18], [0.22, -0.06, -0.18], 3, 0.026, o.boltMat, [0, 1, 0]));
  for (let i = 0; i < 6; i++) {
    g.add(K.box(0.7 - i * 0.02, 0.05, 0.075, { mat: o.cleatMat, pos: [0, -0.272, 0.36 - i * 0.175], bevel: 0.008 }));
  }
  g.add(K.box(0.46, 0.07, 0.13, { mat: o.cleatMat, pos: [0, -0.25, 0.51], rot: [0.32, 0, 0], bevel: 0.01 }));
  g.add(K.box(0.34, 0.14, 0.16, { mat: o.boltMat, pos: [0, -0.19, -0.57], bevel: 0.016 }));
  return g;
}

// One limb segment: a forged loft in paint, lapped joint bands top and bottom.
// Stations run from the far end (y = -len) up to the joint (y = 0).
function limb(len, w0, d0, w1, d1, o) {
  const st = [
    { y: -len, hw: w1, hd: d1, n: 2.9 },
    { y: -len * 0.55, hw: (w0 + w1) * 0.5, hd: (d0 + d1) * 0.5, n: 3.0 },
    { y: -0.02, hw: w0, hd: d0, n: 3.1 },
  ];
  const g = new THREE.Group();
  g.add(K.loftBody(st, { mat: o.mat, segU: 26 }));
  g.add(K.girthBand(st, -len + 0.02, -len + 0.26, { mat: o.bandMat, lift: 0.024, thick: 0.05, gapTop: 0.014, gapBot: 0.01 }));
  g.add(K.girthBand(st, -0.26, -0.03, { mat: o.bandMat, lift: 0.024, thick: 0.055, gapTop: 0.01, gapBot: 0.016 }));
  g.add(K.boltRing([0, -len + 0.14, 0], (w1 + 0.03) * 0.84, 6, 0.026, o.boltMat, [0, 1, 0], 0.3));
  g.add(K.boltRing([0, -0.4, 0], (w0 + 0.05) * 0.84, 6, 0.03, o.boltMat, [0, 1, 0], 0.1));
  return g;
}

export default {
  id: 'saltox',
  code: 'SK-12',
  name: 'Salt Ox',
  role: 'Pack hauler · four-leg',
  hue: '96',
  view: { az: -44, el: 8, fov: 24, target: [0, 2.0, 0.1] },
  closeup: { az: -64, el: 4, fov: 20, target: [0.3, 2.25, 1.85] },

  build() {
    const T = stencils();
    const body = M.enamel(0x55605a, { seed: 9, chips: 1.05, rust: 0.65, rough: 0.70 });
    const bodyDk = M.enamel(0x444f4a, { seed: 17, chips: 0.9, rust: 0.7, rough: 0.72 });
    const bodyLt = M.enamel(0x67726a, { seed: 23, chips: 0.8, rust: 0.5, rough: 0.68 });
    const ochre = M.enamel(0xb17c46, { seed: 14, chips: 1.15, rust: 0.8, rough: 0.70 });
    const oxide = M.enamel(0x8a3a26, { seed: 22, chips: 0.8, rust: 0.95, rough: 0.70 });
    const steel = M.steel(0x53585c);
    const steelDk = M.steel(0x2a2d31, { rough: 0.5 });
    const steelLt = M.steel(0x6a6f73, { rough: 0.56 });
    const brass = M.brass();
    const chrome = M.chrome();
    const rubber = M.rubber();
    const lens = M.glow(0xffc06a, 1.1);

    const root = new THREE.Group();
    const bodyG = new THREE.Group();
    root.add(bodyG);
    const pivot = new THREE.Group();
    pivot.position.set(0, PIV, 0);
    bodyG.add(pivot);
    const rig = new THREE.Group();
    rig.position.set(0, -PIV, 0);
    pivot.add(rig);

    // ---------------------------------------------------------------- spine girder
    const BEAM_Z0 = -2.70;
    const SP = [
      { y: 0.00, hw: 0.38, hd: 0.24, n: 4.6 },
      { y: 0.40, hw: 0.52, hd: 0.30, n: 5.0 },
      { y: 0.95, hw: 0.60, hd: 0.39, n: 5.2 },
      { y: 1.72, hw: 0.64, hd: 0.41, n: 5.2 },
      { y: 2.55, hw: 0.56, hd: 0.32, n: 5.0 },
      { y: 3.30, hw: 0.63, hd: 0.40, n: 5.2 },
      { y: 4.10, hw: 0.60, hd: 0.36, n: 5.0 },
      { y: 4.55, hw: 0.50, hd: 0.30, n: 4.6 },
    ];
    const spine = new THREE.Group();
    spine.position.set(0, HIP_Y, BEAM_Z0);
    spine.rotation.x = Math.PI / 2;
    spine.add(K.loftBody(SP, { mat: steelDk, segU: 44 }));
    spine.add(K.girthBand(SP, 0.04, 0.86, { mat: M.variant(bodyDk, 3), lift: 0.04, thick: 0.055 }));
    spine.add(K.girthBand(SP, 0.92, 1.90, { mat: M.variant(body, 5), lift: 0.042, thick: 0.06 }));
    spine.add(K.girthBand(SP, 1.96, 2.98, { mat: M.variant(steel, 7), lift: 0.038, thick: 0.05 }));
    spine.add(K.girthBand(SP, 3.04, 4.04, { mat: M.variant(body, 11), lift: 0.042, thick: 0.06 }));
    spine.add(K.girthBand(SP, 4.10, 4.53, { mat: M.variant(oxide, 13), lift: 0.04, thick: 0.055 }));
    // top and bottom flanges: the girder reads as welded plate, not a casting
    spine.add(K.plate(1.36, 0.06, 4.5, { mat: M.variant(steel, 17), pos: [0, 0.425, 2.28], bevel: 0.012 }));
    spine.add(K.plate(1.1, 0.05, 4.3, { mat: M.variant(steelDk, 19), pos: [0, -0.36, 2.28], bevel: 0.01 }));
    for (const s of [-1, 1]) {
      for (const [y0, y1, hw] of [[0.9, 0.14, 0.55], [1.94, 1.02, 0.6], [3.02, 2.1, 0.56], [4.08, 3.4, 0.6]]) {
        spine.add(K.boltRow([s * hw, y0, 0.04], [s * hw, y1, 0.03], 5, 0.032, steelLt, [s, 0, 0]));
      }
      // web stiffeners where the girder necks down over the drums
      for (const y of [2.02, 2.55, 3.08]) {
        spine.add(K.cutPlate([[0, 0.24], [0.26, 0.0], [0, -0.22]], 0.04, { mat: M.variant(steelLt, 21), pos: [s * 0.565, y, 0], rot: [0, -s * Math.PI / 2, 0], bevel: 0.008 }));
      }
    }
    rig.add(spine);

    // walkway deck: treadplate, toe rails, NO STEP hatch
    rig.add(K.plate(1.3, 0.05, 1.5, { mat: M.variant(steel, 31), pos: [0, DECK_Y, -1.62], bevel: 0.012 }));
    rig.add(K.plate(1.3, 0.05, 1.1, { mat: M.variant(steel, 33), pos: [0, DECK_Y, 1.24], bevel: 0.012 }));
    // raised ridge over the waist: the spine of the spine
    rig.add(K.cutPlate([[-0.3, 1.24], [0.3, 1.24], [0.26, -1.06], [-0.26, -1.06]], 0.14, { mat: M.variant(bodyDk, 34), pos: [0, DECK_Y + 0.06, -0.3], rot: [Math.PI / 2, 0, 0], bevel: 0.02 }));
    rig.add(K.boltRow([-0.22, DECK_Y + 0.15, -1.0], [-0.22, DECK_Y + 0.15, 1.16], 7, 0.026, steelLt, [0, 1, 0]));
    rig.add(K.boltRow([0.22, DECK_Y + 0.15, -1.0], [0.22, DECK_Y + 0.15, 1.16], 7, 0.026, steelLt, [0, 1, 0]));
    for (const s of [-1, 1]) {
      rig.add(K.box(0.05, 0.1, 1.5, { mat: M.variant(bodyDk, s > 0 ? 35 : 39), pos: [s * 0.63, DECK_Y + 0.06, -1.62], bevel: 0.01 }));
      rig.add(K.boltRow([s * 0.63, DECK_Y + 0.11, -2.34], [s * 0.63, DECK_Y + 0.11, -0.9], 5, 0.024, steelLt, [0, 1, 0]));
    }
    rig.add(K.plate(0.56, 0.42, 0.04, { mat: M.variant(bodyDk, 37), pos: [0.26, DECK_Y + 0.04, -1.66], bevel: 0.012 }));
    rig.add(K.decal(0.42, 0.09, T.noStep, { pos: [0.26, DECK_Y + 0.065, -1.66], rot: [-Math.PI / 2, 0, 0] }));
    rig.add(K.boltRing([0.26, DECK_Y + 0.06, -1.66], 0.165, 6, 0.02, brass, [0, 1, 0]));

    // ---------------------------------------------------------------- locomotive nose
    const CAB_Z = 2.52;
    const CAB = [
      { y: 1.26, hw: 0.56, hd: 0.56, n: 3.6 },
      { y: 1.56, hw: 0.68, hd: 0.66, n: 3.8 },
      { y: 2.06, hw: 0.74, hd: 0.75, n: 4.2 },
      { y: 2.72, hw: 0.76, hd: 0.77, n: 4.4 },
      { y: 3.16, hw: 0.71, hd: 0.73, n: 4.2 },
      { y: 3.42, hw: 0.58, hd: 0.58, n: 3.4 },
      { y: 3.52, hw: 0.42, hd: 0.38, n: 2.8 },
    ];
    const cab = new THREE.Group();
    cab.position.set(0, 0, CAB_Z);
    cab.add(K.loftBody(CAB, { mat: steelDk, segU: 44 }));
    cab.add(K.girthBand(CAB, 1.34, 1.86, { mat: M.variant(oxide, 41), lift: 0.05, thick: 0.065 }));
    cab.add(K.girthBand(CAB, 1.92, 2.50, { mat: M.variant(body, 43), lift: 0.046, thick: 0.065 }));
    cab.add(K.girthBand(CAB, 2.56, 3.14, { mat: M.variant(bodyDk, 47), lift: 0.046, thick: 0.065 }));
    for (const s of [-1, 1]) {
      cab.add(K.boltRow([s * 0.77, 1.94, -0.34], [s * 0.77, 1.94, 0.5], 5, 0.03, steelLt, [s, 0, 0]));
      cab.add(K.boltRow([s * 0.75, 2.56, -0.34], [s * 0.75, 2.56, 0.52], 5, 0.03, steelLt, [s, 0, 0]));
    }
    // roof: two lapped plates with an eave lip, a hatch, a vent
    cab.add(K.cutPlate([[-0.6, 0.5], [0.6, 0.5], [0.54, -0.56], [-0.54, -0.56]], 0.08,
      { mat: M.variant(steel, 53), pos: [0, 3.52, 0.0], rot: [Math.PI / 2, 0, 0], bevel: 0.018 }));
    cab.add(K.cutPlate([[-0.5, 0.42], [0.5, 0.42], [0.44, -0.48], [-0.44, -0.48]], 0.065,
      { mat: M.variant(bodyDk, 57), pos: [0, 3.59, 0.0], rot: [Math.PI / 2, 0, 0], bevel: 0.016 }));
    cab.add(K.boltRow([-0.4, 3.63, -0.32], [-0.4, 3.63, 0.32], 3, 0.024, steelLt, [0, 1, 0]));
    cab.add(K.boltRow([0.4, 3.63, -0.32], [0.4, 3.63, 0.32], 3, 0.024, steelLt, [0, 1, 0]));
    const dome = new THREE.Group();
    dome.position.set(0.24, 3.52, -0.08);
    dome.add(K.cyl(0.16, 0.19, 0.16, { mat: M.variant(body, 60), seg: 18, chamfer: 0.016 }));
    dome.add(K.cyl(0.14, 0.16, 0.06, { mat: brass, pos: [0, 0.1, 0], seg: 18, chamfer: 0.01 }));
    dome.add(K.boltRing([0, 0.02, 0], 0.2, 8, 0.022, steelLt, [0, 1, 0]));
    dome.add(K.cyl(0.03, 0.03, 0.1, { mat: brass, pos: [0, 0.16, 0], seg: 8, chamfer: 0.005 }));
    cab.add(dome);
    // smokebox door: bolted disc, dog clamps, central dart
    const smokebox = new THREE.Group();
    smokebox.position.set(0, 2.3, 0.8);
    smokebox.add(K.cyl(0.48, 0.48, 0.09, { mat: M.variant(bodyDk, 61), rot: [Math.PI / 2, 0, 0], seg: 30, chamfer: 0.02 }));
    smokebox.add(K.boltRing([0, 0, 0.06], 0.41, 18, 0.031, steelLt, [0, 0, 1]));
    smokebox.add(K.cyl(0.1, 0.1, 0.14, { mat: brass, pos: [0, 0, 0.09], rot: [Math.PI / 2, 0, 0], seg: 12, chamfer: 0.012 }));
    smokebox.add(K.box(0.38, 0.055, 0.05, { mat: brass, pos: [0, 0, 0.14], bevel: 0.01 }));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4;
      smokebox.add(K.box(0.125, 0.05, 0.06, { mat: steelLt, pos: [Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0.09], rot: [0, 0, a + 1.57], bevel: 0.008 }));
    }
    cab.add(smokebox);
    // caged headlamp above the door
    const lamp = new THREE.Group();
    lamp.position.set(0, 3.04, 0.86);
    lamp.add(K.cyl(0.19, 0.17, 0.2, { mat: steel, rot: [Math.PI / 2, 0, 0], seg: 22, chamfer: 0.018 }));
    lamp.add(K.boltRing([0, 0, 0.1], 0.2, 8, 0.024, brass, [0, 0, 1]));
    lamp.add(K.disc(0.145, 0.045, { mat: lens, pos: [0, 0, 0.115], rot: [Math.PI / 2, 0, 0], seg: 20 }));
    lamp.add(K.torus(0.165, 0.013, { mat: steelDk, pos: [0, 0, 0.17], tubeSeg: 22, radialSeg: 5 }));
    for (const x of [-0.085, 0, 0.085]) lamp.add(K.cyl(0.01, 0.01, 0.33, { mat: steelDk, pos: [x, 0, 0.17], seg: 6, chamfer: 0.003 }));
    lamp.add(K.box(0.25, 0.026, 0.07, { mat: steelDk, pos: [0, 0.16, 0.17], bevel: 0.006 }));
    lamp.add(K.cutPlate([[-0.25, 0.05], [0.25, 0.05], [0.17, -0.05], [-0.17, -0.05]], 0.085,
      { mat: M.variant(bodyDk, 67), pos: [0, 0.22, 0.04], rot: [0.28, 0, 0], bevel: 0.012 }));
    cab.add(lamp);
    cab.add(K.box(0.2, 0.1, 0.26, { mat: steelDk, pos: [0, 2.98, 0.66], bevel: 0.014 }));
    cab.add(K.box(0.1, 0.16, 0.1, { mat: steelDk, pos: [0, 3.06, 0.7], bevel: 0.012 }));
    for (const s of [-1, 1]) {
      // louvred cheek + recess + conduit + door + handrail + step
      cab.add(K.box(0.12, 0.48, 0.56, { mat: steelDk, pos: [s * 0.73, 2.26, 0.06], bevel: 0.016 }));
      cab.add(K.louver(0.5, 0.42, 0.12, { mat: steelLt, frameMat: steelDk, pos: [s * 0.81, 2.26, 0.06], rot: [0, s * Math.PI / 2, 0], slats: 6, tilt: 0.6 }));
      cab.add(K.cyl(0.032, 0.032, 1.1, { mat: brass, pos: [s * 0.79, 2.4, 0.42], rot: [0.06, 0, s * 0.05], seg: 10, chamfer: 0.006 }));
      cab.add(K.torus(0.07, 0.018, { mat: steelDk, pos: [s * 0.79, 2.74, 0.41], rot: [Math.PI / 2, 0, 0], tubeSeg: 12, radialSeg: 5 }));
      cab.add(K.torus(0.07, 0.018, { mat: steelDk, pos: [s * 0.81, 2.06, 0.39], rot: [Math.PI / 2, 0, 0], tubeSeg: 12, radialSeg: 5 }));
      cab.add(K.box(0.1, 0.05, 0.05, { mat: brass, pos: [s * 0.86, 1.94, 0.4], bevel: 0.008 }));
      cab.add(K.plate(0.38, 0.42, 0.045, { mat: M.variant(bodyLt, s > 0 ? 69 : 71), pos: [s * 0.71, 2.76, 0.28], rot: [0, s * Math.PI / 2, 0], bevel: 0.014 }));
      cab.add(K.box(0.05, 0.15, 0.05, { mat: brass, pos: [s * 0.75, 2.74, 0.13], bevel: 0.008 }));
      cab.add(K.cyl(0.019, 0.019, 0.7, { mat: brass, pos: [s * 0.6, 2.48, 0.6], rot: [0.1, 0, 0], seg: 8, chamfer: 0.004 }));
      for (const yy of [2.18, 2.76]) cab.add(K.box(0.05, 0.05, 0.1, { mat: steelDk, pos: [s * 0.6, yy, 0.55], bevel: 0.008 }));
      cab.add(K.box(0.19, 0.035, 0.1, { mat: steelDk, pos: [s * 0.66, 1.62, 0.38], bevel: 0.008 }));
    }
    cab.add(K.decal(0.44, 0.135, T.unit, { pos: [0, 3.07, 0.63] }));
    cab.add(K.decal(0.36, 0.07, T.fleet, { pos: [0, 2.92, 0.645] }));
    cab.add(K.decal(0.48, 0.115, T.name, { pos: [0.78, 2.1, -0.14], rot: [0, Math.PI / 2, 0] }));
    cab.add(K.decal(0.62, 0.115, T.hazard, { pos: [0, 1.56, 0.73], opacity: 0.85 }));
    cab.add(K.decal(0.42, 0.095, T.unit, { pos: [-0.78, 2.1, -0.14], rot: [0, -Math.PI / 2, 0] }));
    rig.add(cab);
    // buffer beam: closes the front of the frame and gives the nose something to sit on
    rig.add(K.box(1.66, 0.2, 0.22, { mat: M.variant(steelDk, 121), pos: [0, 1.46, 2.0], bevel: 0.02 }));
    rig.add(K.boltRow([-0.7, 1.55, 2.12], [0.7, 1.55, 2.12], 6, 0.03, steelLt, [0, 0, 1]));
    for (const s of [-1, 1]) {
      rig.add(K.cyl(0.11, 0.11, 0.2, { mat: M.variant(oxide, 123), pos: [s * 0.6, 1.46, 2.13], rot: [Math.PI / 2, 0, 0], seg: 16, chamfer: 0.016 }));
      rig.add(K.disc(0.15, 0.05, { mat: steel, pos: [s * 0.6, 1.46, 2.25], rot: [Math.PI / 2, 0, 0], seg: 16 }));
      // neck gusset tying the cab skirt down onto the girder
      rig.add(K.cutPlate([[0, 0.4], [0.44, 0.34], [0.5, -0.06], [0.02, -0.1]], 0.05,
        { mat: M.variant(bodyDk, s > 0 ? 125 : 129), pos: [s * 0.62, 1.62, 1.9], rot: [0, -s * Math.PI / 2, 0], bevel: 0.01 }));
    }

    // ---------------------------------------------------------------- cargo drums (slung under the girder)
    const RD = 0.45, DLEN = 2.1, DX = 0.64, DY = 0.86;
    const drumGroups = [];
    for (const s of [-1, 1]) {
      const dg = new THREE.Group();
      dg.position.set(s * DX, DY, 0.02);
      for (const z of [-0.72, 0.72]) {
        dg.add(strapArc(RD + 0.012, RD + 0.07, s > 0 ? -2.65 : 0.49, s > 0 ? 1.57 : 4.71, 0.12, M.variant(steel, 73), [0, 0, z]));
        dg.add(K.box(0.12, 0.2, 0.14, { mat: steelDk, pos: [0, RD - 0.04, z], bevel: 0.014 }));
        dg.add(K.boltRow([-0.05, RD - 0.04, z + 0.08], [0.05, RD - 0.04, z + 0.08], 2, 0.03, brass, [0, 0, 1]));
        dg.add(K.box(0.085, 0.12, 0.085, { mat: brass, pos: [s * 0.48, -0.16, z], bevel: 0.012 }));
      }
      const drum = new THREE.Group();
      drum.add(K.cyl(RD, RD, DLEN, { mat: M.variant(ochre, s > 0 ? 77 : 83), rot: [Math.PI / 2, 0, 0], seg: 30, chamfer: 0.03 }));
      for (const z of [-DLEN / 2 + 0.035, DLEN / 2 - 0.035]) {
        drum.add(K.disc(RD - 0.04, 0.07, { mat: M.variant(ochre, 87), pos: [0, 0, z], rot: [Math.PI / 2, 0, 0], seg: 26 }));
        drum.add(rivetRingZ(RD - 0.1, z * 1.03, 16, 0.046, steel, 0.1));
        drum.add(K.torus(RD - 0.006, 0.027, { mat: steel, pos: [0, 0, z * 0.98], tubeSeg: 26, radialSeg: 6 }));
      }
      for (const z of [-0.68, -0.23, 0.23, 0.68]) {
        drum.add(K.torus(RD + 0.002, 0.029, { mat: M.variant(steel, 91 + ((z * 10) | 0)), pos: [0, 0, z], tubeSeg: 26, radialSeg: 6 }));
        drum.add(rivetRingZ(RD + 0.006, z + 0.053, 14, 0.039, brass, 0.22));
      }
      drum.add(rivetRingZ(RD + 0.008, -0.02, 14, 0.039, brass, 0.05));
      drum.add(K.cyl(0.075, 0.075, 0.1, { mat: brass, pos: [s * 0.32, 0.3, 0.44], rot: [0.35, 0, s * 0.55], seg: 12, chamfer: 0.012 }));
      drum.add(K.decal(0.52, 0.13, T.name, { pos: [0, 0.03, DLEN / 2 - 0.02] }));
      drum.add(K.decal(0.3, 0.075, T.hyd, { pos: [0, -0.21, DLEN / 2 - 0.02] }));
      dg.add(drum);
      rig.add(dg);
      drumGroups.push({ group: dg, drum, s });
    }
    // cradle girders under the waist that the straps hang from
    for (const z of [-0.7, 0.74]) {
      rig.add(K.box(1.9, 0.12, 0.18, { mat: M.variant(steel, 93), pos: [0, 1.34, z], bevel: 0.016 }));
      for (const s of [-1, 1]) rig.add(K.boltRing([s * 0.86, 1.34, z], 0.065, 4, 0.026, brass, [s, 0, 0]));
    }

    // ---------------------------------------------------------------- rear winch on the tail deck
    // platform cantilevered off the girder tail, with gussets down to the last bay
    rig.add(K.plate(0.94, 0.05, 1.0, { mat: M.variant(steel, 95), pos: [0, 1.97, -2.72], bevel: 0.012 }));
    for (const s of [-1, 1]) {
      rig.add(K.box(0.06, 0.3, 0.9, { mat: M.variant(steelDk, s > 0 ? 96 : 98), pos: [s * 0.42, 1.83, -2.72], bevel: 0.012 }));
      rig.add(K.boltRow([s * 0.46, 1.86, -3.1], [s * 0.46, 1.86, -2.34], 4, 0.026, steelLt, [s, 0, 0]));
    }
    // rear bumper beam closing the frame
    rig.add(K.box(1.5, 0.18, 0.2, { mat: M.variant(steelDk, 100), pos: [0, 1.44, -2.62], bevel: 0.02 }));
    for (const s of [-1, 1]) rig.add(K.cyl(0.09, 0.09, 0.16, { mat: M.variant(oxide, 102), pos: [s * 0.5, 1.44, -2.72], rot: [Math.PI / 2, 0, 0], seg: 14, chamfer: 0.014 }));
    const winch = new THREE.Group();
    winch.position.set(0, 1.99, -2.78);
    for (const s of [-1, 1]) {
      winch.add(K.cutPlate([[-0.36, 0.42], [0.36, 0.4], [0.4, -0.1], [-0.4, -0.14]], 0.075,
        { mat: M.variant(bodyDk, s > 0 ? 97 : 99), pos: [s * 0.33, 0.2, 0.06], rot: [0, Math.PI / 2, 0], bevel: 0.016 }));
      winch.add(K.boltRow([s * 0.37, 0.44, -0.24], [s * 0.37, 0.44, 0.32], 4, 0.028, steelLt, [s, 0, 0]));
      winch.add(K.box(0.12, 0.1, 0.34, { mat: steelDk, pos: [s * 0.33, 0.02, 0.06], bevel: 0.014 }));
    }
    winch.add(K.box(0.78, 0.1, 0.14, { mat: steelDk, pos: [0, 0.6, 0.06], bevel: 0.016 }));
    // cable drum across the cheeks, flanged, with the rope wound on and a ratchet wheel
    const cableDrum = new THREE.Group();
    cableDrum.position.set(0, 0.36, 0.06);
    cableDrum.add(K.cyl(0.17, 0.17, 0.54, { mat: steelDk, rot: [0, 0, Math.PI / 2], seg: 20, chamfer: 0.018 }));
    for (const s of [-1, 1]) {
      cableDrum.add(K.disc(0.26, 0.045, { mat: M.variant(oxide, 101), pos: [s * 0.27, 0, 0], rot: [0, 0, Math.PI / 2], seg: 22 }));
      cableDrum.add(K.boltRing([s * 0.3, 0, 0], 0.18, 8, 0.022, brass, [s, 0, 0]));
    }
    for (let i = 0; i < 5; i++) {
      cableDrum.add(K.torus(0.178 + i * 0.008, 0.019, { mat: steelDk, pos: [0, 0, -0.16 + i * 0.08], rot: [0, Math.PI / 2, 0], tubeSeg: 18, radialSeg: 5 }));
    }
    const ratchet = new THREE.Group();
    ratchet.position.set(0.32, 0, 0);
    ratchet.add(K.disc(0.21, 0.045, { mat: steel, rot: [0, 0, Math.PI / 2], seg: 24 }));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      ratchet.add(K.box(0.045, 0.045, 0.055, { mat: steel, pos: [0.014, Math.cos(a) * 0.2, Math.sin(a) * 0.2], rot: [-a, 0, 0], bevel: 0.005 }));
    }
    cableDrum.add(ratchet);
    winch.add(cableDrum);
    winch.add(K.cyl(0.038, 0.038, 0.8, { mat: chrome, pos: [0, 0.36, 0.06], rot: [0, 0, Math.PI / 2], seg: 10, chamfer: 0.005 }));
    winch.add(K.cutPlate([[-0.045, 0.1], [0.045, 0.1], [0.035, -0.08], [-0.055, -0.1]], 0.045, { mat: steel, pos: [0.36, 0.56, 0.1], rot: [0, Math.PI / 2, 0], bevel: 0.008 }));
    winch.add(K.cyl(0.016, 0.016, 0.26, { mat: steelDk, pos: [0.4, 0.68, 0.14], rot: [0, 0, 0.5], seg: 8, chamfer: 0.003 }));
    // fairlead roller and the rope leaving the drum
    winch.add(K.disc(0.075, 0.14, { mat: brass, pos: [0, 0.4, 0.36], rot: [0, 0, Math.PI / 2], seg: 14 }));
    for (const s of [-1, 1]) winch.add(K.box(0.05, 0.2, 0.1, { mat: steelDk, pos: [s * 0.1, 0.4, 0.36], bevel: 0.01 }));
    rig.add(winch);
    rig.add(K.plate(0.62, 0.16, 0.04, { mat: M.variant(bodyDk, 105), pos: [0, 1.28, -2.73], bevel: 0.01 }));
    rig.add(K.decal(0.5, 0.1, T.hazard, { pos: [0, 1.28, -2.75], rot: [0, 0, 0], opacity: 0.8 }));
    // rope: off the drum, over the fairlead, down to the hook in the dust
    rig.add(K.hose([[0.0, 2.34, -2.78], [0.0, 2.34, -3.06], [0.0, 2.2, -3.16], [0.0, 1.2, -3.3], [0.0, 0.52, -3.38]], 0.024, steelDk, { ribs: 0, segs: 34 }));
    const hook = new THREE.Group();
    hook.position.set(0.0, 0.0, -3.4);
    hook.add(K.chain([0, 0.52, 0], [0, 0.34, -0.01], 4, 0.044, steel));
    hook.add(K.box(0.23, 0.19, 0.25, { mat: M.variant(oxide, 103), pos: [0, 0.22, 0], bevel: 0.028 }));
    hook.add(K.boltRing([0, 0.31, 0], 0.1, 5, 0.026, brass, [0, 1, 0]));
    hook.add(K.mesh(new THREE.TorusGeometry(0.18, 0.052, 7, 20, Math.PI * 1.45), steel, [0, 0.11, -0.07], [0, Math.PI / 2, -0.6]));
    hook.add(K.cutPlate([[-0.02, -0.05], [0.05, -0.02], [0.03, -0.19], [-0.13, -0.15], [-0.06, -0.06]], 0.075, { mat: steel, pos: [0, 0.09, 0.11], rot: [Math.PI / 2, 0.3, 0], bevel: 0.01 }));
    rig.add(hook);

    // ---------------------------------------------------------------- outriggers, hips, pack saddles
    for (const hz of [HIP_FZ, HIP_RZ]) {
      // transverse outrigger beam: the spine carries the legs through this
      rig.add(K.box(2.26, 0.28, 0.4, { mat: M.variant(steel, hz > 0 ? 107 : 109), pos: [0, HIP_Y + 0.02, hz], bevel: 0.03 }));
      rig.add(K.boltRow([-1.0, HIP_Y + 0.18, hz + 0.0], [1.0, HIP_Y + 0.18, hz], 8, 0.032, steelLt, [0, 1, 0]));
      for (const s of [-1, 1]) {
        rig.add(K.cutPlate([[0, 0.2], [0.42, 0.02], [0.36, -0.16], [0, -0.12]], 0.05,
          { mat: M.variant(bodyDk, (s * 5 + hz) | 0), pos: [s * 0.66, HIP_Y - 0.02, hz + (s > 0 ? 0.21 : -0.21)], rot: [0, s > 0 ? 0 : Math.PI, 0], bevel: 0.01 }));
        // pack saddle: three lapped pads on the outrigger top, tilted outboard, with a rolled lip
        const sad = new THREE.Group();
        sad.position.set(s * 1.08, HIP_Y + 0.26, hz);
        sad.rotation.z = -s * 0.38;
        rig.add(K.cutPlate([[0, 0.16], [0.3, 0.02], [0, -0.26]], 0.05,
          { mat: M.variant(bodyDk, (s * 23 + hz) | 0), pos: [s * 0.92, HIP_Y + 0.12, hz - 0.22], rot: [0, -s * Math.PI / 2, 0], bevel: 0.008 }));
        for (let i = 0; i < 3; i++) {
          sad.add(K.cutPlate([[-0.46 + i * 0.05, 0.52 - i * 0.05], [0.46 - i * 0.05, 0.52 - i * 0.05], [0.41 - i * 0.05, -0.52 + i * 0.05], [-0.41 + i * 0.05, -0.52 + i * 0.05]],
            0.045, { mat: M.variant(i === 1 ? bodyDk : body, (s * 17 + hz * 3 + i * 7) | 0), pos: [0, i * 0.05, 0], rot: [Math.PI / 2, 0, 0], bevel: 0.012 }));
          sad.add(K.boltRow([-0.3 + i * 0.05, 0.06 + i * 0.05, 0.32 - i * 0.05], [0.3 - i * 0.05, 0.06 + i * 0.05, 0.32 - i * 0.05], 4, 0.024, steelLt, [0, 1, 0]));
        }
        sad.add(K.box(0.9, 0.06, 0.07, { mat: M.variant(bodyDk, 114), pos: [0, 0.13, 0.5], bevel: 0.01 }));
        sad.add(K.box(0.9, 0.06, 0.07, { mat: M.variant(bodyDk, 115), pos: [0, 0.13, -0.5], bevel: 0.01 }));
        rig.add(sad);
        // pack strap down the outside of the hip to a brass buckle
        rig.add(K.box(0.05, 0.52, 0.16, { mat: M.variant(bodyDk, 113), pos: [s * 1.24, HIP_Y - 0.12, hz], bevel: 0.01 }));
        rig.add(K.box(0.09, 0.1, 0.2, { mat: brass, pos: [s * 1.26, HIP_Y - 0.38, hz], bevel: 0.014 }));
      }
    }
    for (const s of [-1, 1]) for (const hz of [HIP_FZ, HIP_RZ]) {
      rig.add(K.cyl(0.27, 0.27, 0.5, { mat: M.variant(oxide, 117), pos: [s * HIP_X, HIP_Y, hz], rot: [0, 0, Math.PI / 2], seg: 22, chamfer: 0.03 }));
      rig.add(K.disc(0.29, 0.06, { mat: M.variant(oxide, 119), pos: [s * 1.32, HIP_Y, hz], rot: [0, 0, Math.PI / 2], seg: 20 }));
      rig.add(K.boltRing([s * 1.35, HIP_Y, hz], 0.2, 8, 0.03, brass, [s, 0, 0]));
      rig.add(K.cyl(0.07, 0.07, 0.1, { mat: brass, pos: [s * 1.36, HIP_Y, hz], rot: [0, 0, Math.PI / 2], seg: 12, chamfer: 0.008 }));
      rig.add(K.box(0.19, 0.22, 0.19, { mat: steelDk, pos: [s * 0.98, HIP_Y + 0.26, hz - 0.34], bevel: 0.018 }));
      rig.add(K.clevis({ size: 0.12, mat: steelLt, pinMat: brass, pos: [s * 0.98, HIP_Y + 0.19, hz - 0.34], rot: [0, 0, s * 0.2] }));
    }

    // ---------------------------------------------------------------- exhaust stack (raked back)
    const stack = new THREE.Group();
    stack.position.set(-0.34, 3.48, 2.1);
    stack.rotation.x = -0.34;
    stack.add(K.cyl(0.15, 0.21, 1.12, { mat: M.variant(steelDk, 139), seg: 18, chamfer: 0.024 }));
    stack.add(K.cyl(0.245, 0.255, 0.12, { mat: brass, pos: [0, 0.16, 0], seg: 18, chamfer: 0.012 }));
    stack.add(K.cyl(0.26, 0.26, 0.07, { mat: brass, pos: [0, -0.38, 0], seg: 18, chamfer: 0.01 }));
    stack.add(K.cyl(0.24, 0.08, 0.16, { mat: steelDk, pos: [0, 0.58, 0], seg: 18, chamfer: 0.014 }));
    stack.add(K.disc(0.215, 0.03, { mat: steelDk, pos: [0.05, 0.69, 0.02], rot: [0.14, 0, 0.2], seg: 16 }));
    stack.add(K.decal(0.34, 0.085, T.hazard, { pos: [-0.22, -0.04, 0], rot: [0, -Math.PI / 2, 0], opacity: 0.8 }));
    rig.add(stack);
    rig.add(K.box(0.26, 0.09, 0.22, { mat: steelDk, pos: [-0.34, 3.4, 2.14], bevel: 0.014 }));
    rig.add(K.spring([-0.2, 3.72, 2.16], [-0.5, 3.54, 2.1], 0.016, 0.044, 4, chrome));

    // ---------------------------------------------------------------- side kit: tank, toolbox, ladder, hoses
    const tank = new THREE.Group();
    tank.position.set(-0.72, 1.4, -1.86);
    tank.rotation.z = Math.PI / 2;
    tank.add(K.cyl(0.2, 0.2, 0.72, { mat: M.variant(bodyLt, 149), seg: 18, chamfer: 0.02 }));
    tank.add(K.disc(0.21, 0.04, { mat: steelDk, pos: [0, 0.36, 0], seg: 18 }));
    tank.add(K.cyl(0.046, 0.046, 0.1, { mat: brass, pos: [0, 0.41, 0.05], seg: 10, chamfer: 0.006 }));
    rig.add(tank);
    for (const z of [-1.54, -2.18]) rig.add(K.box(0.32, 0.08, 0.09, { mat: steelDk, pos: [-0.79, 1.34, z], bevel: 0.012 }));
    rig.add(K.hose([[-0.44, 1.5, -2.02], [-0.62, 1.36, -1.4], [-0.54, 1.4, -0.8], [-0.46, 1.56, -0.34]], 0.03, rubber));

    const boxR = new THREE.Group();
    boxR.position.set(0.74, 1.36, -1.86);
    boxR.add(K.box(0.36, 0.34, 0.64, { mat: M.variant(bodyDk, 151), bevel: 0.026 }));
    boxR.add(K.plate(0.38, 0.66, 0.04, { mat: M.variant(bodyLt, 157), pos: [0, 0.18, 0], rot: [Math.PI / 2, 0, 0], bevel: 0.012 }));
    boxR.add(K.boltRow([-0.14, 0.2, -0.26], [0.14, 0.2, -0.26], 3, 0.024, steelLt, [0, 1, 0]));
    boxR.add(K.box(0.07, 0.09, 0.04, { mat: brass, pos: [0, 0.04, 0.32], bevel: 0.006 }));
    rig.add(boxR);
    const lad = new THREE.Group();
    lad.position.set(0.6, 1.3, 1.68);
    for (const s of [-1, 1]) lad.add(K.cyl(0.02, 0.02, 0.9, { mat: steelLt, pos: [0, 0.42, s * 0.15], seg: 8, chamfer: 0.004 }));
    for (let i = 0; i < 4; i++) lad.add(K.box(0.04, 0.03, 0.3, { mat: steelDk, pos: [0, 0.08 + i * 0.21, 0], bevel: 0.005 }));
    for (const yy of [0.04, 0.82]) lad.add(K.box(0.16, 0.05, 0.06, { mat: steelDk, pos: [-0.06, yy, 0], bevel: 0.008 }));
    rig.add(lad);
    rig.add(K.hose([[0.42, 1.86, 1.2], [0.58, 1.6, 1.36], [0.62, 1.4, 1.04], [0.48, 1.3, 0.76]], 0.024, rubber));

    // ---------------------------------------------------------------- legs
    const legs = [];
    for (const side of [-1, 1]) {
      for (const hz of [HIP_FZ, HIP_RZ]) {
        const leg = new LegRig({ hip: [side * HIP_X, HIP_Y, hz], l1: L1, l2: L2, side, pole: [side * 0.72, 0, 0.6], ankleH: ANKLE_H });
        leg.thigh.add(limb(L1, 0.35, 0.32, 0.24, 0.23,
          { mat: M.variant(body, (side * 3 + hz) | 0), bandMat: M.variant(bodyDk, (side * 5 + hz * 7) | 0), boltMat: steelLt }));
        leg.thigh.add(K.cyl(0.16, 0.16, 0.4, { mat: M.variant(oxide, 163), pos: [0, -0.03, 0.04], rot: [0, 0, Math.PI / 2], seg: 16, chamfer: 0.02 }));
        leg.thigh.add(K.boltRing([side * 0.21, -0.03, 0.04], 0.12, 6, 0.024, brass, [side, 0, 0]));
        leg.thigh.add(K.decal(0.17, 0.052, T.unit, { pos: [0, -L1 * 0.45, 0.215] }));
        leg.thigh.add(K.clevis({ size: 0.095, mat: steelLt, pinMat: brass, pos: [side * 0.15, -0.62, -0.225], rot: [Math.PI / 2, 0, 0] }));
        leg.thigh.add(K.cyl(0.2, 0.2, 0.44, { mat: M.variant(oxide, 167), pos: [0, -L1, 0.01], rot: [0, 0, Math.PI / 2], seg: 18, chamfer: 0.022 }));
        for (const k of [-1, 1]) leg.thigh.add(K.disc(0.175, 0.035, { mat: steelDk, pos: [k * 0.23, -L1, 0.01], rot: [0, 0, Math.PI / 2], seg: 16 }));
        leg.shin.add(limb(L2, 0.25, 0.23, 0.16, 0.16,
          { mat: M.variant(bodyDk, (side * 9 + hz) | 0), bandMat: M.variant(body, (side * 2 + hz * 3) | 0), boltMat: steelLt }));
        leg.shin.add(K.cutPlate([[-0.2, 0.1], [0.2, 0.1], [0.23, -0.16], [0, -0.3], [-0.23, -0.16]], 0.07,
          { mat: M.variant(oxide, 173), pos: [0, 0.03, 0.21], bevel: 0.016 }));
        leg.shin.add(K.clevis({ size: 0.085, mat: steelLt, pinMat: brass, pos: [side * 0.1, -0.4, -0.21], rot: [-Math.PI / 2, 0, 0] }));
        leg.shin.add(K.cyl(0.05, 0.05, 0.44, { mat: steelDk, pos: [0, -L2 * 0.64, -0.23], seg: 10, chamfer: 0.008 }));
        leg.shin.add(K.cyl(0.026, 0.026, 0.26, { mat: chrome, pos: [0, -L2 * 0.32, -0.23], seg: 8, chamfer: 0.004 }));
        leg.shin.add(K.spring([0, -L2 * 0.8, -0.23], [0, -L2 * 0.38, -0.23], 0.012, 0.046, 6, chrome));
        leg.shin.add(K.hose([[side * 0.13, -0.1, -0.18], [side * 0.17, -0.3, -0.23], [side * 0.14, -0.6, -0.2], [side * 0.05, -L2 + 0.18, -0.23]], 0.02, rubber, { segs: 22 }));
        const foot = footPad({ mat: M.variant(bodyDk, (side * 13 + hz) | 0), matB: M.variant(body, 179), cleatMat: steelDk, boltMat: steelLt });
        foot.rotation.y = side * 0.1;
        leg.ankle.add(foot);
        leg.ankle.add(K.clevis({ size: 0.095, mat: steelLt, pinMat: brass, pos: [0, -0.14, -0.19], rot: [-Math.PI / 2, 0, 0] }));
        rig.add(leg.hip);

        const hipRam = K.actuator({ a: [side * 0.98, HIP_Y + 0.19, hz - 0.34], b: [side * 1.6, 1.1, hz + 0.1], bodyR: 0.074, rodR: 0.042, bodyLen: 0.76, mat: M.variant(oxide, 181), rodMat: chrome, capMat: brass });
        const kneeRam = K.actuator({ a: [side * 1.22, 1.1, hz - 0.28], b: [side * 1.6, 0.7, hz], bodyR: 0.057, rodR: 0.032, bodyLen: 0.48, mat: steel, rodMat: chrome, capMat: brass });
        rig.add(hipRam.group, kneeRam.group);
        legs.push({ leg, side, hz, hipRam, kneeRam });
      }
    }
    for (const l of legs) {
      const s = l.side, hz = l.hz;
      rig.add(K.hose([[s * 0.56, 1.94, hz - 0.1], [s * 0.84, 1.82, hz - 0.32], [s * 1.08, 1.68, hz - 0.04], [s * 1.0, 1.52, hz + 0.22]], 0.026, rubber));
    }

    // ---------------------------------------------------------------- pose & motion
    // contrapposto: front-left forward and splayed, rear-right set back — not a mirrored stance.
    // legs[] runs (side -1 front, side -1 rear, side +1 front, side +1 rear), so build each home from
    // the leg's own corner and let the diagonals pair for the trot.
    const plants = legs.map(({ side, hz }) => {
      const xj = (side > 0 ? 0.02 : -0.03) + (hz < 0 ? 0.02 : 0);
      const zj = hz > 0 ? (side > 0 ? 0.30 : 0.22) : (side > 0 ? -0.26 : -0.16);
      return new FootPlant({
        home: [side * (hz > 0 ? 1.92 : 1.88) + xj, 0, hz + zj], cycle: 1.7, duty: 0.62, stepH: 0.18, stride: 0.75,
        phase: side * (hz > 0 ? 1 : -1) > 0 ? 0 : 0.5,
      });
    });
    const spring = new ChassisSpring({ k: 150, damp: 15 });
    const state = { pose: 'idle', speed: 0, targetSpeed: 0, yaw: 0, travel: 0 };
    const poses = {
      idle: { speed: 0, pitch: 0.008, drop: 0.0, roll: -0.005, drum: 0.4 },
      patrol: { speed: 0.95, pitch: 0.02, drop: 0.09, roll: 0.0, drum: 1.0 },
      work: { speed: 0, pitch: 0.10, drop: 0.34, roll: 0.0, drum: 0.15 },
      overdrive: { speed: 1.05, pitch: -0.022, drop: 0.06, roll: 0.0, drum: 1.4 },
    };
    const startPos = root.position.clone();
    const R = 140;
    const tmp = new THREE.Vector3();
    const tmp2 = new THREE.Vector3();
    const FORWARD = new THREE.Vector3(0, 0, 1);
    const toRig = new THREE.Matrix4();
    const qYaw = new THREE.Quaternion();
    const qInv = new THREE.Quaternion();
    const shinDir = new THREE.Vector3();
    const shinLocal = new THREE.Vector3();
    const DOWN = new THREE.Vector3(0, -1, 0);
    const Y = new THREE.Vector3(0, 1, 0);
    const pitchState = { v: 0, drop: 0 };
    const prevFoot = legs.map(() => ({ p: new THREE.Vector3(), planted: false, ok: false }));

    function setPose(name) { if (poses[name]) { state.pose = name; state.targetSpeed = poses[name].speed; } }

    function update(dt, t) {
      const p = poses[state.pose];
      state.speed += (state.targetSpeed - state.speed) * Math.min(1, dt * 2.6);
      spring.update(dt);
      state.speed += 0;   // (kept for readability of the ramp above)
      if (state.speed > 0.02) {
        state.travel += state.speed * dt;
        state.yaw = state.travel / R + 0.35;
        root.rotation.y = state.yaw;
        // integrate position along the facing: a circle is a heading change, never a sideways slide
        root.position.x += Math.sin(state.yaw) * state.speed * dt;
        root.position.z += Math.cos(state.yaw) * state.speed * dt;
      }
      pitchState.v += (p.pitch - pitchState.v) * Math.min(1, dt * 2.0);
      pitchState.drop += (p.drop - pitchState.drop) * Math.min(1, dt * 2.4);
      bodyG.position.y = -pitchState.drop + spring.y + Math.sin(t * 0.8) * 0.008;
      pivot.rotation.x = pitchState.v + spring.pitch * 0.35;
      bodyG.rotation.z = p.roll + Math.sin(t * 0.52) * 0.005;
      bodyG.rotation.y = Math.sin(t * 0.31) * 0.006;

      root.updateMatrixWorld(true);
      toRig.copy(rig.matrixWorld).invert().multiply(root.matrixWorld);

      let landed = 0;
      for (let i = 0; i < legs.length; i++) {
        const L = legs[i];
        const target = plants[i].update(t, FORWARD, state.speed, dt);
        if (!plants[i].swinging) { target.y = 0; plants[i].groundErr = 0; }
        if (plants[i].landed) { landed++; plants[i].landed = false; }
        const sol = L.leg.solve(tmp2.copy(target).applyMatrix4(toRig), L.side * 0.1);
        // LegRig.solve() writes the shin's rotation as an absolute direction, but the shin hangs off
        // the rotated knee, so with a wide sawhorse pole the FK foot lands short of the IK target.
        // Re-express that direction in knee-local space so the ankle really reaches its solve point.
        shinDir.copy(sol.ankle).sub(sol.knee).normalize();
        qInv.copy(L.leg.thigh.quaternion).invert();
        shinLocal.copy(shinDir).applyQuaternion(qInv);
        L.leg.shin.quaternion.setFromUnitVectors(DOWN, shinLocal);
        qYaw.setFromAxisAngle(Y, L.side * 0.1);
        L.leg.ankle.quaternion.copy(L.leg.shin.quaternion).invert().premultiply(qYaw);
        L.hipRam.b.copy(sol.knee).add(new THREE.Vector3(L.side * 0.02, 0.02, 0.02));
        const hipP = tmp.copy(new THREE.Vector3(L.side * HIP_X, HIP_Y, L.hz));
        const dT = sol.knee.clone().sub(hipP).normalize();
        const dS = sol.ankle.clone().sub(sol.knee).normalize();
        L.kneeRam.a.copy(hipP).addScaledVector(dT, 0.6).add(new THREE.Vector3(L.side * 0.15, 0, -0.21));
        L.kneeRam.b.copy(sol.knee).addScaledVector(dS, 0.4).add(new THREE.Vector3(L.side * 0.09, 0, -0.2));
        L.hipRam.update();
        L.kneeRam.update();
      }
      if (landed) spring.kick(0.05 * landed);

      for (const d of drumGroups) {
        d.drum.rotation.z = Math.sin(t * 1.6 + d.s) * 0.012 * p.drum;
        d.drum.rotation.x = Math.sin(t * 1.1 + d.s * 2) * 0.008 * p.drum;
      }
      measureSlip();
    }

    function measureSlip() {
      root.updateMatrixWorld(true);
      legs.forEach(({ leg }, i) => {
        leg.foot.getWorldPosition(tmp);
        const st = prevFoot[i], planted = plants[i].planted;
        if (planted && st.planted && st.ok) {
          plants[i].slip = Math.hypot(tmp.x - st.p.x, tmp.z - st.p.z);
        } else {
          plants[i].slip = 0;
        }
        st.p.copy(tmp);
        st.planted = planted;
        st.ok = true;
      });
    }

    function telemetry() {
      let slip = 0, err = 0, reach = 0;
      legs.forEach(({ leg }, i) => {
        slip = Math.max(slip, plants[i].slip);
        err = Math.max(err, plants[i].groundErr);
        reach = Math.max(reach, leg.reach);
      });
      const pistons = legs.map((l) => Math.min(l.hipRam.overlap, l.kneeRam.overlap));
      return {
        footSlip: Number(slip.toFixed(5)), groundErr: Number(err.toFixed(5)), legReach: Number(reach.toFixed(3)),
        pistonOverlap: Number(Math.min(...pistons).toFixed(3)), speed: Number(state.speed.toFixed(3)),
      };
    }

    return {
      root, body: bodyG, update, setPose, telemetry, measureSlip,
      poses: Object.keys(poses), shake: () => spring.jolt,
      parts: { legs, cab, spine, drumGroups, winch, hook },
    };
  },
};

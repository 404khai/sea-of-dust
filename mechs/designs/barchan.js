import * as THREE from 'three';
import * as K from '../engine/kit.js';
import * as M from '../engine/mat.js';
import { LegRig, FootPlant, ChassisSpring } from '../engine/rig.js';

// ============================================================================ silhouette lock
// ST-07 "Barchan" — heavy field walker. 6.4 m to the crown, 7.2 m to the boom sheave.
// Read (front 3/4, low sun from the model's front-left):
//   * weight low and forward: a barrel torso of three lapped bands that overhangs the hips, the
//     widest band at the waist-height so the machine reads as a load-carrying tool, not a soldier.
//   * asymmetry is the silhouette: a cantilevered lattice cargo boom over the LEFT shoulder (+X) with
//     a hook on a chain, and a corrugated radiator stack stacked off the RIGHT shoulder-back,
//     balanced by a stub counterweight tail.
//   * digitigrade reverse-jointed legs: knees pushed forward past the chest line, wide three-toed
//     sand feet (1.5 m long) with cleats, coil-spring ankle assemblies visible from the front.
//   * negative space: a gap between the legs, under the chest overhang and inside the boom triangle.
// Proportion rules held: head casing 0.62 m = 1/10 body height; shoulder span 2.9 m = 1.7x hip
// width; boom reach 0.85x body height; thigh:shin = 1.06; feet = 23% of body height in length.
// Palette: ochre enamel over slate primer, oxide-red hydraulics, brass fittings, near-black EPDM,
// bare steel on every chamfer, bone stencils. Dust rises to mid-shin only.
// ============================================================================

const P = M.palette;

function stencils() {
  return {
    unit: M.stencil('ST-07', { ink: '#241c12' }),
    name: M.stencil('BARCHAN', { ink: '#241c12', font: '700 92px ui-monospace, monospace', wear: 0.55 }),
    noStep: M.stencil('NO STEP', { ink: '#8a2c1e', font: '700 80px ui-monospace, monospace' }),
    hyd: M.stencil('HYD 240', { ink: '#241c12', font: '700 64px ui-monospace, monospace' }),
    tier: M.stencil('TIER 3', { ink: '#241c12', font: '700 70px ui-monospace, monospace' }),
    caution: M.hazardTexture(),
  };
}

// A limb segment: dark inner frame between two lapped armour shells, pivot cheeks, bolt lines.
function limbShell(len, w0, w1, th, o) {
  const g = new THREE.Group();
  g.add(K.box(w1 * 0.6, len * 0.99, th * 0.62, { mat: o.frameMat, pos: [0, -len / 2, 0], bevel: 0.02 }));
  for (const s of [-1, 1]) {
    g.add(K.cutPlate(
      [[-w0 * 0.5, 0.04], [w0 * 0.5, 0.04], [w1 * 0.54, -len * 0.44], [w1 * 0.4, -len + 0.03], [-w1 * 0.34, -len + 0.02], [-w1 * 0.5, -len * 0.5]],
      th, { mat: o.mat, pos: [0, 0, s * th * 0.4], bevel: 0.022 }));
    // lap lip along the top edge of each shell
    g.add(K.box(w0 * 0.98, 0.05, th * 1.14, { mat: o.trimMat, pos: [0, -0.01, s * th * 0.42], bevel: 0.016 }));
  }
  for (const s of [-1, 1]) {
    g.add(K.plate(w1 * 0.3, len * 0.4, th * 1.68, { mat: o.matB, pos: [s * w1 * 0.49, -len * 0.2, 0], bevel: 0.012 }));
    g.add(K.boltRing([s * w1 * 0.58, -len * 0.16, 0], Math.min(w1, len) * 0.1, 5, 0.028, o.boltMat, [s, 0, 0]));
  }
  g.add(K.boltRow([-w1 * 0.22, -len * 0.14, th * 0.52], [w1 * 0.22, -len * 0.14, th * 0.52], 3, 0.03, o.boltMat, [0, 0, 1]));
  g.add(K.boltRow([-w1 * 0.24, -len * 0.66, th * 0.52], [w1 * 0.24, -len * 0.66, th * 0.52], 2, 0.026, o.boltMat, [0, 0, 1]));
  return g;
}

function footAssembly(o) {
  const g = new THREE.Group();
  // ankle housing + sole plate
  g.add(K.box(0.62, 0.4, 0.72, { mat: o.matB, pos: [0, 0.12, 0.05], bevel: 0.05 }));
  g.add(K.boltRing([0.28, 0.1, 0.05], 0.16, 6, 0.03, o.boltMat, [1, 0, 0]));
  g.add(K.cutPlate([[-0.46, 0.26], [0.46, 0.26], [0.5, -0.62], [-0.5, -0.62]], 0.16, { mat: o.mat, rot: [Math.PI / 2, 0, 0], pos: [0, -0.08, 0.02] }));
  // three splayed toes with cleats and a kick-up tip
  for (let i = 0; i < 3; i++) {
    const toe = new THREE.Group();
    toe.rotation.y = (i - 1) * 0.3;
    toe.add(K.cutPlate([[-0.16, 0.0], [0.16, 0.0], [0.14, -1.0], [-0.12, -1.06]], 0.18, { mat: o.mat, rot: [Math.PI / 2, 0, 0], pos: [0, -0.08, 0.34] }));
    toe.add(K.box(0.2, 0.06, 0.14, { mat: o.boltMat, pos: [0, 0.03, 0.0], bevel: 0.008 }));
    for (let c = 0; c < 3; c++) toe.add(K.box(0.24, 0.09, 0.06, { mat: o.cleatMat, pos: [0, -0.09, 0.1 - c * 0.22], bevel: 0.008 }));
    toe.position.set((i - 1) * 0.3, 0, 0);
    g.add(toe);
  }
  // heel spur with a toe-plate hinge
  g.add(K.box(0.44, 0.16, 0.3, { mat: o.matB, pos: [0, 0.06, 0.42], bevel: 0.02 }));
  g.add(K.cyl(0.05, 0.05, 0.62, { mat: o.boltMat, pos: [0, 0.05, 0.16], rot: [0, 0, Math.PI / 2], seg: 8, chamfer: 0.006 }));
  return g;
}

export default {
  id: 'barchan',
  code: 'ST-07',
  name: 'Barchan',
  role: 'Heavy field walker',
  hue: '30',
  view: { az: -46, el: 7, fov: 25, target: [0, 3.7, 0.5] },
  closeup: { az: -62, el: 6, fov: 22, target: [0.55, 4.85, 0.55] },

  build() {
    const T = stencils();
    const enamel = M.enamel(0xb17c46, { seed: 7, chips: 1.15, rust: 0.7, rough: 0.7 });
    const enamelDk = M.enamel(0x8a5c31, { seed: 12, chips: 0.9, rust: 0.8, rough: 0.72 });
    const primer = M.enamel(0x5b6167, { seed: 31, chips: 0.6, rust: 0.5, rough: 0.66 });
    const oxide = M.enamel(0x8a3a26, { seed: 21, chips: 0.7, rust: 0.9, rough: 0.7 });
    const slate = M.enamel(0x414a52, { seed: 4, chips: 0.7, rust: 0.5, rough: 0.62, metal: 0.22 });
    const steel = M.steel(0x565a60);
    const darkSteel = M.steel(0x26292d, { rough: 0.48 });
    const brass = M.brass();
    const chrome = M.chrome();
    const rubber = M.rubber();
    const bone = M.matte(0xd6c6a2, 0.72);
    const lamp = M.glow(0xffb04a, 1.25);
    const redLamp = M.glow(0xff4a2a, 0.9);
    const limbSet = { mat: enamel, matB: primer, trimMat: slate, frameMat: darkSteel, boltMat: steel, cleatMat: darkSteel };

    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    // ---------------------------------------------------------------- pelvis
    const pelvis = new THREE.Group();
    pelvis.position.set(0, 3.2, 0);
    pelvis.add(K.slewRing(0.86, 0.32, { mat: steel, boltMat: brass, bolts: 16 }));
    pelvis.add(K.box(1.78, 0.66, 1.2, { mat: primer, pos: [0, 0.47, 0.02], bevel: 0.06 }));
    pelvis.add(K.box(1.3, 0.26, 0.95, { mat: darkSteel, pos: [0, 0.16, 0.02], bevel: 0.03 }));
    // waist skirt plates hanging over the hips, lapped
    for (const s of [-1, 1]) {
      pelvis.add(K.cutPlate([[0, 0.42], [0.44, 0.42], [0.4, -0.34], [0.06, -0.42]], 0.08, { mat: enamelDk, pos: [s * 0.5, 0.62, 0.56], rot: [0, 0, 0], bevel: 0.02 }));
      pelvis.add(K.cutPlate([[0, 0.42], [0.42, 0.42], [0.38, -0.3], [0.05, -0.4]], 0.08, { mat: enamelDk, pos: [s * 0.5, 0.62, -0.56], rot: [0, Math.PI, 0], bevel: 0.02 }));
    }
    pelvis.add(K.boltRow([-0.66, 0.8, 0.6], [0.66, 0.8, 0.6], 7, 0.048, steel, [0, 0, 1]));
    for (const s of [-1, 1]) pelvis.add(K.trunnion({ r: 0.24, mat: steel, capMat: brass, pos: [s * 0.72, 0.12, 0.02], rot: [0, Math.PI / 2, 0], bolts: 6 }));
    // counterweight tail
    const tail = new THREE.Group();
    tail.position.set(0, 0.55, -0.95);
    tail.add(K.box(0.7, 0.56, 0.8, { mat: slate, pos: [0, 0, -0.3], bevel: 0.05 }));
    tail.add(K.boltRow([-0.26, 0.16, -0.72], [0.26, 0.16, -0.72], 3, 0.05, brass, [0, 0, -1]));
    tail.add(K.decal(0.34, 0.1, T.tier, { pos: [0, 0, -0.71], rot: [0, 0, 0] }));
    pelvis.add(tail);
    body.add(pelvis);

    // ---------------------------------------------------------------- torso: lofted volume + girth bands
    const torso = new THREE.Group();
    torso.position.set(0, 3.62, 0);
    const S_ = [
      { y: 0.0, hw: 0.6, hd: 0.44, n: 2.8 },
      { y: 0.42, hw: 0.78, hd: 0.5, n: 3.0 },
      { y: 1.0, hw: 0.93, hd: 0.56, n: 3.3 },
      { y: 1.72, hw: 1.02, hd: 0.6, n: 3.5, z: -0.02 },
      { y: 2.3, hw: 1.05, hd: 0.54, n: 3.8 },
      { y: 2.6, hw: 0.92, hd: 0.42, n: 4.0 },
    ];
    torso.add(K.loftBody(S_, { mat: darkSteel, segU: 48 }));
    torso.add(K.girthBand(S_, 0.04, 0.62, { mat: primer, lift: 0.05, thick: 0.06 }));
    torso.add(K.girthBand(S_, 0.68, 1.28, { mat: slate, lift: 0.05, thick: 0.07 }));
    torso.add(K.girthBand(S_, 1.34, 1.94, { mat: M.variant(enamel, 3), lift: 0.048, thick: 0.075 }));
    torso.add(K.girthBand(S_, 2.0, 2.44, { mat: M.variant(oxide, 4), lift: 0.046, thick: 0.075 }));
    // flank ribs bridging the gaps between bands, so the panel breaks read as structure
    for (const sgn of [-1, 1]) {
      for (const y of [0.65, 1.31, 1.97]) {
        torso.add(K.box(0.06, 0.1, 0.5, { mat: steel, pos: [sgn * 0.9, y, 0], bevel: 0.012 }));
      }
      torso.add(K.boltRow([sgn * 0.86, 1.86, 0.2], [sgn * 0.86, 1.42, 0.2], 4, 0.03, steel, [sgn, 0, 0]));
      torso.add(K.boltRow([sgn * 0.84, 1.24, -0.16], [sgn * 0.84, 0.74, -0.16], 4, 0.03, steel, [sgn, 0, 0]));
    }
    // shoulder deck
    torso.add(K.box(2.0, 0.16, 0.94, { mat: slate, pos: [0, 2.56, 0], bevel: 0.035 }));
    torso.add(K.boltRow([-0.88, 2.65, 0.38], [0.88, 2.65, 0.38], 8, 0.042, steel, [0, 1, 0]));
    // sternum: a ribbed centre spine plate with a grille and its own fasteners, so the front
    // reads as an assembly and not as a painted wall
    torso.add(K.cutPlate([[-0.2, 0.26], [0.2, 0.3], [0.26, -0.3], [-0.24, -0.34]], 0.1, { mat: steel, pos: [0.28, 1.66, 0.6], bevel: 0.02 }));
    for (let i = 0; i < 5; i++) torso.add(K.box(0.3, 0.03, 0.06, { mat: darkSteel, pos: [0.28, 1.48 + i * 0.09, 0.66], bevel: 0.008 }));
    torso.add(K.louver(0.6, 0.3, 0.12, { mat: darkSteel, frameMat: steel, pos: [-0.3, 1.6, 0.6], slats: 4 }));
    torso.add(K.boltRow([-0.6, 1.92, 0.55], [0.6, 1.92, 0.55], 6, 0.032, steel, [0, 0, 1]));
    torso.add(K.boltRow([-0.62, 1.3, 0.56], [0.62, 1.3, 0.56], 6, 0.03, steel, [0, 0, 1]));
    torso.add(K.decal(0.5, 0.1, T.caution, { pos: [-0.42, 1.28, 0.6], rot: [0, 0, Math.PI / 2], opacity: 0.75 }));

    // front service hatch with its own bolt ring, handle and unit stencil
    const hatch = new THREE.Group();
    hatch.position.set(-0.36, 1.0, 0.6);
    hatch.add(K.plate(0.7, 0.54, 0.05, { mat: primer, bevel: 0.016 }));
    hatch.add(K.boltRing([0, 0, 0.03], 0.27, 8, 0.024, brass, [0, 0, 1]));
    hatch.add(K.decal(0.36, 0.09, T.unit, { pos: [-0.02, 0.02, 0.033] }));
    hatch.add(K.box(0.11, 0.18, 0.06, { mat: darkSteel, pos: [0.34, 0, 0.035], bevel: 0.01 }));
    torso.add(hatch);

    torso.add(K.decal(0.8, 0.19, T.name, { pos: [0.32, 1.05, 0.6] }));
    torso.add(K.decal(0.56, 0.12, T.caution, { pos: [0.34, 0.78, 0.58], opacity: 0.8 }));
    torso.add(K.decal(0.4, 0.09, T.noStep, { pos: [0.5, 2.64, 0.28], rot: [-Math.PI / 2, 0, 0] }));

    // back: radiator housing, exhaust louvres, cable loom, warning lamp
    torso.add(K.box(1.24, 0.92, 0.22, { mat: primer, pos: [0, 1.62, -0.6], bevel: 0.04 }));
    torso.add(K.louver(0.98, 0.38, 0.13, { mat: darkSteel, frameMat: steel, pos: [0, 1.38, -0.72], slats: 6 }));
    for (let i = 0; i < 3; i++) torso.add(K.cyl(0.095, 0.095, 0.44, { mat: brass, pos: [-0.34 + i * 0.34, 1.1, -0.76], rot: [Math.PI / 2, 0, 0], seg: 12, chamfer: 0.012 }));
    torso.add(K.cyl(0.05, 0.05, 0.1, { mat: redLamp, pos: [0.55, 2.5, -0.4], rot: [0, 0, Math.PI / 2], seg: 10, chamfer: 0.008 }));
    body.add(torso);

    // ---------------------------------------------------------------- head casing
    const head = new THREE.Group();
    head.position.set(0, 2.62, 0.42);
    head.rotation.x = 0.05;
    head.add(K.box(0.62, 0.44, 0.56, { mat: enamelDk, pos: [0, 0.06, 0], bevel: 0.06 }));
    head.add(K.cutPlate([[-0.36, 0.1], [0.36, 0.14], [0.3, -0.06], [-0.3, -0.1]], 0.62, { mat: slate, pos: [0, 0.16, 0.0], rot: [0, Math.PI / 2, 0], bevel: 0.02 })); // brow slab
    head.add(K.cyl(0.15, 0.16, 0.16, { mat: steel, pos: [0, 0.0, 0.3], rot: [Math.PI / 2, 0, 0], seg: 20, chamfer: 0.012 }));
    head.add(K.cyl(0.108, 0.108, 0.05, { mat: lamp, pos: [0, 0.0, 0.385], rot: [Math.PI / 2, 0, 0], seg: 20, chamfer: 0.006 }));
    head.add(K.boltRing([0, 0.0, 0.375], 0.165, 8, 0.022, brass, [0, 0, 1]));
    // jaw guard + grille
    head.add(K.cutPlate([[-0.28, 0], [0.28, 0], [0.24, -0.16], [-0.24, -0.16]], 0.5, { mat: primer, pos: [0, -0.2, 0.02], bevel: 0.02 }));
    head.add(K.gratePanel(0.34, 0.1, { mat: darkSteel }));
    head.children.at(-1).position.set(0, -0.26, 0.29);
    head.children.at(-1).rotation.x = -0.2;
    // whips + housing bolts
    head.add(K.cyl(0.012, 0.022, 0.95, { mat: darkSteel, pos: [-0.28, 0.55, -0.12], rot: [0.04, 0, -0.14], seg: 6, chamfer: 0.004 }));
    head.add(K.cyl(0.01, 0.016, 0.6, { mat: darkSteel, pos: [0.26, 0.44, -0.18], rot: [0.0, 0, 0.22], seg: 6, chamfer: 0.004 }));
    head.add(K.boltRow([-0.2, 0.24, 0.26], [0.2, 0.24, 0.26], 4, 0.024, steel, [0, 0, 1]));
    head.add(K.trunnion({ r: 0.12, mat: steel, capMat: brass, pos: [0, -0.24, -0.26], rot: [Math.PI / 2, 0, 0], bolts: 4 }));
    torso.add(head);

    // ---------------------------------------------------------------- pauldrons
    function pauldron(side, s) {
      const g = new THREE.Group();
      g.position.set(side * 1.02, 2.4, 0);
      g.rotation.z = -side * 0.22;
      for (let i = 0; i < 3; i++) {
        const w = (0.98 - i * 0.09) * s;
        g.add(K.cutPlate(
          [[-w * 0.5, 0.05 + i * 0.16], [w * 0.5, 0.05 + i * 0.16], [w * 0.42, -0.18 + i * 0.16], [-w * 0.44, -0.14 + i * 0.16]],
          0.94 - i * 0.05, { mat: i === 2 ? primer : oxide, pos: [side * (0.02 + i * 0.09), -i * 0.02, 0], rot: [0, Math.PI / 2, 0], bevel: 0.024 }));
      }
      g.add(K.boltRow([side * 0.2, 0.4, -0.32], [side * 0.2, 0.06, -0.32], 3, 0.032, steel, [side, 0, 0]));
      g.add(K.decal(0.28, 0.08, T.hyd, { pos: [side * 0.34, 0.26, 0.12], rot: [0, side * Math.PI / 2, 0] }));
      return g;
    }
    torso.add(pauldron(1, 1.3));
    torso.add(pauldron(-1, 1.12));

    // ---------------------------------------------------------------- arms
    function arm(side, { upper = 1.05, fore = 0.92, hand }) {
      const g = new THREE.Group();
      g.position.set(side * 1.5, 2.18, 0.06);
      g.add(K.yoke({ width: 0.36, gap: 0.34, cheekT: 0.1, height: 0.5, mat: primer, pinMat: steel }));
      const upperArm = new THREE.Group();
      upperArm.position.y = -0.28;
      upperArm.rotation.z = -side * 0.42;
      upperArm.add(limbShell(upper, 0.44, 0.36, 0.3, limbSet));
      upperArm.add(K.decal(0.26, 0.08, T.unit, { pos: [0, -upper * 0.55, 0.155] }));
      const elbow = new THREE.Group();
      elbow.position.y = -upper;
      elbow.rotation.x = 0.95;
      elbow.add(K.cyl(0.15, 0.15, 0.42, { mat: steel, pos: [0, 0, 0], rot: [0, 0, Math.PI / 2], seg: 16, chamfer: 0.01 }));
      elbow.add(K.boltRing([side * 0.22, 0, 0], 0.12, 8, 0.022, brass, [side, 0, 0]));
      const foreArm = new THREE.Group();
      foreArm.add(limbShell(fore, 0.38, 0.3, 0.26, limbSet));
      if (hand) foreArm.add(hand(fore));
      elbow.add(foreArm);
      upperArm.add(elbow);
      g.add(upperArm);
      // shoulder ram from the deck to the upper arm
      const ram = K.actuator({ a: [side * 0.12, 0.1, -0.34], b: [side * 0.05, -1.15, -0.18], bodyR: 0.055, rodR: 0.032, bodyLen: 0.72, mat: oxide, rodMat: chrome, capMat: brass });
      g.add(ram.group);
      g.add(K.hose([[side * 0.16, 0.05, 0.16], [side * 0.34, -0.5, 0.2], [side * 0.26, -1.1, 0.12]], 0.026, rubber));
      g.userData.pose = { upperArm, foreArm, elbow };
      return { group: g, upperArm, elbow, foreArm, ram };
    }

    const clawFingers = (len) => {
      const h = new THREE.Group();
      h.position.y = -len;
      h.add(K.cyl(0.13, 0.15, 0.2, { mat: primer, pos: [0, -0.06, 0], seg: 14, chamfer: 0.012 }));
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        const f = new THREE.Group();
        f.position.set(Math.cos(a) * 0.11, -0.16, Math.sin(a) * 0.11);
        f.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
        f.add(K.cutPlate([[-0.05, 0], [0.05, 0], [0.05, -0.3], [-0.04, -0.34]], 0.07, { mat: steel, rot: [Math.PI / 2, 0, 0], bevel: 0.012 }));
        h.add(f);
      }
      h.add(K.boltRing([0, -0.02, 0], 0.1, 6, 0.02, brass, [0, 1, 0]));
      return h;
    };
    const winchHand = (len) => {
      const h = new THREE.Group();
      h.position.y = -len;
      h.add(K.cyl(0.19, 0.19, 0.34, { mat: steel, pos: [0, -0.1, 0], rot: [0, 0, Math.PI / 2], seg: 18, chamfer: 0.012 }));
      h.add(K.boltRing([0.18, -0.1, 0], 0.14, 8, 0.022, brass, [1, 0, 0]));
      h.add(K.chain([0, -0.3, 0], [0.04, -1.0, 0.06], 7, 0.034, steel));
      h.add(K.box(0.2, 0.24, 0.2, { mat: oxide, pos: [0.05, -1.12, 0.06], bevel: 0.03 }));
      return h;
    };
    const armL = arm(1, { hand: clawFingers });
    const armR = arm(-1, { hand: winchHand });
    torso.add(armL.group, armR.group);

    // ---------------------------------------------------------------- cargo boom (left shoulder)
    const boomRoot = new THREE.Group();
    boomRoot.position.set(0.86, 2.32, 0);
    boomRoot.add(K.slewRing(0.4, 0.24, { mat: steel, boltMat: brass, bolts: 12 }));
    const boom = new THREE.Group();
    boom.position.y = 0.26;
    boom.add(K.truss([0, 0, 0], [0.02, 1.1, 0.1], { width: 0.36, depth: 0.3, mat: steel, railR: 0.045, bay: 0.38 }));
    const boomArm = new THREE.Group();
    boomArm.position.set(0.02, 1.1, 0.1);
    boomArm.rotation.x = -1.62;
    boomArm.add(K.truss([0, 0, 0], [0, 2.35, 0], { width: 0.28, depth: 0.26, mat: steel, railR: 0.038, bay: 0.34 }));
    const tip = new THREE.Group();
    tip.position.set(0, 2.28, 0);
    tip.add(K.disc(0.17, 0.09, { mat: brass, pos: [0, 0.12, 0], rot: [0, 0, Math.PI / 2], seg: 18 }));
    tip.add(K.hose([[0, 0.06, 0], [0.02, -0.8, 0.02], [0, -1.66, 0]], 0.022, darkSteel, { ribs: 0, segs: 20 }));
    tip.add(K.cyl(0.055, 0.055, 0.14, { mat: brass, pos: [0, -0.02, 0], seg: 10, chamfer: 0.008 }));
    const hook = new THREE.Group();
    hook.position.set(0, -1.78, 0);
    hook.add(K.box(0.2, 0.16, 0.2, { mat: oxide, bevel: 0.028 }));
    hook.add(K.mesh(new THREE.TorusGeometry(0.15, 0.05, 6, 18, Math.PI * 1.45), steel, [0, -0.16, 0], [0, Math.PI / 2, 0.4]));
    hook.add(K.cutPlate([[-0.03, 0.05], [0.03, 0.05], [0.03, -0.1], [-0.12, -0.16], [-0.14, -0.09]], 0.06, { mat: steel, pos: [0, -0.16, 0.06], bevel: 0.01 }));
    hook.add(K.boltRing([0, 0.08, 0], 0.09, 5, 0.02, brass, [0, 1, 0]));
    tip.add(hook);
    boomArm.add(tip);
    boom.add(boomArm);
    boomRoot.add(boom);
    const boomRam = K.actuator({ a: [0.5, 0.34, -0.42], b: [0.1, 1.05, 0.06], bodyR: 0.072, rodR: 0.04, bodyLen: 0.78, mat: oxide, rodMat: chrome, capMat: brass });
    boomRoot.add(boomRam.group, K.clevis({ size: 0.16, mat: steel, pinMat: brass, pos: [0.5, 0.3, -0.42] }));
    torso.add(boomRoot);

    // ---------------------------------------------------------------- radiator stack (right shoulder)
    const rad = new THREE.Group();
    rad.position.set(-1.06, 1.7, -0.1);
    rad.rotation.z = 0.12;
    for (let i = 0; i < 5; i++) {
      rad.add(K.cutPlate([[-0.4, 0.14], [0.4, 0.18], [0.34, -0.18], [-0.4, -0.14]], 0.05, { mat: primer, pos: [i * 0.05, i * 0.2, 0], bevel: 0.012 }));
      rad.add(K.boltRow([-0.28, i * 0.2 + 0.15, i * 0.05 + 0.032], [0.28, i * 0.2 + 0.16, i * 0.05 + 0.032], 4, 0.022, steel, [0, 0, 1]));
    }
    rad.add(K.hose([[0.06, 0.1, -0.12], [-0.02, 0.5, -0.2], [-0.06, 0.9, -0.34], [-0.3, 1.0, -0.46], [-0.6, 0.86, -0.44]], 0.042, brass, { ribs: 0 }));
    rad.add(K.hose([[0.18, 0.06, 0.1], [0.3, 0.46, 0.04], [0.34, 0.86, -0.12], [0.18, 1.06, -0.32], [-0.04, 1.0, -0.46]], 0.034, brass, { ribs: 0 }));
    rad.add(K.cyl(0.085, 0.105, 0.6, { mat: darkSteel, pos: [-0.1, 1.0, -0.12], rot: [0.16, 0, 0.1], seg: 12, chamfer: 0.012 }));
    rad.add(K.box(0.5, 0.32, 0.3, { mat: enamelDk, pos: [0, -0.24, 0], bevel: 0.03 }));
    torso.add(rad);

    // ---------------------------------------------------------------- legs
    const legs = [];
    const hipX = 0.76;
    const l1 = 1.68, l2 = 1.58, ankleH = 0.44;
    for (const side of [-1, 1]) {
      const leg = new LegRig({ hip: [side * hipX, 3.24, 0.02], l1, l2, side, pole: [0, 0, 1], ankleH });
      leg.thigh.add(limbShell(l1, 0.7, 0.56, 0.5, { ...limbSet, mat: enamel }));
      leg.thigh.add(K.cutPlate([[0.02, 0.08], [0.34, -0.12], [0.28, -l1 + 0.14], [0.04, -l1 + 0.04]], 0.08, { mat: enamelDk, pos: [side * 0.3, 0, 0], rot: [0, side * Math.PI / 2, 0], bevel: 0.02 }));
      leg.thigh.add(K.boltRow([0, -0.24, 0.27], [0, -l1 + 0.32, 0.24], 4, 0.032, steel, [0, 0, 1]));
      leg.shin.add(limbShell(l2, 0.56, 0.4, 0.42, { ...limbSet, mat: M.variant(slate, side > 0 ? 13 : 19) }));
      // knee cap over the joint
      leg.shin.add(K.cutPlate([[-0.24, 0.16], [0.24, 0.16], [0.28, -0.26], [0, -0.4], [-0.28, -0.26]], 0.1, { mat: slate, pos: [0, 0.04, 0.22], bevel: 0.022 }));
      leg.shin.add(K.decal(0.28, 0.08, T.hyd, { pos: [0.02, -0.42, 0.23] }));
      leg.shin.add(K.box(0.2, 0.3, 0.22, { mat: primelSafe(primer), pos: [0, -l2 + 0.34, -0.16], bevel: 0.02 }));
      leg.shin.add(K.spring([0, -l2 + 0.36, -0.24], [0, -l2 + 0.06, 0.12], 0.024, 0.062, 5, chrome));
      // shin rungs so scale reads at distance
      for (let r = 0; r < 3; r++) leg.shin.add(K.box(0.26, 0.03, 0.03, { mat: steel, pos: [side * 0.24, -0.5 - r * 0.26, 0.2], bevel: 0.008 }));
      const foot = footAssembly({ mat: enamelDk, matB: primer, cleatMat: darkSteel, boltMat: steel });
      foot.rotation.y = side * 0.12;
      leg.ankle.add(foot);
      leg.foot.position.y = 0;
      leg.ankle.add(K.decal(0.3, 0.09, T.noStep, { pos: [0, 0.2, 0.28], rot: [-0.5, 0, 0] }));

      const hipRam = K.actuator({ a: [side * (hipX + 0.34), 3.42, -0.36], b: [side * (hipX + 0.22), 2.4, 0.1], bodyR: 0.082, rodR: 0.048, bodyLen: 0.82, mat: oxide, rodMat: chrome, capMat: brass });
      const kneeRam = K.actuator({ a: [side * (hipX + 0.24), 2.2, -0.3], b: [side * (hipX + 0.14), 1.4, -0.12], bodyR: 0.064, rodR: 0.038, bodyLen: 0.64, mat: primer, rodMat: chrome, capMat: brass });
      body.add(hipRam.group, kneeRam.group);
      body.add(K.hose([[side * (hipX - 0.08), 3.5, -0.2], [side * (hipX + 0.36), 3.1, -0.46], [side * (hipX + 0.46), 2.6, -0.36], [side * (hipX + 0.28), 2.3, -0.12]], 0.03, rubber));
      legs.push({ leg, side, hipRam, kneeRam });
      body.add(leg.hip);
    }

    // ---------------------------------------------------------------- pose & motion
    const plants = legs.map(({ side }, i) => new FootPlant({
      home: [side * hipX, 0, 0.08], cycle: 1.8, duty: 0.62, stepH: 0.22, stride: 1.05,
      phase: i === 0 ? 0.5 : 0.0,
    }));
    const spring = new ChassisSpring({ k: 170, damp: 16 });
    const state = { pose: 'idle', speed: 0, targetSpeed: 0, yaw: 0, travel: 0 };
    const poses = {
      idle: { speed: 0, boom: -1.62, headYaw: -0.24, drop: 0, slew: 0.06, armL: -0.42, elbowL: 0.95, armR: -0.3, elbowR: 0.8 },
      patrol: { speed: 1.25, boom: -1.72, headYaw: 0.04, drop: 0.05, slew: 0.0, armL: -0.34, elbowL: 0.8, armR: -0.24, elbowR: 0.7 },
      work: { speed: 0, boom: -0.85, headYaw: -0.55, drop: 0.42, slew: 0.12, armL: -0.75, elbowL: 1.25, armR: -0.2, elbowR: 0.9 },
      overdrive: { speed: 2.1, boom: -1.8, headYaw: 0.1, drop: 0.02, slew: 0.0, armL: -0.26, elbowL: 0.62, armR: -0.18, elbowR: 0.55 },
    };
    const startPos = root.position.clone();
    const R = 12;
    const tmp = new THREE.Vector3();

    function setPose(name) { if (poses[name]) { state.pose = name; state.targetSpeed = poses[name].speed; } }

    function update(dt, t) {
      const p = poses[state.pose];
      state.speed += (state.targetSpeed - state.speed) * Math.min(1, dt * 3.2);
      spring.update(dt);
      const forward = new THREE.Vector3(Math.sin(state.yaw), 0, Math.cos(state.yaw));
      if (state.speed > 0.02) {
        state.travel += state.speed * dt;
        state.yaw = state.travel / R + 0.6;
        root.position.set(startPos.x + Math.sin(state.travel / R) * R, 0, startPos.z + (Math.cos(state.travel / R) - 1) * R);
        root.rotation.y = state.yaw;
      }
      body.position.y = spring.y - p.drop * 0.35 + Math.sin(t * 0.85) * 0.01;
      body.rotation.x = 0.02 + spring.pitch * 0.4;
      body.rotation.z = Math.sin(t * 0.55) * 0.006;
      pelvis.rotation.y = p.slew;

      let landed = 0;
      legs.forEach(({ leg, hipRam, kneeRam, side }, i) => {
        const target = plants[i].update(t, forward, state.speed, dt);
        if (plants[i].landed) { landed++; plants[i].landed = false; }
        const { knee, ankle } = leg.solve(target, 0);
        hipRam.a.set(side * (hipX + 0.34), 3.46, -0.36);
        hipRam.b.set(knee.x + side * 0.18, knee.y + 0.34, knee.z - 0.14);
        kneeRam.a.set(side * (hipX + 0.26), 2.16, -0.3);
        kneeRam.b.set(ankle.x + side * 0.12, ankle.y + 0.3, ankle.z - 0.18);
        hipRam.update(); kneeRam.update();
      });
      if (landed) spring.kick(0.06 * landed);

      // boom luff, head slew, arm counter-sway
      boomArm.rotation.x += (p.boom - boomArm.rotation.x) * Math.min(1, dt * 1.6);
      head.rotation.y += (p.headYaw - head.rotation.y) * Math.min(1, dt * 2.0);
      armL.upperArm.rotation.z += (p.armL - armL.upperArm.rotation.z) * Math.min(1, dt * 2.0);
      armL.elbow.rotation.x += (p.elbowL - armL.elbow.rotation.x) * Math.min(1, dt * 2.0);
      armR.upperArm.rotation.z += (p.armR - armR.upperArm.rotation.z) * Math.min(1, dt * 2.0);
      armR.elbow.rotation.x += (p.elbowR - armR.elbow.rotation.x) * Math.min(1, dt * 2.0);
      boomRoot.rotation.y = Math.sin(t * 0.4) * 0.045;
      measureSlip();
    }

    function measureSlip() {
      legs.forEach(({ leg }, i) => { leg.foot.getWorldPosition(tmp); plants[i].measure(() => tmp); });
    }

    function telemetry() {
      let slip = 0, err = 0, reach = 0;
      legs.forEach(({ leg }, i) => { slip = Math.max(slip, plants[i].slip); err = Math.max(err, plants[i].groundErr); reach = Math.max(reach, leg.reach); });
      return {
        footSlip: Number(slip.toFixed(5)), groundErr: Number(err.toFixed(5)), legReach: Number(reach.toFixed(3)),
        pistonOverlap: Number(Math.min(...legs.map((l) => Math.min(l.hipRam.overlap, l.kneeRam.overlap, armL.ram.overlap, armR.ram.overlap))).toFixed(3)),
        speed: Number(state.speed.toFixed(3)),
      };
    }

    return { root, body, update, setPose, telemetry, measureSlip, poses: Object.keys(poses), shake: () => spring.jolt, parts: { legs, torso, head, boom, rad } };
  },
};

function primelSafe(x) { return x; }

import { quadSail, fanFin, tatter } from '../engine/sails.js';

// Shark-jaw junk brig after Jotade (2022).
// Read: stubby tan plank hull with teal and gold trim, a riveted iron shark head prow with a teal
// eye and a twin-barrel cannon in its open maw, three red fully-battened junk sails with a white
// crest, crow's nest and red flag, four teal planing oars per side, and a red crescent tail fin
// around a stern propeller housing.
const crest = (g, w, h) => {
  g.translate(w * 0.42, h * 0.38); g.rotate(-0.2);
  g.strokeStyle = 'rgba(245,235,225,0.92)'; g.lineWidth = w * 0.03; g.lineCap = 'square';
  g.strokeRect(-w * 0.13, -w * 0.13, w * 0.26, w * 0.26);
  g.beginPath(); g.moveTo(-w * 0.1, -w * 0.05); g.lineTo(w * 0.1, -w * 0.05); g.moveTo(-w * 0.08, w * 0.03); g.lineTo(w * 0.08, w * 0.03);
  g.moveTo(0, -w * 0.12); g.lineTo(0, w * 0.12); g.moveTo(-w * 0.09, w * 0.1); g.lineTo(w * 0.09, -w * 0.1); g.stroke();
};

export default {
  id: 'shark',
  name: 'Saw-Jaw Brig',
  archetype: 'Shark-jaw junk brig',
  credit: 'after Jotade (2022)',
  reference: '../references/_ - 2026-12-14T094219.005.jpeg',
  length: 26,
  com: [0, -0.5, 0],
  view: { az: -72, el: 6, dist: 80, target: [0, 6, 0] },
  build(k, THREE) {
    const plank = k.wood(0xa9743e, { seed: 101, planks: 9 });
    const deck = k.wood(0xb9895a, { seed: 102, planks: 14 });
    const belly = k.metal(0x5e5650, { plates: true, cells: [6, 3], rust: 0.35, roughness: 0.6, metalness: 0.5 });
    const iron = k.metal(0x9a8478, { plates: true, cells: [3, 3], rust: 0.45, roughness: 0.55, metalness: 0.6 });
    const teal = k.matte(0x3fb3a3, 0.6);
    const gold = k.brass(0xd6a73a);
    const redPaint = k.matte(0xc0392e, 0.7);
    const spar = k.wood(0x6a4326, { seed: 103 });
    const gun = k.metal(0x2b2b2d, { roughness: 0.4, metalness: 0.85 });
    const bone = k.matte(0xf0e8d8, 0.5);

    k.hull({
      mat: plank, deckMat: deck, plank: 2.4, rail: k.wood(0x8a2a20, { seed: 104 }), railHeight: 1.0,
      stations: [
        { z: -11.5, hw: 2.0, top: 3.4, bot: 0.4 },
        { z: -9, hw: 3.2, top: 2.6, bot: -2.6, vee: 0.8 },
        { z: -2, hw: 3.6, top: 1.8, bot: -3.6, vee: 0.85 },
        { z: 5, hw: 3.4, top: 1.8, bot: -3.4, vee: 0.9 },
        { z: 9, hw: 2.8, top: 2.0, bot: -2.8 },
      ],
      weatherOpts: { dust: 0.35, grime: 0.4 },
    });
    k.hull({
      mat: belly, plank: 4, obstacle: false, keel: gun, rivets: { s: [0.12, 0.3], spacing: 0.7, r: 0.07, mat: gold },
      stations: [
        { z: -9.6, hw: 2.9, top: -1.2, bot: -2.8, vee: 1.1 },
        { z: -2, hw: 3.66, top: -1.6, bot: -3.9, vee: 1.1 },
        { z: 5, hw: 3.46, top: -1.6, bot: -3.7, vee: 1.1 },
        { z: 9.2, hw: 2.9, top: -1.2, bot: -3.0 },
      ],
    });
    k.both((s) => {
      k.tube([[s * 3.1, 2.5, -9.6], [s * 3.62, 1.4, -2], [s * 3.42, 1.4, 5], [s * 2.85, 1.6, 9]], 0.16, teal);
      k.tube([[s * 3.2, 1.9, -9.4], [s * 3.64, 0.8, -2], [s * 3.44, 0.8, 5], [s * 2.9, 1.0, 9]], 0.09, gold);
      for (let z = -6; z <= 5; z += 3.4) {
        k.porthole([s * 3.62, -0.9, z], [s, 0, 0], 0.55, 0x1a1410, { rim: gold });
      }
    });
    k.cabin({ profile: [[-11.6, 2.6], [-7.6, 2.0], [-7.6, 4.6], [-8.2, 5.2], [-11.0, 5.4], [-11.9, 4.8]], width: 6.2, mat: plank, trim: gold, bevel: 0.18 });
    k.tube([[-3.2, 5.25, -7.8], [-3.25, 5.5, -10.9], [3.25, 5.5, -10.9], [3.2, 5.25, -7.8]], 0.09, gold, { segs: 24 });
    k.both((s) => { for (const z of [-8.6, -10.2]) k.pane([s * 3.12, 3.9, z], [s, 0, 0], 0.9, 0.9, 0xffc66a, gold); });
    for (const x of [-1.6, 0, 1.6]) k.pane([x, 3.9, -11.75], [0, 0.2, -1], 0.9, 0.9, 0xffc66a, gold);

    // shark head prow: lofted skull and dropped lower jaw, riveted plate, hinge discs, teeth, eye
    const skull = k.loft({
      mat: iron, plank: 3, ring: 36, segs: 48,
      stations: [
        { z: 8.4, hw: 3.3, top: 4.0, bot: 0.2, vee: 0.6, wall: 0.7 },
        { z: 11.5, hw: 3.1, top: 4.5, bot: 0.7, vee: 0.6, wall: 0.7 },
        { z: 15, hw: 2.5, top: 3.9, bot: 0.9, vee: 0.65, wall: 0.75 },
        { z: 18, hw: 1.5, top: 2.9, bot: 1.0, vee: 0.8 },
        { z: 19.8, hw: 0.35, top: 2.1, bot: 1.4 },
      ],
      weatherOpts: { dust: 0.35, grime: 0.35 },
    });
    const jaw = k.loft({
      mat: iron, plank: 3, ring: 32, segs: 40, rot: [0.13, 0, 0], position: [0, -0.1, 0],
      stations: [
        { z: 9, hw: 3.0, top: 0.3, bot: -2.6, vee: 0.65, wall: 0.8 },
        { z: 12.5, hw: 2.7, top: 0.0, bot: -2.4, vee: 0.7, wall: 0.8 },
        { z: 16, hw: 1.9, top: -0.2, bot: -1.8, vee: 0.8 },
        { z: 18.6, hw: 0.5, top: -0.4, bot: -1.1 },
      ],
      weatherOpts: { dust: 0.2, grime: 0.45 },
    });
    k.loft({ mat: k.matte(0x1c100c, 0.95), stations: [
      { z: 10, hw: 2.4, top: 1.4, bot: -1.4 }, { z: 14, hw: 2.0, top: 1.4, bot: -1.0 }, { z: 17.5, hw: 1.0, top: 1.3, bot: -0.6 }, { z: 18.6, hw: 0.3, top: 1.2, bot: -0.3 }] });
    const upT = [], loT = [];
    for (let t = 0.34; t < 0.97; t += 0.055) for (const sr of [0.14, 0.36]) upT.push(skull.at(t, sr).add(new THREE.Vector3(0, -0.1, 0)));
    for (let t = 0.3; t < 0.97; t += 0.06) for (const sr of [0.64, 0.86]) loT.push(jaw.at(t, sr));
    upT.push(skull.at(0.99, 0.25)); loT.push(jaw.at(0.98, 0.75));
    k.teeth(upT, [0, -1, 0.12], 1.25, 0.26, bone);
    k.teeth(loT, [0, 1, 0.18], 1.1, 0.26, bone);
    for (const sr of [0.05, 0.95, 0.62, 0.88]) k.rivetsOn(skull, sr, 0.55, 0.09, gold, { t0: 0.05, t1: 0.7 });
    k.both((s) => {
      const e = skull.at(0.36, s > 0 ? 0.92 : 0.58), n = skull.normalAt(0.36, s > 0 ? 0.92 : 0.58);
      k.porthole(e.clone().addScaledVector(n, 0.12), n, 0.72, 0x6af2e0, { rim: gold });
      k.sphere(0.5, e.clone().addScaledVector(n, -0.1), k.glow(0x6af2e0, 2.4), 1, 16);
      const h = [s * 3.15, 0.5, 9.4];
      k.mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.45, 28), iron, { pos: h, rot: [0, 0, Math.PI / 2] });
      k.mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.6, 18), gold, { pos: [s * 3.3, 0.5, 9.4], rot: [0, 0, Math.PI / 2] });
      for (let g = 0; g < 3; g++) k.strakeOn(skull, s > 0 ? 0.97 - g * 0.035 : 0.53 + g * 0.035, 0.07, gun, { t0: 0.08 + g * 0.06, t1: 0.2 + g * 0.06, n: 8 });
    });
    k.panel([[-3.2, 0], [2.2, 0], [5.2, 4.2], [0.6, 1.2]], 0.35, redPaint, { origin: [0, 4.3, 12.5], xAxis: [0, 0, 1], yAxis: [0, 1, 0] });
    k.both((s) => k.spar([s * 0.42, 0.4, 12.6], [s * 0.42, 0.4, 19.4], 0.32, 0.3, gun));
    k.lathe([[0, 0], [0.9, 0], [0.95, 0.3], [0.8, 0.7], [0.5, 1]], [0, 0.4, 11.6], [0, 0.4, 13.4], gun, 18);
    k.both((s) => k.mesh(new THREE.TorusGeometry(0.36, 0.08, 8, 16), gold, { pos: [s * 0.42, 0.4, 19.4] }));

    // masts, crow's nest, junk sails
    const red = (seed, stencil = null) => ({ color: 0xd0473b, seed, seams: 1, stains: 0.35, edge: 0x7a2018, stencil });
    const masts = [
      { z: -1, h: 24, ch: 12, name: 'main junk', stencil: crest },
      { z: 4.5, h: 17, ch: 7.5, name: 'fore junk' },
      { z: 7.6, h: 14, ch: 5.5, name: 'jib junk' },
    ];
    const sails = masts.map((m, n) => {
      k.spar([0, 1.6, m.z], [0, m.h + 1, m.z - 0.6], 0.3 - n * 0.05, 0.14, spar);
      const sail = quadSail(k, {
        name: m.name, tack: [0, 3.4, m.z + 0.5 - (n ? 0 : 0)], head: [0, m.h - 0.5, m.z - 0.4],
        clew: [0, 4.4, m.z - m.ch * 0.55], peak: [0, m.h - 3.5, m.z - m.ch * 0.85],
        camber: 0.05, bellyDir: [1, 0, 0], nu: 10, nv: 12, battens: 6, battenK: 0.55, pins: { luff: 1, head: 0.7 }, slack: 1.025,
        mask: tatter({ seed: 111 + n, leech: 0.08, freq: 9, scallop: 0.16, battens: 6, holes: n === 0 ? [[0.62, 0.72, 0.035], [0.7, 0.45, 0.03]] : [] }),
        cloth: red(120 + n, m.stencil || null), sparMat: spar, sparR: 0.13, headSpar: true,
      });
      return sail;
    });
    k.spar([0, 19.5, -1.4], [0, 20.8, -1.5], 1.3, 1.1, plank);
    k.tube([[1.35, 20.9, -1.5], [0, 20.9, -0.15], [-1.35, 20.9, -1.5], [0, 20.9, -2.85], [1.35, 20.9, -1.5]], 0.09, teal, { closed: true });
    k.pennant([0, 25, -1.6], [0, 0.15, -1], 4.5, { color: 0xc0392e, stripe: 0xd0473b });
    // shroud ladders
    k.both((s) => {
      k.ratlines([0, 19.5, -1.4], [s * 3.5, 2.2, -2.6], [s * 3.5, 2.2, 0.6], 12);
      k.ratlines([0, 15, 4.2], [s * 3.4, 2.2, 3.4], [s * 3.4, 2.2, 5.6], 9);
    });
    k.rope([0, 25, -1.6], [0, 3.8, 18]);
    k.rope([0, 18, 4], { m: sails[0], i: sails[0].nu, j: sails[0].nv });

    // teal planing oars (rigid) along both flanks
    k.both((s) => {
      for (let n = 0; n < 4; n++) {
        const z = 4.5 - n * 3.6;
        const a = [s * 3.2, -2.8, z], b = [s * 4.4, -8.5, z - 3.0];
        k.spar(a, b, 0.16, 0.14, teal);
        k.panel([[0, -0.5], [2.6, -0.7], [3.2, 0], [2.6, 0.7], [0, 0.5]], 0.18, teal, {
          origin: b, xAxis: [s * 0.18, -0.85, -0.5], yAxis: [0, 0.5, -0.85],
        });
      }
    });

    // stern: propeller housing, crescent tail fins, ventral prop
    k.spar([0, 3.2, -11.2], [0, 3.2, -14.4], 1.6, 1.3, iron);
    k.sphere(1.3, [0, 3.2, -14.4], gun, [1, 1, 0.5], 14);
    k.cone(0.4, 2.2, [0, 3.2, -14.8], [0, 0, -1], gun, 8);
    k.both((s) => k.box([0.12, 2.6, 0.2], [s * 1.62, 3.2, -12.0], teal));
    const finCloth = { color: 0xd0473b, seed: 130, seams: 1, stains: 0.3, edge: 0x7a2018, stripes: [{ v0: 0.15, v1: 0.3, color: 0xf2ece2 }] };
    fanFin(k, { name: 'tail fin upper', pivot: [0, 4.4, -13.4], lead: [0, 1, 0.15], trail: [0, 0.35, -1], battens: 4, nv: 8, nu: 8,
      radius: (v) => 7.5 - 2.5 * v, mask: tatter({ scallop: 0.2, battens: 4, leech: 0.04 }), cloth: finCloth, sparMat: spar, sparR: 0.1, battenK: 0.7, interiorK: 0.05 });
    fanFin(k, { name: 'tail fin lower', pivot: [0, 2.0, -13.4], lead: [0, -1, 0.1], trail: [0, -0.3, -1], battens: 4, nv: 8, nu: 8,
      radius: (v) => 6.5 - 2 * v, mask: tatter({ scallop: 0.2, battens: 4 }), cloth: { ...finCloth, seed: 131 }, sparMat: spar, sparR: 0.1, battenK: 0.7, interiorK: 0.05 });
    k.spar([0, -2.6, -8.5], [0, -2.6, -11.6], 0.3, 0.3, gun);
    for (let b = 0; b < 3; b++) { const a = (b / 3) * Math.PI * 2; k.box([0.25, 2.0, 0.5], [Math.cos(a) * 0.9, -2.6 + Math.sin(a) * 0.9, -11.6], gun, [0, 0, a + Math.PI / 2]); }
  },
};

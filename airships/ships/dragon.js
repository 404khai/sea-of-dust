import { quadSail, tatter } from '../engine/sails.js';

// Wyrm corsair after the untitled black-sail dragon ship render.
// Read: tar-black hull over a blood-red belly, a horned iron dragon skull for a prow with a lower
// jaw of bone tusks, a needle bowsprit, two steeply raked masts flying huge torn black sails full
// of holes, and two ventral fin-masts with ragged black sails sweeping down and aft.
export default {
  id: 'dragon',
  name: 'Wyrm Corsair',
  archetype: 'Dragon-prow corsair',
  credit: 'after an untitled 3D render',
  reference: '../references/_ - 2026-12-14T093958.068.jpeg',
  length: 30,
  com: [0, 0, -1],
  view: { az: 52, el: 20, dist: 100, target: [0, 5, -6] },
  build(k) {
    const tar = k.wood(0x27221f, { seed: 81, planks: 9, tar: 0.25 });
    const deck = k.wood(0x6a3b2a, { seed: 82, planks: 14 });
    const red = k.wood(0x7a1e18, { seed: 83, planks: 6 });
    const iron = k.metal(0x3a3a3c, { roughness: 0.5, metalness: 0.75 });
    const bone = k.matte(0xd8cfb6, 0.55);
    const spar = k.wood(0x4a3020, { seed: 84 });

    k.hull({
      mat: tar, deckMat: deck, plank: 4, rail: iron, railHeight: 0.6,
      stations: [
        { z: -15, hw: 0.8, top: 2.8, bot: 1.6 },
        { z: -12, hw: 2.8, top: 2.4, bot: -0.6, vee: 0.9 },
        { z: -3, hw: 3.3, top: 1.4, bot: -1.4, vee: 0.9 },
        { z: 6, hw: 3.0, top: 1.3, bot: -1.3, vee: 1.0 },
        { z: 11, hw: 1.6, top: 1.4, bot: -0.6 },
        { z: 13, hw: 0.4, top: 1.4, bot: 0.4 },
      ],
      weatherOpts: { dust: 0.35, grime: 0.5 },
    });
    k.hull({
      mat: red, plank: 3, obstacle: false, keel: iron, rivets: { s: [0.1, 0.25], spacing: 0.6, r: 0.06, mat: iron },
      stations: [
        { z: -12.5, hw: 2.4, top: 0.4, bot: -1.0, vee: 1.2 },
        { z: -3, hw: 3.15, top: -0.4, bot: -2.4, vee: 1.3 },
        { z: 6, hw: 2.85, top: -0.4, bot: -2.3, vee: 1.3 },
        { z: 11.5, hw: 1.2, top: -0.1, bot: -1.2 },
        { z: 13, hw: 0.2, top: 0.2, bot: -0.2 },
      ],
      weatherOpts: { dust: 0.1, grime: 0.5 },
    });
    // iron gunwale cap with barbs, and ribs of bone on deck
    k.both((s) => {
      k.tube([[s * 2.2, 2.5, -13], [s * 3.3, 1.5, -3], [s * 3.0, 1.4, 6], [s * 1.4, 1.5, 12]], 0.14, iron);
      k.tube([[s * 2.6, -0.2, -12], [s * 3.4, -0.4, -3], [s * 3.1, -0.4, 6], [s * 1.5, -0.2, 11.5]], 0.1, iron);
      for (let z = -11; z < 10; z += 2.4) k.cone(0.14, 1.2, [s * 3.15, 1.5, z], [s, 0.3, -0.6], iron, 5);
    });
    for (let z = -3.5; z <= 4; z += 2.5) k.tube([[1.8, 1.2, z], [1.2, 3.3, z - 0.3], [0, 4.0, z - 0.5], [-1.2, 3.3, z - 0.3], [-1.8, 1.2, z]], 0.12, bone, { segs: 20 });
    k.cabin({ profile: [[-14.6, 2.6], [-9.8, 2.0], [-9.8, 4.0], [-10.6, 4.5], [-13.6, 5.0], [-15.0, 4.4]], width: 4.8, mat: tar, trim: iron, bevel: 0.16 });
    k.both((s) => { for (const z of [-10.8, -12.3]) k.pane([s * 2.42, 3.4, z], [s, 0, 0], 0.6, 0.8, 0xff7a3a, iron); });
    k.pane([0, 3.6, -14.75], [0, 0.3, -1], 1.4, 0.7, 0xff7a3a, iron);

    // dragon skull prow: long lofted snout, dropped jaw, horns, brow spines, ember eyes, bone fangs
    const head = k.loft({
      mat: iron, ring: 36, segs: 56,
      stations: [
        { z: 10.5, hw: 2.6, top: 3.0, bot: -0.2, vee: 0.6, wall: 0.7 },
        { z: 13.5, hw: 2.3, top: 3.6, bot: 0.3, vee: 0.6, wall: 0.7 },
        { z: 17, hw: 1.5, top: 2.8, bot: 0.6, vee: 0.75, wall: 0.8 },
        { z: 20.5, hw: 0.9, top: 2.2, bot: 0.8, vee: 0.9 },
        { z: 23, hw: 0.45, top: 1.7, bot: 0.9 },
        { z: 24.2, hw: 0.12, top: 1.3, bot: 1.0 },
      ],
      weatherOpts: { dust: 0.3, grime: 0.4 },
    });
    const jaw = k.loft({
      mat: iron, ring: 30, segs: 40, rot: [0.17, 0, 0], position: [0, 0, 0],
      stations: [
        { z: 11, hw: 2.2, top: 0.2, bot: -1.6, vee: 0.7 },
        { z: 15, hw: 1.6, top: -0.1, bot: -1.4, vee: 0.8 },
        { z: 19, hw: 0.9, top: -0.3, bot: -1.1 },
        { z: 21.2, hw: 0.3, top: -0.4, bot: -0.8 },
      ],
    });
    k.loft({ mat: k.matte(0x3a0c08, 0.9), stations: [{ z: 11.5, hw: 1.8, top: 0.9, bot: -0.9 }, { z: 16, hw: 1.2, top: 0.9, bot: -0.6 }, { z: 20.5, hw: 0.5, top: 1.0, bot: -0.3 }] });
    const up = [], lo = [];
    for (let t = 0.2; t < 0.9; t += 0.06) for (const sr of [0.12, 0.38]) up.push(head.at(t, sr));
    for (let t = 0.12; t < 0.95; t += 0.07) for (const sr of [0.66, 0.84]) lo.push(jaw.at(t, sr));
    k.teeth(up, [0, -1, 0.25], 1.5, 0.22, bone);
    k.teeth(lo, [0, 1, 0.3], 2.0, 0.3, bone);
    k.both((s) => {
      const e = head.at(0.32, s > 0 ? 0.93 : 0.57), n = head.normalAt(0.32, s > 0 ? 0.93 : 0.57);
      k.sphere(0.38, e.clone().addScaledVector(n, 0.05), k.glow(0xff5a2a, 2.6), [1, 0.6, 1.3], 12);
      k.tube([[s * 1.3, 3.2, 12.5], [s * 2.2, 4.6, 10.5], [s * 2.6, 5.2, 7.5], [s * 2.4, 4.6, 5.8]], 0.32, iron, { segs: 24 });
      k.cone(0.34, 1.8, [s * 2.4, 4.6, 5.8], [0, -0.4, -1], bone, 6);
      for (let t = 0.1; t < 0.6; t += 0.1) k.cone(0.16, 1.4, head.at(t, s > 0 ? 0.04 : 0.46), [s * 1, 0.2, -0.6], iron, 5);
    });
    for (let t = 0.05; t < 0.9; t += 0.075) {
      const p = head.at(t, 0.75);
      k.panel([[-0.7, 0], [0.7, 0], [-1.1, 1.6 - t]], 0.12, iron, { origin: p.toArray(), xAxis: [0, 0, 1], yAxis: [0, 1, 0] });
    }
    k.rivetsOn(head, 0.97, 0.45, 0.07, bone, { t0: 0.1, t1: 0.7 });
    k.rivetsOn(head, 0.53, 0.45, 0.07, bone, { t0: 0.1, t1: 0.7 });
    k.spar([0, 1.2, 23.8], [0, 1.9, 31], 0.12, 0.04, iron);

    // two raked masts with torn black sails
    const black = (seed) => ({ color: 0x232527, seed, seams: 6, seamAxis: 'u', stains: 0.15, edge: 0x0b0b0b });
    const fore = [[0, 1.4, 4], [0, 21, -3]], main = [[0, 1.4, -5], [0, 30, -17]];
    k.spar(fore[0], fore[1], 0.26, 0.12, spar);
    k.spar(main[0], main[1], 0.34, 0.14, spar);
    k.spar([0, 1.6, 6], [0, 10, -10], 0.1, 0.08, spar);
    const fs = quadSail(k, {
      name: 'fore sail', brace: -0.45, tack: [0, 4.4, 3.4], clew: [0, 5.0, -9], peak: [0, 19.4, -12], head: [0, 20.2, -2.6],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 11, nv: 11, pins: { luff: 1, head: 1 }, slack: 1.03,
      mask: tatter({ seed: 91, leech: 0.22, foot: 0.12, freq: 7, holes: [[0.55, 0.55, 0.09], [0.3, 0.3, 0.06], [0.75, 0.8, 0.05]] }),
      cloth: black(92), sparMat: spar, sparR: 0.12, headSpar: true,
    });
    const ms = quadSail(k, {
      name: 'main sail', brace: -0.5, tack: [0, 4.4, -5.6], clew: [0, 5.2, -23], peak: [0, 28.4, -28], head: [0, 29.0, -16.4],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 12, nv: 13, pins: { luff: 1, head: 1 }, slack: 1.03,
      mask: tatter({ seed: 93, leech: 0.2, foot: 0.1, freq: 8, holes: [[0.62, 0.6, 0.1], [0.4, 0.82, 0.06], [0.82, 0.35, 0.07]] }),
      cloth: black(94), sparMat: spar, sparR: 0.13, headSpar: true,
    });
    
    // ventral fin-masts
    k.spar([0, -2.0, 1], [0, -15, -9], 0.2, 0.08, spar);
    k.spar([0, -1.8, -6], [0, -11.5, -17], 0.18, 0.08, spar);
    quadSail(k, {
      name: 'ventral fore', brace: -0.35, tack: [0, -2.2, 0.4], head: [0, -14.6, -9.2], peak: [0, -14, -10], clew: [0, -1.8, -6.0],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 8, nv: 11, pins: { luff: 1, foot: 1 },
      mask: tatter({ seed: 95, leech: 0.22, freq: 6, holes: [[0.5, 0.4, 0.08]] }), cloth: black(96), sparMat: spar, sparR: 0.1,
    });
    quadSail(k, {
      name: 'ventral aft', brace: -0.35, tack: [0, -1.9, -6.6], head: [0, -11.4, -17.2], peak: [0, -10.6, -18], clew: [0, -1.0, -13.5],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 8, nv: 10, pins: { luff: 1, foot: 1 },
      mask: tatter({ seed: 97, leech: 0.2, freq: 6 }), cloth: black(98), sparMat: spar, sparR: 0.1,
    });
    k.rope(main[1], [0, 2.4, 22]); k.rope(fore[1], [0, 2.2, 24]);
    k.rope(main[1], [3, 1.6, -8]); k.rope(main[1], [-3, 1.6, -8]);
    k.rope(main[1], { m: ms, i: ms.nu, j: ms.nv });
    k.rope(fore[1], { m: fs, i: fs.nu, j: fs.nv });
    k.rope([0, -15, -9], [0, -0.6, 19]);
    k.pennant(main[1], [0, 0.2, -1], 4.5, { color: 0x151515, stripe: 0x7a1e18 });
  },
};

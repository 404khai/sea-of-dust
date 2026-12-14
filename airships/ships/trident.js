import { quadSail, tatter } from '../engine/sails.js';

// Magipunk lugger after the "Trident's Wake" banner art.
// Read: long low tarred hull with a three-tined iron prow and a crest of back-swept spikes,
// a big off-white lug sail with a red ring sigil, a dark jib-like aft sail, a light foremast
// with a lantern string to the bow, and two ventral masts flying dark and white sails below.
const sigil = (g, w, h) => {
  g.translate(w * 0.5, h * 0.5);
  g.strokeStyle = '#b3261c'; g.fillStyle = '#b3261c';
  g.lineWidth = w * 0.05; g.beginPath(); g.arc(0, 0, w * 0.2, 0, Math.PI * 2); g.stroke();
  g.lineWidth = w * 0.03; g.beginPath(); g.arc(0, 0, w * 0.12, 0.6, Math.PI * 1.85); g.stroke();
  g.beginPath(); g.arc(w * 0.015, -w * 0.01, w * 0.045, 0, Math.PI * 2); g.fill();
  g.fillRect(w * 0.18, -w * 0.012, w * 0.12, w * 0.024);
};

export default {
  id: 'trident',
  name: "Trident's Wake",
  archetype: 'Magipunk lugger',
  credit: "after the Trident's Wake banner",
  reference: "../references/View topic - Trident's Wake (OOC, Magipunk, Open).jpeg",
  length: 28,
  com: [0, 0, -1],
  view: { az: 68, el: 9, dist: 82, target: [0, 2, -2] },
  build(k) {
    const hullWood = k.wood(0x3e2a1e, { seed: 21, planks: 9, tar: 0.15 });
    const deck = k.wood(0x6b4a30, { seed: 22, planks: 14 });
    const iron = k.metal(0x2a2624, { roughness: 0.55, metalness: 0.7 });
    const spar = k.wood(0x2e1f15, { seed: 23 });
    const ochre = k.matte(0xb2802e, 0.6, { metalness: 0.3 });

    k.hull({
      mat: hullWood, deckMat: deck, plank: 4, rail: iron, railHeight: 0.6, keel: iron,
      wales: [{ s: 0.12, r: 0.1, mat: ochre }, { s: 0.28, r: 0.06, mat: iron }],
      stations: [
        { z: -13, hw: 0.6, top: 2.6, bot: 1.4 },
        { z: -10.5, hw: 2.0, top: 2.3, bot: -1.0, vee: 1.1 },
        { z: -4, hw: 2.4, top: 1.3, bot: -1.9, vee: 1.2 },
        { z: 4, hw: 2.2, top: 1.2, bot: -1.8, vee: 1.3 },
        { z: 10, hw: 1.3, top: 1.4, bot: -1.2, vee: 1.4 },
        { z: 13.5, hw: 0.2, top: 1.6, bot: -0.1 },
      ],
      weatherOpts: { dust: 0.45, grime: 0.5 },
    });
    // ochre trim strake and amber ports
    for (let z = -8; z <= 6; z += 2.8) k.both((s) => k.porthole([s * 2.36, -0.4, z], [s, 0, 0], 0.22, 0xffb547));
    k.box([4.0, 1.6, 4.5], [0, 2.8, -9.8], hullWood);
    k.box([4.4, 0.15, 4.9], [0, 3.65, -9.8], spar);

    // trident prow and crest spikes
    k.tube([[0, 1.1, 13.2], [0, 1.0, 17], [0, 1.3, 21.5]], 0.16, iron);
    k.both((s) => k.tube([[s * 0.3, 0.9, 12.5], [s * 1.2, 0.3, 16], [s * 2.6, 0.5, 19.2]], 0.12, iron));
    k.cone(0.22, 1.4, [0, 1.3, 21.5], [0, 0.1, 1], iron);
    for (let z = -9; z <= 11; z += 1.8) k.both((s) => k.cone(0.24, 2.6 + 0.8 * Math.sin(z), [s * 2.0, 1.5, z], [s * 0.7, 0.5, -0.9], iron, 5));
    k.both((s) => k.cone(0.4, 5, [s * 1.6, -0.6, 9.5], [s * 0.35, -0.25, 1], iron, 6));

    // masts
    const main = [[0, 1.2, -1], [0, 21, -3.6]];
    k.spar(main[0], main[1], 0.3, 0.16, spar);
    k.spar([0, 1.2, 8], [0, 13, 6.2], 0.18, 0.1, spar);
    k.spar([0, 18.5, 2.5], [0, 16.4, -10.8], 0.14, 0.1, spar); // lug yard
    k.lanterns([0, 12.6, 6.3], [0, 1.6, 20.5], 7, 0xffd062, 0.6);

    const white = { color: 0xe9e3d4, seed: 31, seams: 7, seamAxis: 'u', stains: 0.4, stencil: sigil, edge: 0x6a5c48 };
    const mainSail = quadSail(k, {
      name: 'main lug', tack: [0, 3.0, -0.8], clew: [0, 3.6, -10.6], peak: [0, 16.4, -10.8], head: [0, 18.5, 2.3],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 12, nv: 12, pins: { luff: 0.9, head: 1, foot: 0.1 }, battens: 0,
      mask: tatter({ seed: 3, leech: 0.03, freq: 14 }), cloth: white, sparMat: spar, luffSpar: false, footSpar: true, sparR: 0.12,
    });
    const dark = { color: 0x2b2a29, seed: 33, seams: 5, seamAxis: 'u', stains: 0.2, edge: 0x111111 };
    quadSail(k, {
      name: 'aft sail', tack: [0, 3.6, -10.2], clew: [0, 2.6, -19], peak: [0, 13.2, -12.0], head: [0, 13.6, -11.2],
      camber: 0.04, bellyDir: [1, 0, 0], nu: 10, nv: 10, pins: { luff: 1, foot: 0.05 },
      mask: tatter({ seed: 5, leech: 0.12, freq: 7 }), cloth: dark, sparMat: spar, sparR: 0.1,
    });
    k.spar([0, 1.2, -10.4], [0, 13.8, -11.3], 0.16, 0.08, spar);
    quadSail(k, {
      name: 'fore sail', tack: [0, 2.0, 7.8], clew: [0, 2.2, 1.5], peak: [0, 10.5, 2.8], head: [0, 12.4, 6.4],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 9, nv: 9, pins: { luff: 1, head: 0.8 },
      mask: tatter({ seed: 7, leech: 0.08 }), cloth: { ...white, stencil: null, seed: 35 }, sparMat: spar, sparR: 0.08,
    });

    // ventral masts with a dark and a sigil-white sail
    k.spar([0, -1.6, 0.5], [0, -14, -4.5], 0.22, 0.1, spar);
    k.spar([0, -1.4, -6], [0, -11.5, -11.5], 0.2, 0.1, spar);
    quadSail(k, {
      name: 'ventral dark', tack: [0, -1.9, 0], head: [0, -13.6, -4.5], peak: [0, -13.4, -5.0], clew: [0, -2.2, -6.0],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 8, nv: 10, pins: { luff: 1, foot: 1 },
      mask: tatter({ seed: 9, leech: 0.1, freq: 6 }), cloth: { ...dark, seed: 37 }, sparMat: spar, sparR: 0.1,
    });
    quadSail(k, {
      name: 'ventral white', tack: [0, -1.8, -6.4], head: [0, -11.2, -11.4], peak: [0, -10.6, -12.2], clew: [0, -2.2, -13],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 8, nv: 10, pins: { luff: 1, foot: 1 },
      mask: tatter({ seed: 11, leech: 0.08, freq: 6 }), cloth: { ...white, seed: 39 }, sparMat: spar, sparR: 0.1,
    });
    k.pennant([0, 21, -3.6], [0, 0.1, -1], 5, { color: 0x1e1c1b, stripe: 0xb3261c });
    k.pennant([0, -14, -4.5], [0, -0.1, -1], 3, { color: 0x1e1c1b, stripe: 0xe9e3d4 });

    k.rope(main[1], [0, 1.6, 13]);
    k.rope(main[1], [2.2, 1.2, -6]); k.rope(main[1], [-2.2, 1.2, -6]);
    k.rope(main[1], { m: mainSail, i: mainSail.nu, j: mainSail.nv });
    k.rope([0, -14, -4.5], [0, 0.5, 13]);
  },
};

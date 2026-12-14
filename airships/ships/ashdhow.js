import { quadSail, tatter } from '../engine/sails.js';
import * as S from '../engine/sculpt.js';

// Ash-dhow: four-masted ragged junk-schooner after the untitled charcoal silhouette study.
// Read: very long low black hull with a tall hooked prow, steeply raked masts, crescent batwing
// sails with fully battened, torn, spiky leeches; long spars overhang the stern. Monochrome.
export default {
  id: 'ashdhow',
  name: 'Ash Dhow',
  archetype: 'Ragged junk-schooner',
  credit: 'after an untitled silhouette study',
  reference: '../references/_ - 2026-12-14T042617.058.jpeg',
  length: 36,
  com: [0, 0, 0],
  view: { az: 90, el: 4, dist: 118, target: [0, 11, -6] },
  sculpts: {
    // carved swan-neck prow: a tapering neck rising from the stem, curling back into a scroll volute,
    // with a raised spine ridge and carved notches down its face
    prow: () => {
      const tar = 0x262422, notch = 0x0e0d0c;
      const neck = S.strand([[0, 1.6, 16.6], [0, 3.2, 18.4], [0, 6.0, 19.6], [0, 9.0, 19.5], [0, 11.0, 18.4], [0, 11.6, 17.0]], [0.66, 0.56, 0.46, 0.4, 0.34, 0.34], tar, 0.25);
      const curl = S.volute([0, 10.3, 16.85], [0, 0, 1], [0, 1, 0], { r0: 0.95, turns: 1.3, r1: 0.1, t0: 0.34, t1: 0.09, n: 40 });
      const pinch = (f, k) => (x, y, z) => f(x * k, y, z) / k;
      let f = pinch(S.union(neck, S.recolor(curl, tar), 0.15), 1.6);
      f = S.union(f, S.strand([[0, 2.2, 17.6], [0, 5.5, 19.9], [0, 9.2, 19.9], [0, 11.3, 18.7]], [0.12, 0.1, 0.09, 0.05], tar), 0.12);
      for (let i = 0; i < 9; i++) { const y = 2.6 + i * 0.9; f = S.subtract(f, S.mirrorX(S.box([0.42, y, 19.0 + Math.sin(i * 0.4) * 0.5], [0.1, 0.12, 0.9], 0.04, [0, 0, 0], notch)), 0.04); }
      f = S.displace(f, S.hammered(0.02, 2.8, 5));
      return { sdf: f, bounds: [[-1.4, 0.6, 15.2], [1.4, 12.6, 21.0]], cell: 0.028, smooth: 6 };
    },
  },
  build(k) {
    const hull = k.wood(0x2a2827, { seed: 51, planks: 7, tar: 0.25 });
    const deck = k.wood(0x3e3a36, { seed: 52, planks: 12 });
    const spar = k.wood(0x1c1a19, { seed: 53 });
    const H = k.hull({
      mat: hull, deckMat: deck, plank: 5, keel: spar, wales: [{ s: 0.1, r: 0.09, mat: spar }, { s: 0.25, r: 0.06, mat: spar }], strakes: 6, lap: 0.12, crown: 0.04, tumble: 0.08, sheer: [0.6, 1.4], seed: 2, seams: 3.0, seamDepth: 0.05,
      stations: [
        { z: -17, hw: 0.4, top: 1.2, bot: 0.4 },
        { z: -14, hw: 1.7, top: 1.0, bot: -1.3, vee: 1.3 },
        { z: -4, hw: 2.4, top: 0.8, bot: -1.9, vee: 1.3 },
        { z: 8, hw: 2.2, top: 0.9, bot: -1.8, vee: 1.4 },
        { z: 16.5, hw: 1.0, top: 1.5, bot: -1.0, vee: 1.5 },
        { z: 20.5, hw: 0.3, top: 3.2, bot: 0.4 },
      ],
      weatherOpts: { dust: 0.25, grime: 0.5 },
    });
    k.helm([0, 2.03, -12.5], { r: 0.6, mat: spar, trim: hull, post: 1.0 });
    // hooked prow and the stern overhang spars
    // scaled 1.45x about the neck base so the swan neck reads at gallery scale; the base stays on the stem
    k.sculpt('prow', k.sculptMat(0.8, 0.05), { pos: [0, 1.6 - 1.45 * 1.6, 19.0 - 1.45 * 16.6], scale: [1.45, 1.45, 1.45] });
    k.both((s) => k.tube([[s * 0.6, 1.0, -16], [s * 0.9, 0.6, -20], [s * 1.1, 0.3, -24.5]], 0.14, spar));
    k.tube([[0, -0.5, -15], [0, -1.6, -20], [0, -2.0, -26]], 0.16, spar);
    k.both((s) => { for (let z = -12; z <= 14; z += 2) k.box([0.12, 0.9, 0.12], [s * 2.1, 1.35, z], spar); k.tube([[s * 1.7, 1.8, -14], [s * 2.2, 1.8, -4], [s * 2.1, 1.8, 8], [s * 1.2, 2.2, 15]], 0.06, spar); });

    const deckAt = (t, s, dy = 0) => { const p = H.at(t, Math.min(0.14, s)); const q = H.at(t, 1 - Math.min(0.14, s)); const top = H.at(t, 0.0); return [((s < 0.5 ? p.x : q.x) * 0.68), top.y + dy, p.z]; };
    for (const [t, s, w] of [[0.3, 0.12, 0.55], [0.34, 0.14, 0.45], [0.62, 0.88, 0.6], [0.46, 0.9, 0.45]])
      k.crate(deckAt(t, s, w * 0.5), [w, w * 0.8, w], hull, spar, [0, (t * 6) % 0.4 - 0.2, 0]);
    for (const [t, s] of [[0.40, 0.1], [0.54, 0.9]]) k.coil(deckAt(t, s, 0.04), 0.32, k.cordage(), 3);

    const rake = 0.32;
    const masts = [
      { z: 13, h: 16, ch: 8.5 },
      { z: 8, h: 22, ch: 11.5 },
      { z: -1.5, h: 28, ch: 18 },
      { z: -10, h: 31, ch: 21 },
    ];
    const ash = (seed) => ({ color: 0x3b3b3d, seed, seams: 1, stains: 0.15, edge: 0x141414 });
    masts.forEach((m, n) => {
      const top = [0, 1 + m.h, m.z - m.h * Math.tan(rake) * 0.55];
      k.spar([0, 0.8, m.z], top, 0.24, 0.1, spar);
      const L = (t) => [0, 1.8 + (m.h - 1.2) * t, m.z - (m.h - 1.2) * t * Math.tan(rake) * 0.55];
      // crab-claw plan: the yard leaves the mast at 3/4 height and rakes steeply up and aft to a tall
      // pointed peak; the leech between peak and boom end is scooped into a deep crescent
      const tack = L(0.06), head = L(0.74);
      const sail = quadSail(k, {
        name: `junk ${n + 1}`, tack, head,
        clew: [0, tack[1] + 0.6, tack[2] - m.ch * 1.5], peak: [0, head[1] + m.h * 0.62, head[2] - m.ch * 0.55],
        camber: 0.06, bellyDir: [1, 0, 0], nu: 11, nv: 13, battens: 6, battenK: 0.5, pins: { luff: 1, head: 1 }, slack: 1.03,
        mask: tatter({ seed: 61 + n, crescent: 0.62, leech: 0.06, freq: 6, scallop: 0.2, battens: 6 }), cloth: ash(70 + n), sparMat: spar, sparR: 0.12, headSpar: true, footSpar: true,
      });
      k.rope(top, [0, 1.2, m.z + 8]);
      k.rope(top, { m: sail, i: sail.nu, j: sail.nv });
      k.rope([0, 1.0, m.z - 7], { m: sail, i: sail.nu, j: 0 });
    });
    k.pennant([0, 31, -8 - 30 * Math.tan(rake) * 0.55], [0, 0, -1], 4, { color: 0x1a1a1a, stripe: 0x555555 });
  },
};

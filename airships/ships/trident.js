import { quadSail, tatter } from '../engine/sails.js';
import * as S from '../engine/sculpt.js';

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

// red slash marks for the under-sails: a broken ring and three brush strokes, like the banner art
const marks = (g, w, h) => {
  g.translate(w * 0.42, h * 0.5);
  g.strokeStyle = '#b3261c'; g.fillStyle = '#b3261c'; g.lineCap = 'round';
  g.lineWidth = w * 0.045; g.beginPath(); g.arc(0, 0, w * 0.16, 0.4, Math.PI * 1.7); g.stroke();
  g.beginPath(); g.arc(0, 0, w * 0.05, 0, Math.PI * 2); g.fill();
  g.lineWidth = w * 0.03;
  for (const [x, y, l] of [[0.24, -0.2, 0.16], [0.28, -0.05, 0.2], [0.24, 0.1, 0.14]]) { g.beginPath(); g.moveTo(w * x, h * y); g.lineTo(w * (x + l), h * (y - l * 0.35)); g.stroke(); }
};

export default {
  id: 'trident',
  name: "Trident's Wake",
  archetype: 'Magipunk lugger',
  credit: "after the Trident's Wake banner",
  reference: "../references/View topic - Trident's Wake (OOC, Magipunk, Open).jpeg",
  length: 28,
  com: [0, 0, -1],
  view: { az: 108, el: 2, dist: 84, target: [0, 1, 1] },
  hero: { k: 1.6, shift: [0, 2, 0] },
  sculpts: {
    // forged trident prow: tapering tines with swept barbs, a ribbed collar and ochre scroll volutes
    trident: () => {
      const iron = 0x2c2826, ochre = 0xb2802e;
      const tine = (pts, r0) => S.strand(pts, (t) => r0 * (1 - t * 0.92) + 0.015, undefined, 0.12);
      const pinch = (f, kx) => (x, y, z) => f(x * kx, y, z) / kx;
      const barb = (p, d, L, r) => S.strand([p, [p[0] + d[0] * L * 0.5, p[1] + d[1] * L * 0.5 + 0.05, p[2] + d[2] * L * 0.5], [p[0] + d[0] * L, p[1] + d[1] * L, p[2] + d[2] * L]], [r, r * 0.5, 0.01]);
      let f = S.unionAll([
        // the centre tine is a curved forged blade: flattened sideways and sweeping up like a scythe
        pinch(tine([[0, 1.05, 13.6], [0, 1.1, 17.4], [0, 1.6, 21.2], [0, 2.9, 24.4], [0, 4.7, 26.4]], 0.95), 1.7),
        S.mirrorX(tine([[0.35, 0.95, 13.6], [1.4, 0.5, 16.2], [2.7, 0.65, 18.6], [3.6, 1.5, 21.0], [3.95, 2.9, 22.7]], 0.58)),
        S.mirrorX(barb([0.12, 2.5, 23.4], [0.7, -0.35, -0.6], 1.5, 0.22)),
        S.mirrorX(barb([3.7, 1.9, 21.5], [0.6, -0.1, -0.8], 1.3, 0.18)), S.mirrorX(barb([3.4, 1.4, 20.6], [-0.7, 0.1, -0.7], 1.2, 0.16)),
        S.cone([0, 1.15, 13.0], [0, 1.0, 14.4], 0.72, 0.48),
      ], 0.18);
      f = S.displace(S.recolor(f, iron), S.hammered(0.012, 2.5, 2));
      const rings = S.unionAll([13.25, 13.75, 14.25].map((z) => S.cone([0, 1.12 - (z - 13) * 0.1, z - 0.06], [0, 1.12 - (z - 13) * 0.1, z + 0.06], 0.76 - (z - 13) * 0.17, 0.76 - (z - 13) * 0.17, ochre)));
      const scroll = S.mirrorX(S.volute([0.62, 1.15, 14.0], [0, 1, 0], [0, 0, 1], { r0: 0.55, turns: 1.4, r1: 0.1, t0: 0.12, t1: 0.05, color: ochre }));
      f = S.union(f, S.union(rings, scroll), 0.05);
      return { sdf: f, bounds: [[-4.7, -0.4, 12.2], [4.7, 5.4, 27.4]], cell: 0.05, smooth: 1 };
    },
  },
  build(k, THREE) {
    const hullWood = k.wood(0x3e2a1e, { seed: 21, planks: 9, tar: 0.15 });
    const deck = k.wood(0x6b4a30, { seed: 22, planks: 14 });
    const iron = k.metal(0x4a443e, { roughness: 0.5, metalness: 0.72 });
    const ironLight = k.metal(0x7d766a, { roughness: 0.42, metalness: 0.72 });
    const spar = k.wood(0x2e1f15, { seed: 23 });
    const ochre = k.matte(0xb2802e, 0.6, { metalness: 0.3 });

    const H = k.hull({
      mat: hullWood, deckMat: deck, plank: 4, rail: iron, railHeight: 0.6, keel: iron, strakes: 6, lap: 0.12, crown: 0.04, tumble: 0.1, sheer: [0.7, 0.5], seed: 3, seams: 3.4, seamDepth: 0.05,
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
    // painted teal band with ochre edging over the waterline, like the banner art
    const teal = k.wood(0x2f5864, { seed: 24, planks: 6 });
    k.hull({
      mat: teal, plank: 4, obstacle: false, strakes: 3, lap: 0.06, seed: 4,
      wales: [{ s: 0.2, r: 0.07, mat: ochre, t0: 0.08, t1: 0.92 }, { s: 0.33, r: 0.07, mat: ochre, t0: 0.12, t1: 0.88 }],
      stations: [
        { z: -10.6, hw: 2.06, top: 0.6, bot: -0.6, vee: 1.1 },
        { z: -4, hw: 2.46, top: 0.1, bot: -1.0, vee: 1.2 },
        { z: 4, hw: 2.26, top: 0.0, bot: -0.95, vee: 1.3 },
        { z: 10, hw: 1.36, top: 0.5, bot: -0.5, vee: 1.4 },
        { z: 13.4, hw: 0.25, top: 1.2, bot: 0.4 },
      ],
    });
    for (let z = -8; z <= 6; z += 2.8) k.both((s) => k.porthole([s * 2.42, -0.45, z], [s, 0, 0], 0.24, 0xffb547, { rim: ochre, glass: true, glow: 0.5 }));

    // stern castle: curved-roof beveled cabin with lit windows, a gallery rail and a rudder blade
    k.cabin({ profile: [[-12.9, 1.8], [-7.4, 1.2], [-7.4, 3.6], [-8.6, 3.9], [-11.6, 4.3], [-13.3, 4.0]], width: 3.9, mat: hullWood, trim: ochre, bevel: 0.15 });
    k.tube([[-1.95, 4.0, -7.6], [-1.95, 4.3, -11.5], [-1.7, 4.15, -13.3], [1.7, 4.15, -13.3], [1.95, 4.3, -11.5], [1.95, 4.0, -7.6]], 0.07, ochre, { segs: 40 });
    k.both((s) => { for (const z of [-8.4, -9.8, -11.2]) k.pane([s * 1.98, 2.7, z], [s, 0, 0], 0.7, 0.9, 0xffb547, ochre); });
    k.pane([0, 3.0, -13.0], [0, 0.25, -1], 1.6, 0.8, 0xffb547, ochre);

    // trident prow (baked SDF sculpt) and its socket
    k.sculpt('trident', k.sculptMat(0.45, 0.7));
    k.lathe([[0, 0], [0.5, 0], [0.62, 0.4], [0.5, 1], [0, 1]], [0, 1.0, 12.4], [0, 1.05, 13.3], ochre, 16);
    // swept crest blades along both gunwales and long dark fore-fins under the bow: solid tapered fins
    for (let z = -9; z <= 11; z += 1.6) k.both((s) => k.fin({ root: k.onSurface([s * 1.95, 1.25, z + 0.4], [-s, -1, 0], 1.5).add(new THREE.Vector3(-s * 0.05, -0.05, 0)).toArray(), tip: [s * 3.0, 3.4 + 0.6 * Math.sin(z * 1.7), z - 1.9], dir: [0, -0.3, -1], chord: [1.2, 0.12], thick: 0.1, camber: 0.04, bend: [s * 0.15, 0, 0.25], tipRound: 0.15, nu: 12, nv: 10, mat: iron }));
    k.both((s) => k.strakeOn(H, s > 0 ? 0.44 : 0.56, 0.05, ironLight, { t0: 0.1, t1: 0.9 }));
    k.fin({ root: [0, 1.0, -12.3], tip: [0, -2.1, -13.9], dir: [0, 0.1, -1], chord: [2.2, 1.1], thick: 0.12, camber: 0, tipRound: 0.2, nu: 14, nv: 10, mat: iron });

    const deckAt = (t, s, dy = 0) => { const p = H.at(t, Math.min(0.14, s)); const q = H.at(t, 1 - Math.min(0.14, s)); const top = H.at(t, 0.0); return [((s < 0.5 ? p.x : q.x) * 0.68), top.y + dy, p.z]; };
    for (const [t, s, w] of [[0.34, 0.1, 0.8], [0.40, 0.12, 0.65], [0.62, 0.9, 0.9], [0.50, 0.88, 0.7]])
      k.crate(deckAt(t, s, w * 0.5), [w, w * 0.8, w], deck, ochre, [0, (t * 8) % 0.5 - 0.25, 0]);
    k.cannon(deckAt(0.72, 0.1, 0.05), [0.2, 0.1, 1], iron, ochre, 1.0);
    k.coil(deckAt(0.44, 0.08, 0.05), 0.45, k.cordage(), 4);
    k.coil(deckAt(0.56, 0.92, 0.05), 0.4, k.cordage(), 3);

    // deck clutter: barrels, crates, coiled line
    const hoop = k.matte(0x2a2420, 0.5, { metalness: 0.6 });
    for (const [x, z] of [[1.2, 3.2], [0.4, 3.6], [1.0, 4.4], [-1.1, -4.6]]) k.barrel([x, 1.15, z], 0.38, 0.95, spar, hoop);
    k.box([1.1, 0.8, 1.1], [-1.0, 1.5, 3.4], deck, [0, 0.3, 0], 0.12);
    k.box([0.9, 0.7, 0.9], [-1.2, 2.2, 3.5], deck, [0, -0.2, 0], 0.12);
    k.mesh(new THREE.TorusGeometry(0.42, 0.11, 6, 18), k.cordage(), { pos: [0.9, 1.2, -2.6], rot: [Math.PI / 2, 0, 0] });

    // masts with hoops, caps and a fighting top
    const main = [[0, 1.2, -1], [0, 22, -3.6]];
    k.mast(main[0], main[1], 0.32, 0.16, spar, { hoops: 5, hoopMat: iron, cap: ochre });
    k.mast([0, 1.2, 8], [0, 13, 6.2], 0.2, 0.1, spar, { hoops: 3, hoopMat: iron, cap: ochre });
    k.spar([0.5, 16.3, 3.4], [0.5, 25.6, -14.4], 0.16, 0.08, spar); // steeply peaked lug yard, hung to starboard of the mast
    k.lanterns([0, 12.6, 6.3], k.onSurface([0, 4, 20.3], [0, -1, 0], 4), 7, 0xffd062, 0.6);
    k.both((s) => k.ratlines([0, 15.5, -2.7], [s * 2.3, 1.4, -3.2], [s * 2.3, 1.4, -0.6], 11));

    const white = { color: 0xd6ccb8, seed: 31, seams: 7, seamAxis: 'u', stains: 0.4, stencil: sigil, edge: 0x6a5c48, translucency: 0.28 };
    const mainSail = quadSail(k, {
      name: 'main lug', tack: [0.5, 3.0, -0.6], clew: [0.5, 3.8, -11.8], peak: [0.5, 25.0, -13.8], head: [0.5, 16.6, 2.8],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 12, nv: 12, pins: { luff: 0.9, head: 1, foot: 0.1 }, battens: 0,
      mask: tatter({ seed: 3, leech: 0.03, freq: 14 }), cloth: white, sparMat: spar, luffSpar: false, footSpar: true, sparR: 0.12,
    });
    const dark = { color: 0x2b2a29, seed: 33, seams: 5, seamAxis: 'u', stains: 0.2, edge: 0x111111 };
    quadSail(k, {
      name: 'aft sail', tack: [0, 3.6, -10.2], clew: [0, 2.6, -19], peak: [0, 13.2, -12.0], head: [0, 13.6, -11.2],
      camber: 0.04, bellyDir: [1, 0, 0], nu: 10, nv: 10, pins: { luff: 1, foot: 0.05 },
      mask: tatter({ seed: 5, leech: 0.12, freq: 7 }), cloth: dark, sparMat: spar, sparR: 0.1,
    });
    k.mast([0, 1.2, -10.4], [0, 13.8, -11.3], 0.18, 0.08, spar, { hoops: 3, hoopMat: iron, cap: ochre });
    quadSail(k, {
      name: 'fore sail', tack: [0, 2.0, 7.8], clew: [0, 2.2, 1.5], peak: [0, 10.5, 2.8], head: [0, 12.4, 6.4],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 9, nv: 9, pins: { luff: 1, head: 0.8 },
      mask: tatter({ seed: 7, leech: 0.08 }), cloth: { ...white, stencil: marks, seed: 35 }, sparMat: spar, sparR: 0.08,
    });

    // forward under-sails: white cloth with red marks, hung from spars swept down and out from the bow
    k.both((s) => {
      k.spar(k.onSurface([s * 2.6, -0.6, 10.0], [-s, 0, 0], 2).add(new THREE.Vector3(-s * 0.08, 0, 0)), [s * 5.05, -7.6, 14.1], 0.16, 0.07, spar); // the sail's head is lashed to the spar end
      quadSail(k, {
        name: s > 0 ? 'starboard under-sail' : 'port under-sail', tack: [s * 1.5, -0.7, 9.8], head: [s * 5.0, -7.5, 14.0], peak: [s * 4.4, -8.0, 7.8], clew: [s * 1.7, -1.4, 3.6],
        camber: 0.05, bellyDir: [s, -0.3, 0], nu: 9, nv: 10, pins: { luff: 1, foot: 0.6 }, boltRope: ['luff'],
        mask: tatter({ seed: 13 + s, leech: 0.06, freq: 8 }), cloth: { ...white, stencil: marks, seed: 41 + s }, sparMat: spar, sparR: 0.07,
      });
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

import { quadSail, tatter } from '../engine/sails.js';
import * as S from '../engine/sculpt.js';
import { rng } from '../engine/textures.js';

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
  sculpts: {
    skull: () => {
      const iron = 0x3b3a3d, horn = 0x57534f, ember = 0x2a0805;
      let f = S.union(S.ellipsoid([0, 1.9, 12.6], [2.45, 1.65, 2.9]), S.ellipsoid([0, 1.65, 17.2], [1.55, 1.0, 5.2]), 1.2);
      f = S.union(f, S.cone([0, 1.6, 19.5], [0, 1.25, 24.0], 0.9, 0.22), 0.7);
      f = S.union(f, S.mirrorX(S.cone([1.25, 2.95, 11.8], [1.05, 2.35, 18.2], 0.5, 0.14)), 0.45);
      f = S.intersect(f, (x, y, z) => 0.55 - y + Math.max(0, 11.4 - z) * 0.5, 0.2);
      f = S.displace(f, S.plating({ len: 0.95, arc: 0.5, lift: 0.045, groove: 0.025, gw: 0.055, rim: 0.007, center: [0, 1.6], origin: 10.2, seed: 21, hard: true }));
      f = S.displace(S.wornMetal(S.recolor(f, iron), { patina: 0x2a2622, scratch: 0x8c8a86, seed: 4 }), S.hammered(0.006, 9, 4));
      const spikes = [];
      for (let i = 0; i < 8; i++) { const z = 11.0 + i * 1.45, y = 3.35 - i * 0.17, L = 1.9 - i * 0.16; spikes.push(S.strand([[0, y - 0.3, z + 0.5], [0, y + L * 0.55, z - L * 0.35], [0, y + L * 0.8, z - L * 0.85]], [0.42 - i * 0.025, 0.2, 0.02])); }
      for (let i = 0; i < 6; i++) { const z = 12.3 + i * 1.6; spikes.push(S.mirrorX(S.strand([[1.0 - i * 0.08, 2.75 - i * 0.1, z], [1.7 - i * 0.1, 3.4 - i * 0.12, z - 0.9], [2.05 - i * 0.12, 3.6 - i * 0.12, z - 1.6]], [0.26, 0.12, 0.02]))); }
      for (let i = 0; i < 4; i++) { const z = 11.2 + i * 1.5; spikes.push(S.mirrorX(S.strand([[2.0 - i * 0.2, 1.2, z], [2.9 - i * 0.22, 1.0, z - 1.2], [3.3 - i * 0.25, 0.9, z - 2.1]], [0.3, 0.14, 0.02]))); }
      f = S.union(f, S.recolor(S.unionAll(spikes), horn), 0.22);
      f = S.union(f, S.mirrorX(S.strand([[1.2, 2.9, 12.2], [2.05, 3.95, 10.6], [2.55, 4.55, 8.3], [2.35, 4.35, 6.3], [2.0, 3.8, 5.6]], [0.48, 0.38, 0.26, 0.12, 0.02], horn)), 0.3);
      f = S.subtract(f, S.mirrorX(S.sphere([1.72, 2.3, 13.7], 0.46, ember)), 0.12);
      f = S.subtract(f, S.mirrorX(S.ellipsoid([0.42, 1.75, 23.3], [0.16, 0.12, 0.3], ember)), 0.05);
      f = S.union(f, S.mirrorX(S.cone([1.66, 2.3, 13.7], [1.98, 2.34, 13.5], 0.52, 0.42, horn)), 0.1);
      f = S.subtract(f, S.mirrorX(S.sphere([2.076, 2.352, 13.44], 0.36, ember)), 0.04);
      return { sdf: f, bounds: [[-3.7, 0.2, 5.2], [3.7, 5.2, 24.6]], cell: 0.056, smooth: 1 };
    },
    jaw: () => {
      const iron = 0x353437, dark = 0x2a0805;
      let f = S.union(S.ellipsoid([0, -0.45, 13.0], [2.05, 1.15, 3.0]), S.cone([0, -0.35, 14.2], [0, -0.45, 21.3], 1.35, 0.3), 0.9);
      f = S.intersect(f, (x, y, z) => y - 0.35, 0.15);
      f = S.displace(f, S.plating({ len: 0.9, arc: 0.55, lift: 0.04, groove: 0.025, gw: 0.055, rim: 0.007, center: [0, -0.4], origin: 10.4, seed: 23, hard: true }));
      f = S.displace(S.wornMetal(S.recolor(f, iron), { patina: 0x2a2622, scratch: 0x8c8a86, seed: 6 }), S.hammered(0.006, 9, 6));
      f = S.subtract(f, S.ellipsoid([0, 0.45, 16.0], [1.05, 0.45, 4.6], dark), 0.15);
      f = S.rotate(f, [0, 0.6, 11.0], [0.17, 0, 0]);
      return { sdf: f, bounds: [[-2.5, -3.6, 9.8], [2.5, 1.2, 22.4]], cell: 0.056, smooth: 1 };
    },
  },
  build(k, THREE) {
    const tar = k.wood(0x453b30, { seed: 81, planks: 9, tar: 0.14 });
    const deck = k.wood(0x6a3b2a, { seed: 82, planks: 14 });
    const red = k.wood(0x8f3a2b, { seed: 83, planks: 8 });
    const iron = k.metal(0x3a3a3c, { roughness: 0.5, metalness: 0.75 });
    const plateIron = k.metal(0x6a6660, { plates: false, roughness: 0.42, metalness: 0.78 });
    const plateDark = k.metal(0x4a4642, { plates: false, roughness: 0.5, metalness: 0.7 });
    const bone = k.matte(0xd8cfb6, 0.55);
    const horn = k.matte(0x5a5651, 0.6, { metalness: 0.3 });
    const redTrim = k.matte(0x9a2219, 0.55);
    const spar = k.wood(0x4a3020, { seed: 84 });

    const H = k.hull({
      mat: tar, deckMat: deck, plank: 4, rail: iron, railHeight: 0.6, strakes: 7, lap: 0.12, crown: 0.05, tumble: 0.12, sheer: [1.2, 0.5], seed: 8,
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
    const B = k.hull({
      mat: red, plank: 3, obstacle: false, keel: iron, strakes: 4, lap: 0.07, crown: 0.04, seed: 9,
      stations: [
        { z: -12.5, hw: 2.4, top: 0.4, bot: -1.0, vee: 1.2 },
        { z: -3, hw: 3.15, top: -0.4, bot: -2.4, vee: 1.3 },
        { z: 6, hw: 2.85, top: -0.4, bot: -2.3, vee: 1.3 },
        { z: 11.5, hw: 1.2, top: -0.1, bot: -1.2 },
        { z: 13, hw: 0.2, top: 0.2, bot: -0.2 },
      ],
      weatherOpts: { dust: 0.1, grime: 0.5 },
    });
    // armour: a belt of overlapping riveted plates under the gunwale, a spiked iron wale, red trim
    k.platesOn(H, { t0: 0.08, t1: 0.88, s0: 0.09, s1: 0.24, cols: 18, rows: 2, lift: 0.13, thick: 0.08, mat: plateIron, rivetMat: k.brass(0x6a625a), seed: 12 }).material.side = THREE.DoubleSide;
    k.platesOn(H, { t0: 0.14, t1: 0.82, s0: 0.26, s1: 0.4, cols: 14, rows: 1, lift: 0.1, thick: 0.06, mat: plateDark, rivetMat: iron, seed: 13 }).material.side = THREE.DoubleSide;
    k.both((s) => {
      const sr = s > 0 ? 0.34 : 0.66, pts = [], barbs = [];
      for (let i = 0; i <= 36; i++) { const t = 0.08 + (0.84 * i) / 36; pts.push(H.at(t, sr).addScaledVector(H.normalAt(t, sr), 0.12)); }
      k.tube(pts, 0.2, iron, { segs: 96, radial: 8 });
      for (let t = 0.1; t < 0.9; t += 0.028) {
        const p = H.at(t, sr), n = H.normalAt(t, sr), L = 0.9 + 0.7 * Math.abs(Math.sin(t * 37));
        k.cone(0.13, L, p.clone().addScaledVector(n, 0.2), n.clone().multiplyScalar(0.7).add(new THREE.Vector3(0, 0.45, -0.75)), horn, 5);
      }
      k.strakeOn(H, s > 0 ? 0.41 : 0.59, 0.09, redTrim, { t0: 0.06, t1: 0.94 });
      k.strakeOn(H, s > 0 ? 0.22 : 0.78, 0.05, redTrim, { t0: 0.09, t1: 0.9 });
      for (let t2 = 0.16; t2 < 0.88; t2 += 0.055) k.cone(0.1, 0.55 + 0.35 * Math.sin(t2 * 31), H.at(t2, s > 0 ? 0.2 : 0.8), s > 0 ? [0.8, 0.55, -0.2] : [-0.8, 0.55, -0.2], redTrim, 5);
      k.strakeOn(B, s > 0 ? 0.04 : 0.96, 0.08, redTrim, { t0: 0.04, t1: 0.95 });
      const rail = [[s * 2.2, 2.5, -13], [s * 3.3, 1.5, -3], [s * 3.0, 1.4, 6], [s * 1.4, 1.5, 12]], railPts = new THREE.CatmullRomCurve3(rail.map((p) => new THREE.Vector3(...p))).getSpacedPoints(300);
      k.tube(rail, 0.14, iron);
      // horn spikes rooted on the rail tube itself
      for (let z = -11; z < 10; z += 1.2) { const p = railPts.reduce((b, q) => (Math.abs(q.z - z) < Math.abs(b.z - z) ? q : b)); k.cone(0.12, 0.9 + 0.5 * Math.abs(Math.sin(z * 1.7)), [p.x, p.y + 0.06, p.z], [s * 0.6, 0.7, -0.7], horn, 5); }
    });
    k.rivetsOn(B, 0.12, 0.55, 0.06, iron); k.rivetsOn(B, 0.88, 0.55, 0.06, iron);
    // bone ribs over the waist, deck gear
    const ribMat = k.matte(0x87795f, 0.8);
    for (let z = -3.5; z <= 4; z += 2.5) {
      const rib = [[1.85, 1.2, z], [1.25, 3.15, z], [0, 3.85, z - 0.5], [-1.25, 3.15, z], [-1.85, 1.2, z]];
      k.tube(rib, 0.085, ribMat, { segs: 26, radial: 7 });
      for (let i = 0; i < rib.length - 1; i++) {
        const a = rib[i], b = rib[i + 1], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
        k.sphere(0.115, m, ribMat, [1, 1, 1], 10);
      }
      k.cone(0.1, 0.7, [0, 3.9, z - 0.5], [0, 1, -0.35], ribMat, 6);
    }
    for (const [x, z] of [[1.6, -6.2], [1.0, -7.0], [-1.7, -6.5], [1.9, 7.2], [-1.8, 7.6]]) k.barrel([x, 1.3, z], 0.42, 1.0, red, iron);
    k.seat(k.record(() => k.lathe([[0, 0], [0.55, 0], [0.45, 0.2], [0.42, 0.8], [0.6, 0.9], [0.3, 1]], [0, 1.3, -1.6], [0, 2.6, -1.6], iron, 16)));
    k.both((s) => { for (const z of [-4.8, 0.8]) { k.lathe([[0, 0], [0.28, 0], [0.24, 0.15], [0.2, 0.85], [0.26, 0.9], [0.18, 1]], [s * 2.6, 1.85, z], [s * 4.1, 2.0, z], iron, 12); } });
    k.cabin({ profile: [[-14.6, 2.6], [-9.8, 2.0], [-9.8, 4.0], [-10.6, 4.5], [-13.6, 5.0], [-15.0, 4.4]], width: 4.8, mat: tar, trim: iron, bevel: 0.16 });
    k.both((s) => { for (const z of [-10.8, -12.3]) k.pane([s * 2.42, 3.4, z], [s, 0, 0], 0.6, 0.8, 0xff7a3a, iron); });
    k.pane([0, 3.6, -14.75], [0, 0.3, -1], 1.4, 0.7, 0xff7a3a, iron);
    k.both((s) => { for (let z = -14.2; z < -10; z += 0.9) k.cone(0.1, 0.8, [s * 2.3, 4.6 + (z + 14.2) * -0.1, z], [s * 0.4, 1, -0.4], horn, 5); });
    k.lantern([2.2, 5.1, -14.4], iron, 0xff8a3a); k.lantern([-2.2, 5.1, -14.4], iron, 0xff8a3a);

    // dragon skull prow (baked SDF sculpt): plated snout, crest and cheek spikes, swept horns, ember
    // eyes; dropped plated jaw; bone fangs probed onto both rims and a beard of tusks under the jaw
    const ironS = k.sculptMat(0.45, 0.6);
    k.sculpt('skull', ironS);
    k.sculpt('jaw', ironS);
    const skullF = this.sculpts.skull().sdf, jawF = this.sculpts.jaw().sdf;
    k.loft({ mat: k.matte(0x3a0c08, 0.9), stations: [{ z: 11.5, hw: 1.8, top: 0.9, bot: -0.9 }, { z: 16, hw: 1.2, top: 0.8, bot: -0.6 }, { z: 20.5, hw: 0.5, top: 0.9, bot: -0.3 }] });
    const rim = (f, z, sd, from, dirY) => {
      const face = S.probe(f, [0, from, z], [0, dirY, 0], 6);
      if (!face) return null;
      const h = S.probe(f, [0, face.p[1] - dirY * 0.15, z], [sd, 0, 0], 4);
      return h && new THREE.Vector3(h.p[0] - sd * 0.16, face.p[1], z);
    };
    const up = [], lo = [], beard = [];
    for (let z = 12.2; z < 23.5; z += 0.7) k.both((sd) => { const p = rim(skullF, z, sd, 1.8, -1); if (p) up.push(p); });
    for (let z = 12.0; z < 20.8; z += 0.75) k.both((sd) => { const p = rim(jawF, z, sd, -1.0, 1); if (p) lo.push(p); });
    for (let z = 12.5; z < 19.5; z += 0.9) k.both((sd) => { const h = S.probe(jawF, [0, -0.6, z], [sd * 0.55, -1, 0.1], 4); if (h) beard.push(new THREE.Vector3(...h.p)); });
    // enamel teeth (as on the Saw-Jaw): a stained root-to-tip gradient, a wet clearcoat and a curl,
    // sunk into the rim; low-poly matte fangs with torus gums read as white candy with red hooks
    const enamel = k.enamelMat(), RT = rng(91);
    const tooth = (p0, dir, len, rad, curl = 1) => {
      const D = new THREE.Vector3(...dir).normalize(), side = new THREE.Vector3().crossVectors(D, new THREE.Vector3(0, 0, 1)).normalize().multiplyScalar(Math.sign(p0.x || 1) * curl);
      const a = p0.clone().addScaledVector(D, -0.14), b = p0.clone().addScaledVector(D, len * 0.5).addScaledVector(side, len * 0.08);
      const c = p0.clone().addScaledVector(D, len).addScaledVector(side, len * 0.24);
      k.tendril([a, b, c], rad, rad * 0.02, enamel, { segs: 10, radial: 9, taper: 0.75, colorStain: 0x7a5e3e, gradient: [0x8a7048, 0xcfc09a, 0x9a9890] });
    };
    up.forEach((p) => tooth(p, [0, -1, 0.3], 1.45 * (0.7 + RT() * 0.6), 0.22 * (0.8 + RT() * 0.4)));
    lo.forEach((p) => tooth(p, [0, 1, 0.34], 1.7 * (0.7 + RT() * 0.6), 0.26 * (0.8 + RT() * 0.4)));
    beard.forEach((p) => tooth(p, [p.x * 0.25, -1, 0.75], 1.6 * (0.7 + RT() * 0.6), 0.26 * (0.8 + RT() * 0.4), 0.5));
    k.both((s) => k.organicEye([s * 1.87, 2.326, 13.57], [s * 0.32, 0.04, -0.2], 0.36, { iris: 0xc8521c, slit: 0.35, lidMat: false, glow: 0.6, seed: 5, sink: 0.35 }));
    const jibEnd = k.bowsprit([0, 1.3, 22.6], [0, 2.1, 28.6], { r0: 0.24, r1: 0.12, mat: spar, bandMat: iron, jib: 0.42, striker: 0.32 });

    // deck clutter: plated crates, coils, two deck guns
    const deckAt = (t, s, dy = 0) => { const p = H.at(t, Math.min(0.14, s)); const q = H.at(t, 1 - Math.min(0.14, s)); const top = H.at(t, 0.0); return [((s < 0.5 ? p.x : q.x) * 0.68), top.y + dy, p.z]; };
    for (const [t, s, w] of [[0.30, 0.10, 0.95], [0.34, 0.13, 0.85], [0.38, 0.10, 0.6], [0.44, 0.15, 0.75], [0.58, 0.88, 1.0], [0.62, 0.91, 0.85], [0.66, 0.87, 0.6], [0.50, 0.90, 0.7], [0.26, 0.88, 0.62], [0.72, 0.10, 0.7]])
      k.crate(deckAt(t, s, w * 0.5), [w, w * 0.75, w], tar, iron, [0, (t * 7) % 0.5 - 0.25, 0]);
    for (const [t, s, r] of [[0.42, 0.24, 0.42], [0.47, 0.28, 0.34], [0.56, 0.76, 0.42], [0.53, 0.72, 0.3]]) k.coil(deckAt(t, s, 0.05), r, k.cordage(), 4);
    for (const [t, s, w] of [[0.24, 0.26, 0.5], [0.76, 0.74, 0.55]]) k.barrel(deckAt(t, s, 0.02), w * 0.5, w, red, iron);
    k.cannon(deckAt(0.30, 0.90, 0.05), [-0.2, 0.08, -1], iron, redTrim, 1.0);
    k.cannon(deckAt(0.68, 0.10, 0.05), [0.2, 0.08, 1], iron, redTrim, 1.0);

    // two raked masts with torn black sails
    const black = (seed) => ({ color: 0x2b2e28, seed, seams: 8, seamAxis: 'u', stains: 0.3, edge: 0x20241f, mottle: 0.2, streaks: 1.3, wear: 5, fade: 0.04, hem: 0.024, reef: 2, translucency: 0.1, mottle: 0.28 });
    const fore = [[0, 1.4, 4], [0, 21, -3]], main = [[0, 1.4, -5], [0, 30, -17]];
    k.spar(fore[0], fore[1], 0.26, 0.12, spar);
    k.spar(main[0], main[1], 0.34, 0.14, spar);
    k.spar([0, 1.6, 6], [0, 10, -10], 0.1, 0.08, spar);
    const fs = quadSail(k, {
      name: 'fore sail', brace: -0.45, tack: [0, 4.4, 3.4], clew: [0, 5.0, -9], peak: [0, 19.4, -12], head: [0, 20.2, -2.6],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 12, nv: 13, battens: 7, battenK: 0.5, pins: { luff: 1, head: 1 }, slack: 1.03, boltRope: ['luff', 'foot'],
      mask: tatter({ seed: 91, leech: 0.05, foot: 0.1, freq: 7, shred: { n: 9, depth: 0.42, gap: 0.8, taper: 0.7, ragged: 0.22 }, holes: [[0.55, 0.55, 0.08], [0.3, 0.3, 0.05], [0.75, 0.8, 0.04], [0.42, 0.72, 0.03]] }),
      cloth: black(92), sparMat: spar, sparR: 0.12, headSpar: true,
    });
    const ms = quadSail(k, {
      name: 'main sail', brace: -0.5, tack: [0, 4.4, -5.6], clew: [0, 5.2, -23], peak: [0, 28.4, -28], head: [0, 29.0, -16.4],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 13, nv: 14, battens: 8, battenK: 0.5, pins: { luff: 1, head: 1 }, slack: 1.03, boltRope: ['luff', 'foot'],
      mask: tatter({ seed: 93, leech: 0.05, foot: 0.1, freq: 8, shred: { n: 10, depth: 0.4, gap: 0.8, taper: 0.7, ragged: 0.22 }, holes: [[0.62, 0.6, 0.08], [0.4, 0.82, 0.05], [0.82, 0.35, 0.05], [0.25, 0.5, 0.03]] }),
      cloth: { ...black(94), patches: [{ u: 0.5, v: 0.5, w: 0.3, h: 0.22, color: 0x3b3d35 }, { u: 0.14, v: 0.72, w: 0.16, h: 0.14, color: 0x33352e }] }, sparMat: spar, sparR: 0.13, headSpar: true,
    });
    

    // ventral fin-masts
    k.spar([0, -2.0, 1], [0, -15, -9], 0.2, 0.08, spar);
    k.spar([0, -1.8, -6], [0, -11.5, -17], 0.18, 0.08, spar);
    quadSail(k, {
      name: 'ventral fore', brace: -0.35, tack: [0, -2.2, 0.4], head: [0, -14.6, -9.2], peak: [0, -14, -10], clew: [0, -1.8, -6.0],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 8, nv: 12, battens: 5, battenK: 0.55, pins: { luff: 1, foot: 1 }, boltRope: ['luff', 'foot'],
      mask: tatter({ seed: 95, leech: 0.16, freq: 6, shred: { n: 5, depth: 0.4 }, holes: [[0.5, 0.4, 0.07]] }), cloth: black(96), sparMat: spar, sparR: 0.1,
    });
    quadSail(k, {
      name: 'ventral aft', brace: -0.35, tack: [0, -1.9, -6.6], head: [0, -11.4, -17.2], peak: [0, -10.6, -18], clew: [0, -1.0, -13.5],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 8, nv: 11, battens: 5, battenK: 0.55, pins: { luff: 1, foot: 1 }, boltRope: ['luff', 'foot'],
      mask: tatter({ seed: 97, leech: 0.16, freq: 6, shred: { n: 5, depth: 0.42 } }), cloth: black(98), sparMat: spar, sparR: 0.1,
    });
    k.rope(main[1], [0, 2.4, 22]); k.rope(fore[1], jibEnd);
    k.rope(main[1], [3, 1.6, -8]); k.rope(main[1], [-3, 1.6, -8]);
    k.rope(main[1], { m: ms, i: ms.nu, j: ms.nv });
    // ribbed frames across the two big triangular working sails: tapered spars plus edge ropes
    for (const s2 of [fs, ms]) for (let k2 = 1; k2 < 5; k2++) {
      const f2 = k2 / 5;
      k.rope({ m: s2, i: Math.round(s2.nu * f2), j: 0 }, { m: s2, i: Math.round(s2.nu * f2), j: s2.nv }, { color: 0x2a2018, slack: 1.02, radius: 0.03 });
    }
    k.rope(fore[1], { m: fs, i: fs.nu, j: fs.nv });
    k.rope([0, -15, -9], [0, -0.6, 19]);
    k.pennant(main[1], [0, 0.2, -1], 4.5, { color: 0x151515, stripe: 0x7a1e18 });
  },
};

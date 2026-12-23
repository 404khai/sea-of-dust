import { fanFin, wing, tatter } from '../engine/sails.js';

// Esterlla Roja: a long, low, ram-prowed aether-sail galley after the labelled design plate.
// Read (labels from the plate): ram prow and anchor at the bow, harpoon on the foredeck, a cannon
// deck of broadside guns along the waist, an open bridge with a brass wheel and lamps amidships-aft,
// a captain's cabin and mate's quarters under the stern gallery, two tiers of crimson aether sails in
// layered fan banks over the spine, navigational sails on stern outriggers below the counter, and
// combat blades under the counter. Warm wood deck, brass framing and filigree, turquoise instrument
// glow, dull-olive painted iron hull with red and brass trim.

export default {
  id: 'esterlla',
  name: 'Esterlla Roja',
  archetype: 'Aether-sail ram galley',
  credit: 'after the Esterlla Roja design plate',
  reference: '../references/Esterlla Roja aether sails.jpeg',
  length: 34,
  com: [0, 0.4, -1],
  view: { az: 96, el: 15, dist: 104, target: [0, 6, 0] },
  hero: { k: 1.62, shift: [0, 3.0, 0] },
  calibration: { heelRad: 0.16 },
  build(k, THREE) {
    const hullMat = k.metal(0x8b8272, { roughness: 0.55, metalness: 0.3, rust: 0.28 });
    const deck = k.wood(0x8a6a44, { seed: 41, planks: 16 });
    const deckDark = k.wood(0x5e452c, { seed: 43, planks: 12 });
    const brass = k.brass(0xb08a4a);
    const brassDark = k.brass(0x7d6030);
    const iron = k.metal(0x3d3a35, { roughness: 0.52, metalness: 0.7 });
    const red = k.matte(0x9a2a1e, 0.6, { metalness: 0.15 });
    const turquoise = k.glow(0x4fdcc0, 1.0);
    const amber = k.glow(0xffa030, 1.2);

    // ---- hull: long, low, tumblehome iron sides on a timber deck
    const H = k.hull({
      mat: hullMat, deckMat: deck, plank: 5, rail: brass, railHeight: 0.85, keel: red,
      strakes: 7, lap: 0.1, crown: 0.035, tumble: 0.12, sheer: [0.5, 0.75], seed: 7, seams: 4.2, seamDepth: 0.05,
      wales: [{ s: 0.12, r: 0.09, mat: red }, { s: 0.26, r: 0.06, mat: brass, t0: 0.06, t1: 0.94 }],
      rivets: { s: [0.08, 0.2], spacing: 0.55, r: 0.045, mat: brass },
      weatherOpts: { dust: 0.45, grime: 0.5, rust: 0.35, salt: 0.2 },
      stations: [
        { z: -16.5, hw: 1.0, top: 3.3, bot: 1.7 },
        { z: -13.4, hw: 2.5, top: 2.7, bot: -0.5, vee: 0.9 },
        { z: -6.0, hw: 3.4, top: 2.2, bot: -1.7, vee: 1.0 },
        { z: 2.0, hw: 3.6, top: 2.0, bot: -1.9, vee: 1.0 },
        { z: 9.0, hw: 3.0, top: 2.2, bot: -1.5, vee: 1.1 },
        { z: 14.2, hw: 1.8, top: 2.6, bot: 0.2, vee: 1.2 },
        { z: 17.6, hw: 0.35, top: 2.3, bot: 1.1 },
      ],
    });
    const deckAt = (t, s) => { const p = H.at(t, Math.min(0.1, s)), q = H.at(t, 1 - Math.min(0.1, s)), top = H.at(t, 0); return [(s < 0.5 ? p.x : q.x) * 0.72, top.y, p.z]; };

    // ram prow: a bronze beak and a long iron spike off the stem
    k.both((s) => k.fin({ root: [s * 0.3, 1.9, 17.2], tip: [s * 1.35, 1.1, 20.4], dir: [0, -0.15, 1], chord: [1.6, 0.3], thick: 0.14, camber: 0.06, tipRound: 0.15, nu: 10, nv: 8, mat: red }));
    k.lathe([[0, 0], [0.55, 0], [0.62, 0.3], [0.42, 0.75], [0.15, 0.96], [0, 1.0]], [0, 1.85, 17.4], [0, 1.85, 19.0], brass, 18);
    k.spar([0, 1.85, 18.6], [0, 1.6, 23.6], 0.2, 0.02, iron);
    k.both((s) => k.spar([s * 0.35, 1.75, 19.6], [s * 1.15, 1.45, 21.4], 0.07, 0.02, iron));

    // anchor on the port bow and the harpoon on the foredeck
    k.both((s) => {
      k.spar([s * 1.2, 2.55, 15.4], [s * 2.15, 2.05, 16.6], 0.09, 0.07, brassDark);
      k.mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 14), iron, { pos: [s * 2.2, 1.75, 16.6], rot: [0, s * 0.3, 0] });
      k.spar([s * 2.2, 1.62, 16.6], [s * 2.2, 0.6, 16.9], 0.055, 0.045, iron);
      k.both((q) => k.fin({ root: [s * 2.2, 0.75, 16.8], tip: [s * 2.2 + q * 0.75, 1.25, 17.2], dir: [0, 0.2, 1], chord: [0.45, 0.12], thick: 0.05, tipRound: 0.2, nu: 6, nv: 5, mat: iron }));
    });
    k.lathe([[0, 0], [0.5, 0], [0.44, 0.5], [0.3, 0.95], [0, 1.0]], [0, 2.35, 12.4], [0, 2.95, 12.5], brass, 16);
    k.box([0.5, 0.12, 1.2], [0, 3.0, 12.6], iron, [0, 0, 0], 0.1);
    k.spar([0, 3.08, 12.0], [0, 3.16, 15.6], 0.1, 0.06, iron);
    k.mesh(new THREE.ConeGeometry(0.16, 0.6, 8), brass, { pos: [0, 3.16, 15.9], rot: [Math.PI / 2, 0, 0] });
    k.both((s) => k.fin({ root: [s * 0.1, 3.1, 15.2], tip: [s * 0.5, 3.0, 16.2], dir: [0, 0.1, 1], chord: [0.4, 0.1], thick: 0.04, tipRound: 0.2, nu: 6, nv: 5, mat: iron }));

    // cannon deck: a broadside row to each side, with powder kegs and shot racks between
    for (let i = 0; i < 5; i++) {
      const t = 0.42 + i * 0.075;
      k.both((s) => {
        const p = H.at(t, s > 0 ? 0.13 : 0.87);
        k.cannon([p.x, H.at(t, 0).y - 0.34, p.z], [s, 0.05, 0.1], iron, brass, 0.9);
        k.box([0.16, 0.56, 0.62], [p.x * 1.02, H.at(t, 0).y - 0.34, p.z], k.matte(0x14100c, 0.8), [0, 0, 0], 0.06);
        k.crate([s * 0.95, H.at(t, 0).y + 0.16, H.at(t, 0).z], [0.34, 0.3, 0.34], deckDark, brass, [0, 0.2, 0]);
      });
    }
    for (const t of [0.36, 0.72]) k.crate(deckAt(t, 0.25), [0.9, 0.75, 0.9], deckDark, brass, [0, 0.2, 0]);
    for (const t of [0.5, 0.8]) k.coil(deckAt(t, 0.8), 0.42, k.cordage(), 3);

    // open bridge amidships-aft: timber deck, brass rail, helm, binnacle cluster, lamps
    k.cabin({ profile: [[-4.6, 2.1], [1.9, 2.1], [1.9, 3.15], [-4.6, 3.15]], width: 5.2, mat: deck, trim: brass, bevel: 0.1 });
    const bz0 = -4.2, bz1 = 1.6, bx = 2.5, by = 3.18;
    k.tube([[-bx, by, bz0], [-bx, by, bz1], [bx, by, bz1], [bx, by, bz0]], 0.075, brass, { segs: 40 });
    for (const [x, z] of [[-bx, bz0], [bx, bz0], [-bx, bz1], [bx, bz1], [-bx, (bz0 + bz1) / 2], [bx, (bz0 + bz1) / 2]]) {
      k.mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.8, 8), brassDark, { pos: [x, by + 0.4, z] });
    }
    k.helm([0, by + 0.06, -0.6], { axis: [0, 0.32, 1], r: 0.98, spokes: 9, mat: deckDark, trim: brass, post: 1.05 });
    k.lathe([[0, 0], [0.3, 0], [0.27, 0.55], [0.2, 0.92], [0.15, 1.0], [0, 1.0]], [0.95, by - 0.02, -1.5], [0.95, by + 0.9, -1.5], deckDark, 12);
    k.box([0.66, 0.52, 0.3], [0.95, by + 0.98, -1.5], deckDark, [0, 0, 0], 0.1);
    k.box([0.52, 0.22, 0.24], [0.95, by + 0.78, -1.5], brassDark, [0, 0, 0], 0.12);
    for (let i = 0; i < 4; i++) {
      const gx = 0.77 + (i % 2) * 0.36, gy = by + 0.86 + Math.floor(i / 2) * 0.24;
      k.mesh(new THREE.TorusGeometry(0.085, 0.016, 6, 16), brass, { pos: [gx, gy, -1.66] });
      k.mesh(new THREE.CircleGeometry(0.078, 16), k.matte(0x0d1210, 0.4), { pos: [gx, gy, -1.665] });
      k.mesh(new THREE.CircleGeometry(0.062, 16), turquoise, { pos: [gx, gy, -1.67] });
    }
    // toggle bank, indicator lamps and a lever on the starboard side of the bridge
    k.box([0.46, 0.52, 0.2], [-0.95, by + 0.24, -1.34], brassDark, [0, 0.12, 0], 0.12);
    k.box([0.42, 0.26, 0.14], [-0.95, by + 0.6, -1.32], deckDark, [0.3, 0, 0], 0.1);
    for (let i = 0; i < 5; i++) k.mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.08, 6), brass, { pos: [-1.1 + i * 0.09, by + 0.66, -1.4], rot: [1.4, 0, 0] });
    k.sphere(0.032, [-1.09, by + 0.44, -1.4], k.glow(0xd83a20, 1.1));
    k.sphere(0.032, [-0.99, by + 0.44, -1.4], amber);
    k.mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.34, 8), brass, { pos: [-0.86, by + 0.26, -1.24], rot: [0.7, 0, 0.1] });
    k.sphere(0.04, [-0.9, by + 0.4, -1.11], deckDark);
    // bunched wiring and a braided pipe along the bridge coaming, and a stencilled canister
    k.tube([[-2.35, by + 0.05, -3.9], [-2.3, by + 0.12, -1.5], [-1.5, by + 0.08, 0.9]], 0.05, k.cordage(), { segs: 24, radial: 6 });
    k.tube([[1.9, by + 0.03, -3.4], [1.6, by + 0.1, -0.4], [1.9, by + 0.06, 1.2]], 0.045, brassDark, { segs: 24, radial: 6 });
    k.mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.62, 14), k.matte(0x4c5a3a, 0.7), { pos: [1.95, by + 0.3, -3.2] });
    k.mesh(new THREE.TorusGeometry(0.22, 0.03, 5, 14), brassDark, { pos: [1.95, by + 0.32, -3.2], rot: [Math.PI / 2, 0, 0] });
    // bridge lamps on posts at the corners
    for (const [x, z] of [[-bx, bz1], [bx, bz1]]) {
      k.mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.9, 8), brassDark, { pos: [x, by + 0.4, z] });
      k.lantern([x, by + 0.82, z], brassDark, 0xffc040, 0.85, false, 1.2);
    }

    // stern: captain's cabin and mate's quarters under the gallery, with lit windows and a nameplate
    k.cabin({ profile: [[-15.6, 2.4], [-6.2, 2.5], [-6.2, 4.15], [-7.6, 4.6], [-14.6, 4.4], [-15.9, 3.9]], width: 5.6, mat: deck, trim: brass, bevel: 0.12 });
    k.cabin({ profile: [[-14.6, 4.4], [-9.4, 4.6], [-9.4, 5.7], [-10.8, 6.0], [-13.6, 5.95], [-14.8, 5.5]], width: 4.2, mat: deck, trim: brass, bevel: 0.1 });
    k.both((s) => {
      for (const z of [-7.6, -9.1, -10.6, -12.1, -13.6]) k.pane([s * 2.72, 3.5, z], [s, 0, 0], 0.66, 0.86, 0xffb050, brass);
      for (const z of [-10.3, -11.6, -12.9]) k.pane([s * 2.05, 5.05, z], [s, 0, 0], 0.52, 0.62, 0xffb050, brass, { mullions: false });
      k.mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.7, 8), brassDark, { pos: [s * 2.86, 3.55, -6.4] });
    });
    k.pane([0, 4.3, -15.95], [0, 0.12, -1], 2.2, 0.9, 0xffb050, brass);
    k.box([1.5, 0.42, 0.1], [0, 4.15, -16.02], brass, [0, 0, 0], 0.2);
    k.tube([[-2.9, 4.62, -7.4], [-2.9, 4.75, -14.6], [-2.2, 4.55, -15.9], [2.2, 4.55, -15.9], [2.9, 4.75, -14.6], [2.9, 4.62, -7.4]], 0.07, brass, { segs: 48 });
    k.both((s) => { for (const z of [-8.4, -10.2, -12.0, -13.8]) k.mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.5, 6), brassDark, { pos: [s * 2.92, 4.78, z] }); });
    k.lantern([0, 4.32, -15.2], brassDark, 0xffc861, 1.0, false, 1.3);

    // masts and the layered aether sail canopies: short masts, a cascading stack of red sheets
    k.mast([0, 2.4, 6.4], [0, 9.4, 5.6], 0.3, 0.12, deckDark, { hoops: 3, hoopMat: brass, cap: brass });
    k.mast([0, 3.1, -4.4], [0, 11.4, -6.2], 0.32, 0.13, deckDark, { hoops: 3, hoopMat: brass, cap: brass });
    const aether = (seed) => ({ color: 0x8a1a12, seed, seams: 7, seamAxis: 'v', stains: 0.4, mottle: 0.16, streaks: 0.6, wear: 2, fade: 0.0, edge: 0x2a0805, translucency: 0.1, sheen: 0.4, stitch: 'rgba(206,186,158,0.32)' });
    // sheet pivots ride down their own mast, so every fan is lashed to solid timber
    const mastZ = (y, y0, z0, y1, z1) => z0 + ((y - y0) / (y1 - y0)) * (z1 - z0);
    const tiers = [
      { top: 11.2, z: (y) => mastZ(y, 3.1, -4.4, 11.4, -6.2), n: 6, r0: 15.0, r1: 11.0, seed: 3 },
      { top: 9.2, z: (y) => mastZ(y, 2.4, 6.4, 9.4, 5.6), n: 5, r0: 12.0, r1: 9.0, seed: 7 },
    ];
    for (const T of tiers) {
      k.both((s) => {
        for (let i = 0; i < T.n; i++) {
          const f = i / (T.n - 1);
          const up = 0.16 - 0.1 * f;
          const py = T.top - 0.5 * i;
          fanFin(k, {
            name: 'aether sail', pivot: [0, py, T.z(py)], lead: [s * (0.7 + 0.08 * f), 0.17, 0.78],
            trail: [s * (0.96 - 0.03 * f), -0.12 - 0.03 * f, -0.42], radius: (v) => (T.r0 + (T.r1 - T.r0) * f) * (0.86 + 0.26 * v),
            battens: 5, nv: 8, nu: 6, pins: { luff: 1 }, battenK: 0.45, interiorK: 0.014,
            mask: tatter({ scallop: 0.04, battens: 5, leech: 0, seed: T.seed + i }), cloth: aether(T.seed + i * 3 + (s > 0 ? 0 : 1)),
            sparMat: deckDark, sparR: 0.1, slack: 1.02,
          });
        }
      });
    }

    // stern outriggers: navigational sails below the counter, and the combat blades under them
    k.both((s) => {
      k.spar([s * 2.2, 2.0, -12.6], [s * 5.2, -1.2, -15.4], 0.12, 0.07, iron);
      k.spar([s * 5.2, -1.2, -15.4], [s * 4.0, -5.6, -17.6], 0.09, 0.05, iron);
      fanFin(k, {
        name: s > 0 ? 'starboard navigational sail' : 'port navigational sail',
        pivot: [s * 5.0, -1.4, -15.2], lead: [s * 0.5, -0.9, 0.5], trail: [s * 0.15, -0.2, -1],
        radius: (v) => 6.4 - 1.0 * v, battens: 4, nv: 8, nu: 6, pins: { luff: 1 },
        mask: tatter({ scallop: 0.06, battens: 4, seed: 21 }), cloth: aether(31 + (s > 0 ? 0 : 1)),
        sparMat: iron, sparR: 0.07, slack: 1.02,
      });
      // combat blades: two rigid swept blades off the outrigger heel
      for (const [dy, dz] of [[-0.6, 1.0], [-1.0, -1.4]]) {
        k.fin({ root: [s * 4.3, -4.5, -17.05], tip: [s * 6.0, -6.0 + dy, -16.6 + dz], dir: [0, -0.2, 1], chord: [1.2, 0.25], thick: 0.1, camber: 0.05, tipRound: 0.15, nu: 8, nv: 6, mat: red });
      }
    });

    // fore-and-aft work sails under the aether canopy, laced to the bow and the counter
    k.spar([0, 3.0, 12.2], [0, 3.6, 3.4], 0.09, 0.07, deckDark);
    for (const [a, b] of [[[0, 3.55, 3.6], [0, 9.2, 5.7]], [[0, 4.5, -8.0], [0, 11.2, -6.0]]]) k.rope(a, b, { color: 0x2f2418, radius: 0.03, block: false, slack: 1.002 });

    // standing rigging: mastheads to bow, stern and the bracket on each rail
    k.rope([0, 11.0, -6.0], [0, 2.55, 15.8], { color: 0x2f2418, radius: 0.035, block: false, slack: 1.002 });
    k.rope([0, 9.2, 5.8], [0, 4.2, -15.6], { color: 0x2f2418, radius: 0.035, block: false, slack: 1.002 });
    k.both((s) => {
      k.rope([0, 10.8, -5.8], [s * 3.0, 2.4, 6.0], { color: 0x2f2418, radius: 0.03, block: false, slack: 1.002 });
      k.rope([0, 9.0, 5.8], [s * 3.0, 2.4, -4.6], { color: 0x2f2418, radius: 0.03, block: false, slack: 1.002 });
      k.ratlines([0, 8.4, 6.0], [s * 3.0, 2.5, 3.4], [s * 3.0, 2.5, 5.4], 8);
    });
    k.pennant([0, 11.7, -6.3], [0, 0.05, -1], 6.0, { color: 0x2a1410, stripe: 0xd8c8a8 });
    k.pennant([0, 9.7, 5.5], [0, 0.05, -1], 5.0, { color: 0x2a1410, stripe: 0xa83a24 });
  },
};

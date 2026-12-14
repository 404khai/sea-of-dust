import { fanFin, wing, tatter } from '../engine/sails.js';

// Batten-fin clipper after Daryl Mandryk's "Dauntless" concepts.
// Read: bulbous timber hull, blue glass greenhouse bow, towering dorsal + ventral bat-wing fins
// (fan of 7 battens from one hub), long swept side wings, brass-and-glass porthole pods, blue/white pennants.
export default {
  id: 'dauntless',
  name: 'Dauntless',
  archetype: 'Batten-fin clipper',
  credit: 'after Daryl Mandryk',
  reference: '../references/Dauntless concepts, Daryl Mandryk.jpeg',
  length: 20,
  com: [0, 0, 0],
  view: { az: 58, el: 20, dist: 90, target: [3, 4, -2] },
  calibration: { heelRad: 0.24 },
  build(k, THREE) {
    const wood = k.wood(0x8a5030, { seed: 2, planks: 10 });
    const deck = k.wood(0xa97a4e, { seed: 4, planks: 14 });
    const brass = k.brass(0xb98c4c);
    const dark = k.wood(0x4a2e1c, { seed: 6 });
    const canvasCol = 0xe8c48c;

    const H = k.hull({
      mat: wood, deckMat: deck, plank: 4, rail: brass, railHeight: 0.7, keel: dark, strakes: 7, lap: 0.12, crown: 0.035, tumble: 0.1, sheer: [0.5, 0.6], seed: 11, seams: 3.6, seamDepth: 0.045,
      wales: [{ s: 0.1, r: 0.09, mat: brass }, { s: 0.3, r: 0.07, mat: brass, t1: 0.85 }],
      rivets: { s: [0.06, 0.2], spacing: 0.5, r: 0.05, mat: brass },
      stations: [
        { z: -9.4, hw: 0.3, top: 1.1, bot: 0.2 },
        { z: -7.5, hw: 1.6, top: 1.4, bot: -1.4, vee: 0.8 },
        { z: -3, hw: 2.5, top: 1.5, bot: -2.3, vee: 0.75 },
        { z: 1.5, hw: 2.6, top: 1.5, bot: -2.3, vee: 0.75 },
        { z: 5.5, hw: 2.0, top: 1.3, bot: -1.8, vee: 0.8 },
        { z: 8.2, hw: 0.9, top: 1.0, bot: -0.8 },
        { z: 9.2, hw: 0.15, top: 0.6, bot: 0.0 },
      ],
      weatherOpts: { dust: 0.4, grime: 0.45 },
    });

    for (const [t, s, w] of [[0.34, 0.12, 0.7], [0.40, 0.14, 0.55], [0.64, 0.88, 0.8]])
      k.crate(H.at(t, s).clone().setY(H.at(t, s).y + w * 0.5).toArray(), [w, w * 0.75, w], deck, brass, [0, (t * 8) % 0.5 - 0.25, 0]);
    k.coil([H.at(0.5, 0.9).x, H.at(0.5, 0.9).y + 0.04, H.at(0.5, 0.9).z], 0.4, k.cordage(), 3);

    // deckhouses: beveled cabins with curved roofs, framed lit windows, brass cornices; lathe stacks
    k.cabin({ profile: [[-5.4, 1.3], [2.4, 1.3], [2.4, 2.6], [1.6, 3.05], [-4.6, 3.05], [-5.4, 2.6]], width: 3.3, mat: deck, trim: brass, bevel: 0.14 });
    k.cabin({ profile: [[-5.0, 3.0], [-1.6, 3.0], [-1.6, 3.9], [-2.2, 4.4], [-4.4, 4.4], [-5.0, 3.9]], width: 2.3, mat: wood, trim: brass, bevel: 0.12 });
    k.both((s) => {
      k.tube([[s * 1.72, 3.05, -4.6], [s * 1.72, 3.05, 1.6]], 0.07, brass, { segs: 4 });
      for (const z of [1.2, -0.3, -1.8, -3.3]) k.pane([s * 1.66, 2.15, z], [s, 0, 0], 0.7, 0.75, 0xffc66a, brass);
      for (const z of [-2.6, -4.0]) k.pane([s * 1.17, 3.7, z], [s, 0, 0], 0.55, 0.5, 0xffc66a, brass, { mullions: false });
    });
    k.pane([0, 2.2, 2.42], [0, 0, 1], 1.6, 0.8, 0xffc66a, brass);
    const stack = (x, h) => {
      k.lathe([[0, 0], [0.42, 0], [0.38, 0.1], [0.32, 0.85], [0.46, 0.9], [0.48, 1.0], [0.3, 1.0], [0, 0.98]], [x, 3.0, -5.3], [x, 3.0 + h, -5.5], brass, 20);
      k.mesh(new THREE.TorusGeometry(0.36, 0.05, 6, 18), dark, { pos: [x, 3.0 + h * 0.4, -5.38], rot: [Math.PI / 2, 0, 0] });
    };
    stack(0.75, 2.8); stack(-0.75, 2.3);
    // brass hull straps and a stern lantern
    for (const t of [0.22, 0.36, 0.5, 0.64]) k.bandOn(H, t, 0.06, brass, 0.02, 0.98, 28);
    k.lantern([0, 1.5, -9.0], dark, 0xffc66a, 1.1);

    // greenhouse canopy: blue glass bulb with brass ribs
    const glass = k.glass(0x2f5f96);
    k.sphere(2.3, [0, 0.35, 7.2], glass, [1.0, 0.82, 1.2], 28);
    for (let a = -3; a <= 3; a++) {
      const ang = a * 0.38;
      k.tube(Array.from({ length: 9 }, (_, i) => {
        const t = -Math.PI / 2 + (i / 8) * Math.PI;
        const r = 2.34;
        return [Math.sin(ang) * Math.cos(t) * r, 0.35 + Math.cos(ang) * Math.cos(t) * r * 0.82, 7.2 + Math.sin(t) * r * 1.2];
      }), 0.06, brass, { segs: 24, radial: 5 });
    }
    k.tube([[2.2, 0.35, 5.6], [0, 0.35, 10.0], [-2.2, 0.35, 5.6]], 0.08, brass, { segs: 24 });
    k.mesh(new THREE.TorusGeometry(2.2, 0.14, 8, 40), brass, { pos: [0, 0.35, 5.5], scale: [1.0, 0.85, 1] });
    k.lathe([[0, 0], [0.3, 0], [0.22, 0.5], [0.08, 1]], [0, 0.35, 9.9], [0, 0.35, 10.9], brass, 12);

    // brass engine pods on both flanks, glazed with dim lamplit ports (teal glowing ports read as toy lights)
    const podBrass = k.brass(0x8a6a34);
    k.both((s) => {
      const pod = k.loft({
        mat: podBrass, offset: [s * 3.1, -0.2, 0], ring: 28, segs: 36,
        stations: [
          { z: -6.8, hw: 0.35, top: 0.5, bot: -0.5 },
          { z: -5.5, hw: 0.95, top: 1.3, bot: -1.5, vee: 0.6, wall: 0.6 },
          { z: -0.5, hw: 1.0, top: 1.4, bot: -1.6, vee: 0.6, wall: 0.6 },
          { z: 1.2, hw: 0.4, top: 0.8, bot: -0.9 },
        ],
      });
      k.strakeOn(pod, s > 0 ? 0.0 : 0.5, 0.06, brass, { t0: 0.08, t1: 0.92, lift: 0.2 });
      for (const sr of s > 0 ? [0.06, 0.94] : [0.44, 0.56]) for (const t of [0.3, 0.5, 0.7]) {
        k.porthole(pod.at(t, sr), pod.normalAt(t, sr), 0.28, 0xffa850, { rim: brass, glass: true, glow: 0.45, light: t === 0.5 && sr < 0.5 && s > 0 });
      }
      k.rivetsOn(pod, s > 0 ? 0.2 : 0.3, 0.4, 0.05, brass);
      k.rivetsOn(pod, s > 0 ? 0.8 : 0.7, 0.4, 0.05, brass);
    });

    // dorsal + ventral bat-wing fins (battens fan from a single hub)
    const finCloth = (seed) => ({ color: canvasCol, seed, seams: 1, stains: 0.5, edge: 0x6b4426 });
    const dorsalMask = tatter({ scallop: 0.07, battens: 7 });
    k.lathe([[0, 0], [0.75, 0], [0.7, 0.3], [0.45, 0.6], [0.5, 0.85], [0.3, 1]], [0, 3.0, -1.2], [0, 5.4, -1.2], brass, 18);
    fanFin(k, {
      name: 'dorsal fin', pivot: [0, 5.2, -1.2], lead: [0, 1, -0.62], trail: [0, -0.02, -1], battens: 7, nv: 14, nu: 12,
      radius: (v) => 29 - 10 * v ** 0.8, mask: dorsalMask, cloth: finCloth(3), sparMat: brass, sparR: 0.2, slack: 1.03,
    });
    k.lathe([[0, 0], [0.7, 0], [0.6, 0.4], [0.45, 0.7], [0.3, 1]], [0, -2.0, -0.4], [0, -3.0, -0.4], brass, 18);
    fanFin(k, {
      name: 'ventral fin', pivot: [0, -2.8, -0.4], lead: [0, -1, -0.22], trail: [0, -0.12, -1], battens: 6, nv: 12, nu: 11,
      radius: (v) => 24 - 8 * v, mask: tatter({ scallop: 0.07, battens: 6 }), cloth: finCloth(5), sparMat: brass, sparR: 0.18, slack: 1.03,
    });

    // long swept side wings with ribs; flex toward the tip
    k.both((s) => {
      wing(k, {
        name: s > 0 ? 'starboard wing' : 'port wing',
        rootLE: [s * 2.6, 0.4, 2.0], tipLE: [s * 27.5, -2.6, -9.5], rootTE: [s * 2.6, 0.2, -7.5], tipTE: [s * 25.8, -2.7, -12.8],
        curve: [0, 0.6, 1.0], flex: 0.3, nu: 8, nv: 16, battens: 5, battenK: 0.35,
        mask: tatter({ scallop: 0.12, battens: 5 }), cloth: { color: canvasCol, seed: 9 + s, seams: 1, stains: 0.4, seamAxis: 'u' },
        sparMat: brass, sparR: 0.2, slack: 1.02,
      });
    });

    // forward-lower outrigger tusk with a small battened fin
    k.tube([[-1.2, -1.4, 4.5], [-4.5, -3.4, 7.5], [-9.5, -5.8, 11.5]], 0.17, brass);
    k.tube([[1.2, -1.4, 4.5], [4.5, -3.2, 7.2], [8.5, -5.6, 10.5]], 0.15, brass);
    fanFin(k, {
      name: 'bow canard', pivot: [-4.5, -3.4, 7.5], lead: [-0.6, -0.4, 0.6], trail: [-0.1, -0.4, -0.9], battens: 4, nv: 8, nu: 8,
      radius: (v) => 5.5 - 1.5 * v, mask: tatter({ scallop: 0.1, battens: 4 }), cloth: finCloth(12), sparMat: brass, sparR: 0.1,
    });

    // pennants at the fin and wing tips
    const pen = { color: 0x22304f, stripe: 0xeee6d2 };
    k.pennant([0, 29.8, -16.5], [0.1, 0.05, -1], 5.5, pen);
    k.pennant([0, -26.1, -5.6], [0.1, -0.05, -1], 4.5, pen);
    k.pennant([27.5, -2.6, -9.5], [0.2, 0, -1], 4, pen);
    k.pennant([-27.5, -2.6, -9.5], [-0.2, 0, -1], 4, pen);
    k.pennant([-9.5, -5.8, 11.5], [0, 0, -1], 3, pen);

    // standing rigging: fin tips to bow and stern
    const df = k.membranes[0], vf = k.membranes[1];
    k.rope(k.onSurface([0, 3, 9], [0, -1, 0], 4), { m: df, i: df.nu, j: 0 });
    k.rope(k.onSurface([0, 3, -9], [0, -1, 0], 4), { m: df, i: df.nu, j: df.nv });
    k.rope([0, -0.5, 9], { m: vf, i: vf.nu, j: 0 });
    k.rope([-9.5, -5.8, 11.5], { m: df, i: df.nu, j: 0 });
  },
};

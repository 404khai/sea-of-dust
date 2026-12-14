import { wing, fanFin, customSail, tatter } from '../engine/sails.js';

// Avian manta barge after ZiYuan Wang's "Airship Design I".
// Read: fat round fuselage wrapped in indigo/ochre tapestry, carved hook-beaked bird head with a
// yellow-green feather crest and ivory tusk, one enormous swept cream wing with a curved dark
// leading spar, a smaller dark far wing, a tall crescent sail over the bow, and a dark ventral fin
// with pale battens. Red feather tassels at the tips.
const tapestry = (g, w, h) => {
  for (let y = h / 8; y < h; y += h / 4) {
    g.fillStyle = '#c79a3c';
    g.fillRect(0, y, w, h / 40);
    for (let x = 0; x < w; x += w / 16) { g.beginPath(); g.moveTo(x, y + 6); g.lineTo(x + w / 32, y + 16); g.lineTo(x + w / 16, y + 6); g.strokeStyle = '#d8c39a'; g.lineWidth = 2; g.stroke(); }
  }
};

export default {
  id: 'manta',
  name: 'Kestrel Manta',
  archetype: 'Avian wind-barge',
  credit: 'after ZiYuan Wang',
  reference: '../references/Airship design I, ZiYuan Wang (1).jpeg',
  length: 22,
  com: [0, 0, 0],
  view: { az: -58, el: 30, dist: 92, target: [-6, 1, -8] },
  build(k, THREE) {
    const dark = k.wood(0x2c2a3a, { seed: 41, planks: 8, tar: 0.2 });
    const tap = k.cloth({ color: 0x2f4c9e, seed: 42, seams: 1, stains: 0.3, stencil: tapestry, edge: 0x22305a });
    tap.side = THREE.DoubleSide; tap.alphaTest = 0; tap.emissiveIntensity = 0.04;
    const bone = k.matte(0xe7dcc2, 0.6);
    const beak = k.matte(0xc9b48a, 0.55);
    const headWood = k.wood(0x6a4a2e, { seed: 43 });
    const red = k.matte(0xa3281e, 0.7);
    const gold = k.matte(0xd2b13a, 0.6);
    const green = k.matte(0x9ab53a, 0.7);
    const spar = k.wood(0x3a2416, { seed: 44 });

    // lower hull and the tapestry-wrapped dome
    k.hull({
      mat: dark, plank: 3, keel: spar, rivets: { s: [0.12], spacing: 0.7, r: 0.07, mat: gold },
      stations: [
        { z: -10, hw: 0.5, top: 0.6, bot: 0.0 },
        { z: -7, hw: 3.0, top: 0.5, bot: -2.4, vee: 0.6 },
        { z: 0, hw: 4.0, top: 0.4, bot: -3.2, vee: 0.55 },
        { z: 6, hw: 3.5, top: 0.4, bot: -2.8, vee: 0.6 },
        { z: 9.5, hw: 1.6, top: 0.4, bot: -1.2 },
        { z: 10.6, hw: 0.2, top: 0.4, bot: 0.1 },
      ],
      weatherOpts: { dust: 0.3, grime: 0.4 },
    });
    k.hull({
      mat: tap, closeTop: true, plank: 6, obstacle: false,
      stations: [
        { z: -9.6, hw: 0.4, top: 0.9, bot: 0.3 },
        { z: -6, hw: 3.0, top: 3.0, bot: 0.2, wall: 0.7 },
        { z: 0, hw: 4.05, top: 4.0, bot: 0.1, wall: 0.7 },
        { z: 6, hw: 3.5, top: 3.4, bot: 0.1, wall: 0.7 },
        { z: 9.6, hw: 1.2, top: 1.5, bot: 0.3 },
      ],
    });
    k.both((s) => k.tube([[s * 0.5, 0.5, -9.8], [s * 3.1, 0.45, -6], [s * 4.1, 0.4, 0], [s * 3.5, 0.4, 6], [s * 1.4, 0.4, 9.8]], 0.12, red));
    k.both((s) => k.tube([[s * 0.4, 0.95, -9.4], [s * 2.0, 3.3, -3], [s * 2.2, 3.6, 3], [s * 1.0, 2.0, 9.2]], 0.07, gold));

    // carved bird head: skull, hooked beak, mask band, crest feathers, ivory tusk
    const head = k.loft({
      mat: headWood, ring: 32, segs: 40,
      stations: [
        { z: 8.8, hw: 2.4, top: 3.6, bot: -1.2, vee: 0.7 },
        { z: 10.8, hw: 2.5, top: 4.0, bot: -0.8, vee: 0.65 },
        { z: 12.6, hw: 2.0, top: 3.7, bot: -0.2, vee: 0.7 },
        { z: 13.6, hw: 1.2, top: 3.2, bot: 0.4 },
      ],
    });
    k.loft({
      mat: beak, ring: 28, segs: 40,
      stations: [
        { z: 12.8, hw: 1.3, top: 3.4, bot: 0.4, vee: 0.9 },
        { z: 14.6, hw: 0.95, top: 3.3, bot: 1.0, vee: 1.1 },
        { z: 16.2, hw: 0.6, top: 2.7, bot: 0.9, vee: 1.3 },
        { z: 17.3, hw: 0.35, top: 1.6, bot: 0.3 },
        { z: 17.6, hw: 0.15, top: 0.4, bot: -0.6 },
        { z: 17.2, hw: 0.08, top: -0.6, bot: -1.0 },
      ],
    });
    k.loft({ mat: beak, ring: 20, stations: [{ z: 12.8, hw: 1.0, top: 0.4, bot: -0.6 }, { z: 14.8, hw: 0.7, top: 0.6, bot: -0.1 }, { z: 15.8, hw: 0.25, top: 0.6, bot: 0.3 }] });
    k.strakeOn(head, 0.75, 0.32, red, { t0: 0.35, t1: 0.75, n: 12 });
    k.both((s) => {
      const e = head.at(0.62, s > 0 ? 0.92 : 0.58), n = head.normalAt(0.62, s > 0 ? 0.92 : 0.58);
      k.porthole(e, n, 0.42, 0xffd36a, { rim: gold });
      k.tube([e.clone().addScaledVector(n, 0.1).add(new THREE.Vector3(0, 0.5, -0.4)), e.clone().add(new THREE.Vector3(s * 0.6, 1.0, -1.6))], 0.1, red);
    });
    for (let a = 0; a < 9; a++) {
      const t = (a / 8 - 0.5) * 1.8;
      k.panel([[0, -0.25], [3.8 + 1.4 * Math.cos(t), 0], [0, 0.25]], 0.08, a % 2 ? gold : green, { origin: [Math.sin(t) * 1.6, 3.6, 10.4], xAxis: [Math.sin(t) * 0.8, 1, -0.7], yAxis: [Math.cos(t), 0, -Math.sin(t) * 0.3] });
    }
    k.tube([[0.8, -1.8, 9], [1.4, -3.2, 13], [1.0, -3.0, 18], [0.4, -1.8, 21.5]], 0.28, bone, { segs: 24 });
    k.tube([[-0.8, -1.8, 9], [-1.2, -3.4, 12], [-0.9, -3.4, 15.5]], 0.22, bone, { segs: 16 });

    // the great swept port wing and the smaller dark starboard wing
    const cream = { color: 0xe6e0d0, seed: 45, seams: 9, seamAxis: 'u', stains: 0.3, edge: 0x3d3324,
      stripes: [{ v0: 0.0, v1: 0.03, color: 0x3a4c8e }] };
    const big = wing(k, {
      name: 'port wing', rootLE: [-4.0, 0.9, 3], tipLE: [-17, -1.5, -30], rootTE: [-3.6, 0.2, -6.5], tipTE: [-16.6, -1.8, -31.5],
      curve: [-4.5, 1.6, 2.0], flex: 0.28, nu: 8, nv: 18, battens: 6, battenK: 0.3, slack: 1.03,
      mask: tatter({ seed: 13, leech: 0.08, freq: 12 }), cloth: cream, sparMat: spar, sparR: 0.26,
    });
    const slate = { color: 0x4c5a6c, seed: 46, seams: 6, seamAxis: 'u', stains: 0.2, edge: 0x2a3038 };
    wing(k, {
      name: 'starboard wing', rootLE: [3.4, 2.4, 2], tipLE: [11, 8.5, -18], rootTE: [3.2, 1.6, -5], tipTE: [10.8, 8.2, -19],
      curve: [2.0, 1.0, 1.0], flex: 0.3, nu: 6, nv: 12, battens: 6, battenK: 0.3,
      mask: tatter({ seed: 15, leech: 0.1 }), cloth: slate, sparMat: spar, sparR: 0.2,
    });

    // crescent sail over the bow on a curved mast
    const luff = (v) => [0, 3.5 + 15 * v, 7.5 + 5.5 * Math.sin(Math.PI * v * 0.95) - 6 * v];
    const leech = (v) => [0, 3.8 + 13.6 * v, 1.5 - 1.0 * v];
    const crescent = customSail(k, {
      name: 'crescent sail', nu: 9, nv: 14, pins: { luff: 1, foot: 0.4 }, slack: 1.03,
      mask: tatter({ seed: 17, leech: 0.04 }),
      cloth: { color: 0xeee9dc, seed: 47, seams: 8, seamAxis: 'v', stains: 0.25, edge: 0x5a3a24 },
      sparMat: spar, sparR: 0.22, extraSpars: [],
    }, (u, v) => { const a = luff(v), b = leech(v); const bl = Math.sin(Math.PI * u) * Math.sin(Math.PI * v) * 0.8; return [a[0] + (b[0] - a[0]) * u + bl, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; });

    // ventral fin: dark cloth, pale battens, curving down and aft
    fanFin(k, {
      name: 'ventral fin', pivot: [0, -3.0, -2.5], lead: [0, -1, 0.15], trail: [0, -0.35, -1], battens: 6, nv: 12, nu: 10,
      radius: (v) => 14 - 3 * v, mask: tatter({ scallop: 0.05, battens: 6 }),
      cloth: { color: 0x2f3742, seed: 48, seams: 1, stains: 0.1, edge: 0x15191e }, sparMat: bone, sparR: 0.14,
    });

    // feathers and tassels
    const feather = { color: 0xa3281e, stripe: 0xd2b13a };
    k.pennant([-17, -1.5, -30], [-0.3, 0.2, -1], 3.4, feather);
    k.pennant([11, 8.5, -18], [0.2, 0.4, -1], 2.6, feather);
    k.pennant([0, 18.5, 1.5], [0, 0.4, -1], 3.2, { color: 0xd88a2a, stripe: 0x6b2a1a });
    for (let t = 0.2; t < 0.95; t += 0.15) {
      const j = Math.round(t * big.nv);
      k.rope({ m: big, i: 0, j }, [-3.8, 3.0, -1.5], { color: 0x4a3a2a });
    }
    k.rope([0, 18.4, 1.5], [-3.6, 2.8, -4]);
    k.rope([0, 18.4, 1.5], { m: big, i: 0, j: big.nv });
    k.rope({ m: crescent, i: 0, j: crescent.nv }, [0, 3.0, 15.6]);
  },
};

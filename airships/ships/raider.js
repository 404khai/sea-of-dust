import { quadSail, tatter } from '../engine/sails.js';

// Split-hull harpoon raider after the untitled crimson-sail sketch.
// Read: a tall boxy fore-hull and a long low aft-hull, both rust-red plate with big amber
// portholes, bridged by an exposed timber lattice truss; one colossal patchwork crimson
// triangular sail with a white skull and ochre patches running from the masthead to the aft
// tail; a narrow fore sail; lantern booms over the bow; spiky fins everywhere; a long red streamer.
const skull = (g, w, h) => {
  g.fillStyle = 'rgba(226,214,198,0.82)';
  g.translate(w * 0.42, h * 0.55); g.rotate(-0.35);
  g.beginPath(); g.ellipse(0, 0, w * 0.2, h * 0.12, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(w * 0.12, h * 0.02); g.lineTo(w * 0.34, h * 0.1); g.lineTo(w * 0.28, -h * 0.04); g.lineTo(w * 0.36, -h * 0.12); g.lineTo(w * 0.14, -h * 0.08); g.fill();
  g.fillStyle = '#7a1c16';
  g.beginPath(); g.ellipse(-w * 0.07, -h * 0.01, w * 0.045, h * 0.035, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(w * 0.05, h * 0.0, w * 0.04, h * 0.03, 0, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 5; i++) g.fillRect(w * (0.14 + i * 0.035), h * 0.03, w * 0.015, h * 0.05);
  // weathered paint: flaked and stained so the skull reads as an old daub, not a fresh decal
  let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rnd() < 0.6 ? '116,26,20' : '70,40,24'},${0.25 + rnd() * 0.5})`; g.beginPath(); g.arc((rnd() - 0.45) * w * 0.5, (rnd() - 0.5) * h * 0.3, 1 + rnd() * w * 0.012, 0, 7); g.fill(); }
};

export default {
  id: 'raider',
  name: 'Crimson Split-Raider',
  archetype: 'Split-hull truss raider',
  credit: 'after an untitled sketch',
  reference: '../references/_ - 2026-12-14T094226.520.jpeg',
  length: 44,
  com: [0, 0, -3],
  view: { az: 78, el: 10, dist: 100, target: [0, 5, -4] },
  build(k, THREE) {
    const rust = k.metal(0x7a3a28, { plates: true, cells: [5, 3], rust: 0.6, roughness: 0.62, metalness: 0.45, weather: false });
    const deck = k.wood(0x6a4a34, { seed: 141, planks: 12 });
    const timber = k.wood(0x5a3a22, { seed: 142 });
    const fin = k.metal(0x5a1610, { roughness: 0.6, metalness: 0.35, rust: 0.5 });
    const frameRed = k.metal(0x5c1812, { roughness: 0.55, metalness: 0.5, rust: 0.4 });
    const frameBlack = k.metal(0x1c1a19, { roughness: 0.5, metalness: 0.7 });
    const iron = k.metal(0x3a3430, { roughness: 0.5, metalness: 0.7 });
    const brass = k.brass(0xc49a50);

    // fore-hull: tall, boxy, high on the truss
    const H = k.hull({
      mat: rust, deckMat: deck, plank: 5, wales: [{ s: 0.08, r: 0.1, mat: iron }], strakes: 5, lap: 0.12, crown: 0.02, seed: 13, seams: 3.0, seamDepth: 0.05,
      rivets: { s: [0.05, 0.16, 0.3], spacing: 0.55, r: 0.06, mat: iron },
      stations: [
        { z: 2, hw: 2.4, top: 6.0, bot: 0.6, vee: 0.6, wall: 0.6 },
        { z: 7, hw: 2.8, top: 6.2, bot: 0.0, vee: 0.6, wall: 0.6 },
        { z: 13, hw: 2.4, top: 6.0, bot: 0.8, vee: 0.8, wall: 0.7 },
        { z: 17.5, hw: 0.9, top: 5.8, bot: 3.2 },
        { z: 19, hw: 0.15, top: 5.6, bot: 4.8 },
      ],
      weatherOpts: { dust: 0.3, grime: 0.4 },
    });
    // aft-hull: long and low, tapering into a spiked tail
    k.hull({
      mat: rust, deckMat: deck, plank: 5, keel: iron, wales: [{ s: 0.08, r: 0.1, mat: iron }], strakes: 5, lap: 0.12, crown: 0.02, seed: 14,
      rivets: { s: [0.05, 0.2, 0.33], spacing: 0.55, r: 0.06, mat: iron },
      stations: [
        { z: -27, hw: 0.2, top: -0.6, bot: -1.4 },
        { z: -22, hw: 1.6, top: 0.2, bot: -2.6, vee: 1.2 },
        { z: -14, hw: 2.6, top: 0.6, bot: -3.8, vee: 0.9 },
        { z: -6, hw: 2.7, top: 0.6, bot: -3.6, vee: 0.9 },
        { z: -2.5, hw: 2.2, top: 0.6, bot: -2.4 },
      ],
      weatherOpts: { dust: 0.3, grime: 0.4 },
    });
    k.cabin({ profile: [[2.4, 6.0], [7.0, 6.0], [7.0, 7.6], [6.2, 8.3], [3.0, 8.3], [2.4, 7.8]], width: 4.6, mat: rust, trim: iron, bevel: 0.15 });
    k.cabin({ profile: [[-12.2, 0.5], [-6.8, 0.5], [-6.8, 2.2], [-7.4, 2.7], [-11.6, 2.7], [-12.2, 2.2]], width: 3.4, mat: rust, trim: iron, bevel: 0.14 });
    k.both((s) => { k.pane([s * 2.32, 7.2, 4.7], [s, 0, 0], 0.8, 0.6, 0xffc455, iron); k.pane([s * 1.72, 1.6, -9.5], [s, 0, 0], 0.9, 0.6, 0xffc455, iron); });
    k.both((s) => {
      for (const [y, z] of [[3.4, 15], [3.4, 11.4], [3.4, 7.8], [1.6, 9.6]]) k.porthole([s * (y > 3 ? 2.62 : 2.75), y, z], [s, 0, 0.15], 0.62, 0xffc455, { rim: brass, light: s > 0 && z === 11.4 });
      k.porthole([s * 2.74, -2.0, -11.5], [s, -0.3, 0], 1.25, 0xffc455, { rim: brass, light: s > 0 });
      for (let z = 3; z <= 16; z += 1.3) k.box([0.1, 1.0, 0.1], [s * 2.3, 6.8, z], iron);
      k.tube([[s * 2.2, 7.3, 2.4], [s * 2.5, 7.3, 9], [s * 1.6, 7.0, 16.5]], 0.06, iron);
      for (let z = -21; z <= -3; z += 1.3) k.box([0.1, 1.0, 0.1], [s * 2.2, 1.1, z], iron);
    });

    // lattice truss joining the two hulls: black iron chords, dark-red diagonals, riveted gussets
    const bolts = [], boltN = [];
    k.both((s) => {
      const x = s * 1.7;
      const top = (z) => [x, 2.6 + (z + 4) * 0.25, z], bot = (z) => [x, -1.6 + (z + 4) * 0.25, z];
      k.spar(top(-4.5), top(3.5), 0.22, 0.22, frameBlack); k.spar(bot(-4.5), bot(3.5), 0.22, 0.22, frameBlack);
      for (let z = -4.5; z < 3.5; z += 2) { k.spar(top(z), bot(z + 2), 0.15, 0.15, frameRed); k.spar(bot(z), top(z + 2), 0.15, 0.15, frameRed); k.spar(top(z), bot(z), 0.16, 0.16, frameBlack); }
      // gusset plates and bolts at every node, so the frame reads as riveted iron rather than timber
      for (let z = -4.5; z <= 3.5; z += 2) for (const p of [top(z), bot(z)]) {
        k.box([0.12, 0.6, 0.6], [p[0] + s * 0.05, p[1], p[2]], frameRed, [0, 0, 0], 0.1);
        for (const [dy, dz] of [[0.18, 0.18], [-0.18, 0.18], [0.18, -0.18], [-0.18, -0.18]]) { bolts.push([p[0] + s * 0.12, p[1] + dy, p[2] + dz]); boltN.push([s, 0, 0]); }
      }
    });
    for (let z = -4.5; z <= 3.5; z += 2) { k.spar([-1.7, 2.6 + (z + 4) * 0.25, z], [1.7, 2.6 + (z + 4) * 0.25, z], 0.13, 0.13, frameBlack); k.spar([-1.7, -1.6 + (z + 4) * 0.25, z], [1.7, 2.6 + (z + 4) * 0.25, z], 0.1, 0.1, frameRed); }

    k.studs(bolts, boltN, 0.07, frameBlack);

    for (const [t, s, w] of [[0.34, 0.12, 0.6], [0.40, 0.14, 0.5], [0.62, 0.88, 0.7]])
      k.crate([H.at(t, s).x, H.at(t, s).y + w * 0.5, H.at(t, s).z], [w, w * 0.75, w], timber, iron, [0, (t * 7) % 0.4 - 0.2, 0]);
    k.coil([H.at(0.5, 0.1).x, H.at(0.5, 0.1).y + 0.04, H.at(0.5, 0.1).z], 0.36, k.cordage(), 3);

    // spiky fins (rigid plate)
    // swept spike fins: solid tapered blades from the base chord (pts[0] -> pts[1] along xAxis) to the tip pts[2]
    const spike = (o, xAxis, yAxis, pts) => {
      const X = new THREE.Vector3(...xAxis).normalize(), Y = new THREE.Vector3(...yAxis).normalize(), O = new THREE.Vector3(...o);
      const at = ([a, b]) => O.clone().addScaledVector(X, a).addScaledVector(Y, b);
      const lead = at(pts[1]), trail = at(pts[0]), tip = at(pts[2]), chord = lead.distanceTo(trail);
      k.fin({ root: lead.clone().lerp(trail, 0.02).toArray(), tip: tip.toArray(), dir: trail.clone().sub(lead).toArray(), chord: (v) => chord * (1 - v) ** 1.15 + 0.08, thick: 0.08, camber: 0.03, bend: Y.clone().multiplyScalar(0.25).add(X.clone().multiplyScalar(-0.3)).toArray(), tipRound: 0.08, nu: 14, nv: 16, mat: fin });
    };
    spike([0, 8.0, 6], [0, 0, 1], [0, 1, 0], [[-2, 0], [3, 0], [-4, 4.5]]);
    spike([0, 6.0, 14], [0, 0, 1], [0, 1, 0], [[-2, 0], [2, 0], [-3, 3.5]]);
    spike([0, 0.4, 9], [0, 0, 1], [0, 1, 0], [[-3, 0], [3, 0], [-7, -6.5]]);
    spike([0, -3.4, -13], [0, 0, 1], [0, 1, 0], [[-3, 0], [4, 0], [-8, -5]]);
    spike([0, -1.2, -24], [0, 0, 1], [0, 1, 0], [[0, 0], [3, 0], [-5, -2.5]]);
    k.both((s) => {
      spike([s * 2.6, -1.4, -16], [0, 0, 1], [s * 0.85, -0.5, 0], [[-2.5, 0], [3, 0], [-6.5, 3.5]]);
      spike([s * 2.4, 2.0, 12], [0, 0, 1], [s * 0.85, -0.45, 0], [[-2.5, 0], [2.5, 0], [-5.5, 3.5]]);
      for (let z = -24; z < -16; z += 1.6) k.cone(0.2, 1.4, [s * 1.4, -0.2, z], [s * 0.5, 0.4, -1], iron, 5);
    });

    // mast, colossal crimson triangle, narrow fore sail
    const top = [0, 26, -1.5];
    k.spar([0, -1.5, 0], top, 0.38, 0.16, timber);
    // grimy, sun-rotted crimson: dark albedo, heavy staining and mottle, low translucency so the
    // backlight does not lift it to orange
    const crimson = { color: 0x741a14, seed: 151, seams: 7, seamAxis: 'u', stains: 0.85, mottle: 0.3, streaks: 1.2, wear: 4, fade: 0.06, translucency: 0.16, stencil: skull, edge: 0x3a0e0a,
      patches: [{ u: 0.12, v: 0.78, w: 0.1, h: 0.1, color: 0xc49a3a }, { u: 0.55, v: 0.25, w: 0.12, h: 0.08, color: 0xb88a32 }, { u: 0.3, v: 0.12, w: 0.08, h: 0.12, color: 0x6e1a14 }] };
    const main = quadSail(k, {
      name: 'great sail', tack: [0, 3.4, -0.6], head: [0, 25.2, -1.4], peak: [0, 24.6, -2.6], clew: [0, -0.4, -26.5],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 14, nv: 14, pins: { luff: 1, foot: 0.35 }, slack: 1.025,
      mask: tatter({ seed: 155, foot: 0.13, freq: 16, leech: 0.035, holes: [[0.7, 0.3, 0.03], [0.82, 0.14, 0.025], [0.45, 0.62, 0.02]] }), cloth: crimson, sparMat: timber, sparR: 0.14, footSpar: true,
    });
    k.spar([0, 6.6, 18.4], [0, 22, 1.5], 0.14, 0.08, timber);
    quadSail(k, {
      name: 'fore sail', tack: [0, 7.4, 16.4], head: [0, 21.6, 1.8], peak: [0, 21.0, 1.0], clew: [0, 9.0, 6.5],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 6, nv: 12, pins: { luff: 1 }, slack: 1.03,
      mask: tatter({ seed: 157, leech: 0.12, freq: 8 }), cloth: { ...crimson, stencil: null, patches: [{ u: 0.2, v: 0.5, w: 0.5, h: 0.1, color: 0xc49a3a }], seed: 158 }, sparMat: timber, sparR: 0.08,
    });

    // lantern booms over the bow, rigging, streamer
    k.both((s) => {
      const tip = [s * 1.2, 11.5, 25];
      k.spar([s * 0.6, 6.2, 16], tip, 0.12, 0.08, iron);
      k.sphere(0.45, [tip[0], tip[1] - 0.7, tip[2]], k.glow(0xffc455, 2.6), [1, 1.3, 1], 10);
      k.rope(tip, top); k.rope(tip, [s * 0.6, -1.4, -26.5]); k.rope(tip, [0, 3.4, 17]);
    });
    k.rope(top, { m: main, i: main.nu, j: 0 });
    k.rope(top, [2.6, 0.6, -18]); k.rope(top, [-2.6, 0.6, -18]);
    k.pennant(top, [0, 0.15, -1], 11, { color: 0x8a2018, stripe: 0x6e1a14, width: 1.3 });
  },
};

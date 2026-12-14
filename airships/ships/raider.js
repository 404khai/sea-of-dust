import { quadSail, tatter } from '../engine/sails.js';

// Split-hull harpoon raider after the untitled crimson-sail sketch.
// Read: two long, low, knife-ended hulls (the fore-hull sweeping up to a spike bow, the aft-hull
// drawn into a needle tail with jagged keel teeth), raked low superstructure, rust-red plate with
// glazed amber portholes, bridged by an exposed iron lattice truss; one colossal patchwork crimson
// triangular sail with a white skull and ochre patches running from the masthead to the aft
// tail; a narrow fore sail; lantern booms over the bow; spiky fins everywhere; a long red streamer.
// The skull is painted, not stamped. It is built from short brush strokes on its own layer, with
// dark sockets laid in on top. Chips are knocked out of the paint, the hairline cracks run with the
// weave, and it is sun-bleached and thinned toward the head of the sail before it is laid onto the
// cloth. No spot decals.
const skull = (g, w, h) => {
  let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const off = new OffscreenCanvas(w, h), c = off.getContext('2d');
  c.translate(w * 0.42, h * 0.55); c.rotate(-0.35);
  const horn = [[w * 0.12, h * 0.02], [w * 0.34, h * 0.1], [w * 0.28, -h * 0.04], [w * 0.37, -h * 0.13], [w * 0.14, -h * 0.08]];
  const inPoly = (x, y, P) => { let o = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) o = !o; return o; };
  const inside = (x, y) => (x / (w * 0.2)) ** 2 + (y / (h * 0.12)) ** 2 < 1 || inPoly(x, y, horn);
  // base coat in the silhouette (slightly ragged), so the skull reads at gallery scale
  c.fillStyle = 'rgba(214,200,180,0.82)'; c.beginPath();
  for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2, j = 0.97 + rnd() * 0.05; const x = Math.cos(a) * w * 0.2 * j, y = Math.sin(a) * h * 0.12 * j; i ? c.lineTo(x, y) : c.moveTo(x, y); }
  c.fill(); c.beginPath(); horn.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.fill();
  // brushwork over it: overlapping strokes at a painter's slant with uneven load
  c.lineCap = 'round';
  for (let n = 0; n < 2600; n++) {
    const x = (rnd() - 0.45) * w * 0.85, y = (rnd() - 0.5) * h * 0.32;
    if (!inside(x, y)) continue;
    const a = -0.25 + (rnd() - 0.5) * 0.4, L = w * (0.006 + rnd() * 0.018), lw = 1 + rnd() * 2.5;
    const t = 200 + rnd() * 36;
    c.strokeStyle = rnd() < 0.7 ? `rgba(${t + 18},${t + 8},${t - 8},${0.2 + rnd() * 0.4})` : `rgba(${t - 40},${t - 58},${t - 70},${0.15 + rnd() * 0.25})`; c.lineWidth = lw;
    c.beginPath(); c.moveTo(x - Math.cos(a) * L, y - Math.sin(a) * L); c.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke();
  }
  // sockets, nasal notch and a broken tooth row, laid in dark with ragged brush edges
  const blob = (cx, cy, rx, ry, k) => {
    c.fillStyle = 'rgba(74,18,14,0.9)'; c.beginPath();
    for (let i = 0; i <= 18; i++) { const a = (i / 18) * Math.PI * 2, j = 0.78 + rnd() * 0.36; const x = cx + Math.cos(a) * rx * j, y = cy + Math.sin(a) * ry * j; i ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.fill();
    for (let i = 0; i < k; i++) { const a = rnd() * 6.28; c.strokeStyle = 'rgba(74,18,14,0.5)'; c.lineWidth = 1 + rnd() * 2; c.beginPath(); c.moveTo(cx + Math.cos(a) * rx * 0.8, cy + Math.sin(a) * ry * 0.8); c.lineTo(cx + Math.cos(a) * rx * (1.1 + rnd() * 0.3), cy + Math.sin(a) * ry * (1.1 + rnd() * 0.3)); c.stroke(); }
  };
  blob(-w * 0.075, -h * 0.012, w * 0.055, h * 0.045, 22); blob(w * 0.052, 0, w * 0.05, h * 0.04, 22);
  c.fillStyle = 'rgba(74,18,14,0.85)'; c.beginPath(); c.moveTo(-w * 0.012, h * 0.03); c.lineTo(w * 0.006, h * 0.068); c.lineTo(-w * 0.03, h * 0.066); c.fill();
  for (let i = 0; i < 6; i++) { const x = -w * 0.08 + i * w * 0.032; c.fillStyle = 'rgba(74,18,14,0.8)'; c.fillRect(x, h * 0.082 + rnd() * h * 0.006, w * (0.008 + rnd() * 0.006), h * (0.02 + rnd() * 0.012)); }
  // flaking: chips knocked out of the paint (denser toward the lower edge, where the sail chafes)
  c.globalCompositeOperation = 'destination-out';
  for (let n = 0; n < 220; n++) {
    const x = (rnd() - 0.45) * w * 0.85, y = (rnd() - 0.5) * h * 0.32; if (!inside(x, y) || rnd() > 0.45 + y / (h * 0.3)) continue;
    const s = 1 + rnd() ** 3 * w * 0.012; c.fillStyle = `rgba(0,0,0,${0.6 + rnd() * 0.4})`; c.beginPath();
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28 + rnd() * 0.6, q = s * (0.5 + rnd()); i ? c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) : c.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    c.fill();
  }
  c.lineWidth = 0.8; c.strokeStyle = 'rgba(0,0,0,0.7)';
  for (let n = 0; n < 40; n++) { let x = (rnd() - 0.45) * w * 0.7, y = (rnd() - 0.5) * h * 0.24; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (rnd() - 0.3) * w * 0.02; y += (rnd() - 0.5) * h * 0.012; c.lineTo(x, y); } c.stroke(); }
  // sun-fade: the paint thins and bleaches toward the head of the sail
  c.setTransform(1, 0, 0, 1, 0, 0);
  const fg = c.createLinearGradient(0, h * 0.75, 0, h * 0.3); fg.addColorStop(0, 'rgba(0,0,0,0.05)'); fg.addColorStop(1, 'rgba(0,0,0,0.42)');
  c.fillStyle = fg; c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(250,236,210,0.16)'; c.fillRect(0, 0, w, h * 0.55);
  g.drawImage(off, 0, 0);
};

export default {
  id: 'raider',
  name: 'Crimson Split-Raider',
  archetype: 'Split-hull truss raider',
  credit: 'after an untitled sketch',
  reference: '../references/_ - 2026-12-14T094226.520.jpeg',
  length: 62,
  com: [0, 0, -3],
  view: { az: 78, el: 10, dist: 100, target: [0, 5, -4] },
  hero: { az: 45, el: 14, k: 1.25, shift: [0, -3, 5] }, // 62 m long: a bow-quarter diagonal fills the card and keeps the bow lanterns in frame
  build(k, THREE) {
    const rust = k.metal(0x7a3a28, { plates: true, cells: [5, 3], rust: 0.6, roughness: 0.62, metalness: 0.45, weather: false });
    const deck = k.wood(0x6a4a34, { seed: 141, planks: 12 });
    const timber = k.wood(0x5a3a22, { seed: 142 });
    const fin = k.metal(0x5a1610, { roughness: 0.6, metalness: 0.35, rust: 0.5 });
    const frameRed = k.metal(0x5c1812, { roughness: 0.55, metalness: 0.5, rust: 0.4 });
    const frameBlack = k.metal(0x1c1a19, { roughness: 0.5, metalness: 0.7 });
    const iron = k.metal(0x3a3430, { roughness: 0.5, metalness: 0.7 });
    const brass = k.brass(0xc49a50);

    // fore-hull: long, low and knife-bowed, sheer sweeping up into a spike at the stem; tumblehome
    // pulls the topsides in so the section reads as an angled wedge rather than a pod
    const H = k.hull({
      mat: rust, deckMat: deck, plank: 5, wales: [{ s: 0.08, r: 0.1, mat: iron }], strakes: 5, lap: 0.1, crown: 0.02, seed: 13, seams: 3.0, seamDepth: 0.05,
      rivets: { s: [0.05, 0.16, 0.3], spacing: 0.55, r: 0.06, mat: iron }, sheer: [0.05, 0.7], tumble: 0.18,
      stations: [
        { z: -0.5, hw: 1.9, top: 4.9, bot: 0.7, vee: 0.6, wall: 0.6 },
        { z: 5, hw: 2.3, top: 5.0, bot: 0.4, vee: 0.7, wall: 0.6 },
        { z: 11, hw: 2.1, top: 4.9, bot: 0.9, vee: 0.9, wall: 0.7 },
        { z: 17, hw: 1.35, top: 4.8, bot: 2.0, vee: 1.0 },
        { z: 22.5, hw: 0.55, top: 4.7, bot: 3.4 },
        { z: 27, hw: 0.08, top: 4.7, bot: 4.4 },
      ],
      weatherOpts: { dust: 0.3, grime: 0.4 },
    });
    // aft-hull: longer still and lower, drawn out into a needle tail
    const A = k.hull({
      mat: rust, deckMat: deck, plank: 5, keel: iron, wales: [{ s: 0.08, r: 0.1, mat: iron }], strakes: 5, lap: 0.1, crown: 0.02, seed: 14,
      rivets: { s: [0.05, 0.2, 0.33], spacing: 0.55, r: 0.06, mat: iron }, sheer: [0.7, 0.05], tumble: 0.15,
      stations: [
        { z: -35, hw: 0.1, top: 0.5, bot: 0.1 },
        { z: -29, hw: 0.95, top: 0.5, bot: -1.2, vee: 1.2 },
        { z: -21, hw: 2.15, top: 0.6, bot: -2.7, vee: 1.0 },
        { z: -12, hw: 2.45, top: 0.6, bot: -3.0, vee: 0.9 },
        { z: -5, hw: 2.25, top: 0.6, bot: -2.5, vee: 0.9 },
        { z: -2, hw: 1.85, top: 0.6, bot: -1.6 },
      ],
      weatherOpts: { dust: 0.3, grime: 0.4 },
    });
    k.railOn(H, iron, 0.75, { t0: 0.04, t1: 0.82, spacing: 1.2 });
    k.railOn(A, iron, 0.7, { t0: 0.14, t1: 0.96, spacing: 1.2 });
    // low, raked superstructure: a long wedge deckhouse with a stepped wheelhouse on the fore-hull,
    // a flat raked casemate aft; every face is angled so nothing reads as a box
    k.cabin({ profile: [[0.6, 4.8], [12.4, 4.8], [10.6, 5.75], [2.6, 5.95], [1.0, 5.5]], width: 2.9, mat: rust, trim: iron, bevel: 0.16 });
    k.cabin({ profile: [[3.2, 5.8], [8.8, 5.8], [7.7, 6.65], [4.1, 6.75], [3.5, 6.4]], width: 1.9, mat: rust, trim: iron, bevel: 0.12 });
    k.cabin({ profile: [[-17.5, 0.5], [-6.0, 0.5], [-7.6, 1.45], [-15.4, 1.6], [-17.6, 1.05]], width: 3.0, mat: rust, trim: iron, bevel: 0.14 });
    const amber = 0xc8721e;
    k.both((s) => {
      for (const z of [3.4, 5.2, 7.0, 8.8]) k.pane([s * 1.62, 5.3, z], [s, 0, 0], 0.55, 0.24, amber, iron, { mullions: false });
      for (const z of [4.6, 6.2]) k.pane([s * 1.12, 6.25, z], [s, 0, 0], 0.5, 0.2, amber, iron, { mullions: false });
      for (const z of [-15.5, -13.5, -11.5, -9.5]) k.pane([s * 1.62, 1.0, z], [s, 0, 0], 0.55, 0.22, amber, iron, { mullions: false });
      // hull portholes: dark glazed, a low warm glow behind the glass
      for (const t of [0.3, 0.45, 0.6]) { const sr = s > 0 ? 0.2 : 0.8, n = H.normalAt(t, sr); k.porthole(H.at(t, sr).addScaledVector(n, 0.15), n, 0.42, amber, { rim: brass, glass: true, glow: 1.4, light: s > 0 && t === 0.45 }); }
      { const sr = s > 0 ? 0.24 : 0.76, n = A.normalAt(0.42, sr); k.porthole(A.at(0.42, sr).addScaledVector(n, 0.15), n, 1.0, amber, { rim: brass, glass: true, glow: 1.4, light: s > 0 }); }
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

    for (const [t, x, w] of [[0.66, 0.9, 0.6], [0.7, -0.8, 0.5], [0.12, -1.1, 0.55]])
      k.crate([x, H.at(t, 0).y + w * 0.5, H.at(t, 0).z], [w, w * 0.75, w], timber, iron, [0, (t * 7) % 0.4 - 0.2, 0]);
    for (const [t, x] of [[0.3, 1.2], [0.62, -1.3]]) k.coil([x, A.at(t, 0).y + 0.05, A.at(t, 0).z], 0.36, k.cordage(), 3);

    // spiky fins (rigid plate)
    // swept spike fins: solid tapered blades from the base chord (pts[0] -> pts[1] along xAxis) to the tip pts[2]
    const spike = (o, xAxis, yAxis, pts) => {
      const X = new THREE.Vector3(...xAxis).normalize(), Y = new THREE.Vector3(...yAxis).normalize(), O = new THREE.Vector3(...o);
      const at = ([a, b]) => O.clone().addScaledVector(X, a).addScaledVector(Y, b);
      const lead = at(pts[1]), trail = at(pts[0]), tip = at(pts[2]), chord = lead.distanceTo(trail);
      k.fin({ root: lead.clone().lerp(trail, 0.02).toArray(), tip: tip.toArray(), dir: trail.clone().sub(lead).toArray(), chord: (v) => chord * (1 - v) ** 1.15 + 0.08, thick: 0.08, camber: 0.03, bend: Y.clone().multiplyScalar(0.25).add(X.clone().multiplyScalar(-0.3)).toArray(), tipRound: 0.08, nu: 14, nv: 16, mat: fin });
    };
    spike([0, 6.6, 5.6], [0, 0, 1], [0, 1, 0], [[-2.2, 0], [2.8, 0], [-4.6, 4.2]]);
    spike([0, 4.85, 17.5], [0, 0, 1], [0, 1, 0], [[-2, 0], [2.2, 0], [-3.4, 3.2]]);
    spike([0, 0.9, 9], [0, 0, 1], [0, 1, 0], [[-3.5, 0], [3, 0], [-8, -6.2]]);
    spike([0, -2.7, -13], [0, 0, 1], [0, 1, 0], [[-3.5, 0], [4, 0], [-9, -4.8]]);
    spike([0, -0.2, -30], [0, 0, 1], [0, 1, 0], [[-1, 0], [3, 0], [-6.5, -2.4]]);
    k.both((s) => {
      const side = (p) => k.onSurface([s * 4, p[1], p[2]], [-s, 0, 0], 4).add(new THREE.Vector3(-s * 0.06, 0, 0)).toArray();
      spike(side([0, -1.2, -16]), [0, 0, 1], [s * 0.85, -0.5, 0], [[-2.5, 0], [3, 0], [-7, 3.4]]);
      spike(side([0, 2.0, 11]), [0, 0, 1], [s * 0.85, -0.45, 0], [[-2.5, 0], [2.5, 0], [-6, 3.2]]);
      // serrated gunwale spikes along the aft-hull, raked aft
      for (let t = 0.12; t < 0.5; t += 0.045) { const sr = s > 0 ? 0.03 : 0.97, n = A.normalAt(t, sr); k.cone(0.16, 1.0 + 0.5 * Math.abs(Math.sin(t * 41)), A.at(t, sr).addScaledVector(n, -0.05), n.clone().add(new THREE.Vector3(0, 0.6, -1.1)), iron, 5); }
    });
    // jagged keel teeth under the aft-hull, as in the sketch
    for (let t = 0.1; t < 0.85; t += 0.05) { const p = A.at(t, 0.5); k.cone(0.22, 0.8 + 0.6 * Math.abs(Math.sin(t * 29)), [p.x, p.y + 0.12, p.z], [0, -0.7, -1], fin, 4); }

    // mast, colossal crimson triangle, narrow fore sail
    const top = [0, 26, -1.5];
    k.spar([0, -1.5, 0], top, 0.38, 0.16, timber);
    // grimy, sun-rotted crimson: dark albedo, heavy staining and mottle, low translucency so the
    // backlight does not lift it to orange
    const crimson = { color: 0x741a14, seed: 151, seams: 7, seamAxis: 'u', stains: 0.85, mottle: 0.3, streaks: 1.2, wear: 4, fade: 0.06, translucency: 0.16, stencil: skull, edge: 0x3a0e0a,
      patches: [{ u: 0.12, v: 0.76, w: 0.11, h: 0.1, color: 0xa88a3c, blend: 0.35 }, { u: 0.55, v: 0.25, w: 0.13, h: 0.09, color: 0x9c7a34, blend: 0.35 }, { u: 0.3, v: 0.12, w: 0.08, h: 0.12, color: 0x5a1410, blend: 0.1 }, { u: 0.7, v: 0.55, w: 0.07, h: 0.1, color: 0x8e2a1c, blend: 0.2 }] };
    const main = quadSail(k, {
      name: 'great sail', tack: [0, 3.4, -0.6], head: [0, 25.2, -1.4], peak: [0, 24.6, -2.6], clew: [0, 1.7, -30.5],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 14, nv: 14, pins: { luff: 1, foot: 0.35 }, slack: 1.025,
      mask: tatter({ seed: 155, foot: 0.13, freq: 16, leech: 0.035, holes: [[0.7, 0.3, 0.03], [0.82, 0.14, 0.025], [0.45, 0.62, 0.02]] }), cloth: crimson, sparMat: timber, sparR: 0.14, footSpar: true,
    });
    k.spar([0, 4.6, 19.8], [0, 22, 1.5], 0.14, 0.08, timber);
    quadSail(k, {
      name: 'fore sail', tack: [0, 6.0, 18.3], head: [0, 21.6, 1.9], peak: [0, 20.6, 0.6], clew: [0, 7.4, 3.6],
      camber: 0.05, bellyDir: [1, 0, 0], nu: 6, nv: 12, pins: { luff: 1 }, slack: 1.03,
      mask: tatter({ seed: 157, leech: 0.12, freq: 8 }), cloth: { ...crimson, stencil: null, patches: [{ u: 0.22, v: 0.52, w: 0.3, h: 0.09, color: 0xa88a3c, blend: 0.35 }, { u: 0.4, v: 0.22, w: 0.2, h: 0.08, color: 0x5a1410, blend: 0.1 }], seed: 158 }, sparMat: timber, sparR: 0.08,
    });

    // lantern booms raking far out over the bow; each lantern is a small caged lamp with a dim
    // amber core (a warm glint under the bloom threshold, not a blown-out disc)
    k.both((s) => {
      const tip = [s * 1.5, 10.6, 31];
      k.spar([s * 0.45, 4.6, 19], tip, 0.12, 0.07, iron);
      k.lantern([tip[0], tip[1] - 1.25, tip[2]], iron, amber, 1.15, true, 1.2);
      k.rope(tip, top); k.rope(tip, [s * 0.8, 0.5, -30]); k.rope(tip, k.onSurface([0, 7, 25.5], [0, -1, 0], 5));
    });
    k.rope(top, { m: main, i: main.nu, j: 0 });
    k.rope(top, [2.1, 0.6, -18]); k.rope(top, [-2.1, 0.6, -18]);
    k.pennant(top, [0, 0.15, -1], 11, { color: 0x8a2018, stripe: 0x6e1a14, width: 1.3 });
  },
};
